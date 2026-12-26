/** Tests of the Floodcaller deck (npm run sim -- gale-floodcaller-mill --test). */
import * as C from '../../../../engine/cards/cards';
import { BANISHING_KNACK } from '../../../../engine/card-rules/banishing-knack';
import { MNEMONIC_BETRAYAL } from '../../../../engine/card-rules/mnemonic-betrayal';
import { Candidate, Permanent } from '../../../../engine/game/game-types';
import {
  BRAIN_FREEZE,
  REANIMATE,
  THASSAS_ORACLE,
} from '../../../../engine/game/oracle-combo-deck';
import { Rng } from '../../../../engine/util/rng';
import { GALE } from '../../shared/cards';
import {
  ENTOMB,
  HULLBREAKER_HORROR,
  LOOP_ROCKS,
  VALLEY_FLOODCALLER,
} from '../cards';
import { FLOODCALLER_CONFIG } from '../config';
import { endlessManaCandidates } from '../endless-mana';
import {
  endStepFloodcallerCandidates,
  keepManaForFloodcallerCandidates,
} from '../floodcaller-ahead';
import { GaleFloodcallerMillGame } from '../game';
import { hullbreakerReanimationCandidates } from '../../shared/mill-loops/hullbreaker-reanimation';
import { millLoopCandidates } from '../../shared/mill-loops/mill-loop';

const WHOLE_LIBRARY = [
  VALLEY_FLOODCALLER,
  BANISHING_KNACK,
  BRAIN_FREEZE,
  HULLBREAKER_HORROR,
  ENTOMB,
  REANIMATE,
  THASSAS_ORACLE,
  'Demonic Consultation',
  'Sol Ring',
];

/** A board on turn 4; the library holds the pieces that are not in hand or out, and Islands. */
function board(
  hand: string[],
  battlefield: string[],
  settings: Record<string, number> = {},
): GaleFloodcallerMillGame {
  const isElsewhere = (name: string) =>
    hand.includes(name) || battlefield.includes(name);
  const library = [
    ...WHOLE_LIBRARY.filter((name) => !isElsewhere(name)),
    ...new Array<string>(40).fill('Island'),
  ];
  const game = new GaleFloodcallerMillGame([], library, new Rng(1), {
    ...FLOODCALLER_CONFIG,
    ...settings,
  });
  game.startTurn();
  game.turn = 4;
  game.mayHaveStaticEffects = true;
  for (const name of battlefield) {
    const card = C.get(name);
    const permanent = new Permanent(card, card.land);
    permanent.sick = false;
    game.putOntoBattlefield(permanent);
  }
  game.hand = hand.map((name) => C.get(name));
  game.graveyard = [];
  return game;
}

/** Puts these cards into our graveyard instead of our library. */
function bin(game: GaleFloodcallerMillGame, names: string[]): void {
  game.library = game.library.filter((card) => !names.includes(card.name));
  game.graveyard = names.map((name) => C.get(name));
}

function playTheLoop(game: GaleFloodcallerMillGame): [boolean, boolean] {
  const [loop] = millLoopCandidates(game);
  const isPlayed = !!loop && loop.action() === true;
  return [isPlayed, game.hasWon()];
}

function playAll(candidates: () => Candidate[]): void {
  for (let step = 0; step < 5; step++) {
    const [next] = candidates();
    if (!next || next.action() === false) return;
  }
}

const KNACK_AND_FREEZE = [BANISHING_KNACK, BRAIN_FREEZE];

type Check = (label: string, got: unknown, expect: unknown) => void;

