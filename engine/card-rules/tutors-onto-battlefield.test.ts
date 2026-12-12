/**
 * Checks of the searches added for Sisay (cEDH, step 13 C2c): Sisay's power and ability, the X searches, Neoform,
 * the tutors to hand or to the top, Summoner's Pact's upkeep cost, Ranger-Captain of Eos and Formidable Speaker.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Deck } from '../run/runner';
import { newGame, putOnBattlefield, TestGame } from './merged-cards.test';
import { payCostsDueAtUpkeep } from './tutors-onto-battlefield';

const FIVE_COLOURS = ['W', 'U', 'B', 'R', 'G'];
const BASICS = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'];
const KINNAN = 'Kinnan, Bonder Prodigy';

export function runTutorsOntoBattlefieldTests(
  allDecks: Record<string, Deck>,
): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);
  /** A five-colour game with these lands untapped and these cards on top of a library of Islands. */
  const gameWith = (lands: string[], library: string[] = []): TestGame => {
    const game = newGame(allDecks, library);
    game.colors = FIVE_COLOURS.slice();
    for (const land of lands) putOnBattlefield(game, land);
    return game;
  };
  const names = (cards: C.CardDef[]) => cards.map((card) => card.name);
  const isOut = (game: TestGame, name: string) => game.isOnBattlefield(name);
  const castFromHand = (game: TestGame, name: string, x?: number) => {
    const card = C.get(name);
    game.putCard(card, 'hand');
    return x === undefined
      ? game.castInstantOrSorcery(card)
      : game.castInstantOrSorceryWithX(card, x);
  };

  {
    const game = gameWith([]);
    const sisay = putOnBattlefield(game, 'Sisay, Weatherlight Captain');
    const alone = game.power(sisay);
    putOnBattlefield(game, KINNAN);
    putOnBattlefield(game, 'Selvala, Heart of the Wilds');
    check(
      'Sisay: +1/+1 for each colour among our other legends (Kinnan green and blue, Selvala green: +2)',
      [alone, game.power(sisay)],
      [2, 4],
    );
  }

  {
    const game = gameWith(BASICS, [KINNAN, 'Derevi, Empyrial Tactician']);
    const sisay = putOnBattlefield(game, 'Sisay, Weatherlight Captain');
    const withPowerTwo = game.activateAbility(sisay, 'search');
    putOnBattlefield(game, 'Birds of Paradise'); // not legendary: no bonus
    putOnBattlefield(game, 'Emiel the Blessed'); // a white legend: power 3
    const withPowerThree = game.activateAbility(sisay, 'search');
    check(
      'Sisay: WUBRG, a legendary permanent card with mana value less than her power (Kinnan at 3, not Derevi)',
      [
        withPowerTwo,
        withPowerThree,
        isOut(game, KINNAN),
        names(game.library).includes('Derevi, Empyrial Tactician'),
      ],
      [false, true, true, true],
    );
  }

  {
    const game = gameWith(
      ['Forest', 'Forest', 'Forest'],
      [KINNAN, 'Emiel the Blessed', 'Birds of Paradise'],
    );
    const isCast = castFromHand(game, "Green Sun's Zenith", 2);
    check(
      "Green Sun's Zenith (X=2): a green creature card with mana value 2 or less onto the battlefield",
      [isCast, isOut(game, KINNAN) || isOut(game, 'Birds of Paradise')],
      [true, true],
    );
  }

  {
    const game = gameWith(
      ['Forest', 'Forest', 'Forest', 'Forest', 'Forest'],
      [KINNAN, 'Emiel the Blessed'],
    );
    const isCast = castFromHand(game, 'Chord of Calling', 2);
    check(
      'Chord of Calling (X=2): a creature card with mana value 2 or less (Kinnan, not Emiel)',
      [isCast, isOut(game, KINNAN), isOut(game, 'Emiel the Blessed')],
      [true, true, false],
    );
  }

  {
    const game = gameWith(
      ['Forest', 'Island'],
      [KINNAN, 'Selvala, Heart of the Wilds'],
    );
    const birds = putOnBattlefield(game, 'Birds of Paradise');
    const neoform = C.get('Neoform');
    game.putCard(neoform, 'hand');
    const isCast = game.castInstantOrSorceryChoosing(neoform, birds);
    check(
      'Neoform: sacrifices Birds (mana value 1), finds a creature with mana value 2, with a +1/+1 counter',
      [
        isCast,
        isOut(game, 'Birds of Paradise'),
        game.findPermanent(KINNAN)?.counters,
      ],
      [true, false, 1],
    );
  }

  {
    const game = gameWith(['Plains'], ['Sol Ring', KINNAN]);
    castFromHand(game, 'Enlightened Tutor');
    check(
      'Enlightened Tutor: an artifact or enchantment card on top of the library',
      game.library[0]?.name,
      'Sol Ring',
    );
  }

  {
    const game = gameWith(['Swamp'], [KINNAN]);
    const libraryBefore = game.library.length;
    castFromHand(game, 'Imperial Seal');
    check(
      'Imperial Seal: a card on top of the library, 2 life',
      [game.library.length, game.myLife],
      [libraryBefore, 38],
    );
  }

  {
    const game = gameWith(BASICS, [KINNAN]);
    castFromHand(game, "Eladamri's Call");
    check("Eladamri's Call: a creature card to hand", names(game.hand), [
      KINNAN,
    ]);
  }

  {
    const paid = gameWith([], [KINNAN]);
    castFromHand(paid, "Summoner's Pact");
    const inHand = names(paid.hand);
    for (const land of ['Forest', 'Forest', 'Island', 'Island'])
      putOnBattlefield(paid, land);
    payCostsDueAtUpkeep(paid);
    const unpaid = gameWith([], [KINNAN]);
    castFromHand(unpaid, "Summoner's Pact");
    payCostsDueAtUpkeep(unpaid);
    check(
      "Summoner's Pact: a green creature card to hand; {2}{G}{G} at the next upkeep, or the game is lost",
      [inHand, paid.died, paid.costsDueAtNextUpkeep.length, unpaid.died],
      [[KINNAN], false, 0, true],
    );
  }

  {
    const game = gameWith([], [KINNAN, 'Birds of Paradise']);
    game.enter(C.get('Ranger-Captain of Eos'));
    check(
      'Ranger-Captain of Eos: a creature card with mana value 1 or less to hand',
      names(game.hand),
      ['Birds of Paradise'],
    );
  }

  {
    const game = gameWith([], [KINNAN]);
    game.hand = [C.get('Island')];
    game.enter(C.get('Formidable Speaker'));
    check(
      'Formidable Speaker: discards a card, then a creature card to hand',
      [names(game.hand), names(game.graveyard)],
      [[KINNAN], ['Island']],
    );
  }

  // ---- the tutors and draw cards another player's deck plays (Etali casts them: C6b-9b-4 A)
  /** A game whose library is exactly these cards. */
  const gameWithOnlyThisLibrary = (
    library: string[],
    lands: string[] = [],
  ): TestGame => {
    const game = gameWith(lands, library);
    game.library = library.map((name) => C.get(name));
    return game;
  };
  {
    const game = gameWithOnlyThisLibrary([
      'Llanowar Elves',
      'Sol Ring',
      'Birds of Paradise',
      KINNAN,
    ]);
    game.enter(C.get('Ranger of Eos'));
    check(
      'Ranger of Eos: up to two creature cards with mana value 1 or less to hand (Kinnan costs 2)',
      names(game.hand).sort(),
      ['Birds of Paradise', 'Llanowar Elves'],
    );
  }
  {
    const game = gameWithOnlyThisLibrary([
      'Sol Ring',
      'Birds of Paradise',
      KINNAN,
    ]);
    game.enter(C.get('Brightglass Gearhulk'));
    check(
      'Brightglass Gearhulk: up to two artifact, creature or enchantment cards with mana value 1 or less to hand',
      names(game.hand).sort(),
      ['Birds of Paradise', 'Sol Ring'],
    );
  }
  {
    const game = gameWithOnlyThisLibrary([
      'Craterhoof Behemoth',
      'Birds of Paradise',
    ]);
    game.enter(C.get('Recruiter of the Guard'));
    check(
      'Recruiter of the Guard: a creature card with toughness 2 or less to hand',
      names(game.hand),
      ['Birds of Paradise'],
    );
  }
  {
    const game = gameWithOnlyThisLibrary([
      'Craterhoof Behemoth',
      KINNAN,
      'Llanowar Elves',
    ]);
    game.enter(C.get('Woodland Bellower'));
    check(
      'Woodland Bellower: a nonlegendary green creature card with mana value 3 or less onto the battlefield',
      [isOut(game, 'Llanowar Elves'), isOut(game, KINNAN), game.hand.length],
      [true, false, 0],
    );
  }
  {
    const forests = ['Forest', 'Forest', 'Forest'];
    const game = gameWithOnlyThisLibrary(['Mountain'], forests);
    castFromHand(game, "Archdruid's Charm");
    const mountain = game.battlefield.find(
      (permanent) => permanent.card.name === 'Mountain',
    );
    const creatureGame = gameWithOnlyThisLibrary(['Llanowar Elves'], forests);
    castFromHand(creatureGame, "Archdruid's Charm");
    check(
      "Archdruid's Charm: a land card onto the battlefield tapped, a creature card to hand",
      [mountain?.tapped, names(creatureGame.hand)],
      [true, ['Llanowar Elves']],
    );
  }
  {
    const game = gameWithOnlyThisLibrary(['Island', 'Island']);
    castFromHand(game, 'Gitaxian Probe');
    check(
      'Gitaxian Probe: draws a card (the Phyrexian mana paid with 2 life) and goes to the graveyard',
      [names(game.hand), names(game.graveyard)],
      [['Island'], ['Gitaxian Probe']],
    );
  }
  {
    const game = gameWithOnlyThisLibrary(['Island', 'Island', 'Island']);
    putOnBattlefield(game, 'Ranger of Eos'); // power 3
    const lifeBefore = game.myLife;
    game.enter(C.get('Disciple of Freyalise'));
    check(
      'Disciple of Freyalise: sacrifices a creature with power 3, gains 3 and draws 3',
      [
        isOut(game, 'Ranger of Eos'),
        game.hand.length,
        game.myLife - lifeBefore,
      ],
      [false, 3, 3],
    );
    const aloneWithBirds = gameWithOnlyThisLibrary(['Island']);
    putOnBattlefield(aloneWithBirds, 'Birds of Paradise');
    aloneWithBirds.enter(C.get('Disciple of Freyalise'));
    check(
      'Disciple of Freyalise: a creature with power under 3 is not worth the sacrifice',
      [isOut(aloneWithBirds, 'Birds of Paradise'), aloneWithBirds.hand.length],
      [true, 0],
    );
  }
  {
    const game = gameWithOnlyThisLibrary([KINNAN]);
    putOnBattlefield(game, 'Island');
    game.enter(C.get('Wishclaw Talisman'));
    check(
      'Wishclaw Talisman: pays {1}, any card to hand, then an opponent gets the Talisman',
      [
        names(game.hand),
        isOut(game, 'Wishclaw Talisman'),
        game.graveyard.length,
      ],
      [[KINNAN], false, 0],
    );
  }
  {
    const game = gameWithOnlyThisLibrary(['Island'], ['Island', 'Island']);
    game.sorceriesHaveFlashThisTurn = false;
    castFromHand(game, 'Borne Upon a Wind');
    check(
      'Borne Upon a Wind: draws a card and gives our spells flash this turn',
      [game.hand.length, game.sorceriesHaveFlashThisTurn],
      [1, true],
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
    `${isGood ? 'OK ' : 'BAD'} tutors onto the battlefield (Sisay, C2c): ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
