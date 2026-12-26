/** Tests of the Haunted One deck's lines (npm run sim -- gale-haunted-reanimator --test). */
import { LAND_DRAWN_SCORE } from '../../shared/candidates';
import * as C from '../../../../engine/cards/cards';
import { Permanent } from '../../../../engine/game/game-types';
import { Rng } from '../../../../engine/util/rng';
import { GALE_CONFIG } from '../../shared/config';
import { GALE } from '../../shared/cards';
import { playArchaeomancerLoop } from '../archaeomancer-loop';
import { GaleHauntedReanimatorGame } from '../game';

const LANDS = ['Underground Sea', 'Island', 'Swamp', 'Watery Grave'];

function board(
  hand: string[],
  battlefield: string[] = [],
  graveyard: string[] = [],
  library: string[] = [],
): GaleHauntedReanimatorGame {
  const libraryCards = [...library, ...new Array(40).fill('Island')];
  const game = new GaleHauntedReanimatorGame([GALE], libraryCards, new Rng(1), {
    ...GALE_CONFIG,
  });
  game.startTurn();
  game.turn = 6;
  game.mayHaveStaticEffects = true;
  for (const name of [...LANDS, ...battlefield]) {
    const card = C.get(name);
    const permanent = new Permanent(card, card.land);
    permanent.sick = false;
    game.putOntoBattlefield(permanent);
  }
  game.hand = hand.map((name) => C.get(name));
  game.graveyard = graveyard.map((name) => C.get(name));
  game.opponentLibrarySizes = [30, 30, 30];
  return game;
}

export function runHauntedReanimatorTests(): boolean {
  let allPassed = true;
  const check = (label: string, got: unknown, expect: unknown) => {
    const good = JSON.stringify(got) === JSON.stringify(expect);
    console.log(
      `${good ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expect)}`,
    );
    if (!good) allPassed = false;
  };

  {
    const game = board(
      ['Entomb', 'Demonic Consultation', 'Reanimate'],
      [],
      [],
      ["Thassa's Oracle"],
    );
    game.myLife = 40;
    game.castInstantOrSorcery(game.hand.find((c) => c.name === 'Entomb')!);
    check(
      "Entomb puts Thassa's Oracle in the graveyard when Reanimate is in hand",
      game.graveyard.some((card) => card.name === "Thassa's Oracle"),
      true,
    );
    const lines = game.candidates(false).filter((line) => line.score === 100);
    check(
      'then Consultation + Reanimate is a win line',
      lines.length > 0,
      true,
    );
    lines[0]?.action();
    check('and it wins', game.hasWon(), true);
  }
  {
    const game = board(
      ['Entomb', 'Reanimate'],
      [],
      [],
      ["Thassa's Oracle", 'Scholar of the Ages'],
    );
    game.myLife = 40;
    check(
      'Entomb with no exiler: the candidate is offered (a creature to reanimate comes first)',
      game.candidates(false).some((line) => line.score === 72),
      true,
    );
  }
  {
    const game = board(
      ['Reanimate'],
      [],
      ['Scholar of the Ages', 'Ponder', 'Saw in Half'],
    );
    game.myLife = 40;
    const candidate = game.candidates(false).find((line) => line.score === 66);
    candidate?.action();
    check(
      'Reanimate brings back Scholar of the Ages, which returns two spells (Reanimate itself is one it may take)',
      [
        game.isOnBattlefield('Scholar of the Ages'),
        game.hand.map((card) => card.name).sort(),
      ],
      [true, ['Ponder', 'Reanimate']],
    );
  }
  {
    const game = board(
      ['Saw in Half'],
      [GALE, 'Haunted One', 'Springleaf Drum', 'Spellseeker'],
      [],
      ['Demonic Consultation', 'Dark Ritual', 'Entomb', 'Cabal Ritual'],
    );
    game.battlefield.find((p) => p.card.name === GALE)!.sick = false;
    game.myLife = 40;
    const candidate = game.candidates(false).find((line) => line.score === 58);
    check(
      'Saw in Half on a Spellseeker is offered with Gale and the Drum',
      !!candidate,
      true,
    );
    candidate?.action();
    const spellseekers = game.battlefield.filter(
      (p) => p.card.name === 'Spellseeker',
    );
    check(
      'Saw in Half on an undying Spellseeker: the card returns and the two tokens enter (3 on the battlefield)',
      spellseekers.length,
      3,
    );
    check('and three tutors found cards', game.hand.length, 3);
  }
  {
    const game = board(
      ['Saw in Half', 'Culling the Weak', 'Brain Freeze'],
      ['Archaeomancer', 'Baral, Chief of Compliance', 'Sol Ring'],
      [],
    );
    game.myLife = 40;
    game.opponentLibrarySizes = [60, 60, 60];
    const worked = playArchaeomancerLoop(game);
    check(
      'the Archaeomancer loop mills every opponent with Brain Freeze',
      [worked, game.hasWon()],
      [true, true],
    );
  }
  {
    const game = board(
      ['Culling the Weak'],
      ['Archaeomancer', 'Archaeomancer'],
    );
    game.battlefield.filter((p) => p.card.name === 'Archaeomancer')[1].token =
      true;
    check(
      'Culling the Weak sacrifices the token copy, not the Archaeomancer card',
      game.creatureToSacrificeForSpell(C.get('Culling the Weak'))?.token,
      true,
    );
  }
  runLineTests(check);
  runHandTests(check);
  runBeseechTests(check);
  runPileTests(check);
  runDevelopmentTests(check);
  return allPassed;
}

type Check = (label: string, got: unknown, expect: unknown) => void;

