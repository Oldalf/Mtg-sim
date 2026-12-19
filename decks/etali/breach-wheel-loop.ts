/**
 * The primer's Win 4, the storm recovery: Underworld Breach + Wheel of Fortune + Jeska's Will. With Breach out every
 * nonland card in our graveyard has escape (its mana cost and three other cards exiled: the engine's
 * castWithBreachEscape), and an escaped instant or sorcery goes back to the graveyard. Jeska's Will escaped makes {R}
 * for each card in an opponent's hand (7 after a Wheel) for {2}{R}: four up each time, while the graveyard pays its
 * escape. Wheel of Fortune refills the graveyard (our hand is discarded) and draws seven. Rituals in hand are cast
 * before a Wheel discards them; out of mana, Lion's Eye Diamond is escaped for {0} and sacrificed for three (Kefka's
 * Breach loop, engine/game/breach-loop.ts): with it the Wheels pay for themselves, so Jeska's Will is not needed.
 * Without a Wheel, Gamble (from hand or escaped) finds it. The rounds dig the library until another loop is assembled: Food Chain and Squee, or
 * Dualcaster Mage and a clone spell (game.ts declares it).
 *
 * The line is played on a copy first (breachWheelLoopWins); the candidate is offered only when the copy wins.
 */
import { CardDef, Cost } from '../../engine/cards/cards';
import {
  UNDERWORLD_BREACH,
  canEscapeWithBreach,
  castWithBreachEscape,
} from '../../engine/game/alternative-casts';
import {
  FOOD_CHAIN,
  GAMBLE,
  JESKAS_WILL,
  LIONS_EYE_DIAMOND,
  LOOP_PIECES,
  SQUEE,
  WHEEL_OF_FORTUNE,
} from './cards';
import type { EtaliGame } from './game';
import {
  DUALCASTER_MAGE,
  HASTY_CLONE_SPELLS,
} from '../../engine/card-rules/dualcaster-and-clone-spells';
import type { PlayableExileEntry } from '../../engine/game/playable-exile';

/** The rituals the loop casts from hand (Geosurge's mana is for artifact and creature spells only). */
const RITUALS_FOR_THE_LOOP = [
  'Desperate Ritual',
  'Pyretic Ritual',
  'Rite of Flame',
  'Seething Song',
];
/** Cards an escape exiles from the graveyard. */
const CARDS_EXILED_TO_ESCAPE = 3;
/** Lion's Eye Diamond's mana. */
const DIAMOND_MANA = 3;
/** Wheel of Fortune draws this many: with fewer left in our library it would lose us the game. */
const WHEEL_DRAWS = 7;
/** More casts than any loop needs. */
const MOST_CASTS = 120;
/** Food Chain and then Squee: {2}{R} each. */
const FOOD_CHAIN_AND_SQUEE_MANA = 6;

/** The cards an escape never exiles: the loop's own and the other loops' pieces (Gamble only while it is to find
 *  Wheel of Fortune). */
const KEPT_BY_THE_BREACH_LOOP = new Set([
  ...LOOP_PIECES,
  WHEEL_OF_FORTUNE,
  JESKAS_WILL,
  LIONS_EYE_DIAMOND,
]);

export function isKeptByTheBreachLoop(game: EtaliGame, card: CardDef): boolean {
  if (card.name === GAMBLE) return !isInHandOrGraveyard(game, WHEEL_OF_FORTUNE);
  return KEPT_BY_THE_BREACH_LOOP.has(card.name);
}

/** Are the pieces where the loop can use them: Breach in hand or out; Wheel of Fortune in hand or in the graveyard,
 *  or Gamble there to find it; and mana for the Wheels: Jeska's Will in hand or in the graveyard, or Lion's Eye
 *  Diamond there or out? (Cheap: checked before the copy is played.) */
export function hasBreachWheelPieces(game: EtaliGame): boolean {
  return (
    (game.isOnBattlefield(UNDERWORLD_BREACH) ||
      !!findIn(game.hand, UNDERWORLD_BREACH)) &&
    (isInHandOrGraveyard(game, WHEEL_OF_FORTUNE) ||
      isInHandOrGraveyard(game, GAMBLE)) &&
    hasManaPieceForTheLoop(game)
  );
}

/** Jeska's Will in hand or in the graveyard, or Lion's Eye Diamond there or out. */
export function hasManaPieceForTheLoop(game: EtaliGame): boolean {
  return (
    isInHandOrGraveyard(game, JESKAS_WILL) ||
    isInHandOrGraveyard(game, LIONS_EYE_DIAMOND) ||
    game.isOnBattlefield(LIONS_EYE_DIAMOND)
  );
}

export function isInHandOrGraveyard(game: EtaliGame, name: string): boolean {
  return !!findIn(game.hand, name) || !!findIn(game.graveyard, name);
}

/** Does the loop, played on a copy of the game, end in a declared loop? */
export function breachWheelLoopWins(
  game: EtaliGame,
  isBeforeCombat: boolean,
): boolean {
  const copy = game.copyForSearch();
  return (
    playBreachWheelLoop(copy, isBeforeCombat) && copy.declaredLoop !== null
  );
}

