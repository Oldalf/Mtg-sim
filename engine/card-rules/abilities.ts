/**
 * Permanents whose activated abilities are what they do (CardRules.activatedAbilities; engine/game/activated-abilities.ts
 * pays and resolves them). The deck decides when to activate one and may pass what it sacrifices (`chosen`); without
 * it the rule asks the game's choice methods.
 */
import type { CardRules } from './card-rules';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import { CLUE, ELDRAZI, FOOD, GOAT } from '../cards/tokens';
import { fetchLand } from '../game/land-search';

/** The creature a cost makes us sacrifice: the deck's pick, else the game's choice. */
export function creatureToSacrifice(
  game: GameCore,
  source: Permanent,
  chosen: Permanent[],
): Permanent | null {
  return chosen[0] ?? game.creatureToSacrificeFor(source);
}

/** The artifact a cost makes us sacrifice: the deck's pick, else the game's choice. */
function artifactToSacrifice(
  game: GameCore,
  source: Permanent,
  chosen: Permanent[],
): Permanent | null {
  return chosen[0] ?? game.artifactToSacrificeFor(source);
}

/** The creature or artifact a cost makes us sacrifice (Umbral Collar Zealot): the deck's pick, else the game's
 *  choice of creature, else of artifact. */
function creatureOrArtifactToSacrifice(
  game: GameCore,
  source: Permanent,
  chosen: Permanent[],
): Permanent | null {
  return (
    chosen[0] ??
    game.creatureToSacrificeFor(source) ??
    game.artifactToSacrificeFor(source)
  );
}

/** A Spirit Guide's "Exile this card from your hand: add one mana of its colour". */
function spiritGuide(name: string, colour: 'G' | 'R'): CardRules {
  return {
    names: [name],
    handAbilities: [
      {
        name: 'mana',
        resolve(game, card) {
          game.takeCard(card, 'hand');
          game.putCard(card, 'exile');
          game.pool[colour] += 1;
        },
      },
    ],
  };
}

/** The creature Rogue's Passage makes unblockable: the deck's pick, else our most powerful one that can be blocked. */
function creatureForRoguesPassage(
  game: GameCore,
  chosen: Permanent[],
): Permanent | null {
  if (chosen[0]) return chosen[0];
  const blockable = game
    .creatures()
    .filter((creature) => !game.evasive(creature));
  return blockable.length
    ? blockable.reduce((best, creature) =>
        game.power(creature) > game.power(best) ? creature : best,
      )
    : null;
}

/** The Foods a cost makes us sacrifice: the deck's picks, else the first ones; null when there aren't enough. */
export function foodsToSacrifice(
  game: GameCore,
  count: number,
  chosen: Permanent[],
): Permanent[] | null {
  const foods = chosen.length ? chosen : game.foodsOnBattlefield();
  return foods.length >= count ? foods.slice(0, count) : null;
}

const isOnOurBattlefield = (game: GameCore, permanent: Permanent | null) =>
  permanent !== null && game.battlefield.includes(permanent);

