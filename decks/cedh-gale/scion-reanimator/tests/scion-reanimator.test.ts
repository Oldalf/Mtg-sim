/** Tests of the Scion reanimator's choices and lines (npm run sim -- gale-scion-reanimator --test). */
import * as C from '../../../../engine/cards/cards';
import { Permanent } from '../../../../engine/game/game-types';
import { Rng } from '../../../../engine/util/rng';
import { GALE_CONFIG } from '../../shared/config';
import { GaleScionReanimatorGame } from '../game';

function board(
  hand: string[],
  graveyard: string[] = [],
  battlefield: string[] = [],
  libraryTop: string[] = [],
): GaleScionReanimatorGame {
  const library = [
    'Island',
    ...libraryTop,
    ...new Array(40).fill('Island'),
  ] as string[];
  const game = new GaleScionReanimatorGame([], library, new Rng(1), {
    ...GALE_CONFIG,
  });
  game.startTurn();
  // (the game shuffles the library it is given: set the order after)
  game.library = library.map((name) => C.get(name));
  game.turn = 6;
  game.mayHaveStaticEffects = true;
  const lands = ['Underground Sea', 'Island', 'Swamp', 'Swamp', 'Island'];
  for (const name of [...lands, ...battlefield]) {
    const card = C.get(name);
    const permanent = new Permanent(card, card.land);
    permanent.sick = false;
    game.putOntoBattlefield(permanent);
  }
  game.hand = hand.map((name) => C.get(name));
  game.graveyard = graveyard.map((name) => C.get(name));
  return game;
}

const bestScore = (game: GaleScionReanimatorGame, name: string) =>
  Math.max(
    0,
    ...game
      .extraCandidates()
      .filter((candidate) => candidate.cost.manaValue === C.get(name).manaValue)
      .map((candidate) => candidate.score),
  );

export function runGaleScionReanimatorTests(): boolean {
  let allPassed = true;
  const check = (label: string, got: unknown, expect: unknown) => {
    const good = JSON.stringify(got) === JSON.stringify(expect);
    console.log(
      `${good ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expect)}`,
    );
    if (!good) allPassed = false;
  };

  {
    const game = board([]);
    const cards = ['Island', 'Archon of Cruelty', 'Griselbrand'].map((name) =>
      C.get(name),
    );
    check(
      'Entomb bins Griselbrand over Archon',
      game.cardToPutInGraveyard(cards).name,
      'Griselbrand',
    );
    check(
      'Scion bins Griselbrand when it is one of the top two',
      game.cardToPutInGraveyardWithScion([cards[0], cards[2]]).name,
      'Griselbrand',
    );
    check(
      'Careful Study discards Griselbrand before a land',
      game.discardValue(C.get('Griselbrand')) <
        game.discardValue(C.get('Island')),
      true,
    );
  }
  {
    const game = board(['Reanimate', 'Persist', 'Exhume'], ['Griselbrand']);
    const spells = game.extraCandidates().map((candidate) => candidate.score);
    check(
      'Griselbrand binned: Reanimate (94) and Exhume (85 in a goldfish game) are offered, not Persist',
      spells.length,
      2,
    );
    check('Reanimate comes first', bestScore(game, 'Reanimate'), 94);
  }
  {
    const game = board(['Persist'], ['Archon of Cruelty']);
    check(
      'Persist is offered for Archon (nonlegendary) alone',
      game.extraCandidates().length,
      1,
    );
  }
  {
    const game = board(['Entomb', 'Reanimate'], [], [], ['Griselbrand']);
    check(
      'No Griselbrand binned: Entomb is cast first, Reanimate waits',
      game.extraCandidates().map((candidate) => candidate.score),
      [88],
    );
  }
  {
    const game = board(
      [],
      [],
      ['Griselbrand'],
      ["Thassa's Oracle", 'Demonic Consultation'],
    );
    const lifeBefore = game.myLife;
    game.extraCandidates()[0].action();
    check(
      'Griselbrand draws seven for 7 life, finding Oracle and Consultation',
      [
        game.myLife,
        game.hand.some((card) => card.name === "Thassa's Oracle"),
        game.hand.some((card) => card.name === 'Demonic Consultation'),
      ],
      [lifeBefore - 7, true, true],
    );
    check(
      'With both pieces in hand it stops drawing (a goldfish game)',
      game.extraCandidates().length,
      0,
    );
    const win = game
      .candidates(false)
      .filter((candidate) => candidate.score >= 100);
    check('The Oracle line is offered', win.length > 0, true);
    win[0].action();
    check("Consultation then Thassa's Oracle wins", game.hasWon(), true);
  }
  return allPassed;
}
