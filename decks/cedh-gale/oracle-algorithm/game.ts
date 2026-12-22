/**
 * Gale + Scion of Halaster, Oracle / Algorithm build (primer: PRIMER.txt). The shared base game
 * (../shared/game.ts) plays the Thassa's Oracle line with Demonic Consultation / Tainted Pact, Laboratory Maniac and
 * Gale's recasts. This deck adds:
 *   - the poison backup: Prologue to Phyresis early, then Expansion Algorithm (poison-plan.ts),
 *   - Cavern of Souls naming Wizard,
 *   - a second try when the library exiler is answered: Snapcaster Mage's flashback, or the other exiler in hand
 *     (spent as backup against an answer: winAttempt, podBurnCounters),
 *   - Gale's recast of Prologue to Phyresis, and of an exiler once Laboratory Maniac is out.
 */
import './cards';
import { CardDef, Cost } from '../../../engine/cards/cards';
import { Candidate, WinAttempt } from '../../../engine/game/game-types';
import { LIBRARY_EXILERS } from '../../../engine/game/oracle-combo-deck';
import { BASE_HOLD, LABORATORY_MANIAC, TUTORS } from '../shared/cards';
import { CedhGaleGame } from '../shared/game';
import {
  CAVERN_CREATURE_TYPE,
  CAVERN_OF_SOULS,
  EXPANSION_ALGORITHM,
  PROLOGUE_TO_PHYRESIS,
  SNAPCASTER_MAGE,
} from './cards';
import { poisonCandidates } from './poison-plan';

const RECAST_PROLOGUE = 50;
const RECAST_EXILER_FOR_MANIAC = 100;
const TUTOR_DISCARD_VALUE = 75;

/** A second try at the library exiler: what it costs and what happens when it is spent. */
interface ExilerRetry {
  /** What the log says answered back. */
  name: string;
  cost: Cost;
  spend: () => void;
}

export class GaleOracleAlgorithmGame extends CedhGaleGame {
  /** Held until their own line: Algorithm for the lethal X, Snapcaster Mage for a second try at the exiler. */
  override readonly holdNames: ReadonlySet<string> = new Set([
    ...BASE_HOLD,
    EXPANSION_ALGORITHM,
    SNAPCASTER_MAGE,
  ]);

  override extraCandidates(): Candidate[] {
    return poisonCandidates(this);
  }

  /** Cavern of Souls names Wizard: Thassa's Oracle, Laboratory Maniac, Snapcaster Mage and Gale can't be countered. */
  override chosenCreatureType(card: CardDef): string | null {
    return card.name === CAVERN_OF_SOULS
      ? CAVERN_CREATURE_TYPE
      : super.chosenCreatureType(card);
  }

  // ================================================================ tutor choices
  /** A tutor that can't fetch a missing piece itself (Merchant Scroll: blue instants only) takes the tutor that can
   *  (Mystical Tutor), not a counterspell. */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    const missingPieces = this.oracleLinePiecesMissing();
    const canFetchPiece = this.library.some(
      (card) => missingPieces.includes(card.name) && allowed(card),
    );
    if (!canFetchPiece) {
      const tutor = this.library.find(
        (card) => TUTORS.includes(card.name) && allowed(card),
      );
      if (tutor) return tutor;
    }
    return super.tutorTarget(allowed, toTop, spent, rampOk);
  }

  /** Tutors are worth more than a counterspell in hand: never imprinted or binned before one. */
  override discardValue(card: CardDef): number {
    return TUTORS.includes(card.name)
      ? TUTOR_DISCARD_VALUE
      : super.discardValue(card);
  }

  // ================================================================ Gale's recasts
  override galeRecastValue(card: CardDef): number {
    if (card.name === PROLOGUE_TO_PHYRESIS) return RECAST_PROLOGUE;
    const isManiacOut = this.isOnBattlefield(LABORATORY_MANIAC);
    if (isManiacOut && LIBRARY_EXILERS.includes(card.name))
      return RECAST_EXILER_FOR_MANIAC;
    return super.galeRecastValue(card);
  }

  /** The lethal Expansion Algorithm recasts nothing: the mana is the X. */
  override instantOrSorceryToCastFromGraveyard(
    spellCastFromHand: CardDef,
    options: CardDef[],
  ): CardDef | null {
    if (spellCastFromHand.name === EXPANSION_ALGORITHM) return null;
    return super.instantOrSorceryToCastFromGraveyard(
      spellCastFromHand,
      options,
    );
  }

  /** Snapcaster Mage: flashback for the library exiler first. */
  override cardToGiveFlashback(cards: CardDef[]): CardDef | null {
    return (
      cards.find((card) => LIBRARY_EXILERS.includes(card.name)) ??
      super.cardToGiveFlashback(cards)
    );
  }

  // ================================================================ a second try at the exiler
  /** The tries left after the exiler of a win is answered: the other exiler in hand, then Snapcaster Mage with the
   *  first one in the graveyard. Each must be payable together with the ones before it. */
  exilerRetries(): ExilerRetry[] {
    const retries: ExilerRetry[] = [];
    const spareExiler = this.hand.find((card) =>
      LIBRARY_EXILERS.includes(card.name),
    );
    if (spareExiler)
      retries.push({
        name: spareExiler.name,
        cost: this.effectiveCost(spareExiler),
        spend: () => {
          this.takeCard(spareExiler, 'hand');
          this.putCard(spareExiler, 'graveyard');
        },
      });
    const snapcaster = this.hand.find((card) => card.name === SNAPCASTER_MAGE);
    const binnedExiler = this.graveyard.find((card) =>
      LIBRARY_EXILERS.includes(card.name),
    );
    if (snapcaster && binnedExiler)
      retries.push({
        name: SNAPCASTER_MAGE,
        cost: this.effectiveCost(snapcaster).plus(
          this.effectiveCost(binnedExiler, null, true),
        ),
        spend: () => {
          this.takeCard(snapcaster, 'hand');
          this.enter(snapcaster);
          this.takeCard(binnedExiler, 'graveyard');
          this.putCard(binnedExiler, 'exile'); // flashback exiles it
        },
      });
    return retries;
  }

  private affordableExilerRetries(): ExilerRetry[] {
    if (this.libraryExiledForOracle === null) return [];
    const affordable: ExilerRetry[] = [];
    let totalCost = new Cost();
    for (const retry of this.exilerRetries()) {
      const costWithRetry = totalCost.plus(retry.cost);
      if (!this.canPay(costWithRetry, true)) continue;
      totalCost = costWithRetry;
      affordable.push(retry);
    }
    return affordable;
  }

  /** Each affordable retry is one more answer the others need (like a counterspell held back). */
  override winAttempt(): WinAttempt | null {
    const declaredWin = this.currentDeclaredWin();
    if (declaredWin && this.wonTheGameBy === null)
      return {
        ...declaredWin,
        backup: this.counterspellsWeCanCast().length,
      };
    const attempt = super.winAttempt();
    if (!attempt) return null;
    return {
      ...attempt,
      backup: attempt.backup + this.affordableExilerRetries().length,
    };
  }

  /** The answers we answer back: counterspells first, then the retries (their mana is paid now). */
  override podBurnCounters(against: string[]): string[] {
    const counteredBack = super.podBurnCounters(against);
    const retriesNeeded = against.length - counteredBack.length;
    const retries = this.affordableExilerRetries().slice(0, retriesNeeded);
    for (const retry of retries) {
      this.pay(retry.cost, true);
      retry.spend();
      counteredBack.push(retry.name);
    }
    return counteredBack;
  }
}
