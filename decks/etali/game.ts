/**
 * Etali, Primal Conqueror's deck (cEDH, a friend's pod-only deck): see PLAN.md. The win, combat, values and the
 * planner's score come from the engine's CreatureDeckGame; Etali, Food Chain and Squee are the engine's
 * (engine/card-rules/etali-and-food-chain.ts).
 *
 * Files: cards.ts (names, values, rituals), game.ts (this file: the deck's own cards, the loop, the tutors, the pod
 * hooks), candidates.ts (what the AI may do now).
 *
 * How it wins: Etali comes down early on fast mana and rituals, and each of its free casts finds more. The win is
 * Food Chain and Squee with Etali castable: endless creature mana, so Etali enters again and again until every
 * library is exiled (declared by goForTheLoop; the others may answer it in a pod). The second win is Dualcaster Mage
 * and a red clone spell: endless hasty 2/2s (goForTheDualcasterLoop; the engine's dualcaster-and-clone-spells.ts).
 */
import {
  DESPERATE_RITUAL,
  ELDRITCH_EVOLUTION,
  ETALI,
  ETALI_COPY_MAKERS,
  JESKAS_WILL,
  WHEEL_OF_FORTUNE,
  RITUALS,
  SPIRIT_GUIDE_COLOUR,
  TINDER_WALL,
  OPEN_THE_OMENPATHS,
  METAMORPHOSIS,
  FOOD_CHAIN,
  GAMBLE,
  GEOSURGE,
  HELLKITE_COURSER,
  IMPERIAL_RECRUITER,
  LOOP_PIECES,
  MANAMORPHOSE,
  RITE_OF_FLAME,
  SQUEE,
  VALUE,
} from './cards';
import {
  ETALI_PLAN_SCORE,
  buildCandidates,
  buildPlayableExileCandidates,
} from './candidates';
import {
  counterOurOwnSpellsForValue,
  isWorthPlayingFromExile,
  orderEntriesToPlayFromExile,
} from './worth-casting';
import { MULLIGAN, SLOWEST_LINE_KEPT } from './mulligan';
import {
  hasManaPieceForTheLoop,
  isKeptByTheBreachLoop,
  isInHandOrGraveyard,
} from './breach-wheel-loop';
import { UNDERWORLD_BREACH } from '../../engine/game/alternative-casts';
import {
  LinePlay,
  OPENING_HAND_LINES,
  etaliLineOfOpeningHand,
  hasEtaliLineNextTurn,
  lineThatCastsEtaliNow,
  planTowardEtaliNextTurn,
  playOn,
} from './etali-line';
import * as path from 'path';
import { MulliganRule } from '../../engine/game/mulligan';
import { CardDef, Cost, ROOT } from '../../engine/cards/cards';
import {
  creaturesToExileForSquee,
  hasFoodChainSqueeLoop,
} from '../../engine/card-rules/etali-and-food-chain';
import {
  DUALCASTER_MAGE,
  HASTY_CLONE_SPELLS,
  dualcasterLoop,
} from '../../engine/card-rules/dualcaster-and-clone-spells';
import { JAXIS, RIONYA } from '../../engine/card-rules/hasty-token-copies';
import { CreatureDeckGame } from '../../engine/game/creature-deck';
import { Candidate, Permanent, WinAttempt } from '../../engine/game/game-types';
import type { PlayableExileEntry } from '../../engine/game/playable-exile';
import { firstMin } from '../../engine/util/lists';

/** The decks of Pontus's cEDH pod: in a goldfish game each opponent plays one of them (a different one each), so
 *  Etali's trigger exiles and casts real cards. */
const POD_DECKS_OF_GOLDFISH_OPPONENTS = ['brigid', 'kefka', 'kinnan', 'sisay'];
/** The largest power a creature may have for Imperial Recruiter to find it. */
const RECRUITER_MAX_POWER = 2;
/** The combo pieces a tutor fetches first (Food Chain wins games), the one the deck lacks. */
const COMBO_PIECES = [FOOD_CHAIN, SQUEE];
/** The creatures that copy Etali each turn (Rionya: at each combat; Jaxis: {R}, a discard). */
const ETALI_COPIERS = [RIONYA, JAXIS];
/** The last turn whose plays are planned for next turn's Etali (the primer aims at turn 1 or 2; a turn 4 Etali is
 *  still worth keeping mana for). */
const LAST_TURN_TO_PLAN_FOR_NEXT_TURN = 3;
/** The card a line to Etali chose for Chrome Mox's imprint or Mox Diamond's discard: below every other card. */
const CHOSEN_BY_THE_LINE_DISCARD_VALUE = -1000;
/** A loop piece's value when we choose a card to discard: above every other card. */
const LOOP_PIECE_DISCARD_VALUE = 100;
/** A card that adds mana toward Etali, while Etali waits in the command zone: kept over most cards (Chrome Mox's
 *  imprint, a discard), below the rocks we'd cast. */
