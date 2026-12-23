/**
 * Gale + Haunted One, undying Spellseeker lines (primer: ./PRIMER.txt). The winning lines are found by the shared
 * search (../shared/line-search.ts): this deck gives it more to work with (undying, ways to tap Gale, sacrifice
 * spells), and holds those cards for it. Otherwise it plays like the other cEDH Gale decks (../shared/game.ts), with
 * Haunted One as the background.
 */
import './cards';
import { Candidate } from '../../../engine/game/game-types';
import { COMMANDER_SCORE } from '../shared/candidates';
import { BASE_VALUE } from '../shared/cards';
import { CedhGaleGame } from '../shared/game';
import { MulliganRule } from '../../../engine/game/mulligan';
import { HAUNTED_ONE, SPRINGLEAF_DRUM } from './cards';
import { HAUNTED_UNDYING_MULLIGAN } from './mulligan';

export class GaleHauntedUndyingGame extends CedhGaleGame {
  override readonly values: Record<string, number> = {
    ...BASE_VALUE,
    [HAUNTED_ONE]: 50,
    [SPRINGLEAF_DRUM]: 68,
  };

  override readonly keepRule: MulliganRule = HAUNTED_UNDYING_MULLIGAN;

  /** Haunted One once Gale is out (the shared candidates cast Gale). */
  override extraCandidates(): Candidate[] {
    const background = this.command.find((card) => card.name === HAUNTED_ONE);
    if (!background || !this.isGaleOut()) return [];
    return [
      {
        score: COMMANDER_SCORE - 5,
        cost: this.commanderCost(background, this.effectiveCost(background)),
        isInstantOrSorcery: false,
        action: () => this.castPermanent(background, true),
      },
    ];
  }
}