function testFloodcallerLoop(check: Check): void {
  for (const rock of LOOP_ROCKS.filter((name) => name !== 'Mox Opal')) {
    const lands = ['Island', 'Island', 'Island', 'Swamp'];
    const game = board(
      [...KNACK_AND_FREEZE, rock],
      [VALLEY_FLOODCALLER, GALE, ...lands],
    );
    check(
      `the loop: ${rock} in hand, four lands, Knack on the Floodcaller mills the table`,
      [...playTheLoop(game), game.hasMilledOpponentsOut],
      [true, true, true],
    );
  }
  check(
    'the loop: Mox Amber with Gale makes the blue mana itself, so one land is enough',
    playTheLoop(
      board(KNACK_AND_FREEZE, [
        VALLEY_FLOODCALLER,
        GALE,
        'Mox Amber',
        'Island',
      ]),
    ),
    [true, true],
  );
  check(
    'the loop: Mox Opal with three artifacts does the same',
    playTheLoop(
      board(KNACK_AND_FREEZE, [
        VALLEY_FLOODCALLER,
        'Mox Opal',
        'Lotus Petal',
        'Mox Diamond',
        'Island',
      ]),
    ),
    [true, true],
  );
  check(
    'the loop: Sol Ring and one Island: the colourless mana is not enough for Brain Freeze',
    playTheLoop(
      board(KNACK_AND_FREEZE, [VALLEY_FLOODCALLER, 'Sol Ring', 'Island']),
    ),
    [false, false],
  );
  check(
    'the loop: Sol Ring and one Island with Arcane Signet, which is cast again for blue mana',
    playTheLoop(
      board(
        [...KNACK_AND_FREEZE, 'Arcane Signet'],
        [VALLEY_FLOODCALLER, 'Sol Ring', 'Island'],
      ),
    ),
    [true, true],
  );
  check(
    'the loop: a signet alone loses mana each round',
    playTheLoop(
      board(KNACK_AND_FREEZE, [
        VALLEY_FLOODCALLER,
        'Arcane Signet',
        'Island',
        'Island',
        'Island',
      ]),
    ),
    [false, false],
  );
  {
    const game = board(KNACK_AND_FREEZE, [
      VALLEY_FLOODCALLER,
      'Mox Amber',
      GALE,
      'Island',
      'Island',
    ]);
    game.findPermanent(VALLEY_FLOODCALLER)!.sick = true;
    check(
      'the loop: a Floodcaller that came this turn cannot tap',
      playTheLoop(game),
      [false, false],
    );
  }
  {
    const game = board(
      ['Ponder', BRAIN_FREEZE],
      [VALLEY_FLOODCALLER, GALE, 'Mox Amber', 'Island', 'Island'],
    );
    bin(game, [BANISHING_KNACK]);
    check(
      'the loop: Knack in the graveyard is cast by Gale when we cast Ponder',
      playTheLoop(game),
      [true, true],
    );
  }
  {
    const game = board(
      [BANISHING_KNACK, 'Ponder'],
      [VALLEY_FLOODCALLER, GALE, 'Mox Amber', 'Island', 'Island'],
    );
    bin(game, [BRAIN_FREEZE]);
    check(
      'the loop: so is Brain Freeze, with its storm copies',
      playTheLoop(game),
      [true, true],
    );
  }
  check(
    'the loop: Demonic Tutor finds Brain Freeze with the mana of the loop',
    playTheLoop(
      board(
        [BANISHING_KNACK, 'Demonic Tutor'],
        [VALLEY_FLOODCALLER, GALE, 'Mox Amber', 'Underground Sea'],
      ),
    ),
    [true, true],
  );
  {
    const game = board(
      [BANISHING_KNACK, BRAIN_FREEZE, 'Chrome Mox', 'Counterspell'],
      [VALLEY_FLOODCALLER, 'Island', 'Island', 'Island'],
    );
    playTheLoop(game);
    check(
      'the loop: Chrome Mox exiles nothing from our hand',
      game.hand.map((card) => card.name),
      ['Counterspell'],
    );
  }
}

