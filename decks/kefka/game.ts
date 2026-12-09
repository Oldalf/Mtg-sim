/**
 * Kefka, Court Mage's deck (cEDH, a friend's, pod-only): its choices. The win, combat, values and the planner's score
 * come from the engine's CreatureDeckGame; the rules of its cards are the engine's (Kefka: engine/card-rules/
 * discard-draws.ts, Thassa's Oracle, Demonic Consultation and Tainted Pact: engine/card-rules/library-combo.ts).
 *
 * Files: cards.ts (names, values), game.ts (this file), candidates.ts (what the AI may do now).
 *
 * How the deck wins: Demonic Consultation or Tainted Pact exiles the library, then Thassa's Oracle wins the game
 * (cast in that order, with the mana for both). The tutors fetch the missing piece first, protection second.
 */
import {
  COMBO_PIECES,
  COUNTERSPELLS,
  LIBRARY_EXILERS,
  THASSAS_ORACLE,
  VALUE,
} from './cards';
import { buildCandidates } from './candidates';
import { CardDef } from '../../engine/cards/cards';
import { Candidate, WinAttempt } from '../../engine/game/game-types';
import { CreatureDeckGame } from '../../engine/game/creature-deck';
import { Answer } from '../../engine/game/answers';
import { firstMax } from '../../engine/util/lists';

export class KefkaGame extends CreatureDeckGame {
  override colors = ['U', 'B', 'R'];
  readonly values = VALUE;

  // ================================================================ the combo
  /** The spell of the combo that exiles the library, in hand (the cheaper first), or null. */
  libraryExilerInHand(): CardDef | null {
    for (const name of LIBRARY_EXILERS) {
      const card = this.hand.find((otherCard) => otherCard.name === name);
      if (card) return card;
    }
    return null;
  }

  oracleInHand(): CardDef | null {
    return this.hand.find((card) => card.name === THASSAS_ORACLE) ?? null;
  }

  /** The counterspells in hand we can pay for now: the backup of a win attempt. */
  counterspellsWeCanCast(): CardDef[] {
    return this.hand.filter((card) => {
      const answer = this.answer(card);
      return (
        answer?.kind === 'counter' && this.canPay(this.answerCost(card), true)
      );
    });
  }

  /** The cards in the hand of opponent `slot`: a pod only (a goldfish opponent never answers). */
  opponentHandSize(slot: number): number {
    return this.arena ? this.arena.handSize(this, slot) : 0;
  }

  /** In a pod: go for the combo when a counterspell backs it up, or when no opponent holds more than one card (a
   *  Kefka trigger has stripped their hands). A goldfish game always goes. */
  isSafeToGoForTheCombo(): boolean {
    if (!this.arena) return true;
    if (this.counterspellsWeCanCast().length > 0) return true;
    for (let slot = 0; slot < this.life.length; slot++)
      if (this.isOpponentAlive(slot) && this.opponentHandSize(slot) > 1)
        return false;
    return true;
  }

  // ================================================================ choices
  /** The combo pieces are never discarded (Kefka makes us discard). */
  override discardValue(card: CardDef): number {
    return COMBO_PIECES.includes(card.name)
      ? 500
      : COUNTERSPELLS.includes(card.name)
        ? 70
        : this.cardValue(card);
  }

  /** The missing piece of the combo first (Thassa's Oracle, then the cheaper exiler), protection second (a counterspell
   *  when we hold none), else the card we want most. */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    const candidates = this.library.filter(allowed);
    const findable = (names: string[]) =>
      names
        .map((name) => candidates.find((card) => card.name === name))
        .find((card) => card !== undefined);
    const hasOracle =
      this.oracleInHand() || this.isOnBattlefield(THASSAS_ORACLE);
    const missingPiece = !hasOracle
      ? findable([THASSAS_ORACLE])
      : !this.libraryExilerInHand()
        ? findable(LIBRARY_EXILERS)
        : undefined;
    if (missingPiece) return missingPiece;
    if (!this.hand.some((card) => COUNTERSPELLS.includes(card.name))) {
      const protection = findable(COUNTERSPELLS);
      if (protection) return protection;
    }
    // (the other piece when the first is out of reach of this search)
    const anyPiece = findable(COMBO_PIECES);
    if (anyPiece && !this.hand.some((card) => card === anyPiece))
      return anyPiece;
    return candidates.length
      ? firstMax(candidates, (card) => this.cardValue(card))
      : super.tutorTarget(allowed, toTop, spent, rampOk);
  }

  // ================================================================ the win
  /** Thassa's Oracle wins the game outright (a pod: every other player is beaten with it). */
  override hasWon(): boolean {
    return this.wonTheGameBy !== null || super.hasWon();
  }

  /** A pod: the others answer the win by countering Thassa's Oracle (removing it in response does nothing: the trigger
   *  is on the stack). Our backup: the counterspells we can still cast. */
  override winAttempt(): WinAttempt | null {
    if (this.wonTheGameBy !== 'Oracle') return null;
    return {
      spells: [THASSAS_ORACLE],
      perms: [],
      backup: this.counterspellsWeCanCast().length,
    };
  }

  /** The win was stopped: a countered Oracle never entered. Our library is gone: we lose at our next draw. */
  override podLose(name: string, how: string, answer?: Answer): void {
    const oracle = this.findPermanent(THASSAS_ORACLE);
    if (name === THASSAS_ORACLE && oracle) {
      this.podRemove(oracle, 'destroy');
      return;
    }
    super.podLose(name, how, answer);
  }

  /** How close the others think we are: both pieces in hand is a win next, one piece is a threat. */
  override podClose(): number {
    const pieces =
      (this.oracleInHand() ? 1 : 0) + (this.libraryExilerInHand() ? 1 : 0);
    return Math.min(1, Math.max(super.podClose(), 0.4 * pieces));
  }

  // ================================================================ the planner and the pod
  candidates(main2: boolean): Candidate[] {
    return buildCandidates(this, main2);
  }
}
