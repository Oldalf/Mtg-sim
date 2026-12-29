/**
 * Gale + Scion of Halaster, Thassa's Oracle with the Scholar of the Ages loop as the second win (primer:
 * ./primer.md; the folder keeps its first name). The Oracle lines are found by the shared search
 * (../shared/line-search.ts), the loop is in scholar-loop.ts. Otherwise it plays like the other cEDH Gale decks
 * (../shared/game.ts), with its own plays (candidates.ts), more ways to pay for the win (oracle-lines.ts) and its own
 * card values (card-values.ts).
 */
import './cards';
import { devotionToBlue } from '../../../engine/card-rules/library-combo';
import { CardDef } from '../../../engine/cards/cards';
import { MNEMONIC_BETRAYAL } from '../../../engine/card-rules/mnemonic-betrayal';
import { Answer } from '../../../engine/game/answers';
import {
  Candidate,
  Permanent,
  WinAttempt,
} from '../../../engine/game/game-types';
import { MulliganRule } from '../../../engine/game/mulligan';
import {
  BRAIN_FREEZE,
  DEMONIC_CONSULTATION,
  LIBRARY_EXILERS,
  ORACLE_COMBO_PIECES,
  REANIMATE,
  TAINTED_PACT,
  THASSAS_ORACLE,
  COMBO_SCORE,
} from '../../../engine/game/oracle-combo-deck';
import { firstMax } from '../../../engine/util/lists';
import { BASE_VALUE, DEMONIC_TUTOR, TUTORS } from '../shared/cards';
import { CedhGaleGame } from '../shared/game';
import { cardThatMakesALine } from '../shared/line-player';
import { COMMANDER_SCORE } from '../shared/candidates';
import {
  BETRAYAL_RECAST_VALUE,
  isBetrayalWorthRecasting,
} from '../shared/mill-loops/betrayal-recast';
import {
  ENTOMB,
  HULLBREAKER_HORROR,
  LOOP_ROCKS,
} from '../shared/mill-loops/cards';
import { isInstantAtHand } from '../shared/mill-loops/gale-casts';
import type { GameWithMillLoops } from '../shared/mill-loops/game-with-mill-loops';
import {
  entombTarget,
  isHullbreakerInGraveyard,
} from '../shared/mill-loops/hullbreaker-reanimation';
import { tutorForBrainFreeze } from '../shared/mill-loops/mill-loop';
import { RockLoop } from '../shared/mill-loops/rock-rounds';
import {
  BACKGROUND_SCORE,
  HOLD,
  HOLD_WITH_KNOWN_TOP_CARD,
  ownCandidates,
} from './candidates';
import { comboCardValue, ROCK_VALUES } from './card-values';
import { cardsToDiscardAtCleanup } from './cleanup-hand';
import {
  GRISELBRAND,
  HAUNTED_ONE,
  MUDDLE_THE_MIXTURE,
  PHYREXIAN_ALTAR,
  SPRINGLEAF_DRUM,
  WIZARDCYCLING_CARDS,
  TIMETWISTER,
} from './cards';
import { instantSpeedWinCandidates, opponentsEndStepCandidates } from './flash';
import {
  GRISELBRAND_REANIMATION_SCORE,
  griselbrandCandidates,
  griselbrandPieceToFind,
  isGriselbrandWanted,
  manaKeptForGriselbrand,
  timesToDrawWithGriselbrand,
} from './griselbrand';
import { HAUNTED_UNDYING_MULLIGAN } from './mulligan';
import {
  cardToEntombForTheLoop,
  SCHOLAR,
  scholarPieceToFind,
  scholarPieceValue,
  scholarReturnValue,
} from './scholar-loop';

