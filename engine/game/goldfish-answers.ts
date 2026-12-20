/**
 * The interactive goldfish (cEDH, step 13 C4): the goldfish opponents hold answers, the playgroup's interaction, and
 * cast them at our
 * win attempt. The table is dealt `goldfish_answers_start` answers (the opening hands) and draws
 * `goldfish_answers_per_cycle` more at each cycle of their turns (a fraction adds up: 0.5 is one every other cycle).
 * Both 0 (the default): nothing happens and nothing is drawn, so a game is the same as before.
 *
 * At a win attempt (GameCore.podAnswersWin, called by developWin after a win), the deck's winAttempt() names what the
 * win needs: the spells cast for it and the permanents it uses. The opponents answer with enough held answers to beat
 * our backup (our counterspells): a counterspell on one of the spells, instant removal on one of the permanents, an
 * ability counter (Stifle, Tishana's Tidebinder) on one of the permanents whose abilities the win uses. We
 * counter what we can (Game.podBurnCounters); if one answer still stands, the piece it hit is lost
 * (Game.podLose), the opponents' life goes back to before the combo (Game.podWinStopped), and the turn goes on. Every
 * answer cast is spent. The goldfish opponents always have the mana for their answers.
 *
 * The answers are drawn with their own random numbers (a state started from a copy of the game's Rng), so the deck's
 * shuffles and draws are the same whatever the settings.
 */
import * as C from '../cards/cards';
import { ANSWERS, Answer, canAnswerAWin } from './answers';
import type { Game } from './game';
import type { Permanent, WinAttempt } from './game-types';
import {
  answerHitsPermanentTypes,
  answerHitsSpell,
  counterableSpellsOf,
} from './pod-answers';

/** The interaction the goldfish opponents draw, with how often each is drawn (its share of the pool). Plain data:
 *  change it to change the table. The pool is the interaction of Pontus's playgroup's cEDH decks (2026-12-09), one
 *  share each. A card that is neither in ANSWERS (engine/game/answers.ts) nor in GOLDFISH_ONLY_ANSWERS is drawn but
 *  never stops a win: it is sorcery speed, or it does something else (a wipe, graveyard hate, a discard). */
export const GOLDFISH_ANSWER_POOL: Record<string, number> = {
  // counterspells
  'Force of Will': 1,
  'Force of Negation': 1,
  'Fierce Guardianship': 1,
  'Pact of Negation': 1,
  'Mindbreak Trap': 1,
  'Swan Song': 1,
  Flusterstorm: 1,
  Miscast: 1,
  'Mental Misstep': 1,
  "An Offer You Can't Refuse": 1,
  'Aven Interrupter': 1,
  'Sink into Stupor': 1,
  Pyroblast: 1,
  'Red Elemental Blast': 1,
  // instant removal
  'Swords to Plowshares': 1,
  'Lightning Bolt': 1,
  Pyrokinesis: 1,
  'Orcish Bowmasters': 1,
  Snap: 1,
  'Into the Flood Maw': 1,
  'Chain of Vapor': 1,
  'Otawara, Soaring City': 1,
  'Boseiju, Who Endures': 1,
  "Archdruid's Charm": 1,
  'Force of Vigor': 1,
  "Nature's Claim": 1,
  // never stop a win
  'Toxic Deluge': 1,
  Fury: 1,
  Endurance: 1,
  'Kefka, Court Mage': 1,
  Terastodon: 1,
  Manglehorn: 1,
  'Apex Altisaur': 1,
  'Witch Enchanter': 1,
};

/** Answers only the goldfish table casts: the channel lands (a pod never casts a land as an answer) and Lightning
 *  Bolt (a deck that plays it, Azula, burns players with it: not an answer there). */
