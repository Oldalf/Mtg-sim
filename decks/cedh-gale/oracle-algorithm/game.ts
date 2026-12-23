/**
 * Gale + Scion of Halaster, Oracle build (primer: PRIMER.txt). The shared base game (../shared/game.ts) plays the
 * Thassa's Oracle line with Demonic Consultation / Tainted Pact, Laboratory Maniac and Gale's recasts. This deck adds:
 *   - Cavern of Souls naming Wizard,
 *   - a second try when the library exiler is answered: the other exiler in hand (spent as backup against an answer:
 *     winAttempt, podBurnCounters),
 *   - Gale's recast of an exiler once Laboratory Maniac is out.
 */
import './cards';
import { CardDef } from '../../../engine/cards/cards';
import { WinAttempt } from '../../../engine/game/game-types';
import { LIBRARY_EXILERS } from '../../../engine/game/oracle-combo-deck';
import { LABORATORY_MANIAC, TUTORS } from '../shared/cards';
import { CedhGaleGame } from '../shared/game';
import { CAVERN_CREATURE_TYPE, CAVERN_OF_SOULS } from './cards';

const RECAST_EXILER_FOR_MANIAC = 100;
const TUTOR_DISCARD_VALUE = 75;

export class GaleOracleAlgorithmGame extends CedhGaleGame {
  /** Cavern of Souls names Wizard: Thassa's Oracle, Laboratory Maniac and Gale can't be countered. */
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
    const isManiacOut = this.isOnBattlefield(LABORATORY_MANIAC);
    if (isManiacOut && LIBRARY_EXILERS.includes(card.name))
      return RECAST_EXILER_FOR_MANIAC;
    return super.galeRecastValue(card);
  }

  // ================================================================ a second try at the exiler
  /** The other library exiler in hand, when the one cast for Oracle's trigger can be followed by it. */
  private affordableSpareExiler(): CardDef | null {
    if (this.libraryExiledForOracle === null) return null;
    const spareExiler = this.libraryExilerInHand();
    return spareExiler && this.canPay(this.effectiveCost(spareExiler), true)
      ? spareExiler
      : null;
  }

  /** An affordable spare exiler is one more answer the others need (like a counterspell held back). */
  override winAttempt(): WinAttempt | null {
    const attempt = super.winAttempt();
    if (!attempt || !this.affordableSpareExiler()) return attempt;
    return { ...attempt, backup: attempt.backup + 1 };
  }

  /** The answers we answer back: counterspells first, then the spare exiler (its mana is paid now). */
  override podBurnCounters(against: string[]): string[] {
    const counteredBack = super.podBurnCounters(against);
    const spareExiler = this.affordableSpareExiler();
    if (!spareExiler || counteredBack.length >= against.length)
      return counteredBack;
    this.pay(this.effectiveCost(spareExiler), true);
    this.takeCard(spareExiler, 'hand');
    this.putCard(spareExiler, 'graveyard');
    return [...counteredBack, spareExiler.name];
  }
}
