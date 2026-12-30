/**
 * Blue Farm's deck (Tymna the Weaver + Kraum, Ludevic's Opus; cEDH, a friend's, pod-only): its choices. The win,
 * combat, values and the planner's score come from the engine's CreatureDeckGame; the combo's pieces, its win and the
 * pod's answer to it from OracleComboDeckGame (engine/game/oracle-combo-deck.ts, the Breach loop in
 * engine/game/breach-loop.ts). The rules of its cards are the engine's (Tymna: engine/card-rules/attack-triggers.ts,
 * Kraum: engine/card-rules/opponent-spell-triggers.ts).
 *
 * Files: cards.ts (names, values), game.ts (this file), candidates.ts (what the AI may do now),
 * ad-nauseam.ts, intuition.ts (intuition-piles.ts, intuition-line.ts), draw-engine-line.ts and end-step-win.ts
 * (Necropotence, Necrodominance), winning-hand.ts, cleanup-hand.ts (one play each). The search for
 * this turn's winning line is the engine's (engine/game/win-line-deck.ts).
 *
 * How the deck wins (primer.md): Underworld Breach + Lion's Eye Diamond + Brain Freeze, finished with Thassa's
 * Oracle or by milling the opponents (the centrepiece); Thassa's Oracle + Demonic Consultation / Tainted Pact. The
 * tutors go for the line with fewer pieces missing, the Breach line on a tie. PLAN.md task 10 says what is done.
 */
import {
  COUNTERSPELLS,
  FAST_MANA,
  INTUITION,
  JESKAS_WILL,
  RAIN_OF_FILTH,
  TUTORS_TO_HAND,
  VALUE,
} from './cards';
import {
  AD_NAUSEAM,
  buildOpponentsEndStepCandidates,
  manaHeldForAdNauseam,
} from './ad-nauseam';
import { buildCandidates } from './candidates';
import { cardsToDiscardAtCleanup } from './cleanup-hand';
import { isBigDrawComing, lifeToPayForDrawEngine } from './end-step-win';
import { handThatWinsNextTurn } from './winning-hand';
import {
  intuitionBeforeOurTurnCandidates,
  manaHeldForIntuition,
} from './intuition';
import type { RememberedIntuition } from './intuition';
import { intuitionPiles, isIntuitionWorthTutoring } from './intuition-piles';
import type { PlannedIntuition } from './intuition-piles';
import {
  INTUITION_WIN_COST,
  canCastIntuition,
  canReturnBreach,
  canTutorForIntuition,
  intuitionMoves,
  movesToReturnBreach,
  playIntuitionLineMove,
} from './intuition-line';
import { CardDef } from '../../engine/cards/cards';
import { UNDERWORLD_BREACH } from '../../engine/game/alternative-casts';
import { Candidate, Permanent } from '../../engine/game/game-types';
import { firstMin } from '../../engine/util/lists';
import { firstMax } from '../../engine/util/lists';
import {
  BREACH_LOOP_PIECES,
  COMBO_PIECE_DISCARD_VALUE,
  LIONS_EYE_DIAMOND,
} from '../../engine/game/oracle-combo-deck';
import { castUpkeepTutorForTheWin } from '../../engine/game/upkeep-tutor';
import { WinLineDeckGame } from '../../engine/game/win-line-deck';
import type { WinLineMove } from '../../engine/game/win-line';

/** Ad Nauseam and Intuition are discarded after everything but the combo pieces (Kefka makes us discard every round). */
const ONE_CARD_WIN_DISCARD_VALUE = 90;
/** The planner's score for Intuition held, as for a piece of the Oracle combo (oracle-combo-deck.ts). */
const INTUITION_HELD_VALUE = 60;

/** Borne Upon a Wind and Thassa's Oracle. */
const BLUE_MANA_FOR_THE_WIN = 3;

/** Rhystic Study and a small Esper Sentinel, not Mystic Remora's {4}. */
const MOST_PAID_TO_STOP_A_DRAW = 2;

export class BlueFarmGame extends WinLineDeckGame {
  // (blue first: the any-colour mana, Lion's Eye Diamond's in the Breach loop, is blue)
  override colors = ['U', 'B', 'R', 'W'];
  readonly values = VALUE;
  readonly counterspellNames = COUNTERSPELLS;

  readonly winLineCards = {
    tutorsToHand: TUTORS_TO_HAND,
    manaCards: [...FAST_MANA, JESKAS_WILL, RAIN_OF_FILTH],
  };

  /** The Intuition found for the end of the opponents' turns (intuition.ts). */
  rememberedIntuition: RememberedIntuition | null = null;
  /** The hand an extra turn (Final Fortune at our end step) wins with, for the copies that try it. */
  winningHandForExtraTurn: CardDef[] | null = null;
  /** The pile of the Intuition being cast for a win, or null: intuitionPile chooses. */
  plannedIntuition: PlannedIntuition | null = null;
  /** Cavern of Souls names Human, the type most of our creatures have (seven, Tymna among them; Pontus 2026-12-20). */
  override chosenCreatureType(_card: CardDef): string | null {
    return 'Human';
  }

