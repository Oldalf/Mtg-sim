/** Checks of Kinnan's card rules and choices on hand-built boards. Run: npm run sim -- kinnan --test */
import * as C from '../../../engine/cards/cards';
import { Permanent } from '../../../engine/game/game-types';
import { Rng } from '../../../engine/util/rng';
import { CFG } from '../config';
import { KinnanGame } from '../game';
import { buildCandidates } from '../candidates';
import {
  BIOMANCERS_FAMILIAR,
  DEADEYE_NAVIGATOR,
  GENE_POLLINATOR,
  GREAT_OAK_GUARDIAN,
  KINNAN,
  PILI_PALA,
  SHANG_CHI,
  ULVENWALD_ODDITY,
} from '../cards';
import { goForTheWin, hasWinningLoop } from '../loops';
import {
  abilityNamed,
  canActivateAbility,
} from '../../../engine/game/activated-abilities';
import { ROOT } from '../../../engine/cards/cards';
import * as path from 'path';

const FLIP = 'look at the top five';
const repeatName = (cardName: string, count: number) =>
  new Array(count).fill(cardName) as string[];

/** A game on turn 5 with these permanents (not summoning sick), this hand and these cards on top of the library. */
function board(
  battlefieldNames: string[],
  hand: string[] = [],
  library: string[] = [],
): KinnanGame {
  const game = new KinnanGame(
    [],
    [...library, ...repeatName('Island', 40)],
    new Rng(1),
    { ...CFG },
  );
  game.startTurn();
  game.turn = 5;
  game.mayHaveStaticEffects = true;
  for (const cardName of battlefieldNames) {
    const card = C.get(cardName);
    const permanent = new Permanent(card, card.land, false);
    permanent.sick = false;
    game.putOntoBattlefield(permanent);
  }
  game.hand = hand.map((cardName) => C.get(cardName));
  // (the constructor shuffles the library: put the wanted cards on top by hand)
  game.library = [...library, ...repeatName('Island', 40)].map((cardName) =>
    C.get(cardName),
  );
  return game;
}

/** The mana a permanent adds when tapped for mana, in total. */
function manaFrom(game: KinnanGame, cardName: string): number {
  const permanent = game.findPermanent(cardName)!;
  const before = Object.values(game.pool).reduce((sum, n) => sum + n, 0);
  game.tap(permanent, 'N');
  return Object.values(game.pool).reduce((sum, n) => sum + n, 0) - before;
}

const poolTotal = (game: KinnanGame) =>
  Object.values(game.pool).reduce((sum, n) => sum + n, 0);

