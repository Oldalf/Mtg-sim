/**
 * Checks of the card rules two or three decks used to code each (U1b step 3): Syr Konrad, Bontu's Monument,
 * Garruk's Uprising, Whip of Erebos, Explore, Growth Spiral, Buried Alive, Breach the Multiverse in a goldfish game,
 * Morbid Opportunist, Windfall, Jeska's Will and Meren's end step; and of the cards one deck coded and others play
 * (step 4): Pensive Professor, the scry lands, Grow from the Ashes, Crop Rotation and Selvala; and prepared
 * creatures (step 5a).
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { STOLEN_CREATURE } from '../cards/tokens';
import { Rng } from '../util/rng';
import { Deck } from '../run/runner';
import { Permanent } from '../game/game-types';
import { permanentSpellCastTriggers } from './card-rules';

export function newGame(
  allDecks: Record<string, Deck>,
  library: string[] = [],
) {
  const deck = allDecks.goldfish;
  const game = new deck.Game(
    [],
    [...library, ...new Array(40).fill('Island')],
    new Rng(1),
    { ...deck.config },
    false,
  );
  game.mayHaveStaticEffects = true;
  return game;
}
export type TestGame = ReturnType<typeof newGame>;

export function putOnBattlefield(game: TestGame, cardName: string): Permanent {
  const card = C.get(cardName);
  const permanent = new Permanent(card, card.land, false);
  permanent.sick = false;
  game.putOntoBattlefield(permanent);
  return permanent;
}

/** The life each opponent has lost since the game began. */
const lifeLost = (game: TestGame, startingLife: number[]): number[] =>
  game.life.map((life, slot) => startingLife[slot] - life);