const winLines = (game: GaleHauntedReanimatorGame) =>
  game.candidates(false).filter((candidate) => candidate.winsTheGame);

/** The winning lines with this deck's reanimation spells, and what stops or taxes them. */
function runLineTests(check: Check): void {
  for (const spell of ['Animate Dead', 'Persist', 'Unearth']) {
    const game = board(
      ['Demonic Consultation', spell],
      [],
      ["Thassa's Oracle", 'Scholar of the Ages'],
    );
    winLines(game)[0]?.action();
    check(`Consultation and ${spell} on Oracle win`, game.hasWon(), true);
  }
  {
    const pieces = ['Diabolic Intent', "Thassa's Oracle"];
    const library = ['Demonic Consultation'];
    const withBaral = ['Baral, Chief of Compliance', 'Viscera Seer'];
    const game = board(pieces, withBaral, [], library);
    // Diabolic Intent {B} with Baral, Oracle {U}{U}, Consultation {B}: the four lands are enough
    check('Baral makes a line cheaper', winLines(game).length > 0, true);
    const full = board(pieces, ['Viscera Seer'], [], library);
    check('without him it costs too much', winLines(full).length, 0);
  }
  {
    const game = board(['Demonic Tutor'], [], [], ["Thassa's Oracle"]);
    game.winCommittedOnTurn = game.turn;
    check(
      'no mana is spent on Rhystic Study during a winning line',
      game.wantsToPayOpponentsTax(1),
      false,
    );
    game.winCommittedOnTurn = 0;
    check(
      'on another turn {1} is paid, the {4} of Mystic Remora is not',
      [game.wantsToPayOpponentsTax(1), game.wantsToPayOpponentsTax(4)],
      [true, false],
    );
  }
}

/** Beseech the Mirror, bargained: the other piece is cast for free. */
function runBeseechTests(check: Check): void {
  const cases = [
    { inHand: 'Demonic Consultation', found: "Thassa's Oracle" },
    { inHand: "Thassa's Oracle", found: 'Demonic Consultation' },
  ];
  for (const { inHand, found } of cases) {
    const rocks = ['Arcane Signet', 'Sol Ring'];
    const game = board(['Beseech the Mirror', inHand], rocks, [], [found]);
    winLines(game)[0]?.action();
    check(`Beseech with ${inHand} in hand wins`, game.hasWon(), true);
  }
  const game = board(
    ['Beseech the Mirror', 'Demonic Consultation'],
    ['Island'],
    [],
    ["Thassa's Oracle"],
  );
  check('no Beseech line without a bargain', winLines(game).length, 0);
}

/** Diabolic Intent as a plain tutor, and the reanimation spell that waits for Thassa's Oracle. */
function runDevelopmentTests(check: Check): void {
  const tutorOffers = (creature: string) =>
    board(['Diabolic Intent'], [creature])
      .candidates(false)
      .filter((candidate) => candidate.score === 84).length;
  check(
    'Diabolic Intent may take Viscera Seer',
    tutorOffers('Viscera Seer'),
    1,
  );
  check('but never Gale', tutorOffers(GALE), 0);

  const reanimationOffers = (hand: string[]) =>
    board(hand, [], ["Thassa's Oracle", 'Spellseeker'])
      .candidates(false)
      .filter((candidate) => candidate.score === 66).length;
  check(
    'the last reanimation spell waits for Oracle in the graveyard',
    [
      reanimationOffers(['Reanimate']),
      reanimationOffers(['Reanimate', 'Unearth']),
    ],
    [0, 1],
  );
}

/** Whatever the opponent leaves us of the pile gives the missing piece. */
function runPileTests(check: Check): void {
  const game = board(
    ['Tainted Pact'],
    [],
    [],
    ["Thassa's Oracle", 'Reanimate', 'Unearth', 'Persist', 'Ponder'],
  );
  const { toHand } = game.intuitionPile();
  check(
    'Intuition for Oracle: she comes, or a spell that brings her back',
    toHand !== null && toHand.name !== 'Ponder',
    true,
  );
  game.graveyard.push(C.get("Thassa's Oracle"));
  game.hand.push(toHand!);
  check('and Oracle is within reach', game.hasOracle(), true);
}

/** What the tutors find, what the cantrips keep, the late land drop, Oracle kept from blocking. */
function runHandTests(check: Check): void {
  const isAnyCard = () => true;
  {
    const game = board(
      ["Thassa's Oracle", 'Tainted Pact'],
      [],
      [],
      ['Grim Tutor', 'Preordain', 'Force of Will'],
    );
    check(
      'with the win in hand a tutor finds a counterspell',
      game.tutorTarget(isAnyCard, false)?.name,
      'Force of Will',
    );
  }
  {
    const game = board(
      ["Thassa's Oracle"],
      [GALE],
      ['Imperial Seal'],
      ['Brainstorm', 'Demonic Tutor', 'Demonic Consultation'],
    );
    check(
      'with Oracle in hand a tutor finds the exiler, not another line',
      game.tutorTarget(isAnyCard, false)?.name,
      'Demonic Consultation',
    );
  }
  {
    const game = board([], [], [], ['Island', 'Demonic Tutor']);
    game.library = ['Demonic Tutor', 'Swamp'].map((name) => C.get(name));
    game.scry(1);
    check('a scry keeps a tutor on top', game.library[0].name, 'Demonic Tutor');
  }
  {
    const game = board([]);
    game.draw(1);
    const landsBefore = game.landsOnBattlefield().length;
    game
      .candidates(false)
      .find((candidate) => candidate.score === LAND_DRAWN_SCORE)
      ?.action();
    check(
      'a land drawn during the turn is played',
      game.landsOnBattlefield().length,
      landsBefore + 1,
    );
  }
}
