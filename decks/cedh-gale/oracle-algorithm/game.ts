/**
 * Gale + Scion of Halaster, Oracle build (primer: primer.md). The shared base game (../shared/game.ts) plays the
 * Thassa's Oracle line with Demonic Consultation / Tainted Pact, Laboratory Maniac and Gale's recasts. This deck adds:
 *   - how it finds its pieces: card values for the cantrips, piles, Lim-Dûl's Vault, transmute (finding-cards.ts),
 *   - Cavern of Souls naming Wizard,
 *   - a second try when the library exiler is answered: the other exiler in hand (spent as backup against an answer:
 *     winAttempt, podBurnCounters),
 *   - Gale's recast of an exiler once Laboratory Maniac is out.
 */
import './cards';
import { CardDef, Cost } from '../../../engine/cards/cards';
import type { Answer } from '../../../engine/game/answers';
import { Candidate, WinAttempt } from '../../../engine/game/game-types';
import { MulliganRule } from '../../../engine/game/mulligan';
import {
  LIBRARY_EXILERS,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import { firstMax } from '../../../engine/util/lists';
import { BASE_HOLD, LABORATORY_MANIAC } from '../shared/cards';
import { CedhGaleGame } from '../shared/game';
import { cardThatMakesALine } from '../shared/line-player';
import { CAVERN_CREATURE_TYPE, CAVERN_OF_SOULS } from './cards';
import {
  beforeTheWinCandidates,
  HAND_DISCARDS,
  shieldATurnAheadCandidates,
  SHIELDS_OF_THE_WIN,
} from './before-the-win';
import {
  AD_NAUSEAM,
  adNauseamCandidates,
  bestFinder,
  endStepFinderCandidates,
  finderCandidates,
  finderDiscardValue,
  FINDERS,
  findsAMissingPiece,
  findsAPieceOfTheOracleLine,
  isFinder,
  MUDDLE_THE_MIXTURE,
  takePileOfFinders,
  valueWhileDigging,
  vaultWindowWithAPiece,
} from './finding-cards';
import { cardsToKeep } from './hand-to-keep';
import {
  moxCandidates,
  MOXES_WITH_A_COST,
  mostNeededManaCard,
  needsManaForTheWin,
} from './mana-for-the-win';
import { ORACLE_MULLIGAN } from './mulligan';
import {
  missingStandInForSpentOracle,
  returnSpentOracleCandidates,
  SNAP,
} from './oracle-again';

const RECAST_EXILER_FOR_MANIAC = 100;
/** As the shared recast of a tutor for a missing piece. */
const RECAST_FINDER = 90;
const LIFE_KEPT_FROM_AD_NAUSEAM = 8;

export const ORACLE_HOLD: ReadonlySet<string> = new Set([
  ...BASE_HOLD,
  ...FINDERS,
  AD_NAUSEAM,
  ...MOXES_WITH_A_COST,
  ...SHIELDS_OF_THE_WIN,
]);

export class GaleOracleAlgorithmGame extends CedhGaleGame {
  /** Cavern of Souls names Wizard: Thassa's Oracle, Laboratory Maniac and Gale can't be countered. */
  override chosenCreatureType(card: CardDef): string | null {
    return card.name === CAVERN_OF_SOULS
      ? CAVERN_CREATURE_TYPE
      : super.chosenCreatureType(card);
  }

  override readonly keepRule: MulliganRule = ORACLE_MULLIGAN;

  /** The tutors are cast from finding-cards.ts only, the moxes from mana-for-the-win.ts. */
  override holdNames: ReadonlySet<string> = ORACLE_HOLD;

  // ================================================================ finding the pieces (finding-cards.ts)
  override extraCandidates(): Candidate[] {
    return [
      ...returnSpentOracleCandidates(this),
      ...adNauseamCandidates(this),
      ...finderCandidates(this),
      ...moxCandidates(this),
      ...shieldATurnAheadCandidates(this),
    ];
  }

  override opponentsEndStepCandidates(): Candidate[] {
    return endStepFinderCandidates(this);
  }

  /** Can this tutor find a piece we miss (itself, or by finding another tutor)? */
  canFinderFindAMissingPiece(finder: CardDef): boolean {
    return findsAPieceOfTheOracleLine(this, finder);
  }

  /** A piece of the win in our hand: never pitched, imprinted or put back. */
  isHeldPieceOfOurWin(card: CardDef): boolean {
    return card === this.oracleInHand() || card === this.libraryExilerInHand();
  }

  /** What the cleanup keeps before the Oracle line's pieces (a deck with another win names its pieces). */
  piecesToKeepFirst(): string[] {
    return [];
  }

  private endStepMana = { turn: 0, amount: 0 };

  /** The mana kept this turn for an instant tutor in the end step before our next turn. */
  manaHeldForEndStep(): number {
    return this.endStepMana.turn === this.turn ? this.endStepMana.amount : 0;
  }

  holdManaForEndStep(amount: number): boolean {
    this.endStepMana = { turn: this.turn, amount };
    return true;
  }

  /** Mana sources come first while both pieces wait in hand for their mana. */
  override manaToHold(): number {
    const heldForAnswers = needsManaForTheWin(this) ? 0 : super.manaToHold();
    return heldForAnswers + this.manaHeldForEndStep();
  }

  /** Thassa's Oracle is cast as a blocker only when we would die otherwise. */
  override podDefence(): void {
    const oracle = this.oracleInHand();
    const isDeadOtherwise = this.biggestAttackNextTurn() >= this.myLife;
    if (!oracle || isDeadOtherwise) return super.podDefence();
    this.hand = this.hand.filter((card) => card !== oracle);
    super.podDefence();
    this.hand.push(oracle);
  }

  /** The card a tutor (or Lim-Dûl's Vault) put on top of the library. */
  private cardPutOnTop: CardDef | null = null;

  override putCardsOnTopOfLibrary(cards: CardDef[]): void {
    super.putCardsOnTopOfLibrary(cards);
    if (cards.length) this.cardPutOnTop = cards[0];
  }

  override shuffle(): void {
    super.shuffle();
    this.cardPutOnTop = null;
  }

  /** Does a card worth drawing wait on top of the library? */
  isTutoredCardOnTop(): boolean {
    return (
      this.cardPutOnTop !== null &&
      this.library[0] === this.cardPutOnTop &&
      (isFinder(this.cardPutOnTop) ||
        this.winPiecesMissing().includes(this.cardPutOnTop.name))
    );
  }

  /** Necropotence digs for the win: all the life we can spare, and the cleanup keeps the best seven cards. */
  override lifeToPayForNecropotence(fullHand?: number): number {
    const toFillTheHand = super.lifeToPayForNecropotence(fullHand);
    if (!this.isComboPieceMissing()) return toFillTheHand;
    const lifeToSpare =
      this.myLife - (this.config.necropotence_life_kept as number);
    return Math.max(
      toFillTheHand,
      Math.min(lifeToSpare, this.library.length - 1),
    );
  }

  /** The cleanup keeps the cards that win next turn (hand-to-keep.ts). */
  override discardToMaximumHandSize(): void {
    if (this.hand.length <= this.maximumHandSize()) return;
    const kept = cardsToKeep(this, this.maximumHandSize());
    for (const card of this.hand.filter((held) => !kept.includes(held)))
      this.discardCard(card);
  }

  /** Ad Nauseam: we stop while the dearest card of the deck can still not kill us (the next card is not known). */
  override keepsRevealingForAdNauseam(): boolean {
    return this.myLife > LIFE_KEPT_FROM_AD_NAUSEAM;
  }

  /** Rhystic Study and the like are paid for when that stops no play of ours this turn. */
  override wantsToPayOpponentsTax(amount: number): boolean {
    const tax = new Cost(amount);
    const isPlayLost = this.hand.some((card) => {
      if (card.land !== null || this.counterspellNames.includes(card.name))
        return false;
      const cost = this.effectiveCost(card);
      return (
        this.canPay(cost, card.isInstantOrSorcery) &&
        !this.canPay(cost.plus(tax), card.isInstantOrSorcery)
      );
    });
    return (
      !isPlayLost &&
      this.openMana() - amount >= this.manaHeldForEndStep() &&
      super.wantsToPayOpponentsTax(amount)
    );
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

  /** With Oracle spent on the battlefield, Snap or Laboratory Maniac is the piece (oracle-again.ts). */
  override winPiecesMissing(): string[] {
    const missingPieces = super.winPiecesMissing();
    if (!this.isOnBattlefield(THASSAS_ORACLE)) return missingPieces;
    const standIn = this.isOracleTriggerOnStack
      ? null
      : missingStandInForSpentOracle(this);
    return [
      ...(standIn ? [standIn] : []),
      ...missingPieces.filter((name) => name !== THASSAS_ORACLE),
    ];
  }

  /** Snap waits for our spent Oracle: it is no answer to the others then. */
  override answer(card: CardDef): Answer | null {
    const isForOurOracle =
      card.name === SNAP && this.isOnBattlefield(THASSAS_ORACLE);
    return isForOurOracle ? null : super.answer(card);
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
    const missingPieces = this.winPiecesMissing();
    const isTutorNeeded =
      !this.plannedChoices &&
      missingPieces.length > 0 &&
      !candidates.some((card) => missingPieces.includes(card.name));
    if (isTutorNeeded) {
      const cardForALine = this.inRollout
        ? null
        : cardThatMakesALine(this, candidates, toTop);
      const tutor = cardForALine ?? bestFinder(this, candidates);
      if (tutor) return tutor;
    }
    const isManaNeeded = !this.plannedChoices && needsManaForTheWin(this);
    return (
      (isManaNeeded ? mostNeededManaCard(this, candidates) : null) ??
      super.tutorTarget(allowed, toTop, spent, rampOk)
    );
  }

  /** A tutor we need is worth more than a counterspell in hand: never imprinted or binned before one. */
  override discardValue(card: CardDef): number {
    return isFinder(card)
      ? finderDiscardValue(this, card)
      : super.discardValue(card);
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

  // ================================================================ protecting the win
  override candidates(main2: boolean): Candidate[] {
    const candidates = super.candidates(main2);
    return [...beforeTheWinCandidates(this, candidates), ...candidates];
  }

  /** Thoughtseize and Duress look at the biggest hand: it holds the most answers. */
  override targetOpponentFor(
    sourceName: string,
    lifeLoss: number,
  ): number | null {
    if (!HAND_DISCARDS.includes(sourceName))
      return super.targetOpponentFor(sourceName, lifeLoss);
    const livingSlots = this.life
      .map((_life, slot) => slot)
      .filter((slot) => this.isOpponentAlive(slot));
    if (!livingSlots.length) return null;
    const target = firstMax(livingSlots, (slot) =>
      this.cardsInOpponentHand(slot),
    );
    return this.isTargetingCountered(target, sourceName, lifeLoss)
      ? null
      : target;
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
