/**
 * Final Fortune ({R}{R}, instant) and Last Chance ({R}{R}, sorcery): "Take an extra turn after this one. At the
 * beginning of that turn's end step, you lose the game." The turn loop takes the turn; when the AI casts one is in
 * engine/game/extra-turns.ts.
 */
import type { CardRules } from './card-rules';

export const EXTRA_TURN_SPELLS: ReadonlySet<string> = new Set([
  'Final Fortune',
  'Last Chance',
]);

export const EXTRA_TURN_SPELL_RULES: CardRules[] = [
  {
    names: [...EXTRA_TURN_SPELLS],
    resolve(game, spell) {
      game.pendingExtraTurns.push(spell.name);
      game.say('  an extra turn after this one; we lose at its end step');
    },
  },
];
