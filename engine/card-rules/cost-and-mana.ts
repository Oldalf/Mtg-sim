/**
 * Cost reducers and the permanents that add mana when a land is tapped (or give haste: Lavaleaper) or pump creatures
 * of a colour. The colour and the
 * creature type a card names as it enters are the deck's choice (chosenColour, chosenCreatureType).
 */
import * as C from '../cards/cards';
import type { CardDef } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import type { CardRules } from './card-rules';

export const COST_AND_MANA: CardRules[] = [
  {
    names: ['Ozai, the Phoenix King'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: only between steps: the pool is still emptied as a turn begins and after the
    // window at the end of a goldfish opponent's turn; its flying and indestructible with six unspent mana aren't
    // modelled.
    unspentManaBecomesRed: true,
  },
  {
    names: ['Mana Drain'],
    // what it counters is answers.ts; at the beginning of our next main phase, {C} equal to that spell's mana value
    whenItCountersSpell(game, countered) {
      game.colourlessManaAtNextMainPhase += countered.manaValue;
    },
  },
  {
    names: ["Bontu's Monument"],
    costReduction(_game, _permanent, spell) {
      return spell.isCreature && spell.cost.black > 0 ? 1 : 0;
    },
    onWeCast(game, _permanent, spell) {
      if (spell.isCreature) game.drainAllOpponents(1);
    },
  },
  {
    names: ["Herald's Horn"],
    // the type is the deck's choice (chosenCreatureType)
    costReduction(game, permanent, spell) {
      const chosenType = game.chosenCreatureType(permanent.card);
      return spell.isCreature &&
        chosenType !== null &&
        C.hasCreatureType(spell, chosenType)
        ? 1
        : 0;
    },
    onUpkeep(game, permanent) {
      const chosenType = game.chosenCreatureType(permanent.card);
      const top = game.library[0];
      if (
        chosenType === null ||
        !top ||
        !top.isCreature ||
        !C.hasCreatureType(top, chosenType)
      )
        return;
      game.takeCard(top, 'library');
      game.putCard(top, 'hand');
    },
  },
  {
    names: ['Mindsplice Apparatus'],
    // its oil counters (Permanent.otherCounters); a counter doubler doesn't double them
    onUpkeep(_game, permanent) {
      permanent.otherCounters = (permanent.otherCounters ?? 0) + 1;
    },
    costReduction(_game, permanent, spell) {
      return spell.isInstantOrSorcery ? (permanent.otherCounters ?? 0) : 0;
    },
  },
  {
    names: ['Goreclaw, Terror of Qal Sisma'],
    costReduction(_game, _permanent, spell) {
      return spell.isCreature && spell.power >= 4 ? 2 : 0;
    },
    onAttacks(game) {
      for (const creature of game.creatures())
        if (game.power(creature) >= 4)
          game.giveUntilEndOfTurn(creature, {
            power: 1,
            toughness: 1,
            keywords: ['trample'],
          });
    },
  },
  {
    names: ['Radagast of Rhosgobel'],
    // the first creature spell each turn costs {2} less and has flash
    givesFlashTo(game, _permanent, card) {
      return card.isCreature && game.creatureSpellsCastThisTurn === 0;
    },
    costReduction(game, _permanent, spell) {
      return spell.isCreature && game.creatureSpellsCastThisTurn === 0 ? 2 : 0;
    },
  },
  {
    names: ['Lavaleaper'],
    // "All creatures have haste. Whenever a player taps a basic land for mana, that player adds one mana of any type
    // that land produced": ours, and in a pod every other player's too.
    givesOurCreaturesKeywords() {
      return ['haste'];
    },
    givesOtherPlayersCreaturesKeywords() {
      return ['haste'];
    },
    onLandTappedForMana(game, _permanent, land) {
      if (land.land?.basic) addMana(game, land.land.mana);
    },
    onOtherPlayersLandTappedForMana(_controller, _permanent, game, land) {
      if (land.land?.basic) addMana(game, land.land.mana);
    },
  },
  {
    names: ['Jet Medallion'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: only spells with a {B} pip count (the card: every black spell, also {B/P} and
    // hybrid ones such as K'rrik).
    costReduction(_game, _permanent, spell) {
      return spell.cost.black > 0 ? 1 : 0;
    },
  },
  {
    names: ['Ancient Cellarspawn'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: it reduces only Demons (the card: Demons, Horrors and Nightmares).
    costReduction(_game, _permanent, spell) {
      return C.hasCreatureType(spell, 'Demon') ? 1 : 0;
    },
    onWeCast(game, _permanent, spell, manaSpent) {
      // a permanent spell: less mana spent than its mana value, target opponent loses the difference
      loseLifeForManaSaved(game, spell, manaSpent);
    },
    onWeCastSpell(game, _permanent, spell) {
      // an instant or sorcery (a permanent spell's mana spent is onWeCast's)
      if (!spell.isInstantOrSorcery || game.manaSpentOnSpellBeingCast === null)
        return;
      loseLifeForManaSaved(game, spell, game.manaSpentOnSpellBeingCast);
    },
  },
  {
    names: ['Heartless Summoning'],
    costReduction(_game, _permanent, spell) {
      return spell.isCreature ? 2 : 0;
    },
    powerAndToughnessBonus() {
      return -1;
    },
  },
  {
    names: ["Urza's Incubator"],
    // the type is the deck's choice (chosenCreatureType); with none named it reduces nothing
    costReduction(game, permanent, spell) {
      const chosenType = game.chosenCreatureType(permanent.card);
      return spell.isCreature &&
        chosenType !== null &&
        C.hasCreatureType(spell, chosenType)
        ? 2
        : 0;
    },
  },
  {
    names: ['Crypt Ghast', 'Nirkana Revenant'],
    onLandTappedForMana(game, _permanent, land) {
      if (land.land?.swamp) game.pool.B += 1;
    },
  },
  {
    names: ['Caged Sun'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the extra mana comes from lands of the colour's basic type (the card: any land
    // that made mana of that colour).
    onLandTappedForMana(game, permanent, land) {
      const colour = game.chosenColour(permanent.card);
      if (hasBasicTypeOf(land, colour)) addMana(game, colour);
    },
    powerAndToughnessBonus(game, permanent, creature) {
      return isOfChosenColour(game, permanent, creature.card) ? 1 : 0;
    },
  },
  {
    names: ['Gauntlet of Power'],
    // "Creatures of the chosen color get +1/+1" and a basic land's extra mana of that colour: ours, and in a pod every
    // other player's too. The colour is its controller's choice.
    onLandTappedForMana(game, permanent, land) {
      const colour = game.chosenColour(permanent.card);
      if (land.land?.basic && hasBasicTypeOf(land, colour))
        addMana(game, colour);
    },
    onOtherPlayersLandTappedForMana(controller, permanent, game, land) {
      const colour = controller.chosenColour(permanent.card);
      if (land.land?.basic && hasBasicTypeOf(land, colour))
        addMana(game, colour);
    },
    powerAndToughnessBonus(game, permanent, creature) {
      return isOfChosenColour(game, permanent, creature.card) ? 1 : 0;
    },
    otherPlayersCreatureBonus(controller, permanent, _game, creature) {
      return isOfChosenColour(controller, permanent, creature.card) ? 1 : 0;
    },
  },
];

const BASIC_TYPE_OF_COLOUR: Record<string, string> = {
  W: 'plains',
  U: 'island',
  B: 'swamp',
  R: 'mountain',
  G: 'forest',
};

/** Is this land of the basic land type that makes this colour (a Swamp for black)? */
function hasBasicTypeOf(land: Permanent, colour: string): boolean {
  const basicType = BASIC_TYPE_OF_COLOUR[colour];
  return (
    land.land !== null &&
    !!(land.land as unknown as Record<string, boolean>)[basicType]
  );
}

function addMana(game: GameCore, colour: string): void {
  game.pool[colour as keyof typeof game.pool] += 1;
}

function isOfChosenColour(
  game: GameCore,
  permanent: Permanent,
  card: CardDef,
): boolean {
  const colour = game.chosenColour(permanent.card);
  return (C.coloursOf(card) as string[]).includes(colour);
}

/** Ancient Cellarspawn: target opponent loses the mana value not spent on the spell. */
function loseLifeForManaSaved(
  game: GameCore,
  spell: CardDef,
  manaSpent: number,
): void {
  const manaSaved = spell.manaValue - manaSpent;
  if (manaSaved > 0) game.targetOpponentLosesLife(manaSaved);
}
