/**
 * Answers to a win that are no counterspells, and slowing the player who is ahead:
 *   - Silence, Orim's Chant and Ranger-Captain of Eos (sacrificed) in response to a spell of the winner's turn: the
 *     last spell of the line is never cast.
 *   - Endurance with Thassa's Oracle's trigger waiting: the winner's graveyard goes to the bottom of its library.
 *   - Silence or Orim's Chant in the upkeep of the player who looks furthest ahead: a turn without spells.
 */
import { hasSplitSecond } from '../card-rules/card-rules';
import { devotionToBlue } from '../card-rules/library-combo';
import { Answer } from '../game/answers';
import * as C from '../cards/cards';
import { CardDef } from '../cards/cards';
import { Game } from '../game/game';
import { Permanent, WinAttempt } from '../game/game-types';
import { PodTable } from './pod-table';

const SILENCE = 'Silence';
const SILENCE_SPELLS = [SILENCE, "Orim's Chant"];
const RANGER_CAPTAIN = 'Ranger-Captain of Eos';
const ENDURANCE = 'Endurance';
/** A player this close to its own win (Game.podClose) keeps its Silence to protect it. */
const CLOSE_TO_OUR_OWN_WIN = 0.8;

/** A line stopper an opponent used: `how` says what it does to the win (applyLineStopper). */
export interface LineStopper {
  card: string;
  target: string;
  how: 'silenced' | 'graveyard to library';
  answer: Answer;
  isAbility?: boolean;
}

const NOT_A_COUNTERSPELL: Answer = { kind: 'ability', instant: true };

/** The first line stopper this opponent can use against the win, used; null when it has none. */
export function useLineStopper(
  opponentGame: Game<unknown>,
  winner: Game<unknown>,
  attempt: WinAttempt,
): LineStopper | null {
  return (
    silenceTheLine(opponentGame, winner, attempt) ??
    returnGraveyardOfOracle(opponentGame, winner)
  );
}

/** Only a line of two spells or more: Silence is cast in response to one of them, before the last is. */
function silenceTheLine(
  opponentGame: Game<unknown>,
  winner: Game<unknown>,
  attempt: WinAttempt,
): LineStopper | null {
  const target = attempt.spells.at(-1);
  if (!target || hasSplitSecond(winner, C.get(target))) return null;
  const hasSpellToRespondTo = winner
    .spellNamesCastThisTurn()
    .some((name) => name !== target);
  if (!hasSpellToRespondTo) return null;
  const stopper = { target, how: 'silenced', answer: NOT_A_COUNTERSPELL };
  if (!winner.areOpponentsLockedOutOfNoncreatureSpells()) {
    const spell = silenceSpellWeCast(opponentGame);
    if (spell) return { ...stopper, how: 'silenced', card: spell.name };
  }
  const captain = opponentGame.findPermanent(RANGER_CAPTAIN);
  if (!captain || C.get(target).isCreature) return null;
  opponentGame.sacrifice(captain);
  return {
    ...stopper,
    how: 'silenced',
    card: RANGER_CAPTAIN,
    isAbility: true,
  };
}

function silenceSpellWeCast(game: Game<unknown>): CardDef | null {
  const spell = game.hand.find(
    (card) => SILENCE_SPELLS.includes(card.name) && game.canCastAnswer(card),
  );
  return spell && game.podCast(spell) ? spell : null;
}

/** Endurance ({1}{G}{G}, or evoked by exiling a green card), when the graveyard is larger than Oracle's devotion.
 *  CHECK WHEN ANOTHER DECK PLAYS IT: it isn't used against graveyard loops (Underworld Breach), nor on its own
 *  controller's graveyard. */
function returnGraveyardOfOracle(
  opponentGame: Game<unknown>,
  winner: Game<unknown>,
): LineStopper | null {
  const endurance = opponentGame.hand.find((card) => card.name === ENDURANCE);
  if (!endurance || winner.wonTheGameBy !== 'Oracle') return null;
  const libraryAfter = winner.library.length + winner.graveyard.length;
  if (devotionToBlue(winner) >= libraryAfter) return null;
  if (!castEndurance(opponentGame, endurance)) return null;
  return {
    card: ENDURANCE,
    target: 'the graveyard',
    how: 'graveyard to library',
    answer: NOT_A_COUNTERSPELL,
  };
}

