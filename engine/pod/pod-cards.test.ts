/**
 * Checks of the cards wired into the pod in step 11 (T4), on a hand-built table: the counter abilities of Diversion
 * Unit and Soratami Savant, Shire Shirriff's exile, Vindictive Lich's three modes, Insidious Fungus's destroy mode,
 * Bushwhack's fight, Crypt Incursion on an opponent's graveyard, Wash Out and Soratami Mirror-Mage's bounce; Massacre
 * Wurm and D'Ghor Bloodletter (T6: -X/-X until end of turn, the Wurm's drain, the Bloodletter's modes and Meren loop);
 * the other players' half of Blood Artist, Carmen, Lavaleaper, Gauntlet of Power, Ob Nixilis, Unshackled,
 * Sangromancer, Archfiend of Despair, Selvala and Bloodletter of Aclazotz (U1b step 5b); Siren Stormtamer's "targets
 * you" half (U3).
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Game } from '../game/game';
import { Permanent } from '../game/game-types';
import { TREASURE } from '../cards/tokens';
import { resolveLandSearch } from '../game/land-search';
import { Deck } from '../run/runner';
import { podSpec, seatPlayers } from './pod';
import type { MerenGame } from '../../decks/meren/game';
import type { MikeGame } from '../../decks/mike/game';
import type { AesiGame } from '../../decks/aesi/game';
import { bounceWithMirrorMage } from '../../decks/aesi/candidates';

const MIKE = 0;
const MEREN = 1;
const SAM_AND_FRODO = 2;
const AESI = 3;

/** Puts a card onto a player's battlefield, untapped and ready. */
function putOnBattlefield(game: Game<unknown>, cardName: string): Permanent {
  const card = C.get(cardName);
  const permanent = new Permanent(card, card.land);
  permanent.sick = false;
  game.putOntoBattlefield(permanent);
  return permanent;
}

const names = (permanents: Permanent[]) =>
  permanents.map((permanent) => permanent.card.name).sort();
const cardNames = (cards: C.CardDef[]) => cards.map((card) => card.name).sort();

/** A fresh table: every player's battlefield, hand and graveyard emptied, all at 40 life. */
function newTable(allDecks: Record<string, Deck>) {
  const spec = podSpec(allDecks, ['mike', 'meren', 'samfrodo', 'aesi'], 17, {});
  const table = seatPlayers(allDecks, spec, 1, false); // the log is off: these tests empty zones by hand
  for (const game of table.games) {
    game.battlefield = [];
    game.hand = [];
    game.graveyard = [];
  }
  for (let player = 0; player < table.games.length; player++)
    table.refreshView(player);
  return table;
}

