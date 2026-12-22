/**
 * Thoughtseize and Duress: we look at an opponent's hand and take a card from it (cardToTakeFromOpponentHand). A pod
 * has the real hand (GameCore.opponentDiscardsCardWeChoose); a goldfish opponent has no hand to look at, so there
 * is nothing to take (Thoughtseize still costs its 2 life).
 */
import type { CardDef } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import type { CardRules } from './card-rules';

const THOUGHTSEIZE_LIFE_LOSS = 2;

/** An opponent reveals its hand and discards a card of ours to choose among those `isAllowed` accepts. Returns false
 *  when there is no target (no opponent left, or the target countered it): the spell then does nothing. */
function takeCardFromAnOpponentsHand(
  game: GameCore,
  spell: CardDef,
  isAllowed: (card: CardDef) => boolean,
): boolean {
  const slot = game.targetOpponentFor(spell.name, 0);
  if (slot === null) return false;
  game.opponentDiscardsCardWeChoose(slot, isAllowed, spell.name);
  return true;
}

export const OPPONENT_HAND_DISCARDS: CardRules[] = [
  {
    // (the card may target us too: no reason to)
    names: ['Thoughtseize'],
    resolve(game, spell) {
      if (
        !takeCardFromAnOpponentsHand(game, spell, (card) => card.land === null)
      )
        return;
      game.loseLife(THOUGHTSEIZE_LIFE_LOSS);
    },
  },
  {
    names: ['Duress'],
    resolve(game, spell) {
      takeCardFromAnOpponentsHand(
        game,
        spell,
        (card) => card.land === null && !card.isCreature,
      );
    },
  },
];
