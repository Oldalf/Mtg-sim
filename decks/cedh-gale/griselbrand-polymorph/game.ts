/**
 * Gale + Scion of Halaster, Griselbrand / Polymorph build (primer: PRIMER.txt). The shared base game
 * (../shared/game.ts) plays the Thassa's Oracle line; this deck adds how Griselbrand comes in (lines.ts) and the choices
 * around it: what Polymorph gives up, what goes on top of the library, what Entomb and Scion bin, what the tutors fetch,
 * how often Griselbrand draws. Files: cards.ts, lines.ts, mulligan.ts, config.ts.
 */
import { CardDef } from '../../../engine/cards/cards';
import { GRISELBRAND_LIFE_COST } from '../../../engine/card-rules/black-creatures';
import { Candidate } from '../../../engine/game/game-types';
import { Permanent } from '../../../engine/game/game-types';
import { firstMax, firstMin } from '../../../engine/util/lists';
import { TUTORS } from '../shared/cards';
import { CedhGaleGame } from '../shared/game';
import {
  ANIMATE_DEAD,
  ENTOMB,
  GRISELBRAND,
  HOLD,
  NECROMANCY,
  POLYMORPH,
  PROTEUS_STAFF,
  REANIMATE,
  SHOW_AND_TELL,
  VALUE,
} from './cards';
import { griselbrandCandidates } from './lines';
import { GRISELBRAND_MULLIGAN } from './mulligan';

/** Griselbrand stops drawing when the next seven would leave less life than this (a Consultation, attackers). */
const LIFE_KEPT_AFTER_DRAWING = 5;
/** A reanimation spell's value in a tutor when the rest of its line is there. */
const REANIMATION_SPELL_WANTED = [REANIMATE, ANIMATE_DEAD, NECROMANCY];
/** Spells that discard the hand: never recast by Gale while we hold cards (the line's spell would go). */
const WHEELS = ['Windfall', 'Timetwister'];
const GALE_RECAST_CHEAT_SPELL = 95;
const REANIMATION_VALUE_GRISELBRAND = 2000;
const REANIMATION_VALUE_GRISELBRAND_WHEN_EXILER_HELD = 500;

export class GaleGriselbrandPolymorphGame extends CedhGaleGame {
  override readonly values = VALUE;
  override readonly holdNames = HOLD;
  override readonly keepRule = GRISELBRAND_MULLIGAN;

  // ================================================================ where Griselbrand is
  isInGraveyard(name: string): boolean {
    return this.graveyard.some((card) => card.name === name);
  }
  isInLibrary(name: string): boolean {
    return this.library.some((card) => card.name === name);
  }
  isInHand(name: string): boolean {
    return this.hand.some((card) => card.name === name);
  }
  /** Polymorph and Proteus Staff reveal until a creature card: is it Griselbrand? */
  isGriselbrandNextCreatureInLibrary(): boolean {
    return this.library.find((card) => card.isCreature)?.name === GRISELBRAND;
  }
  isGriselbrandOutOrBinned(): boolean {
    return this.isOnBattlefield(GRISELBRAND) || this.isInGraveyard(GRISELBRAND);
  }

  // ================================================================ the plan
  override extraCandidates(): Candidate[] {
    return griselbrandCandidates(this);
  }

  override opponentsEndStepCandidates(): Candidate[] {
    return griselbrandCandidates(this);
  }

  /** One payment at a time while a piece of the win is missing and the life lasts: the line draws again until this
   *  says 0. */
  override timesToPayLifeForGriselbrand(): number {
    const isLifeEnough =
      this.myLife - GRISELBRAND_LIFE_COST >= LIFE_KEPT_AFTER_DRAWING;
    const isLibraryEnough = this.library.length > 2 * 7;
    return this.oracleLinePiecesMissing().length > 0 &&
      !this.areTutorsInHandEnoughForTheWin() &&
      isLifeEnough &&
      isLibraryEnough
      ? 1
      : 0;
  }

  /** Tutors we can cast now cover the missing pieces (Oracle, an exiler): they are cast first, life is kept. */
  private areTutorsInHandEnoughForTheWin(): boolean {
    const piecesNeeded =
      (this.hasOracle() ? 0 : 1) + (this.libraryExilerInHand() ? 0 : 1);
    const tutorsWeCanCast = this.hand.filter(
      (card) =>
        TUTORS.includes(card.name) &&
        card.isInstantOrSorcery &&
        this.canPay(this.effectiveCost(card), true),
    );
    return tutorsWeCanCast.length >= piecesNeeded;
  }

  // ================================================================ Polymorph and the top of the library
  /** Polymorph gives up a Faerie token first, then the creature we want least; never a commander or Griselbrand. */
  override creatureToPolymorph(): Permanent | null {
    const targets = this.creatures().filter(
      (creature) =>
        !this.commanderNames.includes(creature.card.name) &&
        creature.card.name !== GRISELBRAND,
    );
    if (!targets.length) return null;
    const tokens = targets.filter((creature) => creature.token);
    return firstMin(tokens.length ? tokens : targets, (creature) =>
      this.battlefieldValue(creature.card),
    );
  }