export function runKinnanTests(): boolean {
  let allPassed = true;
  const check = (label: string, got: unknown, expect: unknown) => {
    const good = JSON.stringify(got) === JSON.stringify(expect);
    console.log(
      `${good ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expect)}`,
    );
    if (!good) allPassed = false;
  };

  {
    const withKinnan = board([KINNAN, 'Llanowar Elves', 'Sol Ring', 'Forest']);
    check(
      "Kinnan's extra mana: a dork 2, Sol Ring 3, a land 1",
      [
        manaFrom(withKinnan, 'Llanowar Elves'),
        manaFrom(withKinnan, 'Sol Ring'),
        manaFrom(withKinnan, 'Forest'),
      ],
      [2, 3, 1],
    );
  }
  {
    const game = board([KINNAN, 'Llanowar Elves']);
    check(
      'a dork without Kinnan makes 1 (Elves, Priest of Titania counting Elves)',
      [
        manaFrom(board(['Llanowar Elves']), 'Llanowar Elves'),
        manaFrom(
          board(['Llanowar Elves', 'Priest of Titania']),
          'Priest of Titania',
        ),
        manaFrom(game, 'Llanowar Elves'),
      ],
      [1, 2, 2],
    );
  }
  {
    const dorks = board([
      'Circle of Dreams Druid',
      'Llanowar Elves',
      'Fanatic of Rhonas',
      'Birds of Paradise',
    ]);
    check(
      'Circle of Dreams Druid makes one for each creature (4); Fanatic of Rhonas 1 without a power 4 creature, 4 with one',
      [
        manaFrom(dorks, 'Circle of Dreams Druid'),
        manaFrom(dorks, 'Fanatic of Rhonas'),
        manaFrom(
          board(['Fanatic of Rhonas', 'Terastodon']),
          'Fanatic of Rhonas',
        ),
      ],
      [4, 1, 4],
    );
  }
  {
    // the top five: a land, a Human (Shang-Chi), a non-Human creature, a land, a rock
    const library = [
      'Forest',
      SHANG_CHI,
      'Llanowar Elves',
      'Island',
      'Sol Ring',
    ];
    const game = board(
      [KINNAN, ...repeatName('Forest', 4), ...repeatName('Island', 4)],
      [],
      library,
    );
    const librarySize = game.library.length;
    const activated = game.activateAbility(game.kinnan()!, FLIP);
    check(
      'the flip: the non-Human creature of the top five enters (not the Human), the other four go to the bottom',
      [
        activated,
        game.isOnBattlefield('Llanowar Elves'),
        game.isOnBattlefield(SHANG_CHI),
        game.library.length,
        game.library
          .slice(-4)
          .map((card) => card.name)
          .sort(),
      ],
      [
        true,
        true,
        false,
        librarySize - 1,
        ['Forest', 'Island', 'Shang-Chi, Master of Kung Fu', 'Sol Ring'],
      ],
    );
  }
  {
    const library = ['Forest', SHANG_CHI, 'Sol Ring', 'Island', 'Mox Amber'];
    const game = board(
      [KINNAN, ...repeatName('Forest', 4), ...repeatName('Island', 4)],
      [],
      library,
    );
    game.activateAbility(game.kinnan()!, FLIP);
    check(
      'the flip with no non-Human creature among the five: nothing enters, all five go to the bottom',
      [game.creatures().length, game.library.length],
      [1, 40 + library.length],
    );
  }
  {
    const withFamiliar = board([KINNAN, BIOMANCERS_FAMILIAR]);
    const without = board([KINNAN]);
    check(
      "the flip costs 7, with Biomancer's Familiar 5 ({3}{G}{U})",
      [
        without.abilityManaCost(without.kinnan()!, FLIP)?.manaValue,
        withFamiliar.abilityManaCost(withFamiliar.kinnan()!, FLIP)?.manaValue,
      ],
      [7, 5],
    );
  }
  {
    const game = board([KINNAN, 'Forest', ...repeatName('Island', 6)]);
    check(
      'the flip is offered as a candidate when we can pay it, not with five lands',
      [
        buildCandidates(game, false).some(
          (candidate) => candidate.cost.manaValue === 7,
        ),
        buildCandidates(board([KINNAN, ...repeatName('Island', 5)]), false)
          .length,
      ],
      [true, 0],
    );
  }
  {
    // Pili-Pala: {2}, {Q}: one mana of any colour; Familiar makes it {1}; it is untapped, not tapped, for the mana
    const game = board([KINNAN, BIOMANCERS_FAMILIAR, PILI_PALA, 'Forest']);
    const pili = game.findPermanent(PILI_PALA)!;
    const untapAbility = abilityNamed(pili, 'untap for mana')!;
    check(
      "Pili-Pala's {Q} costs {1} with Biomancer's Familiar; untapped, it can't be used",
      [
        game.abilityManaCost(pili, 'untap for mana')?.manaValue,
        canActivateAbility(game, pili, untapAbility),
      ],
      [1, false],
    );
    pili.tapped = true;
    const activated = game.activateAbility(pili, 'untap for mana');
    check(
      'Pili-Pala tapped: pays {1}, untaps, makes 1 mana; Kinnan adds nothing (it is not tapped for mana): net no mana',
      [activated, pili.tapped, poolTotal(game)],
      [true, false, 1],
    );
  }
  {
    const game = board([PILI_PALA, 'Forest', 'Forest']);
    const pili = game.findPermanent(PILI_PALA)!;
    pili.tapped = true;
    pili.sick = true;
    const untapAbility = abilityNamed(pili, 'untap for mana')!;
    const sick = canActivateAbility(game, pili, untapAbility);
    game.putOntoBattlefield(
      Object.assign(new Permanent(C.get(SHANG_CHI), null, false), {
        sick: false,
      }),
    );
    check(
      "Pili-Pala's {Q} can't be used while it is summoning sick, unless Shang-Chi lets it",
      [sick, canActivateAbility(game, pili, untapAbility)],
      [false, true],
    );
  }
  {
    const game = board([KINNAN, GENE_POLLINATOR, PILI_PALA]);
    const withoutSpare = board([GENE_POLLINATOR]);
    const paid = game.pay(C.Cost.parse('{G}'));
    check(
      'Gene Pollinator with Kinnan: pays for {G} with 2 mana, taps Pili-Pala as its cost (one mana left); with nothing else to tap it makes none',
      [
        paid,
        game.findPermanent(PILI_PALA)!.tapped,
        poolTotal(game),
        withoutSpare.canPay(C.Cost.parse('{G}')),
      ],
      [true, true, 1, false],
    );
  }
  {
    // the loop: Kinnan, Deadeye Navigator, Great Oak Guardian, Familiar and two dorks; Oddity in hand
    const pieces = [
      KINNAN,
      DEADEYE_NAVIGATOR,
      GREAT_OAK_GUARDIAN,
      BIOMANCERS_FAMILIAR,
    ];
    const dorks = ['Birds of Paradise', 'Llanowar Elves'];
    const game = board(
      [...pieces, ...dorks, 'Forest', 'Island'],
      [ULVENWALD_ODDITY],
    );
    const withoutKinnan = board(
      [...pieces.slice(1), ...dorks, 'Forest', 'Island'],
      [ULVENWALD_ODDITY],
    );
    const oneDork = board(
      [
        KINNAN,
        DEADEYE_NAVIGATOR,
        GREAT_OAK_GUARDIAN,
        'Llanowar Elves',
        'Forest',
        'Island',
      ],
      [ULVENWALD_ODDITY],
    );
    const noOak = board(
      [KINNAN, DEADEYE_NAVIGATOR, ...dorks, 'Forest', 'Island'],
      [ULVENWALD_ODDITY],
    );
    const noOddity = board([...pieces, ...dorks, 'Forest', 'Island']);
    check(
      'the loop: endless with Kinnan and two dorks; without Kinnan the dorks make 2 (+1 with Familiar: {U} and 1 over: Birds+Elves = 2, so it holds); one dork, no Great Oak, no Oddity: no win',
      [
        hasWinningLoop(game),
        hasWinningLoop(withoutKinnan),
        hasWinningLoop(oneDork),
        hasWinningLoop(noOak),
        hasWinningLoop(noOddity),
      ],
      [true, true, false, false, false],
    );
  }
  {
    const game = board(
      [
        KINNAN,
        DEADEYE_NAVIGATOR,
        GREAT_OAK_GUARDIAN,
        BIOMANCERS_FAMILIAR,
        'Birds of Paradise',
        'Llanowar Elves',
        'Forest',
        'Island',
      ],
      [ULVENWALD_ODDITY],
    );
    const won = goForTheWin(game);
    const attempt = game.winAttempt();
    check(
      'the win: every opponent loses their life; the attempt names Deadeye Navigator and Great Oak Guardian (Kinnan only when Oddity must be flipped for)',
      [won, game.life, attempt?.perms],
      [true, [0, 0, 0], [DEADEYE_NAVIGATOR, GREAT_OAK_GUARDIAN]],
    );
  }
  {
    // Great Oak comes back sick each blink: Cryptolith Rite's mana for it does not count (Deadeye + Birds make 2)
    const game = board(
      [
        DEADEYE_NAVIGATOR,
        GREAT_OAK_GUARDIAN,
        'Cryptolith Rite',
        'Birds of Paradise',
        'Forest',
        'Island',
      ],
      [ULVENWALD_ODDITY],
    );
    check(
      'the loop does not count the mana of Great Oak Guardian itself (it re-enters summoning sick)',
      hasWinningLoop(game),
      false,
    );
  }
  {
    const game = board(
      [
        KINNAN,
        DEADEYE_NAVIGATOR,
        GREAT_OAK_GUARDIAN,
        BIOMANCERS_FAMILIAR,
        'Birds of Paradise',
        'Llanowar Elves',
        'Forest',
        'Island',
      ],
      [],
      [ULVENWALD_ODDITY],
    );
    goForTheWin(game);
    check(
      'Oddity only in the library: the win needs Kinnan to flip for it, so the attempt names him last',
      game.winAttempt()?.perms,
      [DEADEYE_NAVIGATOR, GREAT_OAK_GUARDIAN, KINNAN],
    );
  }
  {
    const game = board(
      [DEADEYE_NAVIGATOR],
      [],
      ['Llanowar Elves', GREAT_OAK_GUARDIAN, BIOMANCERS_FAMILIAR],
    );
    const picked = game.tutorTarget(() => true, false);
    const sibling = board([], [], [DEADEYE_NAVIGATOR, 'Llanowar Elves']);
    check(
      'a tutor takes the missing loop piece (Great Oak Guardian with Deadeye out; Deadeye over a dork otherwise)',
      [picked?.name, sibling.tutorTarget(() => true, false)?.name],
      [GREAT_OAK_GUARDIAN, DEADEYE_NAVIGATOR],
    );
  }
  {
    const decklist = C.loadDecklist(
      path.join(ROOT, 'decks', 'kinnan', 'decklist.txt'),
    );
    check(
      'the sideboard is not in the library (99 cards and the commander)',
      [
        decklist.library.length,
        decklist.library.includes('Trinisphere'),
        decklist.commanders,
      ],
      [99, false, [KINNAN]],
    );
  }

  return allPassed;
}
