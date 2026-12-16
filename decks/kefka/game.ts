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
  BRAIN_FREEZE,
  KEFKA,
  BREACH_LOOP_PIECES,
  LIBRARY_EXILERS,
  REANIMATE,
  THASSAS_ORACLE,
  VALUE,
} from './cards';
import { buildCandidates } from './candidates';
import { CardDef } from '../../engine/cards/cards';
import { Candidate, Permanent, WinAttempt } from '../../engine/game/game-types';
import { CreatureDeckGame } from '../../engine/game/creature-deck';
import { Answer } from '../../engine/game/answers';
import { firstMax } from '../../engine/util/lists';
import { UNDERWORLD_BREACH } from '../../engine/game/alternative-casts';

/** A combo piece's value when we choose a card to discard: kept over any other card. */
const COMBO_PIECE_DISCARD_VALUE = 500;

/** The planner's score for each piece of the combo held: above a creature on the battlefield (6 a power). */
const COMBO_PIECE_HELD_VALUE = 60;

export class KefkaGame extends CreatureDeckGame {
  override colors = ['U', 'B', 'R'];
  readonly values = VALUE;
  override readonly podComboPieces = [...COMBO_PIECES, ...BREACH_LOOP_PIECES];
  /** How the winning Thassa's Oracle entered: cast from hand, Reanimate, or escaped with Underworld Breach. A pod
   *  counters that spell (winAttempt). */
  oracleCameBy: 'cast' | 'reanimate' | 'escape' = 'cast';
  /** The Breach loop is being played and goes for Thassa's Oracle (breach-loop.ts): Brain Freeze mills us first. */
  breachLoopMillsUs = false;
  /** The Breach loop milled the opponents out (a pod counters Brain Freeze then). */
  hasMilledOpponentsOut = false;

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

  /** Reanimate in hand while Thassa's Oracle is in our graveyard: Reanimate stands in for casting it. */
  reanimateForOracle(): CardDef | null {
    if (!this.graveyard.some((card) => card.name === THASSAS_ORACLE))
      return null;
    return this.hand.find((card) => card.name === REANIMATE) ?? null;
  }

  /** Underworld Breach in hand or out: a card in our graveyard can still be cast (escape). */
  hasBreach(): boolean {
    return (
      this.isOnBattlefield(UNDERWORLD_BREACH) ||
      this.hand.some((card) => card.name === UNDERWORLD_BREACH)
    );
  }

  /** Thassa's Oracle in hand or on the battlefield, or in the graveyard with Reanimate or Underworld Breach for it. */
  hasOracle(): boolean {
    const isOracleInGraveyard = this.graveyard.some(
      (card) => card.name === THASSAS_ORACLE,
    );
    return (
      !!this.oracleInHand() ||
      this.isOnBattlefield(THASSAS_ORACLE) ||
      !!this.reanimateForOracle() ||
      (isOracleInGraveyard && this.hasBreach())
    );
  }

  /** The pieces of the Breach loop we don't have where the loop can use them (hand, battlefield, graveyard). */
  breachLoopPiecesMissing(): string[] {
    return BREACH_LOOP_PIECES.filter(
      (name) =>
        !this.hand.some((card) => card.name === name) &&
        !this.isOnBattlefield(name) &&
        !(
          name !== UNDERWORLD_BREACH &&
          this.graveyard.some((card) => card.name === name)
        ),
    );
  }

  isComboPieceMissing(): boolean {
    return !this.hasOracle() || !this.libraryExilerInHand();
  }

  /** The counterspells in hand we can pay for now: the backup of a win attempt. */
  counterspellsWeCanCast(): CardDef[] {
    return this.hand.filter((card) => {
      const answer = this.answer(card);
      return answer?.kind === 'counter' && this.canCastAnswer(card);
    });
  }

  // ================================================================ choices
  /** Kefka is not blinked (Displacer Kitten) when his "each player discards" would take a combo piece of ours: the
   *  hand holds nothing else (Thassa's Oracle while Tainted Pact is cast). */
  override blinkValue(permanent: Permanent): number {
    const wouldDiscardAComboPiece =
      this.hand.length > 0 &&
      this.hand.every(
        (card) => this.discardValue(card) >= COMBO_PIECE_DISCARD_VALUE,
      );
    if (permanent.card.name === KEFKA && wouldDiscardAComboPiece) return -1;
    return super.blinkValue(permanent);
  }

  /** The combo pieces (and Reanimate for a binned Oracle) are never discarded (Kefka makes us discard). */
  override discardValue(card: CardDef): number {
    const isKeptForTheCombo =
      (card.name === REANIMATE && !!this.reanimateForOracle()) ||
      BREACH_LOOP_PIECES.includes(card.name);
    return COMBO_PIECES.includes(card.name) || isKeptForTheCombo
      ? COMBO_PIECE_DISCARD_VALUE
      : COUNTERSPELLS.includes(card.name)
        ? 70
        : this.cardValue(card);
  }

  /** Reanimate takes Thassa's Oracle back above any other creature (it is only cast for it with the library gone:
   *  candidates.ts). */
  override reanimationValue(card: CardDef): number {
    return card.name === THASSAS_ORACLE ? 1000 : super.reanimationValue(card);
  }

