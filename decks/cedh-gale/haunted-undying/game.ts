/**
 * Gale + Haunted One, undying Spellseeker lines (primer: ./PRIMER.txt). The winning lines are found by the shared
 * search (../shared/line-search.ts): this deck gives it more to work with (undying, ways to tap Gale, sacrifice
 * spells), and holds those cards for it. Otherwise it plays like the other cEDH Gale decks (../shared/game.ts), with
 * Haunted One as the background, its own plays (candidates.ts), more ways to pay for the win (oracle-lines.ts) and
 * its own card values (card-values.ts).
 */
import './cards';
import { CardDef } from '../../../engine/cards/cards';
import { Candidate } from '../../../engine/game/game-types';
import { MulliganRule } from '../../../engine/game/mulligan';
import {
  DEMONIC_CONSULTATION,
  LIBRARY_EXILERS,
  ORACLE_COMBO_PIECES,
  REANIMATE,
  TAINTED_PACT,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import { firstMax } from '../../../engine/util/lists';
import { BASE_VALUE, DEMONIC_TUTOR } from '../shared/cards';
import { CedhGaleGame } from '../shared/game';
import { cardThatMakesALine } from '../shared/line-player';
import { HOLD, HOLD_WITH_KNOWN_TOP_CARD, ownCandidates } from './candidates';
import { comboCardValue, ROCK_VALUES } from './card-values';
import {
  HAUNTED_ONE,
  MUDDLE_THE_MIXTURE,
  SPRINGLEAF_DRUM,
  TIMETWISTER,
} from './cards';
import { HAUNTED_UNDYING_MULLIGAN } from './mulligan';

/** Oracle and Demonic Consultation together. */
const MANA_FOR_THE_WIN = 3;
/** With both pieces and too little mana, a tutor takes one of these: the first is played at once. */
const MANA_TO_FIND = ['Lotus Petal', 'Underground Sea', 'Command Tower'];
/** Lim-Dûl's Vault looks five cards further for 1 life each time, down to this much life. */
const LIFE_KEPT_FROM_VAULT = 20;
const CARDS_IN_A_VAULT_WINDOW = 5;

export class GaleHauntedUndyingGame extends CedhGaleGame {
  override readonly values: Record<string, number> = {
    ...BASE_VALUE,
    ...ROCK_VALUES,
    [HAUNTED_ONE]: 50,
    [SPRINGLEAF_DRUM]: 68,
  };

  override readonly keepRule: MulliganRule = HAUNTED_UNDYING_MULLIGAN;
  override holdNames: ReadonlySet<string> = HOLD;

  // ================================================================ the plays
  override candidates(main2: boolean): Candidate[] {
    this.holdNames = this.knownTopCards > 0 ? HOLD_WITH_KNOWN_TOP_CARD : HOLD;
    return super.candidates(main2);
  }

  override extraCandidates(): Candidate[] {
    return ownCandidates(this);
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

  override landBias(land: CardDef): number {
    const losesKnownCard =
      this.knownTopCards > 0 && land.land?.special === 'fetch';
    return super.landBias(land) - (losesKnownCard ? 100 : 0);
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
    return comboValue ?? super.cardValue(card);
  }

  isHandWorthShufflingAway(mostCards: number): boolean {
    return (
      this.hand.length <= mostCards &&
      !this.hand.some((card) => ORACLE_COMBO_PIECES.includes(card.name))
    );
  }

  /** Outside a planned line Gale never recasts a library exiler (we would lose), a counterspell with nothing to
   *  counter, or a Timetwister that shuffles our pieces away. */
  override galeRecastValue(card: CardDef): number {
    const isHarmful =
      LIBRARY_EXILERS.includes(card.name) ||
      card.name === MUDDLE_THE_MIXTURE ||
      (card.name === TIMETWISTER && !this.isHandWorthShufflingAway(2));
    return isHarmful ? 0 : super.galeRecastValue(card);
  }

  // ================================================================ tutors
  /** Demonic Consultation before Tainted Pact (a mana less), and mana when only that is missing. */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    if (this.plannedChoices)
      return super.tutorTarget(allowed, toTop, spent, rampOk);
    return (
      this.manaToFind(allowed) ??
      super.tutorTarget(
        this.withoutPactBesideConsultation(allowed),
        toTop,
        spent,
        rampOk,
      )
    );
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

  private manaToFind(allowed: (card: CardDef) => boolean): CardDef | null {
    if (
      this.oracleLinePiecesMissing().length > 0 ||
      this.manaSources() >= MANA_FOR_THE_WIN
    )
      return null;
    const findable = this.library.filter(allowed);
    if (!this.inRollout && cardThatMakesALine(this, findable)) return null;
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
    const isPieceMissing = this.oracleLinePiecesMissing().length > 0;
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
    const missingNames = this.oracleLinePiecesMissing();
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
