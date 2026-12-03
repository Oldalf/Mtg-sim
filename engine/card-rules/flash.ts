/**
 * Flash as a permission (rule 702.8): the permanents that let us cast spells as though they had flash (the hook
 * flashFor), and a card with flash under a condition (hasFlashWhen). engine/game/instant-speed.ts reads them.
 */
import type { CardRules } from './card-rules';

export const FLASH: CardRules[] = [
  {
    names: ['Leyline of Anticipation'],
    // (it starts on the battlefield from the opening hand with the opponents' end-step window on: instant-speed.ts)
    flashFor: 'all',
  },
  {
    names: ['High Fae Trickster'],
    flashFor: 'all',
  },
  {
    names: ['Vedalken Orrery'],
    flashFor: 'all',
  },
  {
    names: ['Valley Floodcaller'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its trigger on a noncreature spell (Birds, Frogs, Otters and Rats get +1/+1
    // and untap) isn't modelled.
    flashFor: 'noncreature',
  },
  {
    names: ['Wizards of Thay'],
    // (its cost reduction: card-facts.ts REDUCE_INSTANT_SORCERY_COST)
    // CHECK WHEN ANOTHER DECK PLAYS IT: myriad isn't modelled.
    flashFor: 'sorceries',
  },
  {
    names: ['Scarring Memories'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the opponent's sacrifice and discard aren't modelled.
    hasFlashWhen(game) {
      // while we control an attacking legendary creature
      return game.battlefield.some(
        (permanent) =>
          permanent.isAttacking && permanent.card.types.has('legendary'),
      );
    },
    resolve(game) {
      // target opponent (the one closest to dead) loses 3 life
      const target = game.targetOpponentFor('Scarring Memories', 3);
      if (target !== null) game.opponentLosesLife(target, 3);
    },
  },
];
