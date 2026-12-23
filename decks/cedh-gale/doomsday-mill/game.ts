/**
 * Gale + Scion of Halaster, Doomsday / mill build (primer: PRIMER.txt). On top of the shared Gale game
 * (../shared/game.ts: the Oracle line with Demonic Consultation / Tainted Pact, Laboratory Maniac, Gale's recasts):
 *   - Doomsday (doomsday-line.ts, doomsday-pile.ts): a pile chosen for the hand, Scion's bin allowed for, the finish
 *     with Thought Scour and the draws into Thassa's Oracle; also in the end step of the opponent before us with
 *     Valley Floodcaller or Wizards of Thay out;
 *   - Hullbreaker Horror (hullbreaker-loop.ts): Sol Ring and Mana Vault returned and recast for endless mana and
 *     storm, then Brain Freeze.
 */
import './cards';
import { CardDef, Cost } from '../../../engine/cards/cards';
import { RITUALS } from '../../../engine/cards/card-facts';
import { Candidate, Permanent } from '../../../engine/game/game-types';
import {
  LIBRARY_EXILERS,
  REANIMATE,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import { CedhGaleGame } from '../shared/game';
import {
  BASE_HOLD,
  COUNTERSPELLS,
  DEMONIC_TUTOR,
  DRAW_SPELLS,
  LABORATORY_MANIAC,
  TUTORS,
} from '../shared/cards';
import {
  cardThatMakesALine,
  winningLineCandidates,
} from '../shared/line-player';
import { COMMANDER_SCORE } from '../shared/candidates';
import { DOOMSDAY } from '../shared/line-search';
import {
  doomsdayCandidates,
  doomsdayEndStepCandidates,
  cardsNamed,
  pileCards,
  pileNamesForNextTurn,
} from './doomsday-line';
import { DOOMSDAY_MULLIGAN } from './mulligan';
import {
  HULLBREAKER_HORROR,
  hullbreakerLoopCandidates,
  rockToReturnInTheLoop,
} from './hullbreaker-loop';

/** The win pieces are cast by the lines above, never as ordinary cards. */
const WIN_PIECES_CAST_BY_THE_LINES = [DOOMSDAY, HULLBREAKER_HORROR];
const COMBO_PIECE_DISCARD_VALUE = 500;
/** A card the pile was built for: above any other card. */
const PILE_CARD_VALUE = 1000;
/** The values of a card in hand, beside the engine's: 60 for a land we need, 30 to 100 for a permanent. */
const WIN_PIECES = [THASSAS_ORACLE, ...LIBRARY_EXILERS, DOOMSDAY];
const WIN_PIECE_VALUE = 150;
const TUTOR_VALUE = 100;
const SPARE_TUTOR_VALUE = 35;
const COUNTERSPELL_VALUE = 50;
const CHEAP_SPELL_VALUE = 42;
const VAULT_WINDOW_SIZE = 5;
const LIFE_KEPT_FROM_THE_VAULT = 20;
const LOTUS_PETAL = 'Lotus Petal';
const MUDDLE_THE_MIXTURE = 'Muddle the Mixture';
const TRANSMUTE_COST = new Cost(1, 2);
/** Between the tutors for a missing piece and Gale (../shared/candidates.ts). */
const TRANSMUTE_SCORE = 84;
/** These do nothing when cast in our main phase: Daze and Muddle the Mixture are counterspells (and Muddle is
 *  transmuted), Brain Freeze only wins with the Hullbreaker loop. */
const NO_USE_IN_OUR_MAIN_PHASE = ['Daze', MUDDLE_THE_MIXTURE, 'Brain Freeze'];
const HOLD: ReadonlySet<string> = new Set([
  ...BASE_HOLD,
  ...NO_USE_IN_OUR_MAIN_PHASE,
  LOTUS_PETAL,
  ...WIN_PIECES_CAST_BY_THE_LINES,
]);
/** Draws that never look at or move the library: safe to cast with a pile in it. */
const SAFE_DRAW_SPELLS = ['Gitaxian Probe', "Night's Whisper"];
/** These shuffle or reorder the pile, or put it in the graveyard: only a winning line casts them. */
const RUINS_THE_PILE = [
  ...DRAW_SPELLS.filter((name) => !SAFE_DRAW_SPELLS.includes(name)),
  ...TUTORS,
  'Thought Scour',
  'Dark Petition',
  'Diabolic Intent',
  'Timetwister',
  'Fact or Fiction',
  'Personal Tutor',
  "Lim-Dûl's Vault",
];
/** Tutors that find a card but not the combo piece we miss take one of these, the cheapest first. */
const TUTORS_THAT_FIND_ANY_CARD = [DEMONIC_TUTOR, 'Grim Tutor', DOOMSDAY];
/** They search or reorder the library, so each would lose a card another put on top. */
const EVERY_TUTOR = [
  ...TUTORS,
  'Personal Tutor',
  'Dark Petition',
  'Diabolic Intent',
  'Beseech the Mirror',
  'Wishclaw Talisman',
  "Lim-Dûl's Vault",
];
const HOLD_WITH_A_PILE: ReadonlySet<string> = new Set([
  ...HOLD,
  ...RUINS_THE_PILE,
]);

export class GaleDoomsdayMillGame extends CedhGaleGame {
  override readonly keepRule = DOOMSDAY_MULLIGAN;
  override holdNames = HOLD;
  /** The pile to make when Doomsday is cast for next turn (names, top first), while it resolves. */
  plannedDoomsdayPile: string[] | null = null;
  /** Doomsday's pile as we made it, from the top: what is left of it is our library. Empty before Doomsday, and once
   *  the library was shuffled. */
  private doomsdayPileInOrder: CardDef[] = [];
  /** The cards the pile was built for (not the fillers). */
  private namesThePileNeeds: string[] = [];
  /** The Hullbreaker loop is being played (hullbreaker-loop.ts): its trigger returns our rocks. */
  isHullbreakerLoopActive = false;

  /** The card a tutor put on top of our library, until we draw it. */
  private cardOnTopFromTutor: CardDef | null = null;

  // ================================================================ cards held for now
  override candidates(main2: boolean): Candidate[] {
    this.holdNames = this.namesHeldNow();
    const candidates = super.candidates(main2);
    return [...candidates, ...this.lotusPetalCandidates(candidates, main2)];
  }

  /** Lotus Petal waits for a play worth its one mana: a win, Gale or a tutor for a missing piece. */
  private lotusPetalCandidates(
    candidates: Candidate[],
    main2: boolean,
  ): Candidate[] {
    const petal = this.hand.find((card) => card.name === LOTUS_PETAL);
    if (!petal) return [];
    const unpaid = candidates.filter(
      (candidate) =>
        candidate.score >= COMMANDER_SCORE &&
        !this.canPay(candidate.cost, candidate.isInstantOrSorcery),
    );
    const hasLine = candidates.some((candidate) => candidate.winsTheGame);
    const petalOnBattlefield = new Permanent(petal);
    this.battlefield.push(petalOnBattlefield);
    const scores = unpaid
      .filter((candidate) =>
        this.canPay(candidate.cost, candidate.isInstantOrSorcery),
      )
      .map((candidate) => candidate.score);
    if (!hasLine && this.isWinAllowedNow())
      scores.push(
        ...winningLineCandidates(this, main2).map((line) => line.score),
      );
    this.battlefield.pop();
    if (!scores.length) return [];
    return [
      {
        score: Math.max(...scores) + 1,
        cost: new Cost(),
        isInstantOrSorcery: false,
        action: () => this.castPermanent(petal),
      },
    ];
  }

  private namesHeldNow(): ReadonlySet<string> {
    const held = new Set(
      this.isDoomsdayPileInLibrary() ? HOLD_WITH_A_PILE : HOLD,
    );
    if (!this.hand.some((card) => card.land !== null)) held.add('Mox Diamond');
    if (!this.hand.some((card) => card.isBlue || card.isBlack))
      held.add('Chrome Mox');
    if (this.cardOnTopFromTutor && this.library[0] === this.cardOnTopFromTutor)
      for (const name of EVERY_TUTOR) held.add(name);
    return held;
  }

  override putCardsOnTopOfLibrary(cards: CardDef[]): void {
    super.putCardsOnTopOfLibrary(cards);
    this.cardOnTopFromTutor =
      cards.length === 1 || cards.length === VAULT_WINDOW_SIZE
        ? cards[0]
        : null;
  }

  /** Thassa's Oracle is never a mere blocker: its trigger is our win. */
  override podDefence(): void {
    const oracle = this.oracleInHand();
    if (oracle) this.hand = this.hand.filter((card) => card !== oracle);
    super.podDefence();
    if (oracle) this.hand.push(oracle);
  }

  /** A land that enters untapped before one that doesn't: every turn may be the one that wins. */
  override chooseLandToFetch(candidates: CardDef[], toHand: boolean): CardDef {
    const untapped = candidates.filter((card) => !this.entersTapped(card));
    return super.chooseLandToFetch(
      untapped.length ? untapped : candidates,
      toHand,
    );
  }

  // ================================================================ the Doomsday pile
  isDoomsdayPileInLibrary(): boolean {
    return this.doomsdayPileInOrder.length > 0 && this.library.length > 0;
  }

  private isNeededFromThePile(card: CardDef): boolean {
    return (
      this.isDoomsdayPileInLibrary() &&
      this.namesThePileNeeds.includes(card.name)
    );
  }

  /** The planner's copies shuffle the library so as not to peek; we made the pile, so we know its order. */
  override orderedCandidates(main2: boolean): Candidate[] {
    if (this.inRollout && this.isDoomsdayPileInLibrary())
      this.library = this.doomsdayPileInOrder.filter((card) =>
        this.library.includes(card),
      );
    return super.orderedCandidates(main2);
  }

  override shuffle(): void {
    this.doomsdayPileInOrder = [];
    super.shuffle();
  }

  /** A search shuffles the pile: only a winning line does that (a fetch land is not cracked). */
  override avoidsSearchingLibrary(): boolean {
    return (
      (this.isDoomsdayPileInLibrary() && !this.plannedChoices) ||
      super.avoidsSearchingLibrary()
    );
  }

  /** With a pile everything stays in order, but Consider bins the top card when the line says so. */
  override scry(count: number, surveil = false): void {
    if (!this.isDoomsdayPileInLibrary()) {
      super.scry(count, surveil);
      return;
    }
    const bin = this.plannedChoices?.find((choice) => choice.kind === 'bin');
    if (!surveil || !bin) return;
    this.plannedChoices = this.plannedChoices!.filter(
      (choice) => choice !== bin,
    );
    this.millOurselves(1);
  }

  // ================================================================ choices
  /** Can Thassa's Oracle still enter: is it in our library or hand, or in the graveyard with Reanimate? */
  private isOracleWithinReach(): boolean {
    const isOracle = (card: CardDef) => card.name === THASSAS_ORACLE;
    return (
      this.library.some(isOracle) ||
      this.hand.some(isOracle) ||
      !!this.reanimateForOracle()
    );
  }

  /** The Oracle line's pieces: Oracle (Laboratory Maniac once Oracle is used up), and the exiler or Doomsday (the
   *  exiler first: three mana to win). */
  override oracleLinePiecesMissing(): string[] {
    const winner = this.isOracleWithinReach()
      ? THASSAS_ORACLE
      : LABORATORY_MANIAC;
    const isWinnerReady =
      this.hand.some((card) => card.name === winner) ||
      !!this.reanimateForOracle();
    const hasWinSpell =
      !!this.libraryExilerInHand() ||
      this.hand.some((card) => card.name === DOOMSDAY);
    return [
      ...(isWinnerReady ? [] : [winner]),
      ...(hasWinSpell ? [] : [...LIBRARY_EXILERS, DOOMSDAY]),
    ];
  }

  /** A tutor that can't find the piece we miss (Mystical Tutor for Oracle) takes a tutor that can. */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    const findable = this.library.filter(allowed);
    const missing = this.oracleLinePiecesMissing();
    const needsAnotherTutor =
      !this.plannedChoices &&
      missing.length > 0 &&
      !findable.some((card) => missing.includes(card.name)) &&
      (this.inRollout || !cardThatMakesALine(this, findable));
    const nextTutor = TUTORS_THAT_FIND_ANY_CARD.map((name) =>
      findable.find((card) => card.name === name),
    ).find((card) => card !== undefined);
    return needsAnotherTutor && nextTutor
      ? nextTutor
      : super.tutorTarget(allowed, toTop, spent, rampOk);
  }

  /** With Necropotence out Doomsday's pile goes to our hand at the end of the turn (doomsday-line.ts). */
  override lifeToPayForNecropotence(fullHand?: number): number {
    return this.isDoomsdayPileInLibrary()
      ? Math.min(this.library.length, this.myLife - 1)
      : super.lifeToPayForNecropotence(fullHand);
  }

  override cardValue(card: CardDef): number {
    if (this.isNeededFromThePile(card)) return PILE_CARD_VALUE;
    return this.valueInHand(card) ?? super.cardValue(card);
  }

  /** What a card of the win is worth in hand or on top of the library (scry, Ponder, Brainstorm, discards); null for
   *  the other cards, worth what they are on the battlefield. */
  private valueInHand(card: CardDef): number | null {
    if (WIN_PIECES.includes(card.name)) return WIN_PIECE_VALUE;
    if (EVERY_TUTOR.includes(card.name))
      return this.oracleLinePiecesMissing().length > 0
        ? TUTOR_VALUE
        : SPARE_TUTOR_VALUE;
    if (COUNTERSPELLS.includes(card.name)) return COUNTERSPELL_VALUE;
    if (RITUALS.has(card.name) || DRAW_SPELLS.includes(card.name))
      return CHEAP_SPELL_VALUE;
    return null;
  }

  /** Never with mana a winning line still needs, nor with mana for a spell we could cast after this one. */
  override paysOpponentsTax(amount: number): boolean {
    if (this.winCommittedOnTurn === this.turn) return false;
    if (!this.isOurTurn()) return true;
    const stopsAnotherSpell = [...this.hand, ...this.command].some((card) => {
      if (card.land !== null || this.holdNames.has(card.name)) return false;
      const cost = this.command.includes(card)
        ? this.commanderCost(card, this.effectiveCost(card))
        : this.effectiveCost(card);
      return (
        this.canPay(cost, card.isInstantOrSorcery) &&
        !this.canPay(cost.plus(new Cost(amount)), card.isInstantOrSorcery)
      );
    });
    return !stopsAnotherSpell;
  }

  /** Lim-Dûl's Vault: pays life for the first five cards with a piece we miss, else a tutor. */
  override limDulsVaultWindow(): number {
    const windowCount = Math.min(
      Math.floor(this.library.length / VAULT_WINDOW_SIZE),
      Math.max(0, this.myLife - LIFE_KEPT_FROM_THE_VAULT),
    );
    const missing = this.oracleLinePiecesMissing();
    const wanted = missing.length ? missing : COUNTERSPELLS;
    for (let i = 0; i < windowCount; i++) {
      const start = i * VAULT_WINDOW_SIZE;
      const window = this.library.slice(start, start + VAULT_WINDOW_SIZE);
      if (window.some((card) => wanted.includes(card.name))) return i;
    }
    return 0;
  }

  /** Intuition for three cards that each win with what we hold; the opponent gives us the slowest, Doomsday (its pile
   *  takes the other two back from the graveyard). */
  override intuitionPile(): { searched: CardDef[]; toHand: CardDef | null } {
    const missing = this.oracleLinePiecesMissing();
    const names = !missing.includes(THASSAS_ORACLE)
      ? [...LIBRARY_EXILERS, DOOMSDAY]
      : missing.length === 1
        ? [THASSAS_ORACLE, REANIMATE, DOOMSDAY]
        : [DEMONIC_TUTOR, 'Grim Tutor', DOOMSDAY];
    const searched = cardsNamed(names, this.library);
    if (!missing.length || searched.length < names.length)
      return super.intuitionPile();
    for (const card of searched) this.takeCard(card, 'library');
    return { searched, toHand: searched[searched.length - 1] };
  }

  override discardValue(card: CardDef): number {
    return WIN_PIECES_CAST_BY_THE_LINES.includes(card.name)
      ? COMBO_PIECE_DISCARD_VALUE
      : super.discardValue(card);
  }

  /** The pile the winning line planned (its 'pile' choices), else the one that wins next turn. */
  override doomsdayPile(candidates: CardDef[]): CardDef[] {
    const names = this.takePlannedPile() ??
      this.plannedDoomsdayPile ??
      pileNamesForNextTurn(this) ?? [THASSAS_ORACLE];
    const pile = pileCards(names, candidates, (card) => this.fillerValue(card));
    this.doomsdayPileInOrder = pile;
    this.namesThePileNeeds = names;
    return pile;
  }

  private takePlannedPile(): string[] | null {
    const planned = this.plannedChoices?.filter(
      (choice) => choice.kind === 'pile',
    );
    if (!planned?.length) return null;
    this.plannedChoices = this.plannedChoices!.filter(
      (choice) => choice.kind !== 'pile',
    );
    return planned.map((choice) => choice.card);
  }

  /** Counterspells fill the pile first; never a land a fetch land could find. */
  private fillerValue(card: CardDef): number {
    if (card.land !== null) return 0;
    return COUNTERSPELLS.includes(card.name)
      ? PILE_CARD_VALUE - COUNTERSPELLS.indexOf(card.name)
      : this.cardValue(card);
  }

  /** Scion with a pile in the library: the card the pile doesn't need goes (the top one when it needs neither). */
  override cardToPutInGraveyardWithScion(
    topTwoCards: [CardDef, CardDef],
  ): CardDef {
    if (!this.isDoomsdayPileInLibrary())
      return super.cardToPutInGraveyardWithScion(topTwoCards);
    const [topCard, secondCard] = topTwoCards;
    return this.isNeededFromThePile(topCard) &&
      !this.isNeededFromThePile(secondCard)
      ? secondCard
      : topCard;
  }

  /** With a pile in the library only the draws that leave it alone are worth a recast (Opt would scry a card away). */
  override galeRecastValue(card: CardDef): number {
    const isUnsafeDraw =
      this.isDoomsdayPileInLibrary() &&
      DRAW_SPELLS.includes(card.name) &&
      !SAFE_DRAW_SPELLS.includes(card.name);
    return isUnsafeDraw ? 0 : super.galeRecastValue(card);
  }

  override ownPermanentToReturnWithHullbreaker(): Permanent | null {
    return this.isHullbreakerLoopActive ? rockToReturnInTheLoop(this) : null;
  }

  // ================================================================ what to do
  override extraCandidates(): Candidate[] {
    return [
      ...doomsdayCandidates(this),
      ...hullbreakerLoopCandidates(this),
      ...this.transmuteCandidates(),
    ];
  }

  /** Muddle the Mixture transmuted: Tainted Pact, or Demonic Tutor for Oracle. */
  private transmuteCandidates(): Candidate[] {
    const muddle = this.hand.find((card) => card.name === MUDDLE_THE_MIXTURE);
    if (
      !muddle ||
      !this.oracleLinePiecesMissing().length ||
      this.isDoomsdayPileInLibrary()
    )
      return [];
    return [
      {
        score: TRANSMUTE_SCORE,
        cost: TRANSMUTE_COST,
        isInstantOrSorcery: false,
        isPaidInItsAction: true,
        action: () => this.transmute(muddle),
      },
    ];
  }

  override opponentsEndStepCandidates(): Candidate[] {
    return doomsdayEndStepCandidates(this);
  }
}