function castEndurance(game: Game<unknown>, endurance: CardDef): boolean {
  if (game.canCastAnswer(endurance)) {
    const cost = game.answerCost(endurance);
    if (!game.pay(cost, true)) return false;
    game.takeCard(endurance, 'hand');
    game.weCastSpellSpending(endurance, cost.manaValue);
    game.putOntoBattlefield(new Permanent(endurance, null));
    return true;
  }
  const greenCard = game.hand
    .filter((card) => card !== endurance && C.coloursOf(card).includes('G'))
    .sort((first, second) => game.cardValue(first) - game.cardValue(second))[0];
  const evokeCost = new C.Cost();
  if (!greenCard || !game.isSpellAllowedByStax(endurance, evokeCost, true))
    return false;
  game.moveCard(greenCard, 'hand', 'exile');
  game.moveCard(endurance, 'hand', 'graveyard');
  game.weCastSpellSpending(endurance, 0);
  return true;
}

/** The stopper stands: what it does to the winner, whose turn goes on. */
export function applyLineStopper(
  table: PodTable,
  winner: Game<unknown>,
  owner: number,
  stopper: { card: string; target: string; how: string },
): void {
  if (stopper.how === 'graveyard to library') {
    const graveyard = winner.graveyard.slice();
    for (const card of graveyard) winner.takeCard(card, 'graveyard');
    table.random.shuffle(graveyard);
    winner.putCards(graveyard, 'library');
    winner.podWinStopped();
    return;
  }
  lockOutOfSpells(table, winner, owner, stopper.card);
  winner.podLose(stopper.target, 'countered');
  // (it was never cast: back from where a countered spell goes)
  const neverCast = winner.graveyard.find(
    (card) => card.name === stopper.target,
  );
  if (neverCast) winner.moveCard(neverCast, 'graveyard', 'hand');
  winner.podWinStopped();
}

/** The silenced players cast no spells for the rest of this turn (pod.ts ends it): Silence and Ranger-Captain stop
 *  every opponent of `owner`, Orim's Chant only the player whose turn it is. */
function lockOutOfSpells(
  table: PodTable,
  activeGame: Game<unknown>,
  owner: number,
  cardName: string,
): void {
  const silenced =
    cardName === "Orim's Chant"
      ? [activeGame]
      : table.livingOpponents(owner).map((player) => table.games[player]);
  for (const game of silenced)
    if (cardName === RANGER_CAPTAIN)
      game.turnWeCantCastNoncreatureSpells = game.turn;
    else game.turnWeCantCastSpells = game.turn;
}

/** At the start of `player`'s turn: an opponent casts Silence when that player looks furthest ahead by a clear margin
 *  (settings.silenceLeaderAt times the next player's threat). */
export function silenceTheLeaderInUpkeep(
  table: PodTable,
  player: number,
): void {
  if (!table.answersEnabled || !isFarAhead(table, player)) return;
  for (const opponent of table.livingOpponents(player)) {
    const opponentGame = table.games[opponent];
    if (opponentGame.podClose() >= CLOSE_TO_OUR_OWN_WIN) continue;
    const spell = silenceSpellWeCast(opponentGame);
    if (!spell) continue;
    const leader = table.games[player];
    lockOutOfSpells(table, leader, opponent, spell.name);
    leader.turnWeCantCastSpells = leader.turn + 1; // (its turn number goes up as its turn begins)
    table.stats.answers[opponent]++;
    table.sayAs(
      opponent,
      `${spell.name} in ${table.playerName(player)}'s upkeep: no spells this turn`,
      'answer',
      [spell.name],
    );
    return;
  }
}

function isFarAhead(table: PodTable, player: number): boolean {
  const nextThreat = Math.max(
    ...table.livingOpponents(player).map((other) => table.threats[other]),
  );
  return table.threats[player] >= table.settings.silenceLeaderAt * nextThreat;
}
