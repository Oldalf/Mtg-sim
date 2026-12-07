/** Checks of Sisay's choices on hand-built boards. Run: npm run sim -- sisay --test */
import * as C from '../../../engine/cards/cards';
import { Permanent } from '../../../engine/game/game-types';
import { Rng } from '../../../engine/util/rng';
import { CFG } from '../config';
import { SisayGame } from '../game';
import { buildCandidates, buildEndStepCandidates } from '../candidates';
import {
  DEREVI,
  EMIEL,
  ESIKA,
  IORETH,
  KINNAN,
  MARVIN,
  SELVALA,
} from '../fetch-order';
import { SISAY } from '../cards';
import { goForTheLoops } from '../loops';
import { DEADPOOL } from '../../../engine/card-rules/copies';
import { abilityNamed } from '../../../engine/game/activated-abilities';

const BASICS = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'];
const repeatName = (cardName: string, count: number) =>
  new Array(count).fill(cardName) as string[];

/** A game on turn 5 with these permanents (not summoning sick), this hand and these cards on top of the library. */
function board(
  battlefieldNames: string[],
  hand: string[] = [],
  library: string[] = [],
  config = {},
): SisayGame {
  const game = new SisayGame(
    [],
    [...library, ...repeatName('Island', 40)],
    new Rng(1),
    { ...CFG, ...config },
  );
  game.startTurn();
  game.turn = 5;
  game.mayHaveStaticEffects = true;
  for (const cardName of battlefieldNames) {
    const card = C.get(cardName);
    const permanent = new Permanent(card, card.land, false);
    permanent.sick = false;
    game.putOntoBattlefield(permanent);
  }
  game.hand = hand.map((cardName) => C.get(cardName));
  return game;
}

const cards = (names: string[]) => names.map((name) => C.get(name));