function testColoursAndTargets(check: Check): void {
  check(
    'the loop: Dimir Signet turns colourless mana into blue mana too',
    playTheLoop(
      board(
        [...KNACK_AND_FREEZE, 'Dimir Signet'],
        [VALLEY_FLOODCALLER, 'Sol Ring', 'Island'],
      ),
    ),
    [true, true],
  );
  check(
    'Hullbreaker Horror with Sol Ring and Mana Vault casts Arcane Signet for the blue mana',
    playTheLoop(
      board(
        [BRAIN_FREEZE, 'Mana Vault', 'Arcane Signet'],
        [HULLBREAKER_HORROR, 'Sol Ring', 'Swamp'],
      ),
    ),
    [true, true],
  );
  check(
    'endless colourless mana with nothing to cast it on is not made',
    endlessManaCandidates(
      board(
        [BANISHING_KNACK, 'Demonic Tutor'],
        [VALLEY_FLOODCALLER, 'Sol Ring', 'Island'],
      ),
    ).length,
    0,
  );
  const game = board(KNACK_AND_FREEZE, [
    VALLEY_FLOODCALLER,
    GALE,
    'Mox Amber',
    'Island',
  ]);
  const cardsInLibrary = game.library.length;
  playTheLoop(game);
  check(
    'the spare copies of Brain Freeze never mill us',
    game.library.length,
    cardsInLibrary,
  );
}

function testAnswers(check: Check): void {
  const game = board(KNACK_AND_FREEZE, [
    VALLEY_FLOODCALLER,
    GALE,
    'Mox Amber',
    'Island',
  ]);
  game.podAnswersWin = () => {
    const attempt = game.winAttempt()!;
    check(
      'the loop is answered once: a counterspell on the artifact or removal on the Floodcaller',
      [attempt.spells, attempt.perms],
      [['Mox Amber'], [VALLEY_FLOODCALLER]],
    );
    return true;
  };
  check(
    'a loop that was stopped wins nothing, Knack is spent and Brain Freeze is kept',
    [...playTheLoop(game), game.hand.map((card) => card.name)],
    [true, false, [BRAIN_FREEZE]],
  );
}

function testEndlessMana(check: Check): void {
  {
    const game = board(
      [BANISHING_KNACK, 'The One Ring'],
      [VALLEY_FLOODCALLER, GALE, 'Mox Amber', 'Island'],
    );
    game.library.reverse(); // (the pieces are at the bottom)
    game.develop(false);
    check(
      'no finisher in hand: the loop makes endless mana, The One Ring is cast again and again until Brain Freeze comes',
      game.hasWon(),
      true,
    );
  }
  check(
    'no finisher in hand and nothing to dig with: the loop is not shown',
    endlessManaCandidates(
      board(
        [BANISHING_KNACK],
        [VALLEY_FLOODCALLER, GALE, 'Mox Amber', 'Island'],
      ),
    ).length,
    0,
  );
}

function testFloodcallerAhead(check: Check): void {
  const game = board(
    [VALLEY_FLOODCALLER, ...KNACK_AND_FREEZE, 'Lotus Petal'],
    ['Island', 'Island', 'Swamp'],
  );
  playAll(() => keepManaForFloodcallerCandidates(game));
  check(
    'the Floodcaller waits: its three mana are kept on our turn',
    [game.manaHeldForEndStep(), game.isOnBattlefield(VALLEY_FLOODCALLER)],
    [3, false],
  );
  playAll(() => endStepFloodcallerCandidates(game));
  check(
    'it comes in the end step, and can tap on our next turn',
    [
      game.isOnBattlefield(VALLEY_FLOODCALLER),
      (game.startTurn(), game.findPermanent(VALLEY_FLOODCALLER)!.sick),
    ],
    [true, false],
  );
  check(
    'with every other card of the loop missing it stays in hand',
    endStepFloodcallerCandidates(
      board([VALLEY_FLOODCALLER], ['Island', 'Island', 'Swamp']),
    ).length,
    0,
  );
}

