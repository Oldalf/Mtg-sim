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
  SHANG_CHI,
} from '../fetch-order';
import {
  CHATTERFANG,
  DEATHRITE,
  GRAN_GRAN,
  LILIANA,
  SISAY,
  SOUL_CAULDRON,
  WARREN_SOULTRADER,
} from '../cards';
import { FOOD, SQUIRREL, TREASURE } from '../../../engine/cards/tokens';
import { goForTheLoops } from '../loops';
import { playOpponentsEndStep } from '../../../engine/game/instant-speed';
import { MULLIGAN } from '../mulligan';
import { GOLDFISH_ONLY_ANSWERS } from '../../../engine/game/goldfish-answers';
import { answerHitsPermanentTypes } from '../../../engine/game/pod-answers';
import { keepsHand } from '../../../engine/game/mulligan';
import { playGoldfishCombat } from '../../../engine/game/goldfish-combat';
import { DEADPOOL } from '../../../engine/card-rules/copies';
import {
  abilityNamed,
  abilityOfPermanent,
} from '../../../engine/game/activated-abilities';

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
    // no Mount Doom: Derevi and Emiel make endless mana with Selvala, then Emiel blinks Orcish Bowmasters
    const game = loopBoard([
      SISAY,
      SELVALA,
      DEREVI,
      EMIEL,
      'Orcish Bowmasters',
    ]);
    check(
      'loops: with endless mana Emiel blinks Orcish Bowmasters until the opponents are dead',
      [goForTheLoops(game), game.hasWon(), game.wonWithLoop],
      [true, true, true],
    );
  }
  {
    const game = board([], ['Island'], ['Cryptolith Rite']);
    game.enter(C.get('Pia, Aether Ascetic'), 'hand');
    check(
      'Pia: as she enters we discard a card and find an enchantment',
      [
        game.hand.map((card) => card.name),
        game.graveyard.map((card) => card.name),
      ],
      [['Cryptolith Rite'], ['Island']],
    );
  }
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
    game.castPermanent(game.hand[0]);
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

  // ---------------------------------------------------------------- the new list's pieces (C2i)
  const countNamed = (game: SisayGame, name: string) =>
    game.battlefield.filter((permanent) => permanent.card.name === name).length;
  /** A Squirrel token, not summoning sick. */
  const addSquirrel = (game: SisayGame) => {
    for (const token of game.createTokens(SQUIRREL)) token.sick = false;
  };
  {
    const game = board([CHATTERFANG, LILIANA]);
    const lifeBefore = game.myLife;
    game.createTokens(TREASURE);
    check(
      'Chatterfang: a Treasure comes with a Squirrel; Liliana: the Squirrel gains 1 life',
      [
        countNamed(game, 'Treasure'),
        countNamed(game, 'Squirrel'),
        game.myLife - lifeBefore,
      ],
      [1, 1, 1],
    );
  }
  {
    const game = board([WARREN_SOULTRADER, CHATTERFANG, LILIANA]);
    addSquirrel(game); // (two: Chatterfang adds one)
    const lifeBefore = game.myLife;
    const squirrelsBefore = countNamed(game, 'Squirrel');
    const squirrel = game.findPermanent('Squirrel')!;
    const isActivated = game.activateAbility(
      game.findPermanent(WARREN_SOULTRADER)!,
      'treasure',
      [squirrel],
    );
    check(
      'Warren Soultrader: a Squirrel for a Treasure; with Chatterfang and Liliana the Squirrel and the life come back',
      [
        isActivated,
        countNamed(game, 'Treasure'),
        countNamed(game, 'Squirrel') - squirrelsBefore,
        game.myLife - lifeBefore,
      ],
      [true, 1, 0, 0],
    );
  }
  {
    const game = board([...BASICS, DEATHRITE]);
    const withoutFuel = game.activateAbility(
      game.findPermanent(DEATHRITE)!,
      'drain',
    );
    game.graveyard = cards(['Swan Song']);
    const withFuel = game.activateAbility(
      game.findPermanent(DEATHRITE)!,
      'drain',
    );
    check(
      "Deathrite Shaman's drain: an instant from our graveyard exiled, each opponent loses 2",
      [withoutFuel, withFuel, game.life, game.exile.map((card) => card.name)],
      [false, true, [38, 38, 38], ['Swan Song']],
    );
  }
  {
    // the Cauldron exiles Ioreth: Gran-Gran (with the counter) has his untaps and loots when she taps for one
    const game = board([...BASICS, SOUL_CAULDRON, GRAN_GRAN], ['Swan Song']);
    game.graveyard = cards([IORETH]);
    const granGran = game.findPermanent(GRAN_GRAN)!;
    game.activateAbility(game.findPermanent(SOUL_CAULDRON)!, 'exile', [
      granGran,
    ]);
    const hasIorethsUntap = !!abilityOfPermanent(game, granGran, 'untap one');
    const forest = game.findPermanent('Forest')!;
    forest.tapped = true;
    game.activateAbility(granGran, 'untap one', [forest]);
    check(
      "Agatha's Soul Cauldron: Ioreth exiled, a counter on Gran-Gran, who has his untap; Gran-Gran loots when tapped",
      [
        granGran.counters,
        hasIorethsUntap,
        forest.tapped,
        game.hand.length,
        game.graveyard.length,
      ],
      [1, true, false, 1, 1],
    );
  }
  {
    // Soultrader, Chatterfang and Liliana: a Squirrel a round makes a Treasure, life-neutral; Sisay fetches the rest
    const game = loopBoard(
      [SISAY, WARREN_SOULTRADER, CHATTERFANG, LILIANA],
      [SELVALA, MOUNT_DOOM],
    );
    addSquirrel(game);
    const lifeBefore = game.myLife;
    check(
      'loops: Squirrel Treasures are endless mana for Sisay (no life lost)',
      [
        goForTheLoops(game),
        game.isOnBattlefield(SELVALA),
        game.myLife >= lifeBefore,
      ],
      [true, true, true],
    );
  }
  {
    // without Liliana each Treasure costs 1 life: enough of them pay Sisay's search for her (Pontus, 2026-12-07)
    const game = loopBoard(
      [SISAY, WARREN_SOULTRADER, CHATTERFANG],
      [LILIANA, SELVALA],
    );
    addSquirrel(game);
    check(
      'loops: Squirrel Treasures for life pay Sisay to fetch Liliana, then the loop is endless',
      [
        goForTheLoops(game),
        game.isOnBattlefield(LILIANA),
        game.isOnBattlefield(SELVALA),
      ],
      [true, true, true],
    );
  }
  /** Ioreth exiled with the Cauldron and a +1/+1 counter on each of these legends: each has his untaps. */
  const withIorethsInCauldron = (game: SisayGame, legends: string[]) => {
    const cauldron = game.findPermanent(SOUL_CAULDRON)!;
    cauldron.cardsExiledWithIt = cards([IORETH]);
    for (const name of legends) game.findPermanent(name)!.counters = 1;
    return game;
  };
  {
    // three copies of Ioreth's untaps (two from the Cauldron, Marvin's): one untaps Mount Doom (Pontus, 2026-12-07)
    const legends = [GRAN_GRAN, 'Katilda, Dawnhart Prime'];
    const game = withIorethsInCauldron(
      loopBoard(
        [SISAY, SOUL_CAULDRON, MARVIN, SELVALA, MOUNT_DOOM, ...legends],
        [],
        false,
      ),
      legends,
    );
    check(
      "loops: three copies of Ioreth's untaps (the Cauldron) untap Mount Doom: the opponents are dead",
      loopResult(game),
      [true, [0, 0, 0]],
    );
  }
  {
    // the same untaps on Deathrite: each round exiles an instant or sorcery card for 2 from each opponent
    const legends = [GRAN_GRAN, 'Katilda, Dawnhart Prime'];
    const game = withIorethsInCauldron(
      loopBoard(
        [SISAY, SOUL_CAULDRON, MARVIN, SELVALA, DEATHRITE, ...legends],
        [],
        false,
      ),
      legends,
    );
    game.graveyard = cards(repeatName('Swan Song', 20));
    check(
      "loops: three copies of Ioreth's untaps and Deathrite drain the opponents out with 20 instants",
      loopResult(game),
      [true, [0, 0, 0]],
    );
  }

  // ---------------------------------------------------------------- more untappers (C2j)
  const BADGERMOLE_CUB = 'Badgermole Cub';
  const KATILDA = 'Katilda, Dawnhart Prime';
  const SHANG_CHI_NAME = 'Shang-Chi, Master of Kung Fu';
  {
    // Cryptolith Rite: Gran-Gran pays for Sol Ring and loots, after Sol Ring has left the hand
    const game = board(
      ['Cryptolith Rite', GRAN_GRAN],
      ['Sol Ring', 'Swan Song'],
    );
    const isCast = game.castPermanent(game.hand[0]);
    check(
      'Gran-Gran loots when tapped for mana, and never discards the card she pays for',
      [
        isCast,
        game.isOnBattlefield('Sol Ring'),
        game.hand.length,
        game.graveyard.length,
      ],
      [true, true, 1, 1],
    );
  }
  {
    const game = board([...BASICS, MOUNT_DOOM], [BADGERMOLE_CUB]);
    game.castPermanent(game.hand[0]);
    const mountDoom = game.findPermanent(MOUNT_DOOM)!;
    check(
      "Badgermole Cub's earthbend: Mount Doom becomes a creature with a +1/+1 counter",
      [
        mountDoom.isCreature,
        mountDoom.counters,
        game.creatures().includes(mountDoom),
      ],
      [true, 1, true],
    );
  }
  {
    const game = board(
      [...BASICS, MOUNT_DOOM, 'Forest', 'Forest', BADGERMOLE_CUB],
      [DEADPOOL],
    );
    const mountDoom = game.findPermanent(MOUNT_DOOM)!;
    mountDoom.isEarthbent = undefined;
    mountDoom.counters = 0;
    game.textBoxForDeadpool = BADGERMOLE_CUB;
    game.castPermanent(game.hand[0]);
    check(
      "Deadpool enters with Badgermole Cub's text box: its earthbend makes Mount Doom a creature",
      mountDoom.isCreature,
      true,
    );
  }
  {
    const game = board([...BASICS, 'Forest', KATILDA, GRAN_GRAN]);
    const isActivated = game.activateAbility(
      game.findPermanent(KATILDA)!,
      'counters',
    );
    check(
      "Katilda's {4}{G}{W}: a +1/+1 counter on each of our creatures",
      [isActivated, game.creatures().map((creature) => creature.counters)],
      [true, [1, 1]],
    );
  }
  {
    // no Squirrel yet: Soultrader sacrifices Gran-Gran to start them (Pontus's game 2)
    const game = loopBoard(
      [SISAY, WARREN_SOULTRADER, CHATTERFANG, LILIANA, GRAN_GRAN],
      [SELVALA],
    );
    check(
      'loops: with no Squirrel Soultrader starts with a creature no line needs',
      [
        goForTheLoops(game),
        game.isOnBattlefield(GRAN_GRAN),
        game.isOnBattlefield(SELVALA),
      ],
      [true, false, true],
    );
  }
  /** Endless Treasures (a Squirrel, Soultrader, Chatterfang, Liliana), Shang-Chi for haste, and these. */
  const treasureBoard = (names: string[], library: string[]) => {
    const game = loopBoard(
      [
        SISAY,
        SHANG_CHI_NAME,
        WARREN_SOULTRADER,
        CHATTERFANG,
        LILIANA,
        ...names,
      ],
      library,
    );
    addSquirrel(game);
    return game;
  };
  {
    // Pontus's game 2: Deadpool takes Ioreth's text box, she sacrifices herself, the Cauldron exiles her, Katilda's
    // counters make every creature an Ioreth
    const game = treasureBoard(
      [IORETH, MARVIN, MOUNT_DOOM, SOUL_CAULDRON],
      [DEADPOOL, KATILDA],
    );
    check(
      'loops: Deadpool, the Cauldron and Katilda make Ioreths enough to untap Mount Doom: the opponents are dead',
      loopResult(game),
      [true, [0, 0, 0]],
    );
  }
  {
    // the Discord's line: Deadpool enters as Badgermole Cub, Mount Doom becomes a legendary creature, Ioreth and
    // Marvin take turns untapping it and each other
    const game = treasureBoard(
      [IORETH, MARVIN, MOUNT_DOOM, BADGERMOLE_CUB],
      [DEADPOOL],
    );
    check(
      'loops: Mount Doom earthbent by Deadpool as Badgermole Cub: Ioreth and Marvin untap it for ever',
      loopResult(game),
      [true, [0, 0, 0]],
    );
  }

  // ---------------------------------------------------------------- combat (C2k)
  /** Squirrels with this many +1/+1 counters, ready to attack, and the opponents after the goldfish combat. */
  const lifeAfterAttack = (squirrels: number, counters: number) => {
    const game = board([], [], [], { combat_safety: -1000 }); // (no crackback worry)
    for (let i = 0; i < squirrels; i++)
      for (const token of game.createTokens(SQUIRREL)) {
        token.sick = false;
        token.counters = counters;
      }
    playGoldfishCombat(game);
    return game.life;
  };
  check(
    'combat: each opponent blocks one attacker sent at it, an attacker hits its own opponent only (5 or 6 Squirrels of 50)',
    [lifeAfterAttack(5, 49), lifeAfterAttack(6, 49)],
    [
      [0, 0, 40],
      [0, 0, 0],
    ],
  );
  {
    // Ioreth and Marvin take turns untapping Katilda (a legend): endless counters
    const game = treasureBoard([IORETH, MARVIN, KATILDA], []);
    goForTheLoops(game);
    check(
      "loops: no damage round: Katilda's counters for ever, Ioreth and Marvin untapping her",
      [game.madeEndlessCounters, game.findPermanent(SISAY)!.counters >= 1000],
      [true, true],
    );
  }

  {
    // the cEDH mulligan (mulligan.ts): mana sources and colours, not lands
    const keep = (names: string[], attempt = 0) =>
      keepsHand(MULLIGAN, attempt, cards(names));
    const filler = ['Smothering Tithe', 'Smothering Tithe', 'Smothering Tithe'];
    check(
      'mulligan: 3 sources keep only when the lands make the colours of the cheap spells; 4 sources, or 2 on the six, keep',
      [
        keep(['Island', 'Forest', 'Birds of Paradise', 'Swan Song', ...filler]),
        keep(['Plains', 'Forest', 'Birds of Paradise', 'Swan Song', ...filler]),
        keep([
          'Plains',
          'Sol Ring',
          'Lotus Petal',
          'Mox Amber',
          'Swan Song',
          ...filler.slice(1),
        ]),
        keep([
          'Plains',
          'Sol Ring',
          'Swan Song',
          ...filler,
          'Smothering Tithe',
        ]),
        keep(
          ['Plains', 'Sol Ring', 'Swan Song', ...filler, 'Smothering Tithe'],
          2,
        ),
      ],
      [true, false, true, false, true],
    );
  }

  {
    // the 9-mana line (Pontus, 2026-12-07): Sisay 4/4 (Lotho is white and black), WUBRG + WUBR
    const game = board(
      [
        ...BASICS,
        'Plains',
        'Island',
        'Swamp',
        'Mountain',
        SISAY,
        'Lotho, Corrupt Shirriff',
      ],
      [],
      [KINNAN, SHANG_CHI, SELVALA, DEREVI, IORETH, 'Mount Doom', ESIKA],
    );
    const before = game.battlefield.length;
    playOpponentsEndStep(game);
    check(
      '9 mana: Sisay fetches Shang-Chi (not Selvala, who would have no {G} to tap), his GG finishes the next WUBRG for Selvala, the spare {G} taps her for the third',
      game.battlefield.slice(before).map((permanent) => permanent.card.name),
      [SHANG_CHI, SELVALA, ESIKA],
    );
  }

  {
    // C2m: Pike is a third untapper (no Derevi, Emiel, Deadpool or Cauldron: the new list)
    const PIKE = 'Fleet Captain Christopher Pike';
    const withPike = loopBoard([
      SISAY,
      IORETH,
      MARVIN,
      PIKE,
      SELVALA,
      MOUNT_DOOM,
    ]);
    const without = loopBoard([SISAY, IORETH, MARVIN, SELVALA, MOUNT_DOOM]);
    check(
      'Pike: Ioreth, Marvin and Pike untap each other, Selvala and Mount Doom: the opponents are dead (without him, no Mount Doom round)',
      [loopResult(withPike), loopResult(without)[1]],
      [
        [true, [0, 0, 0]],
        [40, 40, 40],
      ],
    );
  }
  {
    // Pontus's game 3, turn 5: two Foods and the other sources pay Sisay's search for Chatterfang, Soultrader starts
    // the Squirrels with The Cabbage Merchant, Sisay fetches Liliana and then the kill
    const game = board(
      [
        'Underground Sea',
        'City of Brass',
        'Mana Confluence',
        'Sol Ring',
        'Mox Amber',
        SISAY,
        GRAN_GRAN,
        WARREN_SOULTRADER,
        'The Cabbage Merchant',
        'Teferi, Time Raveler',
      ],
      ['Touch the Spirit Realm', 'Tataru Taru'],
      [
        CHATTERFANG,
        LILIANA,
        'Fleet Captain Christopher Pike',
        IORETH,
        MARVIN,
        "Samut, Hazoret's Champion",
        SHANG_CHI,
        'Mount Doom',
      ],
    );
    game.createTokens(FOOD);
    game.createTokens(FOOD);
    check(
      "Pontus's game 3: the AI wins from his turn-5 board",
      [game.developWin(false), game.life],
      [true, [0, 0, 0]],
    );
  }
  {
    // Pontus's game 3, turn 2: the Speaker searches for Soultrader once the mana is there; before that, the mana
    const library = [SELVALA, WARREN_SOULTRADER, CHATTERFANG, LILIANA];
    const found = (battlefield: string[]) =>
      board(battlefield, [], library).tutorTarget(
        (card) => card.isCreature,
        false,
      )?.name;
    check(
      'the Soultrader line: a tutor takes him with three mana sources, the next legend with fewer',
      [found(['Forest', 'Island', 'Sol Ring']), found(['Forest'])],
      [WARREN_SOULTRADER, SELVALA],
    );
  }
  {
    // Eldritch Evolution: a one-drop becomes Soultrader (mana value 3); not cast with only Sisay, or when it would
    // find nothing better than what it gives up
    const evolution = 'Eldritch Evolution';
    const offered = (battlefield: string[], library: string[]) => {
      const game = board(
        ['Forest', 'Forest', 'Forest', ...battlefield],
        [evolution],
        library,
      );
      const before = game.battlefield.length;
      const candidate = buildCandidates(game, false).find(
        (option) => option.cost.generic === 1 && option.isInstantOrSorcery,
      );
      candidate?.action();
      return [
        !!candidate,
        game.isOnBattlefield(WARREN_SOULTRADER),
        before - game.battlefield.length,
      ];
    };
    check(
      'Eldritch Evolution: sacrifices a mana creature for Soultrader',
      offered([SISAY, 'Birds of Paradise'], [WARREN_SOULTRADER]),
      [true, true, 0],
    );
    check(
      'Eldritch Evolution: keeps Liliana (worth less than a mana creature) and sacrifices the mana creature',
      offered([SISAY, LILIANA, 'Birds of Paradise'], [WARREN_SOULTRADER]),
      [true, true, 0],
    );
    check(
      'Eldritch Evolution: not with only Sisay, nor for nothing better than what it gives up',
      [
        offered([SISAY], [WARREN_SOULTRADER])[0],
        offered([SISAY, SELVALA], ['Birds of Paradise'])[0],
      ],
      [false, false],
    );
  }
  {
    // Sisay 3/3 (Gran-Gran): a green legend makes her 4/4, enough for the 3-drops
    const game = board([SISAY, GRAN_GRAN], [], [CHATTERFANG]);
    check(
      "Sisay's reach: The Cabbage Merchant (a new colour) lets her find Chatterfang; a second blue legend does not",
      [
        game.doesRaiseSisaysReach(C.get('The Cabbage Merchant')),
        game.doesRaiseSisaysReach(C.get(IORETH)),
      ],
      [true, false],
    );
  }
  {
    const game = board([SISAY]);
    game.noteIfTheOpponentsAreLockedOut(); // a combo starts without Teferi
    game.putOntoBattlefield(
      new Permanent(C.get('Teferi, Time Raveler'), null, false),
    );
    game.noteIfTheOpponentsAreLockedOut(); // and goes on after Sisay fetched him
    const duringTheCombo = game.areOpponentsLockedOutOfSpells();
    game.turn += 1;
    check(
      'Teferi fetched in the middle of a combo protects nothing that turn, and does the next',
      [duringTheCombo, game.areOpponentsLockedOutOfSpells()],
      [false, true],
    );
  }
  {
    const game = board([], ['Forest', LILIANA, 'Smothering Tithe', IORETH]);
    game.discard(2);
    check(
      'a discard keeps the pieces of the win',
      game.hand.map((card) => card.name).filter((name) => name !== 'Forest'),
      [LILIANA, IORETH],
    );
  }
  {
    const game = board(BASICS, ['Worldly Tutor'], [KINNAN, IORETH, SELVALA]);
    game.castInstantOrSorcery(game.hand[0]);
    check(
      'Worldly Tutor: the next creature of the fetch order on top of the library',
      game.library[0].name,
      SELVALA,
    );
  }

  {
    // C4a: the interactive goldfish (engine/game/goldfish-answers.ts)
    const PIKE = 'Fleet Captain Christopher Pike';
    const answerBoard = (answers: string[], hand: string[]) => {
      const game = board(
        [...BASICS, SISAY, IORETH, MARVIN, PIKE, SELVALA, MOUNT_DOOM],
        hand,
        [],
        { goldfish_answers_start: answers.length },
      );
      game.areGoldfishAnswersDealt = true;
      game.goldfishAnswers = answers.slice();
      const isWon = game.developWin(false);
      return [
        isWon,
        game.life,
        game.exile.map((card) => card.name),
        game.goldfishAnswers.length,
      ];
    };
    check(
      'goldfish answers: one Swords to Plowshares exiles Ioreth and stops the kill (the turn goes on); our Force of Will counters it; two answers beat one Force of Will; none: the kill stands',
      [
        answerBoard(['Swords to Plowshares'], []),
        answerBoard(['Swords to Plowshares'], ['Force of Will', 'Swan Song']),
        answerBoard(
          ['Swords to Plowshares', 'Path to Exile'],
          ['Force of Will', 'Swan Song'],
        ),
        answerBoard([], []),
      ],
      [
        [false, [40, 40, 40], [IORETH], 0],
        [true, [0, 0, 0], [], 0],
        [false, [40, 40, 40], [IORETH], 0],
        [true, [0, 0, 0], [], 0],
      ],
    );
    const stoppedThroughTeferi = (answer: string) => {
      const game = board(
        [
          ...BASICS,
          SISAY,
          IORETH,
          MARVIN,
          PIKE,
          SELVALA,
          MOUNT_DOOM,
          'Teferi, Time Raveler',
        ],
        [],
        [],
        { goldfish_answers_start: 1 },
      );
      game.areGoldfishAnswersDealt = true;
      game.goldfishAnswers = [answer];
      return !game.developWin(false);
    };
    check(
      'goldfish answers: with Teferi, Time Raveler out no spell stops the kill; Boseiju (a channel ability) still does',
      [
        stoppedThroughTeferi('Swords to Plowshares'),
        stoppedThroughTeferi('Boseiju, Who Endures'),
      ],
      [false, true],
    );
    const castIorethBoard = (answers: string[]) => {
      const game = board(
        [
          ...BASICS,
          ...BASICS,
          SISAY,
          MARVIN,
          PIKE,
          SELVALA,
          MOUNT_DOOM,
          'Tyvar, Jubilant Brawler',
        ],
        [IORETH],
        [],
        { goldfish_answers_start: answers.length },
      );
      game.areGoldfishAnswersDealt = true;
      game.goldfishAnswers = answers.slice();
      game.developWin(false);
      return [
        game.life,
        game.graveyard.map((card) => card.name).includes(IORETH),
      ];
    };
    const stoppedBy = (answer: string) => {
      const result = answerBoard([answer], []);
      return [result[0], result[2]];
    };
    check(
      "goldfish answers (C4b): Stifle stops the kill and takes nothing; Tishana's Tidebinder takes a piece; Counterspell meets Ioreth cast this turn (to the graveyard; Tyvar lets her tap at once)",
      [
        stoppedBy('Stifle'),
        stoppedBy("Tishana's Tidebinder"),
        castIorethBoard(['Counterspell']),
      ],
      [
        [false, []],
        [false, [IORETH]],
        [[40, 40, 40], true],
      ],
    );
    const graveyardAfter = (answer: string) => {
      const game = board(
        [...BASICS, SISAY, IORETH, MARVIN, PIKE, SELVALA, MOUNT_DOOM],
        [],
        [],
        { goldfish_answers_start: 1 },
      );
      game.areGoldfishAnswersDealt = true;
      game.goldfishAnswers = [answer];
      const isWon = game.developWin(false);
      return [isWon, game.graveyard.map((card) => card.name)];
    };
    const boseijuHitsLands = () => {
      const game = board(['Forest', MOUNT_DOOM], [], []);
      const boseiju = GOLDFISH_ONLY_ANSWERS['Boseiju, Who Endures'];
      return ['Forest', MOUNT_DOOM].map((name) => {
        const land = game.battlefield.find(
          (permanent) => permanent.card.name === name,
        )!;
        return (
          answerHitsPermanentTypes(boseiju, land.card.types) &&
          game.podCanTarget(land, boseiju)
        );
      });
    };
    check(
      'goldfish answers (C4c): Pyroblast destroys a blue piece (Ioreth) when no blue spell is cast; Lightning Bolt kills a piece of toughness 3 or less (Marvin); Boseiju destroys an artifact piece (Marvin), may hit Mount Doom but not a basic Forest; Toxic Deluge (a sorcery) never stops a win',
      [
        graveyardAfter('Pyroblast'),
        graveyardAfter('Lightning Bolt'),
        graveyardAfter('Boseiju, Who Endures'),
        boseijuHitsLands(),
        stoppedBy('Toxic Deluge'),
      ],
      [
        [false, [IORETH]],
        [false, [MARVIN]],
        [false, [MARVIN]],
        [false, true],
        [true, []],
      ],
    );
    const drawn = (config: Record<string, number>) => {
      const game = board([], [], [], config);
      const counts: number[] = [];
      for (let cycle = 0; cycle < 4; cycle++) {
        game.drawGoldfishOpponentsAnswers();
        counts.push(game.goldfishAnswers.length);
      }
      return counts;
    };
    check(
      'goldfish answers: 2 at the start and 0.5 a cycle give 2, 3, 3, 4 after each cycle; both settings 0 draw none',
      [
        drawn({ goldfish_answers_start: 2, goldfish_answers_per_cycle: 0.5 }),
        drawn({}),
      ],
      [
        [2, 3, 3, 4],
        [0, 0, 0, 0],
      ],
    );
  }

  {
    // A pod: Wan Shi Tong is cast in response to an opponent's search (its own trigger then draws for it).
    const game = board(
      ['Island', 'Island', 'Island', 'Island'],
      ['Wan Shi Tong, Librarian'],
    );
    game.onOpponentSearchesLibrary(0);
    const wanShiTong = game.battlefield.find(
      (permanent) => permanent.card.name === 'Wan Shi Tong, Librarian',
    );
    check(
      'Wan Shi Tong: an opponent searches, it is cast with X=2 in response (two counters, then a third from the search; draws two)',
      [wanShiTong?.counters ?? 0, game.hand.length],
      [3, 2],
    );
  }

  return allPassed;
}