export const ABILITIES: CardRules[] = [
  {
    names: [FOOD.name],
    activatedAbilities: [
      {
        name: 'eat',
        manaCost: '{2}',
        tapsIt: true,
        resolve(game, food) {
          game.say('eat a Food');
          game.sacrifice(food);
          game.gainLife(3);
        },
      },
    ],
  },
  {
    names: [CLUE.name],
    activatedAbilities: [
      {
        name: 'draw',
        manaCost: '{2}',
        resolve(game, clue) {
          game.sacrifice(clue);
          game.draw(1);
        },
      },
    ],
  },
  // ---------------------------------------------------------------- sacrifice outlets
  {
    names: ['Viscera Seer'],
    activatedAbilities: [
      {
        name: 'scry',
        canActivate: (game, seer, chosen) =>
          creatureToSacrifice(game, seer, chosen) !== null,
        resolve(game, seer, chosen) {
          game.sacrifice(creatureToSacrifice(game, seer, chosen)!);
          game.scry(1);
        },
      },
    ],
  },
  {
    names: ['Umbral Collar Zealot'],
    activatedAbilities: [
      {
        name: 'surveil',
        canActivate: (game, zealot, chosen) =>
          creatureOrArtifactToSacrifice(game, zealot, chosen) !== null,
        resolve(game, zealot, chosen) {
          game.sacrifice(creatureOrArtifactToSacrifice(game, zealot, chosen)!);
          game.scry(1, true);
        },
      },
    ],
  },
  {
    names: ['Carrion Feeder'],
    activatedAbilities: [
      {
        name: 'counter',
        canActivate: (game, feeder, chosen) =>
          creatureToSacrifice(game, feeder, chosen) !== null,
        resolve(game, feeder, chosen) {
          game.sacrifice(creatureToSacrifice(game, feeder, chosen)!);
          if (game.battlefield.includes(feeder)) game.addCounters(feeder, 1);
        },
      },
    ],
  },
  {
    names: ['Yahenni, Undying Partisan'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: nothing reads indestructible yet (the pod's removal destroys it anyway).
    activatedAbilities: [
      {
        name: 'indestructible',
        canActivate: (game, yahenni, chosen) =>
          creatureToSacrifice(game, yahenni, chosen) !== null,
        resolve(game, yahenni, chosen) {
          game.sacrifice(creatureToSacrifice(game, yahenni, chosen)!);
          game.giveUntilEndOfTurn(yahenni, { keywords: ['indestructible'] });
        },
      },
    ],
  },
  {
    names: ['Vampiric Rites'],
    activatedAbilities: [
      {
        name: 'draw',
        manaCost: '{1}{B}',
        canActivate: (game, rites, chosen) =>
          creatureToSacrifice(game, rites, chosen) !== null,
        resolve(game, rites, chosen) {
          game.sacrifice(creatureToSacrifice(game, rites, chosen)!);
          game.gainLife(1);
          game.draw(1);
        },
      },
    ],
  },
  {
    names: ['Sakura-Tribe Elder'],
    activatedAbilities: [
      {
        name: 'basic land',
        resolve(game, elder) {
          game.sacrifice(elder);
          fetchLand(game, 'basic', true);
        },
      },
    ],
  },
  // ---------------------------------------------------------------- lands
  {
    names: ['Shire Terrace'],
    activatedAbilities: [
      {
        name: 'basic land',
        manaCost: '{1}',
        tapsIt: true,
        resolve(game, terrace) {
          game.sacrifice(terrace);
          fetchLand(game, 'basic', true);
        },
      },
    ],
  },
  spiritGuide('Elvish Spirit Guide', 'G'),
  spiritGuide('Simian Spirit Guide', 'R'),
  {
    names: ["Rogue's Passage"],
    // ({T}: add {C} is the land's mana)
    activatedAbilities: [
      {
        name: 'unblockable',
        manaCost: '{4}',
        tapsIt: true,
        canActivate: (game, _passage, chosen) =>
          creatureForRoguesPassage(game, chosen) !== null,
        resolve(game, _passage, chosen) {
          const creature = creatureForRoguesPassage(game, chosen)!;
          game.giveUntilEndOfTurn(creature, { keywords: ['unblockable'] });
        },
      },
    ],
  },
  {
    names: ["Witch's Oven"],
    activatedAbilities: [
      {
        name: 'sacrifice a creature',
        tapsIt: true,
        canActivate: (game, oven, chosen) =>
          isOnOurBattlefield(game, creatureToSacrifice(game, oven, chosen)),
        resolve(game, oven, chosen) {
          const victim = creatureToSacrifice(game, oven, chosen)!;
          const isBig = game.toughness(victim) >= 4;
          game.say("Witch's Oven eats", victim.card);
          game.sacrifice(victim);
          game.createTokenGroup(isBig ? [FOOD, FOOD] : [FOOD]);
        },
      },
    ],
  },
  {
    names: ['Lobelia, Defender of Bag End'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the cards she exiles as she enters and the mode that plays one of them are not
    // modelled; her ability is the drain.
    activatedAbilities: [
      {
        name: 'drain 2',
        tapsIt: true,
        canActivate: (game, lobelia, chosen) =>
          isOnOurBattlefield(game, artifactToSacrifice(game, lobelia, chosen)),
        resolve(game, lobelia, chosen) {
          const artifact = artifactToSacrifice(game, lobelia, chosen)!;
          game.say('Lobelia: sacrifice', artifact.card, '-> drain 2');
          game.sacrifice(artifact);
          game.drainEach(2);
          game.gainLife(2);
        },
      },
    ],
  },
  {
    names: ['Trading Post'],
    activatedAbilities: [
      {
        name: 'gain 4',
        manaCost: '{1}',
        tapsIt: true,
        canActivate: (game, post) => game.cardToDiscardFor(post) !== null,
        resolve(game, post) {
          const card = game.cardToDiscardFor(post)!;
          game.takeCard(card, 'hand');
          game.toGraveyard(card);
          game.gainLife(4);
        },
      },
      {
        name: 'goat',
        manaCost: '{1}',
        tapsIt: true,
        resolve(game) {
          game.loseLife(1);
          game.createTokenGroup([GOAT]);
        },
      },
      {
        name: 'return an artifact',
        manaCost: '{1}',
        tapsIt: true,
        canActivate: (game, post, chosen) =>
          isOnOurBattlefield(game, creatureToSacrifice(game, post, chosen)) &&
          game.graveyard.some((card) => card.types.has('artifact')),
        resolve(game, post, chosen) {
          game.sacrifice(creatureToSacrifice(game, post, chosen)!);
          const artifacts = game.graveyard.filter((card) =>
            card.types.has('artifact'),
          );
          if (!artifacts.length) return;
          const best = artifacts.reduce((best, card) =>
            game.cardValue(card) > game.cardValue(best) ? card : best,
          );
          game.moveCard(best, 'graveyard', 'hand');
        },
      },
      {
        name: 'draw',
        manaCost: '{1}',
        tapsIt: true,
        canActivate: (game, post, chosen) =>
          isOnOurBattlefield(game, artifactToSacrifice(game, post, chosen)),
        resolve(game, post, chosen) {
          game.sacrifice(artifactToSacrifice(game, post, chosen)!);
          game.draw(1);
        },
      },
    ],
  },
  {
    names: ['Idol of Oblivion'],
    activatedAbilities: [
      {
        name: 'draw',
        tapsIt: true,
        canActivate: (game) => game.hasCreatedTokenThisTurn,
        resolve: (game) => game.draw(1, 'Idol of Oblivion'),
      },
      {
        name: 'Eldrazi',
        manaCost: '{8}',
        tapsIt: true,
        resolve(game, idol) {
          game.sacrifice(idol);
          game.createTokens(ELDRAZI);
        },
      },
    ],
  },
  {
    names: ['Expedition Map'],
    activatedAbilities: [
      {
        name: 'land',
        manaCost: '{2}',
        tapsIt: true,
        resolve(game, map) {
          game.sacrifice(map);
          const land = fetchLand(game, 'any', false, true);
          if (land) game.say('land tutor ->', land);
        },
      },
    ],
  },
  {
    names: ['Savvy Hunter'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its Food when it attacks or blocks is not modelled.
    activatedAbilities: [
      {
        name: 'draw',
        canActivate: (game, _hunter, chosen) =>
          foodsToSacrifice(game, 2, chosen) !== null,
        resolve(game, _hunter, chosen) {
          for (const food of foodsToSacrifice(game, 2, chosen)!)
            game.sacrifice(food);
          game.draw(1);
        },
      },
    ],
  },
];
