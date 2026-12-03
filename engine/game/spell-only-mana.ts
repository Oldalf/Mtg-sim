/**
 * Mana a permanent makes for some spells only (rule 106.6: "spend this mana only to cast ..."; Helga, Skittish
 * Seer: her power, for creature spells of mana value 4 or more). The card rule says how much it makes for a spell
 * (CardRules.spellOnlyMana); casting with it taps the permanent for what the spell needs and no more, so none is left
 * in the pool for another spell. The mana is one colour: the rule's (Master of Dark Rites: {B}), else the one the
 * spell needs most. A rule may add a cost to the tap (Master of Dark Rites sacrifices another creature).
 */
import { Cost } from '../cards/cards';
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
  return game.castPerm(spell);
}
