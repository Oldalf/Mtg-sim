/** Everything Blue Farm's AI may do now, with a score each (higher first). */
import {
  HOLD,
  INTUITION,
  NECRODOMINANCE,
  NECROPOTENCE,
  PROTECTION_FIRST,
  TUTORS,
  WISHCLAW_TALISMAN,
} from './cards';
import { AD_NAUSEAM, isAdNauseamWorthCastingNow } from './ad-nauseam';
import { drawEngineCandidates, isRefillWorthCasting } from './draw-engine-line';
import { castBorneWith, manaBeforeBorneThatWins } from './end-step-win';
import { handThatWinsNextTurn } from './winning-hand';
import type { BlueFarmGame } from './game';
import { CardDef, Cost } from '../../engine/cards/cards';
import { RITUALS } from '../../engine/cards/card-facts';
import { bargainedBeseechCandidates } from '../../engine/game/bargained-beseech';
import { winLineCandidates } from '../../engine/game/win-line';
import { Candidate } from '../../engine/game/game-types';
import { firstMin } from '../../engine/util/lists';
import {
  ORACLE_COMBO_PIECES,
  oracleComboCandidates,
} from '../../engine/game/oracle-combo-deck';

const COMMANDER_SCORE = 95;
/** A tutor while a piece of a win line is missing, and otherwise. */
const TUTOR_FOR_MISSING_PIECE_SCORE = 85;
const TUTOR_SCORE = 35;
const INSTANT_OR_SORCERY_SCORE = 30;
/** Gamble discards a random card after it finds one: only from a hand this big (Gamble counted), so the card found
 *  is lost one time in five at most. */
const HAND_SIZE_FOR_GAMBLE = 5;
/** Wheel of Fortune refills a hand this small or smaller (Wheel counted): the primer casts it late, as a payoff. */
const HAND_SIZE_FOR_WHEEL = 2;
const BORNE_FOR_THE_WIN_SCORE = 100;

type AddCandidate = (
  score: number,
  cost: Cost,
  isInstantOrSorcery: boolean,
  action: () => boolean,
  rockCard?: CardDef,
) => void;

export function buildCandidates(
  game: BlueFarmGame,
  _main2: boolean,
): Candidate[] {
  if (game.isInOurEndStep) return buildOurEndStepCandidates(game);
  const candidates: Candidate[] = [];
  const add: AddCandidate = (score, cost, isInstantOrSorcery, action, rock) =>
    candidates.push({ score, cost, isInstantOrSorcery, action, rock });

  for (const commander of game.command.slice())
    add(
      COMMANDER_SCORE,
      game.commanderCost(commander, game.effectiveCost(commander)),
      false,
      () => game.castPermanent(commander, true),
    );
  const comboCandidates = oracleComboCandidates(game);
  candidates.push(
    ...comboCandidates,
    ...withProtectionFirst(game, comboCandidates),
  );
  candidates.push(
    ...winLineCandidates(game),
    ...bargainedBeseechCandidates(game),
    ...drawEngineCandidates(game),
  );
  const seenNames = new Set<string>();
  for (const card of game.hand.slice()) {
    // (the rituals are the engine's: cast only when they pay for a play)
    if (
      seenNames.has(card.name) ||
      card.land !== null ||
      HOLD.has(card.name) ||
      RITUALS.has(card.name) ||
      ORACLE_COMBO_PIECES.includes(card.name)
    )
      continue;
    seenNames.add(card.name);
    addHandCardCandidate(game, card, add);
  }
  return candidates;
}

/** A pod: each combo candidate again, with protection cast first, when we can pay for both (the primer protects its
 *  win). Scored one higher, so it is taken over the bare combo whenever it can be paid for. */
function withProtectionFirst(
  game: BlueFarmGame,
  comboCandidates: Candidate[],
): Candidate[] {
  if (!game.isPodGame() || game.areOpponentsLockedOutOfSpells()) return [];
  const protection = PROTECTION_FIRST.map((name) =>
    game.hand.find((card) => card.name === name),
  ).find((card) => card !== undefined);
  if (!protection) return [];
  const protectionCost = game.effectiveCost(protection);
  const castProtection = () =>
    protection.isInstantOrSorcery
      ? game.castInstantOrSorcery(protection)
      : game.castPermanent(protection);
  return comboCandidates
    .filter((combo) => game.canPay(combo.cost.plus(protectionCost)))
    .map((combo) => ({
      ...combo,
      score: combo.score + 1,
      cost: combo.cost.plus(protectionCost),
      isPaidInItsAction: true,
      action: () => castProtection() && combo.action(),
    }));
}

