/**
 * Birgi, God of Storytelling // Harnfel, Horn of Bounty, a modal double-faced card: either face may be cast (the
 * back with GameCore.castBackFace; which one is the deck's choice). Birgi adds {R} whenever we cast a spell, kept
 * until the end of the turn; Harnfel digs two cards for a discarded one.
 */
import type { CardRules } from './card-rules';

export const BIRGI = 'Birgi, God of Storytelling';
export const HARNFEL = 'Harnfel, Horn of Bounty';
/** How many cards Harnfel exiles each time. */
const CARDS_EXILED_BY_HARNFEL = 2;

export const BIRGI_AND_HARNFEL: CardRules[] = [
  {
    names: [BIRGI],
    // CHECK WHEN ANOTHER DECK PLAYS IT: boasting twice is not modelled. The spells Etali casts from the opponents'
    // libraries are a table, not casts, so they add no {R}.
    onWeCastSpell(game, birgi) {
      game.pool.R += 1;
      game.redManaKeptUntilEndOfTurn += 1;
      game.say(' ', birgi.card, 'adds {R} (kept until the end of the turn)');
    },
  },
  {
    names: [HARNFEL],
    // the exiled cards wait in hand and are exiled at the end of the turn unless played (cardsPlayableThisTurnOnly,
    // as Jeska's Will); they can't be discarded for its cost (cardToDiscardForCost)
    activatedAbilities: [
      {
        name: 'dig',
        canActivate: (game) =>
          game.library.length > 0 && game.cardToDiscardForCost() !== null,
        resolve(game, harnfel) {
          game.discardCardForCost();
          const exiled = game.takeTopCardsOfLibrary(CARDS_EXILED_BY_HARNFEL);
          game.say(' ', harnfel.card, 'exiles', exiled, 'to play this turn');
          for (const card of exiled) {
            game.putCard(card, 'hand');
            game.cardsPlayableThisTurnOnly.push(card);
          }
        },
      },
    ],
  },
];
