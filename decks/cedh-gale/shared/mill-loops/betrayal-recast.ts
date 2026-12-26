/**
 * Mnemonic Betrayal through Gale: with it in our graveyard, an instant cast from hand lets Gale cast it, and we cast
 * what the opponents' graveyards hold. Brain Freeze is the best such instant: its storm copies resolve before Gale's
 * trigger, so the cards they mill are there to take. Only in the real pod game (a planner's copy can't see the other
 * players' cards).
 */
import { CardDef, Cost } from '../../../../engine/cards/cards';
import { COUNTERS } from '../../../../engine/cards/card-facts';
import { MNEMONIC_BETRAYAL } from '../../../../engine/card-rules/mnemonic-betrayal';
import { ANSWERS } from '../../../../engine/game/answers';
import { Candidate } from '../../../../engine/game/game-types';
import { BRAIN_FREEZE } from '../../../../engine/game/oracle-combo-deck';
import { canCastAnotherPlayersCard } from '../../../../engine/game/stolen-cards';
import type { GameWithMillLoops } from './game-with-mill-loops';

/** What Gale's recast of Betrayal is worth when it is worth it (CedhGaleGame.galeRecastValue). */
export const BETRAYAL_RECAST_VALUE = 95;
/** Mana to cast stolen spells with, after Betrayal. */
const MANA_FOR_STOLEN_SPELLS = 2;
const MOST_MANA_VALUE_WORTH_STEALING = 4;
/** Of the cards a library mills, about this share is a spell we could cast. */
const CASTABLE_SHARE_OF_MILLED_CARDS = 0.4;
const MILL_PER_COPY = 3;
/** After the tutors for a missing piece, before Gale's own cost. */
const BRAIN_FREEZE_FOR_BETRAYAL_SCORE = 65;

const isWorthStealing = (card: CardDef): boolean =>
  card.land === null &&
  !COUNTERS.has(card.name) &&
  !ANSWERS[card.name] &&
  card.manaValue <= MOST_MANA_VALUE_WORTH_STEALING &&
  canCastAnotherPlayersCard(card.name);

function spellsWorthStealing(game: GameWithMillLoops): number {
  return game.life
    .map((_life, slot) => slot)
    .filter((slot) => game.isOpponentAlive(slot))
    .flatMap((slot) => game.cardsOfOpponentGraveyard(slot))
    .filter(isWorthStealing).length;
}

/** Is Gale's recast of Betrayal worth it now, when `cardsMilledFirst` more cards will be in those graveyards, and with
 *  `costBefore` still to pay? */
export function isBetrayalWorthRecasting(
  game: GameWithMillLoops,
  betrayal: CardDef,
  cardsMilledFirst = 0,
  costBefore = new Cost(0),
): boolean {
  if (!game.inArena()) return false;
  const cost = costBefore
    .plus(game.effectiveCost(betrayal))
    .plus(new Cost(MANA_FOR_STOLEN_SPELLS));
  return (
    spellsWorthStealing(game) +
      cardsMilledFirst * CASTABLE_SHARE_OF_MILLED_CARDS >=
      (game.config.betrayal_least_cards as number) && game.canPay(cost, true)
  );
}

/** Brain Freeze from hand while no loop is close, for Gale's Betrayal. */
export function brainFreezeForBetrayalCandidates(
  game: GameWithMillLoops,
): Candidate[] {
  const brainFreeze = game.hand.find((card) => card.name === BRAIN_FREEZE);
  const betrayal = game.graveyard.find(
    (card) => card.name === MNEMONIC_BETRAYAL,
  );
  if (!brainFreeze || !betrayal || !game.isGaleOut()) return [];
  if (game.isLoopClose()) return [];
  const cost = game.effectiveCost(brainFreeze);
  const cardsMilled = game.spellsCast * MILL_PER_COPY;
  if (!isBetrayalWorthRecasting(game, betrayal, cardsMilled, cost)) return [];
  return [
    {
      score: BRAIN_FREEZE_FOR_BETRAYAL_SCORE,
      cost,
      isInstantOrSorcery: true,
      action: () => game.castInstantOrSorcery(brainFreeze),
    },
  ];
}