function addHandCardCandidate(
  game: BlueFarmGame,
  card: CardDef,
  add: AddCandidate,
): void {
  const cost = game.effectiveCost(card);
  const cast = () =>
    card.isInstantOrSorcery
      ? game.castInstantOrSorcery(card)
      : game.castPermanent(card);
  if (!isWorthCastingNow(game, card)) return;
  if (card.name === WISHCLAW_TALISMAN) {
    // cast and activated at once ({1} more): a tutor, then an opponent has it
    add(tutorScore(game), cost.plus(new Cost(1)), false, () =>
      game.wishclaw(card),
    );
    return;
  }
  if (TUTORS.includes(card.name)) {
    if (card.name === 'Diabolic Intent' && !hasCreatureToSacrifice(game))
      return;
    if (card.name === 'Gamble' && game.hand.length < HAND_SIZE_FOR_GAMBLE)
      return;
    add(tutorScore(game), cost, true, cast);
    return;
  }
  if (card.isInstantOrSorcery) {
    add(INSTANT_OR_SORCERY_SCORE, cost, true, cast);
    return;
  }
  add(
    game.battlefieldValue(card),
    cost,
    false,
    cast,
    card.rock ? card : undefined,
  );
}

/** The primer's timing for the cards that waste themselves when cast early. */
function isWorthCastingNow(game: BlueFarmGame, card: CardDef): boolean {
  switch (card.name) {
    case AD_NAUSEAM:
      return isAdNauseamWorthCastingNow(game, card);
    case 'Wheel of Fortune':
      return game.hand.length <= HAND_SIZE_FOR_WHEEL;
    case INTUITION:
      // (only with Breach to escape the two cards binned: game.ts intuitionPile)
      return game.hasBreach() && game.breachLoopPiecesMissing().length > 0;
    case NECRODOMINANCE:
    case NECROPOTENCE:
      return isRefillWorthCasting(game, card);
    case 'Mox Diamond':
      // (it discards a land as it enters, or goes to the graveyard)
      return game.hand.some((other) => other.land !== null);
    default:
      return true;
  }
}

/** Our own end step (engine/game/instant-speed.ts: playOurEndStep), after a draw engine's cards came: Borne Upon a Wind
 *  when a win line can follow it (end-step-win.ts), then that line. */
function buildOurEndStepCandidates(game: BlueFarmGame): Candidate[] {
  if (game.sorceriesHaveFlashThisTurn) {
    const comboCandidates = oracleComboCandidates(game);
    return [
      ...comboCandidates,
      ...withProtectionFirst(game, comboCandidates),
      ...winLineCandidates(game),
    ];
  }
  game.winningHandForExtraTurn = winningHandForFinalFortune(game);
  const manaCards = manaBeforeBorneThatWins(game);
  if (!manaCards) return [];
  return [
    {
      score: BORNE_FOR_THE_WIN_SCORE,
      cost: new Cost(),
      isInstantOrSorcery: true,
      isPaidInItsAction: true,
      action: () => castBorneWith(game, manaCards),
    },
  ];
}

/** Final Fortune after a big draw: the hand its extra turn would win with. */
function winningHandForFinalFortune(game: BlueFarmGame): CardDef[] | null {
  const maximumHandSize = game.maximumHandSize();
  return game.hand.length > maximumHandSize &&
    game.hand.some((card) => card.name === 'Final Fortune')
    ? handThatWinsNextTurn(game, maximumHandSize)
    : null;
}

function tutorScore(game: BlueFarmGame): number {
  const isPieceMissing =
    game.breachLoopPiecesMissing().length > 0 ||
    game.winPiecesMissing().length > 0;
  return isPieceMissing ? TUTOR_FOR_MISSING_PIECE_SCORE : TUTOR_SCORE;
}

/** Diabolic Intent sacrifices the creature we want least: not a commander (they draw our cards). */
function hasCreatureToSacrifice(game: BlueFarmGame): boolean {
  const creatures = game.creatures();
  if (!creatures.length) return false;
  const leastWanted = firstMin(creatures, (creature) =>
    game.battlefieldValue(creature.card),
  );
  return !game.isCommander(leastWanted);
}
