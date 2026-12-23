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
import { CardDef } from '../../../engine/cards/cards';
import { Candidate, Permanent } from '../../../engine/game/game-types';
import {
  LIBRARY_EXILERS,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import { CedhGaleGame } from '../shared/game';
import { BASE_HOLD, COUNTERSPELLS, DRAW_SPELLS, TUTORS } from '../shared/cards';
import { DOOMSDAY } from '../shared/line-search';
import {
  doomsdayCandidates,
  doomsdayEndStepCandidates,
  pileCards,
  pileNamesForNextTurn,
} from './doomsday-line';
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
const HOLD: ReadonlySet<string> = new Set([
  ...BASE_HOLD,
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
const HOLD_WITH_A_PILE: ReadonlySet<string> = new Set([
  ...HOLD,
  ...RUINS_THE_PILE,
]);

export class GaleDoomsdayMillGame extends CedhGaleGame {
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
    this.holdNames = HOLD;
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
  /** The Oracle line's pieces: Oracle, and the exiler or Doomsday (the exiler first: three mana to win). */
  override oracleLinePiecesMissing(): string[] {
    const hasWinSpell =
      !!this.libraryExilerInHand() ||
      this.hand.some((card) => card.name === DOOMSDAY);
    return [
      ...(this.hasOracle() ? [] : [THASSAS_ORACLE]),
      ...(hasWinSpell ? [] : [...LIBRARY_EXILERS, DOOMSDAY]),
    ];
  }

  override cardValue(card: CardDef): number {
    return this.isNeededFromThePile(card)
      ? PILE_CARD_VALUE
      : super.cardValue(card);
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
    this.holdNames = HOLD_WITH_A_PILE;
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
    return [...doomsdayCandidates(this), ...hullbreakerLoopCandidates(this)];
  }

  override opponentsEndStepCandidates(): Candidate[] {
    return doomsdayEndStepCandidates(this);
  }
}
