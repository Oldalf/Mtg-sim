/**
 * Checks of activated and loyalty abilities (U1b step 5a, rules 602 and 606; engine/game/activated-abilities.ts):
 * a planeswalker enters with its loyalty, uses one loyalty ability a turn, can't pay more loyalty than it has, and
 * goes to the graveyard at 0; Druid Class levels up in order, Khalni Heart Expedition needs three quest counters,
 * Expedition Map taps and is sacrificed for a land to hand; a Food costs {1} less with Sam, Shire Terrace can't pay its own {1}, and Peregrin Took's added Food enters untapped.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Rng } from '../util/rng';
import { Deck } from '../run/runner';
import { Permanent } from '../game/game-types';
import { FLYING_VAMPIRE, FOOD, HALFLING, TREASURE } from '../cards/tokens';

const DELLIAN_FEL = 'Professor Dellian Fel';

function newGame(allDecks: Record<string, Deck>) {
  const deck = allDecks.goldfish;
  const game = new deck.Game(
    [],
    new Array(40).fill('Island'),
    new Rng(1),
    { ...deck.config },
    false,
  );
  game.mayHaveStaticEffects = true;
  return game;
}

function putOnBattlefield(
  game: ReturnType<typeof newGame>,
  cardName: string,
): Permanent {
  const card = C.get(cardName);
  const permanent = new Permanent(card, card.land);
  permanent.sick = false;
  game.putOntoBattlefield(permanent);
  return permanent;
}

function putPlaneswalkerOnBattlefield(
  game: ReturnType<typeof newGame>,
): Permanent {
  const permanent = new Permanent(C.get(DELLIAN_FEL));
  game.putOntoBattlefield(permanent);
  return permanent;
}

export function runPlaneswalkerTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const game = newGame(allDecks);
    const dellianFel = putPlaneswalkerOnBattlefield(game);
    check('a planeswalker enters with its loyalty', dellianFel.loyalty, 5);
    const lifeBefore = game.myLife;
    check(
      'a loyalty ability is activated',
      game.activateAbility(dellianFel, '+2'),
      true,
    );
    check(
      'it adds its loyalty and resolves',
      [dellianFel.loyalty, game.myLife - lifeBefore],
      [7, 3],
    );
    check(
      'one loyalty ability a turn',
      game.activateAbility(dellianFel, '0'),
      false,
    );
    game.beginNewTurn();
    check(
      'the next turn it may use one again',
      game.activateAbility(dellianFel, '0'),
      true,
    );
  }
  {
    const game = newGame(allDecks);
    const dellianFel = putPlaneswalkerOnBattlefield(game);
    dellianFel.loyalty = 2;
    check(
      "it can't pay more loyalty than it has",
      game.activateAbility(dellianFel, '-3'),
      false,
    );
    dellianFel.loyalty = 3;
    game.activateAbility(dellianFel, '-3');
    check(
      'at 0 loyalty it goes to the graveyard',
      [
        game.isOnBattlefield(DELLIAN_FEL),
        game.graveyard.map((card) => card.name),
      ],
      [false, [DELLIAN_FEL]],
    );
  }

  {
    const game = newGame(allDecks);
    for (let i = 0; i < 6; i++) putOnBattlefield(game, 'Forest');
    const druidClass = putOnBattlefield(game, 'Druid Class');
    druidClass.counters = 1;
    check(
      "Druid Class: level 3 can't come before level 2",
      game.activateAbility(druidClass, 'level 3'),
      false,
    );
    check(
      'Druid Class: level 2 for {2}{G}',
      [game.activateAbility(druidClass, 'level 2'), druidClass.counters],
      [true, 2],
    );
  }
  {
    const game = newGame(allDecks);
    const expedition = putOnBattlefield(game, 'Khalni Heart Expedition');
    expedition.counters = 2;
    check(
      'Khalni Heart Expedition: not with two quest counters',
      game.activateAbility(expedition, 'two basics'),
      false,
    );
    expedition.counters = 3;
    game.activateAbility(expedition, 'two basics');
    check(
      'Khalni Heart Expedition: with three, two basics onto the battlefield, tapped',
      [
        game.isOnBattlefield('Khalni Heart Expedition'),
        game.battlefield.filter(
          (permanent) => permanent.land?.basic && permanent.tapped,
        ).length,
      ],
      [false, 2],
    );
  }
  {
    const game = newGame(allDecks);
    for (let i = 0; i < 2; i++) putOnBattlefield(game, 'Island');
    const map = putOnBattlefield(game, 'Expedition Map');
    game.activateAbility(map, 'land');
    check(
      'Expedition Map: {2}, sacrificed, a land to hand',
      [
        game.isOnBattlefield('Expedition Map'),
        game.hand.filter((card) => card.land !== null).length,
      ],
      [false, 1],
    );
  }
  {
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Island');
    const [food] = game.createTokens(FOOD);
    check(
      'a Food costs {2}: one Island is not enough',
      game.activateAbility(food, 'eat'),
      false,
    );
    putOnBattlefield(game, 'Sam, Loyal Attendant');
    const lifeBefore = game.myLife;
    check(
      'with Sam out it costs {1}: eaten for 3 life',
      [game.activateAbility(food, 'eat'), game.myLife - lifeBefore],
      [true, 3],
    );
  }
  {
    const game = newGame(allDecks);
    const terrace = putOnBattlefield(game, 'Shire Terrace');
    check(
      "Shire Terrace taps first: it can't pay its own {1}",
      game.activateAbility(terrace, 'basic land'),
      false,
    );
    putOnBattlefield(game, 'Island');
    game.activateAbility(terrace, 'basic land');
    check(
      'Shire Terrace: sacrificed for a tapped basic',
      [
        game.isOnBattlefield('Shire Terrace'),
        game.battlefield.filter((permanent) => permanent.card.land?.basic)
          .length,
      ],
      [false, 2],
    );
  }
  {
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Peregrin Took');
    const tokens = game.createTokens(TREASURE, 1, { tapped: true });
    check(
      "a tapped Treasure: Peregrin Took's added Food enters untapped",
      tokens.map((token) => [token.card.name, token.tapped]),
      [
        ['Treasure', true],
        ['Food', false],
      ],
    );
  }

  {
    const game = newGame(allDecks);
    const seer = putOnBattlefield(game, 'Viscera Seer');
    check(
      'Viscera Seer: no other creature, nothing to sacrifice by default',
      game.activateAbility(seer, 'scry'),
      false,
    );
    check(
      'Viscera Seer: the deck may sacrifice the Seer itself',
      [game.activateAbility(seer, 'scry', [seer]), game.graveyard.length],
      [true, 1],
    );
  }
  {
    const game = newGame(allDecks);
    const zealot = putOnBattlefield(game, 'Umbral Collar Zealot');
    game.createTokens(TREASURE);
    check(
      'Umbral Collar Zealot: no other creature, so an artifact',
      [
        game.activateAbility(zealot, 'surveil'),
        game.isOnBattlefield('Treasure'),
      ],
      [true, false],
    );
  }
  {
    const game = newGame(allDecks);
    const feeder = putOnBattlefield(game, 'Carrion Feeder');
    const yahenni = putOnBattlefield(game, 'Yahenni, Undying Partisan');
    const elves = putOnBattlefield(game, 'Llanowar Elves');
    game.activateAbility(feeder, 'counter', [elves]);
    const feederCounters = feeder.counters;
    game.activateAbility(yahenni, 'indestructible', [feeder]);
    check(
      'Carrion Feeder grows from a sacrifice; Yahenni is indestructible after one',
      [
        feederCounters,
        game.isOnBattlefield('Llanowar Elves'),
        game.isOnBattlefield('Carrion Feeder'),
        game.hasOwnKeyword(yahenni, 'indestructible'),
      ],
      [1, false, false, true],
    );
  }
  {
    const game = newGame(allDecks);
    const seer = putOnBattlefield(game, 'Viscera Seer');
    const altar = putOnBattlefield(game, "Ashnod's Altar");
    const [treasure] = game.createTokens(TREASURE);
    const elves = putOnBattlefield(game, 'Llanowar Elves');
    check(
      'Viscera Seer takes a creature, not a Treasure',
      game.activateAbility(seer, 'scry', [treasure]),
      false,
    );
    game.activateAbility(altar, 'mana', [elves]);
    check("Ashnod's Altar: a creature for {C}{C}", game.pool.C, 2);
  }
  {
    const game = newGame(allDecks);
    const evereth = putOnBattlefield(game, 'Evereth, Viceroy of Plunder');
    const [treasure] = game.createTokens(TREASURE);
    game.activateAbility(evereth, 'counter', [treasure]);
    check(
      'Evereth: a Treasure gives a counter and lifelink this turn',
      [evereth.counters, game.hasOwnKeyword(evereth, 'lifelink')],
      [1, true],
    );
  }
  {
    const game = newGame(allDecks);
    const keeper = putOnBattlefield(game, 'Bloodline Keeper');
    putOnBattlefield(game, 'Swamp');
    putOnBattlefield(game, 'Swamp');
    check(
      'Bloodline Keeper: one Vampire is not enough to transform',
      game.activateAbility(keeper, 'transform'),
      false,
    );
    game.activateAbility(keeper, 'vampire');
    for (let i = 0; i < 3; i++) game.createTokens(FLYING_VAMPIRE);
    check(
      'Bloodline Keeper: {T} makes a 2/2 flyer; with five Vampires it transforms',
      [keeper.tapped, game.activateAbility(keeper, 'transform')],
      [true, true],
    );
  }
  {
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Pristine Talisman');
    const goose = putOnBattlefield(game, 'Gilded Goose');
    const lifeBefore = game.myLife;
    check(
      'Gilded Goose makes no mana without a Food',
      game.manaSourceKind(goose),
      null,
    );
    game.createTokens(FOOD);
    check(
      'Gilded Goose and Pristine Talisman pay {2}: a Food eaten, 1 life gained',
      [
        game.pay(new C.Cost(2)),
        game.foodsOnBattlefield().length,
        game.myLife - lifeBefore,
      ],
      [true, 0, 1],
    );
  }
  {
    const game = newGame(allDecks);
    const hobbits = putOnBattlefield(game, 'The Notary Hobbits');
    game.createTokens(HALFLING, 2);
    hobbits.sick = true;
    const kindWhenSick = game.manaSourceKind(hobbits);
    hobbits.sick = false;
    check(
      'The Notary Hobbits: no mana the turn they enter, then {C} per Halfling',
      [kindWhenSick, game.manaSourceKind(hobbits)],
      [null, 'C3'],
    );
  }
  {
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Sam, Loyal Attendant');
    putOnBattlefield(game, 'Loyal Drake');
    game.enterStep('combat');
    check(
      'beginning of combat: Sam makes a Food; Loyal Drake draws nothing without our commander',
      [game.foodsOnBattlefield().length, game.hand.length],
      [1, 0],
    );
  }
  {
    const game = newGame(allDecks);
    game.putCards(
      [C.get('Llanowar Elves'), C.get('Gilded Goose')],
      'graveyard',
    );
    const lifeBefore = game.myLife;
    putOnBattlefield(game, 'Swamp');
    putOnBattlefield(game, 'Swamp');
    putOnBattlefield(game, 'Swamp');
    const incursion = C.get('Crypt Incursion');
    game.putCard(incursion, 'hand');
    game.castInstantOrSorcery(incursion);
    check(
      'Crypt Incursion (goldfish: our graveyard): two creature cards exiled, 6 life',
      [
        game.graveyard.filter((card) => card.isCreature).length,
        game.myLife - lifeBefore,
      ],
      [0, 6],
    );
  }
  {
    const game = newGame(allDecks);
    for (const land of ['Forest', 'Plains', 'Forest', 'Forest'])
      putOnBattlefield(game, land);
    const cotton = C.get('Farmer Cotton');
    game.putCard(cotton, 'hand');
    check(
      'Farmer Cotton cast with X = 2 ({2}{G}{W}): two Halflings and two Foods',
      [
        game.castPermanentWithX(cotton, 2),
        game.battlefield.filter((permanent) => permanent.card === HALFLING)
          .length,
        game.foodsOnBattlefield().length,
        game.xOfSpellBeingCast,
      ],
      [true, 2, 2, 0],
    );
  }
  {
    const game = newGame(allDecks);
    const rites = putOnBattlefield(game, 'Vampiric Rites');
    putOnBattlefield(game, 'Llanowar Elves');
    putOnBattlefield(game, 'Island');
    check(
      'Vampiric Rites costs {1}{B}: an Island is not enough',
      game.activateAbility(rites, 'draw'),
      false,
    );
    putOnBattlefield(game, 'Swamp');
    const lifeBefore = game.myLife;
    check(
      'Vampiric Rites: a creature for 1 life and a card',
      [
        game.activateAbility(rites, 'draw'),
        game.myLife - lifeBefore,
        game.hand.length,
        game.isOnBattlefield('Llanowar Elves'),
      ],
      [true, 1, 1, false],
    );
  }
  {
    const game = newGame(allDecks);
    const elder = putOnBattlefield(game, 'Sakura-Tribe Elder');
    game.activateAbility(elder, 'basic land');
    check(
      'Sakura-Tribe Elder: sacrificed for a tapped basic',
      [
        game.isOnBattlefield('Sakura-Tribe Elder'),
        game.battlefield.map((permanent) => [
          permanent.card.name,
          permanent.tapped,
        ]),
      ],
      [false, [['Island', true]]],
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
    `${isGood ? 'OK ' : 'BAD'} planeswalkers and activated abilities: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
