/**
 * Gale + Haunted One, reanimator / Archaeomancer build (primer: ./PRIMER.txt). On top of the shared base game
 * (../shared/game.ts: the Thassa's Oracle line, Gale's recasts) it models:
 *   - Haunted One as the background: cast after Gale; Springleaf Drum taps Gale, so the Wizards get +2/+0 and undying
 *     (the engine's rule, GameCore.becameTapped), and Saw in Half on an undying Wizard tutors three times;
 *   - Culling the Weak sacrificing an undying creature (it comes back) or a token;
 *   - the reanimator part: Entomb puts Thassa's Oracle (or a creature that returns spells) in the graveyard, then
 *     Reanimate: the engine's Oracle line casts Demonic Consultation first, Reanimate then wins;
 *   - the Archaeomancer loop (./archaeomancer-loop.ts) that finishes with Brain Freeze.
 * Candidates: ./candidates.ts.
 */
import './cards';
import { CardDef } from '../../../engine/cards/cards';
import { Candidate, Permanent } from '../../../engine/game/game-types';
import { MulliganRule } from '../../../engine/game/mulligan';
import { THASSAS_ORACLE } from '../../../engine/game/oracle-combo-deck';
import { firstMax, firstMin } from '../../../engine/util/lists';
import { BASE_HOLD, BASE_VALUE } from '../shared/cards';
import { CedhGaleGame } from '../shared/game';
import { archaeomancersOnBattlefield } from './archaeomancer-loop';
import {
  ARCHAEOMANCER,
  BARAL,
  BRAIN_FREEZE,
  CULLING_THE_WEAK,
  DEFENSE_GRID,
  GRISELBRAND,
  HAUNTED_ONE,
  REANIMATION_SPELLS,
  REANIMATION_TARGETS,
  SORCERIES_THAT_BRING_ORACLE_BACK,
  SPELLS_THAT_BRING_ORACLE_BACK,
  SAW_IN_HALF,
  SPRINGLEAF_DRUM,
} from './card-names';
import { buildHauntedOneCandidates } from './candidates';
import { spellValueInHand } from './hand-values';
import { HAUNTED_ONE_MULLIGAN } from './mulligan';
import { takePileFromLibrary } from './search-piles';

const MOX_DIAMOND = 'Mox Diamond';
const TOXIC_DELUGE = 'Toxic Deluge';
const GALE_NAME = 'Gale, Waterdeep Prodigy';
/** Thassa's Oracle and Demonic Consultation. */
const ORACLE_LINE_MANA = 3;
const LIFE_KEPT_FROM_THE_VAULT = 10;
/** They answer a counterspell for one or two mana. */
const CHEAP_COUNTERSPELLS = [
  'Swan Song',
  "An Offer You Can't Refuse",
  'Flusterstorm',
  'Mental Misstep',
  'Mana Sculpt',
  'Mana Drain',
];
/** Tutors that put the card in hand (the loop fetches Brain Freeze with them). */
const TUTORS_TO_HAND = ['Demonic Tutor'];
/** Griselbrand costs 7 life to draw from: reanimate him only with at least this much life left. */
const LIFE_NEEDED_FOR_GRISELBRAND = 20;

/** The planner counts a noncreature card the same in hand and on the battlefield (DRAW_ENGINE_BONUS): what the Grid
 *  is worth once out, as the opponents' counterspells then cost {3} more on our turn. */
const DEFENSE_GRID_BONUS = 40;
const RETURN_SAW_VALUE = 1000;
const RETURN_CULLING_VALUE = 900;
const RETURN_BRAIN_FREEZE_VALUE = 800;
const TOKEN_SACRIFICE_VALUE = -100;
const UNDYING_SACRIFICE_VALUE = -50;
const ONLY_ARCHAEOMANCER_VALUE = 1000;
const ORACLE_FOR_THE_WIN_VALUE = 1000;
const TUTORED_CARD_ON_TOP_VALUE = 1000;

