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
  return allPassed;
}