  /** Brain Freeze mills us while the Breach loop goes for Thassa's Oracle (it is still in our library, hand or
   *  graveyard), else the opponents. */
  override brainFreezeTarget(): 'us' | number {
    const isOracleReachable = [this.library, this.hand, this.graveyard].some(
      (zone) => zone.some((card) => card.name === THASSAS_ORACLE),
    );
    return this.breachLoopMillsUs &&
      this.library.length > 0 &&
      isOracleReachable
      ? 'us'
      : super.brainFreezeTarget();
  }

  /** Escape never exiles the Breach loop's pieces or Thassa's Oracle; otherwise the cards we want least. */
  override cardsToExileForEscape(
    card: CardDef,
    count: number,
  ): CardDef[] | null {
    const isKept = (other: CardDef) =>
      other === card ||
      other.name === THASSAS_ORACLE ||
      BREACH_LOOP_PIECES.includes(other.name);
    const others = this.graveyard.filter((other) => !isKept(other));
    if (others.length < count) return null;
    return others
      .sort((first, second) => this.cardValue(first) - this.cardValue(second))
      .slice(0, count);
  }

  /** Gifts Ungiven: the opponent bins the two cards that hurt us most (the combo pieces first), so Thassa's Oracle is
   *  one of the four only with Underworld Breach to escape it; the rest are the cards tutorTarget wants. */
  override giftsUngivenPile(): { searched: CardDef[]; toGraveyard: CardDef[] } {
    const searched: CardDef[] = [];
    for (let i = 0; i < 4; i++) {
      const pickedNames = new Set(searched.map((card) => card.name));
      const isOracleSafeToBin = this.hasBreach();
      const target = this.tutorTarget(
        (card) =>
          (isOracleSafeToBin || card.name !== THASSAS_ORACLE) &&
          !pickedNames.has(card.name),
        false,
      );
      if (target === null) break;
      searched.push(target);
      this.takeCard(target, 'library');
    }
    const toGraveyard = searched
      .slice()
      .sort(
        (first, second) => this.discardValue(second) - this.discardValue(first),
      )
      .slice(0, 2);
    return { searched, toGraveyard };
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
    // (when this search can't find Thassa's Oracle, the exiler is the missing piece it can find)
    const oracleLinePiece =
      (!this.hasOracle() ? findable([THASSAS_ORACLE]) : undefined) ??
      (!this.libraryExilerInHand() ? findable(LIBRARY_EXILERS) : undefined);
    // the Breach loop's last missing piece comes first when the Oracle line misses more
    const breachMissing = this.breachLoopPiecesMissing();
    const oracleLineMissing =
      (this.hasOracle() ? 0 : 1) + (this.libraryExilerInHand() ? 0 : 1);
    const breachLinePiece =
      breachMissing.length === 1 && oracleLineMissing > 1
        ? findable(breachMissing)
        : undefined;
    const missingPiece = breachLinePiece ?? oracleLinePiece;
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
  /** Thassa's Oracle wins the game outright (a pod: every other player is beaten with it); so does milling every
   *  opponent out (the Breach loop's Brain Freeze). */
  override hasWon(): boolean {
    return (
      this.wonTheGameBy !== null || this.hasMilledOpponentsOut || super.hasWon()
    );
  }

  /** A pod: the others answer the win by countering the spell that brought Thassa's Oracle in (removing it in response
   *  does nothing: the trigger is on the stack), or the last Brain Freeze of a mill. Our backup: the counterspells we
   *  can still cast (none after Lion's Eye Diamond discarded our hand). */
  override winAttempt(): WinAttempt | null {
    if (this.hasMilledOpponentsOut)
      return {
        spells: [BRAIN_FREEZE],
        perms: [],
        backup: this.counterspellsWeCanCast().length,
      };
    if (this.wonTheGameBy !== 'Oracle') return null;
    return {
      spells: [this.oracleCameBy === 'reanimate' ? REANIMATE : THASSAS_ORACLE],
      perms: [],
      backup: this.counterspellsWeCanCast().length,
    };
  }

  /** The win was stopped: a countered Oracle (or Reanimate) never entered. Our library is gone: we lose at our next
   *  draw. */
  override podLose(name: string, how: string, answer?: Answer): void {
    const oracle = this.findPermanent(THASSAS_ORACLE);
    if ((name === THASSAS_ORACLE || name === REANIMATE) && oracle) {
      this.podRemove(oracle, 'destroy');
      return;
    }
    super.podLose(name, how, answer);
  }

  override podWinStopped(): void {
    super.podWinStopped();
    this.hasMilledOpponentsOut = false;
  }

  /** How close the others think we are: both pieces in hand is a win next, one piece is a threat. */
  override podClose(): number {
    const pieces =
      (this.oracleInHand() ? 1 : 0) + (this.libraryExilerInHand() ? 1 : 0);
    return Math.min(1, Math.max(super.podClose(), 0.4 * pieces));
  }

  // ================================================================ the planner and the pod
  /** The board's score, plus the combo pieces held: one is worth a tutor spent, both are a win next turn. */
  override positionValue(): number {
    let value = super.positionValue();
    if (this.hasOracle()) value += COMBO_PIECE_HELD_VALUE;
    if (this.libraryExilerInHand()) value += COMBO_PIECE_HELD_VALUE;
    return value;
  }

  candidates(main2: boolean): Candidate[] {
    return buildCandidates(this, main2);
  }
}