  // ================================================================ Intuition in the line search (intuition-line.ts)
  override isOwnWinLineInReach(tutorsInHand: number): boolean {
    return (
      canCastIntuition(this) ||
      canReturnBreach(this) ||
      (tutorsInHand > 0 && canTutorForIntuition(this))
    );
  }
  override ownWinLineMoves(): WinLineMove[] {
    return movesToReturnBreach(this);
  }
  override ownMovesOpponentsChoose(): WinLineMove[][] {
    return intuitionMoves(this);
  }
  override ownTutorTargets(): string[] {
    return canTutorForIntuition(this) ? [INTUITION] : [];
  }
  override winCostWithOwnTarget(target: string): string | null {
    return target === INTUITION ? INTUITION_WIN_COST : null;
  }
  override playOwnWinLineMove(move: WinLineMove): boolean {
    return playIntuitionLineMove(this, move);
  }

  // ================================================================ choices
  /** Blue for Borne Upon a Wind and Thassa's Oracle first: Rain of Filth's own mana is black. */
  override colourFromLandsUnderRainOfFilth(): 'B' | 'U' {
    return this.pool.U < BLUE_MANA_FOR_THE_WIN ? 'U' : 'B';
  }

  /** Intuition while both lines miss more than our tutors can find (it is a win by itself); the primer: a missing
   *  piece of the line closer to done (the Breach line on a tie, it is the centrepiece);
   *  protection when both lines are done or out of reach and we hold no counterspell; else the card we want most. */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    const candidates = this.library.filter(allowed);
    const plannedCard = this.plannedTutorTarget(allowed);
    if (plannedCard) return plannedCard;
    const findable = (names: string[]) =>
      names
        .map((name) => candidates.find((card) => card.name === name))
        .find((card) => card !== undefined);
    const breachMissing = this.breachLoopPiecesMissing();
    const oracleMissing = this.winPiecesMissing();
    const oracleMissingCount = this.countOraclePiecesMissing();
    const isBreachLineCloser =
      breachMissing.length > 0 &&
      (oracleMissingCount === 0 || breachMissing.length <= oracleMissingCount);
    const missingPiece = isBreachLineCloser
      ? (findable(breachMissing) ?? findable(oracleMissing))
      : (findable(oracleMissing) ?? findable(breachMissing));
    if (isIntuitionWorthTutoring(this)) {
      const intuition = findable([INTUITION]);
      if (intuition) return intuition;
    }
    if (missingPiece) return missingPiece;
    if (!this.hand.some((card) => COUNTERSPELLS.includes(card.name))) {
      const protection = findable(COUNTERSPELLS);
      if (protection) return protection;
    }
    return candidates.length
      ? firstMax(candidates, (card) => this.cardValue(card))
      : super.tutorTarget(allowed, toTop, spent, rampOk);
  }

  /** Intuition in a winning line: its planned pile. Else, with Underworld Breach in hand or out: the loop's missing pieces
   *  first, so the two the opponent bins are escaped from the graveyard; the opponent gives us the card we value
   *  least (not a loop piece when the pile holds another). */
  override intuitionPile(): { searched: CardDef[]; toHand: CardDef | null } {
    const searched: CardDef[] = [];
    const take = (card: CardDef) => {
      searched.push(card);
      this.takeCard(card, 'library');
    };
    const planned = this.plannedIntuition;
    // (a planned card can have left the library since: drawn or milled on the way)
    for (const name of planned?.pile ?? this.breachLoopPiecesMissing()) {
      const piece = this.library.find((card) => card.name === name);
      if (piece && searched.length < 3) take(piece);
    }
    while (searched.length < 3) {
      const target = this.tutorTarget(() => true, false);
      if (target === null) break;
      take(target);
    }
    const plannedGift = searched.find((card) => card.name === planned?.gift);
    if (plannedGift) return { searched, toHand: plannedGift };
    const toHand = searched.length
      ? searched.reduce((least, card) =>
          this.discardValue(card) < this.discardValue(least) ? card : least,
        )
      : null;
    return { searched, toHand };
  }

  /** Sevinne's Reclamation: Underworld Breach, then Lion's Eye Diamond, before anything else. */
  override permanentCardToReturn(cards: CardDef[]): CardDef {
    return (
      [UNDERWORLD_BREACH, LIONS_EYE_DIAMOND]
        .map((name) => cards.find((card) => card.name === name))
        .find((card) => card !== undefined) ??
      super.permanentCardToReturn(cards)
    );
  }

  /** Intuition is escaped for the Breach loop's missing piece. */
  override valueInGraveyard(card: CardDef): number {
    return card.name === INTUITION && this.breachLoopPiecesMissing().length > 0
      ? COMBO_PIECE_DISCARD_VALUE
      : super.valueInGraveyard(card);
  }

  /** The planner sees Intuition as worth the tutor spent on it. */
  override positionValue(): number {
    const isIntuitionOurWin =
      this.hand.some((card) => card.name === INTUITION) &&
      this.countOraclePiecesMissing() >= 2 &&
      this.breachLoopPiecesMissing().length >= 2 &&
      intuitionPiles(this).length > 0;
    return (
      super.positionValue() + (isIntuitionOurWin ? INTUITION_HELD_VALUE : 0)
    );
  }

  override discardValue(card: CardDef): number {
    return card.name === AD_NAUSEAM || card.name === INTUITION
      ? ONE_CARD_WIN_DISCARD_VALUE
      : super.discardValue(card);
  }

  override upkeep(): void {
    super.upkeep();
    // (the planner's copies look one play ahead: a search in each would be far too slow)
    if (!this.inRollout) castUpkeepTutorForTheWin(this);
  }

  /** Every piece of a win line at hand: our mana is for the win. */
  private holdsAWin(): boolean {
    return (
      (!!this.oracleInHand() && !!this.libraryExilerInHand()) ||
      this.breachLoopPiecesMissing().length === 0
    );
  }

  override wantsToPayForRemora(): boolean {
    return !this.holdsAWin();
  }

  override wantsToPayOpponentsTax(amount: number): boolean {
    const isWinning = this.holdsAWin() || this.exilerForOracleTrigger !== null;
    return !isWinning && amount <= MOST_PAID_TO_STOP_A_DRAW;
  }

  /** Force of Will exiles the card we would discard first: never a combo piece while there is another card. */
  override leastWantedCardToExile(
    pitchSpell: CardDef,
    isAllowed: (card: CardDef) => boolean = () => true,
  ): CardDef | null {
    const cards = this.hand.filter(
      (card) => card !== pitchSpell && isAllowed(card),
    );
    return cards.length
      ? firstMin(cards, (card) => this.discardValue(card))
      : null;
  }

  /** The hand that wins next turn (winning-hand.ts); else one that can win later (cleanup-hand.ts), not the cards worth
   *  most one by one. */
  override discardToMaximumHandSize(): void {
    const maximumHandSize = this.maximumHandSize();
    if (this.hand.length <= maximumHandSize) return;
    const winningHand = this.inRollout
      ? this.winningHandForExtraTurn
      : handThatWinsNextTurn(this, maximumHandSize);
    if (winningHand) return this.discardAllBut(winningHand, maximumHandSize);
    for (const card of cardsToDiscardAtCleanup(this, maximumHandSize))
      this.discardCard(card);
  }

  /** Culling the Weak and the like sacrifice the creature we want least, never a commander (they draw our cards)
   *  except in a line that wins this turn. */
  override creatureToSacrificeForSpell(_spell: CardDef): Permanent | null {
    const creatures = this.creatures().filter(
      (creature) => this.isPlayingWinLine || !this.isCommander(creature),
    );
    return creatures.length
      ? firstMin(creatures, (creature) => this.battlefieldValue(creature.card))
      : null;
  }

  /** Discards down to the maximum hand size: these cards stay, and the best others while there is room (the Breach
   *  line's pieces last: the hand kept wins with its own line). */
  private discardAllBut(kept: CardDef[], maximumHandSize: number): void {
    const valueToKeep = (card: CardDef) =>
      BREACH_LOOP_PIECES.includes(card.name) ? 0 : this.discardValue(card);
    const others = this.hand
      .filter((card) => !kept.includes(card))
      .sort((first, second) => valueToKeep(second) - valueToKeep(first));
    for (const card of others.slice(maximumHandSize - kept.length))
      this.discardCard(card);
  }

  /** Under Necrodominance the Breach line is dead: nothing reaches our graveyard, so no piece of it helps. */
  override breachLoopPiecesMissing(): string[] {
    return this.isGraveyardReplacedByExile()
      ? [...BREACH_LOOP_PIECES]
      : super.breachLoopPiecesMissing();
  }

  override lifeToPayForNecropotence(fullHand?: number): number {
    return lifeToPayForDrawEngine(this, fullHand);
  }

  override opponentsEndStepCandidates(): Candidate[] {
    return [
      ...buildOpponentsEndStepCandidates(this),
      ...intuitionBeforeOurTurnCandidates(this),
    ];
  }

  /** Mana kept untapped on our turn: all of it for the win after a big draw; else the pod's hold for answers, plus Ad Nauseam's or Intuition's for the opponents' end
   *  step. */
  override podReserve(): number {
    if (isBigDrawComing(this)) return this.openMana();
    return (
      super.podReserve() +
      Math.max(manaHeldForAdNauseam(this), manaHeldForIntuition(this))
    );
  }

  candidates(main2: boolean): Candidate[] {
    return buildCandidates(this, main2);
  }
}
