/**
 * Gale + Scion of Halaster, fast reanimator (primer: PRIMER.txt). The shared base game (../shared/game.ts) plays the
 * Thassa's Oracle line and Gale's recasts; this class adds the reanimation plan (candidates.ts):
 *   1. Entomb, Buried Alive, Careful Study or Scion's self-mill puts Griselbrand in the graveyard,
 *   2. Reanimate, Animate Dead, Necromancy... (instant speed with Wizards of Thay / Valley Floodcaller) returns it,
 *   3. Griselbrand draws seven at a time until Thassa's Oracle, an exiler and protection are in hand,
 *   4. the shared win line casts them (Demonic Consultation or Tainted Pact, then Oracle).
 * Archon of Cruelty is the backup target (Persist cannot take the legendary Griselbrand).
 */
import './cards';
import { CardDef } from '../../../engine/cards/cards';
import { GRISELBRAND_LIFE_COST } from '../../../engine/card-rules/black-creatures';
import { MulliganRule } from '../../../engine/game/mulligan';
import { Candidate } from '../../../engine/game/game-types';
import { firstMax } from '../../../engine/util/lists';
import { CedhGaleGame } from '../shared/game';
import {
  ARCHON_OF_CRUELTY,
  GRAVEYARD_FILLERS,
  GRISELBRAND,
  LOOTING_FILLERS,
  PERSIST,
  PREFERRED_REANIMATION_SPELLS,
  REANIMATION_SPELL_NAMES,
} from './cards';
import { BASE_HOLD } from '../shared/cards';
import { SCION_REANIMATOR_MULLIGAN } from './mulligan';
import { buildReanimatorCandidates } from './candidates';

/** Cards the plan wants in the graveyard: the target and the backup. */
const RANKED_TARGETS = [GRISELBRAND, ARCHON_OF_CRUELTY];
/** Draw only if 8 or more life is left after it (Bowmasters, the opponents' pings). */
const MIN_LIFE_TO_DRAW = GRISELBRAND_LIFE_COST + 8;
const TARGET_VALUE = 1000;
const BACKUP_TARGET_VALUE = 900;
const TARGET_DISCARD_VALUE = 0;
const BACKUP_DISCARD_VALUE = 5;
/** What the planner's position score gives for each step of the plan (one held combo piece is 60). */
const GRISELBRAND_OUT_VALUE = 150;
const GRISELBRAND_BINNED_VALUE = 70;
const REANIMATION_SPELL_WITH_BINNED_TARGET_VALUE = 50;

export class GaleScionReanimatorGame extends CedhGaleGame {
  override readonly keepRule: MulliganRule = SCION_REANIMATOR_MULLIGAN;
  /** The reanimation cards and creatures are only cast by this deck's own candidates. */
  override readonly holdNames: ReadonlySet<string> = new Set([
    ...BASE_HOLD,
    ...GRAVEYARD_FILLERS,
    ...LOOTING_FILLERS,
    ...REANIMATION_SPELL_NAMES,
    GRISELBRAND,
    ARCHON_OF_CRUELTY,
  ]);

  isOnBattlefieldOrInGraveyard(name: string): boolean {
    return (
      this.isOnBattlefield(name) ||
      this.graveyard.some((card) => card.name === name)
    );
  }

  // ================================================================ the targets
  /** Griselbrand first, then Archon: the creature a reanimation spell returns. */
  override reanimationValue(card: CardDef): number {
    if (card.name === GRISELBRAND) return TARGET_VALUE;
    if (card.name === ARCHON_OF_CRUELTY) return BACKUP_TARGET_VALUE;
    return super.reanimationValue(card);
  }

  /** Griselbrand and Archon are the cards to bin (from the hand with Careful Study, or by Scion), until Griselbrand
   *  is out. */
  override discardValue(card: CardDef): number {
    if (this.isOnBattlefield(GRISELBRAND)) return super.discardValue(card);
    if (card.name === GRISELBRAND) return TARGET_DISCARD_VALUE;
    if (card.name === ARCHON_OF_CRUELTY) return BACKUP_DISCARD_VALUE;
    return super.discardValue(card);
  }