export const GOLDFISH_ONLY_ANSWERS: Record<string, Answer> = {
  'Lightning Bolt': {
    kind: 'removal',
    instant: true,
    hits: ['creature'],
    how: 'destroy',
    maxToughness: 3,
  },
  'Otawara, Soaring City': {
    kind: 'removal',
    instant: true,
    hits: ['creature', 'artifact', 'enchantment', 'planeswalker'],
    how: 'bounce',
    isNotASpell: true,
  },
  'Boseiju, Who Endures': {
    kind: 'removal',
    instant: true,
    isNotASpell: true,
    hits: ['artifact', 'enchantment', 'land'],
    how: 'destroy',
    not: ['basic'],
  },
};

/** Park-Miller: the next state of the answers' own random numbers. */
const nextState = (state: number) => (state * 48271) % 2147483647;

/** Are the goldfish opponents holding answers in this game (either setting above 0)? */
export function hasGoldfishAnswers(game: Game<unknown>): boolean {
  return (
    ((game.config.goldfish_answers_start as number) ?? 0) > 0 ||
    ((game.config.goldfish_answers_per_cycle as number) ?? 0) > 0
  );
}

/** Draws one answer of the pool for the table. */
function drawGoldfishAnswer(game: Game<unknown>): void {
  if (game.goldfishAnswerState === 0)
    game.goldfishAnswerState = 1 + game.rng.clone().below(2147483646);
  game.goldfishAnswerState = nextState(game.goldfishAnswerState);
  const names = Object.keys(GOLDFISH_ANSWER_POOL);
  const totalWeight = names.reduce(
    (total, name) => total + GOLDFISH_ANSWER_POOL[name],
    0,
  );
  let roll = game.goldfishAnswerState % totalWeight;
  for (const name of names) {
    roll -= GOLDFISH_ANSWER_POOL[name];
    if (roll < 0) {
      game.goldfishAnswers.push(name);
      return;
    }
  }
}

/** The opening hands' answers, once. */
function dealOpeningAnswers(game: Game<unknown>): void {
  if (game.areGoldfishAnswersDealt) return;
  game.areGoldfishAnswersDealt = true;
  const start = (game.config.goldfish_answers_start as number) ?? 0;
  for (let i = 0; i < start; i++) drawGoldfishAnswer(game);
}

/** A cycle of the goldfish opponents' turns: they draw their answers. */
export function drawGoldfishAnswersForCycle(game: Game<unknown>): void {
  if (!hasGoldfishAnswers(game)) return;
  dealOpeningAnswers(game);
  game.goldfishAnswerCredit +=
    (game.config.goldfish_answers_per_cycle as number) ?? 0;
  while (game.goldfishAnswerCredit >= 1) {
    game.goldfishAnswerCredit -= 1;
    drawGoldfishAnswer(game);
  }
}

/** One answer the table cast at our win attempt. */
interface GoldfishAnswerUsed {
  card: string;
  answer: Answer;
  target: string;
  how: string;
}

const isBlueOrBlack = (cardName: string): boolean =>
  C.get(cardName).isBlue || C.get(cardName).isBlack;

/** What this held answer would hit in the win attempt, or null. */
function answerUse(
  game: Game<unknown>,
  card: string,
  attempt: WinAttempt,
): GoldfishAnswerUsed | null {
  const answer = ANSWERS[card] ?? GOLDFISH_ONLY_ANSWERS[card];
  if (!answer || !canAnswerAWin(answer)) return null;
  if (!answer.isNotASpell && game.areOpponentsLockedOutOfSpells()) return null;
  if (game.areBlueAndBlackAnswersStopped() && isBlueOrBlack(card)) return null;
  if (
    !answer.isNotASpell &&
    game.areOpponentsLockedOutOfNoncreatureSpells() &&
    !C.get(card).isCreature
  )
    return null;
  if (answer.kind === 'counter') {
    const target = counterableSpellsOf(game, attempt).find((name) =>
      answerHitsSpell(answer, C.get(name)),
    );
    if (target) return { card, answer, target, how: 'countered' };
    // Pyroblast's other mode: destroy a permanent
    return answer.hits ? permanentAnswerUse(game, card, answer, attempt) : null;
  }
  if (answer.kind === 'ability') {
    const target = (attempt.abilities ?? []).find((name) =>
      game.battlefield.some((ours) => ours.card.name === name),
    );
    return target
      ? { card, answer, target, how: answer.how ?? 'stifled' }
      : null;
  }
  return permanentAnswerUse(game, card, answer, attempt);
}

