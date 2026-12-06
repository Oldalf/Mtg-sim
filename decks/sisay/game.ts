/**
 * Sisay, Weatherlight Captain's deck (cEDH, Pontus's own): see PLAN.md.
 */
import { VALUE } from './cards';
import { buildCandidates } from './candidates';
import { Candidate } from '../../engine/game/game-types';
import { CreatureDeckGame } from '../../engine/game/creature-deck';

export class SisayGame extends CreatureDeckGame {
  override colors = ['W', 'U', 'B', 'R', 'G'];
  readonly values = VALUE;

  candidates(main2: boolean): Candidate[] {
    return buildCandidates(this, main2);
  }
}