export function runSisayTests(): boolean {
  let allPassed = true;
  const check = (label: string, got: unknown, expect: unknown) => {
    const good = JSON.stringify(got) === JSON.stringify(expect);
    console.log(
      `${good ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expect)}`,
    );
    if (!good) allPassed = false;
  };

  {
    const game = board([SISAY]);
    const picked = (names: string[]) =>
      game.cardToPutOntoBattlefieldFromLibrary(cards(names), C.get(SISAY)).name;
    check(
      'fetch order 1: Selvala first, then Esika',
      [picked([KINNAN, ESIKA, SELVALA]), picked([KINNAN, ESIKA])],
      [SELVALA, ESIKA],
    );
  }
  {
    const game = board([SISAY, DEREVI]);
    check(
      'fetch order 1: Emiel only once Derevi is out; Marvin not before Ioreth',
      game.cardToPutOntoBattlefieldFromLibrary(
        cards([MARVIN, EMIEL]),
        C.get(SISAY),
      ).name,
      EMIEL,
    );
  }
  {
    const game = board([SISAY, SELVALA, ESIKA], [], [], { fetch_order: 2 });
    check(
      'fetch order 2: Ioreth before Kinnan and Derevi',
      game.cardToPutOntoBattlefieldFromLibrary(
        cards([KINNAN, DEREVI, IORETH]),
        C.get(SISAY),
      ).name,
      IORETH,
    );
  }
  {
    const withoutSisay = board([], [], [SELVALA, 'Sol Ring']);
    const withSisay = board([SISAY, KINNAN], [], [SELVALA, 'Sol Ring']);
    check(
      'a tutor finds the next legend while Sisay is not out, the best other card once she can fetch it (power 4)',
      [
        withoutSisay.tutorTarget(() => true, false)?.name,
        withSisay.tutorTarget(() => true, false)?.name,
      ],
      [SELVALA, 'Sol Ring'],
    );
  }
  {
    const game = board([...BASICS, SISAY, KINNAN], [], [SELVALA]);
    const endStep = buildEndStepCandidates(game);
    check(
      "Sisay's search is offered in the end step window (WUBRG)",
      [endStep.length, endStep[0]?.cost.manaValue],
      [1, 5],
    );
  }
  {
    const game = board(['Forest', 'Island'], ['Mox Diamond', 'Chrome Mox']);
    check(
      'no Mox Diamond without a spare land, no Chrome Mox without a card to imprint',
      buildCandidates(game, false).map((candidate) => candidate.score),
      [],
    );
  }
  {
    const game = board(BASICS, ['Vampiric Tutor', 'Demonic Tutor']);
    check(
      'Demonic Tutor in the main phase, Vampiric Tutor in the end step window',
      [
        buildCandidates(game, false).length,
        buildEndStepCandidates(game).length,
      ],
      [1, 1],
    );
  }
  {
    const game = board(['Forest', 'Island']);
    check(
      'a colour none of our sources makes is short by one (Sisay needs all five)',
      [game.colourShortfall('G'), game.colourShortfall('R')],
      [0, 1],
    );
  }

  // ---------------------------------------------------------------- C2f: the early turns
  {
    // Sisay 4/4 (Kinnan green and blue), Selvala in the library. With hold_wubrg 1: WUBRG kept only when it can be
    // paid, and not with Tyvar out; by default (0) never
    const HOLD_UNLESS_HASTE = { hold_wubrg: 1 };
    const fourColours = board(
      [
        SISAY,
        'Plains',
        'Island',
        'Swamp',
        'Mountain',
        'Kinnan, Bonder Prodigy',
      ],
      [],
      [SELVALA],
      HOLD_UNLESS_HASTE,
    );
    const fiveColours = board(
      [SISAY, KINNAN, ...BASICS],
      [],
      [SELVALA],
      HOLD_UNLESS_HASTE,
    );
    const fiveColoursByDefault = board(
      [SISAY, KINNAN, ...BASICS],
      [],
      [SELVALA],
    );
    const fiveColoursWithTyvar = board(
      [SISAY, KINNAN, 'Tyvar, Jubilant Brawler', ...BASICS],
      [],
      [SELVALA],
      HOLD_UNLESS_HASTE,
    );
    check(
      "Sisay's WUBRG is kept for the end step only when it can be paid, and not with Tyvar out (hold_wubrg 1); never by default",
      [
        fourColours.podReserve(),
        fiveColours.podReserve(),
        fiveColoursWithTyvar.podReserve(),
        fiveColoursByDefault.podReserve(),
      ],
      [0, 5, 0, 0],
    );
  }
  {
    // a lone Sisay is 2/2: Mount Doom (mana value 0) is a legend she can find
    const game = board([SISAY, ...BASICS], [], ['Mount Doom']);
    check(
      "Sisay's search is a candidate on our own turn too",
      buildCandidates(game, false).some((candidate) => candidate.score === 90),
      true,
    );
  }
  {
    // two creatures: no Cradle; no loop pieces: no Mount Doom; with three creatures, Cradle
    const library = ["Gaea's Cradle", 'Mount Doom', 'Verdant Catacombs'];
    const twoCreatures = board(['Forest', KINNAN, SELVALA], [], library);
    const threeCreatures = board(
      ['Forest', KINNAN, SELVALA, 'Birds of Paradise'],
      [],
      library,
    );
    check(
      "Crop Rotation: only for Gaea's Cradle (three creatures) or Mount Doom (a loop), and never a fetch land",
      [
        twoCreatures.landWorthCropRotation()?.name ?? null,
        threeCreatures.landWorthCropRotation()?.name ?? null,
        twoCreatures.chooseAnyLandToFetch(
          cards(['Verdant Catacombs', 'Bayou']),
          false,
        ).name,
      ],
      [null, "Gaea's Cradle", 'Bayou'],
    );
  }
  {
    // nothing out and Sisay in the command zone: a fetch takes a white land
    const game = new SisayGame([SISAY], repeatName('Island', 40), new Rng(1), {
      ...CFG,
    });
    check(
      'with Sisay waiting, a fetch takes a white land over another dual',
      game.chooseLandToFetch(cards(['Bayou', 'Scrubland']), false).name,
      'Scrubland',
    );
  }

  // ---------------------------------------------------------------- the loops (loops.ts)
  const MOUNT_DOOM = 'Mount Doom';
  const SICK = true;
  /** A board for the loops: these permanents (summoning sick or not) with these cards on top of the library. */
  const loopBoard = (
    names: string[],
    library: string[] = [],
    isSick = false,
  ) => {
    const game = board([...BASICS, ...names], [], library);
    if (isSick) for (const permanent of game.creatures()) permanent.sick = true;
    return game;
  };
  const loopResult = (game: SisayGame) => [goForTheLoops(game), game.life];
  {
    // Sisay 5/5 (green, white and blue among the legends): Selvala makes four, Emiel's blink costs three
    const game = loopBoard([SISAY, SELVALA, DEREVI, EMIEL, MOUNT_DOOM]);
    check(
      'loops: Emiel blinks Derevi, who untaps Selvala (four mana for three) or Mount Doom: the opponents are dead',
      loopResult(game),
      [true, [0, 0, 0]],
    );
  }
  {
    // without Sisay the greatest power is Emiel's 4: Selvala makes three, the blink costs three
    const game = loopBoard([SELVALA, DEREVI, EMIEL, MOUNT_DOOM]);
    check(
      'loops: a round that makes no more mana than it costs is no loop',
      loopResult(game),
      [false, [40, 40, 40]],
    );
  }
  {
    const pieces = [SISAY, IORETH, MARVIN, SELVALA, MOUNT_DOOM];
    const sick = loopBoard(pieces, [DEREVI, EMIEL], SICK);
    const notSick = loopBoard(pieces, [DEREVI, EMIEL]);
    check(
      'loops: Ioreth and Marvin untap each other and Selvala (endless mana), Sisay fetches Derevi and Emiel; not while summoning sick',
      [loopResult(sick), loopResult(notSick)],
      [
        [false, [40, 40, 40]],
        [true, [0, 0, 0]],
      ],
    );
  }
  {
    // Ioreth's second untap is for legendary creatures: Mount Doom (a land) needs the "untap one" the loop already uses
    const game = loopBoard([SISAY, IORETH, MARVIN, SELVALA, MOUNT_DOOM]);
    check(
      'loops: Ioreth and Marvin alone make endless mana but no Mount Doom round',
      loopResult(game),
      [true, [40, 40, 40]],
    );
  }
  {
    const game = loopBoard(
      [SISAY, IORETH, MARVIN, SELVALA, MOUNT_DOOM, 'Tyvar, Jubilant Brawler'],
      [DEREVI, EMIEL],
      SICK,
    );
    check(
      'loops: with Tyvar the summoning-sick pieces go off too',
      loopResult(game),
      [true, [0, 0, 0]],
    );
  }

  // ---------------------------------------------------------------- C2g: the Deadpool draw-out
  const LAVINIA = 'Lavinia, Azorius Renegade';
  const DEADPOOL_SACRIFICE = 'each other player draws';
  {
    const game = board([...BASICS, ...BASICS, SISAY, EMIEL], [DEADPOOL]);
    const deadpool = game.enter(C.get(DEADPOOL), 'hand');
    const sisay = game.sisay()!;
    const textBoxes = () => [
      sisay.textBoxOf?.name ?? null,
      game.findPermanent(DEADPOOL)!.textBoxOf?.name ?? null,
    ];
    const before = textBoxes();
    game.isDeadpoolExchangingWithSisay = true;
    game.activateAbility(game.findPermanent(EMIEL)!, 'blink', [deadpool]);
    game.isDeadpoolExchangingWithSisay = false;
    check(
      'Deadpool: no exchange as he enters by default; blinked by Emiel he exchanges text boxes with Sisay, who has his sacrifice and not her search',
      [
        before,
        textBoxes(),
        !!abilityNamed(sisay, DEADPOOL_SACRIFICE),
        !!abilityNamed(sisay, 'search'),
      ],
      [[null, null], [DEADPOOL, SISAY], true, false],
    );
    game.activateAbility(sisay, DEADPOOL_SACRIFICE);
    check(
      "Deadpool's sacrifice on Sisay: she goes to the command zone and each opponent draws one (a goldfish library count)",
      [game.command.map((card) => card.name), game.opponentLibrarySizes],
      [[SISAY], [91, 91, 91]],
    );
  }
  const drawOutResult = (game: SisayGame) => [
    goForTheLoops(game),
    game.opponentLibrarySizes,
    game.wonWithDrawOut,
  ];
  // endless mana from Ioreth, Marvin and Selvala, no Mount Doom
  const DRAW_OUT_BOARD = [SISAY, IORETH, MARVIN, SELVALA, EMIEL];
  {
    const game = loopBoard([...DRAW_OUT_BOARD, DEADPOOL]);
    check('draw-out: not without a Silence effect', drawOutResult(game), [
      true,
      [92, 92, 92],
      false,
    ]);
  }
  {
    const game = loopBoard([...DRAW_OUT_BOARD, DEADPOOL, LAVINIA]);
    check(
      'draw-out: with Lavinia out the opponents draw their libraries out',
      [...drawOutResult(game), game.hasWon()],
      [true, [0, 0, 0], true, true],
    );
  }
  {
    const game = loopBoard([...DRAW_OUT_BOARD, DEADPOOL]);
    game.hand = cards(['Silence']);
    check(
      'draw-out: Silence from hand is cast first',
      [...drawOutResult(game), game.graveyard.map((card) => card.name)],
      [true, [0, 0, 0], true, ['Silence']],
    );
  }
  {
    const game = loopBoard(DRAW_OUT_BOARD, [DEADPOOL, LAVINIA]);
    check(
      'draw-out: Sisay fetches Lavinia, then Deadpool',
      [...drawOutResult(game), game.isOnBattlefield(LAVINIA)],
      [true, [0, 0, 0], true, true],
    );
  }

  // ---------------------------------------------------------------- C2h: the kill turn
  const SHANG_CHI = 'Shang-Chi, Master of Kung Fu';
  {
    // Pontus's game 1, turn 2: Sol Ring paid with Tundra left no white for Sisay
    const game = board(['Tundra', 'Volcanic Island'], ['Sol Ring']);
    game.command = cards([SISAY]);
    game.castPerm(game.hand[0]);
    check(
      'while Sisay waits, generic mana is not paid with the only white source',
      game.battlefield
        .filter((permanent) => permanent.tapped)
        .map((permanent) => permanent.card.name),
      ['Volcanic Island'],
    );
  }
  {
    const game = board([...BASICS], [DEADPOOL]);
    check(
      'Deadpool is not cast as a creature (only in the draw-out)',
      buildCandidates(game, false).length,
      0,
    );
  }
  {
    const game = board([SISAY, "Agatha's Soul Cauldron"]);
    const cost = game.abilityManaCost(game.sisay()!, 'search')!;
    check(
      "Agatha's Soul Cauldron: Sisay's WUBRG may be paid with any mana",
      [cost.generic, cost.manaValue],
      [5, 5],
    );
  }
  {
    // no lands: Ioreth and Marvin untap each other and Shang-Chi, whose mana pays Sisay's searches
    const library = [SELVALA, DEREVI, EMIEL, MOUNT_DOOM];
    const withShangChi = board([SISAY, IORETH, MARVIN, SHANG_CHI], [], library);
    const without = board(
      [SISAY, IORETH, MARVIN, 'Tyvar, Jubilant Brawler'],
      [],
      library,
    );
    check(
      "Shang-Chi's mana for creatures' abilities: with Ioreth and Marvin, endless searches and the kill; without him none",
      [loopResult(withShangChi), loopResult(without)],
      [
        [true, [0, 0, 0]],
        [false, [40, 40, 40]],
      ],
    );
  }

  return allPassed;
}