export class GaleHauntedReanimatorGame extends CedhGaleGame {
  override readonly values: Record<string, number> = {
    ...BASE_VALUE,
    [HAUNTED_ONE]: 50,
    [SPRINGLEAF_DRUM]: 68,
    [BARAL]: 60,
    'Wizards of Thay': 55,
    [DEFENSE_GRID]: 75,
    [ARCHAEOMANCER]: 45,
  };
  override readonly holdNames: ReadonlySet<string> = new Set([
    ...BASE_HOLD,
    ...REANIMATION_SPELLS,
    'Entomb',
    BRAIN_FREEZE,
    SAW_IN_HALF,
    CULLING_THE_WEAK,
  ]);
  override readonly keepRule: MulliganRule = HAUNTED_ONE_MULLIGAN;

  /** The Archaeomancer loop is being played: the spells it returns and the tutor it casts aim at Brain Freeze. */
  isPlayingArchaeomancerLoop = false;

  override extraCandidates(): Candidate[] {
    return buildHauntedOneCandidates(this);
  }

  // ================================================================ the cards in hand
  /** The planner's score keeps the plain values: with ours it would rather hold a tutor than cast it. */
  private isScoringPosition = false;

  override positionValue(): number {
    this.isScoringPosition = true;
    try {
      const defenseGridBonus = this.isOnBattlefield(DEFENSE_GRID)
        ? DEFENSE_GRID_BONUS
        : 0;
      return super.positionValue() + defenseGridBonus;
    } finally {
      this.isScoringPosition = false;
    }
  }

  override cardValue(card: CardDef): number {
    const plainValue = super.cardValue(card);
    if (this.isScoringPosition) return plainValue;
    if (this.isCardATutorPutOnTop(card)) return TUTORED_CARD_ON_TOP_VALUE;
    return spellValueInHand(this, card) ?? plainValue;
  }

  /** Mox Diamond without a land to discard is lost: it waits. */
  override battlefieldValue(card: CardDef): number {
    const isLostWithoutLand =
      card.name === MOX_DIAMOND &&
      this.hand.includes(card) &&
      !this.hand.some((other) => other.land !== null);
    return isLostWithoutLand ? 0 : super.battlefieldValue(card);
  }

  /** The card a tutor put on top of the library: a scry before we draw it must keep it there. */
  private cardTutoredToTop: CardDef | null = null;

  private isCardATutorPutOnTop(card: CardDef): boolean {
    return (
      card === this.cardTutoredToTop &&
      !this.hand.includes(card) &&
      !this.graveyard.includes(card)
    );
  }

  /** Thassa's Oracle blocks only when we would die: she wins the game otherwise. */
  override podDefence(): void {
    const oracles = this.hand.filter((card) => card.name === THASSAS_ORACLE);
    this.hand = this.hand.filter((card) => card.name !== THASSAS_ORACLE);
    super.podDefence();
    this.hand.push(...oracles);
    if (oracles.length && this.biggestAttackNextTurn() >= this.myLife)
      super.podDefence();
  }

  // ================================================================ when to go for the win
  /** The last turn we held a win back for its protection: never two turns in a row. */
  private lastTurnWaited = 0;

  /** The shared rule, but a win no counterspell backs waits one turn when the next turn's mana pays for one we hold. */
  override isWinAllowedNow(): boolean {
    if (!super.isWinAllowedNow()) return false;
    const mayWait =
      this.isPodGame() &&
      this.turn <= (this.config.wait_for_protection_until_turn as number) &&
      this.winCommittedOnTurn !== this.turn &&
      this.lastTurnWaited !== this.turn - 1 &&
      !this.areOpponentsLockedOutOfSpells() &&
      !this.isOnBattlefield(DEFENSE_GRID) &&
      this.counterspellsWeCanCast().length === 0;
    if (!mayWait || !this.isProtectionPaidForNextTurn()) return true;
    if (!this.inRollout) this.lastTurnWaited = this.turn;
    return false;
  }

