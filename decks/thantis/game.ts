/**
 * Thantis, the Warweaver's deck (Friend 2's Jund forced-combat deck, pod-only): its choices. Its cards' rules are the
 * engine's (Ruric Thar: cast-triggers.ts; Selvala's mana: permanents.ts).
 * The win, combat, values and the planner's score come from the engine's CreatureDeckGame; the forced attacks
 * ("attacks each combat if able", Thantis, goad) are the pod's (engine/pod).
 *
 * Files: cards.ts (names, values), game.ts (this file), candidates.ts (what the AI may do now).
 *
 * The deck makes every creature attack each combat (Thantis, Ruric Thar, Ares) and profits from the deaths:
 * Syr Konrad, Sangromancer, Grave Venerations, Dictate of Erebos and the recursion (Avacyn, Meren, Alesha).
 */
import { GRAVE_VENERATIONS, MEREN, SYR_KONRAD, THANTIS, VALUE } from './cards';
import { buildCandidates } from './candidates';
import { Candidate, Permanent, Zone } from '../../engine/game/game-types';
import { CreatureDeckGame } from '../../engine/game/creature-deck';
import type { CardDef } from '../../engine/cards/cards';
import {
  GLISSA_DESTROY_ENCHANTMENT,
  GLISSA_DRAW,
} from '../../engine/card-rules/attack-triggers';
import {
  deathTriggerOfCommonCard,
  enterTriggerOfCommonCard,
  upkeepTriggerOf,
  replacementsAsAnotherOfOursEnters,
  triggersOfOthersOnEnter,
  triggersOnDeath,
  endStepTriggers,
  endStepTriggerOf,
  combatDamageTriggerOf,
} from '../../engine/card-rules/card-rules';

const INDULGENT_TORMENTOR = 'Indulgent Tormentor';
/** The upkeep cards Thantis runs after the engine's others, in battlefield order. */
const UPKEEP_IN_ORDER = [INDULGENT_TORMENTOR];

export class ThantisGame extends CreatureDeckGame {
  override colors = ['B', 'R', 'G'];
  readonly values = VALUE;

  // ================================================================ enter
  /** Its own enter trigger, then what a creature enters with (riot) and the others' triggers, as Thantis always had
   *  it. */
  override onEnter(permanent: Permanent, from: Zone): void {
    enterTriggerOfCommonCard(this, permanent);
    const card = permanent.card;
    if (card.isCreature) replacementsAsAnotherOfOursEnters(this, permanent); // riot
    triggersOfOthersOnEnter(this, permanent, from);
  }

  // ================================================================ deaths
  override onDies(permanent: Permanent): void {
    deathTriggerOfCommonCard(this, permanent);
    triggersOnDeath(this, permanent); // Grave Venerations, Dictate of Erebos, Spinner of Souls, Avacyn, Meren's experience
  }

  // ================================================================ upkeep and end step
  /** Our upkeep triggers in Thantis's order: the engine's cards first, then Indulgent Tormentor. */
  override upkeep(): void {
    for (const permanent of this.battlefield.slice())
      if (!UPKEEP_IN_ORDER.includes(permanent.card.name))
        upkeepTriggerOf(this, permanent);
    for (const permanent of this.battlefield.slice())
      if (UPKEEP_IN_ORDER.includes(permanent.card.name))
        upkeepTriggerOf(this, permanent);
  }

  /** After the monarch's card (the engine's, as the end step begins): Grave Venerations, then Meren, then the others
   *  (Alesha), as Thantis always had it. */
  override endStep(): void {
    const isNamed = (name: string) => (permanent: Permanent) =>
      permanent.card.name === name;
    for (const venerations of this.battlefield.filter(
      isNamed(GRAVE_VENERATIONS),
    ))
      endStepTriggerOf(this, venerations);
    for (const meren of this.battlefield.filter(isNamed(MEREN)))
      endStepTriggerOf(this, meren);
    endStepTriggers(
      this,
      (permanent) =>
        isNamed(GRAVE_VENERATIONS)(permanent) || isNamed(MEREN)(permanent),
    );
  }

  // ================================================================ combat
  /** Lifelink (Whip of Erebos's too), then each creature's combat damage trigger (Glissa Sunslayer). */
  override onCombatDamage(connected: Permanent[]): void {
    this.gainLifeFromLifelink(connected);
    for (const permanent of connected) combatDamageTriggerOf(this, permanent);
  }

  /** Glissa: a card while the 1 life is safe, else destroy an enchantment. */
  override chooseMode(source: CardDef, modes: string[]): string {
    if (modes[0] === GLISSA_DRAW && this.myLife <= 5)
      return GLISSA_DESTROY_ENCHANTMENT;
    return super.chooseMode(source, modes);
  }

  // ================================================================ the planner and the pod
  override positionValue(): number {
    let value = super.positionValue();
    if (this.isOnBattlefield(THANTIS)) value += 40;
    if (this.isOnBattlefield(SYR_KONRAD)) value += 20;
    return value;
  }

  candidates(main2: boolean): Candidate[] {
    return buildCandidates(this, main2);
  }
}
