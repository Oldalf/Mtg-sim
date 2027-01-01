/**
 * Answering a win declared in the middle of a turn, and countering a big spell (the cards are listed in
 * engine/game/answers.ts). Every function takes the PodTable it works on.
 */
import { Answer, PROTECTIONS } from '../game/answers';
import * as C from '../cards/cards';
import { CardDef } from '../cards/cards';
import { hasSplitSecond } from '../card-rules/card-rules';
import { Game } from '../game/game';
import type { Permanent, WinAttempt } from '../game/game-types';
import { winOnOpponentsTurn } from '../game/instant-speed';
import { THASSAS_ORACLE } from '../game/oracle-combo-deck';
import { applyLineStopper, useLineStopper } from './pod-line-stoppers';
import { PodTable } from './pod-table';

/** One answer an opponent used against a win attempt. */
interface UsedAnswer {
  owner: number; // the opponent who answered
  card: string;
  target: string;
  how: string;
  shield?: string; // set when the winner's Kira / Rainshaper / Stormtamer countered this answer
  answer: Answer;
  isAbility?: boolean; // a permanent's counter ability (Diversion Unit): not a spell, so it can't be countered
}

/**
 * A player declared a win in the middle of its turn: the others may answer it now with the mana they left untapped.
 * Returns true if it was stopped (the turn goes on).
 */
export function answerWin(table: PodTable, game: Game<unknown>): boolean {
  if (!table.answersEnabled) return false;
  const player = table.playerOf(game);
  const attempt = game.winAttempt();
  if (!attempt || (!attempt.spells.length && !attempt.perms.length))
    return false;
  table.stats.tried[player]++;
  table.sayHighlight(player, 'goes for the win');

  const protection = attempt.protect ? PROTECTIONS[attempt.protect] : undefined;
  if (protection?.stops === 'all-opponents') {
    sayProtection(table, player, attempt.protect!, 'no one can cast spells');
    return false;
  }
  // protection already in place: a Silence cast earlier, a Grand Abolisher out
  if (game.areOpponentsLockedOutOfSpells()) {
    table.sayHighlight(player, 'no one can cast spells in this turn');
    return false;
  }
  const silencedOpponent =
    protection?.stops === 'one-opponent' ||
    game.isOneOpponentLockedOutOfSpells()
      ? opponentWithMostInteraction(table, player)
      : -1;
  if (protection)
    sayProtection(
      table,
      player,
      attempt.protect!,
      protection.stops === 'one-opponent'
        ? `${table.playerName(silencedOpponent)} can't cast spells`
        : "blue and black spells can't stop it",
    );
  const responder = opponentWhoWinsInResponse(table, player, silencedOpponent);
  if (responder !== null) {
    table.winnerOnAnotherTurn = responder;
    return false; // (the turn ends here: pod.ts gives the game to the responder)
  }
  const used = collectAnswers(table, game, attempt, silencedOpponent);
  countAnswers(table, player, used);
  const unshielded = used.filter((usedAnswer) => !usedAnswer.shield);
  const notCountered = counterBack(table, game, attempt.backup, unshielded);
  const standing = turnAnswersAway(table, game, notCountered);
  if (!standing.length) return false;

  stopTheWin(table, game, standing[0]);
  return true;
}

/** The answers the opponents use, until enough of them stand to beat the winner's backup. */
function collectAnswers(
  table: PodTable,
  game: Game<unknown>,
  attempt: WinAttempt,
  silencedOpponent: number,
): UsedAnswer[] {
  const player = table.playerOf(game);
  const answersNeeded = attempt.backup + 1; // the winner may hold counterspells as backup
  const used: UsedAnswer[] = [];
  const answersStanding = () =>
    used.filter((usedAnswer) => !usedAnswer.shield).length;
  // (when that is not enough: a Pact of Negation nobody can pay for next turn, since the game is lost otherwise)
  for (const isLastResort of [false, true]) {
    for (const opponent of table.opponentsOf[player]) {
      if (
        !table.isAlive[opponent] ||
        opponent === silencedOpponent ||
        answersStanding() >= answersNeeded
      )
        continue;
      for (const response of table.games[opponent].podRespond(
        attempt,
        answersNeeded - answersStanding(),
        game,
        isLastResort,
      ))
        used.push({ owner: opponent, ...response });
    }
    for (const opponent of table.livingOpponents(player)) {
      if (opponent === silencedOpponent || answersStanding() >= answersNeeded)
        continue;
      const stopper = useLineStopper(table.games[opponent], game, attempt);
      if (stopper) used.push({ owner: opponent, ...stopper });
    }
  }
  return used;
}

/** Counts the answers for the report, and logs those the winner's own permanents countered. */
function countAnswers(
  table: PodTable,
  player: number,
  used: UsedAnswer[],
): void {
  for (const answer of used) {
    table.stats.answers[answer.owner]++;
    if (answer.shield) {
      table.stats.shields[player]++;
      table.sayAs(
        answer.owner,
        `${answer.card} on ${answer.target} is countered by ${answer.shield}`,
        'answer',
        [answer.card, answer.target, answer.shield],
      );
    }
  }
}

