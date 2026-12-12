/**
 * Birgi, God of Storytelling // Harnfel, Horn of Bounty, a modal double-faced card: either face may be cast (the
 * back with GameCore.castBackFace; which one is the deck's choice). Birgi adds {R} whenever we cast a spell, kept
 * until the end of the turn; Harnfel digs two cards for a discarded one.
 */
import type { CardRules } from './card-rules';
import { playThisTurnTerms } from '../game/playable-exile';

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
    // the exiled cards go to the playable exile until the end of the turn (as Jeska's Will's)
    activatedAbilities: [
      {
        name: 'dig',
        canActivate: (game) =>
          game.library.length > 0 && game.cardToDiscardForCost() !== null,
        resolve(game, harnfel) {
          game.discardCardForCost();
          game.exileAsPlayable(
            game.takeTopCardsOfLibrary(CARDS_EXILED_BY_HARNFEL),
            playThisTurnTerms(harnfel.card.name),
          );
        },
      },
    ],
  },
];
