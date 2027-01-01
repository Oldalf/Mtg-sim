/**
 * Casting: an instant or sorcery (paid, announced, copied, maybe countered, resolved, then to the graveyard, exile or
 * rebound), a permanent spell (from hand or the command zone), rebound at our upkeep, flashback, Wishclaw Talisman,
 * transmute and cycling. GameCore's methods of the same names call these; every step calls the game's own methods, so
 * a deck's overrides (effectiveCost, pay, resolve, castTriggers, enter...) run as before.
 */
import * as C from '../cards/cards';
import { CardDef, Cost } from '../cards/cards';
import type { GameCore } from './game-core';
import {
  instantOrSorceryFromHandCastTriggers,
  rulesOf,
} from '../card-rules/card-rules';
import {
  castInstantOrSorceryTriggers,
  copyNextInstantOrSorcery,
  copySpell,
  EXILES_ITSELF,
} from './spell-copies';
import { startEpic } from './epic';
import { tapCavernOfSoulsFor } from './spell-only-mana';

/** Where an instant or sorcery is cast from: hand, graveyard (flashback and the like: exiled after), the graveyard with
 *  escape (Underworld Breach: back to the graveyard after) or the playable exile. */
export type InstantOrSorceryZone = 'hand' | 'graveyard' | 'escape' | 'exile';

/** Pays for the spell, casts it from hand, graveyard or exile and resolves it. False when it can't be paid. */
export function castAndResolveInstantOrSorcery(
  game: GameCore,
  card: CardDef,
  fromZone: InstantOrSorceryZone,
  base: Cost | null,
  mode: string | null,
  triggerOptions: Record<string, unknown>,
): boolean {
  const fromGraveyard = fromZone === 'graveyard' || fromZone === 'escape';
  // buyback is part of the cost, so affinity and convoke take mana off it too
  const buybackCost = game.isCastingWithBuyback ? buybackCostOf(card) : null;
  const baseWithBuyback = buybackCost
    ? (base ?? card.cost).plus(buybackCost)
    : base;
  const costWithoutConvoke = game.effectiveCost(
    card,
    baseWithBuyback,
    fromGraveyard,
    false,
  );
  const cost = game.effectiveCost(card, baseWithBuyback, fromGraveyard);
  if (!game.isSpellAllowedByStax(card, cost, fromZone === 'hand')) return false;
  const additionalCost = rulesOf(card)?.additionalCost;
  if (!payManaAndAdditionalCost(game, card, cost)) return false;
  game.tapConvokedCreatures(card, costWithoutConvoke, cost);
  // an X spell resolves, and is copied, with its X as its mode (the log line keeps the chosen mode only)
  const modeWithX =
    mode ?? (game.xOfSpellBeingCast ? `x=${game.xOfSpellBeingCast}` : null);
  game.takeCard(card, fromZone === 'escape' ? 'graveyard' : fromZone);
  game.runBecameTappedTriggers();
  if (additionalCost?.isPaidAfterMana) additionalCost.pay(game, card);
  if (card.isSorcery) game.nextSorceryHasFlash = false; // Quicken's flash is for one sorcery
  game.sayEvent(
    'cast',
    'cast',
    card,
    fromZone === 'hand'
      ? ''
      : fromZone === 'escape'
        ? '(from the graveyard, with escape)'
        : `(from ${fromZone})`,
    mode ? `[${mode}]` : '',
  );
  game.spellsCast += 1;
  game.onCastInstantOrSorcery(fromGraveyard);
  game.instantOrSorceryBeingCast = { card, mode: modeWithX };
  try {
    game.castTriggers(card, fromGraveyard, triggerOptions);
    copyForStorm(game, card, modeWithX);
    copyNextInstantOrSorcery(game, card, modeWithX);
    if (fromZone === 'hand') instantOrSorceryFromHandCastTriggers(game, card);
    game.weCastSpellSpending(card, cost.manaValue);
    game.lastSpellCast = { card, mode: modeWithX };
    if (game.podCounters(card)) {
      game.putCard(card, fromZone === 'graveyard' ? 'exile' : 'graveyard');
      shuffleBackIntoLibrary(game, card);
      return true;
    }
    game.resolve(card, fromGraveyard, modeWithX);
  } finally {
    game.instantOrSorceryBeingCast = null;
  }
  if (card.keywords.has('epic')) startEpic(game, card);
  if (buybackCost) {
    game.putCard(card, 'hand');
    game.runAfterSpellResolves();
    return true;
  }
  putAwayAfterResolving(game, card, fromZone);
  game.runAfterSpellResolves();
  return true;
}

