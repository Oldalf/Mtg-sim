/** Everything Kefka's AI may do now, with a score each (higher first). */
import { COMBO_PIECES, HOLD, KEFKA, THE_ONE_RING, TUTORS } from './cards';
import type { KefkaGame } from './game';
import { CardDef, Cost } from '../../engine/cards/cards';
import { REANIMATION_SPELLS, RITUALS } from '../../engine/cards/card-facts';
import { Candidate } from '../../engine/game/game-types';
import { devotionToBlue } from '../../engine/card-rules/library-combo';
import { firstMin } from '../../engine/util/lists';
import { UNDERWORLD_BREACH } from '../../engine/game/alternative-casts';
import {
  breachLoopThatWins,
  hasBreachLoopPieces,
  playBreachLoop,
} from './breach-loop';

/** The combo and a win by Thassa's Oracle come before everything else. */
const COMBO_SCORE = 100;
/** A tutor while a piece of the combo is missing, and otherwise. */
const TUTOR_FOR_MISSING_PIECE_SCORE = 85;
const TUTOR_SCORE = 35;
const KEFKA_TRANSFORM_SCORE = 45;
/** The One Ring's draw costs no mana: early, so the cards drawn can still be played. */
const THE_ONE_RING_SCORE = 90;
/** The One Ring stops drawing at this many burden counters (1 + 2 + 3 + 4 cards drawn; then 4 life each upkeep). */
const MOST_BURDEN_COUNTERS = 4;
/** Kefka, Ruler of Ruin draws a card for each life an opponent loses on our turn, and the draw is not optional: the
 *  transform waits for this many cards in the library. */
const LIBRARY_NEEDED_TO_TRANSFORM = 50;
/** Gamble discards a random card after it finds one: only from a hand this big (Gamble counted), so the card found
 *  is lost one time in five at most. */
const HAND_SIZE_FOR_GAMBLE = 5;

type AddCandidate = (
  score: number,
  cost: Cost,
  isInstantOrSorcery: boolean,
  action: () => boolean,
  rockCard?: CardDef,
  isPaidInItsAction?: boolean,
) => void;

export function buildCandidates(game: KefkaGame, main2: boolean): Candidate[] {
  const candidates: Candidate[] = [];
  const add: AddCandidate = (
    score,
    cost,
    isInstantOrSorcery,
    action,
    rock,
    isPaidInItsAction,
  ) =>
    candidates.push({
      score,
      cost,
      isInstantOrSorcery,
      action,
      rock,
      isPaidInItsAction,
    });

  for (const commander of game.command.slice())
    add(
      95,
      game.commanderCost(commander, game.effectiveCost(commander)),
      false,
      () => game.castPerm(commander, true),
    );
  addComboCandidates(game, add);
  const seenNames = new Set<string>();
  for (const card of game.hand.slice()) {
    // (the rituals are the engine's: cast only when they pay for a play)
    if (
      seenNames.has(card.name) ||
      card.land !== null ||
      HOLD.has(card.name) ||
      RITUALS.has(card.name)
    )
      continue;
    seenNames.add(card.name);
    if (COMBO_PIECES.includes(card.name)) continue;
    addHandCardCandidate(game, card, add);
  }
  addTheOneRingDraw(game, add);
  if (main2) addKefkaTransform(game, add);
  return candidates;
}

/** The combo: the spell that exiles the library, then Thassa's Oracle, with the mana for both. Thassa's Oracle alone
 *  when our devotion to blue (its own {U}{U} too) covers the library. */
function addComboCandidates(game: KefkaGame, add: AddCandidate): void {
  addReanimatedOracleCombo(game, add);
  addBreachLoop(game, add);
  const oracle = game.oracleInHand();
  if (!oracle) return;
  const oracleCost = game.effectiveCost(oracle);
  const devotionWithOracle = devotionToBlue(game) + oracle.cost.blue;
  if (devotionWithOracle >= game.library.length)
    add(COMBO_SCORE, oracleCost, false, () => {
      game.oracleCameBy = 'cast';
      return game.castPerm(oracle);
    });
  const exiler = game.libraryExilerInHand();
  // (always as soon as it can, also in a pod: waiting for the opponents' hands to shrink won less, PLAN.md)
  if (!exiler) return;
  // (two spells: tried on a copy first, so a failed Oracle never leaves the library exiled)
  add(
    COMBO_SCORE,
    game.effectiveCost(exiler).plus(oracleCost),
    true,
    () => {
      if (!game.castInstantOrSorcery(exiler)) return false;
      // (a forced discard while the exiler was cast may have taken it)
      if (!game.hand.includes(oracle)) return false;
      game.oracleCameBy = 'cast';
      return game.castPerm(oracle);
    },
    undefined,
    true,
  );
}

