/**
 * Ardyn, the Usurper's deck (Friend 3's mono-black Demons, pod-only): its choices (Demon for the cards that name a
 * type) and the order of its upkeep and end step triggers. Ardyn himself and Unholy Annex are engine card rules.
 * The win, combat, values and the planner's score come from the engine's CreatureDeckGame.
 *
 * Files: cards.ts (names, values, the Demon check), game.ts (this file), candidates.ts (what the AI may do now).
 *
 * Ardyn gives Demons menace, lifelink and haste, and at each of our combats makes a 5/5 Demon token copy of a
 * creature card from our graveyard (Starscourge). Roaming Throne (Demon) makes Demons' triggers trigger twice.
 */
import { ARDYN, EXQUISITE_BLOOD, VALUE } from './cards';
import { buildCandidates } from './candidates';
import { CardDef } from '../../engine/cards/cards';
import { Candidate, Permanent, Zone } from '../../engine/game/game-types';
import { CreatureDeckGame } from '../../engine/game/creature-deck';
import {
  deathTriggerOfCommonCard,
  endStepTriggerOf,
  endStepTriggers,
  enterTriggerOfCommonCard,
  triggersOfOthersOnEnter,
  triggersOnDeath,
  upkeepOfCommonCards,
  upkeepTriggerOf,
} from '../../engine/card-rules/card-rules';
import { enterTriggerCount } from '../../engine/game/trigger-doublers';

const HERALDS_HORN = "Herald's Horn";
const UNHOLY_ANNEX = 'Unholy Annex';
/** The upkeep cards Ardyn runs after the engine's others: Indulgent Tormentor and Sheoldred, then Herald's Horn. */
const UPKEEP_AFTER_THE_OTHERS = [
  'Indulgent Tormentor',
  'Sheoldred, Whispering One',
  HERALDS_HORN,
];

export class ArdynGame extends CreatureDeckGame {
  override colors = ['B'];
  readonly values = VALUE;

  /** Roaming Throne, Urza's Incubator, Herald's Horn and Cavern of Souls name Demon. */
  override chosenCreatureType(_card: CardDef): string | null {
    return 'Demon';
  }

  // ================================================================ enter and die
  override onEnter(permanent: Permanent, from: Zone): void {
    triggersOfOthersOnEnter(this, permanent, from);
    const triggers = enterTriggerCount(this, permanent);
    for (let i = 0; i < triggers; i++)
      enterTriggerOfCommonCard(this, permanent);
  }

  /** The dead one's own trigger first, then the others' (as Ardyn always had it). */
  override onDies(permanent: Permanent): void {
    deathTriggerOfCommonCard(this, permanent);
    triggersOnDeath(this, permanent);
  }

  // ================================================================ upkeep and end step
  /** The engine's upkeep cards, then Indulgent Tormentor and Sheoldred in battlefield order, then Herald's Horn, as
   *  Ardyn always had it. */
  override upkeep(): void {
    upkeepOfCommonCards(this, (permanent) =>
      UPKEEP_AFTER_THE_OTHERS.includes(permanent.card.name),
    );
    for (const permanent of this.battlefield.slice())
      if (UPKEEP_AFTER_THE_OTHERS.slice(0, 2).includes(permanent.card.name))
        upkeepTriggerOf(this, permanent);
    const heraldsHorn = this.findPermanent(HERALDS_HORN);
    if (heraldsHorn) upkeepTriggerOf(this, heraldsHorn);
  }

  /** The engine's end step triggers, then Unholy Annex, as Ardyn always had it. */
  override endStep(): void {
    const isAnnex = (permanent: Permanent) =>
      permanent.card.name === UNHOLY_ANNEX;
    endStepTriggers(this, isAnnex);
    for (const annex of this.battlefield.filter(isAnnex))
      endStepTriggerOf(this, annex);
  }

  // ================================================================ the planner and the pod
  override positionValue(): number {
    let value = super.positionValue();
    if (this.isOnBattlefield(ARDYN)) value += 60;
    if (this.isOnBattlefield(EXQUISITE_BLOOD)) value += 20;
    return value;
  }

  candidates(main2: boolean): Candidate[] {
    return buildCandidates(this, main2);
  }
}