/** Plays the loop: Breach, then Jeska's Will, Wheel of Fortune and rituals until another loop is declared. False
 *  when it isn't (Breach countered, or the rounds ran out of mana or graveyard). */
export function playBreachWheelLoop(
  game: EtaliGame,
  isBeforeCombat: boolean,
): boolean {
  const breachInHand = findIn(game.hand, UNDERWORLD_BREACH);
  if (
    breachInHand &&
    !game.castAsTheStartOfOurWin(() => game.castPerm(breachInHand))
  )
    return false;
  if (!game.isOnBattlefield(UNDERWORLD_BREACH)) return false;
  for (let cast = 0; cast < MOST_CASTS && !game.died; cast++) {
    if (declaresAnotherLoop(game, isBeforeCombat)) return true;
    if (castRitualFromHand(game)) continue;
    if (castJeskasWill(game)) continue;
    if (castWheel(game)) continue;
    if (castGambleForTheWheel(game)) continue;
    if (!makeManaWithDiamond(game)) break;
  }
  return false;
}

/** The other loops, once their pieces and mana are there: Dualcaster Mage and a clone spell from hand (its hasty
 *  copies attack: before combat only), or Food Chain (cast from hand, escaped or from Jeska's Will's exile) with
 *  Squee in hand, in the graveyard or in that exile. */
function declaresAnotherLoop(
  game: EtaliGame,
  isBeforeCombat: boolean,
): boolean {
  if (
    isBeforeCombat &&
    (game.goForTheDualcasterLoop() || goForTheDualcasterLoopWithEscape(game))
  )
    return true;
  const squeeInExile = playableExileEntry(game, SQUEE);
  const canCastSquee =
    game.isOnBattlefield(SQUEE) ||
    !!findIn(game.hand, SQUEE) ||
    !!findIn(game.graveyard, SQUEE) ||
    !!squeeInExile;
  if (!canCastSquee) return false;
  if (!game.isOnBattlefield(FOOD_CHAIN)) {
    if (!game.canPay(new Cost(FOOD_CHAIN_AND_SQUEE_MANA))) return false;
    const foodChainInExile = playableExileEntry(game, FOOD_CHAIN);
    const isFoodChainCast = foodChainInExile
      ? game.playFromPlayableExile(foodChainInExile)
      : castFromHandOrEscape(game, FOOD_CHAIN);
    if (!isFoodChainCast) return false;
  }
  // (Squee in hand or the graveyard is cast by the loop itself: game.ts goForTheLoop)
  if (squeeInExile && !game.isOnBattlefield(SQUEE))
    game.playFromPlayableExile(squeeInExile);
  return game.goForTheLoop();
}

/** The Dualcaster loop with a piece in the graveyard (a Wheel discarded it): escaped (Dualcaster Mage has flash: it
 *  is escaped in answer to the clone spell). */
function goForTheDualcasterLoopWithEscape(game: EtaliGame): boolean {
  if (!game.creatures().length) return false;
  const dualcasterInHand = findIn(game.hand, DUALCASTER_MAGE);
  const dualcaster =
    dualcasterInHand ?? findIn(game.graveyard, DUALCASTER_MAGE);
  const isCloneSpell = (card: CardDef) =>
    HASTY_CLONE_SPELLS.includes(card.name);
  const cloneSpellInHand = game.hand.find(isCloneSpell);
  const cloneSpell = cloneSpellInHand ?? game.graveyard.find(isCloneSpell);
  if (!dualcaster || !cloneSpell || (dualcasterInHand && cloneSpellInHand))
    return false;
  const escapedPieces = [
    ...(dualcasterInHand ? [] : [dualcaster]),
    ...(cloneSpellInHand ? [] : [cloneSpell]),
  ];
  if (cardsToExileLeft(game) < CARDS_EXILED_TO_ESCAPE * escapedPieces.length)
    return false;
  const cost = game
    .effectiveCost(cloneSpell)
    .plus(game.effectiveCost(dualcaster));
  if (!game.canPay(cost, true) || !game.pay(cost, true)) return false;
  for (const piece of escapedPieces)
    for (const exiled of game.cardsToExileForEscape(
      piece,
      CARDS_EXILED_TO_ESCAPE,
    ) ?? []) {
      game.takeCard(exiled, 'graveyard');
      game.putCard(exiled, 'exile');
    }
  game.playDualcasterLoop(
    cloneSpell,
    cloneSpellInHand ? 'hand' : 'graveyard',
    dualcaster,
    dualcasterInHand ? 'hand' : 'graveyard',
  );
  return true;
}

/** The card, exiled by Jeska's Will (or Etali) and playable now. */
function playableExileEntry(
  game: EtaliGame,
  name: string,
): PlayableExileEntry | undefined {
  return game.playableExile.find((entry) => entry.card.name === name);
}

/** Jeska's Will from hand, else escaped while the graveyard still pays for a Wheel's escape after it; only while it
 *  makes more mana than it costs. */