const CHROME_MOX = 'Chrome Mox';
const MOX_DIAMOND = 'Mox Diamond';
const TUTORS_TO_THE_TOP = [
  'Vampiric Tutor',
  'Mystical Tutor',
  'Imperial Seal',
  'Scheming Symmetry',
  'Personal Tutor',
];
/** Oracle and Demonic Consultation together. */
const MANA_FOR_THE_WIN = 3;
const BLUE_MANA_FOR_ORACLE = 2;
/** With both pieces and too little mana, a tutor takes one of these: the first is played at once. */
const MANA_TO_FIND = ['Lotus Petal', 'Underground Sea', 'Command Tower'];
/** Lim-Dûl's Vault looks five cards further for 1 life each time, down to this much life. */
const LIFE_KEPT_FROM_VAULT = 20;
const LIFE_KEPT_FROM_NECROPOTENCE = 26;
/** The Oracle win, the searched lines and the loops score this much or more. */
const LEAST_SCORE_OF_A_WIN = COMBO_SCORE - 2;
/** The missing pieces and the tutors that find them are worth more (card-values.ts). */
const VALUE_TOO_GOOD_TO_EXILE = 80;
const CARDS_IN_A_VAULT_WINDOW = 5;
/** Persist and Sacrifice: what the next round of the Scholar loop costs. */
const MANA_KEPT_FOR_THE_LOOP = 3;

