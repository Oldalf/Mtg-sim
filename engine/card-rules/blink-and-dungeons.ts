/**
 * Blink engines and dungeon cards: what they do when they or our other permanents enter, leave, attack or connect, and
 * at the upkeeps and end step. Which creature a blink takes is the deck's choice (GameCore.blinkValue); the venture
 * rooms are the engine's (dungeons.ts).
 */
import {
  FLYING_BIRD,
  FOX,
  KNIGHT,
  MOONFOLK,
  RAT,
  SHARD,
  SOLDIER,
} from '../cards/tokens';
import type { Answer, Hit } from '../game/answers';
import {
  blink,
  blinkBestCreature,
  bestCreatureToBlink,
  resolveBlinkSpell,
} from '../game/blink';
import { ventureIntoDungeon } from '../game/dungeons';
import { AIRBEND_A_CREATURE } from './airbend';
import { isOurSecondSpellThisTurn } from './cast-triggers';
import { firstMax } from '../util/lists';
import type { ActivatedAbility, CardRules } from './card-rules';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';

const NONLAND: Hit[] = ['creature', 'artifact', 'enchantment', 'planeswalker'];

/** Agent of Treachery's "gain control of target permanent", as the pod's removal (we don't use what we take). */
const AGENT_OF_TREACHERY_STEALS: Answer = {
  kind: 'removal',
  instant: false,
  hits: NONLAND,
  how: 'exile',
};

/** Aether Channeler's "return another target nonland permanent to its owner's hand". */
const BOUNCE_NONLAND_PERMANENT: Answer = {
  kind: 'removal',
  instant: false,
  hits: NONLAND,
  how: 'bounce',
};

/** Aether Channeler bounces instead of drawing only a permanent worth at least this much to its owner (an
 *  opponent's commander always counts: it costs 2 more next time). */
const CHANNELER_BOUNCE_MIN_VALUE = 60;

/** Aether Channeler makes the Bird instead of drawing with this many cards in hand. */
const CHANNELER_BIRD_HAND_SIZE = 6;

/** Airbender Ascension blinks at our end step with this many quest counters. */
const AIRBENDER_QUEST_COUNTERS = 4;

/** The creature Niko exiles: the deck's pick, else our nonlegendary creature most worth blinking. */
function creatureForNiko(
  game: GameCore,
  chosen: Permanent[],
): Permanent | null {
  return (
    chosen[0] ??
    bestCreatureToBlink(
      game,
      (creature) => !creature.card.types.has('legendary'),
    )
  );
}

/** The untapped legendary creature Dungeon Descent taps: the deck's pick, else the first. */
function legendaryCreatureToTap(
  game: GameCore,
  chosen: Permanent[],
): Permanent | undefined {
  return (
    chosen[0] ??
    game
      .creatures()
      .find(
        (creature) => !creature.tapped && creature.card.types.has('legendary'),
      )
  );
}

/** Dungeon Map's and Dungeon Descent's "{N}, {T}: venture into the dungeon" (a sorcery: our main phase). */
function ventureAbility(manaCost: string): ActivatedAbility {
  return {
    name: 'venture',
    manaCost,
    tapsIt: true,
    resolve(game, permanent) {
      game.say('activate', permanent.card);
      ventureIntoDungeon(game);
    },
  };
}

/** Genku's tokens, one of each a turn, in the order we take them. */
const GENKU_TOKENS = [FOX, MOONFOLK, RAT];

