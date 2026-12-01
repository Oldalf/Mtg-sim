/**
 * Cards that say "you win the game" outside the draws (Laboratory Maniac's is in draw-triggers.ts): Twenty-Toed Toad,
 * Fblthp, Impossibly Lost.
 * GameCore.winTheGame.
 */
import type { CardRules } from './card-rules';

export const ALTERNATE_WINS: CardRules[] = [
  {
    names: ['Twenty-Toed Toad'],
    // (its maximum hand size of twenty is GameCore.maximumHandSize)
    // Both triggers happen as we attack; the win's resolves last, so the counter and the card count for it.
    onWeAttack(game, toad, attackers) {
      // whenever we attack with two or more creatures: a +1/+1 counter on it and a card
      if (attackers.length >= 2) {
        game.addCounters(toad, 1);
        game.draw(1);
      }
      // whenever it attacks: we win with twenty or more counters on it or twenty or more cards in hand
      if (
        attackers.includes(toad) &&
        (toad.counters >= 20 || game.hand.length >= 20)
      )
        game.winTheGame('Toad');
    },
  },
  {
    names: ['Fblthp, Impossibly Lost'],
    // one or more opponents dealt combat damage in our turn (by our creatures: the only combat damage of our turn)
    onOurCreaturesDealCombatDamage(game, fblthp) {
      // draw two; with the library empty we win, also when a draw found it empty ("you still win")
      game.draw(Math.min(2, game.library.length));
      if (!game.library.length && !game.died) game.winTheGame('mill');
      // he shuffles himself into the library
      game.takeFromBattlefieldIfThere(fblthp);
      game.putCard(fblthp.card, 'library');
      game.shuffle();
      game.say('Fblthp shuffles into the library');
    },
  },
];
