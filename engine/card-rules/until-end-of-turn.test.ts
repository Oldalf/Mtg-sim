/**
 * Checks of the until-end-of-turn effects (U1b step 5a): Craterhoof Behemoth, Become the Avalanche, Pyrewood
 * Gearhulk, Zopandrel, Goreclaw's attack and Sozin's Comet; Life // Death and Yawgmoth's Will. Each effect is on the creatures there when it happens, and
 * cleanup ends it.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Rng } from '../util/rng';
import { Deck } from '../run/runner';
import { Permanent } from '../game/game-types';
import { addFirebendingMana } from '../game/firebending';
import {
  cardsCastableFromGraveyardThisTurn,
  landsPlayableFromGraveyard,
} from '../game/graveyard-casting';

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
type TestGame = ReturnType<typeof newGame>;

function putOnBattlefield(game: TestGame, cardName: string): Permanent {
  const permanent = new Permanent(C.get(cardName));
  permanent.sick = false;
  game.putOntoBattlefield(permanent);
  return permanent;
}

function putLandOnBattlefield(game: TestGame, cardName: string): Permanent {
  const card = C.get(cardName);
  const permanent = new Permanent(card, card.land);
  permanent.sick = false;
  game.putOntoBattlefield(permanent);
  return permanent;
}

/** Puts the card in hand and casts it. */
function castFromHand(game: TestGame, cardName: string): boolean {
  const card = C.get(cardName);
  game.hand.push(card);
  return game.castInstantOrSorcery(card);
}

const powerAndToughness = (game: TestGame, permanent: Permanent) => [
  game.power(permanent),
  game.toughness(permanent),
];

