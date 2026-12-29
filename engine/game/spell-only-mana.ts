/**
 * Mana a permanent makes for some spells only (rule 106.6: "spend this mana only to cast ..."; Helga, Skittish
 * Seer: her power, for creature spells of mana value 4 or more). The card rule says how much it makes for a spell
 * (CardRules.spellOnlyMana); casting with it taps the permanent for what the spell needs and no more, so none is left
 * in the pool for another spell. The mana is one colour: the rule's (Master of Dark Rites: {B}), else the one the
 * spell needs most. A rule may add a cost to the tap (Master of Dark Rites sacrifices another creature).
 */
import { Cost, hasCreatureType } from '../cards/cards';
import type { CardDef } from '../cards/cards';
import { multiplierFromPermanents, rulesOf } from '../card-rules/card-rules';
import type { GameCore } from './game-core';
import type { Permanent } from './game-types';

type Colour = 'W' | 'U' | 'B' | 'R' | 'G';

/** Our permanent that can tap now for mana toward this spell, and how much it makes: the first one, or null. */
export function spellOnlyManaSource(
  game: GameCore,
  spell: CardDef,
): { source: Permanent; amount: number } | null {
  for (const permanent of game.battlefield) {
    const manaFor = rulesOf(permanent.card)?.spellOnlyMana;
    if (!manaFor || permanent.tapped || permanent.sick) continue;
    // "if you tap a permanent for mana, it produces three times as much" (Nyxbloom Ancient)
    const amount =
      manaFor(game, permanent, spell) *
      (game.mayHaveStaticEffects
        ? multiplierFromPermanents(game, 'manaMultiplier')
        : 1);
    if (amount > 0) return { source: permanent, amount };
  }
  return null;
}

/** How much spell-only mana we can put toward this spell now (0 for none). */
export function spellOnlyManaFor(game: GameCore, spell: CardDef): number {
  return spellOnlyManaSource(game, spell)?.amount ?? 0;
}

/** The colour of the spell's cost with the most pips (green, then white, then blue first on a tie: Helga's). */
function colourSpellNeedsMost(spell: CardDef): Colour {
  const pips: Record<Colour, number> = {
    G: spell.cost.green,
    W: spell.cost.white,
    U: spell.cost.blue,
    B: spell.cost.black,
    R: spell.cost.red,
  };
  let best: Colour = 'G';
  for (const colour of ['W', 'U', 'B', 'R'] as Colour[])
    if (pips[colour] > pips[best]) best = colour;
  return best;
}

/** How much of the spell's cost the mana can pay: the generic part and the pips of its colour. */
function payableWith(cost: Cost, colour: Colour): number {
  const pipsOfColour = {
    G: cost.green,
    W: cost.white,
    U: cost.blue,
    B: cost.black,
    R: cost.red,
  }[colour];
  return cost.generic + pipsOfColour;
}

/** The colour of the mana this source makes for the spell. */
function manaColourFor(source: Permanent, spell: CardDef): Colour {
  return (
    rulesOf(source.card)?.spellOnlyManaColour ?? colourSpellNeedsMost(spell)
  );
}

/** What is left to pay after the spell-only mana: the generic part first, then pips of its colour. */
export function costAfterSpellOnlyMana(game: GameCore, spell: CardDef): Cost {
  const cost = game.effectiveCost(spell);
  const found = spellOnlyManaSource(game, spell);
  if (!found) return cost;
  let manaLeft = found.amount;
  const fromGeneric = Math.min(manaLeft, cost.generic);
  manaLeft -= fromGeneric;
  const colour = manaColourFor(found.source, spell);
  const pipsPaid = (pips: number, isItsColour: boolean) =>
    isItsColour ? Math.min(manaLeft, pips) : 0;
  return new Cost(
    cost.generic - fromGeneric,
    cost.blue - pipsPaid(cost.blue, colour === 'U'),
    cost.black - pipsPaid(cost.black, colour === 'B'),
    cost.hybrid,
    cost.white - pipsPaid(cost.white, colour === 'W'),
    cost.red - pipsPaid(cost.red, colour === 'R'),
    cost.green - pipsPaid(cost.green, colour === 'G'),
  );
}

/** Taps the source for what the spell needs (no more), then casts it. False when there is no source or it can't be
 *  cast. */
export function castWithSpellOnlyMana(game: GameCore, spell: CardDef): boolean {
  const found = spellOnlyManaSource(game, spell);
  if (!found) return false;
  const colour = manaColourFor(found.source, spell);
  const manaMade = Math.min(
    found.amount,
    payableWith(game.effectiveCost(spell), colour),
  );
  found.source.tapped = true;
  rulesOf(found.source.card)?.paySpellOnlyManaCost?.(game, found.source);
  game.pool[colour] += manaMade;
  game.say(found.source.card, `taps for ${manaMade}`);
  return game.castPermanent(spell);
}

const CAVERN_OF_SOULS = 'Cavern of Souls';

/** Our untapped Cavern of Souls when this is a creature spell of the type it names (the deck's chosenCreatureType,
 *  else our commander's), or null. For any other spell it makes {C} (its rule in card-rules/mana-sources.ts). */
function cavernOfSoulsFor(game: GameCore, spell: CardDef): Permanent | null {
  if (!spell.isCreature) return null;
  const cavern = game.battlefield.find(
    (permanent) => permanent.card.name === CAVERN_OF_SOULS && !permanent.tapped,
  );
  if (!cavern) return null;
  const creatureType =
    game.chosenCreatureType(cavern.card) ?? game.commandersCreatureType();
  return creatureType !== null && hasCreatureType(spell, creatureType)
    ? cavern
    : null;
}

/** The cost of a spell Cavern of Souls can make coloured mana for: a payment sees the land as {C}, so one pip of the
 *  colour it will make counts as generic. */
export function costWithCavernOfSouls(
  game: GameCore,
  spell: CardDef,
  cost: Cost,
): Cost {
  if (!cavernOfSoulsFor(game, spell)) return cost;
  const colour = colourSpellNeedsMost(spell);
  if (payableWith(cost, colour) === cost.generic) return cost; // no pip of it
  const isColour = (other: Colour) => (other === colour ? 1 : 0);
  return new Cost(
    cost.generic + 1,
    cost.blue - isColour('U'),
    cost.black - isColour('B'),
    cost.hybrid,
    cost.white - isColour('W'),
    cost.red - isColour('R'),
    cost.green - isColour('G'),
  );
}

/** Cavern of Souls: an untapped one taps first for a creature spell of the type we named, one mana of the colour the
 *  spell needs most, and the spell can't be countered (isOurSpellUncounterable). Returns whether it was tapped. */
export function tapCavernOfSoulsFor(game: GameCore, spell: CardDef): boolean {
  game.spellCastWithCavernOfSouls = null;
  const cavern = cavernOfSoulsFor(game, spell);
  if (!cavern || game.effectiveCost(spell).manaValue === 0) return false;
  cavern.tapped = true;
  game.pool[colourSpellNeedsMost(spell)] += 1;
  game.spellCastWithCavernOfSouls = spell;
  game.say(cavern.card, `taps for ${spell.name}: it can't be countered`);
  return true;
}
