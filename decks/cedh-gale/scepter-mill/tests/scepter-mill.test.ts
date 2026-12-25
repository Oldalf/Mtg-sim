/** Tests of the Scepter deck (npm run sim -- gale-scepter-mill --test). */
import * as C from '../../../../engine/cards/cards';
import {
  DRAMATIC_REVERSAL,
  ISOCHRON_SCEPTER,
} from '../../../../engine/card-rules/isochron-scepter';
import { MNEMONIC_BETRAYAL } from '../../../../engine/card-rules/mnemonic-betrayal';
import { Permanent } from '../../../../engine/game/game-types';
import {
  BRAIN_FREEZE,
  THASSAS_ORACLE,
} from '../../../../engine/game/oracle-combo-deck';
import { Rng } from '../../../../engine/util/rng';
import { SCEPTER_CONFIG } from '../config';
import { endlessManaCandidates } from '../endless-mana';
import { GaleScepterMillGame } from '../game';
import { scepterLoopCandidates } from '../scepter-loop';

const WHOLE_LIBRARY = [
  ISOCHRON_SCEPTER,
  DRAMATIC_REVERSAL,
  BRAIN_FREEZE,
  THASSAS_ORACLE,
  'Demonic Consultation',
  'Sol Ring',
];

/** A board on turn 4; the library holds the pieces that are not in hand, and Islands. */
function board(
  hand: string[],
  battlefield: string[],
  settings: Record<string, number> = {},
): GaleScepterMillGame {
  const library = [
    ...WHOLE_LIBRARY.filter((name) => !hand.includes(name)),
    ...new Array<string>(40).fill('Island'),
  ];
  const game = new GaleScepterMillGame([], library, new Rng(1), {
    ...SCEPTER_CONFIG,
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

function playTheLoop(game: GaleScepterMillGame): [boolean, boolean] {
  const [loop] = scepterLoopCandidates(game);
  const isPlayed = !!loop && loop.action() === true;
  return [isPlayed, game.hasWon()];
}

const ALL_THREE = [ISOCHRON_SCEPTER, DRAMATIC_REVERSAL, BRAIN_FREEZE];

export function runGaleScepterMillTests(): boolean {
  let allPassed = true;
  const check = (label: string, got: unknown, expect: unknown) => {
    const good = JSON.stringify(got) === JSON.stringify(expect);
    console.log(
      `${good ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expect)}`,
    );
    if (!good) allPassed = false;
  };

  {
    const game = board(ALL_THREE, ['Sol Ring', 'Island', 'Swamp', 'Swamp']);
    check(
      'the loop: Sol Ring and three lands cast the Scepter, loop on two mana and mill the table with the Island kept for Brain Freeze',
      [...playTheLoop(game), game.hasMilledOpponentsOut],
      [true, true, true],
    );
  }
  check(
    'the loop: Sol Ring and two lands are a mana short',
    playTheLoop(board(ALL_THREE, ['Sol Ring', 'Island', 'Swamp'])),
    [false, false],
  );
  check(
    'the loop: Sol Ring and Arcane Signet make a mana a round, so two lands are enough',
    playTheLoop(
      board(ALL_THREE, ['Sol Ring', 'Arcane Signet', 'Island', 'Swamp']),
    ),
    [true, true],
  );
  check(
    'the loop: lands alone never pay for a second round',
    playTheLoop(board(ALL_THREE, new Array<string>(8).fill('Island'))),
    [false, false],
  );
  check(
    'the loop: Demonic Tutor finds Brain Freeze with the mana of the loop',
    playTheLoop(
      board(
        [ISOCHRON_SCEPTER, DRAMATIC_REVERSAL, 'Demonic Tutor'],
        ['Sol Ring', 'Arcane Signet', 'Island', 'Swamp'],
      ),
    ),
    [true, true],
  );
  check(
    'the loop: Muddle the Mixture is transmuted for Brain Freeze',
    playTheLoop(
      board(
        [ISOCHRON_SCEPTER, DRAMATIC_REVERSAL, 'Muddle the Mixture'],
        ['Sol Ring', 'Arcane Signet', 'Island', 'Swamp'],
      ),
    ),
    [true, true],
  );
  {
    const game = board([BRAIN_FREEZE], ['Sol Ring', 'Island', 'Swamp']);
    const scepter = new Permanent(C.get(ISOCHRON_SCEPTER));
    scepter.cardsExiledWithIt = [C.get(DRAMATIC_REVERSAL)];
    game.putOntoBattlefield(scepter);
    check(
      'the loop: a Scepter that is out already with Reversal needs its activation only',
      playTheLoop(game),
      [true, true],
    );
  }
  {
    const game = board(ALL_THREE, ['Sol Ring', 'Island', 'Swamp', 'Swamp']);
    game.podAnswersWin = () => {
      const attempt = game.winAttempt()!;
      check(
        'the loop is answered once: a counterspell on Dramatic Reversal or removal on the Scepter',
        [attempt.spells, attempt.perms],
        [[DRAMATIC_REVERSAL], [ISOCHRON_SCEPTER]],
      );
      return true;
    };
    check(
      'a loop that was stopped wins nothing, and the Scepter is tapped',
      [
        ...playTheLoop(game),
        game.battlefield.find(
          (permanent) => permanent.card.name === ISOCHRON_SCEPTER,
        )?.tapped,
        game.opponentLibrarySizes.every((size) => size > 0),
      ],
      [true, false, true, true],
    );
  }
  {
    const game = board(
      [ISOCHRON_SCEPTER, DRAMATIC_REVERSAL, 'The One Ring'],
      ['Sol Ring', 'Arcane Signet', 'Island', 'Swamp'],
    );
    game.library.reverse(); // (the pieces are at the bottom)
    game.develop(false);
    check(
      'no finisher in hand: the loop makes endless mana, The One Ring draws until Brain Freeze comes, and it mills the table',
      game.hasWon(),
      true,
    );
  }
  check(
    'no finisher in hand and nothing to dig with: the loop is not shown',
    endlessManaCandidates(
      board(
        [ISOCHRON_SCEPTER, DRAMATIC_REVERSAL],
        ['Sol Ring', 'Arcane Signet', 'Island', 'Swamp'],
      ),
    ).length,
    0,
  );
  {
    const twoOfThree = [ISOCHRON_SCEPTER, DRAMATIC_REVERSAL];
    const find = (game: GaleScepterMillGame, isAllowed = () => true) =>
      game.tutorTarget(isAllowed, false)?.name;
    check(
      'a tutor finds the last piece of the loop',
      find(board(twoOfThree, ['Sol Ring', 'Island'])),
      BRAIN_FREEZE,
    );
    check(
      "a tutor finds Demonic Consultation with Thassa's Oracle in hand and no piece of the loop",
      find(board([THASSAS_ORACLE], ['Sol Ring', 'Island'])),
      'Demonic Consultation',
    );
    check(
      'with a head start of 9 it goes for the Scepter all the same',
      find(
        board([THASSAS_ORACLE], ['Sol Ring', 'Island'], {
          scepter_head_start: 9,
        }),
      ),
      ISOCHRON_SCEPTER,
    );
    check(
      'a tutor for instants finds Dramatic Reversal, as it can find no Scepter',
      board([BRAIN_FREEZE], ['Sol Ring', 'Island']).tutorTarget(
        (card) => card.isInstantOrSorcery,
        false,
      )?.name,
      DRAMATIC_REVERSAL,
    );
    check(
      'a tutor finds a rock when the loop has its cards but no nonland mana',
      find(board(ALL_THREE, ['Island', 'Swamp', 'Swamp', 'Island'])),
      'Sol Ring',
    );
  }
  {
    const game = board([BRAIN_FREEZE], ['Island']);
    check(
      'discards: a piece of the loop is kept, Mnemonic Betrayal goes first (Gale casts it from the graveyard)',
      [
        game.discardValue(C.get(BRAIN_FREEZE)) >
          game.discardValue(C.get('Force of Will')),
        game.discardValue(C.get(MNEMONIC_BETRAYAL)) <
          game.discardValue(C.get('Island')),
      ],
      [true, true],
    );
  }

  {
    const isWheelOffered = (hand: string[]) => {
      const game = board(hand, ['Sol Ring', 'Island', 'Swamp']);
      game.candidates(false);
      return !game.holdNames.has('Windfall');
    };
    check(
      'Windfall is held while a piece of a win is in hand',
      [
        isWheelOffered(['Windfall', ISOCHRON_SCEPTER]),
        isWheelOffered(['Windfall']),
      ],
      [false, true],
    );
  }

  console.log(allPassed ? 'ALL OK' : 'SOME TESTS FAILED');
  return allPassed;
}
