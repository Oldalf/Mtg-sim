/**
 * Helga, Skittish Seer's deck (Friend 2's, Bant ramp into big creatures, pod-only): where Lightning Greaves goes (its
 * rules: engine/card-rules/auras-and-equipment.ts). Every card's rules are in engine/card-rules/; Helga's mana for
 * big creature spells is engine/game/spell-only-mana.ts.
 * The win, combat, values and the planner's score come from the engine's CreatureDeckGame.
 *
 * Files: cards.ts (names, values, tokens), game.ts (this file), candidates.ts (what the AI may do now).
 *
 * Helga: each creature spell with mana value 4 or more draws a card, gains 1 life and grows her; she taps for
 * mana equal to her power, for those creature spells only (castWithSpellOnlyMana).
 */
import { HELGA, LIGHTNING_GREAVES, VALUE } from './cards';
import { buildCandidates } from './candidates';
import { CardDef } from '../../engine/cards/cards';
import { Candidate, Permanent, Zone } from '../../engine/game/game-types';
import { CreatureDeckGame } from '../../engine/game/creature-deck';
import { spellOnlyManaFor } from '../../engine/game/spell-only-mana';
import {
  enterTriggerOfCommonCard,
  triggersOfOthersOnEnter,
} from '../../engine/card-rules/card-rules';

const GARRUKS_UPRISING = "Garruk's Uprising";

export class HelgaGame extends CreatureDeckGame {
  override colors = ['G', 'W', 'U'];
  readonly values = VALUE;

  // ================================================================ Helga's mana
  /** No mana is held back for an answer while Helga can help cast a big creature: her draw and growth beat a held
   *  counterspell, and the lands she pays for are the ones the reserve would have kept. */
  override podReserve(): number {
    const canCastBigCreature = this.hand.some(
      (card) => spellOnlyManaFor(this, card) > 0,
    );
    return canCastBigCreature ? 0 : super.podReserve();
  }

  // ================================================================ enter, upkeep, end step
  /** Its own enter trigger, Lightning Greaves onto a new creature (equip {0}: haste, and shroud), then the others'
   *  triggers (Garruk's Uprising first, then Elemental Bond, Guardian Project, Verdant Sun's Avatar), as Helga always
   *  had it. */
  override onEnter(permanent: Permanent, from: Zone): void {
    enterTriggerOfCommonCard(this, permanent);
    const greaves = this.findPermanent(LIGHTNING_GREAVES);
    if (permanent.card.isCreature && greaves && permanent.sick)
      this.activateAbility(greaves, 'equip', [permanent]);
    triggersOfOthersOnEnter(this, permanent, from);
  }

  /** In the second main phase Lightning Greaves goes on the creature we value most (its shroud keeps it from the
   *  other players' removal: Pontus, 2026-11-26). */
  override develop(main2 = false): boolean {
    const greaves = this.findPermanent(LIGHTNING_GREAVES);
    if (main2 && greaves) this.activateAbility(greaves, 'equip');
    return super.develop(main2);
  }

  /** Garruk's Uprising's draw before the other triggers. */
  override orderSimultaneousTriggers(permanents: Permanent[]): Permanent[] {
    return [
      ...permanents.filter(
        (permanent) => permanent.card.name === GARRUKS_UPRISING,
      ),
      ...permanents.filter(
        (permanent) => permanent.card.name !== GARRUKS_UPRISING,
      ),
    ];
  }

  hasCreatureWithPower(power: number): boolean {
    return this.creatures().some((permanent) => this.power(permanent) >= power);
  }

  // ================================================================ spells
  override resolveOther(card: CardDef): void {
    switch (card.name) {
      case 'Explore':
        this.draw(1); // (its extra land drop is not modelled)
        break;
    }
  }

  // ================================================================ the planner and the pod
  override positionValue(): number {
    let value = super.positionValue();
    const helga = this.findPermanent(HELGA);
    if (helga) value += 40 + 15 * this.power(helga);
    return value;
  }

  /** A pod: big creatures on board, and Helga's mana for the next one. */
  override podClose(): number {
    const helga = this.findPermanent(HELGA);
    return Math.min(
      1,
      super.podClose() + (helga && this.power(helga) >= 6 ? 0.2 : 0),
    );
  }

  candidates(main2: boolean): Candidate[] {
    return buildCandidates(this, main2);
  }
}