export function runPodCardTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    // Diversion Unit ({U}, sacrifice it) counters an instant or sorcery, not a creature spell
    const table = newTable(allDecks);
    table.settings.counterAnyWeight = 0; // every spell is worth countering here
    table.settings.counterAtWeight = 0;
    const mike = table.games[MIKE];
    putOnBattlefield(mike, 'Diversion Unit');
    putOnBattlefield(mike, 'Island');
    table.startTurnLog(MEREN);
    table.refreshView(MEREN);
    const meren = table.games[MEREN];
    const creatureCountered = meren.arena!.counter(meren, C.get('Grave Titan'));
    const sorceryCountered = meren.arena!.counter(meren, C.get('Damnation'));
    check(
      'Diversion Unit: a creature spell is not countered, a sorcery is; the Unit is sacrificed',
      [
        creatureCountered,
        sorceryCountered,
        names(mike.battlefield),
        cardNames(mike.graveyard),
      ],
      [false, true, ['Island'], ['Diversion Unit']],
    );
  }
  {
    // Soratami Savant ({3}, a land back to hand) counters any spell
    const table = newTable(allDecks);
    table.settings.counterAnyWeight = 0;
    table.settings.counterAtWeight = 0;
    const aesi = table.games[AESI];
    putOnBattlefield(aesi, 'Soratami Savant');
    for (let i = 0; i < 3; i++) putOnBattlefield(aesi, 'Island');
    table.startTurnLog(MEREN);
    table.refreshView(MEREN);
    const meren = table.games[MEREN];
    const countered = meren.arena!.counter(meren, C.get('Grave Titan'));
    check(
      'Soratami Savant: counters a creature spell, a land returns to hand',
      [countered, aesi.landsOnBattlefield().length, cardNames(aesi.hand)],
      [true, 2, ['Island']],
    );
  }
  {
    // Shire Shirriff: a token is sacrificed, the best creature of the biggest threat is exiled
    const table = newTable(allDecks);
    const samAndFrodo = table.games[SAM_AND_FRODO];
    const meren = table.games[MEREN];
    putOnBattlefield(meren, 'Grave Titan');
    table.threats[MEREN] = 100;
    samAndFrodo.createTokens(C.makeToken('Halfling', 1, 1, 'white'));
    table.startTurnLog(SAM_AND_FRODO);
    table.refreshView(SAM_AND_FRODO);
    samAndFrodo.enter(C.get('Shire Shirriff'));
    check(
      "Shire Shirriff: the token is sacrificed and Meren's Grave Titan is exiled",
      [
        names(samAndFrodo.battlefield),
        names(meren.battlefield),
        cardNames(meren.exile),
      ],
      [['Shire Shirriff'], [], ['Grave Titan']],
    );
  }
  {
    // Vindictive Lich: 5 life to the opponent closest to dead, a sacrifice for the one with creatures, a discard of
    // two for the one with cards in hand: three different opponents
    const table = newTable(allDecks);
    const meren = table.games[MEREN];
    const mike = table.games[MIKE];
    const samAndFrodo = table.games[SAM_AND_FRODO];
    const aesi = table.games[AESI];
    mike.myLife = 12;
    putOnBattlefield(samAndFrodo, 'Shire Shirriff');
    aesi.hand = [C.get('Island'), C.get('Forest'), C.get('Opt')];
    samAndFrodo.hand = [C.get('Plains')];
    table.startTurnLog(MEREN);
    table.refreshView(MEREN);
    const lich = putOnBattlefield(meren, 'Vindictive Lich');
    meren.sacrifice(lich);
    table.refreshView(MEREN);
    check(
      'Vindictive Lich: Mike loses 5, Sam & Frodo sacrifices its creature, Aesi discards two',
      [
        table.games[MIKE].myLife,
        names(samAndFrodo.battlefield),
        aesi.hand.length,
        samAndFrodo.hand.length,
      ],
      [7, [], 1, 1],
    );
  }
  {
    // Insidious Fungus: destroys an opponent's artifact worth it
    const table = newTable(allDecks);
    const meren = table.games[MEREN];
    const mike = table.games[MIKE];
    putOnBattlefield(mike, 'Sol Ring');
    table.threats[MIKE] = 100;
    const fungus = putOnBattlefield(meren, 'Insidious Fungus');
    putOnBattlefield(meren, 'Swamp');
    putOnBattlefield(meren, 'Swamp');
    table.startTurnLog(MEREN);
    table.refreshView(MEREN);
    const handBefore = meren.hand.length;
    meren.activateAbility(fungus, 'destroy or draw');
    check(
      "Insidious Fungus: Mike's Sol Ring is destroyed, no card drawn",
      [
        names(mike.battlefield),
        cardNames(mike.graveyard),
        meren.hand.length - handBefore,
      ],
      [[], ['Sol Ring'], 0],
    );
  }
  {
    // Bushwhack's fight: our 6/6 kills their 2/1 and survives
    const table = newTable(allDecks);
    const aesi = table.games[AESI];
    const mike = table.games[MIKE];
    putOnBattlefield(mike, 'Diversion Unit'); // a 2/1
    const fighter = putOnBattlefield(aesi, 'Grave Titan'); // a 6/6
    table.startTurnLog(AESI);
    table.refreshView(AESI);
    const fought = aesi.arena!.fightBestCreature(aesi, fighter, 'Bushwhack');
    check(
      "Bushwhack: Aesi's creature fights and kills Mike's Diversion Unit, and lives",
      [fought, names(mike.battlefield), aesi.battlefield.includes(fighter)],
      ['Diversion Unit', [], true],
    );
  }
  {
    // Crypt Incursion: the opponent's graveyard has more creature cards than ours
    const table = newTable(allDecks);
    const samAndFrodo = table.games[SAM_AND_FRODO];
    const meren = table.games[MEREN];
    meren.graveyard = [
      'Grave Titan',
      'Eternal Witness',
      'Reassembling Skeleton',
    ].map((name) => C.get(name));
    samAndFrodo.graveyard = [C.get('Shire Shirriff')];
    table.startTurnLog(SAM_AND_FRODO);
    table.refreshView(SAM_AND_FRODO);
    const lifeBefore = samAndFrodo.myLife;
    samAndFrodo.resolve(C.get('Crypt Incursion'));
    check(
      "Crypt Incursion: Meren's three creature cards are exiled, Sam & Frodo gains 9 and keeps its own",
      [
        meren.graveyard.length,
        samAndFrodo.myLife - lifeBefore,
        cardNames(samAndFrodo.graveyard),
      ],
      [0, 9, ['Shire Shirriff']],
    );
  }
  {
    // Wash Out: the colour that costs the opponents most (black: Meren's), Mike's own blue stays
    const table = newTable(allDecks);
    const mike = table.games[MIKE];
    const meren = table.games[MEREN];
    for (const name of [
      'Grave Titan',
      'Eternal Witness',
      'Reassembling Skeleton',
      'Vindictive Lich',
    ])
      putOnBattlefield(meren, name);
    putOnBattlefield(mike, 'Diversion Unit');
    table.startTurnLog(MIKE);
    table.refreshView(MIKE);
    const choice = (mike as MikeGame).washOutColour();
    mike.resolve(C.get('Wash Out'), false, choice.colour);
    check(
      "Wash Out: black is chosen; Meren's black creatures return to hand, Eternal Witness (green) and Mike's Unit stay",
      [choice.colour, names(meren.battlefield), names(mike.battlefield)],
      ['B', ['Eternal Witness'], ['Diversion Unit']],
    );
  }

  {
    // the planner takes option numbers from the real game to its copies, so both must list the same plays
    const table = newTable(allDecks);
    const mike = table.games[MIKE];
    for (let i = 0; i < 5; i++)
      putOnBattlefield(table.games[MEREN], 'Grave Titan');
    for (let i = 0; i < 3; i++) putOnBattlefield(mike, 'Island');
    mike.hand = [C.get('Wash Out')];
    mike.command = []; // only Wash Out to play
    table.refreshView(MIKE);
    const playScores = (game: Game<unknown>) =>
      game.orderedCandidates(false).map((candidate) => candidate.score);
    const realScores = playScores(mike);
    check(
      "Wash Out: a planner copy sees the opponents' permanents and lists the same plays",
      [realScores.length, playScores(mike.copyForSearch())],
      [1, realScores],
    );
  }

  {
    // Soratami Mirror-Mage: {3} and three lands back to hand, the biggest threat's best creature returns to hand
    const table = newTable(allDecks);
    const aesi = table.games[AESI];
    const meren = table.games[MEREN];
    putOnBattlefield(meren, 'Grave Titan');
    table.threats[MEREN] = 100;
    putOnBattlefield(aesi, 'Soratami Mirror-Mage');
    for (let i = 0; i < 4; i++) putOnBattlefield(aesi, 'Island');
    table.startTurnLog(AESI);
    table.refreshView(AESI);
    const isActivated = bounceWithMirrorMage(aesi as AesiGame);
    check(
      "Soratami Mirror-Mage: Meren's Grave Titan back to hand, three of Aesi's four Islands too",
      [
        isActivated,
        cardNames(meren.hand),
        aesi.landsOnBattlefield().length,
        aesi.hand.length,
      ],
      [true, ['Grave Titan'], 1, 3],
    );
  }
  {
    // Massacre Wurm: the opponents' creatures get -2/-2 until end of turn, each one that dies costs its owner 2 life
    const table = newTable(allDecks);
    const meren = table.games[MEREN];
    const mike = table.games[MIKE];
    putOnBattlefield(mike, 'Llanowar Elves');
    const titan = putOnBattlefield(mike, 'Grave Titan');
    const ownElves = putOnBattlefield(meren, 'Llanowar Elves');
    table.startTurnLog(MEREN);
    table.refreshView(MEREN);
    meren.enter(C.get('Massacre Wurm'));
    table.applyChangesFrom(MEREN);
    const toughnessThisTurn = mike.toughness(titan);
    table.prepareTurn(table.opponentsOf[MEREN][0]);
    check(
      'Massacre Wurm: the Elves die and Mike loses 2, the Titan is a 4/4 until the next turn, our Elves are untouched',
      [
        names(mike.battlefield),
        mike.myLife,
        toughnessThisTurn,
        mike.toughness(titan),
        meren.battlefield.includes(ownElves),
      ],
      [['Grave Titan'], 38, 4, 6, true],
    );
  }
  {
    // D'Ghor Bloodletter, two opposing 1/1s: all other creatures get -1/-1 (our Elves die too: experience)
    const table = newTable(allDecks);
    const meren = table.games[MEREN] as MerenGame;
    putOnBattlefield(table.games[MIKE], 'Llanowar Elves');
    putOnBattlefield(table.games[SAM_AND_FRODO], 'Llanowar Elves');
    putOnBattlefield(meren, 'Meren of Clan Nel Toth');
    putOnBattlefield(meren, 'Llanowar Elves');
    meren.experienceCounters = 0;
    table.startTurnLog(MEREN);
    table.refreshView(MEREN);
    meren.enter(C.get("D'Ghor Bloodletter"));
    check(
      "D'Ghor Bloodletter: the -1/-1 kills both opposing Elves and ours, Meren gets an experience counter",
      [
        names(table.games[MIKE].battlefield),
        names(table.games[SAM_AND_FRODO].battlefield),
        names(meren.battlefield),
        meren.experienceCounters,
      ],
      [[], [], ["D'Ghor Bloodletter", 'Meren of Clan Nel Toth'], 1],
    );
  }
  {
    // D'Ghor Bloodletter, one big creature: the edict (each player sacrifices; it is our only creature)
    const table = newTable(allDecks);
    const meren = table.games[MEREN];
    putOnBattlefield(table.games[MIKE], 'Grave Titan');
    table.startTurnLog(MEREN);
    table.refreshView(MEREN);
    meren.enter(C.get("D'Ghor Bloodletter"));
    check(
      "D'Ghor Bloodletter: the edict takes Mike's Titan, the Bloodletter sacrifices itself",
      [names(table.games[MIKE].battlefield), cardNames(meren.graveyard)],
      [[], ["D'Ghor Bloodletter"]],
    );
  }
  {
    // the Meren loop: two 2/2s, cast it for -1/-1, sacrifice it at the end step, Meren returns it for a second -1/-1
    const table = newTable(allDecks);
    const meren = table.games[MEREN] as MerenGame;
    const mike = table.games[MIKE];
    for (let i = 0; i < 2; i++) {
      const zombie = new Permanent(C.makeToken('Zombie', 2, 2, 'black'));
      zombie.token = true;
      mike.putOntoBattlefield(zombie);
    }
    putOnBattlefield(meren, 'Meren of Clan Nel Toth');
    putOnBattlefield(meren, 'Woe Strider');
    meren.experienceCounters = 2;
    table.startTurnLog(MEREN);
    table.refreshView(MEREN);
    meren.enter(C.get("D'Ghor Bloodletter"));
    const zombiesAfterCast = mike.creatures().length;
    meren.feedMerenAtEndStep();
    check(
      "D'Ghor Bloodletter with Meren: the first -1/-1 kills nothing, the second at the end step kills both 2/2s (and Woe Strider: experience 2 + Bloodletter + Strider)",
      [zombiesAfterCast, mike.creatures().length, meren.experienceCounters],
      [2, 0, 4],
    );
  }
  {
    // Junji dies with nothing of ours worth returning: the opponents hold cards, so each discards two and loses 2
    const table = newTable(allDecks);
    const meren = table.games[MEREN];
    const mike = table.games[MIKE];
    mike.hand = [C.get('Island'), C.get('Opt'), C.get('Forest')];
    table.games[SAM_AND_FRODO].hand = [C.get('Plains'), C.get('Forest')];
    table.games[AESI].hand = [C.get('Island'), C.get('Forest')];
    table.startTurnLog(MEREN);
    table.refreshView(MEREN);
    meren.sacrifice(putOnBattlefield(meren, 'Junji, the Midnight Sky'));
    table.applyChangesFrom(MEREN);
    check(
      'Junji: each opponent discards two cards and loses 2',
      [mike.hand.length, table.games[AESI].hand.length, mike.myLife],
      [1, 0, 38],
    );
  }
  {
    // ... the opponents' hands are empty and Aesi has a creature card in its graveyard: it comes to us (the real card, with its Zombies)
    const table = newTable(allDecks);
    const meren = table.games[MEREN];
    table.games[AESI].graveyard = [C.get('Grave Titan')];
    table.startTurnLog(MEREN);
    table.refreshView(MEREN);
    meren.sacrifice(putOnBattlefield(meren, 'Junji, the Midnight Sky'));
    check(
      "Junji: Grave Titan from Aesi's graveyard comes in as the real card (with its two Zombies), we lose 2, Aesi's graveyard is empty",
      [
        names(meren.battlefield),
        meren.myLife,
        table.games[AESI].graveyard.length,
      ],
      [['Grave Titan', 'Zombie', 'Zombie'], 38, 0],
    );
  }
  {
    // the other players' half (U1b step 5b): Blood Artist sees Mike's creature die; Mike's Treasure sacrifice is no
    // creature dying for Syr Konrad, but Carmen sees the sacrifice
    const table = newTable(allDecks);
    const meren = table.games[MEREN];
    const mike = table.games[MIKE];
    putOnBattlefield(meren, 'Blood Artist');
    putOnBattlefield(meren, 'Syr Konrad, the Grim');
    const carmen = putOnBattlefield(meren, 'Carmen, Cruel Skymarcher');
    const elves = putOnBattlefield(mike, 'Llanowar Elves');
    const treasure = new Permanent(TREASURE);
    treasure.token = true;
    mike.putOntoBattlefield(treasure);
    table.startTurnLog(MIKE);
    table.refreshView(MIKE);
    mike.sacrifice(treasure);
    const lifeAfterTreasure = [meren.myLife, meren.life.slice()];
    mike.dies(elves);
    check(
      "Treasure sacrificed: Carmen's counter and 1 life, no Konrad ping; Elves die: Blood Artist drains 1, Konrad pings each",
      [lifeAfterTreasure, carmen.counters, meren.myLife, meren.life],
      [[41, [40, 40, 40]], 1, 42, [38, 39, 39]],
    );
  }

  {
    // Meren's Lavaleaper and Gauntlet of Power do their part for Mike too (U1b step 5b)
    const table = newTable(allDecks);
    const meren = table.games[MEREN];
    const mike = table.games[MIKE];
    for (const game of table.games) game.mayBeAffectedByOtherPlayers = true;
    putOnBattlefield(meren, 'Lavaleaper');
    const gauntlet = putOnBattlefield(meren, 'Gauntlet of Power');
    const chosenColour = meren.chosenColour(gauntlet.card);
    const titan = putOnBattlefield(mike, 'Grave Titan');
    titan.sick = true;
    const swamp = putOnBattlefield(mike, 'Swamp');
    table.refreshView(MIKE);
    mike.tap(swamp, 'B');
    check(
      "Lavaleaper and Gauntlet of Power (black): Mike's sick Titan can attack and is a 7/7, his Swamp makes BBB",
      [chosenColour, mike.canAttack(titan), mike.power(titan), mike.pool.B],
      ['B', true, 7, 3],
    );
  }

  {
    // Ob Nixilis, Unshackled: Mike's Cultivate takes two lands in one search, so he sacrifices one creature and loses
    // 10 life once (U1b step 5b)
    const table = newTable(allDecks);
    const meren = table.games[MEREN];
    const mike = table.games[MIKE];
    putOnBattlefield(meren, 'Ob Nixilis, Unshackled');
    putOnBattlefield(mike, 'Llanowar Elves');
    putOnBattlefield(mike, 'Grave Titan');
    mike.library.unshift(C.get('Forest'), C.get('Forest'));
    table.startTurnLog(MIKE);
    table.refreshView(MIKE);
    resolveLandSearch(mike, C.get('Cultivate'));
    check(
      'Ob Nixilis, Unshackled: one search, one creature sacrificed (the Elves) and 10 life',
      [mike.myLife, names(mike.creatures())],
      [30, ['Grave Titan']],
    );
  }

  {
    // Meren's Sangromancer, Archfiend of Despair, Selvala and Bloodletter of Aclazotz against Mike (U1b step 5b)
    const table = newTable(allDecks);
    const meren = table.games[MEREN];
    const mike = table.games[MIKE];
    const mikeSlot = table.opponentsOf[MEREN].indexOf(MIKE);
    for (const game of table.games) game.mayBeAffectedByOtherPlayers = true;
    for (const name of [
      'Sangromancer',
      'Archfiend of Despair',
      'Selvala, Heart of the Wilds',
      'Bloodletter of Aclazotz',
    ])
      putOnBattlefield(meren, name);
    mike.hand = [C.get('Island'), C.get('Island')];
    table.startTurnLog(MIKE);
    table.currentPlayer = MIKE;
    table.refreshView(MIKE);
    mike.discard(2);
    mike.gainLife(5);
    mike.enter(C.get('Llanowar Elves')); // Meren's creatures are bigger: no card
    const handAfterElves = mike.hand.length;
    mike.enter(C.get('Terastodon')); // a 9/9, bigger than the 6/6 Archfiend: Mike draws
    const handAfterTerastodon = mike.hand.length;
    table.refreshView(MEREN);
    meren.damageOpponent(mikeSlot, 2); // Mike's turn: not doubled
    table.currentPlayer = MEREN;
    meren.damageOpponent(mikeSlot, 2); // Meren's turn: doubled
    check(
      "Sangromancer 3 life per card Mike discards; Mike can't gain life; Selvala draws Mike a card for the biggest creature only; Bloodletter doubles only in Meren's turn",
      [
        meren.myLife,
        mike.myLife,
        handAfterElves,
        handAfterTerastodon,
        meren.life[mikeSlot],
      ],
      [46, 40, 0, 1, 34],
    );
  }

  {
    // Neyith, Rhythm of the Wild, Archon of Cruelty and Glissa (U1b step 5c)
    const table = newTable(allDecks);
    const meren = table.games[MEREN];
    const mike = table.games[MIKE];
    putOnBattlefield(meren, 'Neyith of the Dire Hunt');
    putOnBattlefield(meren, 'Rhythm of the Wild');
    const titan = putOnBattlefield(meren, 'Grave Titan');
    mike.hand = [C.get('Island')];
    putOnBattlefield(mike, 'Llanowar Elves');
    table.startTurnLog(MEREN);
    table.currentPlayer = MEREN;
    table.refreshView(MEREN);
    const handBefore = meren.hand.length;
    meren.onOurCreaturesFightOrBecomeBlocked([titan]);
    const drawnByNeyith = meren.hand.length - handBefore;
    const creatureCountered = meren.podCounters(C.get('Craterhoof Behemoth'));
    meren.enter(C.get('Archon of Cruelty'));
    check(
      'Neyith draws for a blocked creature; Rhythm: creature spells not countered; Archon: sacrifice, discard, 3 life',
      [
        drawnByNeyith,
        creatureCountered,
        mike.hand.length,
        names(mike.creatures()),
        meren.life[table.opponentsOf[MEREN].indexOf(MIKE)],
      ],
      [1, false, 0, [], 37],
    );
  }

  {
    // Siren Stormtamer's "targets you" half (U3): it counters a spell or ability aimed at Mike that would kill him
    const boltMike = (
      mikeLife: number,
      mikeCards: string[],
      cardName: string,
    ) => {
      const table = newTable(allDecks);
      const meren = table.games[MEREN];
      const mike = table.games[MIKE];
      for (const name of mikeCards) putOnBattlefield(mike, name);
      mike.myLife = mikeLife;
      table.startTurnLog(MEREN);
      table.currentPlayer = MEREN;
      table.refreshView(MEREN);
      if (cardName === 'Blood Artist') meren.drainOne(1, cardName);
      else meren.resolve(C.get(cardName));
      return [
        meren.life[table.opponentsOf[MEREN].indexOf(MIKE)],
        meren.myLife,
        names(mike.battlefield.filter((permanent) => !permanent.tapped)),
      ];
    };
    check(
      'Siren Stormtamer: counters a lethal Lightning Bolt ({U}, sacrificed); not one that does not kill; not without {U}; a countered Blood Artist gains nothing',
      [
        boltMike(3, ['Siren Stormtamer', 'Island'], 'Lightning Bolt'),
        boltMike(10, ['Siren Stormtamer', 'Island'], 'Lightning Bolt'),
        boltMike(3, ['Siren Stormtamer'], 'Lightning Bolt'),
        boltMike(1, ['Siren Stormtamer', 'Island'], 'Blood Artist'),
      ],
      [
        [3, 40, []],
        [7, 40, ['Island', 'Siren Stormtamer']],
        [0, 40, ['Siren Stormtamer']],
        [1, 40, []],
      ],
    );
  }

  {
    // a card stolen from a graveyard that has left it in the meantime (seed 125 of the pod Meren, Edgar, Helga,
    // Thantis: a pending mill shuffled Helga's graveyard away): nothing is stolen, no crash
    const table = newTable(allDecks);
    const meren = table.games[MEREN];
    const mike = table.games[MIKE];
    const titan = C.get('Grave Titan');
    mike.graveyard = [titan];
    table.startTurnLog(MEREN);
    table.currentPlayer = MEREN;
    table.refreshView(MEREN);
    const mikeSlot = table.opponentsOf[MEREN].indexOf(MIKE);
    mike.graveyard = [];
    const gone = meren.stealCardFromGraveyard(mikeSlot, titan);
    mike.graveyard = [titan];
    const there = meren.stealCardFromGraveyard(mikeSlot, titan);
    check(
      'stealing a card no longer in the graveyard takes nothing; one still there enters',
      [gone, there?.card.name, mike.graveyard.length],
      [null, 'Grave Titan', 0],
    );
  }

  {
    // Taborax, Will of the Abzan and Burning-Rune Demon (U1b step 5c)
    const table = newTable(allDecks);
    const meren = table.games[MEREN];
    const mike = table.games[MIKE];
    const taborax = putOnBattlefield(meren, "Taborax, Hope's Demise");
    taborax.counters = 5;
    putOnBattlefield(mike, 'Llanowar Elves');
    putOnBattlefield(mike, 'Grave Titan');
    table.startTurnLog(MEREN);
    table.currentPlayer = MEREN;
    table.refreshView(MEREN);
    meren.graveyard = [];
    meren.resolve(C.get('Will of the Abzan')); // no commander, no creature card: the drain mode
    const handBefore = meren.hand.length;
    const graveyardBefore = meren.graveyard.length;
    meren.enter(C.get('Burning-Rune Demon'));
    check(
      'Taborax has lifelink at five counters; Will of the Abzan: Mike sacrifices his biggest creature, loses 3; the Demon: a card to hand and one to graveyard',
      [
        meren.hasOwnKeyword(taborax, 'lifelink'),
        names(mike.creatures()),
        meren.life[table.opponentsOf[MEREN].indexOf(MIKE)],
        meren.hand.length - handBefore,
        meren.graveyard.length - graveyardBefore,
      ],
      [true, ['Llanowar Elves'], 37, 1, 1],
    );
  }

  {
    // Helga's big creatures (U1b step 5c)
    const table = newTable(allDecks);
    const meren = table.games[MEREN];
    const mike = table.games[MIKE];
    const mikeSlot = table.opponentsOf[MEREN].indexOf(MIKE);
    for (const game of table.games) game.mayBeAffectedByOtherPlayers = true;
    putOnBattlefield(meren, "Akroma's Memorial");
    const titan = putOnBattlefield(meren, 'Grave Titan');
    putOnBattlefield(meren, 'It That Betrays');
    const tapped = putOnBattlefield(mike, 'Llanowar Elves');
    tapped.tapped = true;
    mike.hand = [C.get('Island'), C.get('Forest')];
    table.startTurnLog(MEREN);
    table.currentPlayer = MEREN;
    table.refreshView(MEREN);
    const fighter = meren.fighter(titan);
    const mikeLibraryBefore = mike.library.length;
    meren.podExileTopCards(mikeSlot, 5);
    const lifeBefore = meren.myLife;
    meren.enter(C.get('Ob Nixilis, the Ascended'));
    const shield = meren.podShield(
      putOnBattlefield(meren, 'Ulamog, the Defiler'),
    );
    const kozilek = C.get('Kozilek, Butcher of Truth');
    meren.graveyard = [C.get('Island')];
    meren.toGraveyard(kozilek);
    meren.hand = [];
    meren.podManifestFromHand(mikeSlot, 2);
    const treasureLike = putOnBattlefield(mike, 'Sol Ring');
    mike.sacrifice(treasureLike);
    check(
      'Akroma: first strike; exile 5; Ob Nixilis destroys the tapped Elves for 1 life; ward; Kozilek shuffles the graveyard; manifest two; It That Betrays takes the Sol Ring',
      [
        fighter.first,
        mikeLibraryBefore - mike.library.length,
        meren.myLife - lifeBefore,
        shield !== null,
        meren.graveyard.length,
        names(mike.creatures()),
        meren.battlefield.some((p) => p.card.name === 'Sol Ring'),
      ],
      [true, 5, 1, true, 0, ['Manifest', 'Manifest'], true],
    );
  }

  {
    // The Scarab God, Teval's Judgment, Flow State, Pensive Professor (U1b step 5c)
    const table = newTable(allDecks);
    const meren = table.games[MEREN];
    const mike = table.games[MIKE];
    const scarab = putOnBattlefield(meren, 'The Scarab God');
    const professor = putOnBattlefield(meren, 'Pensive Professor');
    putOnBattlefield(meren, "Teval's Judgment");
    for (let i = 0; i < 6; i++) putOnBattlefield(meren, 'Swamp');
    for (let i = 0; i < 6; i++) putOnBattlefield(meren, 'Island');
    mike.graveyard = [C.get('Grave Titan')];
    table.startTurnLog(MEREN);
    table.currentPlayer = MEREN;
    table.refreshView(MEREN);
    meren.hand = [];
    meren.graveyard = [C.get('Opt'), C.get('Damnation')];
    meren.resolve(C.get('Flow State'));
    const handAfterFlowState = meren.hand.length;
    const activated = meren.activateAbility(scarab, 'zombify a creature card');
    const copy = meren.battlefield.find(
      (permanent) => permanent.card.name === 'Grave Titan',
    );
    const handBefore = meren.hand.length;
    meren.addCounters(professor, 1);
    check(
      'Flow State takes two; The Scarab God makes a 4/4 Zombie copy of Mikes Titan; a counter draws the Professor a card',
      [
        handAfterFlowState,
        activated,
        copy && meren.power(copy),
        mike.graveyard.length,
        meren.hand.length - handBefore,
      ],
      [2, true, 4, 0, 1],
    );
  }

  {
    // Caged Sun, Jet Medallion, Doubling Season, Crackle with Power, Terastodon, Ripples of Undeath (U1b step 5d)
    const table = newTable(allDecks);
    const meren = table.games[MEREN];
    const mike = table.games[MIKE];
    putOnBattlefield(meren, 'Caged Sun');
    putOnBattlefield(meren, 'Jet Medallion');
    const swamp = putOnBattlefield(meren, 'Swamp');
    table.startTurnLog(MEREN);
    table.currentPlayer = MEREN;
    table.refreshView(MEREN);
    meren.tap(swamp, 'B');
    const blackPips = meren.pool.B;
    const rrikCost = meren.effectiveCost(
      C.get("K'rrik, Son of Yawgmoth"),
    ).manaValue;
    putOnBattlefield(meren, 'Doubling Season');
    const food = putOnBattlefield(meren, 'Khalni Heart Expedition');
    meren.addCounters(food, 1);
    putOnBattlefield(mike, 'Llanowar Elves');
    putOnBattlefield(mike, 'Grave Titan');
    meren.podDamagePermanents(1, 5, 'Crackle with Power');
    meren.library = [C.get('Island'), C.get('Island'), C.get('Island')];
    meren.graveyard = [];
    meren.myLife = 40;
    meren.hand = [];
    meren.pool.C = 1;
    meren.enterStep('main1');
    check(
      "Caged Sun (black) doubles a Swamp's mana; Jet Medallion cuts K'rrik; Doubling Season doubles a quest counter; Crackle kills the Elves",
      [blackPips, rrikCost, food.counters, names(mike.creatures())],
      [2, 6, 2, ['Grave Titan']],
    );
  }

  {
    // 5e: Buried Alive triggers Sidisi once; extra land drops in the engine's land play; no search into Ob Nixilis
    const table = newTable(allDecks);
    const meren = table.games[MEREN];
    const mike = table.games[MIKE];
    putOnBattlefield(meren, 'Sidisi, Brood Tyrant');
    meren.library.unshift(C.get('Grave Titan'), C.get('Llanowar Elves'));
    table.startTurnLog(MEREN);
    table.currentPlayer = MEREN;
    table.refreshView(MEREN);
    meren.resolve(C.get('Buried Alive'));
    const zombies = meren
      .creatures()
      .filter((permanent) => permanent.card.name === 'Zombie').length;
    meren.hand = [C.get('Swamp'), C.get('Forest'), C.get('Island')];
    meren.extraLandDropsThisTurn = 1;
    meren.landDropsUsed = 0;
    meren.playLand();
    const landsInHand = meren.hand.length;
    putOnBattlefield(mike, 'Ob Nixilis, Unshackled');
    const lifeBefore = meren.myLife;
    meren.doTutor(() => true, false);
    check(
      'Buried Alive: one Zombie from Sidisi; two land drops play two lands; no tutor while Mike has Ob Nixilis, Unshackled',
      [zombies, landsInHand, meren.myLife - lifeBefore],
      [1, 1, 0],
    );
  }

  const wrong = checks.filter(
    ([, actual, expected]) =>
      JSON.stringify(actual) !== JSON.stringify(expected),
  );
  for (const [label, actual, expected] of checks) {
    const isGood = JSON.stringify(actual) === JSON.stringify(expected);
    if (!isGood)
      console.log(
        `BAD ${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`,
      );
  }
  const isGood = wrong.length === 0;
  console.log(
    `${isGood ? 'OK ' : 'BAD'} pod cards (step 11, T4): ${wrong.length} wrong of ${checks.length}`,
  );
  return isGood;
}