function castJeskasWill(game: EtaliGame): boolean {
  const jeskasWill =
    findIn(game.hand, JESKAS_WILL) ?? findIn(game.graveyard, JESKAS_WILL);
  if (
    !jeskasWill ||
    game.mostCardsInAnOpponentsHand() <=
      game.effectiveCost(jeskasWill).manaValue
  )
    return false;
  const inHand = findIn(game.hand, JESKAS_WILL);
  if (inHand)
    return (
      game.canPay(game.effectiveCost(inHand), true) &&
      game.castInstantOrSorcery(inHand)
    );
  const isWheelInHand = !!findIn(game.hand, WHEEL_OF_FORTUNE);
  const escapesToPayFor = isWheelInHand ? 1 : 2;
  if (cardsToExileLeft(game) < CARDS_EXILED_TO_ESCAPE * escapesToPayFor)
    return false;
  return escape(game, JESKAS_WILL);
}

/** Wheel of Fortune from hand, else escaped; not when it would draw us out. */
function castWheel(game: EtaliGame): boolean {
  if (game.library.length < WHEEL_DRAWS) return false;
  return castFromHandOrEscape(game, WHEEL_OF_FORTUNE);
}

/** No Wheel of Fortune in hand or in the graveyard: Gamble (from hand or escaped) finds it. A random discard of the Wheel leaves it in the graveyard to escape. */
function castGambleForTheWheel(game: EtaliGame): boolean {
  if (isInHandOrGraveyard(game, WHEEL_OF_FORTUNE)) return false;
  game.cardTheTutorFinds = WHEEL_OF_FORTUNE;
  try {
    return castFromHandOrEscape(game, GAMBLE);
  } finally {
    game.cardTheTutorFinds = null;
  }
}

function castFromHandOrEscape(game: EtaliGame, name: string): boolean {
  const inHand = findIn(game.hand, name);
  if (
    inHand &&
    game.canPay(game.effectiveCost(inHand), inHand.isInstantOrSorcery)
  )
    return inHand.isInstantOrSorcery
      ? game.castInstantOrSorcery(inHand)
      : game.castPerm(inHand);
  return escape(game, name);
}

function escape(game: EtaliGame, name: string): boolean {
  const inGraveyard = findIn(game.graveyard, name);
  return (
    !!inGraveyard &&
    canEscapeWithBreach(game, inGraveyard) &&
    castWithBreachEscape(game, inGraveyard)
  );
}

/** Out of mana: Lion's Eye Diamond (out, cast from hand or escaped for {0}) sacrificed for three mana, the hand
 *  discarded (more to exile). Green when only green lets Food Chain ({2}{G}) and Squee be cast now, else red. */
function makeManaWithDiamond(game: EtaliGame): boolean {
  let diamond = game.findPermanent(LIONS_EYE_DIAMOND);
  if (!diamond) {
    if (!castFromHandOrEscape(game, LIONS_EYE_DIAMOND)) return false;
    diamond = game.findPermanent(LIONS_EYE_DIAMOND);
    if (!diamond) return false;
  }
  game.colourForAnyColourMana = needsGreenForFoodChain(game) ? 'G' : 'R';
  try {
    return game.activateAbility(diamond, 'mana');
  } finally {
    game.colourForAnyColourMana = null;
  }
}

/** Does three green (the Diamond's) let us cast Food Chain and then Squee now, where red would not? */
function needsGreenForFoodChain(game: EtaliGame): boolean {
  if (game.isOnBattlefield(FOOD_CHAIN)) return false;
  const foodChain =
    findIn(game.hand, FOOD_CHAIN) ??
    findIn(game.graveyard, FOOD_CHAIN) ??
    playableExileEntry(game, FOOD_CHAIN)?.card;
  const squee =
    findIn(game.hand, SQUEE) ??
    findIn(game.graveyard, SQUEE) ??
    playableExileEntry(game, SQUEE)?.card;
  if (!foodChain || !squee) return false;
  const cost = game.effectiveCost(foodChain).plus(game.effectiveCost(squee));
  const canPayWith = (colour: 'R' | 'G') => {
    game.pool[colour] += DIAMOND_MANA;
    const canPay = game.canPay(cost);
    game.pool[colour] -= DIAMOND_MANA;
    return canPay;
  };
  return canPayWith('G') && !canPayWith('R');
}

/** A ritual from hand we can pay for: a Wheel would discard it. */
function castRitualFromHand(game: EtaliGame): boolean {
  const ritual = game.hand.find(
    (card) =>
      RITUALS_FOR_THE_LOOP.includes(card.name) &&
      game.canPay(game.effectiveCost(card), true),
  );
  return !!ritual && game.castInstantOrSorcery(ritual);
}

/** The graveyard's cards an escape may exile (not the loops' pieces). */
function cardsToExileLeft(game: EtaliGame): number {
  return game.graveyard.filter(
    (card) => !KEPT_BY_THE_BREACH_LOOP.has(card.name),
  ).length;
}

function findIn(zone: CardDef[], name: string): CardDef | undefined {
  return zone.find((card) => card.name === name);
}
