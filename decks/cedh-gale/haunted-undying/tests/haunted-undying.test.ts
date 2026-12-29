/** Tests of the winning lines (npm run sim -- gale-haunted-undying --test): found by the search and played to the win. */
import * as C from '../../../../engine/cards/cards';
import { Permanent } from '../../../../engine/game/game-types';
import {
  playOpponentsEndStep,
  playOurEndStep,
} from '../../../../engine/game/instant-speed';
import { Rng } from '../../../../engine/util/rng';
import { GALE } from '../../shared/cards';
import { GALE_CONFIG } from '../../shared/config';
import { winningLineCandidates } from '../../shared/line-player';
import { GaleHauntedUndyingGame } from '../game';

const LINE_LIBRARY = [
  "Thassa's Oracle",
  'Demonic Consultation',
  'Demonic Tutor',
  'Culling the Weak',
  'Dark Ritual',
  'Entomb',
  'Reanimate',
  'Diabolic Intent',
];

function board(hand: string[], battlefield: string[]): GaleHauntedUndyingGame {
  const library = LINE_LIBRARY.filter((name) => !hand.includes(name));
  const game = new GaleHauntedUndyingGame(
    [GALE],
    [...library, ...new Array(30).fill('Mind Stone')],
    new Rng(1),
    {
      ...GALE_CONFIG,
      line_search_positions: 20000,
      opponents_end_step: true,
      griselbrand_life_kept: 1,
    },
  );
  game.startTurn();
  game.turn = 5;
  game.command = [];
  game.mayHaveStaticEffects = true;
  for (const name of battlefield) {
    const permanent = new Permanent(C.get(name), C.get(name).land);
    permanent.sick = false;
    game.putOntoBattlefield(permanent);
  }
  game.hand = hand.map((name) => C.get(name));
  return game;
}

/** Develops the turn as a real one: the first main phase, combat, the second main phase. */
function playTurn(game: GaleHauntedUndyingGame): boolean {
  if (!game.develop(false)) {
    game.combat();
    game.develop(true);
  }
  return game.hasWon();
}

export function runHauntedUndyingTests(): boolean {
  let allPassed = true;
  const check = (label: string, got: unknown, expect: unknown) => {
    const good = JSON.stringify(got) === JSON.stringify(expect);
    console.log(
      `${good ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expect)}`,
    );
    if (!good) allPassed = false;
  };
  const sea = 'Underground Sea';
  const seas = (count: number) => new Array(count).fill(sea);

  check(
    'Dark Ritual + Demonic Tutor with Gale out win for three mana',
    playTurn(board(['Dark Ritual', 'Demonic Tutor'], [GALE, ...seas(3)])),
    true,
  );
  check(
    'and not for two',
    playTurn(board(['Dark Ritual', 'Demonic Tutor'], [GALE, ...seas(2)])),
    false,
  );
  const manaFromDarkPetition = (graveyard: string[]) => {
    const game = board(['Dark Petition'], [GALE, ...seas(5)]);
    game.command = [];
    game.graveyard = graveyard.map((name) => C.get(name));
    game.castInstantOrSorcery(game.hand[0]);
    return [game.pool.B, game.hand.length];
  };
  check(
    'Dark Petition tutors, and adds BBB with two spells in the graveyard',
    [
      manaFromDarkPetition(['Opt', 'Duress']),
      manaFromDarkPetition(['Opt', 'Mind Stone']),
    ],
    [
      [3, 1],
      [0, 1],
    ],
  );
  // (a Signet makes both colours at once: paid one after the other, the two spells would get stuck)
  check(
    'Oracle + Demonic Consultation are paid together from two lands and a Signet',
    playTurn(
      board(
        ["Thassa's Oracle", 'Demonic Consultation'],
        ['Swamp', 'Island', 'Dimir Signet'],
      ),
    ),
    true,
  );
  runTutorLineTests(check);
  runPlayTests(check);
  runScholarLoopTests(check);
  runMillAndFlashTests(check);
  runGriselbrandTests(check);
  return allPassed;
}

type Check = (label: string, got: unknown, expect: unknown) => void;

/** The tutors of this list in a searched line: found with just enough mana, not with one less, and played to the win. */
function runTutorLineTests(check: Check): void {
  const winsByLine = (hand: string[], landCount: number): boolean => {
    const game = board(hand, new Array(landCount).fill('Underground Sea'));
    const [line] = winningLineCandidates(game, true);
    if (!line) return false;
    line.action();
    // (the line leaves the last two spells to the engine's own candidate)
    return playTurn(game);
  };
  const oracle = "Thassa's Oracle";
  const consultation = 'Demonic Consultation';
  const tutorHands: [string[], number][] = [
    [[oracle, 'Solve the Equation'], 6],
    [[oracle, 'Beseech the Mirror'], 7],
    [[oracle, 'Wishclaw Talisman'], 6],
    [[oracle, 'Mystical Tutor', 'Brainstorm'], 5],
    [[consultation, 'Muddle the Mixture'], 6],
    [[consultation, 'Shred Memory'], 6],
    [[consultation, 'Step Through'], 5],
    [[consultation, 'Vedalken Aethermage'], 6],
  ];
  for (const [hand, mana] of tutorHands)
    check(
      `a line with ${hand.join(' + ')} wins for ${mana} mana, not ${mana - 1}`,
      [winsByLine(hand, mana), winsByLine(hand, mana - 1)],
      [true, false],
    );
}