  /** Griselbrand on top for the reveal, the rest as usual. */
  override orderTopCardsOfLibrary(cards: CardDef[]): CardDef[] {
    const rest = super.orderTopCardsOfLibrary(
      cards.filter((card) => card.name !== GRISELBRAND),
    );
    const griselbrand = cards.filter((card) => card.name === GRISELBRAND);
    return [...griselbrand, ...rest];
  }

  /** Show and Tell puts Griselbrand in, else the usual pick. */
  override permanentCardToPutFromHand(cards: CardDef[]): CardDef | null {
    return (
      cards.find((card) => card.name === GRISELBRAND) ??
      super.permanentCardToPutFromHand(cards)
    );
  }

  // ================================================================ the graveyard
  /** Entomb (and any graveyard tutor) bins Griselbrand while he is in the library. */
  override cardToPutInGraveyard(candidates: CardDef[]): CardDef {
    return (
      candidates.find((card) => card.name === GRISELBRAND) ??
      super.cardToPutInGraveyard(candidates)
    );
  }

  /** Scion bins Griselbrand to reanimate him, unless Show and Tell is in hand: then he is the card we draw. */
  override cardToPutInGraveyardWithScion(
    topTwoCards: [CardDef, CardDef],
  ): CardDef {
    const griselbrand = topTwoCards.find((card) => card.name === GRISELBRAND);
    if (!griselbrand) return super.cardToPutInGraveyardWithScion(topTwoCards);
    const other = topTwoCards.find((card) => card !== griselbrand) as CardDef;
    return this.isInHand(SHOW_AND_TELL) ? other : griselbrand;
  }

  /** Griselbrand first; with an exiler in hand Thassa's Oracle (for a Reanimate on it) stays above him. */
  override reanimationValue(card: CardDef): number {
    if (card.name !== GRISELBRAND) return super.reanimationValue(card);
    return this.libraryExilerInHand()
      ? REANIMATION_VALUE_GRISELBRAND_WHEN_EXILER_HELD
      : REANIMATION_VALUE_GRISELBRAND;
  }

  // ================================================================ tutors and Gale
  /** What the tutor fetches while Griselbrand is not out: the missing part of a line, else the shared choice. */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    const wanted = this.library
      .filter(allowed)
      .map((card) => ({
        card,
        value: this.tutorValueForGriselbrand(card, toTop),
      }))
      .filter((option) => option.value > 0);
    if (!wanted.length) return super.tutorTarget(allowed, toTop, spent, rampOk);
    return firstMax(wanted, (option) => option.value).card;
  }

  private tutorValueForGriselbrand(card: CardDef, toTop: boolean): number {
    if (this.isOnBattlefield(GRISELBRAND)) return 0;
    const hasReanimationSpell = REANIMATION_SPELL_WANTED.some((name) =>
      this.isInHand(name),
    );
    const hasPolymorph =
      this.isInHand(POLYMORPH) || this.isOnBattlefield(PROTEUS_STAFF);
    const isGriselbrandBinned = this.isInGraveyard(GRISELBRAND);
    switch (card.name) {
      case GRISELBRAND:
        if (toTop) return hasPolymorph && this.creatureToPolymorph() ? 100 : 0;
        return this.isInHand(SHOW_AND_TELL) ? 100 : 0;
      case ENTOMB:
        return hasReanimationSpell && !isGriselbrandBinned ? 90 : 0;
      case REANIMATE:
        return isGriselbrandBinned || this.isInHand(ENTOMB) ? 85 : 0;
      case ANIMATE_DEAD:
        return isGriselbrandBinned || this.isInHand(ENTOMB) ? 80 : 0;
      case NECROMANCY:
        return isGriselbrandBinned || this.isInHand(ENTOMB) ? 75 : 0;
      case POLYMORPH:
        return this.isGriselbrandNextCreatureInLibrary() ? 70 : 0;
      case SHOW_AND_TELL:
        return this.isInHand(GRISELBRAND) ? 85 : 0;
      default:
        return 0;
    }
  }

  /** Gale recasts Polymorph, Show and Tell or a reanimation spell from the graveyard when it brings Griselbrand in
   *  now (the second try of the turn); the shared values for the rest. */
  override galeRecastValue(card: CardDef): number {
    if (WHEELS.includes(card.name) && this.hand.length > 1) return 0;
    if (this.isOnBattlefield(GRISELBRAND)) return super.galeRecastValue(card);
    const brings =
      (card.name === POLYMORPH &&
        !!this.creatureToPolymorph() &&
        this.isGriselbrandNextCreatureInLibrary()) ||
      (card.name === SHOW_AND_TELL && this.isInHand(GRISELBRAND)) ||
      (REANIMATION_SPELL_WANTED.includes(card.name) &&
        this.isInGraveyard(GRISELBRAND));
    return brings ? GALE_RECAST_CHEAT_SPELL : super.galeRecastValue(card);
  }
}
