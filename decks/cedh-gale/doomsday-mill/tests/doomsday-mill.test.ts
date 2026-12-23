/** Tests of the Gale Doomsday / mill deck (npm run sim -- gale-doomsday-mill --test). */
import * as C from '../../../../engine/cards/cards';
import { Permanent } from '../../../../engine/game/game-types';
import { Rng } from '../../../../engine/util/rng';
import { GALE_CONFIG } from '../../shared/config';
import { GALE } from '../../shared/cards';
import { planDoomsdayPile } from '../doomsday-pile';
import { GaleDoomsdayMillGame } from '../game';

const ORACLE = "Thassa's Oracle";

function board(
  hand: string[],
  extraBattlefield: string[] = [],
  library: string[] = new Array(40).fill('Island'),
): GaleDoomsdayMillGame {
  const game = new GaleDoomsdayMillGame([], library, new Rng(1), {
    ...GALE_CONFIG,
    opponents_end_step: true,
  });
  game.startTurn();
  game.turn = 6;
  game.mayHaveStaticEffects = true;
  const lands = [
    'Underground Sea',
    'Swamp',
    'Swamp',
    'Island',
    'Island',
    'Island',
    'Island',
  ];
  for (const name of [...lands, ...extraBattlefield]) {
    const card = C.get(name);
    const permanent = new Permanent(card, card.land);
    permanent.sick = false;
    game.putOntoBattlefield(permanent);
  }
  game.hand = hand.map((name) => C.get(name));
  return game;
}

/** The best candidate of the extra lines (score 100), played; true when the game is won. */
function playWinLine(game: GaleDoomsdayMillGame): boolean {
  const line = game
    .extraCandidates()
    .find((candidate) => candidate.score >= 100);
  return !!line && line.action() !== false && game.hasWon();
}

