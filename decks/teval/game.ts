/**
 * Teval, the Balanced Scale's deck (Friend 4's Sultai self-mill and graveyard value, pod-only): its choices. The
 * win, combat, values and the planner's score come from the engine's CreatureDeckGame; the rules of its cards are
 * the engine's (engine/card-rules/self-mill.ts, doublers.ts...).
 *
 * Files: cards.ts (names, values), game.ts (this file), candidates.ts (what the AI may do now).
 *
 * The engine of the deck: whenever one or more cards leave our graveyard (a reanimation, a land coming back, a card
 * returned to hand), Teval, Tormod and Teval's Judgment make Zombies; Doubling Season and Parallel Lives double
 * them. Self-mill (Teval's attack, Sidisi, Six, Lumra, the Grave-Reaver) fills the graveyard and lands come back
 * from it (landfall: Rampaging Baloths, Ob Nixilis, Tatyova, Aesi).
 */
import { TEVAL, VALUE, isZombie } from './cards';
import { buildCandidates } from './candidates';
import { Candidate, Permanent } from '../../engine/game/game-types';
import { CreatureDeckGame } from '../../engine/game/creature-deck';
import { returnBestCreatureCardToHand } from '../../engine/card-rules/self-mill';

export class TevalGame extends CreatureDeckGame {
  override colors = ['B', 'G', 'U'];
  readonly values = VALUE;

  zombies(): Permanent[] {
    return this.creatures().filter((permanent) => isZombie(permanent.card));
  }

  /** The best creature card in our graveyard to our hand (paying life if lifeCost is set). */
  returnCreatureToHand(lifeCost = 0): boolean {
    return returnBestCreatureCardToHand(this, lifeCost);
  }

  // ================================================================ the planner and the pod
  override positionValue(): number {
    let value = super.positionValue();
    if (this.isOnBattlefield(TEVAL)) value += 60;
    value += 4 * this.graveyard.length;
    return value;
  }

  override podClose(): number {
    return Math.min(1, super.podClose() + 0.03 * this.zombies().length);
  }

  candidates(main2: boolean): Candidate[] {
    return buildCandidates(this, main2);
  }
}