/** Pays the mana, and before it the additional cost, unless that one is paid after the mana (by the caller). False
 *  when either can't be paid. */
function payManaAndAdditionalCost(
  game: GameCore,
  card: CardDef,
  cost: Cost,
): boolean {
  const additionalCost = rulesOf(card)?.additionalCost;
  if (!additionalCost) return game.pay(cost, true);
  // the additional cost (a discard) is paid only when the mana is there too
  if (!additionalCost.canPay(game, card) || !game.canPay(cost, true))
    return false;
  if (!additionalCost.isPaidAfterMana) {
    additionalCost.pay(game, card);
    return game.pay(cost, true);
  }
  const needsCreaturesThatMakeMana = !canPayWithoutCreaturesSacrificedForMana(
    game,
    () => additionalCost.canPay(game, card),
  );
  return needsCreaturesThatMakeMana
    ? game.withoutExpendableMana(() => game.pay(cost, true))
    : game.pay(cost, true);
}

/** Exile with rebound, from the graveyard, or when the card exiles itself; otherwise the graveyard. */
function putAwayAfterResolving(
  game: GameCore,
  card: CardDef,
  fromZone: InstantOrSorceryZone,
): void {
  if (fromZone === 'hand' && card.keywords.has('rebound')) {
    // rebound: exiled as it resolves, cast again for free at our next upkeep
    game.putCard(card, 'exile');
    game.reboundCards = [...game.reboundCards, card];
  } else
    game.putCard(
      card,
      fromZone === 'graveyard' || EXILES_ITSELF.has(card.name)
        ? 'exile'
        : 'graveyard',
    );
  shuffleBackIntoLibrary(game, card);
}

/** The buyback cost printed on the card ("Buyback {2}"), or null. */
export function buybackCostOf(card: CardDef): Cost | null {
  const match = /Buyback ((?:\{[^}]+\})+)/.exec(card.oracle ?? '');
  return match ? Cost.parse(match[1]) : null;
}

/** Storm (rule 702.40, Brain Freeze): a copy for each spell cast before it this turn. Each copy resolves on its own
 *  (it picks its own target). CHECK WHEN ANOTHER DECK PLAYS IT: only our own spells are counted (a pod's other
 *  players' spells this turn are not). */
function copyForStorm(
  game: GameCore,
  card: CardDef,
  mode: string | null,
): void {
  if (!card.keywords.has('storm')) return;
  const stormCount = game.spellsCast - 1;
  if (stormCount <= 0) return;
  game.say(`  storm (${card.name}): ${stormCount}`);
  copySpell(game, card, stormCount, mode);
}

/** Could an additional cost paid after the mana (sacrifice a creature: Eldritch Evolution) still be paid if the
 *  creatures that are sacrificed for mana (Tinder Wall, an Eldrazi Spawn) were gone? If not, the mana must not use
 *  them: one creature can't pay for both. (withoutExpendableMana then keeps Treasures and Lotus Petal back too: a
 *  payment that needed them as well is refused. Rare.) */
