/**
 * Self-mill and the graveyard as a resource: cards that mill us, trigger on creature cards milled or on cards leaving
 * our graveyard, bring lands back from it, and the Zombie makers. Which card comes back is the deck's choice
 * (battlefieldValue, reanimationValue through bestCreatureInGraveyard).
 */
import type { CardDef } from '../cards/cards';
import * as C from '../cards/cards';
import { TREASURE, ZOMBIE, ZOMBIE_DRUID } from '../cards/tokens';
import { Cost, makeTokenCopy } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import type { CardRules } from './card-rules';

/** Will of the Abzan's modes. */
const WILL_DRAIN = 'each opponent sacrifices a creature and loses 3 life';
const WILL_REANIMATE = 'return a creature card';

/** Teval's Judgment's modes (also the once-each-turn keys). */
const JUDGMENT_DRAW = "Teval's Judgment: draw";
const JUDGMENT_TREASURE = "Teval's Judgment: treasure";
const JUDGMENT_ZOMBIE = "Teval's Judgment: zombie";

export const SELF_MILL: CardRules[] = [
  {
    names: ['Buried Alive'],
    // which creatures is the deck's choice (cardToPutInGraveyard)
    resolve(game) {
      if (game.avoidsSearchingLibrary()) return;
      game.searchLibrary(() => {
        const chosen: CardDef[] = [];
        for (let i = 0; i < 3; i++) {
          const creatures = game.library.filter((card) => card.isCreature);
          if (!creatures.length) break;
          const card = game.cardToPutInGraveyard(creatures);
          game.takeCard(card, 'library');
          chosen.push(card);
        }
        game.cardsFromLibraryToGraveyard(chosen);
        game.shuffle();
      });
    },
  },
  {
    names: ['Breach the Multiverse'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: a planeswalker card in our own graveyard is never the one we choose.
    resolve(game) {
      game.millOurselves(10);
      game.millEachOpponent(10);
      const creature = game.bestCreatureInGraveyard();
      if (creature) game.reanimate(creature);
      // a creature or planeswalker card from each opponent's graveyard (a goldfish game: a 5/5 stand-in)
      game.stealCreatureCards(
        1,
        Infinity,
        (card) => card.isCreature || card.types.has('planeswalker'),
      );
    },
  },
  {
    names: ['Sidisi, Brood Tyrant'],
    onEnter(game) {
      game.millOurselves(3);
    },
    onAttacks(game) {
      game.millOurselves(3);
    },
    onCreatureCardsMilled(game) {
      game.createTokens(ZOMBIE);
    },
  },
  {
    names: ['Colossal Grave-Reaver'],
    onEnter(game) {
      game.millOurselves(3);
    },
    onAttacks(game) {
      game.millOurselves(3);
    },
    onCreatureCardsMilled(game, _permanent, creatureCards) {
      // one of them (still in the graveyard) to the battlefield: the one we want there most
      const best = creatureCards
        .filter((card) => game.graveyard.includes(card))
        .sort(
          (first, second) =>
            game.battlefieldValue(second) - game.battlefieldValue(first),
        )[0];
      if (best) game.reanimate(best);
    },
  },
  {
    names: ['Lumra, Bellow of the Woods'],
    onEnter(game) {
      game.millOurselves(4);
      game.returnLandsFromGraveyard();
    },
    powerAndToughnessBonus(game, permanent, creature) {
      return creature === permanent ? game.landsOnBattlefield().length : 0;
    },
  },
  {
    names: ["Multani, Yavimaya's Avatar"],
    powerAndToughnessBonus(game, permanent, creature) {
      if (creature !== permanent) return 0;
      return (
        game.landsOnBattlefield().length +
        game.graveyard.filter((card) => card.land !== null).length
      );
    },
  },
  {
    names: ['Teval, the Balanced Scale'],
    onAttacks(game) {
      // mill three, then a land card from the graveyard to the battlefield tapped
      game.millOurselves(3);
      game.returnLandsFromGraveyard(1);
    },
    onCardsLeaveOurGraveyard(game) {
      game.createTokens(ZOMBIE_DRUID);
    },
  },
  {
    names: ['Tormod, the Desecrator'],
    onCardsLeaveOurGraveyard(game) {
      game.createTokens(ZOMBIE, 1, { tapped: true });
    },
  },
  {
    names: ["Teval's Judgment"],
    // one mode not chosen yet this turn (chooseMode)
    onCardsLeaveOurGraveyard(game, permanent) {
      const open = [JUDGMENT_DRAW, JUDGMENT_TREASURE, JUDGMENT_ZOMBIE].filter(
        (mode) => permanent.timesUsedThisTurn(mode) === 0,
      );
      if (!open.length) return;
      const mode = game.chooseMode(permanent.card, open);
      permanent.useLimitedAbility(mode);
      if (mode === JUDGMENT_DRAW) game.draw(1);
      else if (mode === JUDGMENT_TREASURE) game.createTokens(TREASURE);
      else game.createTokens(ZOMBIE_DRUID);
    },
  },
  {
    names: ['Six'],
    // may put a land card from among the three milled into our hand
    onAttacks(game) {
      const land = game
        .millOurselves(3)
        .find((card) => card.land !== null && game.graveyard.includes(card));
      if (land) {
        game.takeCard(land, 'graveyard');
        game.putCard(land, 'hand');
      }
    },
  },
  {
    names: ['Will of the Sultai'],
    resolve(game) {
      // mill three and all land cards back; with a commander out (both modes) also +1/+1 counters equal to our
      // lands on our creature with the most power
      game.millOurselves(3);
      game.returnLandsFromGraveyard();
      if (!game.controlsACommander()) return;
      const creatures = game.creatures();
      if (!creatures.length) return;
      const best = creatures.reduce((first, second) =>
        game.power(second) > game.power(first) ? second : first,
      );
      game.addCounters(best, game.landsOnBattlefield().length);
    },
  },
  {
    names: ['Will of the Abzan'],
    // choose one, or both with a commander out: each opponent sacrifices its biggest creature and loses 3 life; a
    // creature card from our graveyard comes back (chooseMode with one)
    resolve(game, spell) {
      const both = game.controlsACommander();
      const creature = game.bestCreatureInGraveyard();
      const mode = both
        ? null
        : game.chooseMode(
            spell,
            creature ? [WILL_REANIMATE, WILL_DRAIN] : [WILL_DRAIN],
          );
      if (both || mode === WILL_DRAIN) {
        game.podEdict(false, true);
        for (let i = 0; i < game.life.length; i++)
          if (game.isOpponentAlive(i)) game.opponentLosesLife(i, 3);
      }
      if ((both || mode === WILL_REANIMATE) && creature)
        game.reanimate(creature);
    },
  },
  {
    names: ['Endless Ranks of the Dead'],
    onUpkeep(game) {
      const newZombies = Math.floor(zombiesOf(game).length / 2);
      if (newZombies > 0) game.createTokens(ZOMBIE, newZombies);
    },
  },
  {
    names: ['The Scarab God'],
    onUpkeep(game) {
      const zombieCount = zombiesOf(game).length;
      game.drainEach(zombieCount);
      if (zombieCount > 0) game.scry(zombieCount);
    },
    // {2}{U}{B}: exile a creature card from a graveyard; a 4/4 black Zombie copy of it
    activatedAbilities: [
      {
        name: 'zombify a creature card',
        manaCost: '{2}{U}{B}',
        canActivate: (game) => creatureCardsInAnyGraveyard(game).length > 0,
        resolve(game) {
          const choices = creatureCardsInAnyGraveyard(game);
          if (!choices.length) return;
          const best = choices.reduce((first, second) =>
            game.battlefieldValue(second.card) >
            game.battlefieldValue(first.card)
              ? second
              : first,
          );
          if (best.slot === null)
            game.moveCard(best.card, 'graveyard', 'exile');
          else
            game.exileCreatureCardFromOpponentGraveyard(best.slot, best.card);
          const copy = makeTokenCopy(best.card, {
            power: 4,
            toughness: 4,
            colour: 'black',
            creatureTypes: ['Zombie'],
          });
          game.enter(copy, 'exile', { token: true });
        },
      },
    ],
  },
  {
    names: ['Oversold Cemetery'],
    onUpkeep(game) {
      if (game.creaturesInGraveyard() >= 4) returnBestCreatureCardToHand(game);
    },
  },
  {
    names: ['Ripples of Undeath'],
    // first main phase: mill three, then may pay {1} and 3 life for one of them (cardToTakeFromRipples)
    onOurFirstMainPhase(game) {
      const milled = game
        .millOurselves(3)
        .filter((card) => game.graveyard.includes(card));
      const card = game.cardToTakeFromRipples(milled);
      if (!card || !game.pay(Cost.parse('{1}'), false)) return;
      game.myLife -= 3;
      game.takeCard(card, 'graveyard');
      game.putCard(card, 'hand');
      game.say('Ripples of Undeath ->', card);
    },
  },
  {
    names: ['Anger'],
    givesOurCreaturesKeywordsFromGraveyard(game) {
      return game.battlefield.some((permanent) => permanent.land?.mountain)
        ? ['haste']
        : [];
    },
  },
  {
    names: ['Brawn'],
    givesOurCreaturesKeywordsFromGraveyard(game) {
      return game.battlefield.some((permanent) => permanent.land?.forest)
        ? ['trample']
        : [];
    },
  },
  {
    names: ['Wonder'],
    givesOurCreaturesKeywordsFromGraveyard(game) {
      return game.landsOnBattlefield().some((land) => game.islandTyped(land))
        ? ['flying']
        : [];
    },
  },
];

function zombiesOf(game: GameCore): Permanent[] {
  return game
    .creatures()
    .filter((permanent) => C.hasCreatureType(permanent.card, 'Zombie'));
}

/** The best creature card in our graveyard to our hand (paying life if lifeCost is set). */
export function returnBestCreatureCardToHand(
  game: GameCore,
  lifeCost = 0,
): boolean {
  const creature: CardDef | null = game.bestCreatureInGraveyard();
  if (!creature) return false;
  if (lifeCost) game.loseLife(lifeCost);
  game.takeCard(creature, 'graveyard');
  game.putCard(creature, 'hand');
  return true;
}

/** The creature cards in our graveyard (slot null) and, in a pod, in each opponent's. */
function creatureCardsInAnyGraveyard(
  game: GameCore,
): { card: CardDef; slot: number | null }[] {
  const ours = game.graveyard
    .filter((card) => card.isCreature)
    .map((card) => ({ card, slot: null as number | null }));
  const theirs = game.life.flatMap((_life, slot) =>
    game
      .cardsOfOpponentGraveyard(slot)
      .filter((card) => card.isCreature)
      .map((card) => ({ card, slot: slot as number | null })),
  );
  return [...ours, ...theirs];
}
