/** Witherbloom's Life // Death and Yawgmoth's Will: when each is worth casting, and the cards Will lets us cast from
 *  the graveyard. */
import { CORPSE_DANCE, HOLD, VALUE } from './cards';
import type { WitherbloomGame } from './game';
import { missingLoopPieces } from './loops';
import { Cost, CardDef, backFaceOf } from '../../engine/cards/cards';
import { RITUALS } from '../../engine/cards/card-facts';
import { cardsCastableFromGraveyardThisTurn } from '../../engine/game/graveyard-casting';

export type AddCandidate = (
  score: number,
  cost: Cost,
  isInstantOrSorcery: boolean,
  action: () => boolean,
  rock?: CardDef,
) => void;

export const LIFE = 'Life';
export const YAWGMOTHS_WILL = "Yawgmoth's Will";
const WITHERBLOOM = 'Witherbloom, the Balancer';
const GAEAS_CRADLE = "Gaea's Cradle";
const BADGERMOLE_CUB = 'Badgermole Cub';

/** Life comes just before the spell it brings into reach. */
const LIFE_SCORE = 80;
/** Death returns a creature only while our life stays at least this after it. */
const LIFE_KEPT_AFTER_DEATH = 12;
/** Death returns a creature worth at least this (VALUE), or a missing loop piece. */
const DEATH_MIN_VALUE = 50;
const MISSING_PIECE_DEATH_SCORE = 75;
/** Will is cast when the graveyard holds at least this many cards worth casting again, and this much mana is left
 *  after it: {B} with a ritual there to cast first (it pays for the rest). */
const WILL_MIN_CARDS = 2;
const WILL_MANA_LEFT = 2;
const WILL_MANA_LEFT_WITH_A_RITUAL = new Cost(0, 0, 1);
const WILL_SCORE = 70;
/** Graveyard cards Will makes worth casting: searches to hand or top (not Entomb: Will exiles what it finds), and
 *  creatures worth this much. */
const WILL_SEARCHES = new Set([
  'Demonic Tutor',
  'Vampiric Tutor',
  'Beseech the Queen',
]);
const WILL_CREATURE_MIN_VALUE = 50;

/** Life // Death in hand: Life when it brings a spell into reach this turn, Death for a creature worth its life. */
export function addLifeOrDeath(
  game: WitherbloomGame,
  card: CardDef,
  add: AddCandidate,
): void {
  if (doesLifeBringSpellIntoReach(game))
    add(LIFE_SCORE, game.effectiveCost(card), true, () =>
      game.castInstantOrSorcery(card),
    );
  const death = backFaceOf(card);
  const creature = death && creatureForDeath(game);
  if (!death || !creature) return;
  const score = missingLoopPieces(game).includes(creature.name)
    ? MISSING_PIECE_DEATH_SCORE
    : DEATH_MIN_VALUE;
  add(score, game.effectiveCost(death), true, () => game.castBackFace(card));
}

/** The creature card Death would return, if it is worth the life. */
function creatureForDeath(game: WitherbloomGame): CardDef | null {
  const creature = game.bestCreatureInGraveyard(
    (candidate) => game.myLife - candidate.manaValue >= LIFE_KEPT_AFTER_DEATH,
  );
  if (!creature) return null;
  const isWanted =
    (VALUE[creature.name] ?? 0) >= DEATH_MIN_VALUE ||
    missingLoopPieces(game).includes(creature.name);
  return isWanted ? creature : null;
}

/** Our lands as creatures: Witherbloom's affinity takes one off the generic cost of an instant, a sorcery or
 *  Witherbloom itself for each, Gaea's Cradle taps for one more {G} each and Badgermole Cub adds {G} for each land we
 *  tap. Worth {G} when a card we can't pay for now becomes payable. */