/** The winner counters answers with its own backup. Returns the answers that are left. */
function counterBack(
  table: PodTable,
  game: Game<unknown>,
  backup: number,
  unshielded: UsedAnswer[],
): UsedAnswer[] {
  const player = table.playerOf(game);
  // the winner answers back with its own counterspells (a counter ability is not a spell, and a split second spell
  // can't be responded to: neither can be countered)
  const counterable = unshielded.filter(
    (usedAnswer) =>
      !usedAnswer.isAbility &&
      !hasSplitSecond(table.games[usedAnswer.owner], C.get(usedAnswer.card)),
  );
  const counteredBack = game.podBurnCounters(
    counterable.slice(0, backup).map((usedAnswer) => usedAnswer.card),
  );
  for (let index = 0; index < counteredBack.length; index++)
    table.sayAs(
      player,
      `counters ${table.playerName(counterable[index].owner)}'s ${counterable[index].card} with ${counteredBack[index]}`,
      'answer',
      [counterable[index].card, counteredBack[index]],
    );
  const countered = new Set(counterable.slice(0, counteredBack.length));
  return unshielded.filter((usedAnswer) => !countered.has(usedAnswer));
}

/** The winner turns counterspells away (gives them another target) if it can do so with all of them. Returns the
 *  answers that still stand. */
function turnAnswersAway(
  table: PodTable,
  game: Game<unknown>,
  notCountered: UsedAnswer[],
): UsedAnswer[] {
  const player = table.playerOf(game);
  const mayTurn =
    notCountered.length > 0 &&
    notCountered.every((usedAnswer) => !usedAnswer.isAbility) &&
    game.podCanTurnEveryCounterspell(
      notCountered.map((usedAnswer) => usedAnswer.answer),
    );
  const standing: UsedAnswer[] = [];
  for (const usedAnswer of notCountered) {
    const turnedBy = mayTurn
      ? game.podTurnCounterspell(usedAnswer.answer)
      : null;
    if (turnedBy)
      table.sayAs(
        player,
        `turns ${table.playerName(usedAnswer.owner)}'s ${usedAnswer.card} away with ${turnedBy}`,
        'answer',
        [usedAnswer.card, turnedBy],
      );
    else standing.push(usedAnswer);
  }
  return standing;
}

/** The win is stopped: the winner loses what the answer hit and plays on. */
function stopTheWin(
  table: PodTable,
  game: Game<unknown>,
  stopper: UsedAnswer,
): void {
  const player = table.playerOf(game);
  table.stats.stopped[player]++;
  if (stopper.how === 'silenced' || stopper.how === 'graveyard to library')
    applyLineStopper(table, game, stopper.owner, stopper);
  else {
    game.podLose(stopper.target, stopper.how, stopper.answer);
    game.podWinStopped();
  }
  table.sayAs(
    stopper.owner,
    `stops the win: ${stopper.card} on ${stopper.target}. ${table.playerName(player)} plays on.`,
    'answer',
    [stopper.card, stopper.target],
  );
}

/** The first opponent who wins at instant speed with the attempt still on the stack: its own spells resolve first. (An
 *  attempt made in response is answered with counterspells only.) */
function opponentWhoWinsInResponse(
  table: PodTable,
  player: number,
  silencedOpponent: number,
): number | null {
  if (table.games[player].isInWinWindowOnOpponentsTurn) return null;
  for (const opponent of table.opponentsOf[player])
    if (
      table.isAlive[opponent] &&
      opponent !== silencedOpponent &&
      winOnOpponentsTurn(table.games[opponent])
    )
      return opponent;
  return null;
}

function sayProtection(
  table: PodTable,
  player: number,
  protectionName: string,
  effect: string,
): void {
  table.sayAs(
    player,
    `casts ${protectionName} before the win: ${effect}`,
    'answer',
    [protectionName],
  );
}

/** The living opponent with the most interaction in hand (the one an Orim's Chant is aimed at). */
function opponentWithMostInteraction(table: PodTable, player: number): number {
  const interactionInHand = (opponent: number) =>
    table.games[opponent].hand.filter((card) =>
      table.games[opponent].answer(card),
    ).length;
  return table
    .livingOpponents(player)
    .reduce(
      (best, opponent) =>
        interactionInHand(opponent) > interactionInHand(best) ? opponent : best,
      table.livingOpponents(player)[0],
    );
}

/** Can `defender` counter this spell with a counterspell in hand and mana for it? */
function counterspellsAgainst(
  defender: Game<unknown>,
  spell: CardDef,
): CardDef[] {
  return defender.hand.filter((card) => {
    const answer = defender.answer(card);
    return (
      answer?.kind === 'counter' &&
      Game.spellOk(answer, spell) &&
      defender.canCastAnswer(card)
    );
  });
}