export class GaleHauntedUndyingGame
  extends CedhGaleGame
  implements GameWithMillLoops
{
  override readonly values: Record<string, number> = {
    ...BASE_VALUE,
    ...ROCK_VALUES,
    [SPRINGLEAF_DRUM]: 68,
    'Mox Opal': 88,
    [HAUNTED_ONE]: 50,
    [PHYREXIAN_ALTAR]: 40,
    [HULLBREAKER_HORROR]: 70,
  };

  override readonly keepRule: MulliganRule = HAUNTED_UNDYING_MULLIGAN;
  override holdNames: ReadonlySet<string> = HOLD;

  /** Cavern of Souls names Wizard: Thassa's Oracle, Spellseeker, Baral and Gale can't be countered. */
  override chosenCreatureType(_card: CardDef): string | null {
    return 'Wizard';
  }

  // ================================================================ the plays
  override candidates(main2: boolean): Candidate[] {
    if (this.isInOurEndStep || this.isInWinWindowOnOpponentsTurn)
      return instantSpeedWinCandidates(this);
    // (Griselbrand's cards first: the mana is for the win he finds)
    if (this.winPiecesMissing().length && this.timesToPayLifeForGriselbrand())
      return griselbrandCandidates(this);
    this.holdNames = this.namesToHoldNow();
    return this.keepManaForGriselbrand(super.candidates(main2));
  }

  /** With Griselbrand ready for the end step before our turn: only a win, or what the mana beyond him pays for. */
  private keepManaForGriselbrand(candidates: Candidate[]): Candidate[] {
    const manaKept = manaKeptForGriselbrand(this);
    if (!manaKept) return candidates;
    return candidates.filter(
      (candidate) =>
        candidate.score >= LEAST_SCORE_OF_A_WIN ||
        (candidate.score !== GRISELBRAND_REANIMATION_SCORE &&
          this.canPay(candidate.cost.plus(manaKept), true)),
    );
  }

  private namesToHoldNow(): ReadonlySet<string> {
    const uselessNow = [
      ...(this.canSpareACardForChromeMox() ? [] : [CHROME_MOX]),
      ...(this.hand.some((card) => card.land !== null) ? [] : [MOX_DIAMOND]),
    ];
    const held = this.knownTopCards > 0 ? HOLD_WITH_KNOWN_TOP_CARD : HOLD;
    return uselessNow.length ? new Set([...held, ...uselessNow]) : held;
  }

  /** Chrome Mox exiles a card with a colour: not a piece of the win or a tutor for one. */
  private canSpareACardForChromeMox(): boolean {
    return this.hand.some(
      (card) =>
        (card.isBlue || card.cost.black > 0) &&
        this.cardValue(card) < VALUE_TOO_GOOD_TO_EXILE,
    );
  }

  override extraCandidates(): Candidate[] {
    return ownCandidates(this);
  }

  override opponentsEndStepCandidates(): Candidate[] {
    return opponentsEndStepCandidates(this);
  }

  /** A ritual is a card of the winning lines: not spent on a rock or a commander alone. */
  override ritualCandidates(candidates: Candidate[]): Candidate[] {
    return super.ritualCandidates(
      candidates.filter(
        (candidate) =>
          !candidate.rock &&
          candidate.score !== COMMANDER_SCORE &&
          candidate.score !== BACKGROUND_SCORE,
      ),
    );
  }

  /** Necropotence digs for the missing pieces: more cards than the hand holds, the worst are discarded again. */
  override lifeToPayForNecropotence(fullHand?: number): number {
    const lifeToFillHand = super.lifeToPayForNecropotence(fullHand);
    if (!this.winPiecesMissing().length) return lifeToFillHand;
    const lifeToSpare = Math.min(
      this.myLife - LIFE_KEPT_FROM_NECROPOTENCE,
      this.library.length,
    );
    return Math.max(lifeToFillHand, lifeToSpare);
  }

  /** One hand that can win, not the seven cards worth most one by one (cleanup-hand.ts). */
  override discardToMaximumHandSize(): void {
    const maximumHandSize = this.maximumHandSize();
    if (this.hand.length <= maximumHandSize) return;
    for (const card of cardsToDiscardAtCleanup(this, maximumHandSize))
      this.discardCard(card);
  }

  /** The exiler that Oracle, tapped as her trigger waits, pays for (oracle-lines.ts). */
  exilerPaidForByTappingOracle: CardDef | null = null;

  override respondToOracleTrigger(): void {
    const exiler = this.exilerPaidForByTappingOracle;
    const oracle = this.findPermanent(THASSAS_ORACLE);
    if (exiler && oracle) {
      this.exilerPaidForByTappingOracle = null;
      this.tapAsCost(oracle);
      this.pool.B += 1;
      if (this.pay(this.effectiveCost(exiler), true))
        this.exilerForOracleTrigger = exiler;
    }
    super.respondToOracleTrigger();
  }

  /** Our exiler was countered with Oracle's trigger still waiting: a second one may still answer the trigger. */
  private isOracleTriggerWaiting = false;

  override podLose(name: string, how: string, answer?: Answer): void {
    this.isOracleTriggerWaiting = this.libraryExiledForOracle?.exiler === name;
    if (this.scholarLoop === 'declared' && this.scholarLoopStarter) {
      this.loseScholarLoopStarter(this.scholarLoopStarter);
      return;
    }
    super.podLose(name, how, answer);
  }

  override podWinStopped(): void {
    super.podWinStopped();
    const exiler = this.libraryExilerInHand();
    const canTryAgain =
      this.isOracleTriggerWaiting &&
      exiler !== null &&
      this.pay(this.effectiveCost(exiler), true);
    this.isOracleTriggerWaiting = false;
    if (!canTryAgain) return;
    this.say('a second library exiler in response to the same trigger');
    this.exilerForOracleTrigger = exiler;
    super.respondToOracleTrigger();
    if (devotionToBlue(this) >= this.library.length) this.winTheGame('Oracle');
  }

  // ================================================================ the loops that mill the table (../shared/mill-loops)
  loopThisTurn: 'none' | 'declared' | 'stands' = 'none';
  loopBeingPlayed: RockLoop | null = null;
  isLookingForBrainFreeze = false;
  instantGaleMustCast: string | null = null;
  isReanimatingHullbreaker = false;

  override startTurn(): void {
    this.loopThisTurn = 'none';
    super.startTurn();
  }

  isBrainFreezeWithinReach(): boolean {
    return isInstantAtHand(this, BRAIN_FREEZE) || !!tutorForBrainFreeze(this);
  }

  isLoopClose(): boolean {
    return (
      this.isOnBattlefield(HULLBREAKER_HORROR) || isHullbreakerInGraveyard(this)
    );
  }

  isHeldPieceOfOurWin(card: CardDef): boolean {
    return (
      this.hand.includes(card) &&
      (ORACLE_COMBO_PIECES.includes(card.name) || card.name === BRAIN_FREEZE)
    );
  }

  /** Not with our own win in hand, and only for enough spells to take. */
  override wantsToCastMnemonicBetrayal(betrayal: CardDef): boolean {
    return (
      this.winPiecesMissing().length > 0 &&
      isBetrayalWorthRecasting(this, betrayal)
    );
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

  /** The loop is answered as its first artifact is cast; the mill after it can't be answered any more. */
  private millLoopWinAttempt(loop: RockLoop): WinAttempt {
    return {
      spells: loop.rocks.slice(0, 1),
      perms: [loop.creature],
      backup: this.counterspellsWeCanCast().length,
    };
  }

  // ================================================================ Griselbrand (griselbrand.ts)
  /** Entomb and Reanimate are cast for Griselbrand, not for another creature. */
  isReanimatingGriselbrand = false;
  isSacrificingGriselbrand = false;

  canPayForTheOracleWin(): boolean {
    const oracle = this.oracleInHand();
    const exiler = this.libraryExilerInHand();
    return (
      !!oracle &&
      !!exiler &&
      this.canPay(
        this.effectiveCost(oracle).plus(this.effectiveCost(exiler)),
        true,
      )
    );
  }

  override timesToPayLifeForGriselbrand(): number {
    return timesToDrawWithGriselbrand(this);
  }

  // ================================================================ the Scholar of the Ages loop (scholar-loop.ts)
  /** 'declared': the others may answer it now. 'stands': they could not, and it goes on to the end. */
  scholarLoop: 'none' | 'playing' | 'declared' | 'stands' = 'none';
  /** The X of Torment of Hailfire that kills every opponent. */
  tormentRepeatsNeeded = 0;
  /** The spell the others may counter to stop the loop. */
  scholarLoopStarter: CardDef | null = null;

  /** Countered: its mana is spent, and it is in the graveyard. */
  private loseScholarLoopStarter(spell: CardDef): void {
    this.pay(this.effectiveCost(spell), true);
    this.takeCard(spell, 'hand');
    this.putCard(spell, 'graveyard');
  }

  override winAttempt(): WinAttempt | null {
    if (this.loopThisTurn === 'declared' && this.loopBeingPlayed)
      return this.millLoopWinAttempt(this.loopBeingPlayed);
    if (this.loopThisTurn === 'stands' && this.hasMilledOpponentsOut)
      return null;
    if (this.scholarLoop !== 'declared' || !this.scholarLoopStarter)
      return super.winAttempt();
    return {
      spells: [this.scholarLoopStarter.name],
      perms: [],
      backup: this.counterspellsWeCanCast().length,
    };
  }

  /** (the others had their answer when the loop was declared) */
  override podCounters(card: CardDef): boolean {
    const isAnsweredAlready =
      this.scholarLoop === 'stands' ||
      (this.loopThisTurn === 'stands' && LOOP_ROCKS.includes(card.name));
    return !isAnsweredAlready && super.podCounters(card);
  }

  override returnToHandValue(card: CardDef): number {
    return this.scholarLoop === 'none'
      ? super.returnToHandValue(card)
      : scholarReturnValue(this, card);
  }

  override cardToPutInGraveyard(candidates: CardDef[]): CardDef {
    if (this.plannedChoices) return super.cardToPutInGraveyard(candidates);
    const wanted =
      this.scholarLoop !== 'none'
        ? cardToEntombForTheLoop(this, candidates)
        : (this.griselbrandToEntomb(candidates) ??
          (this.isBrainFreezeWithinReach()
            ? entombTarget(this, candidates)
            : null));
    return wanted ?? super.cardToPutInGraveyard(candidates);
  }

  private griselbrandToEntomb(candidates: CardDef[]): CardDef | undefined {
    const isWanted =
      this.isReanimatingGriselbrand ||
      (isGriselbrandWanted(this) &&
        this.hand.some((card) => card.name === REANIMATE));
    return isWanted
      ? candidates.find((card) => card.name === GRISELBRAND)
      : undefined;
  }

  /** The creature the reanimation spell is cast for, when it is one of a plan's. */
  private creatureOfThePlan(): string | null {
    if (this.scholarLoop !== 'none') return SCHOLAR;
    if (this.isReanimatingGriselbrand) return GRISELBRAND;
    return this.isReanimatingHullbreaker ? HULLBREAKER_HORROR : null;
  }

  override bestCreatureInGraveyard(
    isWanted?: (card: CardDef) => boolean,
  ): CardDef | null {
    const wantedName = this.creatureOfThePlan();
    const creature = this.graveyard.find((card) => card.name === wantedName);
    return creature ?? super.bestCreatureInGraveyard(isWanted);
  }

  /** Blue for Oracle first: Rain of Filth's own mana is black. */
  override colourFromLandsUnderRainOfFilth(): 'B' | 'U' {
    return this.pool.U < BLUE_MANA_FOR_ORACLE ? 'U' : 'B';
  }

  /** The Altar's mana pays for Persist. */
  override colourOfAnyColourMana(): ReturnType<
    CedhGaleGame['colourOfAnyColourMana']
  > {
    return this.scholarLoop === 'none' ? super.colourOfAnyColourMana() : 'B';
  }

  override creatureToSacrificeForSpell(spell: CardDef): Permanent | null {
    if (this.isSacrificingGriselbrand) return this.findPermanent(GRISELBRAND);
    const scholar = this.scholarLoop !== 'none' && this.findPermanent(SCHOLAR);
    return scholar || super.creatureToSacrificeForSpell(spell);
  }

  /** Oracle is no blocker while she can still win, unless we would die without one. */
  override podDefence(): void {
    const oracle = this.oracleInHand();
    if (!oracle || this.biggestAttackNextTurn() >= this.myLife) {
      super.podDefence();
      return;
    }
    this.takeCard(oracle, 'hand');
    super.podDefence();
    this.putCard(oracle, 'hand');
  }

  /** An opponent is winning: any card may go to stop it. */
  private isAnsweringAWin = false;

  override podRespond(
    ...details: Parameters<CedhGaleGame['podRespond']>
  ): ReturnType<CedhGaleGame['podRespond']> {
    this.isAnsweringAWin = true;
    try {
      return super.podRespond(...details);
    } finally {
      this.isAnsweringAWin = false;
    }
  }

  /** Force of Will exiles a piece of our win only against an opponent's win. */
  override blueCardToPitch(pitchSpell: CardDef): CardDef | null {
    const pitched = super.blueCardToPitch(pitchSpell);
    const isTooGood =
      pitched !== null && this.cardValue(pitched) >= VALUE_TOO_GOOD_TO_EXILE;
    return isTooGood && !this.isAnsweringAWin ? null : pitched;
  }

  /** (the loop makes more mana than the taxes take, but only once it runs) */
  override wantsToPayOpponentsTax(amount: number): boolean {
    // (Oracle is being cast, and the rest of the mana is for the exiler)
    if (this.exilerPaidForByTappingOracle) return false;
    return this.scholarLoop === 'stands'
      ? this.pool.B >= amount + MANA_KEPT_FOR_THE_LOOP
      : super.wantsToPayOpponentsTax(amount);
  }

  /** With both pieces in hand the mana is for the win. */
  override wantsToPayForRemora(): boolean {
    return !this.oracleInHand() || !this.libraryExilerInHand();
  }

  // ================================================================ the cards we know on top of the library
  /** How many cards a tutor put on top that we have not drawn yet. */
  knownTopCards = 0;

  override shuffle(): void {
    super.shuffle();
    this.knownTopCards = 0;
  }

  override draw(count = 1, source: string | null = null): void {
    super.draw(count, source);
    this.knownTopCards = Math.max(0, this.knownTopCards - count);
  }

  override doTutor(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spentCard: string | null = null,
  ): void {
    super.doTutor(allowed, toTop, spentCard);
    if (toTop) this.knownTopCards = 1;
  }

  override orderForTopOfLibrary(cards: CardDef[]): CardDef[] {
    this.knownTopCards = 1;
    return super.orderForTopOfLibrary(cards);
  }

  /** It would shuffle away the card we know. */
  override isLandToKeep(land: CardDef): boolean {
    return (
      (this.knownTopCards > 0 && land.land?.special === 'fetch') ||
      super.isLandToKeep(land)
    );
  }

  override landBias(land: CardDef): number {
    return super.landBias(land) - (this.isLandToKeep(land) ? 100 : 0);
  }

  // ================================================================ what we want
  /** The planner scores a hand by its cards: a tutor must not be worth more held than cast. */
  private isScoringPosition = false;

  override positionValue(): number {
    this.isScoringPosition = true;
    try {
      return super.positionValue();
    } finally {
      this.isScoringPosition = false;
    }
  }

  override cardValue(card: CardDef): number {
    const comboValue =
      this.isScoringPosition || this.isOnBattlefield(card.name)
        ? null
        : comboCardValue(
            card.name,
            {
              isOracleMissing: !this.hasOracle(),
              isExilerMissing: !this.libraryExilerInHand(),
            },
            this.counterspellNames,
          );
    return (
      (this.isScoringPosition ? null : scholarPieceValue(this, card)) ??
      comboValue ??
      super.cardValue(card)
    );
  }

  isHandWorthShufflingAway(mostCards: number): boolean {
    return (
      this.hand.length <= mostCards &&
      !this.hand.some((card) => ORACLE_COMBO_PIECES.includes(card.name))
    );
  }

  /** Outside a planned line Gale never recasts a library exiler (we would lose), a card that does nothing for us, or a Timetwister that shuffles our pieces away. */
  override galeRecastValue(card: CardDef): number {
    if (card.name === BRAIN_FREEZE || card.name === ENTOMB) return 0; // (their plans cast them)
    if (card.name === MNEMONIC_BETRAYAL)
      return isBetrayalWorthRecasting(this, card) ? BETRAYAL_RECAST_VALUE : 0;
    const isHarmful =
      LIBRARY_EXILERS.includes(card.name) ||
      card.name === MUDDLE_THE_MIXTURE ||
      WIZARDCYCLING_CARDS.includes(card.name) ||
      (card.name === TIMETWISTER && !this.isHandWorthShufflingAway(2));
    return isHarmful ? 0 : super.galeRecastValue(card);
  }

  /** A tutor from hand shuffles away what a tutor recast before it put on top. */
  override instantOrSorceryToCastFromGraveyard(
    spellCastFromHand: CardDef,
    options: CardDef[],
  ): CardDef | null {
    // (Gale would exile a piece of the loop)
    if (this.scholarLoop !== 'none') return null;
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
    const useful = TUTORS.includes(spellCastFromHand.name)
      ? options.filter((card) => !TUTORS_TO_THE_TOP.includes(card.name))
      : options;
    return super.instantOrSorceryToCastFromGraveyard(
      spellCastFromHand,
      this.plannedChoices ? options : useful,
    );
  }

  // ================================================================ tutors
  /** Demonic Consultation before Tainted Pact (a mana less), and mana when only that is missing. */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    if (this.isLookingForBrainFreeze)
      return (
        this.library.find(
          (card) => card.name === BRAIN_FREEZE && allowed(card),
        ) ?? null
      );
    if (this.plannedChoices)
      return super.tutorTarget(allowed, toTop, spent, rampOk);
    return (
      this.pieceOfAWinToFind(allowed) ??
      this.manaToFind(allowed, toTop) ??
      super.tutorTarget(
        this.withoutPactBesideConsultation(allowed),
        toTop,
        spent,
        rampOk,
      )
    );
  }

  /** A piece of the Oracle win, else of the Scholar loop (the other way round with scholar_loop_first). */
  private pieceOfAWinToFind(
    allowed: (card: CardDef) => boolean,
  ): CardDef | null {
    if (!this.winPiecesMissing().length) return null;
    return this.config.scholar_loop_first
      ? (scholarPieceToFind(this, allowed) ?? this.pieceToFind(allowed))
      : (this.pieceToFind(allowed) ??
          scholarPieceToFind(this, allowed) ??
          griselbrandPieceToFind(this, allowed));
  }

  /** One piece short: the other piece, which wins with three mana next turn at the latest. The shared choice
   *  takes the first card with any line next turn, however long. */
  private pieceToFind(allowed: (card: CardDef) => boolean): CardDef | null {
    const isOnePieceShort = this.hasOracle() !== !!this.libraryExilerInHand();
    if (!isOnePieceShort) return null;
    const findable = this.library.filter(allowed);
    const pieces = this.winPiecesMissing().map((name) =>
      findable.find((card) => card.name === name),
    );
    return pieces.find((card) => card !== undefined) ?? null;
  }

  private withoutPactBesideConsultation(
    allowed: (card: CardDef) => boolean,
  ): (card: CardDef) => boolean {
    const canFindConsultation = this.library.some(
      (card) => card.name === DEMONIC_CONSULTATION && allowed(card),
    );
    return canFindConsultation
      ? (card) => allowed(card) && card.name !== TAINTED_PACT
      : allowed;
  }

  private manaToFind(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
  ): CardDef | null {
    if (
      this.winPiecesMissing().length > 0 ||
      this.manaSources() >= MANA_FOR_THE_WIN
    )
      return null;
    const findable = this.library.filter(allowed);
    if (!this.inRollout && cardThatMakesALine(this, findable, toTop))
      return null;
    return (
      MANA_TO_FIND.map((name) =>
        findable.find((card) => card.name === name),
      ).find((card) => card !== undefined) ?? null
    );
  }

  /** Intuition: three cards that each lead to the missing piece. The opponent gives us the dearest one. */
  override intuitionPile(): { searched: CardDef[]; toHand: CardDef | null } {
    const wantedNames = this.hasOracle()
      ? [DEMONIC_CONSULTATION, DEMONIC_TUTOR, 'Grim Tutor', TAINTED_PACT]
      : this.libraryExilerInHand()
        ? [THASSAS_ORACLE, REANIMATE, 'Unearth', DEMONIC_TUTOR]
        : [DEMONIC_TUTOR, 'Grim Tutor', 'Vampiric Tutor', 'Spellseeker'];
    const isPieceMissing = this.winPiecesMissing().length > 0;
    const searched = wantedNames
      .map((name) => this.library.find((card) => card.name === name))
      .filter((card): card is CardDef => card !== undefined)
      .slice(0, 3);
    if (!isPieceMissing || searched.length < 3) return super.intuitionPile();
    for (const card of searched) this.takeCard(card, 'library');
    return {
      searched,
      toHand: firstMax(searched, (card) => card.manaValue),
    };
  }

  /** Lim-Dûl's Vault: pay life until five cards with a missing piece come by. */
  override limDulsVaultWindow(): number {
    const missingNames = this.winPiecesMissing();
    if (!missingNames.length) return 0;
    const lastWindow = Math.min(
      Math.floor((this.library.length - 1) / CARDS_IN_A_VAULT_WINDOW),
      this.myLife - LIFE_KEPT_FROM_VAULT,
    );
    let window = 0;
    while (window < lastWindow && !this.windowHolds(window, missingNames))
      window++;
    return window;
  }

  private windowHolds(window: number, names: string[]): boolean {
    const firstCard = window * CARDS_IN_A_VAULT_WINDOW;
    return this.library
      .slice(firstCard, firstCard + CARDS_IN_A_VAULT_WINDOW)
      .some((card) => names.includes(card.name));
  }
}
