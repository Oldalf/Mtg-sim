/** The epic spells (engine/game/epic.ts copies them at each of our upkeeps). */
import type { CardRules } from './card-rules';
import { SNAKE } from '../cards/tokens';

export const EPIC: CardRules[] = [
  {
    names: ['Endless Swarm'],
    resolve(game) {
      game.createTokens(SNAKE, game.hand.length);
    },
  },
  {
    names: ['Eternal Dominion'],
    resolve(game) {
      game.putCardFromOpponentLibrary();
    },
  },
];
