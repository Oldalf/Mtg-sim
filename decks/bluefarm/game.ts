/**
 * Blue Farm's deck (Tymna the Weaver + Kraum, Ludevic's Opus; cEDH, a friend's, pod-only): its choices. The win,
 * combat, values and the planner's score come from the engine's CreatureDeckGame; the combo's pieces, its win and the
 * pod's answer to it from OracleComboDeckGame (engine/game/oracle-combo-deck.ts, the Breach loop in
 * engine/game/breach-loop.ts). The rules of its cards are the engine's (Tymna: engine/card-rules/attack-triggers.ts,
 * Kraum: engine/card-rules/opponent-spell-triggers.ts).
 *
 * Files: cards.ts (names, values), game.ts (this file), candidates.ts (what the AI may do now).
 *
 * How the deck wins (primer.md): Underworld Breach + Lion's Eye Diamond + Brain Freeze, finished with Thassa's
 * Oracle or by milling the opponents (the centrepiece); Thassa's Oracle + Demonic Consultation / Tainted Pact. The
 * tutors go for the line with fewer pieces missing, the Breach line on a tie. PLAN.md task 10 says what is done.
 */
import { COUNTERSPELLS, VALUE } from './cards';
import { buildCandidates } from './candidates';
import { CardDef } from '../../engine/cards/cards';
import { Candidate } from '../../engine/game/game-types';
import { firstMax } from '../../engine/util/lists';
import {
  LIBRARY_EXILERS,
  OracleComboDeckGame,
  THASSAS_ORACLE,
} from '../../engine/game/oracle-combo-deck';

export class BlueFarmGame extends OracleComboDeckGame {
  override colors = ['W', 'U', 'B', 'R'];
  readonly values = VALUE;
  readonly counterspellNames = COUNTERSPELLS;

  /** The pieces the Thassa's Oracle line misses: the Oracle, the exiler. */
  oracleLinePiecesMissing(): string[] {
    return [
      ...(this.hasOracle() ? [] : [THASSAS_ORACLE]),
      ...(this.libraryExilerInHand() ? [] : LIBRARY_EXILERS),
    ];
  }

  /** The primer: a missing piece of the line closer to done (the Breach line on a tie, it is the centrepiece);
   *  protection when both lines are done or out of reach and we hold no counterspell; else the card we want most. */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    const candidates = this.library.filter(allowed);
    const findable = (names: string[]) =>
      names
        .map((name) => candidates.find((card) => card.name === name))
        .find((card) => card !== undefined);
    const breachMissing = this.breachLoopPiecesMissing();
    const oracleMissing = this.oracleLinePiecesMissing();
    // (the exiler counts as one piece: either one does)
    const oracleMissingCount =
      (this.hasOracle() ? 0 : 1) + (this.libraryExilerInHand() ? 0 : 1);
    const isBreachLineCloser =
      breachMissing.length > 0 &&
      (oracleMissingCount === 0 || breachMissing.length <= oracleMissingCount);
    const missingPiece = isBreachLineCloser
      ? (findable(breachMissing) ?? findable(oracleMissing))
      : (findable(oracleMissing) ?? findable(breachMissing));
    if (missingPiece) return missingPiece;
    if (!this.hand.some((card) => COUNTERSPELLS.includes(card.name))) {
      const protection = findable(COUNTERSPELLS);
      if (protection) return protection;
    }
    return candidates.length
      ? firstMax(candidates, (card) => this.cardValue(card))
      : super.tutorTarget(allowed, toTop, spent, rampOk);
  }

  candidates(main2: boolean): Candidate[] {
    return buildCandidates(this, main2);
  }
}