const MANA_TOWARD_ETALI_DISCARD_VALUE = 80;
/** How much more the land choice likes Ancient Tomb while Etali waits in the command zone (Etali needs seven mana
 *  fast): above a land of a colour we don't need, below one we do. Not City of Traitors: the next land sacrifices it. */
const ANCIENT_TOMB_BIAS = 3;
/** The cards whose mana goes toward casting Etali (candidates.ts manaStepsInHand). */
const MANA_TOWARD_ETALI = new Set([
  ...RITUALS,
  ...Object.keys(SPIRIT_GUIDE_COLOUR),
  TINDER_WALL,
  OPEN_THE_OMENPATHS,
  METAMORPHOSIS,
]);
/** The Dualcaster loop's pieces. */
const DUALCASTER_LINE = [DUALCASTER_MAGE, ...HASTY_CLONE_SPELLS];
/** How much Eternal Witness wants Food Chain back, and a piece of the Dualcaster loop: above every other card. */
const RETURN_FOOD_CHAIN_VALUE = 200;
const RETURN_DUALCASTER_LINE_VALUE = 150;

/** Etali itself, not a token copy of it. */
const isEtaliItself = (permanent: Permanent) =>
  permanent.card.name === ETALI && !permanent.card.isToken;

export class EtaliGame extends CreatureDeckGame {
  override colors = ['R', 'G'];
  readonly values = VALUE;
  override readonly podComboPieces = LOOP_PIECES;

  candidates(main2: boolean): Candidate[] {
    return buildCandidates(this, main2);
  }
  /** The cards Harnfel and Jeska's Will exile, played as the hand's cards are. */
  override playableExileCandidates(): Candidate[] {
    return buildPlayableExileCandidates(this);
  }

  /** The playable exile's cards worth playing, mana first and the sacrifice tutors last (worth-casting.ts). */
  override chooseEntriesToPlayFromExile(
    entries: readonly PlayableExileEntry[],
  ): PlayableExileEntry[] {
    return orderEntriesToPlayFromExile(this, entries);
  }
  /** Checked again as each card is cast: the cards cast before it may have changed what it is worth. */
  override playFromPlayableExile(entry: PlayableExileEntry): boolean {
    return (
      isWorthPlayingFromExile(this, entry) && super.playFromPlayableExile(entry)
    );
  }

  /** A spell's sacrifice takes the creature we'd miss least, never Etali (a token copy may go), unless Eldritch
   *  Evolution can find Hellkite Courser to put it back at once. */
  override creatureToSacrificeForSpell(spell: CardDef): Permanent | null {
    const other = this.creatureWeMissLeastBesidesEtali(null);
    if (other) return other;
    const etali = this.creatures().find(isEtaliItself) ?? null;
    const canCourserReturnEtali =
      spell.name === ELDRITCH_EVOLUTION &&
      this.library.some((card) => card.name === HELLKITE_COURSER);
    return canCourserReturnEtali ? etali : null;
  }
  /** A card's sacrifice for its effect (Disciple of Freyalise) never takes Etali. */
  override creatureToSacrificeFor(source: Permanent): Permanent | null {
    return this.creatureWeMissLeastBesidesEtali(source);
  }
  private creatureWeMissLeastBesidesEtali(
    source: Permanent | null,
  ): Permanent | null {
    const others = this.creatures().filter(
      (permanent) => permanent !== source && !isEtaliItself(permanent),
    );
    return others.length
      ? firstMin(others, (permanent) => this.battlefieldValue(permanent.card))
      : null;
  }

  override goldfishOpponentDecklistFiles(): string[] {
    return POD_DECKS_OF_GOLDFISH_OPPONENTS.map((deckName) =>
      path.join(ROOT, 'decks', deckName, 'decklist.txt'),
    );
  }

  override mulliganRule(): MulliganRule | null {
    return this.config.smart_mulligan ? MULLIGAN : null;
  }

  private usesPrimerMulligan(): boolean {
    return !!this.config.smart_mulligan && !!this.config.primer_mulligan;
  }

  /** The primer's mulligan: keep a hand whose line casts Etali soon enough. */
  override keepsOpeningHand(rule: MulliganRule, attempt: number): boolean {
    if (!this.usesPrimerMulligan())
      return super.keepsOpeningHand(rule, attempt);
    const slowestKept =
      SLOWEST_LINE_KEPT[Math.min(attempt, SLOWEST_LINE_KEPT.length - 1)];
    return (
      OPENING_HAND_LINES.indexOf(etaliLineOfOpeningHand(this, this.hand)) <=
      OPENING_HAND_LINES.indexOf(slowestKept)
    );
  }

