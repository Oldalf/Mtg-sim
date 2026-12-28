/**
 * Kefka, Court Mage's deck (cEDH, a friend's, pod-only): its choices. The win, combat, values and the planner's score
 * come from the engine's CreatureDeckGame; the combo's pieces, its win and the pod's answer to it from
 * OracleComboDeckGame (engine/game/oracle-combo-deck.ts, the Breach loop in engine/game/breach-loop.ts). The rules of
 * its cards are the engine's (Kefka: engine/card-rules/discard-draws.ts, Thassa's Oracle, Demonic Consultation and
 * Tainted Pact: engine/card-rules/library-combo.ts).
 *
 * Files: cards.ts (names, values), game.ts (this file), candidates.ts (what the AI may do now),
 * gifts-piles.ts, gifts-line.ts, gifts-before-our-turn.ts (Gifts Ungiven).
 *
 * How the deck wins: Demonic Consultation or Tainted Pact exiles the library, then Thassa's Oracle wins the game
 * (cast in that order, with the mana for both). The tutors fetch the missing piece first, protection second. The
 * search for this turn's winning line is the engine's (engine/game/win-line-deck.ts).
 */
import {
  COMBO_PIECES,
  COUNTERSPELLS,
  FAST_MANA,
  GIFTS_UNGIVEN,
  KEFKA,
  THASSAS_ORACLE,
  TUTORS,
  TUTORS_TO_HAND,
  VALUE,
} from './cards';
import { buildCandidates } from './candidates';
import {
  giftsBeforeOurTurnCandidates,
  manaHeldForGifts,
} from './gifts-before-our-turn';
import type { RememberedGifts } from './gifts-before-our-turn';
import {
  GIFTS_WIN_COST,
  canTutorForGifts,
  giftsMoves,
  playGiftsMove,
} from './gifts-line';
import {
  canCastGifts,
  cardsWantedFromGifts,
  isSafeToOffer,
  missingHalfOfGiftsAndBreach,
} from './gifts-piles';
import type { PlannedGifts } from './gifts-piles';
import { CardDef } from '../../engine/cards/cards';
import { Candidate, Permanent } from '../../engine/game/game-types';
import { firstMax } from '../../engine/util/lists';
import {
  COMBO_PIECE_DISCARD_VALUE,
  LIBRARY_EXILERS,
} from '../../engine/game/oracle-combo-deck';
import { castUpkeepTutorForTheWin } from '../../engine/game/upkeep-tutor';
import type { WinLineMove } from '../../engine/game/win-line';
import { WinLineDeckGame } from '../../engine/game/win-line-deck';

/** Necropotence digs for a missing piece down to this much life (as Blue Farm). */
const LIFE_KEPT_FROM_NECROPOTENCE = 22;

/** Gifts Ungiven is discarded after everything but the combo pieces (Kefka makes us discard every round). */
const GIFTS_DISCARD_VALUE = 90;

export class KefkaGame extends WinLineDeckGame {
  override colors = ['U', 'B', 'R'];
  readonly values = VALUE;
  readonly counterspellNames = COUNTERSPELLS;
  override readonly necropotenceDig = {
    lifeKept: LIFE_KEPT_FROM_NECROPOTENCE,
    fastManaNames: FAST_MANA,
    isTutorForAPiece: (card: CardDef) => TUTORS.includes(card.name),
  };

  readonly winLineCards = {
    tutorsToHand: TUTORS_TO_HAND,
    manaCards: FAST_MANA,
  };

  /** The Gifts Ungiven found for the end of the opponents' turns (gifts-before-our-turn.ts). */
  rememberedGifts: RememberedGifts | null = null;
  /** The pile of the Gifts Ungiven being cast for a win, or null: giftsUngivenPile chooses. */
  plannedGifts: PlannedGifts | null = null;

  // ================================================================ Gifts Ungiven for a win
  override isOwnWinLineInReach(tutorsInHand: number): boolean {
    return canCastGifts(this) || (tutorsInHand > 0 && canTutorForGifts(this));
  }
  override ownMovesOpponentsChoose(): WinLineMove[][] {
    return giftsMoves(this);
  }
  override ownTutorTargets(): string[] {
    return canTutorForGifts(this) ? [GIFTS_UNGIVEN] : [];
  }
  override winCostWithOwnTarget(target: string): string | null {
    return target === GIFTS_UNGIVEN ? GIFTS_WIN_COST : null;
  }
  override playOwnWinLineMove(move: WinLineMove): boolean {
    return playGiftsMove(this, move);
  }
  override opponentsEndStepCandidates(): Candidate[] {
    return giftsBeforeOurTurnCandidates(this);
  }
  /** Mana kept untapped on our turn: the pod's hold for answers, plus Gifts Ungiven's for the opponents' end step. */
  override podReserve(): number {
    return super.podReserve() + manaHeldForGifts(this);
  }