/** What this removal would take of the win's permanents (those it uses, then those whose abilities it uses), or
 *  null. */
function permanentAnswerUse(
  game: Game<unknown>,
  card: string,
  answer: Answer,
  attempt: WinAttempt,
): GoldfishAnswerUsed | null {
  let permanent: Permanent | undefined;
  for (const name of [...attempt.perms, ...(attempt.abilities ?? [])]) {
    permanent = game.battlefield.find(
      (ours) =>
        ours.card.name === name &&
        answerHitsPermanentTypes(answer, ours.card.types) &&
        game.podCanTarget(ours, answer),
    );
    if (permanent) break;
  }
  return permanent
    ? {
        card,
        answer,
        target: permanent.card.name,
        how: answer.how ?? 'destroy',
      }
    : null;
}

/** Our win attempt against the goldfish opponents' answers. True when it was stopped (the turn goes on). */
export function answerWinWithGoldfishAnswers(game: Game<unknown>): boolean {
  dealOpeningAnswers(game);
  const attempt = game.winAttempt();
  if (
    !attempt ||
    (!attempt.spells.length &&
      !attempt.perms.length &&
      !attempt.abilities?.length)
  )
    return false;
  const answersNeeded = attempt.backup + 1;
  const used: GoldfishAnswerUsed[] = [];
  for (const card of game.goldfishAnswers.slice()) {
    if (used.length >= answersNeeded) break;
    const use = answerUse(game, card, attempt);
    if (!use) continue;
    used.push(use);
    game.goldfishAnswers.splice(game.goldfishAnswers.indexOf(card), 1);
  }
  if (!used.length) return false;
  game.sayHighlight(
    `the opponents answer the win: ${used.map((use) => `${use.card} on ${use.target}`).join(', ')}`,
  );
  const counteredBack = game.podBurnCounters(
    used.slice(0, attempt.backup).map((use) => use.card),
  );
  for (let i = 0; i < counteredBack.length; i++)
    game.say(`we counter ${used[i].card} with ${counteredBack[i]}`);
  const notCountered = used.slice(counteredBack.length);
  const mayTurn =
    notCountered.length > 0 &&
    game.podCanTurnEveryCounterspell(notCountered.map((use) => use.answer));
  const standing: GoldfishAnswerUsed[] = [];
  for (const use of notCountered) {
    const turnedBy = mayTurn ? game.podTurnCounterspell(use.answer) : null;
    if (turnedBy) game.say(`we turn ${use.card} away with ${turnedBy}`);
    else standing.push(use);
  }
  if (!standing.length) return false;
  const stopper = standing[0];
  game.goldfishWinsStopped += 1;
  loseAnsweredPiece(game, stopper);
  game.podWinStopped();
  game.sayHighlight(
    `the win is stopped: ${stopper.card} on ${stopper.target}; we play on`,
  );
  return true;
}

/** What the answer that stopped the win takes: a Stifle only stops it (the pieces stay); a countered spell that is
 *  already on the battlefield (cast this turn for the win) goes to the graveyard, as if it never resolved (its enter
 *  triggers stay done); otherwise the piece is lost as in a pod (podLose). */
function loseAnsweredPiece(
  game: Game<unknown>,
  stopper: GoldfishAnswerUsed,
): void {
  if (stopper.how === 'stifled') return;
  const permanent = game.battlefield.find(
    (ours) => ours.card.name === stopper.target && !ours.token,
  );
  if (stopper.how === 'countered' && permanent)
    game.podRemove(permanent, 'destroy');
  else game.podLose(stopper.target, stopper.how, stopper.answer);
}
