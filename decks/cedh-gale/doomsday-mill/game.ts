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
import { BASE_HOLD, DRAW_SPELLS } from '../shared/cards';
import {
  DOOMSDAY,
  SAFE_DRAW_SPELLS,
  THOUGHT_SCOUR,
  cardsNamed,
  pileNeed,
} from './doomsday-pile';
import {
  doomsdayCandidates,
  doomsdayEndStepCandidates,
  pilePlanFor,
} from './doomsday-line';
import {
  HULLBREAKER_HORROR,
  hullbreakerLoopCandidates,
  rockToReturnInTheLoop,
} from './hullbreaker-loop';

/** The win pieces are cast by the lines above, never as ordinary cards. */
const WIN_PIECES_CAST_BY_THE_LINES = [DOOMSDAY, HULLBREAKER_HORROR];
const COMBO_PIECE_DISCARD_VALUE = 500;
const HOLD: ReadonlySet<string> = new Set([
  ...BASE_HOLD,
  ...WIN_PIECES_CAST_BY_THE_LINES,
]);
/** These shuffle or reorder the pile, or put it in the graveyard. */
const RUINS_THE_PILE = [
  ...DRAW_SPELLS.filter((name) => !SAFE_DRAW_SPELLS.includes(name)),
  'Timetwister',
  'Fact or Fiction',
  'Gifts Ungiven',
  'Intuition',
  'Imperial Seal',
  'Mystical Tutor',
  'Personal Tutor',
  "Lim-Dûl's Vault",
  'Merchant Scroll',
];
const HOLD_WITH_A_PILE: ReadonlySet<string> = new Set([
  ...HOLD,
  ...RUINS_THE_PILE,
]);

export class GaleDoomsdayMillGame extends CedhGaleGame {
  override holdNames = HOLD;
  /** The pile the Doomsday line chose, while its card resolves (doomsdayPile reads it). */
  plannedDoomsdayPile: string[] | null = null;
  /** Doomsday resolved: the library is the pile (until it is used up). */
  private hasDoomsdayResolved = false;
  /** The Hullbreaker loop is being played (hullbreaker-loop.ts): its trigger returns our rocks. */
  isHullbreakerLoopActive = false;

  isDoomsdayPileInLibrary(): boolean {
    return this.hasDoomsdayResolved && this.library.length > 0;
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

  override discardValue(card: CardDef): number {
    return WIN_PIECES_CAST_BY_THE_LINES.includes(card.name)
      ? COMBO_PIECE_DISCARD_VALUE
      : super.discardValue(card);
  }

  /** The pile the line planned (filled up to five by the engine when short). */
  override doomsdayPile(candidates: CardDef[]): CardDef[] {
    this.hasDoomsdayResolved = true;
    this.holdNames = HOLD_WITH_A_PILE;
    return this.plannedDoomsdayPile
      ? cardsNamed(this.plannedDoomsdayPile, candidates)
      : cardsNamed(pilePlanFor(this)?.pile ?? [], candidates);
  }

  /** Scion with a pile in the library: the card the pile needs least goes (a filler, else the later draw). */
  override cardToPutInGraveyardWithScion(
    topTwoCards: [CardDef, CardDef],
  ): CardDef {
    if (!this.isDoomsdayPileInLibrary())
      return super.cardToPutInGraveyardWithScion(topTwoCards);
    const [topCard, secondCard] = topTwoCards;
    return pileNeed(topCard.name) <= pileNeed(secondCard.name)
      ? topCard
      : secondCard;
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
