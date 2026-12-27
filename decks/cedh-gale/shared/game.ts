/**
 * The base game of the cEDH Gale decks (Gale, Waterdeep Prodigy with a background). The Thassa's Oracle win
 * (Demonic Consultation / Tainted Pact), its pod answers and the tutor choices come from the engine's
 * OracleComboDeckGame; this class adds what the Gale decks choose the same way:
 *   - which card Gale's cast trigger recasts from the graveyard (instantOrSorceryToCastFromGraveyard),
 *   - which card Scion of Halaster puts in the graveyard (the engine's rule asks discardValue),
 *   - which tutor target to fetch, and the shared mulligan and settings,
 *   - the winning lines a search finds (line-search.ts), carried out by line-player.ts.
 * candidates.ts holds what the AI may do now (the win line, Gale, protection). A deck extends this class and adds its
 * own plan (a reanimation, a mill) through `extraCandidates`.
 */
import { CardDef } from '../../../engine/cards/cards';
import { RITUALS } from '../../../engine/cards/card-facts';
import { Candidate, Permanent } from '../../../engine/game/game-types';
import { MulliganRule } from '../../../engine/game/mulligan';
import {
  LIBRARY_EXILERS,
  OracleComboDeckGame,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import { firstMax } from '../../../engine/util/lists';
import { buildGaleCandidates } from './candidates';
import {
  BASE_HOLD,
  BASE_VALUE,
  COUNTERSPELLS,
  DRAW_ENGINE_BONUS,
  DRAW_SPELLS,
  GALE,
  TUTORS,
} from './cards';
import { isLineCard, LineChoice } from './line-cards';
import {
  cardThatMakesALine,
  hasLineNextTurn,
  isLandForALine,
} from './line-player';
import { GALE_MULLIGAN } from './mulligan';

/** What Gale's recast is worth (higher first), 0 = never recast it. */
const RECAST_SECOND_TRY_AT_EXILER = 100;
const RECAST_TUTOR_FOR_MISSING_PIECE = 90;
const RECAST_RITUAL = 60;
const RECAST_DRAW_SPELL = 50;

/** The planner's score for a position that wins next turn (a card on the battlefield is worth 20 to 40). */
const LINE_NEXT_TURN_VALUE = 150;
const LIFE_KEPT_FROM_SHOCK_LANDS = 10;
/** Rhystic Study and a small Esper Sentinel, not Mystic Remora's {4}. */
const MOST_PAID_TO_STOP_A_DRAW = 2;
/** Above any other reason to play a land. */
const LAND_FOR_A_LINE_BIAS = 50;

export abstract class CedhGaleGame extends OracleComboDeckGame {
  override colors = ['U', 'B'];
  readonly values: Record<string, number> = BASE_VALUE;
  readonly counterspellNames: readonly string[] = COUNTERSPELLS;
  /** Cards never cast in a goldfish game; a deck replaces it with its own set. */
  holdNames: ReadonlySet<string> = BASE_HOLD;
  /** The deck's mulligan rule; a deck replaces it. */
  readonly keepRule: MulliganRule = GALE_MULLIGAN;

  override mulliganRule(): MulliganRule | null {
    return this.config.smart_mulligan ? this.keepRule : null;
  }

  isGaleOut(): boolean {
    return this.isOnBattlefield(GALE);
  }

  /** The mana we want to keep open this turn (for an answer). */
  manaToHold(): number {
    return super.podReserve();
  }

  /** Mana held never stops a play that costs none (a land, a free rock), nor one the mana in the pool pays for (a
   *  ritual's: openMana counts our untapped permanents only). */
  override podReserve(): number {
    const manaHeld = this.manaToHold();
    if (manaHeld === 0) return 0;
    const manaInPool = Object.values(this.pool).reduce(
      (total, amount) => total + amount,
      0,
    );
    return Math.min(manaHeld, this.openMana()) - manaInPool;
  }

  /** May a win go now? In a pod it is held until a counterspell can back it, or from go_unprotected_turn on (not
   *  when the opponents can't cast spells). */
  isWinAllowedNow(): boolean {
    if (!this.isPodGame() || this.areOpponentsLockedOutOfSpells()) return true;
    if (this.winCommittedOnTurn === this.turn) return true;
    return (
      this.counterspellsWeCanCast().length > 0 ||
      this.turn >= (this.config.go_unprotected_turn as number)
    );
  }

  // ================================================================ playing a winning line (line-player.ts)
  /** The turn we started a winning line: its later steps don't wait for a counterspell. */
  winCommittedOnTurn = 0;
  /** The turn a winning line attacks with Gale (Haunted One's undying); nothing else is cast before combat. */
  attackWithGaleOnTurn = 0;
  /** The choices still to come in the move being played, or null when no line is being played. */
  plannedChoices: LineChoice[] | null = null;

  /** A shock land enters untapped: every turn may be the one that wins, and life matters little. */
  override paysLifeForUntappedLand(_card: CardDef): boolean {
    return this.myLife > LIFE_KEPT_FROM_SHOCK_LANDS;
  }

  override landBias(land: CardDef): number {
    const bias = super.landBias(land);
    return !this.inRollout && isLandForALine(this, land)
      ? bias + LAND_FOR_A_LINE_BIAS
      : bias;
  }

  /** The mana of a winning turn is for the line and the counterspells behind it: a line that pays for Rhystic Study
   *  on the way falls short. */
  override wantsToPayOpponentsTax(amount: number): boolean {
    const isWinning =
      this.winCommittedOnTurn === this.turn ||
      this.exilerForOracleTrigger !== null ||
      this.spellPaidForInAdvance !== null;
    return !isWinning && amount <= MOST_PAID_TO_STOP_A_DRAW;
  }

  /** A land we would rather hold than play now (a fetch land that would shuffle away what we know is on top). */
  isLandToKeep(land: CardDef): boolean {
    return land.land?.special === 'fetch' && this.avoidsSearchingLibrary();
  }

  /** Our candidates play it (candidates.ts: landDrawnThisTurnCandidates), so a line can keep it. */
  override playLandDrawnLater(): void {}

  isWaitingToAttackWithGale(main2: boolean): boolean {
    return !main2 && this.attackWithGaleOnTurn === this.turn;
  }

  private nextPlannedChoice(kind: LineChoice['kind']): LineChoice | null {
    return this.plannedChoices?.find((choice) => choice.kind === kind) ?? null;
  }

  private forgetPlannedChoice(choice: LineChoice): void {
    this.plannedChoices = this.plannedChoices!.filter(
      (other) => other !== choice,
    );
  }

  /** The planned card among these, or null when there is no plan for it (the deck then chooses as usual). */
  takePlannedCard(kind: LineChoice['kind'], cards: CardDef[]): CardDef | null {
    const choice = this.nextPlannedChoice(kind);
    const card = choice && cards.find((other) => other.name === choice.card);
    if (!choice || !card) return null;
    this.forgetPlannedChoice(choice);
    return card;
  }

  plannedCreature(kind: 'sacrifice' | 'tap'): Permanent | null {
    const planned = this.nextPlannedChoice(kind)?.creature;
    if (!planned) return null;
    const isPlanned = (creature: Permanent) =>
      (planned.name === 'Another creature'
        ? !isLineCard(creature.card.name)
        : creature.card.name === planned.name) &&
      creature.token === planned.isToken &&
      creature.counters > 0 === planned.hasPlusOneCounter &&
      creature.tapped === planned.isTapped &&
      this.hasOwnKeyword(creature, 'undying') === planned.isUndying;
    return this.creatures().find(isPlanned) ?? null;
  }

  takePlannedCreature(kind: 'sacrifice' | 'tap'): Permanent | null {
    const creature = this.plannedCreature(kind);
    if (creature) this.forgetPlannedChoice(this.nextPlannedChoice(kind)!);
    return creature;
  }

  override creatureToSacrificeForSpell(spell: CardDef): Permanent | null {
    return (
      this.plannedCreature('sacrifice') ??
      super.creatureToSacrificeForSpell(spell)
    );
  }

  override sacrifice(permanent: Permanent): void {
    if (this.plannedCreature('sacrifice') === permanent)
      this.takePlannedCreature('sacrifice');
    super.sacrifice(permanent);
  }

  override energyTapTarget(): Permanent | null {
    return this.takePlannedCreature('tap') ?? super.energyTapTarget();
  }

  override cardToPutInGraveyard(candidates: CardDef[]): CardDef {
    return (
      this.takePlannedCard('find', candidates) ??
      super.cardToPutInGraveyard(candidates)
    );
  }

  override bestCreatureInGraveyard(
    isWanted: (card: CardDef) => boolean = () => true,
  ): CardDef | null {
    return (
      this.takePlannedCard('reanimate', this.graveyard.filter(isWanted)) ??
      super.bestCreatureInGraveyard(isWanted)
    );
  }

  /** What Gale recasts in a line: the planned card, or nothing. */
  private plannedRecast(options: CardDef[]): CardDef | null {
    const card = this.takePlannedCard('recast', options);
    if (card?.name === 'Saw in Half')
      this.permanentChosenForSpell = this.takePlannedCreature('sacrifice');
    return card;
  }

  override mustAttack(creature: Permanent): boolean {
    return (
      (this.attackWithGaleOnTurn === this.turn &&
        creature.card.name === GALE) ||
      super.mustAttack(creature)
    );
  }

  /** (A goldfish game has no forced attackers: Gale is tapped as if he attacked.) */
  override combat(): void {
    const gale = this.findPermanent(GALE);
    if (
      !this.inArena() &&
      this.attackWithGaleOnTurn === this.turn &&
      gale &&
      !gale.tapped
    ) {
      gale.tapped = true;
      this.becameTapped(gale);
    }
    super.combat();
  }

  // ================================================================ the win line
  /** The pieces the Oracle line misses: Oracle, the exiler (either one). */
  winPiecesMissing(): string[] {
    return [
      ...(this.hasOracle() ? [] : [THASSAS_ORACLE]),
      ...(this.libraryExilerInHand() ? [] : LIBRARY_EXILERS),
    ];
  }

  /** A missing piece of the Oracle line first, then a counterspell if none is held, else the card we want most. */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    const candidates = this.library.filter(allowed);
    const planned = this.takePlannedCard('find', candidates);
    if (planned) return planned;
    const winner = this.inRollout
      ? null
      : cardThatMakesALine(this, candidates, toTop);
    if (winner) return winner;
    const findable = (names: string[]) =>
      names
        .map((name) => candidates.find((card) => card.name === name))
        .find((card) => card !== undefined);
    const missingPiece = findable(this.winPiecesMissing());
    if (missingPiece) return missingPiece;
    if (!this.hand.some((card) => COUNTERSPELLS.includes(card.name))) {
      const protection = findable(COUNTERSPELLS);
      if (protection) return protection;
    }
    return candidates.length
      ? firstMax(candidates, (card) => this.cardValue(card))
      : super.tutorTarget(allowed, toTop, spent, rampOk);
  }

  // ================================================================ Gale's value
  /** Can we pay for this library exiler and for Oracle after it? (An Oracle on the battlefield has had its trigger:
   *  with the library gone we would lose at our next draw.) */
  private canWinAfterExiling(exiler: CardDef): boolean {
    const oracle = this.oracleInHand() ?? this.reanimateForOracle();
    return (
      !!oracle &&
      this.canPay(
        this.effectiveCost(exiler).plus(this.effectiveCost(oracle)),
        true,
      )
    );
  }

  /** How much Gale recasting this card (from the graveyard, now) is worth. Counterspells are never recast: there is
   *  nothing to counter while the trigger resolves. */
  galeRecastValue(card: CardDef): number {
    if (this.counterspellNames.includes(card.name)) return 0;
    if (LIBRARY_EXILERS.includes(card.name))
      return this.canWinAfterExiling(card) ? RECAST_SECOND_TRY_AT_EXILER : 0;
    if (TUTORS.includes(card.name))
      return this.winPiecesMissing().length > 0
        ? RECAST_TUTOR_FOR_MISSING_PIECE
        : 0;
    if (RITUALS.has(card.name)) return RECAST_RITUAL;
    if (DRAW_SPELLS.includes(card.name)) return RECAST_DRAW_SPELL;
    return Math.min(this.cardValue(card), RECAST_DRAW_SPELL - 1);
  }

  /** Gale's trigger: the best of the options by galeRecastValue, or none when none is worth it. */
  override instantOrSorceryToCastFromGraveyard(
    _spellCastFromHand: CardDef,
    options: CardDef[],
  ): CardDef | null {
    if (this.plannedChoices) return this.plannedRecast(options);
    const worthRecasting = options.filter(
      (card) => this.galeRecastValue(card) > 0,
    );
    return worthRecasting.length
      ? firstMax(worthRecasting, (card) => this.galeRecastValue(card))
      : null;
  }

  /** What casting this instant or sorcery from hand would make Gale recast now (0 when Gale is not out, or the
   *  graveyard holds nothing of the other type worth it): the sequencing bonus of candidates.ts. */
  galeRecastValueIfCast(card: CardDef): number {
    if (!this.isGaleOut() || !card.isInstantOrSorcery) return 0;
    const options = this.graveyard.filter((other) =>
      card.isInstant ? other.isSorcery : other.isInstant,
    );
    return options.length
      ? Math.max(...options.map((other) => this.galeRecastValue(other)))
      : 0;
  }

  candidates(main2: boolean): Candidate[] {
    return buildGaleCandidates(this, main2);
  }

  /** The engine's position value, plus the draw engines on the battlefield (DRAW_ENGINE_BONUS). */
  override positionValue(): number {
    let value = super.positionValue();
    for (const permanent of this.battlefield)
      value += DRAW_ENGINE_BONUS[permanent.card.name] ?? 0;
    if (hasLineNextTurn(this)) value += LINE_NEXT_TURN_VALUE;
    return value;
  }

  /** The deck's own candidates (a reanimation, a mill), added to the shared ones. */
  extraCandidates(): Candidate[] {
    return [];
  }
}