export const BLINK_AND_DUNGEONS: CardRules[] = [
  {
    names: ["Morningtide's Light"],
    // CHECK WHEN ANOTHER DECK PLAYS IT: exiling the opponents' creatures too isn't modelled, and it goes to the
    // graveyard (not exile) as it resolves.
    resolve(game, spell) {
      // until our next turn, all damage that would be dealt to us is prevented; then our creatures are blinked
      // (blink.ts BLINK_SPELLS: they return at the next end step)
      game.isDamageToUsPreventedUntilOurTurn = true;
      game.say('  all damage to us is prevented until our next turn');
      resolveBlinkSpell(game, spell);
    },
  },
  {
    names: ['Niko, Light of Hope'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the Shards don't become copies of the creature Niko exiles.
    onEnter(game) {
      game.createTokens(SHARD, 2);
    },
    activatedAbilities: [
      {
        name: 'blink',
        manaCost: '{2}',
        tapsIt: true,
        canActivate: (game, _niko, chosen) =>
          creatureForNiko(game, chosen) !== null,
        resolve(game, niko, chosen) {
          const creature = creatureForNiko(game, chosen)!;
          game.say('activate', niko.card);
          blink(game, creature, { returnsAtEndStep: true });
        },
      },
    ],
  },
  {
    names: ['Shard'],
    activatedAbilities: [
      {
        name: 'draw',
        manaCost: '{2}',
        resolve(game, shard) {
          game.sacrifice(shard);
          game.scry(1);
          game.draw(1);
        },
      },
    ],
  },
  {
    names: ['Dungeon Map'],
    activatedAbilities: [ventureAbility('{3}')],
  },
  {
    names: ['Dungeon Descent'],
    activatedAbilities: [
      {
        ...ventureAbility('{4}'),
        canActivate: (game, _descent, chosen) =>
          legendaryCreatureToTap(game, chosen) !== undefined,
        resolve(game, descent, chosen) {
          const legendary = legendaryCreatureToTap(game, chosen)!;
          legendary.tapped = true;
          game.say('activate', descent.card, 'tapping', legendary.card);
          ventureIntoDungeon(game);
        },
      },
    ],
  },
  {
    names: ['Rasputin, the Oneiromancer'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the opponents' Goblins and its mana ability (remove dream counters: that much
    // {C}) are not modelled.
    onEnter(game, rasputin) {
      // its dream counters (Permanent.otherCounters), one for each opponent
      rasputin.otherCounters =
        (rasputin.otherCounters ?? 0) + game.countOpponentsAlive();
    },
    activatedAbilities: [
      {
        name: 'knight',
        tapsIt: true,
        canActivate: (_game, rasputin) => (rasputin.otherCounters ?? 0) > 0,
        resolve(game, rasputin) {
          game.say('activate', rasputin.card);
          rasputin.otherCounters! -= 1;
          game.createTokens(KNIGHT);
        },
      },
    ],
  },
  {
    names: ['Oji, the Exquisite Blade'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the second spell of another player's turn isn't counted.
    onEnter(game) {
      game.gainLife(2);
      game.scry(2);
    },
    onWeCastSpell(game) {
      // our second spell each turn: blink up to one creature of ours
      if (isOurSecondSpellThisTurn(game)) blinkBestCreature(game);
    },
  },
  {
    names: ['Aether Channeler'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the mode is fixed (the deck does not choose it): in a pod, bounce an
    // opponent's permanent worth it; else a Bird with a full hand, else a card. Our own permanents are never returned.
    onEnter(game, permanent) {
      if (
        game.podSnipeUpTo(
          BOUNCE_NONLAND_PERMANENT,
          permanent.card.name,
          1,
          CHANNELER_BOUNCE_MIN_VALUE,
        ) > 0
      )
        return;
      if (game.hand.length >= CHANNELER_BIRD_HAND_SIZE)
        game.createTokens(FLYING_BIRD);
      else game.draw(1);
    },
  },
  {
    names: ['Djinni Windseer'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: a 20 scries 2, not 3.
    onEnter(game) {
      game.scry(game.rollD20() >= 10 ? 2 : 1);
    },
  },
  {
    names: ['Agent of Treachery'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: in a pod it takes the opponents' best permanent as removal (we don't use what
    // we take); its end step draw is not modelled.
    onEnter(game, permanent) {
      game.podSnipe(AGENT_OF_TREACHERY_STEALS, permanent.card.name);
    },
  },
  {
    names: ['Momo, Playful Pet'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the mode is fixed (the deck does not choose it): a +1/+1 counter on our
    // strongest creature, or scry 2 without one. The Food is not modelled.
    onLeaves(game) {
      const creatures = game.creatures();
      if (creatures.length)
        firstMax(creatures, (creature) => game.power(creature)).counters += 1;
      else game.scry(2);
    },
  },
  {
    names: ['Genku, Future Shaper'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the token order is fixed (Fox, Moonfolk, Rat).
    onAnotherOfOursLeaves(game, _permanent, left) {
      if (left.token) return;
      for (const token of GENKU_TOKENS)
        if (game.useOnceEachTurn(`Genku: ${token.name}`)) {
          game.createTokens(token);
          return;
        }
    },
    activatedAbilities: [
      {
        name: 'counters',
        manaCost: '{3}{W}{U}',
        resolve(game) {
          for (const creature of game.creatures())
            game.addCounters(creature, 1);
          game.say('  Genku, Future Shaper: a +1/+1 counter on each creature');
        },
      },
    ],
  },
  {
    names: ['Ephara, God of the Polis'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: a creature entering since the last upkeep counts (the card: last turn), and
    // so does Ephara itself when it enters as a creature.
    onUpkeep(game) {
      if (game.hasCreatureEnteredSinceLastUpkeep) game.draw(1);
    },
    onOpponentUpkeep(game) {
      if (game.hasCreatureEnteredSinceLastUpkeep) game.draw(1);
    },
  },
  {
    names: ['White Plume Adventurer'],
    // (its enter trigger, take the initiative, is read from the card text)
    onOpponentUpkeep(game) {
      const tapped = game.creatures().filter((creature) => creature.tapped);
      if (!tapped.length) return;
      if (game.completedDungeons > 0)
        for (const creature of tapped) creature.tapped = false;
      else firstMax(tapped, (creature) => game.power(creature)).tapped = false;
    },
  },
  {
    names: ['Thassa, Deep-Dwelling'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its {3}{U} tap ability is not modelled.
    onEndStep(game, permanent) {
      blinkBestCreature(game, (creature) => creature !== permanent);
    },
  },
  {
    names: ['Airbender Ascension'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its airbend on entering takes an opponent's creature only (a pod's snipe;
    // nothing in a goldfish game, never one of ours), and a counter doubler does not double the quest counters.
    onEnter(game, permanent) {
      // airbend up to one target creature
      game.podSnipe(AIRBEND_A_CREATURE, permanent.card.name);
    },
    onAnotherOfOursEnters(game, permanent, entered) {
      if (game.isCreatureNow(entered))
        permanent.otherCounters = (permanent.otherCounters ?? 0) + 1;
    },
    onEndStep(game, permanent) {
      if ((permanent.otherCounters ?? 0) >= AIRBENDER_QUEST_COUNTERS)
        blinkBestCreature(game);
    },
  },
  {
    names: ['Brago, King Eternal'],
    onCombatDamageToPlayer(game) {
      const permanents = game.battlefield.filter(
        (permanent) =>
          permanent.land === null && game.blinkValue(permanent) > 0,
      );
      for (const permanent of permanents) blink(game, permanent);
    },
  },
  {
    names: ['Yuan-Ti Malison'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: "can't be blocked as long as it's attacking alone" is not modelled.
    onCombatDamageToPlayer(game) {
      ventureIntoDungeon(game);
    },
  },
  {
    names: ['Midnight Pathlighter'],
    // our creatures can't be blocked except by legendary creatures (GameCore.evasive: in a goldfish game one
    // legendary commander blocks our biggest ground creature; Game.evasion: 'legendary' in a pod)
    ourCreaturesBlockedOnlyByLegendary: true,
    onOurCreaturesDealCombatDamage(game) {
      ventureIntoDungeon(game);
    },
  },
  {
    names: ['Cloister Gargoyle'],
    // (its enter venture is read from the card text)
    // after a completed dungeon: +3/+0 and flying
    powerAndToughnessBonus(game, gargoyle, creature) {
      return creature === gargoyle && game.completedDungeons > 0
        ? { power: 3, toughness: 0 }
        : 0;
    },
    keywordsItGivesTo(game, gargoyle, creature) {
      return creature === gargoyle && game.completedDungeons > 0
        ? ['flying']
        : [];
    },
  },
  {
    names: ['Nadaar, Selfless Paladin'],
    // (its enter venture is read from the card text)
    onAttacks(game) {
      ventureIntoDungeon(game);
    },
    powerAndToughnessBonus(game, permanent, creature) {
      return creature !== permanent && game.completedDungeons > 0 ? 1 : 0;
    },
  },
  {
    names: ['Undercellar Sweep'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: only our own initiative counts (the card: also the attacked player's).
    onWeAttack(game) {
      if (!game.hasInitiative) return;
      return game.createTokens(SOLDIER, 2, { tapped: true });
    },
  },
];