  /** Bottoms the card whose loss slows the line least (the least valued among those). */
  override cardToBottomOfOpeningHand(): CardDef {
    if (!this.usesPrimerMulligan()) return super.cardToBottomOfOpeningHand();
    const slownessWithout = this.hand.map((_card, index) =>
      OPENING_HAND_LINES.indexOf(
        etaliLineOfOpeningHand(
          this,
          this.hand.filter((_other, otherIndex) => otherIndex !== index),
        ),
      ),
    );
    const leastSlowness = Math.min(...slownessWithout);
    return firstMin(
      this.hand.filter(
        (_card, index) => slownessWithout[index] === leastSlowness,
      ),
      (card) => this.cardValue(card),
    );
  }

  // ================================================================ the line to Etali (etali-line.ts)
  /** Set while a line plays a shock land: pay its 2 life (true) or let it enter tapped (false). */
  shockLandPaysLife: boolean | null = null;
  /** Set while a line casts Chrome Mox or Mox Diamond: the card it imprints or discards. */
  cardToImprintOrDiscard: string | null = null;
  /** This turn's plan toward Etali (found as the land is played): the plays not yet made, and whether it casts Etali
   *  this turn (else it sets up next turn's line, which the rest of the turn keeps: orderedCandidates). */
  etaliPlan: {
    plays: LinePlay[];
    castsEtaliNow: boolean;
    drawsALand?: boolean; // a plan for next turn that counts on its draw being a land
  } | null = null;

  override paysLifeForUntappedLand(card: CardDef): boolean {
    return this.shockLandPaysLife ?? super.paysLifeForUntappedLand(card);
  }

  /** The land drop starts the turn: first we look for a line that casts Etali now, else (early) for this turn's plays
   *  that let the next turn cast it. The plan's land is played now, the rest is a candidate (candidates.ts). */
  override playLand(): void {
    this.etaliPlan = this.inRollout ? null : this.findEtaliPlan();
    const plan = this.etaliPlan;
    if (plan?.plays[0]?.kind === 'land') {
      // (a new plan object: the game's copies share the old one)
      this.etaliPlan = { ...plan, plays: plan.plays.slice(1) };
      playOn(this, plan.plays[0]);
      return;
    }
    // (a plan without a land: the land drop waits until the plan is played, and a plan for next turn keeps it)
    if (!this.etaliPlan) super.playLand();
  }

  /** The land drop after a plan to cast Etali now that used none (its plays don't spend a land). */
  playLandDropAfterPlan(): void {
    super.playLand();
  }

  private findEtaliPlan(): EtaliGame['etaliPlan'] {
    if (!this.command.some((card) => card.name === ETALI)) return null;
    const lineNow = lineThatCastsEtaliNow(this);
    if (lineNow) return { plays: lineNow, castsEtaliNow: true };
    if (this.turn > LAST_TURN_TO_PLAN_FOR_NEXT_TURN) return null;
    const setup = planTowardEtaliNextTurn(this);
    if (setup) return { plays: setup, castsEtaliNow: false };
    const setupForLandDraw = planTowardEtaliNextTurn(this, true);
    return setupForLandDraw
      ? { plays: setupForLandDraw, castsEtaliNow: false, drawsALand: true }
      : null;
  }

  /** While a plan sets up next turn's Etali, the turn's other plays are kept only if next turn still has its line
   *  (each is tried on a copy). */
  override orderedCandidates(main2: boolean): Candidate[] {
    const candidates = super.orderedCandidates(main2);
    const plan = this.etaliPlan;
    if (!plan) return candidates;
    // the plan alone while it has plays to make: it was traced for this turn (a rock moved first could imprint a card
    // it needs, and the planner's rollouts would weigh it against the plays it already beat)
    const planCandidate = candidates.find(
      (candidate) => candidate.score === ETALI_PLAN_SCORE,
    );
    if (planCandidate) return [planCandidate];
    if (plan.castsEtaliNow || this.inRollout) return candidates;
    return candidates.filter((candidate, index) => {
      if (candidate.score <= 0) return true;
      const copy = this.copyForSearch();
      copy.etaliPlan = null;
      if (copy.orderedCandidates(main2)[index].action() === false) return true;
      return hasEtaliLineNextTurn(copy, plan.drawsALand);
    });
  }

  // ================================================================ fast mana kept for Etali
  /** While true, the one-shot mana makes none (it is kept for Etali): Mana Vault, which doesn't untap, and the
   *  sources sacrificed for their mana (Lotus Petal, Tinder Wall, Wild Cantor, Treasures). */
  isKeepingFastManaForEtali = false;

