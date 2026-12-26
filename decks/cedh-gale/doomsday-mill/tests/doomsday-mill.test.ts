/** Tests of the Gale Doomsday / mill deck (npm run sim -- gale-doomsday-mill --test). */
import * as C from '../../../../engine/cards/cards';
import { Permanent } from '../../../../engine/game/game-types';
import { Rng } from '../../../../engine/util/rng';
import { GALE_CONFIG } from '../../shared/config';
import { DEMONIC_TUTOR, GALE } from '../../shared/cards';
import { LineCardName, LineState } from '../../shared/line-cards';
import { searchWinningLine } from '../../shared/line-search';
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

/** Plays the win lines (score 98 and up) as long as there is one; true when the game is won. */
function playWinLine(game: GaleDoomsdayMillGame): boolean {
  for (let step = 0; step < 10 && !game.hasWon(); step++) {
    const line = game
      .orderedCandidates(false)
      .find((candidate) => candidate.score >= 98);
    if (!line || line.action() === false) return false;
  }
  return game.hasWon();
}

/** The line the search finds with Gale out and 10 mana, as text (null for none). */
function wordsOfLine(position: Partial<LineState>): string[] | null {
  const state: LineState = {
    mana: { blue: 0, black: 0, either: 10, colourless: 0 },
    life: 40,
    hand: [],
    graveyard: [],
    instantOrSorceryCostChange: 0,
    otherSpellCostChange: 0,
    manaValueSacrificed: 0,
    landsToSacrifice: 0,
    isCastingOnlyFromHand: false,
    library: ['Tainted Pact', 'Gitaxian Probe', "Night's Whisper"],
    command: [],
    creatures: [
      {
        name: GALE as LineCardName,
        isToken: false,
        isTapped: false,
        isUndying: false,
        hasPlusOneCounter: false,
      },
    ],
    isHauntedOneOut: false,
    canGaleAttack: false,
    tapsForManaLeft: 0,
    landsThatTapGaleLeft: 0,
    graveyardSizeAtStart: 0,
    isLibraryExiled: false,
    topOfLibrary: null,
    pile: null,
    blueDevotion: 1,
    isWon: false,
    ...position,
  };
  const { moves } = searchWinningLine(state, 3000);
  return (
    moves?.map((move) =>
      [
        move.card,
        ...move.choices.map((choice) => `[${choice.kind} ${choice.card}]`),
      ].join(' '),
    ) ?? null
  );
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
  // ---- the search
  {
    const withOpt = wordsOfLine({ hand: ['Doomsday', 'Opt', ORACLE] });
    check(
      'Search: Doomsday and Opt win with Gale out: the pile is what the line draws',
      withOpt,
      ['Doomsday [pile Tainted Pact]', 'Opt', 'Tainted Pact', ORACLE],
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
  // ---- cards held, fetched and tutored for
  {
    const game = board(['Deadly Rollick', ORACLE], [GALE]);
    game.commanderNames = [GALE];
    const isCast = game.podCast(C.get('Deadly Rollick'));
    check(
      'Deadly Rollick is free with Gale out: no other card leaves our hand',
      [isCast, game.hand.map((card) => card.name)],
      [true, [ORACLE]],
    );
  }
  {
    const library = ['Undercity Sewers', 'Underground Sea'].map(C.get);
    const game = board(['Mox Diamond', 'Ponder']);
    game.candidates(false);
    check(
      'A fetch land takes the untapped land; Mox Diamond waits for a land to discard',
      [
        game.chooseLandToFetch(library, false).name,
        game.holdNames.has('Mox Diamond'),
      ],
      ['Underground Sea', true],
    );
  }
  {
    const library = ['Swan Song', DEMONIC_TUTOR, 'Island', ORACLE];
    const game = board(['Tainted Pact'], [], library);
    game.doTutor((card) => card.isInstantOrSorcery, true);
    game.candidates(false);
    check(
      'Mystical Tutor without Oracle takes Demonic Tutor; the next tutor waits until we draw it',
      [game.library[0].name, game.holdNames.has('Vampiric Tutor')],
      [DEMONIC_TUTOR, true],
    );
  }
  {
    const library = [...new Array(20).fill('Island'), ORACLE];
    const game = board(['Doomsday'], ['Necropotence'], library);
    game.orderedCandidates(false)[0].action();
    check(
      'Doomsday with Necropotence out: the whole pile is paid for',
      [game.library[0].name, game.lifeToPayForNecropotence()],
      [ORACLE, 5],
    );
  }

  {
    const library = ['Swan Song', 'Tainted Pact', DEMONIC_TUTOR];
    const game = board(['Muddle the Mixture', 'Daze', ORACLE], [], library);
    game.orderedCandidates(false)[0].action();
    check(
      'Muddle the Mixture is transmuted for Tainted Pact, Daze is kept',
      game.hand.map((card) => card.name),
      ['Daze', ORACLE, 'Tainted Pact'],
    );
  }

  {
    const library = [
      ...['Island', 'Swamp', 'Island', 'Swamp', 'Island'],
      ...['Island', 'Swamp', 'Swan Song', ORACLE, 'Island'],
      ...new Array(10).fill('Island'),
    ];
    const game = board(["Lim-Dûl's Vault", 'Tainted Pact']);
    game.library = library.map(C.get);
    game.castInstantOrSorcery(C.get("Lim-Dûl's Vault"));
    check(
      "Lim-Dûl's Vault pays 1 life for the five cards with Oracle, Oracle on top",
      [game.library[0].name, game.myLife],
      [ORACLE, 39],
    );
  }
  {
    const library = ['Swamp', ORACLE, 'Reanimate', 'Doomsday', 'Opt'];
    const game = board(['Intuition', 'Tainted Pact'], [], library);
    game.castInstantOrSorcery(C.get('Intuition'));
    check(
      'Intuition without Oracle: Oracle, Reanimate and Doomsday, we get Doomsday',
      [game.hand[1].name, game.graveyard.map((card) => card.name)],
      ['Doomsday', [ORACLE, 'Reanimate', 'Intuition']],
    );
  }

  {
    const game = board(['Doomsday']);
    const paysWithManaToSpare = game.wantsToPayOpponentsTax(1);
    game.winCommittedOnTurn = game.turn;
    const paysDuringALine = game.wantsToPayOpponentsTax(1);
    game.winCommittedOnTurn = 0;
    game.hand = [C.get('Dark Petition'), C.get('Swamp')];
    check(
      "Rhystic Study's {1} is paid with mana to spare, not during a winning line or when it costs us a spell",
      [paysWithManaToSpare, paysDuringALine, game.wantsToPayOpponentsTax(3)],
      [true, false, false],
    );
  }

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
    game.candidates(false);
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
  {
    const game = board([ORACLE], [], ['Island', 'Demonic Consultation']);
    const anyCard = () => true;
    game.battlefield = game.battlefield.filter(
      (permanent) => permanent.name === 'Underground Sea',
    );
    const stuckOnOneLand = game.tutorTarget(anyCard, true)?.name;
    game.hand.push(C.get('Swamp'));
    check(
      'a tutor finds a land with one land in play and none in hand, else the missing piece',
      [stuckOnOneLand, game.tutorTarget(anyCard, true)?.name],
      ['Island', 'Demonic Consultation'],
    );
  }
  return allPassed;
}
