/**
 * Gale + Scion of Halaster, Floodcaller mill (primer: primer.md). It plays as the Oracle deck (../oracle-algorithm/game.ts:
 * how it digs, its tutors, Thassa's Oracle as the pivot) and adds:
 *   - the loops that mill the table: Valley Floodcaller with Banishing Knack, or Hullbreaker Horror (mill-loop.ts,
 *     rock-rounds.ts), or make endless mana to dig with (endless-mana.ts),
 *   - Valley Floodcaller in the end step before our turn (floodcaller-ahead.ts),
 *   - Entomb and Reanimate for Hullbreaker Horror (hullbreaker-reanimation.ts),
 *   - which of the wins the tutors look for (win-plans.ts),
 *   - Mnemonic Betrayal cast by Gale from our graveyard (betrayal-recast.ts).
 */
import { CardDef } from '../../../engine/cards/cards';
import { MNEMONIC_BETRAYAL } from '../../../engine/card-rules/mnemonic-betrayal';
import {
  Candidate,
  Permanent,
  WinAttempt,
} from '../../../engine/game/game-types';
import { MulliganRule } from '../../../engine/game/mulligan';
import {
  BRAIN_FREEZE,
  BREACH_LOOP_PIECES,
  COMBO_PIECE_DISCARD_VALUE,
  ORACLE_COMBO_PIECES,
  REANIMATE,
} from '../../../engine/game/oracle-combo-deck';
import { GaleOracleAlgorithmGame, ORACLE_HOLD } from '../oracle-algorithm/game';
import {
  BETRAYAL_RECAST_VALUE,
  brainFreezeForBetrayalCandidates,
  isBetrayalWorthRecasting,
} from '../shared/mill-loops/betrayal-recast';
import {
  ENTOMB,
  FLOODCALLER_PIECES,
  FLOODCALLER_VALUE,
  HULLBREAKER_HORROR,
  LOOP_ROCKS,
  RETURN_SPELLS,
  VALLEY_FLOODCALLER,
  WHEELS,
} from './cards';
import {
  drawWithTheRingCandidates,
  endlessManaCandidates,
} from './endless-mana';
import {
  endStepFloodcallerCandidates,
  keepManaForFloodcallerCandidates,
} from './floodcaller-ahead';
import {
  entombTarget,
  hullbreakerReanimationCandidates,
  isHullbreakerInGraveyard,
  isHullbreakerWanted,
} from '../shared/mill-loops/hullbreaker-reanimation';
import {
  canLoopWinNow,
  millLoopCandidates,
} from '../shared/mill-loops/mill-loop';
import { FLOODCALLER_MULLIGAN } from './mulligan';
import { RockLoop } from '../shared/mill-loops/rock-rounds';
import {
  canFindOneOf,
  closerLoopPlan,
  floodcallerPlan,
  oraclePlan,
  plansInOrder,
  WinPlan,
} from './win-plans';

const RECAST_FOR_HULLBREAKER = 92;
/** Binned gladly: Gale casts it from there, or Reanimate brings it back. */
const BETTER_IN_THE_GRAVEYARD_DISCARD_VALUE = 1;
/** The planner's score for each card of the loop we have (as for the Oracle line's pieces). */
const PIECE_HELD_VALUE = 60;
const ROCKS_TO_KEEP_FOR_THE_LOOP = ['Sol Ring', 'Mana Vault', 'Lotus Petal'];
const THREAT_OF_A_PIECE = 0.3;

/** The loop's cards are cast by their own files, Betrayal by Gale (or the engine, from hand in main 1). */
const HOLD: ReadonlySet<string> = new Set([
  ...ORACLE_HOLD,
  ...FLOODCALLER_PIECES,
  MNEMONIC_BETRAYAL,
]);
const HOLD_WITH_A_PIECE: ReadonlySet<string> = new Set([...HOLD, ...WHEELS]);

export class GaleFloodcallerMillGame extends GaleOracleAlgorithmGame {
  override readonly keepRule: MulliganRule = FLOODCALLER_MULLIGAN;
  override readonly podComboPieces = [
    ...ORACLE_COMBO_PIECES,
    ...BREACH_LOOP_PIECES,
    VALLEY_FLOODCALLER,
    ...RETURN_SPELLS,
  ];
  override readonly values = FLOODCALLER_VALUE;
  override holdNames: ReadonlySet<string> = HOLD;

  /** A wheel would throw away the pieces in our hand. */
  override candidates(main2: boolean): Candidate[] {
    const hasPieceInHand = this.hand.some((card) =>
      this.isHeldPieceOfOurWin(card),
    );
    this.holdNames =
      hasPieceInHand && !this.isPoolFull ? HOLD_WITH_A_PIECE : HOLD;
    return super.candidates(main2);
  }