  override manaSourceKind(
    permanent: Permanent,
    ignoreSick = false,
    ignoreEnergybending = false,
  ): string | null {
    if (this.isKeepingFastManaForEtali && this.isOneShotMana(permanent))
      return null;
    return super.manaSourceKind(permanent, ignoreSick, ignoreEnergybending);
  }

  private isOneShotMana(permanent: Permanent): boolean {
    return (
      permanent.card.name === 'Mana Vault' ||
      this.isExpendableManaSource(permanent)
    );
  }

  /** Runs a payment (or a test of one) that may not spend the one-shot mana while Etali waits in the command
   *  zone. */
  withFastManaKeptForEtali<T>(payment: () => T): T {
    if (!this.command.some((card) => card.name === ETALI)) return payment();
    const wasKeeping = this.isKeepingFastManaForEtali;
    this.isKeepingFastManaForEtali = true;
    try {
      return payment();
    } finally {
      this.isKeepingFastManaForEtali = wasKeeping;
    }
  }

  // ================================================================ the deck's own cards
  /** Hellkite Courser put Etali onto the battlefield: it returns to the command zone at the end step. */
  isEtaliBorrowedFromCommandZone = false;

  override onEnter(
    permanent: Permanent,
    from: Parameters<CreatureDeckGame['onEnter']>[1],
  ): void {
    super.onEnter(permanent, from);
    if (permanent.card.name === IMPERIAL_RECRUITER)
      this.doTutor(
        (card) => card.isCreature && card.power <= RECRUITER_MAX_POWER,
        false,
      );
    if (permanent.card.name === HELLKITE_COURSER) this.borrowEtali();
  }

  /** Hellkite Courser: Etali enters from the command zone (no cast, so no commander tax), with haste; its enter
   *  trigger runs again. */
  private borrowEtali(): void {
    const etali = this.command.find((card) => card.name === ETALI);
    if (!etali) return;
    this.takeCard(etali, 'command');
    this.say('Hellkite Courser puts', etali, 'onto the battlefield');
    const borrowed = this.enter(etali, 'command');
    borrowed.sick = false;
    this.isEtaliBorrowedFromCommandZone = true;
  }

  override endStep(): void {
    super.endStep();
    if (!this.isEtaliBorrowedFromCommandZone) return;
    this.isEtaliBorrowedFromCommandZone = false;
    const etali = this.findPermanent(ETALI);
    if (!etali) return;
    this.takeFromBattlefield(etali);
    this.putCard(etali.card, 'command');
  }

  override resolveOther(
    card: CardDef,
    _fromGraveyard: boolean,
    _mode: string | null,
  ): void {
    switch (card.name) {
      case DESPERATE_RITUAL:
        this.pool.R += 3;
        return;
      case RITE_OF_FLAME: {
        // {R}{R}, then {R} for each Rite of Flame in each graveyard (this one is not there yet)
        const ritesInGraveyard = this.graveyard.filter(
          (graveyardCard) => graveyardCard.name === RITE_OF_FLAME,
        ).length;
        this.pool.R += 2 + ritesInGraveyard;
        return;
      }
      case GEOSURGE:
        // seven red mana for artifact and creature spells only: the deck casts it to cast Etali, so plain {R}
        this.pool.R += 7;
        return;
      case MANAMORPHOSE:
        this.pool.R += 2;
        this.draw(1);
        return;
      case GAMBLE:
        this.doTutor(() => true, false);
        this.discardAtRandom();
        return;
    }
  }

  /** Gamble: a card from the hand, at random. */
  private discardAtRandom(): void {
    if (!this.hand.length) return;
    const card = this.hand[Math.floor(this.rng.random() * this.hand.length)];
    this.takeCard(card, 'hand');
    this.toGraveyard(card);
    this.say('Gamble discards', card, 'at random');
  }

  // ================================================================ tutors
  /** The flips still to be cast in each group being played now (a copy of Etali flips again, inside the group).
   *  Replaced, never changed in place: game copies share it. */
  flipsStillToPlay: CardDef[][] = [];

  /** Etali's group: An Offer You Can't Refuse or Swan Song first counters a spell of it we would skip anyway. Then
   *  the engine's playPlayableExileGroupNow, keeping track of the flips still to cast. */
  override playPlayableExileGroupNow(group: number): void {
    counterOurOwnSpellsForValue(this, group);
    const chosen = this.chooseEntriesToPlayFromExile(
      this.playableExile.filter((entry) => entry.group === group),
    );
    const level = this.flipsStillToPlay.length;
    this.flipsStillToPlay = [
      ...this.flipsStillToPlay,
      chosen.map((entry) => entry.card),
    ];
    chosen.forEach((entry, index) => {
      this.flipsStillToPlay = this.flipsStillToPlay.map((cards, otherLevel) =>
        otherLevel === level
          ? chosen.slice(index + 1).map((other) => other.card)
          : cards,
      );
      this.playFromPlayableExile(entry);
    });
    this.flipsStillToPlay = this.flipsStillToPlay.slice(0, level);
    this.endPlayableExileGroup(group);
  }

