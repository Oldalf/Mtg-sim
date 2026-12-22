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

/** Cavern of Souls: an untapped one taps first for a creature spell of the type we named (the deck's
 *  chosenCreatureType, else our commander's), one mana of the colour the spell needs most, and the spell can't be
 *  countered (isOurSpellUncounterable). Returns whether it was tapped.
 *  CHECK WHEN ANOTHER DECK PLAYS IT: its coloured mana is still spent on any spell otherwise (the land reads as
 *  any colour). */
export function tapCavernOfSoulsFor(game: GameCore, spell: CardDef): boolean {
  game.spellCastWithCavernOfSouls = null;
  if (!spell.isCreature || game.effectiveCost(spell).manaValue === 0)
    return false;
  const cavern = game.battlefield.find(
    (permanent) => permanent.card.name === CAVERN_OF_SOULS && !permanent.tapped,
  );
  if (!cavern) return false;
  const creatureType =
    game.chosenCreatureType(cavern.card) ?? game.commandersCreatureType();
  if (creatureType === null || !hasCreatureType(spell, creatureType))
    return false;
  cavern.tapped = true;
  game.pool[colourSpellNeedsMost(spell)] += 1;
  game.spellCastWithCavernOfSouls = spell;
  game.say(cavern.card, `taps for ${spell.name}: it can't be countered`);
  return true;
}