/** A player cast this spell (paid, on the stack): does an opponent counter it? */
export function counterSpell(
  table: PodTable,
  game: Game<unknown>,
  spell: CardDef,
): boolean {
  if (!table.answersEnabled) return false;
  const caster = table.playerOf(game);
  const weight = game.podWeight(spell);
  // Orim's Chant cast this turn: the opponent with the most interaction can't cast spells (as at the win)
  const silencedOpponent = game.isOneOpponentLockedOutOfSpells()
    ? opponentWithMostInteraction(table, caster)
    : -1;
  for (const opponent of table.opponentsOf[caster]) {
    if (!table.isAlive[opponent] || opponent === silencedOpponent) continue;
    const opponentGame = table.games[opponent];
    // (Ranger-Captain of Eos sacrificed: no counterspell, a permanent's counter ability still works)
    const possibleCounters = game.areOpponentsLockedOutOfNoncreatureSpells()
      ? []
      : counterspellsAgainst(opponentGame, spell);
    const boardCounters = opponentGame.boardCountersAgainst(spell);
    if (!possibleCounters.length && !boardCounters.length) continue;
    const casterIsBiggestThreat = table
      .livingOpponents(opponent)
      .every(
        (other) =>
          other === caster || table.threats[other] <= table.threats[caster],
      );
    const counterspellsHeld =
      opponentGame.hand.filter(
        (card) => opponentGame.answer(card)?.kind === 'counter',
      ).length + boardCounters.length;
    // Red Elemental Blast can't counter the black spell that wins with Thassa's Oracle: it is now or never
    const blueOnlyCounter =
      spell.name === THASSAS_ORACLE
        ? possibleCounters.find(
            (card) => opponentGame.answer(card)?.colour === 'blue',
          )
        : undefined;
    if (
      !blueOnlyCounter &&
      !opponentGame.podWantsToCounter(
        spell,
        weight,
        casterIsBiggestThreat,
        counterspellsHeld,
        table.settings,
      )
    )
      continue;

    if (possibleCounters.length)
      return castCounterspell(
        table,
        opponent,
        caster,
        blueOnlyCounter ?? possibleCounters[0],
        spell,
      );
    if (counterWithPermanent(table, opponent, caster, boardCounters[0], spell))
      return true;
  }
  return false;
}

/** A permanent's counter ability (Diversion Unit, Soratami Savant): not a spell, so it can't be countered back. False
 *  if it could not be used. */
function counterWithPermanent(
  table: PodTable,
  opponent: number,
  caster: number,
  source: Permanent,
  spell: CardDef,
): boolean {
  if (!table.games[opponent].useBoardCounter(source, spell)) return false;
  table.stats.answers[opponent]++;
  table.stats.countered[caster]++;
  table.sayAs(
    opponent,
    `counters ${spell.name} with ${source.card.name}'s ability`,
    'answer',
    [spell.name, source.card.name],
  );
  return true;
}

/** The opponent casts its counterspell, and the caster may counter that one. Was the spell countered? */
function castCounterspell(
  table: PodTable,
  opponent: number,
  caster: number,
  counter: CardDef,
  spell: CardDef,
): boolean {
  const casterGame = table.games[caster];
  const opponentGame = table.games[opponent];
  opponentGame.podCast(counter);
  table.stats.answers[opponent]++;
  const backupCounter = hasSplitSecond(opponentGame, counter)
    ? undefined
    : counterspellsAgainst(casterGame, counter)[0];
  if (backupCounter) {
    casterGame.podCast(backupCounter);
    casterGame.weCounteredSpell(backupCounter, counter);
    table.sayAs(
      opponent,
      `${counter.name} on ${spell.name}; ${table.playerName(caster)} counters it with ${backupCounter.name}`,
      'answer',
      [counter.name, spell.name, backupCounter.name],
    );
    return false;
  }
  table.stats.countered[caster]++;
  opponentGame.weCounteredSpell(counter, spell);
  table.sayAs(
    opponent,
    `counters ${spell.name} with ${counter.name}`,
    'answer',
    [spell.name, counter.name],
  );
  return true;
}

/** A deck found a kill without counter backup: should it go for it now? (the deck's pod policy) */
export function shouldGoForKill(table: PodTable, game: Game<unknown>): boolean {
  const player = table.playerOf(game);
  if (table.policyOf(player) !== 'window') return true;
  const noOneCanAnswer = table
    .livingOpponents(player)
    .every(
      (opponent) =>
        table.games[opponent].openMana() <= table.settings.windowMana ||
        table.games[opponent].hand.length === 0,
    );
  if (!noOneCanAnswer) game.mode = 'protected'; // keep the kill intact for the rest of the turn and look for backup
  return noOneCanAnswer;
}