  // ================================================================ the loops (mill-loop.ts, endless-mana.ts)
  /** The loop this turn: declared (the others may answer it), or it stands (they could not stop it). */
  loopThisTurn: 'none' | 'declared' | 'stands' = 'none';
  /** The loop while its rounds are played. */
  loopBeingPlayed: RockLoop | null = null;
  /** A loop has filled our mana pool this turn: we dig for a finisher. */
  isPoolFull = false;
  /** The tutor the loop pays for takes Brain Freeze. */
  isLookingForBrainFreeze = false;
  /** The instant in our graveyard we cast a sorcery for (gale-casts.ts). */
  instantGaleMustCast: string | null = null;
  /** Reanimate is cast for Hullbreaker Horror, not for Thassa's Oracle. */
  isReanimatingHullbreaker = false;

  override startTurn(): void {
    this.loopThisTurn = 'none';
    this.isPoolFull = false;
    super.startTurn();
  }

  private isRockOfTheLoop(card: CardDef): boolean {
    return this.loopBeingPlayed?.rocks.includes(card.name) ?? false;
  }

  /** The loop's own artifact is no mana source for other costs (Lotus Petal would be gone). */
  override avoidsSource(permanent: Permanent): boolean {
    return (
      this.isRockOfTheLoop(permanent.card) || super.avoidsSource(permanent)
    );
  }

  override wantsToImprintOnChromeMox(): boolean {
    return this.loopBeingPlayed === null;
  }

  override ownPermanentToReturnWithHullbreaker(): Permanent | null {
    return (
      this.battlefield.find((permanent) =>
        this.isRockOfTheLoop(permanent.card),
      ) ?? null
    );
  }

  /** Banishing Knack goes on the Floodcaller. */
  override castInstantOrSorcery(
    ...castArguments: Parameters<
      GaleOracleAlgorithmGame['castInstantOrSorcery']
    >
  ): boolean {
    if (!RETURN_SPELLS.includes(castArguments[0].name))
      return super.castInstantOrSorcery(...castArguments);
    this.permanentChosenForSpell =
      this.findPermanent(VALLEY_FLOODCALLER) ?? null;
    try {
      return super.castInstantOrSorcery(...castArguments);
    } finally {
      this.permanentChosenForSpell = null;
    }
  }

  /** (the others had their answer to the whole loop when it was declared) */
  override podCounters(card: CardDef): boolean {
    if (this.loopThisTurn === 'stands' && LOOP_ROCKS.includes(card.name))
      return false;
    return super.podCounters(card);
  }

  /** The loop is answered as its first artifact is cast; the mill after it can't be answered any more. */
  override winAttempt(): WinAttempt | null {
    if (this.loopThisTurn === 'declared' && this.loopBeingPlayed)
      return {
        spells: this.loopBeingPlayed.rocks.slice(0, 1),
        perms: [this.loopBeingPlayed.creature],
        backup: this.counterspellsWeCanCast().length,
      };
    if (this.loopThisTurn === 'stands' && this.hasMilledOpponentsOut)
      return null;
    return super.winAttempt();
  }

  override extraCandidates(): Candidate[] {
    return [
      ...millLoopCandidates(this),
      ...endlessManaCandidates(this),
      ...hullbreakerReanimationCandidates(this),
      ...keepManaForFloodcallerCandidates(this),
      ...drawWithTheRingCandidates(this),
      ...brainFreezeForBetrayalCandidates(this),
      ...super.extraCandidates(),
    ];
  }

  // ================================================================ Valley Floodcaller (floodcaller-ahead.ts)
  private floodcallerManaKeptOnTurn = 0;

  isKeepingManaForFloodcaller(): boolean {
    return this.floodcallerManaKeptOnTurn === this.turn;
  }

  keepManaForFloodcaller(manaKept: number): boolean {
    this.floodcallerManaKeptOnTurn = this.turn;
    return this.holdManaForEndStep(manaKept);
  }

  override opponentsEndStepCandidates(): Candidate[] {
    return [
      ...endStepFloodcallerCandidates(this),
      ...super.opponentsEndStepCandidates(),
    ];
  }

  /** The Floodcaller is cast as a blocker only when we would die otherwise. */
  override podDefence(): void {
    const floodcaller = this.hand.find(
      (card) => card.name === VALLEY_FLOODCALLER,
    );
    const isDeadOtherwise = this.biggestAttackNextTurn() >= this.myLife;
    if (!floodcaller || isDeadOtherwise) return super.podDefence();
    this.hand = this.hand.filter((card) => card !== floodcaller);
    super.podDefence();
    this.hand.push(floodcaller);
  }

