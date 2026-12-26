/** Tests of the winning lines (npm run sim -- gale-haunted-undying --test): found by the search and played to the win. */
import * as C from '../../../../engine/cards/cards';
import { Permanent } from '../../../../engine/game/game-types';
import { Rng } from '../../../../engine/util/rng';
import { GALE } from '../../shared/cards';
import { GALE_CONFIG } from '../../shared/config';
import { HAUNTED_ONE } from '../cards';
import { GaleHauntedUndyingGame } from '../game';

const LINE_LIBRARY = [
  "Thassa's Oracle",
  'Demonic Consultation',
  'Demonic Tutor',
  'Culling the Weak',
  'Dark Ritual',
  'Saw in Half',
  'Entomb',
  'Reanimate',
  'Diabolic Intent',
  'Unearth',
];

function board(hand: string[], battlefield: string[]): GaleHauntedUndyingGame {
  const library = LINE_LIBRARY.filter((name) => !hand.includes(name));
  const game = new GaleHauntedUndyingGame(
    [GALE],
    [...library, ...new Array(30).fill('Mind Stone')],
    new Rng(1),
    { ...GALE_CONFIG, line_search_positions: 20000 },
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
  check(
    'Spellseeker alone wins for five mana with Springleaf Drum tapping Gale',
    playTurn(
      board(
        ['Spellseeker'],
        [GALE, HAUNTED_ONE, 'Springleaf Drum', ...seas(5)],
      ),
    ),
    true,
  );
  check(
    "Survivors' Encampment taps Gale as well",
    playTurn(
      board(
        ['Spellseeker'],
        [GALE, HAUNTED_ONE, "Survivors' Encampment", ...seas(5)],
      ),
    ),
    true,
  );
  check(
    'Spellseeker alone wins for six mana when Gale attacks',
    playTurn(board(['Spellseeker'], [GALE, HAUNTED_ONE, ...seas(6)])),
    true,
  );
  check(
    'without Haunted One it does not',
    playTurn(board(['Spellseeker'], [GALE, ...seas(6)])),
    false,
  );
  const energyTap = board(['Energy Tap'], [GALE, HAUNTED_ONE, sea]);
  energyTap.castInstantOrSorcery(energyTap.hand[0]);
  check(
    'Energy Tap on Gale: three mana and undying',
    [
      energyTap.pool.C,
      energyTap.hasOwnKeyword(energyTap.findPermanent(GALE)!, 'undying'),
    ],
    [3, true],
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
  runPlayTests(check);
  runScholarLoopTests(check);
  return allPassed;
}

type Check = (label: string, got: unknown, expect: unknown) => void;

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
    [GALE, HAUNTED_ONE, sea, sea, sea],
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

/** The Scholar variant (lists/scholar.txt): endless black mana, then Torment of Hailfire. */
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