function canPayWithoutCreaturesSacrificedForMana(
  game: GameCore,
  canPayAdditionalCost: () => boolean,
): boolean {
  const battlefield = game.battlefield;
  game.battlefield = battlefield.filter(
    (permanent) =>
      !(permanent.isCreature && game.isExpendableManaSource(permanent)),
  );
  try {
    return canPayAdditionalCost();
  } finally {
    game.battlefield = battlefield;
  }
}

/** Blue Sun's Zenith is shuffled into its owner's library instead of going to the graveyard. */
function shuffleBackIntoLibrary(game: GameCore, card: CardDef): void {
  if (card.name !== "Blue Sun's Zenith") return;
  game.takeCardIfThere(card, 'graveyard');
  game.putCard(card, 'library');
  game.shuffle();
}

/** Rebound: at our upkeep, the cards exiled with rebound are cast again for free, then go to the graveyard. */
export function castCardsExiledWithRebound(game: GameCore): void {
  const rebounding = game.reboundCards;
  if (!rebounding.length) return;
  game.reboundCards = [];
  for (const card of rebounding)
    if (game.exile.includes(card)) castFromExileForFree(game, card, 'rebound');
}

/** Casts an instant or sorcery from exile without paying its mana cost (rebound, suspend); then it goes to the
 *  graveyard. */
export function castFromExileForFree(
  game: GameCore,
  card: CardDef,
  how: string,
): void {
  // under stax (Drannith Magistrate, Vexing Bauble) it is not cast: it stays exiled
  if (!game.isSpellAllowedByStax(card, new Cost(), false)) return;
  game.takeCard(card, 'exile');
  game.sayEvent('cast', 'cast', card, `(${how}, free)`);
  game.spellsCast += 1;
  game.onCastInstantOrSorcery(false);
  copyNextInstantOrSorcery(game, card, null);
  game.weCastSpell(card);
  game.resolve(card);
  game.putCard(card, 'graveyard');
}

/** What casting any instant or sorcery triggers: the engine's cast triggers, Academy Wall, Secrets of the Dead (from
 *  the graveyard) and a solved Case of the Ransacked Lab. */
export function triggerOnInstantOrSorceryCast(
  game: GameCore,
  fromGraveyard: boolean,
): void {
  game.isCast += 1;
  castInstantOrSorceryTriggers(game);
  for (const permanent of game.battlefield.slice()) {
    const cardName = permanent.card.name;
    if (cardName === 'Academy Wall' && !game.wallUsed) {
      game.wallUsed = true;
      game.draw(1);
      game.discard(1);
    } else if (cardName === 'Secrets of the Dead' && fromGraveyard)
      game.draw(1);
  }
  if (game.caseSolved && game.isOnBattlefield('Case of the Ransacked Lab'))
    game.draw(1);
}

/** Pays for a permanent spell (a commander with its tax) and puts it onto the battlefield, unless it is countered.
 *  From the graveyard, the top of the library or the playable exile: a permission (graveyard-casting.ts,
 *  GameCore.castFromTopOfLibrary, playable-exile.ts); a countered one goes to the graveyard. `base` replaces the mana
 *  cost before cost changes (the playable exile's 'any type of mana' and 'free'). */
