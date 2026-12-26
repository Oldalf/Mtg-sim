/**
 * Checks of the creatures of the cEDH Gale decks: Spellseeker, Micromancer, Archaeomancer, Scholar of the Ages,
 * Snapcaster Mage, Ledger Shredder, Windrider Wizard, Glen Elendra Archmage, Baral, Valley Floodcaller, Griselbrand,
 * Grief and Bitterblossom. Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { beginNextTurn } from '../game/turn';
import {
  castWithEvoke,
  castWithGrantedFlashback,
} from '../game/alternative-casts';
import { Deck } from '../run/runner';
import { Game } from '../game/game';
import { podSpec, seatPlayers } from '../pod/pod';
import { rulesOf } from './card-rules';
import { drawWithGriselbrandAsOftenAsChosen } from './black-creatures';
import { newGame, putOnBattlefield } from './merged-cards.test';

const names = (cards: C.CardDef[]) => cards.map((card) => card.name);

export function runBlueAndBlackCreatureTests(
  allDecks: Record<string, Deck>,
): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const game = newGame(allDecks, ['Time Warp', 'Mana Drain']);
    game.enter(C.get('Spellseeker'), 'hand');
    check(
      'Spellseeker: finds an instant or sorcery with mana value 2 or less (Mana Drain, not Time Warp)',
      [
        names(game.hand),
        game.library.map((card) => card.name).includes('Time Warp'),
      ],
      [['Mana Drain'], true],
    );
  }
  {
    const game = newGame(allDecks, ['Mana Drain', 'Brainstorm']);
    const copy = C.makeTokenCopy(C.get('Micromancer'), {
      power: 1,
      toughness: 1,
    });
    game.createTokens(copy, 2);
    check(
      'Micromancer: two token copies each find a card with mana value 1 (the token copies trigger as permanents), only Brainstorm qualifies',
      names(game.hand),
      ['Brainstorm'],
    );
  }
  {
    const game = newGame(allDecks);
    game.graveyard = ['Brainstorm', 'Birds of Paradise'].map(C.get);
    game.enter(C.get('Archaeomancer'), 'hand');
    check(
      'Archaeomancer: returns an instant or sorcery, not the creature',
      [names(game.hand), names(game.graveyard)],
      [['Brainstorm'], ['Birds of Paradise']],
    );
    const sawCopies = C.makeTokenCopy(C.get('Archaeomancer'), {
      power: 2,
      toughness: 2,
    });
    game.graveyard = ['Ponder', 'Doomsday'].map(C.get);
    game.hand = [];
    game.createTokens(sawCopies, 2);
    check(
      'Archaeomancer: two token copies (Saw in Half) return a spell each',
      names(game.hand).sort(),
      ['Doomsday', 'Ponder'],
    );
  }
  {
    const game = newGame(allDecks);
    game.graveyard = [
      'Brainstorm',
      'Ponder',
      'Counterspell',
      'Birds of Paradise',
    ].map(C.get);
    game.enter(C.get('Scholar of the Ages'), 'hand');
    check(
      'Scholar of the Ages: returns two instant or sorcery cards',
      [game.hand.length, game.graveyard.length],
      [2, 2],
    );
  }
  {
    const game = newGame(allDecks);
    game.pool.B = 3;
    game.hand = [C.get('Persist'), C.get('Sacrifice')];
    game.graveyard = [C.get('Scholar of the Ages')];
    game.castInstantOrSorcery(C.get('Persist'));
    check(
      'Scholar of the Ages: Persist is in the graveyard as her trigger resolves, so it returns itself',
      names(game.hand),
      ['Sacrifice', 'Persist'],
    );
    game.castInstantOrSorcery(C.get('Sacrifice'));
    check(
      'Sacrifice: seven black mana for Scholar of the Ages',
      [game.pool.B, game.isOnBattlefield('Scholar of the Ages')],
      [7, false],
    );
  }
  {
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Island');
    game.graveyard = [C.get('Ponder'), C.get('Birds of Paradise')];
    game.enter(C.get('Snapcaster Mage'), 'hand');
    const ponder = C.get('Ponder');
    const granted = names(game.cardsWithGrantedFlashback);
    const wasCast = castWithGrantedFlashback(game, ponder);
    check(
      'Snapcaster Mage: Ponder gains flashback, is cast for its mana cost and exiled',
      [
        granted,
        wasCast,
        game.graveyard.includes(ponder),
        game.exile.includes(ponder),
        game.cardsWithGrantedFlashback.length,
      ],
      [['Ponder'], true, false, true, 0],
    );
    game.graveyard = [C.get('Brainstorm')];
    game.cardsWithGrantedFlashback = [C.get('Brainstorm')];
    beginNextTurn(game);
    check(
      'Snapcaster Mage: the flashback ends with the turn',
      castWithGrantedFlashback(game, C.get('Brainstorm')),
      false,
    );
  }
  {
    const game = newGame(allDecks);
    const shredder = putOnBattlefield(game, 'Ledger Shredder');
    game.hand = [C.get('Sol Ring')];
    game.weCastSpell(C.get('Ponder'));
    const countersAfterFirst = shredder.counters;
    game.weCastSpell(C.get('Brainstorm'));
    check(
      'Ledger Shredder: our second spell this turn connives (draw, discard the nonland card, +1/+1 counter)',
      [countersAfterFirst, shredder.counters, names(game.graveyard)],
      [0, 1, ['Sol Ring']],
    );
  }
  {
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Windrider Wizard');
    game.hand = [C.get('Sol Ring')];
    game.weCastSpell(C.get('Grave Titan'));
    const afterCreature = names(game.graveyard);
    game.weCastSpell(C.get('Ponder'));
    check(
      'Windrider Wizard: loots on an instant (not on a creature spell that is no Wizard)',
      [afterCreature, names(game.graveyard), game.hand.length],
      [[], ['Sol Ring'], 1],
    );
  }
  {
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Baral, Chief of Compliance');
    game.hand = [C.get('Sol Ring')];
    game.weCounteredSpell(C.get('Mana Drain'), C.get('Time Warp'));
    check(
      'Baral: a counterspell of ours countered a spell, we loot',
      names(game.graveyard),
      ['Sol Ring'],
    );
  }
  {
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Island');
    const glen = putOnBattlefield(game, 'Glen Elendra Archmage');
    const timeWalk = C.get('Time Walk');
    const countersAgainst = [
      game.boardCountersAgainst(timeWalk).length,
      game.boardCountersAgainst(C.get('Grave Titan')).length,
    ];
    const first = game.useBoardCounter(glen, timeWalk);
    const returned = game.battlefield.find(
      (permanent) => permanent.card.name === 'Glen Elendra Archmage',
    );
    check(
      'Glen Elendra Archmage: counters a noncreature spell, not a creature spell; persist brings it back once with a -1/-1 counter',
      [countersAgainst, first, returned?.counters, returned === glen],
      [[1, 0], true, -1, false],
    );
    putOnBattlefield(game, 'Island');
    game.useBoardCounter(returned!, timeWalk);
    check(
      'Glen Elendra Archmage: with a -1/-1 counter it stays dead',
      [
        game.battlefield.some(
          (permanent) => permanent.card.name === 'Glen Elendra Archmage',
        ),
        names(game.graveyard).includes('Glen Elendra Archmage'),
      ],
      [false, true],
    );
  }
  {
    const game = newGame(allDecks);
    const floodcaller = putOnBattlefield(game, 'Valley Floodcaller');
    const birds = putOnBattlefield(game, 'Birds of Paradise');
    const titan = putOnBattlefield(game, 'Grave Titan');
    floodcaller.tapped = birds.tapped = true;
    game.weCastSpell(C.get('Grave Titan'));
    const afterCreature = [birds.tapped, game.power(birds)];
    game.weCastSpell(C.get('Ponder'));
    check(
      'Valley Floodcaller: a noncreature spell untaps and pumps Birds and Otters (itself), not other creatures',
      [
        afterCreature,
        birds.tapped,
        game.power(birds),
        floodcaller.tapped,
        game.power(titan),
      ],
      [[true, 0], false, 1, false, 6],
    );
  }
  {
    const game = newGame(allDecks);
    const griselbrand = putOnBattlefield(game, 'Griselbrand');
    game.myLife = 40;
    game.library = new Array(40).fill(C.get('Island'));
    const times = drawWithGriselbrandAsOftenAsChosen(game, griselbrand);
    check(
      'Griselbrand: by default as often as life and library allow (5 times: 35 life, 35 cards)',
      [times, game.myLife, game.hand.length],
      [5, 5, 35],
    );
    game.myLife = 7;
    check(
      'Griselbrand: at 7 life the ability is not activated',
      game.activateAbility(griselbrand, 'draw seven'),
      false,
    );
  }
  {
    const game = newGame(allDecks);
    const grief = C.get('Grief');
    const entomb = C.get('Entomb');
    game.hand = [grief, C.get('Island'), entomb];
    (game as Game<unknown>).goldfishAnswers = [
      'Swords to Plowshares',
      'Force of Will',
    ];
    const wasCast = castWithEvoke(game, grief);
    check(
      'Grief: evoked by exiling a black card (Entomb); the opponent loses a held counterspell; Grief is sacrificed',
      [
        wasCast,
        game.exile.includes(entomb),
        game.graveyard.includes(grief),
        (game as Game<unknown>).goldfishAnswers,
      ],
      [true, true, true, ['Swords to Plowshares']],
    );
    game.hand = [grief, C.get('Island')];
    check(
      'Grief: no black card to exile, no evoke',
      castWithEvoke(game, grief),
      false,
    );
  }
  {
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Bitterblossom');
    const life = game.myLife;
    game.upkeep();
    const faerie = game.battlefield.find(
      (permanent) => permanent.card.name === 'Faerie Rogue',
    );
    check(
      'Bitterblossom: at upkeep we lose 1 life and get a 1/1 flying Faerie Rogue',
      [
        life - game.myLife,
        !!faerie,
        faerie && game.hasOwnKeyword(faerie, 'flying'),
      ],
      [1, true, true],
    );
  }
  {
    // a pod: the real hands and the real second spell of an opponent
    const spec = podSpec(allDecks, ['mike', 'meren', 'gale', 'aesi'], 17, {
      pod_answers: false,
    });
    const table = seatPlayers(allDecks, spec, 1, false);
    const [, meren, gale] = table.games;
    table.startTurnLog(1);
    table.refreshView(1);
    gale.hand = ['Island', 'Force of Will', 'Grave Titan'].map(C.get);
    const taken = meren.opponentDiscardsCardWeChoose(
      table.opponentsOf[1].indexOf(2),
      (card) => card.land === null,
      'Grief',
    );
    const holder = table.games.find((game) => game.graveyard.includes(taken!));
    check(
      'Grief in a pod: the opponent reveals its hand and discards the card we choose (an answer first, no land)',
      [taken?.name ?? null, holder !== undefined],
      ['Force of Will', true],
    );
    const shredder = putOnBattlefield(meren, 'Ledger Shredder');
    meren.library = new Array(20).fill(C.get('Island'));
    meren.hand = [C.get('Sol Ring')];
    const rules = rulesOf(shredder.card)!;
    const casterGame = table.games[2];
    rules.onOpponentCasts!(meren, shredder, C.get('Ponder'), casterGame, 0);
    const countersAfterFirst = shredder.counters;
    rules.onOpponentCasts!(meren, shredder, C.get('Brainstorm'), casterGame, 0);
    check(
      "Ledger Shredder in a pod: an opponent's second spell connives, the first does not",
      [countersAfterFirst, shredder.counters],
      [0, 1],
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
    `${isGood ? 'OK ' : 'BAD'} blue and black creatures: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