/** The deck's own plays: other ways to pay for the win, and what it keeps, finds and refuses. */
function runPlayTests(check: Check): void {
  const sea = 'Underground Sea';
  check(
    'Beseech the Mirror, bargained with Mind Stone, casts Oracle free: five mana win without blue',
    playTurn(
      board(
        ['Beseech the Mirror', 'Demonic Consultation'],
        ['Swamp', 'Swamp', 'Swamp', 'Swamp', 'Mind Stone'],
      ),
    ),
    true,
  );
  check(
    'but not under a Vexing Bauble, which counters a free Oracle',
    playTurn(
      withStax(
        board(
          ['Beseech the Mirror', 'Demonic Consultation'],
          ['Swamp', 'Swamp', 'Swamp', 'Swamp', 'Mind Stone', 'Vexing Bauble'],
        ),
      ),
    ),
    false,
  );
  for (const tapper of ['Springleaf Drum', 'Holdout Settlement'])
    check(
      `two Islands and ${tapper}: Oracle is tapped for Demonic Consultation`,
      playTurn(
        board(
          ["Thassa's Oracle", 'Demonic Consultation'],
          ['Island', 'Island', tapper],
        ),
      ),
      true,
    );

  const withPonder = board(['Ponder'], ['Island', 'Island']);
  withPonder.library = ['Swamp', 'Demonic Consultation', 'Mind Stone'].map(
    C.get,
  );
  playTurn(withPonder);
  check(
    'Ponder takes the missing piece, not a land',
    withPonder.hand.map((card) => card.name),
    ['Demonic Consultation'],
  );

  const withOpt = board(['Opt'], ['Island']);
  withOpt.landDropsUsed = 0;
  withOpt.library = ['Swamp', 'Mind Stone', 'Mind Stone'].map(C.get);
  playTurn(withOpt);
  check(
    'a land drawn during the turn is played',
    withOpt.isOnBattlefield('Swamp'),
    true,
  );

  const withProbe = board(['Gitaxian Probe'], [GALE, sea]);
  withProbe.graveyard = [C.get('Demonic Consultation')];
  withProbe.putOntoBattlefield(new Permanent(C.get("Thassa's Oracle"), null));
  playTurn(withProbe);
  check(
    'Gale does not exile our library for a draw spell',
    withProbe.library.length > 0,
    true,
  );

  const withMuddle = board(['Muddle the Mixture'], [sea, sea, sea]);
  playTurn(withMuddle);
  check(
    'Muddle the Mixture is transmuted for Oracle',
    withMuddle.hand.map((card) => card.name),
    ["Thassa's Oracle"],
  );

  const onePieceShort = board(
    ['Wishclaw Talisman', 'Demonic Consultation'],
    [GALE, 'Scion of Halaster', sea, sea, sea],
  );
  onePieceShort.library.reverse(); // (other line cards come first in it)
  playTurn(onePieceShort);
  check(
    'a tutor with one piece in hand takes the other piece',
    onePieceShort.hand.map((card) => card.name),
    ['Demonic Consultation', "Thassa's Oracle"],
  );

  const withStepThrough = board(['Step Through'], [sea, sea]);
  playTurn(withStepThrough);
  check(
    'Step Through is wizardcycled for Oracle, for two mana',
    withStepThrough.hand.map((card) => card.name),
    ["Thassa's Oracle"],
  );

  const withShredMemory = board(['Shred Memory'], [sea, sea, sea]);
  playTurn(withShredMemory);
  check(
    'Shred Memory is transmuted for Oracle',
    withShredMemory.hand.map((card) => card.name),
    ["Thassa's Oracle"],
  );

  const withDizzySpell = board(
    ['Dizzy Spell', "Thassa's Oracle"],
    [sea, sea, sea],
  );
  playTurn(withDizzySpell);
  check(
    'Dizzy Spell is transmuted for the missing Demonic Consultation',
    withDizzySpell.hand.map((card) => card.name),
    ["Thassa's Oracle", 'Demonic Consultation'],
  );

  const withVault = board(["Lim-Dûl's Vault"], [sea, sea]);
  withVault.library = [
    ...new Array(12).fill('Mind Stone'),
    "Thassa's Oracle",
    ...new Array(8).fill('Mind Stone'),
  ].map(C.get);
  playTurn(withVault);
  check(
    "Lim-Dûl's Vault pays 2 life to put Oracle on top",
    [withVault.library[0].name, withVault.myLife],
    ["Thassa's Oracle", 38],
  );

  const pitching = board(['Force of Will', "Thassa's Oracle"], []);
  check(
    'Oracle is not exiled to Force of Will',
    pitching.blueCardToPitch(pitching.hand[0]),
    null,
  );
}

