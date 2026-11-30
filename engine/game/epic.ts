/**
 * Epic (rule 702.50): for the rest of the game we can't cast spells (GameCore.canCastSpells), and at the beginning of
 * each of our upkeeps a copy of the spell resolves, without its epic ability (Endless Swarm, Eternal Dominion).
 */
import type { CardDef } from '../cards/cards';
import type { GameCore } from './game-core';

/** An epic spell resolved (casting.ts). */
export function startEpic(game: GameCore, spell: CardDef): void {
  game.epicSpells = [...game.epicSpells, spell];
  game.say('epic: no more spells; a copy every upkeep');
}

/** At the beginning of our upkeep: a copy of each epic spell resolves, in the order they were cast. */
export function resolveEpicCopies(game: GameCore): void {
  for (const spell of game.epicSpells) {
    game.say(`epic: a copy of ${spell.name}`);
    game.resolve(spell);
  }
}
