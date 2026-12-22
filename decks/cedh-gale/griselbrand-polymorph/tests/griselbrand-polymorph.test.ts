/** Tests of the Griselbrand lines and choices (npm run sim -- gale-griselbrand-polymorph --test). */
import { FLYING_FAERIE_ROGUE } from '../../../../engine/cards/tokens';
import * as C from '../../../../engine/cards/cards';
import { Permanent } from '../../../../engine/game/game-types';
import { playOpponentsEndStep } from '../../../../engine/game/instant-speed';
import { stubTable } from '../../../../engine/pod/stub-table';
import { Rng } from '../../../../engine/util/rng';
import { GRISELBRAND_CONFIG } from '../config';
import { GaleGriselbrandPolymorphGame } from '../game';
import { DRAW_SCORE } from '../lines';

const GALE = 'Gale, Waterdeep Prodigy';
const LINE_SCORE = 96;
const WIN_SCORE = 100;
const BASAL_LANDS = [
  'Underground Sea',
  'Island',
  'Swamp',
  'Island',
  'Swamp',
  'Island',
  'Swamp',
  'Island',
  'Swamp',
];

interface Setup {
  hand?: string[];
  graveyard?: string[];
  battlefield?: string[];
  /** The top of the library, the rest is Islands. */
  library?: string[];
}

function board(setup: Setup): GaleGriselbrandPolymorphGame {
  const filler = new Array(40).fill('Island') as string[];
  const library = [...(setup.library ?? []), ...filler].map((name) =>
    C.get(name),
  );
  const game = new GaleGriselbrandPolymorphGame([], [], new Rng(1), {
    ...GRISELBRAND_CONFIG,
  });
  game.library = library;
  game.startTurn();
  game.turn = 6;
  game.mayHaveStaticEffects = true;
  // a pod game for the win line (inArena), with no opponents acting
  game.arena = stubTable({ real: () => true });
  for (const name of [...BASAL_LANDS, ...(setup.battlefield ?? [])]) {
    const card = C.get(name);
    const permanent = new Permanent(card, card.land);
    permanent.sick = false;
    game.putOntoBattlefield(permanent);
  }
  game.hand = (setup.hand ?? []).map((name) => C.get(name));
  game.graveyard = (setup.graveyard ?? []).map((name) => C.get(name));
  return game;
}

const lineOf = (game: GaleGriselbrandPolymorphGame) =>
  game.candidates(false).find((candidate) => candidate.score === LINE_SCORE);
const drawOf = (game: GaleGriselbrandPolymorphGame) =>
  game.candidates(false).find((candidate) => candidate.score === DRAW_SCORE);
const winOf = (game: GaleGriselbrandPolymorphGame) =>
  game.candidates(false).find((candidate) => candidate.score === WIN_SCORE);
const names = (cards: C.CardDef[]) => cards.map((card) => card.name);

