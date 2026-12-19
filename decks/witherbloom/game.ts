/**
 * Witherbloom, the Balancer's deck (cEDH, Pontus's own list, Golgari): see PLAN.md.
 *
 * Files:
 *   cards.ts       card names, values, the cards held back
 *   game.ts        this file: WitherbloomGame
 *   candidates.ts  everything the AI may do now, with a score each
 *
 * The rules of the cards are the engine's (engine/card-rules/). The win, combat and values come from the engine's
 * CreatureDeckGame.
 */
import { VALUE } from './cards';
import { buildCandidates } from './candidates';
import { Candidate } from '../../engine/game/game-types';
import { CreatureDeckGame } from '../../engine/game/creature-deck';

export class WitherbloomGame extends CreatureDeckGame {
  override colors = ['B', 'G'];
  readonly values = VALUE;

  candidates(main2: boolean): Candidate[] {
    return buildCandidates(this, main2);
  }
}
