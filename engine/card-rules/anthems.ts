/**
 * Anthems and the cards around them (Edgar's deck): the Vampire lords, Vanquisher's Banner, Eldrazi Monument,
 * Oketra's Monument, Twilight Prophet, Black Market Connections and Sorin, Imperious Bloodlord. Which creature type a
 * card names is the deck's choice (chosenCreatureType); which creature the Monument eats, and which Black Market
 * modes, too (creatureToSacrificeFor, blackMarketModes).
 */
import * as C from '../cards/cards';
import {
  SHAPESHIFTER,
  TREASURE,
  VAMPIRE,
  VIGILANT_WARRIOR,
} from '../cards/tokens';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import { firstMax } from '../util/lists';
import type { CardRules } from './card-rules';

/** Black Market Connections' modes. */
export const SELL_CONTRABAND = 'Treasure';
export const BUY_INFORMATION = 'card';
export const HIRE_A_MERCENARY = 'Shapeshifter';

const isVampire = (card: C.CardDef) => C.hasCreatureType(card, 'Vampire');

/** "Other Vampires you control get +1/+1." */
function otherVampiresGetOne(
  _game: GameCore,
  lord: Permanent,
  creature: Permanent,
): number {
  return creature !== lord && isVampire(creature.card) ? 1 : 0;
}

export const ANTHEMS: CardRules[] = [
  {
    names: ['Legion Lieutenant', 'Markov Baron', 'Captivating Vampire'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: Captivating Vampire's tap-five-Vampires steal, Markov Baron's convoke and
    // madness, are not modelled.
    powerAndToughnessBonus: otherVampiresGetOne,
  },
  {
    names: ['Stromkirk Captain'],
    powerAndToughnessBonus: otherVampiresGetOne,
    keywordsItGivesTo(_game, captain, creature) {
      return creature !== captain && isVampire(creature.card)
        ? ['first strike']
        : [];
    },
  },
  {
    names: ["Vanquisher's Banner"],
    // creatures of the chosen type get +1/+1; a creature spell of that type draws a card
    powerAndToughnessBonus(game, banner, creature) {
      const chosenType = game.chosenCreatureType(banner.card);
      return chosenType !== null && C.hasCreatureType(creature.card, chosenType)
        ? 1
        : 0;
    },
    onWeCastSpell(game, banner, spell) {
      const chosenType = game.chosenCreatureType(banner.card);
      if (
        spell.isCreature &&
        chosenType !== null &&
        C.hasCreatureType(spell, chosenType)
      )
        game.draw(1);
    },
  },
  {
    names: ['Eldrazi Monument'],
    // our creatures get +1/+1, flying and indestructible; each upkeep a creature is sacrificed, else the Monument
    // CHECK WHEN ANOTHER DECK PLAYS IT: nothing reads indestructible yet (the pod's removal destroys it anyway).
    powerAndToughnessBonus(_game, _monument, creature) {
      return creature.card.isCreature ? 1 : 0;
    },
    givesOurCreaturesKeywords() {
      return ['flying', 'indestructible'];
    },
    onUpkeep(game, monument) {
      const creature = game.creatureToSacrificeFor(monument);
      game.sacrifice(creature ?? monument);
    },
  },
  {
    names: ["Oketra's Monument"],
    costReduction(_game, _permanent, spell) {
      return spell.isCreature && spell.cost.white > 0 ? 1 : 0;
    },
    onWeCastSpell(game, _permanent, spell) {
      if (spell.isCreature) game.createTokens(VIGILANT_WARRIOR);
    },
  },
  {
    names: ['Twilight Prophet'],
    // ascend: ten permanents give the city's blessing for the rest of the game (checked at our upkeep)
    onUpkeep(game) {
      if (game.battlefield.length >= 10) game.hasCitysBlessing = true;
      if (!game.hasCitysBlessing || !game.library.length) return;
      const top = game.takeTopCardsOfLibrary(1)[0];
      game.putCard(top, 'hand');
      game.drainAllOpponents(top.manaValue);
    },
  },
  {
    names: ['Black Market Connections'],
    // at the beginning of our first main phase, one or more modes (blackMarketModes)
    onOurFirstMainPhase(game) {
      for (const mode of game.blackMarketModes()) {
        if (mode === BUY_INFORMATION) {
          game.draw(1);
          game.loseLife(2);
        } else if (mode === SELL_CONTRABAND) {
          game.createTokens(TREASURE);
          game.loseLife(1);
        } else if (mode === HIRE_A_MERCENARY) {
          game.createTokens(SHAPESHIFTER);
          game.loseLife(3);
        }
      }
    },
  },
  {
    names: ['Sorin, Imperious Bloodlord'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: only its first +1 (its sacrifice +1 and its -3 are not modelled).
    startingLoyalty: 4,
    chooseLoyaltyAbility: () => '+1',
    activatedAbilities: [
      {
        // target creature of ours gains deathtouch and lifelink; a Vampire also gets a +1/+1 counter
        name: '+1',
        loyalty: 1,
        canActivate: (game) => game.creatures().length > 0,
        resolve(game) {
          const vampires = game
            .creatures()
            .filter((creature) => isVampire(creature.card));
          const target = firstMax(
            vampires.length ? vampires : game.creatures(),
            (creature) => game.power(creature),
          );
          game.giveUntilEndOfTurn(target, {
            keywords: ['deathtouch', 'lifelink'],
          });
          if (isVampire(target.card)) game.addCounters(target, 1);
        },
      },
    ],
  },
];
