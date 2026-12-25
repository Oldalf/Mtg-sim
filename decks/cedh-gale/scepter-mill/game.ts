/**
 * Gale + Scion of Halaster, Scepter mill (primer: primer.md). It plays as the Oracle deck (../oracle-algorithm/game.ts:
 * how it digs, its tutors, Thassa's Oracle as the pivot) and adds:
 *   - the Scepter loop, which mills the table (scepter-loop.ts) or makes endless mana to dig with (endless-mana.ts),
 *   - which of the two wins the tutors look for (win-plans.ts),
 *   - Mnemonic Betrayal cast by Gale from our graveyard (betrayal-recast.ts).
 */
import { CardDef } from '../../../engine/cards/cards';
import {
  DRAMATIC_REVERSAL,
  ISOCHRON_SCEPTER,
} from '../../../engine/card-rules/isochron-scepter';
import { MNEMONIC_BETRAYAL } from '../../../engine/card-rules/mnemonic-betrayal';
import { Candidate, WinAttempt } from '../../../engine/game/game-types';
import { MulliganRule } from '../../../engine/game/mulligan';
import {
  BRAIN_FREEZE,
  BREACH_LOOP_PIECES,
  COMBO_PIECE_DISCARD_VALUE,
  ORACLE_COMBO_PIECES,
} from '../../../engine/game/oracle-combo-deck';
import { GaleOracleAlgorithmGame, ORACLE_HOLD } from '../oracle-algorithm/game';
import {
  brainFreezeForBetrayalCandidates,
  isBetrayalWorthRecasting,
} from './betrayal-recast';
import { SCEPTER_PIECES, SCEPTER_VALUE, WHEELS } from './cards';
import {
  drawWithTheRingCandidates,
  endlessManaCandidates,
} from './endless-mana';
import { SCEPTER_MULLIGAN } from './mulligan';
import {
  canLoopWinNow,
  scepterAheadCandidates,
  scepterLoopCandidates,
  scepterWithReversal,
} from './scepter-loop';
import {
  canFindOneOf,
  oraclePlan,
  plansInOrder,
  scepterPlan,
  WinPlan,
} from './win-plans';

const RECAST_BETRAYAL = 95;
/** Binned gladly: Gale casts it from there. */
const BETRAYAL_DISCARD_VALUE = 1;
/** The planner's score for each card of the loop we have (as for the Oracle line's pieces). */
const PIECE_HELD_VALUE = 60;
const THREAT_OF_A_PIECE = 0.3;

/** The loop's cards are cast by scepter-loop.ts, Betrayal by Gale (or the engine, from hand in main 1). */
const HOLD: ReadonlySet<string> = new Set([
  ...ORACLE_HOLD,
  ...SCEPTER_PIECES,
  MNEMONIC_BETRAYAL,
]);
const HOLD_WITH_A_PIECE: ReadonlySet<string> = new Set([...HOLD, ...WHEELS]);

export class GaleScepterMillGame extends GaleOracleAlgorithmGame {
  override readonly keepRule: MulliganRule = SCEPTER_MULLIGAN;
  override readonly podComboPieces = [
    ...ORACLE_COMBO_PIECES,
    ...BREACH_LOOP_PIECES,
    ISOCHRON_SCEPTER,
    DRAMATIC_REVERSAL,
  ];
  override readonly values = SCEPTER_VALUE;
  override holdNames: ReadonlySet<string> = HOLD;

  /** A wheel would throw away the pieces in our hand. */
  override candidates(main2: boolean): Candidate[] {
    const hasPieceInHand = this.hand.some((card) =>
      this.isHeldPieceOfOurWin(card),
    );
    this.holdNames =
      hasPieceInHand && this.scepterLoop !== 'stands'
        ? HOLD_WITH_A_PIECE
        : HOLD;
    return super.candidates(main2);
  }

  // ================================================================ the Scepter loop (scepter-loop.ts)
  /** The loop this turn: declared (the others may answer it), or it stands (they could not stop it). */
  scepterLoop: 'none' | 'declared' | 'stands' = 'none';
  /** The tutor the loop pays for takes Brain Freeze. */
  isLookingForBrainFreeze = false;

  override startTurn(): void {
    this.scepterLoop = 'none';
    super.startTurn();
  }

  override cardToExileWithIsochronScepter(options: CardDef[]): CardDef | null {
    return options.find((card) => card.name === DRAMATIC_REVERSAL) ?? null;
  }

  /** (the others had their answer to the whole loop when it was declared) */
  override podCounters(card: CardDef): boolean {
    if (this.scepterLoop === 'stands' && card.name === DRAMATIC_REVERSAL)
      return false;
    return super.podCounters(card);
  }

  /** The loop is answered at the first copy of Dramatic Reversal; the mill after it can't be answered any more. */
  override winAttempt(): WinAttempt | null {
    if (this.scepterLoop === 'declared')
      return {
        spells: [DRAMATIC_REVERSAL],
        perms: [ISOCHRON_SCEPTER],
        backup: this.counterspellsWeCanCast().length,
      };
    if (this.scepterLoop === 'stands' && this.hasMilledOpponentsOut)
      return null;
    return super.winAttempt();
  }

