/**
 * Gale + Scion of Halaster, Oracle build (primer: PRIMER.txt). The shared base game (../shared/game.ts) plays the
 * Thassa's Oracle line with Demonic Consultation / Tainted Pact, Laboratory Maniac and Gale's recasts. This deck adds:
 *   - how it finds its pieces: card values for the cantrips, piles, Lim-Dûl's Vault, transmute (finding-cards.ts),
 *   - Cavern of Souls naming Wizard,
 *   - a second try when the library exiler is answered: the other exiler in hand (spent as backup against an answer:
 *     winAttempt, podBurnCounters),
 *   - Gale's recast of an exiler once Laboratory Maniac is out.
 */
import './cards';
import { CardDef } from '../../../engine/cards/cards';
import { Candidate, WinAttempt } from '../../../engine/game/game-types';
import {
  LIBRARY_EXILERS,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import { BASE_HOLD, LABORATORY_MANIAC } from '../shared/cards';
import { CedhGaleGame } from '../shared/game';
import { cardThatMakesALine } from '../shared/line-player';
import { CAVERN_CREATURE_TYPE, CAVERN_OF_SOULS } from './cards';
import {
  bestFinder,
  finderCandidates,
  findsAMissingPiece,
  isFinder,
  MUDDLE_THE_MIXTURE,
  takePileOfFinders,
  valueWhileDigging,
  vaultWindowWithAPiece,
} from './finding-cards';

const RECAST_EXILER_FOR_MANIAC = 100;
/** As the shared recast of a tutor for a missing piece. */
const RECAST_FINDER = 90;
const TUTOR_DISCARD_VALUE = 75;

export class GaleOracleAlgorithmGame extends CedhGaleGame {
  /** Cavern of Souls names Wizard: Thassa's Oracle, Laboratory Maniac and Gale can't be countered. */
  override chosenCreatureType(card: CardDef): string | null {
    return card.name === CAVERN_OF_SOULS
      ? CAVERN_CREATURE_TYPE
      : super.chosenCreatureType(card);
  }

  /** Muddle the Mixture is transmuted or kept as a counterspell (cast on our own turn it counters nothing). */
  override readonly holdNames: ReadonlySet<string> = new Set([
    ...BASE_HOLD,
    MUDDLE_THE_MIXTURE,
  ]);

  // ================================================================ finding the pieces (finding-cards.ts)
  override extraCandidates(): Candidate[] {
    return finderCandidates(this);
  }

  /** An Oracle on the battlefield has had its trigger: it is no longer a piece. */
  override hasOracle(): boolean {
    return !!this.oracleInHand() || !!this.reanimateForOracle();
  }

  /** While Oracle's trigger waits for the exiler, a tutor Gale recasts finds a spare exiler. */
  private isOracleTriggerOnStack = false;

  override respondToOracleTrigger(): void {
    this.isOracleTriggerOnStack = true;
    super.respondToOracleTrigger();
    this.isOracleTriggerOnStack = false;
  }

  /** With Oracle spent on the battlefield, Laboratory Maniac takes its place. */
  override oracleLinePiecesMissing(): string[] {
    const missingPieces = super.oracleLinePiecesMissing();
    if (!this.isOnBattlefield(THASSAS_ORACLE)) return missingPieces;
    const isManiacNeeded =
      !this.isOracleTriggerOnStack &&
      !this.isOnBattlefield(LABORATORY_MANIAC) &&
      !this.hand.some((card) => card.name === LABORATORY_MANIAC);
    return [
      ...(isManiacNeeded ? [LABORATORY_MANIAC] : []),
      ...missingPieces.filter((name) => name !== THASSAS_ORACLE),
    ];
  }

  override cardValue(card: CardDef): number {
    return valueWhileDigging(this, card) ?? super.cardValue(card);
  }

  /** A tutor that can't find a missing piece itself (Mystical Tutor without Oracle) takes a tutor that can, unless the
   *  line being played, or a line within reach, wants another card. */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    const candidates = this.library.filter(allowed);
    const missingPieces = this.oracleLinePiecesMissing();
    const isTutorNeeded =
      !this.plannedChoices &&
      missingPieces.length > 0 &&
      !candidates.some((card) => missingPieces.includes(card.name));
    if (isTutorNeeded) {
      const cardForALine = this.inRollout
        ? null
        : cardThatMakesALine(this, candidates);
      const tutor = cardForALine ?? bestFinder(this, candidates);
      if (tutor) return tutor;
    }
    return super.tutorTarget(allowed, toTop, spent, rampOk);
  }

  /** Tutors are worth more than a counterspell in hand: never imprinted or binned before one. */
  override discardValue(card: CardDef): number {
    return isFinder(card) ? TUTOR_DISCARD_VALUE : super.discardValue(card);
  }

  override limDulsVaultWindow(): number {
    return vaultWindowWithAPiece(this);
  }

  /** The opponent gives us the tutor we like least. */
  override intuitionPile(): { searched: CardDef[]; toHand: CardDef | null } {
    const pile = takePileOfFinders(this, 3);
    return pile
      ? { searched: pile, toHand: pile[pile.length - 1] }
      : super.intuitionPile();
  }

  /** The opponent bins the two tutors we like best. */
  override giftsUngivenPile(): { searched: CardDef[]; toGraveyard: CardDef[] } {
    const pile = takePileOfFinders(this, 4);
    return pile
      ? { searched: pile, toGraveyard: pile.slice(0, 2) }
      : super.giftsUngivenPile();
  }

  // ================================================================ Gale's recasts
  override galeRecastValue(card: CardDef): number {
    if (card.name === MUDDLE_THE_MIXTURE) return 0; // (nothing to counter then)
    if (isFinder(card))
      return findsAMissingPiece(this, card) ? RECAST_FINDER : 0;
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
