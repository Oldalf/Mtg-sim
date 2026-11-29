/**
 * Auras and Equipment (engine/game/attachments.ts): what they give the creature they are attached to, their equip
 * abilities and attack triggers.
 */
import type { CardRules } from './card-rules';
import type { Permanent } from '../game/game-types';
import {
  attachAuraAsItEnters,
  attachedCreatureOf,
  equipAbility,
  isAttachedTo,
} from '../game/attachments';
import { ventureIntoDungeon } from '../game/dungeons';

/** The keywords an Equipment or Aura gives the creature it is attached to (none to the others). */
const givesAttachedCreature =
  (keywords: string[]) =>
  (_game: unknown, attachment: Permanent, creature: Permanent): string[] =>
    isAttachedTo(creature, attachment) ? keywords : [];

export const AURAS_AND_EQUIPMENT: CardRules[] = [
  {
    names: ['Lightning Greaves'],
    attachment: 'equipment',
    keywordsItGivesTo: givesAttachedCreature(['haste', 'shroud']),
    activatedAbilities: [equipAbility('{0}')],
  },
  {
    names: ['Swiftfoot Boots'],
    attachment: 'equipment',
    keywordsItGivesTo: givesAttachedCreature(['hexproof', 'haste']),
    activatedAbilities: [equipAbility('{1}')],
  },
  {
    names: ['Whispersilk Cloak'],
    attachment: 'equipment',
    keywordsItGivesTo: givesAttachedCreature(['unblockable', 'shroud']),
    activatedAbilities: [equipAbility('{2}')],
  },
  {
    names: ["Delver's Torch"],
    attachment: 'equipment',
    powerAndToughnessBonus: (_game, torch, creature) =>
      isAttachedTo(creature, torch) ? 1 : 0,
    whenAttachedCreatureAttacks(game) {
      ventureIntoDungeon(game);
    },
    activatedAbilities: [equipAbility('{3}')],
  },
  {
    names: ['Atomic Microsizer'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its attack trigger (up to one target creature can't be blocked and has base
    // power and toughness 1/1 this turn) isn't modelled.
    attachment: 'equipment',
    powerAndToughnessBonus: (_game, microsizer, creature) =>
      isAttachedTo(creature, microsizer)
        ? { power: 1, toughness: 0 }
        : { power: 0, toughness: 0 },
    activatedAbilities: [equipAbility('{2}')],
  },
  {
    names: ['Hand of Vecna'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: "or a creature you control named Vecna" isn't modelled.
    attachment: 'equipment',
    onBeginningOfCombat(game, handOfVecna) {
      // on our turn: the equipped creature gets +X/+X until end of turn, X the cards in our hand
      const creature = attachedCreatureOf(game, handOfVecna);
      if (!creature || !game.isOurTurn()) return;
      const cardsInHand = game.hand.length;
      game.giveUntilEndOfTurn(creature, {
        power: cardsInHand,
        toughness: cardsInHand,
      });
    },
    activatedAbilities: [
      equipAbility('{2}'),
      {
        // Equip: pay 1 life for each card in our hand
        ...equipAbility('{0}'),
        name: 'equip for life',
        resolve(game, handOfVecna, chosen) {
          game.myLife -= game.hand.length;
          equipAbility('{0}').resolve(game, handOfVecna, chosen);
        },
      },
    ],
  },
  {
    names: ['Nerd Rage'],
    attachment: 'aura',
    // (its creature's "you have no maximum hand size" is GameCore.hasNoMaximumHandSize)
    onEnter(game, nerdRage) {
      attachAuraAsItEnters(game, nerdRage);
      game.draw(2);
    },
    whenAttachedCreatureAttacks(game, _nerdRage, creature) {
      // if we have ten or more cards in hand: +10/+10 until end of turn
      if (game.hand.length >= 10)
        game.giveUntilEndOfTurn(creature, { power: 10, toughness: 10 });
    },
  },
  {
    names: ['Aqueous Form'],
    attachment: 'aura',
    onEnter(game, aqueousForm) {
      attachAuraAsItEnters(game, aqueousForm);
    },
    keywordsItGivesTo: givesAttachedCreature(['unblockable']),
    whenAttachedCreatureAttacks(game) {
      game.scry(1);
    },
  },
];
