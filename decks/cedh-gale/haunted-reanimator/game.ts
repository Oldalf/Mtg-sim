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
import {
  REANIMATE,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import { firstMax, firstMin } from '../../../engine/util/lists';
import { BASE_HOLD, BASE_VALUE } from '../shared/cards';
import { CedhGaleGame } from '../shared/game';
import { archaeomancersOnBattlefield } from './archaeomancer-loop';
import {
  ARCHAEOMANCER,
  BARAL,
  BRAIN_FREEZE,
  CULLING_THE_WEAK,
  GRISELBRAND,
  HAUNTED_ONE,
  REANIMATION_SPELLS,
  REANIMATION_TARGETS,
  SAW_IN_HALF,
  SPRINGLEAF_DRUM,
} from './card-names';
import { buildHauntedOneCandidates } from './candidates';
import { HAUNTED_ONE_MULLIGAN } from './mulligan';

const TOXIC_DELUGE = 'Toxic Deluge';
const GALE_NAME = 'Gale, Waterdeep Prodigy';
/** Tutors that put the card in hand (the loop fetches Brain Freeze with them). */
const TUTORS_TO_HAND = ['Demonic Tutor'];
/** Griselbrand costs 7 life to draw from: reanimate him only with at least this much life left. */
const LIFE_NEEDED_FOR_GRISELBRAND = 20;

const RETURN_SAW_VALUE = 1000;
const RETURN_CULLING_VALUE = 900;
const RETURN_BRAIN_FREEZE_VALUE = 800;
const TOKEN_SACRIFICE_VALUE = -100;
const UNDYING_SACRIFICE_VALUE = -50;
const ONLY_ARCHAEOMANCER_VALUE = 1000;

export class GaleHauntedReanimatorGame extends CedhGaleGame {
  override readonly values: Record<string, number> = {
    ...BASE_VALUE,
    [HAUNTED_ONE]: 50,
    [SPRINGLEAF_DRUM]: 68,
    [BARAL]: 60,
    'Wizards of Thay': 55,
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
    return super.tutorTarget(allowed, toTop, spent, rampOk);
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
    if (card.name === THASSAS_ORACLE) return 0;
    if (card.name === GRISELBRAND)
      return this.myLife >= LIFE_NEEDED_FOR_GRISELBRAND ? 55 : 0;
    const rank = REANIMATION_TARGETS.indexOf(card.name);
    return rank >= 0 ? 80 - rank * 5 : 20;
  }

  /** Entomb: Thassa's Oracle when Reanimate can bring it back for the win, else the best creature to reanimate. */
  override cardToPutInGraveyard(candidates: CardDef[]): CardDef {
    if (this.plannedChoices) return super.cardToPutInGraveyard(candidates);
    const oracle = candidates.find((card) => card.name === THASSAS_ORACLE);
    const hasReanimate = this.hand.some((card) => card.name === REANIMATE);
    if (oracle && hasReanimate && !this.oracleInHand()) return oracle;
    return firstMax(candidates, (card) => this.reanimationValue(card));
  }
}