function withStax(game: GaleHauntedUndyingGame): GaleHauntedUndyingGame {
  game.mayFaceStax = true;
  return game;
}

/** The Scholar of the Ages loop: endless black mana, then Torment of Hailfire. */
function runScholarLoopTests(check: Check): void {
  const swamps = (count: number) => new Array<string>(count).fill('Swamp');
  const withoutOracle = (
    hand: string[],
    battlefield: string[],
    loopCardsInLibrary = ['Scholar of the Ages', 'Torment of Hailfire'],
  ) => {
    const game = board(hand, battlefield);
    game.library = [
      ...loopCardsInLibrary,
      ...new Array<string>(30).fill('Mind Stone'),
    ].map(C.get);
    return game;
  };
  const start = ['Entomb', 'Persist', 'Sacrifice'];
  check(
    'Entomb, Persist and Sacrifice win for four mana, with an Oracle nowhere',
    playTurn(withoutOracle(start, swamps(4))),
    true,
  );
  check('and not for three', playTurn(withoutOracle(start, swamps(3))), false);
  check(
    'nor without Torment of Hailfire',
    playTurn(withoutOracle(start, swamps(4), ['Scholar of the Ages'])),
    false,
  );
  check(
    'Culling the Weak does it too, a mana a round',
    playTurn(
      withoutOracle(['Entomb', 'Persist', 'Culling the Weak'], swamps(4)),
    ),
    true,
  );
  check(
    'and Gale exiles no piece of the loop',
    playTurn(withoutOracle(start, [GALE, ...swamps(4)])),
    true,
  );
  check(
    'Phyrexian Altar and Dark Ritual do it without a sacrifice spell',
    playTurn(
      withoutOracle(
        ['Entomb', 'Persist', 'Dark Ritual'],
        ['Phyrexian Altar', ...swamps(4)],
      ),
    ),
    true,
  );
  const lowOnLife = withoutOracle(
    ['Entomb', 'Reanimate', 'Sacrifice'],
    swamps(4),
  );
  lowOnLife.myLife = 20;
  const hasWonOnReanimate = playTurn(lowOnLife);
  check(
    'with Reanimate, seven life a round, it is not started without the life',
    [hasWonOnReanimate, lowOnLife.myLife],
    [false, 20],
  );
  const twoPieces = withoutOracle(
    ['Entomb', 'Persist', 'Demonic Tutor'],
    swamps(2),
    ['Mana Vault', 'Sacrifice', 'Scholar of the Ages', 'Torment of Hailfire'],
  );
  playTurn(twoPieces);
  check(
    'a tutor takes the last piece of the loop',
    twoPieces.hand.map((card) => card.name),
    ['Entomb', 'Persist', 'Sacrifice'],
  );
}

/** Hullbreaker Horror with two artifacts and Brain Freeze, and the flash enablers. */
function runMillAndFlashTests(check: Check): void {
  const seas = (count: number) =>
    new Array<string>(count).fill('Underground Sea');
  const withoutOracle = (hand: string[], battlefield: string[]) => {
    const game = board(hand, battlefield);
    game.library = [
      'Hullbreaker Horror',
      ...new Array<string>(40).fill('Mind Stone'),
    ].map(C.get);
    return game;
  };
  const mill = withoutOracle(
    ['Entomb', 'Persist', 'Brain Freeze', 'Ponder'],
    ['Sol Ring', 'Lotus Petal', ...seas(5)],
  );
  check(
    'Entomb and Persist bring Hullbreaker Horror, which loops Sol Ring and Lotus Petal for Brain Freeze',
    [playTurn(mill), mill.hasMilledOpponentsOut],
    [true, true],
  );
  const noFinisher = withoutOracle(
    ['Entomb', 'Persist'],
    ['Sol Ring', 'Lotus Petal', ...seas(5)],
  );
  playTurn(noFinisher);
  check(
    'and it stays in the library with no Brain Freeze within reach',
    noFinisher.library.some((card) => card.name === 'Hullbreaker Horror'),
    true,
  );

  const pieces = ["Thassa's Oracle", 'Demonic Consultation'];
  const winsInOurEndStep = (hand: string[], battlefield: string[]) => {
    const game = board(hand, battlefield);
    game.config.our_end_step = true;
    return playOurEndStep(game) && game.hasWon();
  };
  check(
    'our end step: Borne Upon a Wind or Emergence Zone, then the Oracle win; nothing with Valley Floodcaller',
    [
      winsInOurEndStep([...pieces, 'Borne Upon a Wind'], seas(5)),
      winsInOurEndStep(pieces, ['Emergence Zone', ...seas(4)]),
      winsInOurEndStep(pieces, ['Valley Floodcaller', ...seas(4)]),
    ],
    [true, true, false],
  );
}