  override extraCandidates(): Candidate[] {
    return [
      ...scepterLoopCandidates(this),
      ...endlessManaCandidates(this),
      ...scepterAheadCandidates(this),
      ...drawWithTheRingCandidates(this),
      ...brainFreezeForBetrayalCandidates(this),
      ...super.extraCandidates(),
    ];
  }

  // ================================================================ which win to look for (win-plans.ts)
  /** The plan a tutor is looking for now, or null: the plan we like best. */
  private planOfTheTutor: WinPlan | null = null;
  private isOracleTriggerWaiting = false;

  override respondToOracleTrigger(): void {
    this.isOracleTriggerWaiting = true;
    super.respondToOracleTrigger();
    this.isOracleTriggerWaiting = false;
  }

  private winPlans(): WinPlan[] {
    return plansInOrder(
      this,
      scepterPlan(this),
      oraclePlan(this, super.winPiecesMissing()),
    );
  }

  isScepterLoopClose(): boolean {
    return scepterPlan(this).missingCount <= 1;
  }

  override winPiecesMissing(): string[] {
    if (this.isOracleTriggerWaiting) return super.winPiecesMissing();
    return (this.planOfTheTutor ?? this.winPlans()[0]).names;
  }

  override canFinderFindAMissingPiece(finder: CardDef): boolean {
    return this.winPlans().some((plan) =>
      canFindOneOf(this, finder, plan.names),
    );
  }

  /** The best plan this tutor can find a piece for; a card that makes the loop win now goes first. */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    const candidates = this.library.filter(allowed);
    if (this.isLookingForBrainFreeze)
      return candidates.find((card) => card.name === BRAIN_FREEZE) ?? null;
    if (this.plannedChoices || this.isOracleTriggerWaiting)
      return super.tutorTarget(allowed, toTop, spent, rampOk);
    const winner = toTop ? null : this.cardThatMakesTheLoopWin(candidates);
    if (winner) return winner;
    this.planOfTheTutor =
      this.winPlans().find((plan) =>
        candidates.some((card) => plan.names.includes(card.name)),
      ) ?? null;
    try {
      return super.tutorTarget(allowed, toTop, spent, rampOk);
    } finally {
      this.planOfTheTutor = null;
    }
  }

  /** The one card the loop misses, when it wins this turn with it in hand. */
  private cardThatMakesTheLoopWin(candidates: CardDef[]): CardDef | null {
    const plan = scepterPlan(this);
    if (this.inRollout || plan.missingCount !== 1) return null;
    const card = candidates.find((other) => plan.names.includes(other.name));
    if (!card) return null;
    this.hand.push(card);
    const doesWin = canLoopWinNow(this);
    this.hand.pop();
    return doesWin ? card : null;
  }

  // ================================================================ what the cards are worth
  private isPieceOfTheLoop(card: CardDef): boolean {
    return (
      SCEPTER_PIECES.includes(card.name) &&
      scepterPlan(this).missingCount < Infinity
    );
  }

  override isHeldPieceOfOurWin(card: CardDef): boolean {
    return (
      super.isHeldPieceOfOurWin(card) ||
      (this.hand.includes(card) && this.isPieceOfTheLoop(card))
    );
  }

  override piecesToKeepFirst(): string[] {
    const [plan] = this.winPlans();
    const isScepterFirst =
      plan.missingCount === scepterPlan(this).missingCount &&
      plan.missingCount <= 1;
    return isScepterFirst ? SCEPTER_PIECES : [];
  }

  override discardValue(card: CardDef): number {
    if (card.name === MNEMONIC_BETRAYAL) return BETRAYAL_DISCARD_VALUE;
    if (SCEPTER_PIECES.includes(card.name))
      return this.isPieceOfTheLoop(card)
        ? COMBO_PIECE_DISCARD_VALUE
        : BETRAYAL_DISCARD_VALUE;
    return super.discardValue(card);
  }

  override galeRecastValue(card: CardDef): number {
    if (card.name === MNEMONIC_BETRAYAL)
      return isBetrayalWorthRecasting(this, card) ? RECAST_BETRAYAL : 0;
    if (card.name === BRAIN_FREEZE || card.name === DRAMATIC_REVERSAL) return 0;
    return super.galeRecastValue(card);
  }

  private countScepterPiecesHeld(): number {
    const piecesInHand = SCEPTER_PIECES.filter((name) =>
      this.hand.some((card) => card.name === name),
    ).length;
    return piecesInHand + (scepterWithReversal(this) ? 2 : 0);
  }

  override positionValue(): number {
    return (
      super.positionValue() + PIECE_HELD_VALUE * this.countScepterPiecesHeld()
    );
  }

  override podClose(): number {
    const closeness = THREAT_OF_A_PIECE * (scepterWithReversal(this) ? 2 : 0);
    return Math.min(1, Math.max(super.podClose(), closeness));
  }
}