  // ================================================================ Entomb and Reanimate (hullbreaker-reanimation.ts)
  override cardToPutInGraveyard(candidates: CardDef[]): CardDef {
    const wanted = this.plannedChoices ? null : entombTarget(this, candidates);
    return wanted ?? super.cardToPutInGraveyard(candidates);
  }

  override bestCreatureInGraveyard(
    isWanted: (card: CardDef) => boolean = () => true,
  ): CardDef | null {
    const hullbreaker = this.isReanimatingHullbreaker
      ? this.graveyard.find(
          (card) => card.name === HULLBREAKER_HORROR && isWanted(card),
        )
      : undefined;
    return hullbreaker ?? super.bestCreatureInGraveyard(isWanted);
  }

  /** A piece of the loop we cast a sorcery for goes first; Reanimate from the graveyard is for Hullbreaker Horror. */
  override instantOrSorceryToCastFromGraveyard(
    spellCastFromHand: CardDef,
    options: CardDef[],
  ): CardDef | null {
    const instant = options.find(
      (card) => card.name === this.instantGaleMustCast,
    );
    if (instant) return instant;
    // (the mill has won: a draw spell now could only lose the game)
    if (
      this.loopThisTurn === 'stands' &&
      spellCastFromHand.name === BRAIN_FREEZE
    )
      return null;
    const chosen = super.instantOrSorceryToCastFromGraveyard(
      spellCastFromHand,
      options,
    );
    if (chosen?.name === REANIMATE && !this.plannedChoices)
      this.isReanimatingHullbreaker = true;
    return chosen;
  }

  override resolve(
    ...resolveArguments: Parameters<GaleOracleAlgorithmGame['resolve']>
  ): void {
    super.resolve(...resolveArguments);
    if (resolveArguments[0].name === REANIMATE)
      this.isReanimatingHullbreaker = false;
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
      closerLoopPlan(this),
      oraclePlan(this, super.winPiecesMissing()),
    );
  }

  isLoopClose(): boolean {
    return closerLoopPlan(this).missingCount <= 1;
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
    const plan = closerLoopPlan(this);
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
      FLOODCALLER_PIECES.includes(card.name) &&
      floodcallerPlan(this).missingCount < Infinity
    );
  }

  override isHeldPieceOfOurWin(card: CardDef): boolean {
    return (
      super.isHeldPieceOfOurWin(card) ||
      (this.hand.includes(card) && this.isPieceOfTheLoop(card))
    );
  }

  /** The loop's pieces are kept first only when it can go next turn: with the Floodcaller out. */
  override piecesToKeepFirst(): string[] {
    const isLoopNext =
      this.isOnBattlefield(VALLEY_FLOODCALLER) &&
      floodcallerPlan(this).missingCount <= 1;
    return isLoopNext
      ? [...FLOODCALLER_PIECES, ...ROCKS_TO_KEEP_FOR_THE_LOOP]
      : [];
  }

  override discardValue(card: CardDef): number {
    if (card.name === MNEMONIC_BETRAYAL || card.name === HULLBREAKER_HORROR)
      return BETTER_IN_THE_GRAVEYARD_DISCARD_VALUE;
    if (FLOODCALLER_PIECES.includes(card.name) && this.isPieceOfTheLoop(card))
      return COMBO_PIECE_DISCARD_VALUE;
    return super.discardValue(card);
  }

  override galeRecastValue(card: CardDef): number {
    if (FLOODCALLER_PIECES.includes(card.name)) return 0; // (the loop casts them: gale-casts.ts)
    if (card.name === MNEMONIC_BETRAYAL)
      return isBetrayalWorthRecasting(this, card) ? BETRAYAL_RECAST_VALUE : 0;
    if (card.name === ENTOMB)
      return entombTarget(this, this.library) ? RECAST_FOR_HULLBREAKER : 0;
    if (card.name === REANIMATE)
      return isHullbreakerInGraveyard(this) && isHullbreakerWanted(this)
        ? RECAST_FOR_HULLBREAKER
        : 0;
    return super.galeRecastValue(card);
  }

  private countLoopPiecesHeld(): number {
    const piecesInHand = this.hand.filter((card) =>
      FLOODCALLER_PIECES.includes(card.name),
    ).length;
    return piecesInHand + (this.isOnBattlefield(VALLEY_FLOODCALLER) ? 1 : 0);
  }

  override positionValue(): number {
    return (
      super.positionValue() + PIECE_HELD_VALUE * this.countLoopPiecesHeld()
    );
  }

  override podClose(): number {
    const creaturesOfALoop = [VALLEY_FLOODCALLER, HULLBREAKER_HORROR].filter(
      (name) => this.isOnBattlefield(name),
    ).length;
    return Math.min(
      1,
      Math.max(super.podClose(), THREAT_OF_A_PIECE * creaturesOfALoop),
    );
  }
}
