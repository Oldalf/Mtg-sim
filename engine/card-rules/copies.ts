/**
 * Copy effects: Aurora Shifter becomes a copy of another creature (Permanent.copyOf, GameCore.becomeCopy), Slick
 * Imitator copies a spell we cast (spell-copies.ts copySpell).
 */
import type { CardRules } from './card-rules';
import { copySpell } from '../game/spell-copies';

export const COPIES: CardRules[] = [
  {
    names: ['Aurora Shifter'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: as a copy, the engine reads the copied card only where it asks
    // GameCore.effectiveCard (the draw triggers and replacements, countOnBattlefield); its power, keywords and other
    // triggers are the deck's (Mike's powerBonus, evasive). It keeps its own combat-damage energy.
    onCombatDamageToPlayer(game, shifter) {
      game.gainEnergy(game.power(shifter));
    },
    onBeginningOfCombat(game, shifter) {
      // on our turn we may pay {E}{E}: it becomes a copy of another creature of ours
      if (!game.isOurTurn() || game.energyCounters < 2) return;
      const target = game.creatureToBecomeACopyOf(shifter);
      if (!target) return;
      game.payEnergy(2);
      game.becomeCopy(shifter, target.card);
    },
  },
  {
    names: ['Slick Imitator'],
    // (Start your engines! is read from its text: engine/game/speed.ts)
    activatedAbilities: [
      {
        name: 'copy',
        manaCost: '{1}',
        // max speed: {1}, sacrifice it: copy target spell we control (the last one we cast: the deck activates it
        // right after casting the spell it copies)
        canActivate: (game) =>
          game.hasMaxSpeed() && game.lastSpellCast !== null,
        resolve(game, imitator) {
          const spell = game.lastSpellCast!;
          game.sacrifice(imitator);
          copySpell(game, spell.card, 1, spell.mode);
        },
      },
    ],
  },
];