export function runUntilEndOfTurnTests(
  allDecks: Record<string, Deck>,
): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const game = newGame(allDecks);
    const elves = putOnBattlefield(game, 'Llanowar Elves');
    putOnBattlefield(game, 'Sakura-Tribe Elder');
    const craterhoof = game.enter(C.get('Craterhoof Behemoth'));
    check(
      'Craterhoof: +3/+3 and trample for each of our 3 creatures',
      [
        powerAndToughness(game, elves),
        game.power(craterhoof),
        game.hasOwnKeyword(elves, 'trample'),
      ],
      [[4, 4], 8, true],
    );
    const later = game.enter(C.get('Aggressive Mammoth'));
    check(
      'Craterhoof: a creature that enters later does not get it',
      game.power(later),
      8,
    );
    game.endUntilEndOfTurnEffects();
    check(
      'Craterhoof: cleanup ends it',
      [powerAndToughness(game, elves), game.hasOwnKeyword(elves, 'trample')],
      [[1, 1], false],
    );
  }
  {
    const game = newGame(allDecks);
    const mammoth = putOnBattlefield(game, 'Aggressive Mammoth');
    const elves = putOnBattlefield(game, 'Llanowar Elves');
    game.hand = [];
    game.resolve(C.get('Become the Avalanche'));
    check(
      'Become the Avalanche: a card for the 8-power Mammoth, then +1/+1 for the one card in hand',
      [game.hand.length, game.power(mammoth), game.power(elves)],
      [1, 9, 2],
    );
  }
  {
    const game = newGame(allDecks);
    const elves = putOnBattlefield(game, 'Llanowar Elves');
    const gearhulk = game.enter(C.get('Pyrewood Gearhulk'));
    check(
      'Pyrewood Gearhulk: the others get +2/+2, vigilance and menace, not the Gearhulk',
      [
        powerAndToughness(game, elves),
        game.hasOwnKeyword(elves, 'menace'),
        game.hasOwnKeyword(elves, 'vigilance'),
        game.power(gearhulk),
      ],
      [[3, 3], true, true, 7],
    );
  }
  {
    const game = newGame(allDecks);
    const elves = putOnBattlefield(game, 'Llanowar Elves');
    putOnBattlefield(game, 'Zopandrel, Hunger Dominus');
    game.giveUntilEndOfTurn(elves, { power: 2, toughness: 2 });
    game.enterStep('combat');
    check(
      "Zopandrel: at the beginning of combat our creatures' power and toughness double (a pumped 3/3: 6/6)",
      powerAndToughness(game, elves),
      [6, 6],
    );
    game.endUntilEndOfTurnEffects();
    check(
      'Zopandrel: until end of turn',
      powerAndToughness(game, elves),
      [1, 1],
    );
  }
  {
    const game = newGame(allDecks);
    const goreclaw = putOnBattlefield(game, 'Goreclaw, Terror of Qal Sisma');
    const elves = putOnBattlefield(game, 'Llanowar Elves');
    game.onAttack([goreclaw]);
    check(
      'Goreclaw attacks: our creatures with power 4 or more get +1/+1 and trample',
      [
        powerAndToughness(game, goreclaw),
        game.hasOwnKeyword(goreclaw, 'trample'),
        game.power(elves),
      ],
      [[5, 4], true, 1],
    );
  }
  {
    const game = newGame(allDecks);
    const elves = putOnBattlefield(game, 'Llanowar Elves');
    game.resolve(C.get("Sozin's Comet"));
    const later = putOnBattlefield(game, 'Aggressive Mammoth');
    game.pool.R = 0;
    addFirebendingMana(game, [elves, later]);
    check(
      "Sozin's Comet: firebending 5 for the creatures there, not one that came later",
      game.pool.R,
      5,
    );
  }

  {
    const game = newGame(allDecks);
    const forest = putLandOnBattlefield(game, 'Forest');
    putLandOnBattlefield(game, 'Forest');
    const cradle = putLandOnBattlefield(game, "Gaea's Cradle");
    const newSwamp = putLandOnBattlefield(game, 'Swamp');
    newSwamp.sick = true;
    const isCast = castFromHand(game, 'Life');
    const landCreatures = game.creatures().length;
    const cradleMana = game.manaSourceKind(cradle);
    const newSwampMana = game.manaSourceKind(newSwamp);
    const forestBody = powerAndToughness(game, forest);
    game.endUntilEndOfTurnEffects();
    check(
      "Life: our 4 lands are 1/1 creatures (Gaea's Cradle counts them, the one that entered this turn can't tap), until cleanup",
      [
        isCast,
        landCreatures,
        cradleMana,
        newSwampMana,
        forestBody,
        game.creatures().length,
      ],
      [true, 4, '+GGGG', null, [1, 1], 0],
    );
  }

  {
    const game = newGame(allDecks);
    for (let i = 0; i < 2; i++) putLandOnBattlefield(game, 'Swamp');
    game.graveyard.push(C.get('Craterhoof Behemoth'));
    const lifeAndDeath = C.get('Life');
    game.hand.push(lifeAndDeath);
    const isCast = game.castBackFace(lifeAndDeath);
    check(
      'Death: returns the creature card, we lose its mana value in life, and Life // Death goes to the graveyard',
      [
        isCast,
        game.isOnBattlefield('Craterhoof Behemoth'),
        game.myLife,
        game.graveyard.map((card) => card.name),
      ],
      [true, true, 32, ['Life']],
    );
  }

  {
    const game = newGame(allDecks);
    for (let i = 0; i < 4; i++) putLandOnBattlefield(game, 'Swamp');
    const ritual = C.get('Dark Ritual');
    game.graveyard.push(ritual, C.get('Forest'));
    const isCast = castFromHand(game, "Yawgmoth's Will");
    const castable = cardsCastableFromGraveyardThisTurn(game).map(
      (card) => card.name,
    );
    const playableLands = landsPlayableFromGraveyard(game).map(
      (card) => card.name,
    );
    const isRitualCast = game.castInstantOrSorcery(ritual, true);
    const exiled = game.exile.map((card) => card.name);
    game.endUntilEndOfTurnEffects();
    check(
      "Yawgmoth's Will: spells and lands from the graveyard this turn, cards going there are exiled (Will too), until cleanup",
      [
        isCast,
        castable,
        playableLands,
        isRitualCast,
        exiled,
        game.isGraveyardReplacedByExile(),
        cardsCastableFromGraveyardThisTurn(game).length,
      ],
      [
        true,
        ['Dark Ritual'],
        ['Forest'],
        true,
        ["Yawgmoth's Will", 'Dark Ritual'],
        false,
        0,
      ],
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
    `${isGood ? 'OK ' : 'BAD'} until-end-of-turn effects: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
