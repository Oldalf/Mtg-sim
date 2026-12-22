/**
 * The base game of the five cEDH Gale decks (Gale, Waterdeep Prodigy + Scion of Halaster). The Thassa's Oracle win
 * (Demonic Consultation / Tainted Pact), its pod answers and the tutor choices come from the engine's
 * OracleComboDeckGame; this class adds what the Gale decks choose the same way:
 *   - which card Gale's cast trigger recasts from the graveyard (instantOrSorceryToCastFromGraveyard),
 *   - which card Scion of Halaster puts in the graveyard (the engine's rule asks discardValue),
 *   - which tutor target to fetch, and the shared mulligan and settings.
 * candidates.ts holds what the AI may do now (the win line, Gale, protection). A deck extends this class and adds its
 * own plan (a reanimation, a mill) through `extraCandidates`.
 */
import { CardDef } from '../../../engine/cards/cards';
import { RITUALS } from '../../../engine/cards/card-facts';
import { Candidate } from '../../../engine/game/game-types';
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
import { GALE_MULLIGAN } from './mulligan';

/** What Gale's recast is worth (higher first), 0 = never recast it. */
const RECAST_SECOND_TRY_AT_EXILER = 100;
const RECAST_TUTOR_FOR_MISSING_PIECE = 90;
const RECAST_RITUAL = 60;
const RECAST_DRAW_SPELL = 50;

export abstract class CedhGaleGame extends OracleComboDeckGame {
  override colors = ['U', 'B'];
  readonly values: Record<string, number> = BASE_VALUE;
  readonly counterspellNames: readonly string[] = COUNTERSPELLS;
  /** Cards never cast in a goldfish game; a deck replaces it with its own set. */
  readonly holdNames: ReadonlySet<string> = BASE_HOLD;
  /** The deck's mulligan rule; a deck replaces it. */
  readonly keepRule: MulliganRule = GALE_MULLIGAN;

  override mulliganRule(): MulliganRule | null {
    return this.config.smart_mulligan ? this.keepRule : null;
  }

  isGaleOut(): boolean {
    return this.isOnBattlefield(GALE);
  }

  /** May a win go now? In a pod it is held until a counterspell can back it, or from go_unprotected_turn on (not
   *  when the opponents can't cast spells). */
  isWinAllowedNow(): boolean {
    if (!this.isPodGame() || this.areOpponentsLockedOutOfSpells()) return true;
    return (
      this.counterspellsWeCanCast().length > 0 ||
      this.turn >= (this.config.go_unprotected_turn as number)
    );
  }

  // ================================================================ the win line
  /** The pieces the Oracle line misses: Oracle, the exiler (either one). */
  oracleLinePiecesMissing(): string[] {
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
    const findable = (names: string[]) =>
      names
        .map((name) => candidates.find((card) => card.name === name))
        .find((card) => card !== undefined);
    const missingPiece = findable(this.oracleLinePiecesMissing());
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
  /** How much Gale recasting this card (from the graveyard, now) is worth. Counterspells are never recast: there is
   *  nothing to counter while the trigger resolves. */
  galeRecastValue(card: CardDef): number {
    if (this.counterspellNames.includes(card.name)) return 0;
    if (LIBRARY_EXILERS.includes(card.name))
      return this.hasOracle() ? RECAST_SECOND_TRY_AT_EXILER : 0;
    if (TUTORS.includes(card.name))
      return this.oracleLinePiecesMissing().length > 0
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
    return value;
  }

  /** The deck's own candidates (a reanimation, a mill), added to the shared ones. */
  extraCandidates(): Candidate[] {
    return [];
  }
}