/** Win line 2: Underworld Breach, Lion's Eye Diamond and Brain Freeze (breach-loop.ts). Offered whenever the pieces
 *  are there (the planner's copies, with a shuffled library, must see the same list); the action plays it only when a
 *  copy of the game wins with it, else it does nothing and returns false. */
function addBreachLoop(game: KefkaGame, add: AddCandidate): void {
  if (!hasBreachLoopPieces(game)) return;
  const breachInHand = game.hand.find(
    (card) => card.name === UNDERWORLD_BREACH,
  );
  const cost = breachInHand ? game.effectiveCost(breachInHand) : new Cost();
  const playIfItWins = () => {
    const loop = breachLoopThatWins(game);
    return !!loop && playBreachLoop(game, loop.millsUsFirst);
  };
  add(COMBO_SCORE, cost, false, playIfItWins, undefined, true);
}

/** Thassa's Oracle binned or discarded: the exiler, then Reanimate brings it back (its enter trigger wins). */
function addReanimatedOracleCombo(game: KefkaGame, add: AddCandidate): void {
  const reanimate = game.reanimateForOracle();
  const exiler = game.libraryExilerInHand();
  if (!reanimate || !exiler) return;
  const cost = game.effectiveCost(exiler).plus(game.effectiveCost(reanimate));
  add(
    COMBO_SCORE,
    cost,
    true,
    () => {
      if (!game.castInstantOrSorcery(exiler)) return false;
      game.oracleCameBy = 'reanimate';
      return game.castInstantOrSorcery(reanimate);
    },
    undefined,
    true,
  );
}

function addHandCardCandidate(
  game: KefkaGame,
  card: CardDef,
  add: AddCandidate,
): void {
  const cost = game.effectiveCost(card);
  const cast = () =>
    card.isInstantOrSorcery
      ? game.castInstantOrSorcery(card)
      : game.castPerm(card);
  if (TUTORS.includes(card.name)) {
    if (card.name === 'Diabolic Intent' && !hasCreatureToSacrifice(game))
      return;
    if (card.name === 'Gamble' && !isGambleSafe(game)) return;
    add(
      game.isComboPieceMissing() ? TUTOR_FOR_MISSING_PIECE_SCORE : TUTOR_SCORE,
      cost,
      true,
      cast,
    );
    return;
  }
  // reanimation: only with a creature card in the graveyard worth it
  if (REANIMATION_SPELLS[card.name]) {
    if (game.reanimateForOracle()) return; // kept for the combo
    const best = game.bestCreatureInGraveyard();
    if (best)
      add(
        Math.min(90, game.battlefieldValue(best)),
        cost,
        card.isInstantOrSorcery,
        cast,
      );
    return;
  }
  if (card.isInstantOrSorcery) {
    add(30, cost, true, cast);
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

/** Gamble's random discard may hit the card it found: only with a big enough hand. */
function isGambleSafe(game: KefkaGame): boolean {
  return game.hand.length >= HAND_SIZE_FOR_GAMBLE;
}

/** Diabolic Intent sacrifices the creature we want least: not Kefka, and not a creature worth more than a tutor. */
function hasCreatureToSacrifice(game: KefkaGame): boolean {
  const creatures = game.creatures();
  if (!creatures.length) return false;
  const leastWanted = firstMin(creatures, (creature) =>
    game.battlefieldValue(creature.card),
  );
  return leastWanted.card.name !== KEFKA;
}

/** The One Ring: tap it to draw (one more card each time), until the burden's life loss at each upkeep would grow
 *  past MOST_BURDEN_COUNTERS. */
function addTheOneRingDraw(game: KefkaGame, add: AddCandidate): void {
  const ring = game.findPermanent(THE_ONE_RING);
  if (ring && !ring.tapped && (ring.otherCounters ?? 0) < MOST_BURDEN_COUNTERS)
    add(THE_ONE_RING_SCORE, new Cost(), false, () =>
      game.activateAbility(ring, 'draw'),
    );
}

/** Second main phase, with eight mana spare: Kefka becomes Kefka, Ruler of Ruin. */
function addKefkaTransform(game: KefkaGame, add: AddCandidate): void {
  const kefka = game.findPermanent(KEFKA);
  if (!kefka || kefka.transformed) return;
  if (game.library.length < LIBRARY_NEEDED_TO_TRANSFORM) return;
  add(KEFKA_TRANSFORM_SCORE, Cost.parse('{8}'), false, () =>
    game.activateAbility(kefka, 'transform'),
  );
}