  override upkeep(): void {
    super.upkeep();
    // (the planner's copies look one play ahead: a search in each would be far too slow)
    if (!this.inRollout) castUpkeepTutorForTheWin(this);
  }

  /** Cavern of Souls names Wizard, the type most of our creatures have (six: Kefka and Thassa's Oracle among them;
   *  Pontus 2026-12-20). */
  override chosenCreatureType(_card: CardDef): string | null {
    return 'Wizard';
  }

  // ================================================================ choices
  /** Kefka is not blinked (Displacer Kitten) when his "each player discards" would take a combo piece of ours: the
   *  hand holds nothing else (Thassa's Oracle while Tainted Pact is cast). */
  override blinkValue(permanent: Permanent): number {
    const wouldDiscardAComboPiece =
      this.hand.length > 0 &&
      this.hand.every(
        (card) => this.discardValue(card) >= COMBO_PIECE_DISCARD_VALUE,
      );
    if (permanent.card.name === KEFKA && wouldDiscardAComboPiece) return -1;
    return super.blinkValue(permanent);
  }

  /** Gifts Ungiven in a winning line: its planned pile. Else what gifts-piles.ts wants, and the opponent bins the two
   *  we want most. */
  override giftsUngivenPile(): { searched: CardDef[]; toGraveyard: CardDef[] } {
    const planned = this.plannedGifts;
    const searched: CardDef[] = [];
    const take = (card: CardDef) => {
      searched.push(card);
      this.takeCard(card, 'library');
    };
    // (a planned card can have left the library since: drawn or milled on the way)
    for (const name of planned?.pile ?? cardsWantedFromGifts(this)) {
      const card = this.library.find((other) => other.name === name);
      if (card && searched.length < 4) take(card);
    }
    if (planned)
      return {
        searched,
        toGraveyard: searched.filter(
          (card) => !planned.keptCards.includes(card.name),
        ),
      };
    while (searched.length < 4) {
      const pickedNames = searched.map((card) => card.name);
      const target = this.tutorTarget(
        (card) => isSafeToOffer(this, card) && !pickedNames.includes(card.name),
        false,
      );
      if (target === null) break;
      take(target);
    }
    return { searched, toGraveyard: searched.slice(0, 2) };
  }

  /** The missing piece of the combo first (Thassa's Oracle, then the cheaper exiler), protection second (a counterspell
   *  when we hold none), else the card we want most. */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    const plannedCard = this.plannedTutorTarget(allowed);
    if (plannedCard) return plannedCard;
    const candidates = this.library.filter(allowed);
    const findable = (names: string[]) =>
      names
        .map((name) => candidates.find((card) => card.name === name))
        .find((card) => card !== undefined);
    const otherHalf = missingHalfOfGiftsAndBreach(this);
    const otherHalfCard = otherHalf && findable([otherHalf]);
    if (otherHalfCard) return otherHalfCard;
    // (when this search can't find Thassa's Oracle, the exiler is the missing piece it can find)
    const oracleLinePiece =
      (!this.hasOracle() ? findable([THASSAS_ORACLE]) : undefined) ??
      (!this.libraryExilerInHand() ? findable(LIBRARY_EXILERS) : undefined);
    // the Breach loop's last missing piece comes first when the Oracle line misses more
    const breachMissing = this.breachLoopPiecesMissing();
    const oracleLineMissing =
      (this.hasOracle() ? 0 : 1) + (this.libraryExilerInHand() ? 0 : 1);
    const breachLinePiece =
      breachMissing.length === 1 && oracleLineMissing > 1
        ? findable(breachMissing)
        : undefined;
    const missingPiece = breachLinePiece ?? oracleLinePiece;
    if (missingPiece) return missingPiece;
    if (!this.hand.some((card) => COUNTERSPELLS.includes(card.name))) {
      const protection = findable(COUNTERSPELLS);
      if (protection) return protection;
    }
    // (the other piece when the first is out of reach of this search)
    const anyPiece = findable(COMBO_PIECES);
    if (anyPiece && !this.hand.some((card) => card === anyPiece))
      return anyPiece;
    return candidates.length
      ? firstMax(candidates, (card) => this.cardValue(card))
      : super.tutorTarget(allowed, toTop, spent, rampOk);
  }

  override discardValue(card: CardDef): number {
    return card.name === GIFTS_UNGIVEN
      ? GIFTS_DISCARD_VALUE
      : super.discardValue(card);
  }

  candidates(main2: boolean): Candidate[] {
    return buildCandidates(this, main2);
  }
}
