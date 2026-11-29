/**
 * The "Max speed" abilities (speed: engine/game/speed.ts; "Start your engines!" is read from the card text as each
 * permanent enters): Muraganda Raceway's mana, Avishkar Raceway's draw.
 */
import type { CardRules } from './card-rules';

export const SPEED: CardRules[] = [
  {
    names: ['Muraganda Raceway'],
    // {T}: add {C}; at max speed {T}: add {C}{C} instead
    manaSourceKind: (game) => (game.hasMaxSpeed() ? 'C2' : 'C'),
  },
  {
    names: ['Avishkar Raceway'],
    // ({T}: add {C} is the land's mana)
    activatedAbilities: [
      {
        name: 'draw',
        manaCost: '{3}',
        tapsIt: true,
        // max speed: {3}, {T}, discard a card: draw a card
        canActivate: (game) => game.hasMaxSpeed() && game.hand.length > 0,
        resolve(game) {
          game.discard(1);
          game.draw(1);
        },
      },
    ],
  },
  {
    names: ['Amonkhet Raceway'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its max-speed haste ({T}: target creature gains haste) isn't modelled.
  },
  {
    names: ['Vnwxt, Verbose Host'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its max-speed double draw is Mike's (decks/mike/game.ts cardsPerDrawEvent;
    // the draw-replacements row). No maximum hand size is GameCore.hasNoMaximumHandSize.
  },
  {
    names: ['Slick Imitator'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its max-speed copy of a spell is Mike's (decks/mike/game.ts imitate; the
    // copy-effects row).
  },
];