export function runGaleGriselbrandPolymorphTests(): boolean {
  let allPassed = true;
  const check = (label: string, got: unknown, expect: unknown) => {
    const good = JSON.stringify(got) === JSON.stringify(expect);
    console.log(
      `${good ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expect)}`,
    );
    if (!good) allPassed = false;
  };
  const winPieces = ["Thassa's Oracle", 'Demonic Consultation'];

  {
    const game = board({
      hand: ['Animate Dead'],
      graveyard: ['Griselbrand'],
      library: winPieces,
    });
    lineOf(game)?.action();
    drawOf(game)?.action();
    check(
      'Reanimation line: Animate Dead brings Griselbrand back, he draws until Oracle and Consultation are in hand',
      [
        game.isOnBattlefield('Griselbrand'),
        winPieces.every((name) => game.hand.some((card) => card.name === name)),
      ],
      [true, true],
    );
    check(
      '... and then the Oracle line is a win candidate',
      [
        winPieces.every((name) => game.hand.some((c) => c.name === name)),
        !!winOf(game),
      ],
      [true, true],
    );
    winOf(game)?.action();
    check('... and playing it wins the game', game.hasWon(), true);
  }
  {
    const game = board({
      hand: ['Entomb', 'Reanimate'],
      library: ['Island', 'Griselbrand', ...winPieces],
    });
    lineOf(game)?.action();
    drawOf(game)?.action();
    check(
      'Entomb into Reanimate: Griselbrand is in play, 8 life paid, one draw of seven after the library shrank',
      [
        game.isOnBattlefield('Griselbrand'),
        game.myLife < 40,
        game.hand.length >= 7,
      ],
      [true, true, true],
    );
  }
  {
    const game = board({
      hand: ['Polymorph'],
      battlefield: ['Baral, Chief of Compliance'],
      library: ['Island', 'Griselbrand', ...winPieces],
    });
    lineOf(game)?.action();
    drawOf(game)?.action();
    check(
      'Polymorph line: Baral dies, Griselbrand (the next creature card) enters',
      [
        game.isOnBattlefield('Griselbrand'),
        game.isOnBattlefield('Baral, Chief of Compliance'),
        names(game.graveyard).includes('Baral, Chief of Compliance'),
      ],
      [true, false, true],
    );
  }
  {
    const game = board({
      hand: ['Polymorph'],
      battlefield: ['Baral, Chief of Compliance'],
      library: ['Island', "Thassa's Oracle", 'Griselbrand'],
    });
    const wasCast = lineOf(game)?.action();
    drawOf(game)?.action();
    check(
      'Polymorph does nothing when another creature card would be revealed first',
      [
        wasCast,
        game.isOnBattlefield('Baral, Chief of Compliance'),
        game.hand.length,
      ],
      [false, true, 1],
    );
  }
  {
    const game = board({
      hand: ['Show and Tell', 'Griselbrand'],
      library: winPieces,
    });
    lineOf(game)?.action();
    drawOf(game)?.action();
    check(
      'Show and Tell with Griselbrand in hand: he enters and draws',
      [game.isOnBattlefield('Griselbrand'), game.hand.length > 5],
      [true, true],
    );
  }
  {
    const game = board({
      hand: ['Vampiric Tutor', 'Polymorph'],
      battlefield: ['Baral, Chief of Compliance'],
    });
    game.library.push(C.get('Griselbrand'));
    check(
      'Tutor to the top with Polymorph and a target: Griselbrand',
      game.tutorTarget(() => true, true)?.name,
      'Griselbrand',
    );
  }
  {
    const game = board({
      hand: ['Demonic Tutor', 'Reanimate'],
      library: ['Entomb'],
    });
    check(
      'Tutor to hand with a reanimation spell and Griselbrand still in the library: Entomb',
      game.tutorTarget(() => true, false)?.name,
      'Entomb',
    );
  }
  {
    const game = board({});
    game.library = ['Island', 'Brainstorm', 'Griselbrand'].map(C.get);
    check(
      "Sensei's Top order: Griselbrand first",
      names(game.orderTopCardsOfLibrary(game.library.slice()))[0],
      'Griselbrand',
    );
    check(
      "Entomb's pick from the library",
      game.cardToPutInGraveyard(game.library.slice()).name,
      'Griselbrand',
    );
  }
  {
    const game = board({
      battlefield: ['Baral, Chief of Compliance', 'Bitterblossom', GALE],
    });
    game.commanderNames = [GALE];
    game.createTokens(FLYING_FAERIE_ROGUE, 1);
    check(
      'Polymorph gives up the Faerie token, not Baral or Gale',
      game.creatureToPolymorph()?.card.name,
      'Faerie Rogue',
    );
  }
  {
    const game = board({
      hand: winPieces,
      battlefield: ['Griselbrand'],
    });
    check(
      'Griselbrand stops drawing once Oracle and the exiler are in hand',
      game.timesToPayLifeForGriselbrand(),
      0,
    );
    game.hand = [];
    check(
      'Griselbrand draws while a piece is missing',
      game.timesToPayLifeForGriselbrand(),
      1,
    );
    game.myLife = 11;
    check(
      'Griselbrand does not pay below the kept life',
      game.timesToPayLifeForGriselbrand(),
      0,
    );
  }
  {
    const withPolymorph = board({
      graveyard: ['Polymorph'],
      battlefield: ['Baral, Chief of Compliance'],
      library: ['Griselbrand'],
    });
    const withoutStack = board({
      graveyard: ['Polymorph'],
      battlefield: ['Baral, Chief of Compliance'],
    });
    check(
      "Gale's recast: Polymorph from the graveyard is worth 95 when Griselbrand is the next creature card, else only its usual value",
      [
        withPolymorph.galeRecastValue(C.get('Polymorph')),
        withoutStack.galeRecastValue(C.get('Polymorph')),
      ],
      [95, 30],
    );
  }
  {
    const game = board({});
    const pair: [C.CardDef, C.CardDef] = [
      C.get('Griselbrand'),
      C.get('Brainstorm'),
    ];
    check(
      'Scion bins Griselbrand',
      game.cardToPutInGraveyardWithScion(pair).name,
      'Griselbrand',
    );
    game.hand = [C.get('Show and Tell')];
    check(
      'Scion keeps Griselbrand to draw when Show and Tell is in hand',
      game.cardToPutInGraveyardWithScion(pair).name,
      'Brainstorm',
    );
  }
  {
    const game = board({
      hand: ['Polymorph'],
      battlefield: ['Baral, Chief of Compliance', 'Wizards of Thay'],
      library: ['Island', 'Griselbrand', ...winPieces],
    });
    playOpponentsEndStep(game);
    check(
      "Wizards of Thay: Polymorph (a sorcery) is cast at the end of the opponents' turn, Griselbrand draws",
      [game.isOnBattlefield('Griselbrand'), game.hand.length > 3],
      [true, true],
    );
  }
  return allPassed;
}
