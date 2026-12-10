/**
 * Pontus's Soultrader line (the new list): Warren Soultrader and a creature to spare, then one search by Sisay for
 * Chatterfang. Each creature sacrificed is then a Treasure and a Squirrel, the Treasures pay the search for Liliana,
 * and from there they are endless (loops.ts). Soultrader is not legendary, so Sisay can't fetch him: the tutors do,
 * and he is wanted out early.
 */
import { CHATTERFANG, LILIANA, SISAY, WARREN_SOULTRADER } from './cards';
import type { SisayGame } from './game';

/** A tutor looks for Soultrader once we have this many mana sources: before that, mana comes first. */
const MANA_SOURCES_BEFORE_SOULTRADER = 3;
/** What the planner's score adds for Soultrader out, and for a creature he can sacrifice as well. */
const SOULTRADER_OUT_VALUE = 80;
const SPARE_CREATURE_VALUE = 70;

/** Can the line still happen: each piece on the battlefield, in our hand or in the library? */
function canStillAssembleLine(game: SisayGame): boolean {
  return [WARREN_SOULTRADER, CHATTERFANG, LILIANA].every(
    (name) =>
      game.isOnBattlefield(name) ||
      game.hand.some((card) => card.name === name) ||
      game.library.some((card) => card.name === name),
  );
}

/** Is Soultrader the card to search for now: still in the library, and the mana is there? */
export function isSoultraderWanted(game: SisayGame): boolean {
  return (
    game.library.some((card) => card.name === WARREN_SOULTRADER) &&
    canStillAssembleLine(game) &&
    game.manaSources() >= MANA_SOURCES_BEFORE_SOULTRADER
  );
}

/** How far the line is set up, for the planner's score: its look-ahead games don't play the combo, so without this
 *  Soultrader is only a 3/3 to it. */
export function soultraderSetupValue(game: SisayGame): number {
  if (!game.isOnBattlefield(WARREN_SOULTRADER) || !canStillAssembleLine(game))
    return 0;
  const hasSpareCreature = game
    .creatures()
    .some(
      (creature) =>
        creature.card.name !== WARREN_SOULTRADER &&
        creature.card.name !== SISAY,
    );
  return SOULTRADER_OUT_VALUE + (hasSpareCreature ? SPARE_CREATURE_VALUE : 0);
}