function doesLifeBringSpellIntoReach(game: WitherbloomGame): boolean {
  const lands = game.battlefield.filter(
    (permanent) => permanent.land !== null && !permanent.isCreature,
  );
  if (!lands.length) return false;
  const untappedOldLands = lands.filter(
    (land) => !land.tapped && !land.sick,
  ).length;
  const cradle = game.findPermanent(GAEAS_CRADLE);
  const extraMana =
    (game.isOnBattlefield(BADGERMOLE_CUB) ? untappedOldLands : 0) +
    (cradle && !cradle.tapped && !cradle.sick ? lands.length : 0);
  const isWitherbloomOut = game.isOnBattlefield(WITHERBLOOM);
  const lifeCost = new Cost(0, 0, 0, [], 0, 0, 1);
  return cardsLifeCouldHelp(game).some((spell) => {
    const cost = costNow(game, spell);
    if (game.canPay(cost)) return false;
    const hasAffinity =
      spell.name === WITHERBLOOM ||
      (isWitherbloomOut && spell.isInstantOrSorcery);
    const reduction = (hasAffinity ? lands.length : 0) + extraMana;
    const costAfterLife = cost.withGeneric(
      Math.max(0, cost.generic - reduction),
    );
    return game.canPay(costAfterLife.plus(lifeCost));
  });
}

/** The cards in hand we'd cast (not lands, not held, not Life // Death itself) and our commander. */
function cardsLifeCouldHelp(game: WitherbloomGame): CardDef[] {
  return [
    ...game.command,
    ...game.hand.filter(
      (card) =>
        card.land === null &&
        card.name !== LIFE &&
        !HOLD.has(card.name) &&
        !RITUALS.has(card.name),
    ),
  ];
}

function costNow(game: WitherbloomGame, card: CardDef): Cost {
  return game.command.includes(card)
    ? game.commanderCost(card, game.effectiveCost(card))
    : game.effectiveCost(card);
}

/** Yawgmoth's Will in hand: cast when the graveyard holds enough to cast again and mana is left for it. */
export function addYawgmothsWill(
  game: WitherbloomGame,
  card: CardDef,
  add: AddCandidate,
): void {
  const worthCasting = game.graveyard.filter((graveyardCard) =>
    isWorthCastingAgain(game, graveyardCard),
  );
  if (new Set(worthCasting.map((each) => each.name)).size < WILL_MIN_CARDS)
    return;
  const cost = game.effectiveCost(card);
  const manaLeft = worthCasting.some((each) => RITUALS.has(each.name))
    ? WILL_MANA_LEFT_WITH_A_RITUAL
    : new Cost(WILL_MANA_LEFT);
  if (!game.canPay(cost.plus(manaLeft))) return;
  add(WILL_SCORE, cost, true, () => game.castInstantOrSorcery(card));
}

/** Searches, rituals (the engine casts them from the graveyard when their mana pays for a play) and good creatures. */
function isWorthCastingAgain(game: WitherbloomGame, card: CardDef): boolean {
  if (WILL_SEARCHES.has(card.name) || RITUALS.has(card.name)) return true;
  if (card.name === CORPSE_DANCE) return false;
  return (
    card.isCreature &&
    ((VALUE[card.name] ?? 0) >= WILL_CREATURE_MIN_VALUE ||
      missingLoopPieces(game).includes(card.name))
  );
}

/** While Will lasts: the graveyard's searches and creatures, scored as from hand by `addCard` (rituals and the
 *  loops' held spells stay; a search with X is cast from hand only). */
export function addGraveyardCards(
  game: WitherbloomGame,
  addCard: (card: CardDef, cast: () => boolean) => void,
): void {
  for (const card of cardsCastableFromGraveyardThisTurn(game)) {
    if (RITUALS.has(card.name) || !isWorthCastingAgain(game, card)) continue;
    addCard(card, () =>
      card.isInstantOrSorcery
        ? game.castInstantOrSorcery(card, true)
        : game.castPermanentFromGraveyard(card),
    );
  }
}