  /** Would one more land pay for the win and the cheapest counterspell in hand? */
  private isProtectionPaidForNextTurn(): boolean {
    const holdsALand = this.hand.some((card) => card.land !== null);
    const manaNextTurn = this.openMana() + (holdsALand ? 1 : 0);
    return this.hand.some(
      (card) =>
        CHEAP_COUNTERSPELLS.includes(card.name) &&
        manaNextTurn >= ORACLE_LINE_MANA + card.manaValue,
    );
  }

  // ================================================================ the board
  isOnBattlefieldAsCreature(name: string): Permanent | null {
    return (
      this.creatures().find((creature) => creature.card.name === name) ?? null
    );
  }

  /** A creature that would come back from dying now: undying, with no +1/+1 counter (a token never returns). */
  isUndyingNow(creature: Permanent): boolean {
    return (
      !creature.token &&
      creature.counters <= 0 &&
      this.hasOwnKeyword(creature, 'undying')
    );
  }

  /** The Springleaf Drum's cost taps Gale first while Haunted One is out: her tap gives the Wizards undying. */
  override permanentToTapForCost(
    source: Permanent,
    candidates: Permanent[],
  ): Permanent {
    const gale = candidates.find(
      (creature) => creature.card.name === GALE_NAME,
    );
    return gale && this.isOnBattlefield(HAUNTED_ONE)
      ? gale
      : super.permanentToTapForCost(source, candidates);
  }

  /** Culling the Weak: a token copy goes first (the other Archaeomancer stays), then a creature that comes back. */
  override creatureToSacrificeForSpell(spell: CardDef): Permanent | null {
    if (this.plannedChoices) return super.creatureToSacrificeForSpell(spell);
    const creatures = this.creatures();
    if (!creatures.length) return null;
    const archaeomancerCount = archaeomancersOnBattlefield(this).length;
    return firstMin(creatures, (creature) => {
      if (creature.card.name === ARCHAEOMANCER && archaeomancerCount === 1)
        return ONLY_ARCHAEOMANCER_VALUE;
      if (creature.token && creature.card.name === ARCHAEOMANCER)
        return TOKEN_SACRIFICE_VALUE;
      if (this.isUndyingNow(creature)) return UNDYING_SACRIFICE_VALUE;
      return this.battlefieldValue(creature.card);
    });
  }

  /** Gale never recasts Toxic Deluge: it costs life and sweeps our own Wizards and Archaeomancer tokens. */
  override galeRecastValue(card: CardDef): number {
    return card.name === TOXIC_DELUGE ? 0 : super.galeRecastValue(card);
  }

  // ================================================================ the graveyard
  private hasArchaeomancerAccess(): boolean {
    return (
      archaeomancersOnBattlefield(this).length > 0 ||
      this.hand.some((card) => card.name === ARCHAEOMANCER)
    );
  }

  /** Archaeomancer and the Saw in Half loop: Saw first, then Culling the Weak, then Brain Freeze to finish. */
  override returnToHandValue(card: CardDef): number {
    const isInHand = (name: string) =>
      this.hand.some((held) => held.name === name);
    if (this.hasArchaeomancerAccess()) {
      if (card.name === SAW_IN_HALF && !isInHand(SAW_IN_HALF))
        return RETURN_SAW_VALUE;
      if (card.name === CULLING_THE_WEAK && !isInHand(CULLING_THE_WEAK))
        return RETURN_CULLING_VALUE;
      if (
        card.name === BRAIN_FREEZE &&
        this.isPlayingArchaeomancerLoop &&
        !isInHand(BRAIN_FREEZE)
      )
        return RETURN_BRAIN_FREEZE_VALUE;
    }
    return super.returnToHandValue(card);
  }