export function runMergedCardTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const game = newGame(allDecks);
    const konrad = putOnBattlefield(game, 'Syr Konrad, the Grim');
    const startingLife = game.life.slice();
    const milled = C.get('Llanowar Elves'); // (milled: from the library)
    game.toGraveyard(milled, true);
    check(
      'Syr Konrad: a creature card milled pings each opponent',
      lifeLost(game, startingLife),
      game.life.map(() => 1),
    );
    game.takeCard(milled, 'graveyard');
    game.putCard(milled, 'hand');
    check(
      'Syr Konrad: a creature card leaving our graveyard pings each opponent',
      lifeLost(game, startingLife),
      game.life.map(() => 2),
    );
    game.dies(putOnBattlefield(game, 'Llanowar Elves'));
    check(
      'Syr Konrad: another creature dying pings once (not again as its card goes to the graveyard)',
      lifeLost(game, startingLife),
      game.life.map(() => 3),
    );
    game.dies(konrad);
    check(
      'Syr Konrad: its own death pings nobody',
      lifeLost(game, startingLife),
      game.life.map(() => 3),
    );
  }
  {
    const game = newGame(allDecks);
    putOnBattlefield(game, "Bontu's Monument");
    const startingLife = game.life.slice();
    const lifeBefore = game.myLife;
    const blackCreature = C.get('Gray Merchant of Asphodel');
    check(
      "Bontu's Monument: a black creature spell costs {1} less",
      game.effectiveCost(blackCreature).manaValue,
      blackCreature.manaValue - 1,
    );
    permanentSpellCastTriggers(game, blackCreature, 5);
    check(
      "Bontu's Monument: each opponent loses 1 and we gain 1 (not what they lost in all)",
      [lifeLost(game, startingLife), game.myLife - lifeBefore],
      [game.life.map(() => 1), 1],
    );
  }
  {
    const game = newGame(allDecks);
    game.enter(C.get("Garruk's Uprising"));
    check(
      "Garruk's Uprising: no creature with power 4: no card as it enters",
      game.hand.length,
      0,
    );
    game.enter(C.get('Sheoldred, Whispering One'), 'graveyard');
    check(
      "Garruk's Uprising: a 6/6 enters: a card; our creatures have trample",
      [game.hand.length, game.ourCreaturesHave('trample')],
      [1, true],
    );
  }
  {
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Whip of Erebos');
    check(
      'Whip of Erebos: our creatures have lifelink',
      game.ourCreaturesHave('lifelink'),
      true,
    );
  }
  {
    const game = newGame(allDecks);
    game.draw(1);
    game.landPlayed = true;
    game.resolve(C.get('Explore'));
    check(
      'Explore: a card, and a land played at once (the turn s land drop was used)',
      game.landsOnBattlefield().length,
      1,
    );
  }
  {
    const game = newGame(allDecks, ['Forest']);
    game.draw(1);
    game.resolve(C.get('Growth Spiral'));
    check(
      'Growth Spiral: a card, and the land from hand onto the battlefield',
      [game.landsOnBattlefield().length, game.hand.length],
      [1, 1],
    );
  }
  {
    const game = newGame(allDecks, [
      'Llanowar Elves',
      'Morbid Opportunist',
      'Rune-Scarred Demon',
      'Gray Merchant of Asphodel',
    ]);
    game.resolve(C.get('Buried Alive'));
    check(
      'Buried Alive: three creature cards into the graveyard',
      game.graveyard.filter((card) => card.isCreature).length,
      3,
    );
  }
  {
    const game = newGame(allDecks);
    const librariesBefore = game.opponentLibrarySizes.slice();
    game.resolve(C.get('Breach the Multiverse'));
    check(
      'Breach the Multiverse (goldfish): we mill 10, each opponent mills 10 and gives a 5/5 stand-in',
      [
        game.graveyard.length,
        game.opponentLibrarySizes.map(
          (size, slot) => librariesBefore[slot] - size,
        ),
        game.battlefield.filter(
          (permanent) => permanent.card === STOLEN_CREATURE,
        ).length,
      ],
      [10, game.life.map(() => 10), game.countOpponentsAlive()],
    );
  }
  {
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Morbid Opportunist');
    game.dies(putOnBattlefield(game, 'Llanowar Elves'));
    game.dies(putOnBattlefield(game, 'Llanowar Elves'));
    check(
      'Morbid Opportunist: two creatures die, one card (once each turn)',
      game.hand.length,
      1,
    );
  }
  {
    const game = newGame(allDecks);
    game.draw(3);
    game.resolve(C.get('Windfall'));
    check(
      "Windfall (goldfish): we draw a goldfish opponent's hand of 7",
      [game.hand.length, game.graveyard.length],
      [7, 3],
    );
  }
  {
    const game = newGame(allDecks);
    game.resolve(C.get("Jeska's Will"));
    check(
      "Jeska's Will without a commander: {R} for each card in the fullest hand, no cards exiled",
      [game.pool.R, game.hand.length],
      [7, 0],
    );
  }
  {
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Meren of Clan Nel Toth');
    game.gainExperience();
    game.gainExperience();
    game.toGraveyard(C.get('Rune-Scarred Demon'));
    game.endStep();
    check(
      "Meren's end step: the best creature card comes back to hand (its mana value is above our experience)",
      game.hand.map((card) => card.name),
      ['Rune-Scarred Demon'],
    );
  }
  {
    const game = newGame(allDecks);
    const professor = putOnBattlefield(game, 'Pensive Professor');
    game.weCastSpell(C.get('Wall of Omens')); // 2 mana: more than its power 0
    game.weCastSpell(C.get('Sol Ring')); // 1 mana: not more than its power 1
    check(
      'Pensive Professor: a spell with more mana than its power or toughness: a counter and a card',
      [professor.counters, game.hand.length],
      [1, 1],
    );
  }
  {
    const game = newGame(allDecks);
    let cardsScried = 0;
    const scry = game.scry.bind(game);
    game.scry = (count, surveil) => {
      cardsScried += count;
      scry(count, surveil);
    };
    game.onLandEnter(putOnBattlefield(game, 'Temple of Mystery'), false);
    game.onLandEnter(putOnBattlefield(game, 'Forest'), false);
    check(
      'Temple of Mystery: scry 1 as it enters (a Forest: none)',
      cardsScried,
      1,
    );
  }
  {
    const game = newGame(allDecks, ['Forest', 'Forest', 'Forest']);
    game.resolve(C.get('Grow from the Ashes'), false, 'kicked');
    check(
      'Grow from the Ashes kicked: two basics onto the battlefield',
      game.landsOnBattlefield().length,
      2,
    );
  }
  {
    const game = newGame(allDecks);
    const sacrificed = putOnBattlefield(game, 'Island');
    game.resolve(C.get('Crop Rotation'));
    check(
      'Crop Rotation: a land sacrificed, a land card from the library onto the battlefield',
      [
        game.landsOnBattlefield().filter((land) => land !== sacrificed).length,
        game.graveyard.map((card) => card.name),
      ],
      [1, ['Island']],
    );
  }
  {
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Selvala, Heart of the Wilds'); // a 2/3
    game.enter(C.get('Llanowar Elves'));
    game.enter(C.get('Sheoldred, Whispering One'), 'graveyard');
    check(
      'Selvala: a creature with more power than each other creature enters: a card (a 1/1: none)',
      game.hand.length,
      1,
    );
  }

  {
    // prepared (U1b step 5a): the spell on the back is cast as a copy, paid, and unprepares the creature
    const game = newGame(allDecks, ['Forest']);
    const firstYear = game.enter(C.get('Studious First-Year'));
    game.pool.G = 2;
    const isCast = game.castPreparedSpell(firstYear);
    check(
      'Studious First-Year enters prepared; Rampant Growth puts a basic land onto the battlefield tapped',
      [
        isCast,
        firstYear.isPrepared,
        game
          .landsOnBattlefield()
          .map((land) => [!!land.card.land?.basic, land.tapped]),
        game.castPreparedSpell(firstYear),
      ],
      [true, false, [[true, true]], false],
    );
  }
  {
    const game = newGame(allDecks);
    const researcher = putOnBattlefield(game, 'Grave Researcher');
    for (let i = 0; i < 3; i++) game.putCard(C.get('Grave Titan'), 'graveyard');
    game.upkeep();
    game.pool.B = 1;
    const lifeBefore = game.myLife;
    game.castPreparedSpell(researcher);
    check(
      'Grave Researcher: three creature cards in the graveyard at upkeep, prepared; Reanimate returns the best and costs its mana value in life',
      [
        game.isOnBattlefield('Grave Titan'),
        lifeBefore - game.myLife,
        researcher.isPrepared,
      ],
      [true, 6, false],
    );
  }
  {
    const game = newGame(allDecks);
    const silvertongue = putOnBattlefield(game, 'Scheming Silvertongue');
    game.gainLife(2);
    game.enterStep('main2');
    check(
      'Scheming Silvertongue: 2 life gained this turn, prepared as our second main phase begins',
      silvertongue.isPrepared,
      true,
    );
  }

  {
    // lands as creatures (U1b step 5a): a land creature that entered this turn taps for mana only with haste
    const game = newGame(allDecks);
    const forest = putOnBattlefield(game, 'Forest');
    forest.sick = true; // it entered this turn
    const manaBefore = game.manaSourceKind(forest);
    game.resolve(C.get('Natural Affinity'));
    const manaAsACreature = game.manaSourceKind(forest);
    game.resolve(C.get('Sylvan Awakening'));
    check(
      'Natural Affinity: a land that entered this turn is a summoning-sick creature; Sylvan Awakening gives it haste',
      [manaBefore, manaAsACreature, game.manaSourceKind(forest)],
      ['G', null, 'G'],
    );
  }
  {
    const game = newGame(allDecks);
    for (const name of ['Endless Swarm', 'Island', 'Island', 'Ponder'])
      game.putCard(C.get(name), 'hand');
    game.pool.G = 8;
    game.castInstantOrSorcery(C.get('Endless Swarm'));
    const snakes = () =>
      game.battlefield.filter((permanent) => permanent.card.name === 'Snake')
        .length;
    const snakesAfterCast = snakes();
    game.pool.U = 1;
    const isPonderCast = game.castInstantOrSorcery(game.hand[2]);
    game.upkeepTriggersOfTheGame();
    check(
      'Endless Swarm: a Snake per card in hand, epic stops spells, a copy at our upkeep',
      [snakesAfterCast, isPonderCast, snakes()],
      [3, false, 6],
    );
  }
  {
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Kodama of the East Tree');
    for (const name of ['Forest', 'Forest', 'Llanowar Elves'])
      game.putCard(C.get(name), 'hand');
    game.putLandFromHand(game.hand[0]);
    check(
      'Kodama of the East Tree: a land enters, a permanent card of mana value 0 (a land) is put from hand',
      game.landsOnBattlefield().length,
      2,
    );
  }

  {
    // Meren's cards (U1b step 5a): an edict, a stolen creature exiled at the next end step, persist, Decode's void
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Llanowar Elves');
    putOnBattlefield(game, 'Grave Titan');
    game.enter(C.get('Fleshbag Marauder'));
    check(
      'Fleshbag Marauder: we sacrifice the creature we want least',
      game
        .creatures()
        .map((creature) => creature.card.name)
        .sort(),
      ['Fleshbag Marauder', 'Grave Titan'],
    );
  }
  {
    const game = newGame(allDecks);
    const clique = game.enter(C.get('Puppeteer Clique'));
    const stolenCount = () =>
      game.battlefield.filter((permanent) => permanent !== clique).length;
    const stolenBefore = stolenCount();
    game.endStepTriggersOfTheGame();
    const stolenAfter = stolenCount();
    game.sacrifice(clique);
    check(
      'Puppeteer Clique: the stolen creature until our next end step; persist brings the Clique back with a -1/-1 counter',
      [
        stolenBefore,
        stolenAfter,
        game.findPermanent('Puppeteer Clique')?.counters,
      ],
      [1, 0, -1],
    );
  }
  {
    const game = newGame(allDecks);
    const lifeBefore = game.myLife;
    game.resolve(C.get('Decode Transmissions'));
    const lifeLostWithoutVoid = lifeBefore - game.myLife;
    putOnBattlefield(game, 'Llanowar Elves');
    game.sacrifice(game.creatures()[0]);
    const opponentLife = game.life.slice();
    game.resolve(C.get('Decode Transmissions'));
    check(
      'Decode Transmissions: we lose 2; with a nonland permanent gone this turn, each opponent loses 2 instead',
      [
        lifeLostWithoutVoid,
        game.myLife === lifeBefore - 2,
        lifeLost(game, opponentLife),
      ],
      [2, true, game.life.map(() => 2)],
    );
  }

  {
    // modal death triggers: the card's rule is the engine's, the deck scores the choices (defaults here)
    const game = newGame(allDecks);
    game.life[1] = 10;
    const lich = putOnBattlefield(game, 'Vindictive Lich');
    const startingLife = game.life.slice();
    game.sacrifice(lich);
    check(
      'Vindictive Lich dies in a goldfish game: the opponent closest to dead loses 5',
      lifeLost(game, startingLife),
      game.life.map((_life, slot) => (slot === 1 ? 5 : 0)),
    );
  }
  {
    const game = newGame(allDecks);
    game.putCard(C.get('Grave Titan'), 'graveyard');
    const junji = putOnBattlefield(game, 'Junji, the Midnight Sky');
    const startingLife = game.life.slice();
    game.sacrifice(junji);
    check(
      "Junji dies, a deck that doesn't score it: the first mode, each opponent loses 2",
      [lifeLost(game, startingLife), game.isOnBattlefield('Grave Titan')],
      [game.life.map(() => 2), false],
    );
  }

  {
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Ob Nixilis, the Ascended');
    const angelCount = () =>
      game.battlefield.filter((permanent) => permanent.card.name === 'Angel')
        .length;
    game.gainLife(2); // in our turn
    game.startOfOtherPlayersTurn();
    game.otherPlayersEndStep();
    const afterQuietTurn = angelCount();
    game.startOfOtherPlayersTurn();
    game.gainLife(1);
    game.otherPlayersEndStep();
    check(
      "Ob Nixilis, the Ascended: an Angel at another player's end step only if we gained life in that turn",
      [afterQuietTurn, angelCount()],
      [0, 1],
    );
  }

  {
    // U1c task 1: Mike's cards as engine rules
    const game = newGame(allDecks, ['Brainstorm', 'Opt', 'Ponder', 'Island']);
    for (let i = 0; i < 6; i++) putOnBattlefield(game, 'Island');
    const conundrum = putOnBattlefield(game, 'Living Conundrum');
    const wizardClass = game.enter(C.get('Wizard Class'));
    const levelAfterEntering = wizardClass.counters;
    const handBefore = game.hand.length;
    game.activateAbility(wizardClass, 'level 2');
    const drawnByLevel = game.hand.length - handBefore;
    const jace = game.enter(C.get('Jace, Wielder of Mysteries'));
    const loyaltyAfterEntering = jace.loyalty;
    game.activateAbility(jace, '+1');
    game.library = [];
    check(
      'Wizard Class enters at level 1, level 2 draws two; Jace enters with 4 loyalty, +1 makes 5; Living Conundrum is a 10/10 flyer with an empty library',
      [
        levelAfterEntering,
        wizardClass.counters,
        drawnByLevel,
        loyaltyAfterEntering,
        jace.loyalty,
        game.power(conundrum),
        game.toughness(conundrum),
        game.hasOwnKeyword(conundrum, 'flying'),
      ],
      [1, 2, 2, 4, 5, 10, 10, true],
    );
  }

  {
    // U1c task 3: Edgar's cards as engine rules
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Legion Lieutenant');
    putOnBattlefield(game, 'Stromkirk Captain');
    const keeper = putOnBattlefield(game, 'Bloodline Keeper');
    keeper.transformed = true;
    const token = game.enter(C.get('Welcoming Vampire'));
    check(
      'two lords and Lord of Lineage: another Vampire gets +4/+4 and first strike; Lord of Lineage is a 5/5',
      [
        game.power(token) - token.card.power,
        game.hasOwnKeyword(token, 'first strike'),
        game.power(keeper),
      ],
      [4, true, 3 + 2 + 2],
    );
  }

  {
    // U1c task 4: Aesi's cards as engine rules
    const game = newGame(allDecks, ['Forest', 'Island']);
    for (let i = 0; i < 7; i++) putOnBattlefield(game, 'Forest');
    const saga = game.enter(C.get("Azusa's Many Journeys"));
    const extraDrops = game.extraLandDropsThisTurn;
    putOnBattlefield(game, 'Into the Wilds');
    const caseCard = putOnBattlefield(game, 'Case of the Locked Hothouse');
    const lifeBefore = game.myLife;
    const landsBefore = game.landsOnBattlefield().length;
    game.upkeep();
    const lifeAfterChapterTwo = game.myLife - lifeBefore;
    const landsAfterUpkeep = game.landsOnBattlefield().length - landsBefore;
    game.endStep();
    check(
      "Azusa's Many Journeys: chapter I a land drop, chapter II 3 life; Into the Wilds puts the top land in; Case of the Locked Hothouse solved with 7+ lands",
      [
        extraDrops,
        saga.counters,
        lifeAfterChapterTwo,
        landsAfterUpkeep,
        caseCard.transformed,
      ],
      [1, 2, 3, 1, true],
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
    `${isGood ? 'OK ' : 'BAD'} merged card rules: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
