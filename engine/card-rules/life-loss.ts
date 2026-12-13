/**
 * Cards that care about life being lost: the opponents' (doubled, given back to us, lost again) and ours (cards drawn).
 */
import type { CardRules } from './card-rules';
import type { GameCore } from '../game/game-core';
import { hasCreatureType } from '../cards/cards';

export const LIFE_LOSS: CardRules[] = [
  {
    names: ['Unholy Annex'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: Ritual Chamber (the room's other door: a 6/6 flying Demon) is not modelled.
    onEndStep(game) {
      game.draw(1);
      const controlsDemon = game.battlefield.some((permanent) =>
        hasCreatureType(permanent.card, 'Demon'),
      );
      if (controlsDemon) game.drainAllOpponents(2);
      else game.loseLife(2);
    },
  },
  {
    // Skip your draw step. Whenever you discard a card, exile it from your graveyard. Pay 1 life: exile the top card
    // face down, to our hand at our next end step. The life is paid at the end of main 2 (the deck's
    // lifeToPayForNecropotence), so the cards come at this end step, before the cleanup discard.
    names: ['Necropotence'],
    skipsOurDrawStep: true,
    onWeDiscard(game, _necropotence, card) {
      if (!game.graveyard.includes(card)) return;
      game.moveCard(card, 'graveyard', 'exile');
      game.say('  Necropotence exiles the discarded', card);
    },
    onEndStep(game, necropotence) {
      const lifePaid = game.lifeToPayForNecropotence();
      if (lifePaid <= 0) return;
      game.loseLife(lifePaid);
      for (const card of game.takeTopCardsOfLibrary(lifePaid))
        game.putCard(card, 'hand');
      game.say(
        `${lifePaid} life paid: ${lifePaid} cards to hand`,
        necropotence.card,
      );
    },
  },
  {
    names: ['Gray Merchant of Asphodel'],
    onEnter(game) {
      game.gainLife(game.drainEach(game.devotion('B')));
    },
  },
  {
    names: ['Bloodletter of Aclazotz'],
    // "If an opponent would lose life during your turn"
    opponentLifeLossMultiplier(game) {
      return game.isOurTurn() ? 2 : 1;
    },
  },
  {
    names: ['Exquisite Blood', 'Bloodthirsty Conqueror'],
    onOpponentLosesLife(game, _permanent, lost) {
      game.gainLife(lost);
    },
  },
  {
    names: ['Vilis, Broker of Blood'],
    onWeLoseLife(game, _permanent, amount) {
      game.draw(amount);
    },
  },
  {
    names: ['Archfiend of Despair'],
    // "Your opponents can't gain life" (a pod; GameCore.gainLife asks) and, at the beginning of each end step (ours and
    // every other player's), each opponent loses the life it lost this turn, again. The life lost in our turn counts
    // from after our upkeep.
    opponentsCantGainLife: true,
    onEndStep(game) {
      loseLifeLostThisTurnAgain(game);
    },
    onOtherPlayersEndStep(game) {
      loseLifeLostThisTurnAgain(game);
    },
  },
];

/** Archfiend of Despair: each opponent loses the life it lost this turn, again. */
function loseLifeLostThisTurnAgain(game: GameCore): void {
  for (let i = 0; i < game.life.length; i++) {
    const lostThisTurn =
      (game.opponentLifeAtTurnStart[i] ?? game.life[i]) - game.life[i];
    if (lostThisTurn > 0 && game.isOpponentAlive(i))
      game.damageOpponent(i, lostThisTurn);
  }
}
