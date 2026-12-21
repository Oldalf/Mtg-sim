/**
 * Permanents whose activated abilities are what they do (CardRules.activatedAbilities; engine/game/activated-abilities.ts
 * pays and resolves them). The deck decides when to activate one and may pass what it sacrifices (`chosen`); without
 * it the rule asks the game's choice methods.
 */
import type { ActivatedAbility, CardRules } from './card-rules';
import type { GameCore } from '../game/game-core';
import {
  CLUE,
  ELDRAZI,
  FLYING_VAMPIRE,
  FOOD,
  GOAT,
  TREASURE,
} from '../cards/tokens';
import { Cost, hasCreatureType } from '../cards/cards';
import { fetchBasicsSharingALandType, fetchLand } from '../game/land-search';
import { Permanent } from '../game/game-types';
import type { Answer } from '../game/answers';

/** The creature a cost makes us sacrifice: the deck's pick (null when it is no creature of ours), else the game's
 *  choice. */
export function creatureToSacrifice(
  game: GameCore,
  source: Permanent,
  chosen: Permanent[],
): Permanent | null {
  if (!chosen.length) return game.creatureToSacrificeFor(source);
  return isOurs(game, chosen[0]) && chosen[0].isCreature ? chosen[0] : null;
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
export function creatureOrArtifactToSacrifice(
  game: GameCore,
  source: Permanent,
  chosen: Permanent[],
): Permanent | null {
  if (!chosen.length)
    return (
      game.creatureToSacrificeFor(source) ?? game.artifactToSacrificeFor(source)
    );
  const isCreatureOrArtifact =
    chosen[0].isCreature || chosen[0].card.types.has('artifact');
  return isOurs(game, chosen[0]) && chosen[0] !== source && isCreatureOrArtifact
    ? chosen[0]
    : null;
}

/** The two other creatures a cost makes us sacrifice (Priest of Forgotten Gods): the deck's picks, else the two we'd
 *  miss least; null when we don't have two. */
function twoOtherCreaturesToSacrifice(
  game: GameCore,
  source: Permanent,
  chosen: Permanent[],
): Permanent[] | null {
  const others = game.creatures().filter((creature) => creature !== source);
  const picks = chosen.length
    ? chosen.filter((creature) => others.includes(creature))
    : others
        .sort(
          (first, second) =>
            game.battlefieldValue(first.card) -
            game.battlefieldValue(second.card),
        )
        .slice(0, 2);
  return picks.length === 2 ? picks : null;
}

/** Is the permanent on our battlefield? */
function isOurs(game: GameCore, permanent: Permanent): boolean {
  return game.battlefield.includes(permanent);
}

/** "Sacrifice another creature or artifact: <effect>" (Baron Bertram Graywater, Evereth). */
function sacrificeCreatureOrArtifact(
  name: string,
  manaCost: string | undefined,
  effect: (game: GameCore, source: Permanent, sacrificed: Permanent) => void,
): ActivatedAbility {
  return {
    name,
    manaCost,
    canActivate: (game, source, chosen) =>
      creatureOrArtifactToSacrifice(game, source, chosen) !== null,
    resolve(game, source, chosen) {
      const sacrificed = creatureOrArtifactToSacrifice(game, source, chosen)!;
      game.sacrifice(sacrificed);
      effect(game, source, sacrificed);
    },
  };
}

/** "Sacrifice a creature: <effect>" (the Altars, Viscera Seer...). */
function sacrificeCreature(
  name: string,
  manaCost: string | undefined,
  effect: (game: GameCore, source: Permanent) => void,
): ActivatedAbility {
  return {
    name,
    manaCost,
    canActivate: (game, source, chosen) =>
      creatureToSacrifice(game, source, chosen) !== null,
    resolve(game, source, chosen) {
      game.sacrifice(creatureToSacrifice(game, source, chosen)!);
      effect(game, source);
    },
  };
}

/** "Sacrifice another creature: <effect>" (Yahenni, Pitiless Pontiff). */
export function sacrificeAnotherCreature(
  name: string,
  manaCost: string | undefined,
  effect: (game: GameCore, source: Permanent) => void,
): ActivatedAbility {
  return {
    ...sacrificeCreature(name, manaCost, effect),
    canActivate: (game, source, chosen) => {
      const creature = creatureToSacrifice(game, source, chosen);
      return creature !== null && creature !== source;
    },
  };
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

/** Insidious Fungus's modes. */
const FUNGUS_DESTROY_MODE = 'destroy an artifact or enchantment';
const FUNGUS_DRAW_MODE = 'draw a card';
const DESTROY_ARTIFACT_OR_ENCHANTMENT: Answer = {
  kind: 'removal',
  instant: false,
  hits: ['artifact', 'enchantment'],
  how: 'destroy',
};
/** A pod: only a target its owner values at least this much (a mana rock or an engine, not a token). */
const FUNGUS_TARGET_MINIMUM_VALUE = 40;

export const HORIZON_LANDS = [
  'Horizon Canopy',
  'Nurturing Peatland',
  'Waterlogged Grove',
  'Silent Clearing',
  'Fiery Islet',
  'Sunbaked Canyon',
  'Horizon of Progress',
];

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
  {
    // the horizon lands: {1}, {T}, sacrifice this land: draw a card (their mana and its 1 life: land-text.ts; the
    // engine cracks one in the opponents' end step with lands to spare: instant-speed.ts)
    names: HORIZON_LANDS,
    activatedAbilities: [
      {
        name: 'draw',
        manaCost: '{1}',
        tapsIt: true,
        resolve(game, land) {
          game.say('sacrifice', land.card, 'to draw');
          game.sacrifice(land);
          game.draw(1);
        },
      },
    ],
  },
  // ---------------------------------------------------------------- sacrifice outlets
  {
    names: ['Viscera Seer'],
    activatedAbilities: [
      sacrificeCreature('scry', undefined, (game) => game.scry(1)),
    ],
  },
  {
    names: ['Umbral Collar Zealot'],
    activatedAbilities: [
      sacrificeCreatureOrArtifact('surveil', undefined, (game) =>
        game.scry(1, true),
      ),
    ],
  },
  {
    names: ['Carrion Feeder'],
    activatedAbilities: [
      sacrificeCreature('counter', undefined, (game, feeder) => {
        if (game.battlefield.includes(feeder)) game.addCounters(feeder, 1);
      }),
    ],
  },
  {
    names: ['Yahenni, Undying Partisan'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: nothing reads indestructible yet, so the pod's removal destroys it anyway
    // (Edgar's podShield answers for it).
    activatedAbilities: [
      sacrificeAnotherCreature('indestructible', undefined, (game, yahenni) => {
        if (game.battlefield.includes(yahenni))
          game.giveUntilEndOfTurn(yahenni, { keywords: ['indestructible'] });
      }),
    ],
  },
  {
    names: ['Vampiric Rites'],
    activatedAbilities: [
      sacrificeCreature('draw', '{1}{B}', (game) => {
        game.gainLife(1);
        game.draw(1);
      }),
    ],
  },
  {
    // "Pay 1 life, Sacrifice another creature: Create a Treasure token."
    names: ['Warren Soultrader'],
    activatedAbilities: [
      (() => {
        const ability = sacrificeAnotherCreature(
          'treasure',
          undefined,
          (game) => {
            game.loseLife(1);
            game.createTokens(TREASURE);
          },
        );
        return {
          ...ability,
          canActivate: (game, source, chosen) =>
            game.myLife >= 1 && ability.canActivate!(game, source, chosen),
        };
      })(),
    ],
  },
  {
    // (manaMade: the planner sacrifices for the mana when it pays for a better play, as for a ritual; the creature
    // is the deck's creatureToSacrificeFor)
    names: ["Ashnod's Altar"],
    activatedAbilities: [
      {
        ...sacrificeCreature('mana', undefined, (game) => {
          game.pool.C += 2;
        }),
        manaMade: () => ({ C: 2 }),
      },
    ],
  },
  {
    names: ['Phyrexian Altar'],
    activatedAbilities: [
      {
        ...sacrificeCreature('mana', undefined, (game) => {
          game.pool[game.colourOfAnyColourMana()] += 1;
        }),
        manaMade: (game) => ({ [game.colourOfAnyColourMana()]: 1 }),
      },
    ],
  },
  {
    names: ['Pitiless Pontiff'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: nothing reads indestructible yet, and deathtouch only in the pod's combat.
    activatedAbilities: [
      sacrificeAnotherCreature(
        'deathtouch and indestructible',
        '{1}',
        (game, pontiff) => {
          if (game.battlefield.includes(pontiff))
            game.giveUntilEndOfTurn(pontiff, {
              keywords: ['deathtouch', 'indestructible'],
            });
        },
      ),
    ],
  },
  {
    names: ['Evereth, Viceroy of Plunder'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: "activate only as a sorcery" is left to the deck (Edgar sacrifices in its
    // main phases); "you may pay" is always paid when she has power. Edgar's pod explosion, declared while she is
    // still on the battlefield, is the deck's (actions.ts).
    onDies(game, evereth) {
      // pay {1}{B/R}: damage equal to her power to each opponent
      const power = game.power(evereth);
      if (power <= 0 || !game.pay(Cost.parse('{1}{B/R}'), false)) return;
      game.say('  Evereth deals', String(power), 'to each opponent');
      game.withCardDealingDamage(evereth.card.name, () =>
        game.drainAllOpponents(power, false),
      );
    },
    activatedAbilities: [
      sacrificeCreatureOrArtifact(
        'counter',
        undefined,
        (game, evereth, sacrificed) => {
          if (!game.battlefield.includes(evereth)) return;
          game.addCounters(evereth, 1);
          if (sacrificed.card === TREASURE)
            game.giveUntilEndOfTurn(evereth, { keywords: ['lifelink'] });
        },
      ),
    ],
  },
  {
    names: ['Bloodline Keeper'],
    // transformed, it is Lord of Lineage: a 5/5 (+2/+2 over the Keeper) and other Vampires get +2/+2
    powerAndToughnessBonus(_game, keeper, creature) {
      if (!keeper.transformed) return 0;
      return creature === keeper || hasCreatureType(creature.card, 'Vampire')
        ? 2
        : 0;
    },
    activatedAbilities: [
      {
        name: 'vampire',
        tapsIt: true,
        resolve(game) {
          game.createTokens(FLYING_VAMPIRE);
        },
      },
      {
        name: 'transform',
        manaCost: '{B}',
        canActivate: (game, keeper) =>
          !keeper.transformed &&
          game
            .creatures()
            .filter((creature) => hasCreatureType(creature.card, 'Vampire'))
            .length >= 5,
        resolve(game, keeper) {
          keeper.transformed = true;
          game.say('Bloodline Keeper transforms into Lord of Lineage');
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
  // ---------------------------------------------------------------- mana with a side effect
  {
    names: ['Pristine Talisman'],
    onTappedForMana(game) {
      game.gainLife(1);
    },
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
  {
    names: ['Demolition Field'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: destroying an opponent's nonbasic land (and its controller's basic) isn't
    // modelled, nor is the need for a target.
    activatedAbilities: [
      {
        name: 'basic land',
        manaCost: '{2}',
        tapsIt: true,
        resolve(game, field) {
          game.sacrifice(field);
          game.say(
            "Demolition Field: destroy an opponent's nonbasic land, fetch a basic",
          );
          fetchLand(game, 'basic', false);
        },
      },
    ],
  },
  {
    names: ['Myriad Landscape'],
    activatedAbilities: [
      {
        name: 'two basics',
        manaCost: '{2}',
        tapsIt: true,
        resolve(game, landscape) {
          game.sacrifice(landscape);
          game.say('Myriad Landscape: two basics');
          fetchBasicsSharingALandType(game, 2, true);
        },
      },
    ],
  },
  {
    names: ['Fauna Shaman'],
    activatedAbilities: [
      {
        name: 'tutor',
        manaCost: '{G}',
        tapsIt: true,
        canActivate: (game) => game.hand.some((card) => card.isCreature),
        resolve(game, shaman) {
          const discarded = game.creatureCardToDiscardFor(shaman)!;
          game.takeCard(discarded, 'hand');
          game.toGraveyard(discarded);
          game.podAnnounceDiscards(1);
          game.discardedCardTriggers(discarded);
          game.doTutor((card) => card.isCreature, false);
        },
      },
    ],
  },
  {
    names: ['Insidious Fungus'],
    activatedAbilities: [
      {
        name: 'destroy or draw',
        manaCost: '{2}',
        resolve(game, fungus) {
          game.sacrifice(fungus);
          // destroy an artifact or enchantment (a pod, one worth it), else draw and maybe put a land in tapped
          const mode = game.chooseMode(fungus.card, [
            FUNGUS_DESTROY_MODE,
            FUNGUS_DRAW_MODE,
          ]);
          if (
            mode === FUNGUS_DESTROY_MODE &&
            game.podSnipeUpTo(
              DESTROY_ARTIFACT_OR_ENCHANTMENT,
              fungus.card.name,
              1,
              FUNGUS_TARGET_MINIMUM_VALUE,
            ) > 0
          )
            return;
          game.draw(1, fungus.card.name);
          const land = game.landToPutFromHand();
          if (!land) return;
          game.takeCard(land, 'hand');
          const landPermanent = new Permanent(land, land.land, true);
          landPermanent.sick = false;
          game.putOntoBattlefield(landPermanent);
          game.onLandEnter(landPermanent, false);
        },
      },
    ],
  },
  {
    names: ['Grim Backwoods'],
    activatedAbilities: [
      {
        name: 'draw',
        manaCost: '{2}{B}{G}',
        tapsIt: true,
        canActivate: (game, backwoods, chosen) =>
          creatureToSacrifice(game, backwoods, chosen) !== null,
        resolve(game, backwoods, chosen) {
          game.sacrifice(creatureToSacrifice(game, backwoods, chosen)!);
          game.draw(1, backwoods.card.name);
        },
      },
    ],
  },
  {
    names: ['Priest of Forgotten Gods'],
    activatedAbilities: [
      {
        name: 'sacrifice two',
        tapsIt: true,
        canActivate: (game, priest, chosen) =>
          twoOtherCreaturesToSacrifice(game, priest, chosen) !== null,
        resolve(game, priest, chosen) {
          // every opponent loses 2 and sacrifices a creature; we add {B}{B} and draw
          for (const creature of twoOtherCreaturesToSacrifice(
            game,
            priest,
            chosen,
          )!)
            game.sacrifice(creature);
          for (let i = 0; i < game.life.length; i++)
            if (game.isOpponentAlive(i)) game.opponentLosesLife(i, 2);
          game.podEdict(false);
          game.pool.B += 2;
          game.draw(1, priest.card.name);
          game.say('Priest of Forgotten Gods: each opponent loses 2');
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