  /** Entomb and Buried Alive: Griselbrand, else Archon, else the usual. */
  override cardToPutInGraveyard(candidates: CardDef[]): CardDef {
    return (
      this.bestTargetAmong(candidates) ?? super.cardToPutInGraveyard(candidates)
    );
  }

  /** Scion: the target if it is one of the top two cards (the other is drawn), else the card we'd rather discard. */
  override cardToPutInGraveyardWithScion(
    topTwoCards: [CardDef, CardDef],
  ): CardDef {
    return (
      this.bestTargetAmong(topTwoCards) ??
      super.cardToPutInGraveyardWithScion(topTwoCards)
    );
  }

  private bestTargetAmong(cards: CardDef[]): CardDef | null {
    const targets = cards.filter((card) => RANKED_TARGETS.includes(card.name));
    return targets.length
      ? firstMax(targets, (card) => this.reanimationValue(card))
      : null;
  }

  // ================================================================ the planner's score
  /** The shared score, plus the plan's progress: Griselbrand out, or binned with a reanimation spell to bring it back
   *  (without this the planner prefers Gale over a one-mana Entomb). */
  override positionValue(): number {
    let value = super.positionValue();
    if (this.isOnBattlefield(GRISELBRAND)) return value + GRISELBRAND_OUT_VALUE;
    if (!this.graveyard.some((card) => card.name === GRISELBRAND)) return value;
    value += GRISELBRAND_BINNED_VALUE;
    const hasReanimationSpell = this.hand.some((card) =>
      REANIMATION_SPELL_NAMES.includes(card.name),
    );
    return hasReanimationSpell
      ? value + REANIMATION_SPELL_WITH_BINNED_TARGET_VALUE
      : value;
  }

  // ================================================================ Griselbrand's draw
  /** Draw seven while the Oracle line lacks a piece, or (in a pod) it lacks protection and the life allows two more
   *  draws. One draw per call: the candidate (candidates.ts) repeats while this says so. */
  isGriselbrandDrawWanted(): boolean {
    if (this.myLife < MIN_LIFE_TO_DRAW) return false;
    if (this.oracleLinePiecesMissing().length > 0) return true;
    const isUnprotected =
      this.isPodGame() && this.counterspellsWeCanCast().length === 0;
    return isUnprotected && this.myLife > 3 * GRISELBRAND_LIFE_COST;
  }

  override timesToPayLifeForGriselbrand(): number {
    return this.isGriselbrandDrawWanted() ? 1 : 0;
  }

  // ================================================================ tutor targets
  /** The pieces of the reanimation still missing, the one to find first at the front: a way to bin Griselbrand (not
   *  needed once it is binned or in hand with Careful Study), then a reanimation spell. None once it is out. */
  reanimationPiecesMissing(): string[] {
    if (this.isOnBattlefield(GRISELBRAND)) return [];
    const isInHand = (names: string[]) =>
      this.hand.some((card) => names.includes(card.name));
    const needsBinning = !this.graveyard.some(
      (card) => card.name === GRISELBRAND,
    );
    const binningPieces = isInHand([GRISELBRAND])
      ? LOOTING_FILLERS
      : GRAVEYARD_FILLERS;
    const hasSpell = isInHand(
      REANIMATION_SPELL_NAMES.filter((name) => name !== PERSIST),
    );
    return [
      ...(needsBinning && !isInHand(binningPieces) ? binningPieces : []),
      ...(hasSpell ? [] : PREFERRED_REANIMATION_SPELLS),
    ];
  }

  /** The reanimation first (it finds the Oracle pieces through Griselbrand's draws), then the shared choice. */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    const wanted = this.reanimationPiecesMissing()
      .map((name) =>
        this.library.find((card) => card.name === name && allowed(card)),
      )
      .find((card) => card !== undefined);
    return wanted ?? super.tutorTarget(allowed, toTop, spent, rampOk);
  }

  override extraCandidates(): Candidate[] {
    return buildReanimatorCandidates(this);
  }

  override opponentsEndStepCandidates(): Candidate[] {
    return buildReanimatorCandidates(this, true);
  }
}