/** Entomb and Reanimate for Griselbrand, who draws until the win is there. */
function runGriselbrandTests(check: Check): void {
  const griselbrandGame = (life: number) => {
    const game = board(
      ['Entomb', 'Reanimate'],
      new Array<string>(5).fill('Underground Sea'),
    );
    // (Entomb shuffles: enough of each piece to be sure of drawing one)
    game.library = [
      'Griselbrand',
      ...new Array<string>(15).fill("Thassa's Oracle"),
      ...new Array<string>(15).fill('Demonic Consultation'),
      ...new Array<string>(10).fill('Mind Stone'),
    ].map(C.get);
    game.myLife = life;
    return game;
  };
  const healthy = griselbrandGame(40);
  check(
    'Entomb and Reanimate bring Griselbrand, who draws the win',
    playTurn(healthy),
    true,
  );
  const low = griselbrandGame(15);
  playTurn(low);
  check(
    'but not when the life is too low',
    low.isOnBattlefield('Griselbrand'),
    false,
  );
  const withSacrifice = griselbrandGame(40);
  withSacrifice.hand.push(C.get('Sacrifice'));
  // (three lands: two bring him back, one casts Sacrifice)
  withSacrifice.battlefield = withSacrifice.battlefield.slice(0, 3);
  playTurn(withSacrifice);
  check(
    'with Sacrifice in hand he draws, then pays for the cards',
    withSacrifice.isOnBattlefield('Griselbrand'),
    false,
  );
  check(
    'Rain of Filth does not pay for the win with two lands',
    playTurn(
      board(
        ["Thassa's Oracle", 'Demonic Consultation', 'Rain of Filth'],
        ['Underground Sea', 'Underground Sea'],
      ),
    ),
    false,
  );
  check(
    'with three it does: two blue, and black for Demonic Tutor and Consultation',
    playTurn(
      board(
        ["Thassa's Oracle", 'Demonic Tutor', 'Rain of Filth'],
        ['Underground Sea', 'Underground Sea', 'Swamp'],
      ),
    ),
    true,
  );
  const tappingOracle = board([], ['Island']);
  const paysTax = () => tappingOracle.wantsToPayOpponentsTax(1);
  const paysBefore = paysTax();
  tappingOracle.exilerPaidForByTappingOracle = C.get('Tainted Pact');
  check(
    'no tax is paid while Oracle is cast to pay for the exiler',
    [paysBefore, paysTax()],
    [true, false],
  );
  const aethermage = board(
    ['Vedalken Aethermage', 'Demonic Consultation'],
    ['Ancient Tomb', 'Underground Sea', 'Underground Sea'],
  );
  playTurn(aethermage);
  check(
    'Vedalken Aethermage is wizardcycled for Oracle',
    aethermage.hasOracle(),
    true,
  );
  const afterNecropotence = board(
    [
      'Demonic Tutor',
      'Vampiric Tutor',
      'Imperial Seal',
      'Mystical Tutor',
      'Grim Tutor',
      'Intuition',
      'Scheming Symmetry',
      'Spellseeker',
      'Force of Will',
      'Sol Ring',
      'Swamp',
      'Swamp',
    ],
    [],
  );
  afterNecropotence.discardToMaximumHandSize();
  const namesKept = afterNecropotence.hand.map((card) => card.name);
  check(
    'a big hand is cut to seven with a land, fast mana and an answer',
    [
      namesKept.length,
      ...['Swamp', 'Sol Ring', 'Force of Will', 'Demonic Tutor'].map((name) =>
        namesKept.includes(name),
      ),
    ],
    [7, true, true, true, true],
  );
  const withZone = griselbrandGame(40);
  withZone.battlefield.pop();
  withZone.enter(C.get('Emergence Zone'), 'hand');
  const isWonAtOnce = playTurn(withZone);
  check(
    'with Emergence Zone the mana waits for the end step before our turn',
    [isWonAtOnce, withZone.isOnBattlefield('Griselbrand')],
    [false, false],
  );
  playOpponentsEndStep(withZone);
  check(
    'and there he comes back and draws the win',
    [
      withZone.isOnBattlefield('Griselbrand'),
      withZone.winPiecesMissing().length,
    ],
    [true, 0],
  );
}