  /** The loop's tutor takes Brain Freeze. */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    if (this.isPlayingArchaeomancerLoop) {
      const brainFreeze = this.library.find(
        (card) => card.name === BRAIN_FREEZE && allowed(card),
      );
      if (brainFreeze) return brainFreeze;
    }
    const found = super.tutorTarget(allowed, toTop, spent, rampOk);
    if (toTop) this.cardTutoredToTop = found;
    return found;
  }

  /** Intuition: the opponent gives us the card we want least. */
  override intuitionPile(): { searched: CardDef[]; toHand: CardDef | null } {
    const searched = takePileFromLibrary(this, 3);
    const toHand = searched.length
      ? firstMin(searched, (card) => this.cardValue(card))
      : null;
    return { searched, toHand };
  }

  /** Gifts Ungiven: the opponent bins the two cards we want most. */
  override giftsUngivenPile(): {
    searched: CardDef[];
    toGraveyard: CardDef[];
  } {
    const searched = takePileFromLibrary(this, 4).sort(
      (first, second) => this.cardValue(second) - this.cardValue(first),
    );
    return { searched, toGraveyard: searched.slice(0, 2) };
  }

  /** Lim-Dûl's Vault: we stop at the first five cards with a piece we miss (looking further costs 1 life each). */
  override limDulsVaultWindow(): number {
    const missingPieces = this.oracleLinePiecesMissing();
    const position = this.library.findIndex((card) =>
      missingPieces.includes(card.name),
    );
    const window = Math.floor(Math.max(0, position) / 5);
    return window < this.myLife - LIFE_KEPT_FROM_THE_VAULT ? window : 0;
  }

  isTutorForBrainFreeze(card: CardDef): boolean {
    return (
      TUTORS_TO_HAND.includes(card.name) &&
      this.canPay(this.effectiveCost(card), true) &&
      this.library.some((other) => other.name === BRAIN_FREEZE)
    );
  }

  /** Can the loop get Brain Freeze: in hand or the graveyard (the Archaeomancers return it), or a tutor finds it. */
  canFindBrainFreezeInLoop(): boolean {
    const isBrainFreeze = (card: CardDef) => card.name === BRAIN_FREEZE;
    if (this.hand.some(isBrainFreeze) || this.graveyard.some(isBrainFreeze))
      return true;
    return (
      this.library.some(isBrainFreeze) &&
      [...this.hand, ...this.graveyard].some((card) =>
        TUTORS_TO_HAND.includes(card.name),
      )
    );
  }

  /** Reanimation targets: the creatures that return spells or tutor when they enter; Oracle only for the combo. */
  override reanimationValue(card: CardDef): number {
    if (card.name === THASSAS_ORACLE)
      return this.exilerForOracleTrigger ? ORACLE_FOR_THE_WIN_VALUE : 0;
    if (card.name === GRISELBRAND)
      return this.myLife >= LIFE_NEEDED_FOR_GRISELBRAND ? 55 : 0;
    const rank = REANIMATION_TARGETS.indexOf(card.name);
    return rank >= 0 ? 80 - rank * 5 : 20;
  }

  /** The sorceries that stand in for casting Thassa's Oracle (Animate Dead does so in the shared line search). */
  override reanimateForOracle(): CardDef | null {
    if (!this.graveyard.some((card) => card.name === THASSAS_ORACLE))
      return null;
    for (const name of SORCERIES_THAT_BRING_ORACLE_BACK) {
      const sorcery = this.hand.find((card) => card.name === name);
      if (sorcery) return sorcery;
    }
    return null;
  }

  /** Entomb: Thassa's Oracle when a spell can bring it back for the win, else the best creature to reanimate. */
  override cardToPutInGraveyard(candidates: CardDef[]): CardDef {
    if (this.plannedChoices) return super.cardToPutInGraveyard(candidates);
    const oracle = candidates.find((card) => card.name === THASSAS_ORACLE);
    const canBringOracleBack = this.hand.some((card) =>
      SPELLS_THAT_BRING_ORACLE_BACK.includes(card.name),
    );
    if (oracle && canBringOracleBack && !this.oracleInHand()) return oracle;
    return firstMax(candidates, (card) => this.reanimationValue(card));
  }
}
