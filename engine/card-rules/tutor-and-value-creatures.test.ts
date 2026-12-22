/**
 * Checks of the tutor and value cards of PLAN task 7 (Etali, Sisay): Imperial Recruiter, Cream of the Crop, Hellkite
 * Courser, Geosurge, _____ Goblin, Wan Shi Tong and Touch the Spirit Realm (as an answer in a pod) and Colossal Skyturtle's channel.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { ANSWERS } from '../game/answers';
import { Deck } from '../run/runner';
import { newGame, putOnBattlefield } from './merged-cards.test';
import { podSpec, seatPlayers } from '../pod/pod';
import { opponentSearchTriggers } from './card-rules';

const COMMANDER = 'Etali, Primal Conqueror';

export function runTutorAndValueCreatureTests(
  allDecks: Record<string, Deck>,
): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const game = newGame(allDecks, ['Apex Altisaur', 'Birds of Paradise']);
    game.enter(C.get('Imperial Recruiter'), 'hand');
    check(
      'Imperial Recruiter: finds a creature with power 2 or less (Birds of Paradise), not the big one',
      game.hand.map((card) => card.name),
      ['Birds of Paradise'],
    );
  }
  {
    const game = newGame(allDecks);
    game.library = ['Sol Ring', 'Island', 'Sol Ring', 'Sol Ring'].map(C.get);
    putOnBattlefield(game, 'Cream of the Crop');
    game.enter(C.get('Apex Altisaur'), 'hand');
    const library = game.library.map((card) => card.name);
    check(
      'Cream of the Crop: a creature with power 10 enters, the card the game values most of the top cards (a land by default) goes on top and the others to the bottom',
      [library[0], library[library.length - 1], library.length],
      ['Island', 'Sol Ring', 4],
    );
  }
  {
    const game = newGame(allDecks);
    game.command = [C.get(COMMANDER)];
    const commandCastsBefore = game.commandCasts.length;
    game.enter(C.get('Hellkite Courser'), 'hand');
    const commander = game.findPermanent(COMMANDER);
    check(
      'Hellkite Courser: the commander enters from the command zone with haste, no cast (no commander tax)',
      [
        !!commander,
        commander?.sick,
        game.commandCasts.length - commandCastsBefore,
      ],
      [true, false, 0],
    );
    game.endStepTriggersOfTheGame();
    check(
      'Hellkite Courser: the commander returns to the command zone at the end step',
      [game.isOnBattlefield(COMMANDER), game.command.map((card) => card.name)],
      [false, [COMMANDER]],
    );
  }
  {
    const game = newGame(allDecks);
    for (let i = 0; i < 4; i++) putOnBattlefield(game, 'Mountain');
    const geosurge = C.get('Geosurge');
    game.hand = [geosurge];
    game.castInstantOrSorcery(geosurge);
    check('Geosurge: seven red mana', game.pool.R, 7);
  }
  {
    const game = newGame(allDecks);
    game.enter(C.get('_____ Goblin'), 'hand');
    check(
      '_____ Goblin: enters and adds 4 to 6 red mana (a d20, as on MTGO)',
      game.pool.R >= 4 && game.pool.R <= 6,
      true,
    );
  }
  {
    const game = newGame(allDecks);
    for (let i = 0; i < 6; i++) putOnBattlefield(game, 'Island');
    const wanShiTong = C.get('Wan Shi Tong, Librarian');
    game.hand = [wanShiTong];
    game.castPermanentWithX(wanShiTong, 4);
    const onBattlefield = game.findPermanent(wanShiTong.name);
    check(
      'Wan Shi Tong, Librarian cast for X=4: four counters, draws half X (two cards)',
      [onBattlefield?.counters, game.hand.length],
      [4, 2],
    );
    opponentSearchTriggers(game, 1);
    check(
      'Wan Shi Tong, Librarian: an opponent searching its library gives it a counter and draws a card',
      [onBattlefield?.counters, game.hand.length],
      [5, 3],
    );
  }
  {
    const game = newGame(allDecks);
    for (const landName of ['Forest', 'Forest', 'Forest'])
      putOnBattlefield(game, landName);
    const skyturtle = C.get('Colossal Skyturtle');
    game.hand = [skyturtle];
    game.graveyard = [C.get('Sol Ring')];
    const isChannelled = game.activateFromHand(
      skyturtle,
      'return from graveyard',
    );
    check(
      'Colossal Skyturtle channel {2}{G}: discarded, pays three mana and returns the graveyard card to hand',
      [
        isChannelled,
        game.hand.map((card) => card.name),
        game.graveyard.map((card) => card.name),
      ],
      [true, ['Sol Ring'], ['Colossal Skyturtle']],
    );
  }
  {
    const spec = podSpec(allDecks, ['sisay', 'gale', 'meren', 'aesi'], 17, {});
    const table = seatPlayers(allDecks, spec, 1, false);
    const sisay = table.games[0];
    const gale = table.games[1];
    sisay.battlefield = [];
    putOnBattlefield(sisay, 'Island');
    putOnBattlefield(sisay, 'Island');
    putOnBattlefield(gale, 'Apex Altisaur');
    const skyturtle = C.get('Colossal Skyturtle');
    sisay.hand = [skyturtle];
    table.startTurnLog(0);
    table.refreshView(0);
    const isChannelledOnSmallCreature = sisay.activateFromHand(
      skyturtle,
      'bounce a creature',
    );
    const galeCommander = gale.command[0].name;
    gale.takeCard(gale.command[0], 'command');
    putOnBattlefield(gale, galeCommander);
    table.refreshView(0);
    const isChannelled = sisay.activateFromHand(skyturtle, 'bounce a creature');
    check(
      'Colossal Skyturtle channel {1}{U} in a pod: only a threat (here the commander) goes back, a creature its owner values little stays',
      [
        isChannelledOnSmallCreature,
        isChannelled,
        gale.isOnBattlefield(galeCommander),
        gale.isOnBattlefield('Apex Altisaur'),
      ],
      [false, true, false, true],
    );
  }
  {
    const touch = ANSWERS['Touch the Spirit Realm'];
    check(
      'Touch the Spirit Realm: exiles a creature or artifact at sorcery speed',
      [touch.kind, touch.instant, touch.how, touch.hits],
      ['removal', false, 'exile', ['creature', 'artifact']],
    );
  }

  const wrong = checks
    .map(([label, actual, expected]): [string, string, string] => [
      label,
      JSON.stringify(actual),
      JSON.stringify(expected),
    ])
    .filter(([, actual, expected]) => actual !== expected)
    .map(
      ([label, actual, expected]) =>
        `${label}: ${actual}, expected ${expected}`,
    );
  const isGood = wrong.length === 0;
  console.log(
    `${isGood ? 'OK ' : 'BAD'} tutor and value creatures: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