  /** A card a tutor puts on top now is flipped by another Etali trigger and cast free: a flip still to be cast makes
   *  a copy of Etali (the primer: "Vampiric Tutor off a flip with another trigger waiting? Put Food Chain on top"). */
  private mayTopCardBeCastFree(toTop: boolean): boolean {
    return (
      toTop &&
      this.etaliToCopy() !== null &&
      this.flipsStillToPlay.some((cards) =>
        cards.some((card) => ETALI_COPY_MAKERS.has(card.name)),
      )
    );
  }

  /** Set while the Breach loop casts Gamble for Wheel of Fortune (breach-wheel-loop.ts): the card the tutor finds. */
  cardTheTutorFinds: string | null = null;

  /** A tutor fetches a piece of the win line that lacks the fewest (Food Chain and Squee on a tie), else what we
   *  want most. Not Dualcaster Mage when it may be cast free from the top: with no copy spell on the stack it is
   *  only a 2/2 then. */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    const asked = this.cardTheTutorFinds
      ? this.library.find(
          (card) => card.name === this.cardTheTutorFinds && allowed(card),
        )
      : undefined;
    if (asked) return asked;
    const lines = [
      this.missingFoodChainPieces(),
      this.missingDualcasterPieces(),
      this.missingBreachWheelPieces(),
    ]
      .filter((missing) => missing.length)
      .sort((first, second) => first.length - second.length);
    const etaliCopier = this.etaliCopierToTutor(lines, allowed, toTop);
    if (etaliCopier) return etaliCopier;
    const isAllowedPiece = (card: CardDef) =>
      allowed(card) &&
      !(card.name === DUALCASTER_MAGE && this.mayTopCardBeCastFree(toTop));
    for (const missing of lines)
      for (const isPiece of missing) {
        const piece = this.library.find(
          (card) => isPiece(card) && isAllowedPiece(card),
        );
        if (piece) return piece;
      }
    return super.tutorTarget(allowed, toTop, spent, rampOk);
  }

  /** The primer's Worldly Tutor line: with Etali out and no loop one piece short, Rionya (or else Jaxis) for an Etali
   *  copy each turn, unless we already hold one. Only when it is cast before this turn's combat: paid for now, or
   *  cast free from the top. Null otherwise. */
  private etaliCopierToTutor(
    linesMissingPieces: ((card: CardDef) => boolean)[][],
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
  ): CardDef | null {
    if (!this.config.tutor_etali_copiers || !this.isOnBattlefield(ETALI))
      return null;
    if (linesMissingPieces.some((missing) => missing.length <= 1)) return null;
    if (ETALI_COPIERS.some((name) => this.hasPiece(name))) return null;
    for (const name of ETALI_COPIERS) {
      const copier = this.library.find(
        (card) => card.name === name && allowed(card),
      );
      if (copier && this.isCopierCastBeforeCombat(copier, toTop)) return copier;
    }
    return null;
  }

  private isCopierCastBeforeCombat(copier: CardDef, toTop: boolean): boolean {
    if (this.mayTopCardBeCastFree(toTop)) return true;
    return (
      !toTop &&
      !this.isInOpponentsTurn &&
      this.step === 'main1' &&
      this.canPay(this.effectiveCost(copier))
    );
  }

  /** A loop piece is the last card we discard (Jaxis's cost, the hand size at the end of the turn). */
  override landBias(card: CardDef): number {
    const isEtaliInCommandZone = this.command.some(
      (commander) => commander.name === ETALI,
    );
    return isEtaliInCommandZone && card.name === 'Ancient Tomb'
      ? ANCIENT_TOMB_BIAS
      : 0;
  }

  override discardValue(card: CardDef): number {
    if (card.name === this.cardToImprintOrDiscard)
      return CHOSEN_BY_THE_LINE_DISCARD_VALUE;
    if (LOOP_PIECES.includes(card.name)) return LOOP_PIECE_DISCARD_VALUE;
    const isEtaliInCommandZone = this.command.some(
      (commander) => commander.name === ETALI,
    );
    if (isEtaliInCommandZone && MANA_TOWARD_ETALI.has(card.name))
      return Math.max(
        MANA_TOWARD_ETALI_DISCARD_VALUE,
        super.discardValue(card),
      );
    return super.discardValue(card);
  }

  /** Eternal Witness (and a copy of it) returns Food Chain first, then Dualcaster Mage or a clone spell (Squee is
   *  cast from the graveyard anyway), then what the AI values most. */
  override returnToHandValue(card: CardDef): number {
    if (card.name === FOOD_CHAIN) return RETURN_FOOD_CHAIN_VALUE;
    if (DUALCASTER_LINE.includes(card.name))
      return RETURN_DUALCASTER_LINE_VALUE;
    return super.returnToHandValue(card);
  }

  /** Food Chain or Dualcaster Mage in the graveyard, and neither in hand nor on the battlefield: what a copy of
   *  Eternal Witness would return (Dualcaster Mage only with a clone spell left in hand for the loop). Null otherwise. */
  loopPieceToReturnFromGraveyard(): CardDef | null {
    const foodChain = this.graveyard.find((card) => card.name === FOOD_CHAIN);
    if (foodChain && !this.hasPiece(FOOD_CHAIN)) return foodChain;
    const dualcaster = this.graveyard.find(
      (card) => card.name === DUALCASTER_MAGE,
    );
    const cloneSpellsInHand = this.hand.filter((card) =>
      HASTY_CLONE_SPELLS.includes(card.name),
    ).length;
    if (dualcaster && !this.hasPiece(DUALCASTER_MAGE) && cloneSpellsInHand >= 2)
      return dualcaster;
    return null;
  }

  /** Etali, to be copied for another enter trigger; null when it is not out, or transformed (a copy of Etali, Primal
   *  Sickness has no enter trigger, and the legend rule puts it away). */
  etaliToCopy(): Permanent | null {
    const etali = this.findPermanent(ETALI);
    return etali && !etali.transformed ? etali : null;
  }

  /** The creature Jaxis, Rionya and Chandra copy: Etali (another enter trigger), else the engine's pick. */
  override creatureToMakeTokenCopyOf(source: Permanent): Permanent | null {
    const etali = this.etaliToCopy();
    return etali && etali !== source
      ? etali
      : super.creatureToMakeTokenCopyOf(source);
  }

  /** Cursed Mirror copies Etali (another enter trigger), else the engine's pick. */
  override creatureForCursedMirrorToCopy(mirror: Permanent): Permanent | null {
    return this.etaliToCopy() ?? super.creatureForCursedMirrorToCopy(mirror);
  }

  /** The Food Chain line's pieces we hold neither on the battlefield nor in hand. */
  private missingFoodChainPieces(): ((card: CardDef) => boolean)[] {
    return COMBO_PIECES.filter((name) => !this.hasPiece(name)).map(
      (name) => (card: CardDef) => card.name === name,
    );
  }

  /** The Dualcaster line's pieces not in hand. Eldritch Evolution puts its creature onto the battlefield, where
   *  Dualcaster Mage is no use: that line is not for it. */
  private missingDualcasterPieces(): ((card: CardDef) => boolean)[] {
    if (this.instantOrSorceryBeingCast?.card.name === ELDRITCH_EVOLUTION)
      return [];
    const missing: ((card: CardDef) => boolean)[] = [];
    if (!this.hand.some((card) => card.name === DUALCASTER_MAGE))
      missing.push((card) => card.name === DUALCASTER_MAGE);
    if (!this.hand.some((card) => HASTY_CLONE_SPELLS.includes(card.name)))
      missing.push((card) => HASTY_CLONE_SPELLS.includes(card.name));
    return missing;
  }

  /** The primer's Win 4 pieces we lack (breach-wheel-loop.ts): Underworld Breach not in hand or out, Wheel of
   *  Fortune in neither hand nor graveyard, and Jeska's Will when there is no mana piece for the loop. */
  private missingBreachWheelPieces(): ((card: CardDef) => boolean)[] {
    const missing: string[] = [];
    if (!this.hasPiece(UNDERWORLD_BREACH)) missing.push(UNDERWORLD_BREACH);
    if (!isInHandOrGraveyard(this, WHEEL_OF_FORTUNE))
      missing.push(WHEEL_OF_FORTUNE);
    if (!hasManaPieceForTheLoop(this)) missing.push(JESKAS_WILL);
    return missing.map((name) => (card: CardDef) => card.name === name);
  }

  /** Set by the Breach loop while Lion's Eye Diamond makes its mana (breach-wheel-loop.ts). */
  colourForAnyColourMana: 'R' | 'G' | null = null;

  override colourOfAnyColourMana(): 'W' | 'U' | 'B' | 'R' | 'G' {
    return this.colourForAnyColourMana ?? super.colourOfAnyColourMana();
  }

  /** Underworld Breach's escape exiles the least wanted cards, never a loop's piece (breach-wheel-loop.ts). */
  override cardsToExileForEscape(
    card: CardDef,
    count: number,
  ): CardDef[] | null {
    const others = this.graveyard.filter(
      (otherCard) =>
        otherCard !== card && !isKeptByTheBreachLoop(this, otherCard),
    );
    if (others.length < count) return null;
    return others
      .slice()
      .sort((first, second) => this.cardValue(first) - this.cardValue(second))
      .slice(0, count);
  }

  /** Is this combo piece on the battlefield or in hand (we need no tutor for it)? */
  private hasPiece(name: string): boolean {
    return (
      this.isOnBattlefield(name) || this.hand.some((card) => card.name === name)
    );
  }

  // ================================================================ the loops
  /** The loop declared (the others may answer it: winAttempt), or null. */
  declaredLoop: 'food chain' | 'dualcaster' | null = null;

  /** Food Chain, Squee and Etali: Etali enters endlessly, each time exiling a card from every library, until none
   *  has a card left. The opponents are out (a library exiled to nothing loses at the next draw, as with a mill). */
  goForTheLoop(): boolean {
    // (the opponents already out: nothing left to win, and declaring it again would never end)
    if (!this.life.some((_, slot) => this.isOpponentAlive(slot))) return false;
    if (!hasFoodChainSqueeLoop(this)) return false;
    if (!this.isOnBattlefield(SQUEE) && !this.castSqueeForTheLoop())
      return false;
    this.declareLoop(
      'food chain',
      'Food Chain and Squee: endless creature mana; Etali is cast again and again, exiling every library',
    );
    return true;
  }

  /** Dualcaster Mage and a clone spell: endless hasty 2/2s, which attack this turn (so it is played before combat).
   *  The opponents are out. */
  goForTheDualcasterLoop(): boolean {
    const loop = dualcasterLoop(this);
    if (!loop || !this.pay(loop.cost, true)) return false;
    this.playDualcasterLoop(loop.cloneSpell, 'hand', loop.dualcaster, 'hand');
    return true;
  }

  /** The Dualcaster loop with its pieces paid for: the clone spell cast, Dualcaster Mage flashed in (from hand, or
   *  escaped from the graveyard: breach-wheel-loop.ts), its copy onto itself, and the loop declared. */
  playDualcasterLoop(
    cloneSpell: CardDef,
    cloneSpellZone: 'hand' | 'graveyard',
    dualcaster: CardDef,
    dualcasterZone: 'hand' | 'graveyard',
  ): void {
    this.takeCard(cloneSpell, cloneSpellZone);
    this.sayEvent('cast', 'cast', cloneSpell);
    this.takeCard(dualcaster, dualcasterZone);
    this.sayEvent('cast', 'cast', dualcaster, '(flash)');
    this.enter(dualcaster, dualcasterZone);
    this.say('  Dualcaster Mage copies', cloneSpell, 'onto itself');
    this.putCard(cloneSpell, 'graveyard');
    this.declareLoop(
      'dualcaster',
      'Dualcaster Mage copies the clone spell onto itself again and again: endless hasty 2/2s attack',
    );
  }

  /** Etali itself on the battlefield and Food Chain there too, so Etali can be exiled for mana and cast again; or
   *  null. */
  etaliToRecastWithFoodChain(): Permanent | null {
    if (!this.isOnBattlefield(FOOD_CHAIN)) return null;
    return this.battlefield.find(isEtaliItself) ?? null;
  }

  /** The mana Etali needs beyond Food Chain's (its mana value plus one) to be cast again from the command zone with
   *  its tax, after Food Chain exiled it. */
  manaToRecastEtaliBeyondFoodChain(etali: CardDef): Cost {
    const cost = this.commanderCost(etali, this.effectiveCost(etali));
    const foodChainMana = etali.manaValue + 1;
    return new Cost(Math.max(0, cost.manaValue - foodChainMana));
  }

  /** Food Chain without Squee (the pilot's line): exile Etali for red creature mana, and cast it again from the
   *  command zone, the rest of the cost and its tax paid with other mana. Another enter trigger: it digs every
   *  library for Squee and free spells. Food Chain's mana goes in the pool just before the cast, which spends it
   *  all: Etali costs more than it. */
  recastEtaliWithFoodChain(): boolean {
    const etali = this.etaliToRecastWithFoodChain();
    if (!etali) return false;
    const foodChainMana = etali.card.manaValue + 1;
    this.pool.R += foodChainMana;
    const cost = this.commanderCost(etali.card, this.effectiveCost(etali.card));
    const canCast = this.canPay(cost, false);
    this.pool.R -= foodChainMana;
    if (!canCast) return false;
    this.say('Food Chain: exile', etali.card, 'for creature mana');
    this.takeFromBattlefield(etali);
    this.putCard(etali.card, 'command');
    this.pool.R += foodChainMana;
    return this.castPerm(etali.card, true);
  }

  private declareLoop(loop: 'food chain' | 'dualcaster', line: string): void {
    this.podPre = [
      this.life.slice(),
      this.opponentLibrarySizes.slice(),
      this.poison.slice(),
    ];
    this.declaredLoop = loop;
    this.sayHighlight(line);
    for (let slot = 0; slot < this.life.length; slot++)
      if (this.isOpponentAlive(slot))
        this.opponentLosesLife(slot, this.life[slot]);
  }

  /** Squee is in the graveyard or the hand: cast it with mana, else with Food Chain's mana from other creatures
   *  (exiled for it). */
  private castSqueeForTheLoop(): boolean {
    const inHand = this.hand.find((card) => card.name === SQUEE);
    const squee = inHand ?? this.graveyard.find((card) => card.name === SQUEE);
    if (!squee) return false;
    if (this.canPay(this.effectiveCost(squee), false))
      return this.castAsTheStartOfOurWin(() =>
        inHand ? this.castPerm(squee) : this.castPermFromGraveyard(squee),
      );
    const fodder = creaturesToExileForSquee(this);
    if (!fodder) return false;
    for (const creature of fodder) {
      this.say('Food Chain: exile', creature.card, 'for creature mana');
      this.takeFromBattlefield(creature);
      this.putCard(creature.card, 'exile');
    }
    this.takeCard(squee, inHand ? 'hand' : 'graveyard');
    this.sayEvent('cast', 'cast', squee, '(with Food Chain mana)');
    this.enter(squee, inHand ? 'hand' : 'graveyard');
    return true;
  }

  /** A pod: the others answer the Food Chain loop only by removing Food Chain (Squee's endless creature mana is made
   *  first: a countered Etali is cast again from the command zone, a removed Squee again from the graveyard, exile or
   *  hand, and a countered activation is followed by the next), and the Dualcaster loop by countering the clone spell or Dualcaster Mage, or removing Dualcaster Mage before its trigger
   *  copies the spell (the copy loses its target). */
  override winAttempt(): WinAttempt | null {
    if (!this.declaredLoop) return null;
    const backup = this.hand.filter((card) => {
      const answer = this.answer(card);
      return answer?.kind === 'counter' && this.canCastAnswer(card);
    }).length;
    if (this.declaredLoop === 'dualcaster') {
      const cloneSpell = this.graveyard
        .filter((card) => HASTY_CLONE_SPELLS.includes(card.name))
        .pop();
      return {
        spells: [DUALCASTER_MAGE, ...(cloneSpell ? [cloneSpell.name] : [])],
        perms: [DUALCASTER_MAGE],
        abilities: [DUALCASTER_MAGE],
        backup,
      };
    }
    return { spells: [], perms: [FOOD_CHAIN], abilities: [], backup };
  }

  override podWinStopped(): void {
    super.podWinStopped();
    this.declaredLoop = null;
  }

  // ================================================================ --diag
  /** The Breach and Wheel loop was played and dug to a declared loop (breach-wheel-loop.ts). */
  hasPlayedBreachWheelLoop = false;

  /** The turn Etali was first cast from the command zone, or null. */
  etaliCastTurn: number | null = null;

  override onCommanderCast(card: CardDef): void {
    super.onCommanderCast(card);
    if (card.name === ETALI && this.etaliCastTurn === null)
      this.etaliCastTurn = this.turn;
  }

  /** A clone spell copied Eternal Witness for a loop piece in the graveyard (candidates.ts). */
  witnessCopiedForLoopPiece = false;

  override diag(): Record<string, number | null> {
    return {
      etaliTurn: this.etaliCastTurn,
      witnessCopied: this.witnessCopiedForLoopPiece ? 1 : 0,
      loop: this.declaredLoop === 'food chain' ? 1 : 0,
      dualcaster: this.declaredLoop === 'dualcaster' ? 1 : 0,
      breachLoop: this.hasPlayedBreachWheelLoop ? 1 : 0,
      opponentCardsExiled: this.anotherPlayersCardsExiledForUs,
      opponentCardsCast: this.anotherPlayersCardsCast,
      opponentCardsNotCastableYet: this.anotherPlayersCardsWeCantCastYet,
    };
  }

  // ================================================================ the planner and the pod
  override positionValue(): number {
    let value = super.positionValue();
    if (this.isOnBattlefield(FOOD_CHAIN)) value += 80;
    if (this.isOnBattlefield(SQUEE)) value += 40;
    if (this.isOnBattlefield(ETALI)) value += 60;
    return value;
  }

  /** How close the others think we are: the combo pieces on the battlefield, or a loop ready to go. */
  override podClose(): number {
    if (hasFoodChainSqueeLoop(this)) return 1;
    let closeness = 0;
    if (this.isOnBattlefield(FOOD_CHAIN)) closeness += 0.4;
    if (this.isOnBattlefield(SQUEE)) closeness += 0.3;
    if (this.isOnBattlefield(ETALI)) closeness += 0.2;
    return Math.min(1, Math.max(super.podClose(), closeness));
  }
}