export function runGaleDoomsdayMillTests(): boolean {
  let allPassed = true;
  const check = (label: string, got: unknown, expect: unknown) => {
    const good = JSON.stringify(got) === JSON.stringify(expect);
    console.log(
      `${good ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expect)}`,
    );
    if (!good) allPassed = false;
  };
  const fillers = ['Force of Will', 'Swan Song', 'Island', 'Swamp', 'Island'];
  const situation = (hand: string[], candidates: string[], scion = false) => ({
    handNames: hand,
    candidateNames: candidates,
    devotionWithOracle: 2,
    isScionDrawActive: scion,
  });

  // ---- the pile
  {
    const plan = planDoomsdayPile(
      situation([ORACLE, 'Thought Scour'], fillers),
      fillers,
    );
    check(
      'Pile: Oracle and Thought Scour in hand win this turn with any five cards',
      [plan?.winsThisTurn, plan?.pile.length],
      [true, 5],
    );
  }
  {
    const candidates = [ORACLE, 'Thought Scour', ...fillers];
    const plan = planDoomsdayPile(
      situation(['Gitaxian Probe'], candidates),
      candidates,
    );
    check(
      'Pile: Probe in hand, the pile holds Oracle and Thought Scour and wins this turn',
      [
        plan?.winsThisTurn,
        plan?.pile.includes(ORACLE),
        plan?.pile.includes('Thought Scour'),
      ],
      [true, true, true],
    );
  }
  {
    const candidates = [ORACLE, 'Thought Scour', 'Gitaxian Probe', ...fillers];
    const plan = planDoomsdayPile(situation([], candidates, true), candidates);
    check(
      'Pile: with Scion and Gale the draw step bins one of the top two, the pile still wins next turn',
      [plan?.winsThisTurn, !!plan],
      [false, true],
    );
  }
  {
    const game = board(['Doomsday']);
    check(
      'Doomsday is never cast as an ordinary card',
      game.candidates(false).length,
      0,
    );
  }
  check(
    "Pile: no plan without Thassa's Oracle anywhere",
    planDoomsdayPile(situation(['Thought Scour'], fillers), fillers),
    null,
  );

  // ---- the line
  {
    const game = board(['Doomsday', ORACLE, 'Thought Scour']);
    check(
      "Doomsday line: Doomsday, Thought Scour, Thassa's Oracle wins the same turn",
      playWinLine(game),
      true,
    );
  }
  {
    const library = [
      ...new Array(30).fill('Island'),
      ORACLE,
      'Thought Scour',
      'Force of Will',
    ];
    const game = board(['Doomsday', 'Gitaxian Probe'], [], library);
    check(
      'Doomsday line: Probe draws Oracle off the pile, Thought Scour, Oracle',
      playWinLine(game),
      true,
    );
  }
  {
    const game = board([], [GALE, 'Scion of Halaster']);
    game.commanderNames = [GALE];
    game.library = ['Island', ORACLE, 'Swamp'].map(C.get);
    game.doomsdayPile(game.library); // (marks the pile as resolved)
    const binned = game.cardToPutInGraveyardWithScion([
      C.get('Island'),
      C.get(ORACLE),
    ]);
    check(
      'Scion with a pile: the filler goes to the graveyard, Oracle is drawn',
      binned.name,
      'Island',
    );
  }
  {
    const game = board([], []);
    game.library = ['Island', ORACLE].map(C.get);
    const isPonderHeldBefore = game.holdNames.has('Ponder');
    game.doomsdayPile(game.library); // (marks the pile as resolved)
    check(
      'With a pile in the library Ponder is held (it would reorder the pile), Probe is not',
      [
        isPonderHeldBefore,
        game.holdNames.has('Ponder'),
        game.holdNames.has('Gitaxian Probe'),
      ],
      [false, true, false],
    );
  }
  {
    const game = board(['Doomsday', 'Dark Ritual'], [GALE, 'Swamp']);
    game.commanderNames = [GALE];
    game.graveyard = [C.get('Dark Ritual')];
    game.library = ['Island', 'Island'].map(C.get);
    game.plannedDoomsdayPile = ['Island'];
    game.castInstantOrSorcery(C.get('Doomsday'));
    check(
      'Gale value line: Doomsday from hand recasts Dark Ritual from the graveyard (BBB)',
      game.pool.B >= 3,
      true,
    );
  }

  {
    const library = [...new Array(30).fill('Island'), 'Thought Scour'];
    const withThay = board(['Doomsday', ORACLE], ['Wizards of Thay'], library);
    const withoutFlash = board(['Doomsday', ORACLE], [], library);
    withThay.isInOpponentsTurn = true;
    withoutFlash.isInOpponentsTurn = true;
    check(
      "Doomsday in the opponent's end step: only with Wizards of Thay (flash for sorceries) out",
      [
        withThay.opponentsEndStepCandidates().length,
        withoutFlash.opponentsEndStepCandidates().length,
      ],
      [1, 0],
    );
  }

  // ---- Hullbreaker Horror
  {
    const game = board(
      ['Hullbreaker Horror', 'Brain Freeze', 'Lotus Petal'],
      ['Sol Ring', 'Mana Vault', 'Island'],
    );
    const isWon = playWinLine(game);
    check(
      'Hullbreaker loop: Sol Ring and Mana Vault returned and recast, Brain Freeze mills every opponent out',
      [isWon, game.hasMilledOpponentsOut, game.spellsCast > 30],
      [true, true, true],
    );
  }
  {
    const game = board(
      ['Hullbreaker Horror', 'Brain Freeze', ORACLE, 'Lotus Petal'],
      ['Sol Ring', 'Mana Vault', 'Island', 'Island'],
      new Array(20).fill('Island'),
    );
    const isWon = playWinLine(game);
    check(
      'Hullbreaker loop: with Oracle in hand Brain Freeze mills us first, Oracle wins',
      [isWon, game.library.length],
      [true, 0],
    );
  }
  {
    const game = board(['Hullbreaker Horror', 'Brain Freeze'], ['Sol Ring']);
    check(
      'Hullbreaker loop: not offered without Mana Vault',
      game.extraCandidates().length,
      0,
    );
  }
  return allPassed;
}