export function castPermanentSpell(
  game: GameCore,
  card: CardDef,
  fromZone: 'hand' | 'command' | 'graveyard' | 'library' | 'exile',
  base: Cost | null = null,
): boolean {
  const fromCommand = fromZone === 'command';
  let costWithoutConvoke = game.effectiveCost(card, base, false, false);
  let cost = game.effectiveCost(card, base);
  if (fromCommand) {
    costWithoutConvoke = game.commanderCost(card, costWithoutConvoke);
    cost = game.commanderCost(card, cost);
  }
  if (game.xOfSpellBeingCast)
    cost = cost.plus(new Cost(game.xOfSpellBeingCast));
  if (!game.isSpellAllowedByStax(card, cost, fromZone === 'hand')) return false;
  if (game.canPay(cost, false)) tapCavernOfSoulsFor(game, card);
  if (!game.pay(cost, false)) return false;
  game.tapConvokedCreatures(card, costWithoutConvoke, cost);
  if (fromCommand) {
    game.takeCard(card, 'command');
    game.commandCasts.push(card.name);
    game.onCommanderCast(card);
  } else game.takeCard(card, fromZone);
  game.runBecameTappedTriggers();
  game.spellsCast += 1;
  if (card.isCreature) game.creatureSpellsCastThisTurn += 1;
  if (fromZone === 'graveyard')
    game.sayEvent('cast', 'cast from the graveyard', card);
  else if (fromZone === 'library')
    game.sayEvent('cast', 'cast from the top of the library', card);
  else if (fromZone === 'exile') game.sayEvent('cast', 'cast from exile', card);
  else game.sayEvent('cast', 'cast', card);
  game.weCastSpellSpending(card, cost.manaValue);
  if (game.podCounters(card)) {
    // countered: a commander goes back to the command zone (its tax still counts this cast)
    game.putCard(card, fromCommand ? 'command' : 'graveyard');
    return true;
  }
  game.manaSpentOnPermanentSpell = cost.manaValue;
  try {
    game.enter(card, fromZone === 'command' ? 'hand' : fromZone);
  } finally {
    game.manaSpentOnPermanentSpell = 0;
  }
  return true;
}

export function castWithFlashback(game: GameCore, card: CardDef): boolean {
  const cost = game.effectiveCost(card, new Cost(1, 1), true);
  if (!game.isSpellAllowedByStax(card, cost, false) || !game.pay(cost, true))
    return false;
  game.takeCard(card, 'graveyard');
  game.runBecameTappedTriggers();
  game.myLife -= 3;
  game.sayEvent('cast', 'flashback', card);
  game.spellsCast += 1;
  game.onCastInstantOrSorcery(true);
  copyNextInstantOrSorcery(game, card, null);
  game.weCastSpell(card);
  game.resolve(card, true);
  game.putCard(card, 'exile');
  return true;
}

export function castAndActivateWishclaw(
  game: GameCore,
  card: CardDef,
): boolean {
  if (!game.pay(game.effectiveCost(card).plus(new Cost(1)), false))
    return false;
  game.takeCard(card, 'hand'); // it goes to an opponent
  game.moveRecorder?.noteCardGivenAway(card);
  game.runBecameTappedTriggers();
  game.say('Wishclaw Talisman (cast + activate)');
  game.weCastSpell(card);
  game.doTutor(() => true, false);
  return true;
}

export function transmuteCard(game: GameCore, card: CardDef): boolean {
  const cost = C.transmuteCost(card);
  if (!cost || !game.pay(cost, false)) return false;
  game.moveCard(card, 'hand', 'graveyard');
  game.runBecameTappedTriggers();
  game.say('transmute', card.name);
  game.doTutor(
    (otherCard) =>
      otherCard.manaValue === card.manaValue && otherCard.land === null,
    false,
  );
  return true;
}

/** Wizardcycling (Step Through): pay its cost, discard it, find a Wizard card. */
export function wizardcycleCard(game: GameCore, card: CardDef): boolean {
  const cost = C.wizardcyclingCost(card);
  if (!cost || !game.pay(cost, false)) return false;
  game.moveCard(card, 'hand', 'graveyard');
  game.runBecameTappedTriggers();
  game.say('wizardcycling', card);
  game.doTutor((found) => C.hasCreatureType(found, 'Wizard'), false);
  return true;
}

/** Cycling: pay its cost ("Cycling {2}" in the text; {2} if the text doesn't say), discard it, draw a card. */
export function cycleCard(game: GameCore, card: CardDef): boolean {
  if (!game.pay(C.cyclingCost(card) ?? new Cost(2))) return false;
  game.moveCard(card, 'hand', 'graveyard');
  game.runBecameTappedTriggers();
  game.say('cycle', card);
  game.draw(1);
  return true;
}
