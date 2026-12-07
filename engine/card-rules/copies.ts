/**
 * Copy effects: Aurora Shifter becomes a copy of another creature (Permanent.copyOf, GameCore.becomeCopy), Slick
 * Imitator copies a spell we cast (spell-copies.ts copySpell), Deadpool, Trading Card exchanges text boxes with
 * another creature (Permanent.textBoxOf, GameCore.exchangeTextBoxes).
 */
import { rulesOfPermanent } from './card-rules';
import type { CardRules } from './card-rules';
import { copySpell } from '../game/spell-copies';

export const DEADPOOL = 'Deadpool, Trading Card';

export const COPIES: CardRules[] = [
  {
    // as he enters, he may exchange text boxes with another creature of ours (the deck's choice); the upkeep loss and
    // the sacrifice belong to whichever creature has his text box (rulesOfPermanent)
    // the exchange is "as he enters", so he enters with the other text box: its enters trigger is his (Badgermole
    // Cub's earthbend)
    // CHECK WHEN ANOTHER DECK PLAYS IT: only activated abilities, the enters trigger and the upkeep trigger follow
    // the text box; other triggers and static abilities (Sisay's power bonus, Badgermole's extra {G}) stay with the
    // card.
    names: [DEADPOOL],
    onEnter(game, deadpool) {
      const other = game.creatureToExchangeTextBoxWith(deadpool);
      if (!other || other === deadpool || !game.battlefield.includes(other))
        return;
      game.exchangeTextBoxes(deadpool, other);
      rulesOfPermanent(deadpool)?.onEnter?.(game, deadpool);
    },
    onUpkeep(game) {
      game.loseLife(3);
    },
    activatedAbilities: [
      {
        // {3}, sacrifice this creature: each other player draws a card
        name: 'each other player draws',
        manaCost: '{3}',
        resolve(game, source) {
          game.sacrifice(source);
          game.eachOpponentDraws(1);
        },
      },
    ],
  },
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