function testHullbreaker(check: Check): void {
  {
    const game = board(
      [ENTOMB, REANIMATE, BRAIN_FREEZE, 'Lotus Petal', 'Mox Amber'],
      ['Swamp', 'Swamp', 'Island', 'Island', GALE],
    );
    const lifeBefore = game.myLife;
    playAll(() => hullbreakerReanimationCandidates(game));
    check(
      'Entomb and Reanimate bring Hullbreaker Horror back for 7 life',
      [game.isOnBattlefield(HULLBREAKER_HORROR), lifeBefore - game.myLife],
      [true, 7],
    );
    check(
      'it loops the same turn with Lotus Petal and Mox Amber',
      playTheLoop(game),
      [true, true],
    );
  }
  check(
    'Entomb waits while there are no artifacts to loop',
    hullbreakerReanimationCandidates(
      board([ENTOMB, REANIMATE], ['Swamp', 'Swamp', 'Island']),
    ).length,
    0,
  );
  {
    const game = board(
      ['Brainstorm', 'Lotus Petal', 'Mox Amber'],
      ['Swamp', 'Island', GALE],
    );
    bin(game, [REANIMATE, HULLBREAKER_HORROR, THASSAS_ORACLE]);
    game.castInstantOrSorcery(C.get('Brainstorm'));
    check(
      "an instant lets Gale cast Reanimate from the graveyard: on Hullbreaker Horror, not Thassa's Oracle",
      game.isOnBattlefield(HULLBREAKER_HORROR),
      true,
    );
  }
  {
    const game = board(
      [ENTOMB, 'Ponder'],
      [VALLEY_FLOODCALLER, GALE, 'Swamp', 'Island'],
    );
    playAll(() => hullbreakerReanimationCandidates(game));
    check(
      'with the Floodcaller and Gale out, Entomb finds Banishing Knack',
      game.graveyard.map((card) => card.name).includes(BANISHING_KNACK),
      true,
    );
  }
}

function testChoices(check: Check): void {
  const find = (game: GaleFloodcallerMillGame, isAllowed = () => true) =>
    game.tutorTarget(isAllowed, false)?.name;
  check(
    'a tutor finds the last piece of the loop',
    find(board([BRAIN_FREEZE, 'Sol Ring'], [VALLEY_FLOODCALLER, 'Island'])),
    BANISHING_KNACK,
  );
  check(
    "a tutor finds Demonic Consultation with Thassa's Oracle in hand and no piece of a loop",
    find(board([THASSAS_ORACLE], ['Sol Ring', 'Island'])),
    'Demonic Consultation',
  );
  check(
    'with a head start of 9 it goes for the loop all the same',
    find(
      board([THASSAS_ORACLE], ['Sol Ring', 'Island'], { loop_head_start: 9 }),
    ),
    VALLEY_FLOODCALLER,
  );
  check(
    'a tutor finds an artifact when the loop has its cards but none to return',
    find(board(KNACK_AND_FREEZE, [VALLEY_FLOODCALLER, 'Island'])),
    'Sol Ring',
  );
  const game = board([BRAIN_FREEZE], ['Island']);
  const isBinnedBeforeALand = (name: string) =>
    game.discardValue(C.get(name)) < game.discardValue(C.get('Island'));
  check(
    'discards: Mnemonic Betrayal and Hullbreaker Horror go first, a piece of the loop is kept',
    [
      isBinnedBeforeALand(MNEMONIC_BETRAYAL),
      isBinnedBeforeALand(HULLBREAKER_HORROR),
      game.discardValue(C.get(BRAIN_FREEZE)) >
        game.discardValue(C.get('Force of Will')),
    ],
    [true, true, true],
  );
  const isWheelHeld = (hand: string[]) => {
    const wheelGame = board(hand, ['Sol Ring', 'Island', 'Swamp']);
    wheelGame.candidates(false);
    return wheelGame.holdNames.has('Windfall');
  };
  check(
    'Windfall is held while a piece of a win is in hand',
    [isWheelHeld(['Windfall', BANISHING_KNACK]), isWheelHeld(['Windfall'])],
    [true, false],
  );
}

export function runGaleFloodcallerMillTests(): boolean {
  let allPassed = true;
  const check: Check = (label, got, expect) => {
    const good = JSON.stringify(got) === JSON.stringify(expect);
    console.log(
      `${good ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expect)}`,
    );
    if (!good) allPassed = false;
  };
  testFloodcallerLoop(check);
  testColoursAndTargets(check);
  testAnswers(check);
  testEndlessMana(check);
  testFloodcallerAhead(check);
  testHullbreaker(check);
  testChoices(check);
  console.log(allPassed ? 'ALL OK' : 'SOME TESTS FAILED');
  return allPassed;
}
