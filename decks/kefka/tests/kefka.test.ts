/** Rules checks on hand-built boards. Run: node dist/sim.js kefka --test */
import { rulesOf } from '../../../engine/card-rules/card-rules';
import * as C from '../../../engine/cards/cards';
import { CardDef } from '../../../engine/cards/cards';
import { playBreachLoop } from '../../../engine/game/breach-loop';
import { Permanent } from '../../../engine/game/game-types';
import { Rng } from '../../../engine/util/rng';
import { playOpponentsEndStep } from '../../../engine/game/instant-speed';
import { findWinLine } from '../../../engine/game/win-line';
import { castGiftsFor, waysToSplit } from '../gifts-piles';
import {
  DEMONIC_CONSULTATION,
  GIFTS_UNGIVEN,
  KEFKA,
  REANIMATE,
  TAINTED_PACT,
  THASSAS_ORACLE,
  WISHCLAW_TALISMAN,
} from '../cards';
import { CFG } from '../config';
import { KefkaGame } from '../game';

const repeatName = (cardName: string, count: number) =>
  new Array(count).fill(cardName) as string[];

/** A library with no name twice: Tainted Pact stops when a name repeats (the deck is singleton). */
const SINGLETON_LIBRARY = [
  'Forest',
  'Island',
  'Swamp',
  'Mountain',
  'Plains',
  'Wastes',
  'Command Tower',
  'Sol Ring',
  'Lotus Petal',
  'Arcane Signet',
];

function board(
  battlefieldNames: string[] = [],
  hand: string[] = [],
  lands = ['Swamp', 'Island', 'Island', 'Island'],
  library = repeatName('Forest', 40),
): KefkaGame {
  const game = new KefkaGame([], library, new Rng(1), { ...CFG });
  game.startTurn();
  game.turn = 6;
  game.mayHaveStaticEffects = true;
  for (const landName of lands) {
    const card = C.get(landName);
    const permanent = new Permanent(card, card.land);
    permanent.sick = false;
    game.putOntoBattlefield(permanent);
  }
  for (const cardName of battlefieldNames) {
    const permanent = new Permanent(C.get(cardName));
    permanent.sick = false;
    game.putOntoBattlefield(permanent);
  }
  game.hand = hand.map((cardName) => C.get(cardName));
  return game;
}

/** Makes the game the real game of a pod whose opponents discard these cards (one each, slot by slot). */
function podWithDiscards(game: KefkaGame, discardedNames: string[]): void {
  game.inArena = () => true;
  game.podAnnounceDiscards = () => {};
  game.podAnnounceCardDrawn = () => {};
  game.opponentDiscards = (slot: number): CardDef[] =>
    slot < discardedNames.length ? [C.get(discardedNames[slot])] : [];
}

const graveyardNames = (game: KefkaGame) =>
  game.graveyard.map((card) => card.name);

export function runKefkaTests(): boolean {
  let allPassed = true;
  const check = (label: string, got: unknown, expect: unknown) => {
    const good = JSON.stringify(got) === JSON.stringify(expect);
    console.log(
      `${good ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expect)}`,
    );
    if (!good) allPassed = false;
  };

  // ---- Kefka
  {
    const game = board([], ['Island']);
    podWithDiscards(game, ['Mountain', 'Llanowar Elves', 'Sol Ring']);
    game.enter(C.get(KEFKA));
    check(
      'Kefka enters: we discard a land, the opponents a land, a creature and an artifact: 3 types, 3 cards drawn',
      [game.hand.length, graveyardNames(game)],
      [3, ['Island']],
    );
  }
  {
    const game = board([], ['Island']);
    podWithDiscards(game, ['Mountain', 'Forest', 'Plains']);
    game.enter(C.get(KEFKA));
    check(
      'Kefka enters: four lands discarded are one card type, one card drawn',
      game.hand.length,
      1,
    );
  }
  {
    const game = board([], ['Island']);
    podWithDiscards(game, ['Llanowar Elves', 'Sol Ring', 'Lightning Bolt']);
    game.enter(C.get(KEFKA));
    check(
      'Kefka enters: land, creature, artifact, instant: 4 cards drawn',
      game.hand.length,
      4,
    );
  }
  {
    const game = board([], ['Island', 'Island']);
    game.enter(C.get(KEFKA));
    const drawn = game.hand.length - 1;
    check(
      'Kefka against goldfish opponents: they each discard a card of a modelled type, at least one type is drawn for (seeded)',
      [drawn >= 1 && drawn <= 5, graveyardNames(game)],
      [true, ['Island']],
    );
  }
  {
    const game = board([], ['Island', 'Island', 'Island', 'Island']);
    podWithDiscards(game, []);
    const kefka = game.enter(C.get(KEFKA));
    const handAfterEntering = game.hand.length;
    rulesOf(kefka.card)!.onAttacks!(game, kefka);
    check(
      'Kefka attacks: each player discards again (one land, one type, one card drawn)',
      [handAfterEntering, game.hand.length, graveyardNames(game).length],
      [4, 4, 2],
    );
  }
  {
    const game = board(['Harmonic Prodigy'], ['Island', 'Island', 'Island']);
    podWithDiscards(game, ['Llanowar Elves']);
    game.enter(C.get(KEFKA));
    check(
      "Harmonic Prodigy: Kefka's enter trigger triggers twice (two discards of ours)",
      graveyardNames(game).length,
      2,
    );
  }
  {
    const game = board([], ['Island'], repeatName('Island', 8));
    const kefka = game.enter(C.get(KEFKA));
    game.activateAbility(kefka, 'transform');
    check(
      'Kefka transforms for {8}: Kefka, Ruler of Ruin is a 5/7',
      [kefka.transformed, game.power(kefka), game.toughness(kefka)],
      [true, 5, 7],
    );
    game.hand = [];
    game.damageOpponent(0, 3);
    check(
      'Kefka, Ruler of Ruin: an opponent loses 3 life in our turn, we draw 3',
      game.hand.length,
      3,
    );
  }

  // ---- Thassa's Oracle, Demonic Consultation, Tainted Pact
  for (const exiler of [DEMONIC_CONSULTATION, TAINTED_PACT]) {
    const game = board([], [exiler], undefined, SINGLETON_LIBRARY);
    game.castInstantOrSorcery(C.get(exiler));
    check(
      `${exiler}: the whole library is exiled`,
      [game.library.length, game.exile.length],
      [0, SINGLETON_LIBRARY.length],
    );
  }
  {
    const game = board([], [THASSAS_ORACLE], undefined, []);
    game.castPermanent(C.get(THASSAS_ORACLE));
    check(
      "Thassa's Oracle with an empty library wins",
      game.wonTheGameBy,
      'Oracle',
    );
  }
  {
    const game = board([], [THASSAS_ORACLE]);
    game.castPermanent(C.get(THASSAS_ORACLE));
    check(
      "Thassa's Oracle with a big library (40) does not win, and the library keeps its size",
      [game.wonTheGameBy, game.library.length],
      [null, 40],
    );
  }
  {
    const game = board(['Mystic Remora'], [THASSAS_ORACLE], undefined, [
      'Forest',
      'Forest',
      'Forest',
    ]);
    game.castPermanent(C.get(THASSAS_ORACLE));
    check(
      "Thassa's Oracle: devotion 3 (Oracle UU, Mystic Remora U) covers a library of 3: wins",
      game.wonTheGameBy,
      'Oracle',
    );
  }
  {
    const game = board(['Mystic Remora'], [THASSAS_ORACLE], undefined, [
      'Forest',
      'Forest',
      'Forest',
      'Forest',
    ]);
    game.castPermanent(C.get(THASSAS_ORACLE));
    check(
      "Thassa's Oracle: devotion 3 does not cover a library of 4",
      game.wonTheGameBy,
      null,
    );
  }
  {
    const game = board([], ['Mystical Tutor'], undefined, [
      'Forest',
      DEMONIC_CONSULTATION,
    ]);
    game.castInstantOrSorcery(C.get('Mystical Tutor'));
    check(
      'Mystical Tutor: an instant or sorcery goes on top of the library',
      game.library[0].name,
      DEMONIC_CONSULTATION,
    );
  }

  // ---- the AI
  {
    const game = board([], [DEMONIC_CONSULTATION, THASSAS_ORACLE]);
    const won = game.develop();
    check(
      "The AI casts Demonic Consultation, then Thassa's Oracle: the library is exiled and it wins",
      [won, game.wonTheGameBy, graveyardNames(game), game.library.length],
      [true, 'Oracle', [DEMONIC_CONSULTATION], 0],
    );
  }
  {
    const game = board(
      [],
      [TAINTED_PACT, THASSAS_ORACLE],
      undefined,
      SINGLETON_LIBRARY,
    );
    game.develop();
    check(
      "The AI wins with Tainted Pact and Thassa's Oracle too",
      [game.wonTheGameBy, graveyardNames(game)],
      ['Oracle', [TAINTED_PACT]],
    );
  }
  {
    const game = board([], [DEMONIC_CONSULTATION]);
    game.develop();
    check(
      "The AI never exiles its library without Thassa's Oracle in hand",
      game.library.length,
      40,
    );
  }
  {
    const game = board(
      [],
      [DEMONIC_CONSULTATION, THASSAS_ORACLE],
      ['Swamp', 'Island'],
    );
    game.develop();
    check(
      'The AI waits until it can pay for both spells ({B} and {U}{U})',
      [game.library.length, game.wonTheGameBy],
      [40, null],
    );
  }
  {
    const game = board([], ['Gamble', THASSAS_ORACLE], ['Mountain']);
    game.develop();
    check(
      "The AI does not Gamble with Thassa's Oracle in a small hand (a random discard)",
      game.hand.map((card) => card.name).sort(),
      ['Gamble', THASSAS_ORACLE].sort(),
    );
  }
  {
    const library = [THASSAS_ORACLE, DEMONIC_CONSULTATION, 'Force of Will'];
    const noPieces = board([], [], undefined, library);
    const onlyOracle = board([], [THASSAS_ORACLE], undefined, library);
    const bothPieces = board(
      [],
      [THASSAS_ORACLE, DEMONIC_CONSULTATION],
      undefined,
      library,
    );
    const target = (game: KefkaGame) =>
      game.tutorTarget(() => true, false)?.name;
    check(
      'A tutor takes the missing piece first (Oracle), then the exiler, then protection',
      [target(noPieces), target(onlyOracle), target(bothPieces)],
      [THASSAS_ORACLE, DEMONIC_CONSULTATION, 'Force of Will'],
    );
  }
  {
    const game = board([], [THASSAS_ORACLE], undefined, [
      DEMONIC_CONSULTATION,
      'Force of Will',
    ]);
    check(
      "A search that can't find Thassa's Oracle (Mystical Tutor) takes the exiler, not protection",
      game.tutorTarget((card) => card.isInstantOrSorcery, true)?.name,
      DEMONIC_CONSULTATION,
    );
  }
  {
    const game = board([], [THASSAS_ORACLE], undefined, [
      DEMONIC_CONSULTATION,
      TAINTED_PACT,
      'Demonic Tutor',
      'Vampiric Tutor',
      'Imperial Seal',
      'Sol Ring',
    ]);
    const { searched, toGraveyard } = game.giftsUngivenPile();
    const names = (cards: CardDef[]) => cards.map((card) => card.name);
    check(
      'Gifts Ungiven without a win offers one exiler: the other stays in the library for the tutor we are left with',
      [names(searched), names(toGraveyard)],
      [
        [
          DEMONIC_CONSULTATION,
          'Demonic Tutor',
          'Vampiric Tutor',
          'Imperial Seal',
        ],
        [DEMONIC_CONSULTATION, 'Demonic Tutor'],
      ],
    );
  }
  {
    const game = board(
      [],
      [DEMONIC_CONSULTATION, REANIMATE],
      ['Swamp', 'Swamp'],
    );
    game.graveyard.push(C.get(THASSAS_ORACLE));
    game.develop();
    check(
      "Thassa's Oracle in the graveyard: Reanimate on it, Demonic Consultation in response to its trigger wins",
      [game.wonTheGameBy, game.winAttempt()?.spells],
      ['Oracle', [DEMONIC_CONSULTATION]],
    );
  }
  {
    const game = board(['The One Ring'], []);
    game.landDropsUsed = 1; // (the land it draws stays in hand)
    game.develop();
    check(
      'The AI taps The One Ring to draw (a burden counter, one card)',
      [game.hand.length, game.findPermanent('The One Ring')?.otherCounters],
      [1, 1],
    );
  }
  {
    const game = board([], ['Dark Ritual', 'Rite of Flame'], ['Swamp']);
    game.develop();
    check(
      'The AI casts no ritual with nothing to pay for',
      game.hand.length,
      2,
    );
  }
  {
    const game = board([], ['Island', 'Island', THASSAS_ORACLE]);
    game.discard(2);
    check(
      "Kefka's discards never take a combo piece",
      game.hand.map((card) => card.name),
      [THASSAS_ORACLE],
    );
  }

  {
    const game = board(
      [THASSAS_ORACLE],
      ['Mockingbird', 'Demonic Consultation'],
    );
    game.develop();
    check(
      "Thassa's Oracle on the battlefield: Mockingbird (X = 1) copies it, Demonic Consultation in response to the copy's trigger wins; a pod counters Demonic Consultation",
      [game.wonTheGameBy, game.oracleCameBy, game.winAttempt()?.spells],
      ['Oracle', 'mockingbird', ['Demonic Consultation']],
    );
  }

  // ---- win line 2: Underworld Breach, Lion's Eye Diamond, Brain Freeze
  const breachLoopHand = [
    'Underworld Breach',
    "Lion's Eye Diamond",
    'Brain Freeze',
  ];
  const breachLoopLands = ['Volcanic Island', 'Island', 'Island', 'Island'];
  {
    const game = board(
      [],
      [...breachLoopHand, THASSAS_ORACLE],
      breachLoopLands,
      repeatName('Forest', 20),
    );
    game.graveyard = repeatName('Swamp', 6).map((name) => C.get(name));
    game.develop();
    check(
      "The Breach loop: Brain Freeze mills us, Lion's Eye Diamond and Brain Freeze escape, Thassa's Oracle escapes and wins",
      [game.wonTheGameBy, game.library.length, game.oracleCameBy, game.died],
      ['Oracle', 0, 'escape', false],
    );
  }
  {
    const game = board([], breachLoopHand, breachLoopLands);
    game.graveyard = repeatName('Swamp', 6).map((name) => C.get(name));
    game.opponentLibrarySizes = [3, 3, 3];
    game.develop();
    check(
      "The Breach loop without Thassa's Oracle: Brain Freeze's copies mill the opponents out; a pod counters Brain Freeze",
      [game.hasWon(), game.opponentLibrarySizes, game.winAttempt()?.spells],
      [true, [0, 0, 0], ['Brain Freeze']],
    );
  }
  {
    const game = board([], breachLoopHand, ['Island', 'Island']);
    game.graveyard = repeatName('Swamp', 6).map((name) => C.get(name));
    game.develop();
    check(
      'The Breach loop is not started when it cannot win (no {R} for Underworld Breach)',
      game.hand.map((card) => card.name).sort(),
      breachLoopHand.slice().sort(),
    );
  }

  {
    const game = board([], ['Underworld Breach', 'Dark Ritual'], ['Swamp']);
    const castInstantOrSorcery = game.castInstantOrSorcery.bind(game);
    game.castInstantOrSorcery = (...castArguments) => {
      game.discardCard(C.get('Underworld Breach')); // (as when Displacer Kitten blinks Kefka)
      return castInstantOrSorcery(...castArguments);
    };
    playBreachLoop(game, true);
    check(
      'Underworld Breach discarded while we cast a ritual for it: the loop ends there',
      [
        game.isOnBattlefield('Underworld Breach'),
        game.graveyard.some((card) => card.name === 'Underworld Breach'),
      ],
      [false, true],
    );
  }

  // ---- the pod: the win and its answers
  {
    const game = board(
      [],
      [DEMONIC_CONSULTATION, THASSAS_ORACLE, 'Force of Will'],
    );
    const libraryBefore = game.library.map((card) => card.name);
    game.develop();
    const attempt = game.winAttempt();
    check(
      'Oracle first, Demonic Consultation in response to its trigger: winAttempt names Consultation, no permanent',
      [attempt?.spells, attempt?.perms],
      [[DEMONIC_CONSULTATION], []],
    );
    game.podLose(DEMONIC_CONSULTATION, 'countered');
    game.podWinStopped();
    check(
      'A countered Consultation never exiled the library: it comes back in order, Oracle stays, the win is off',
      [
        game.isOnBattlefield(THASSAS_ORACLE),
        game.wonTheGameBy,
        game.library.map((card) => card.name),
      ],
      [true, null, libraryBefore],
    );
  }
  {
    // a card of the exiled library left exile before the counter (pod seed 931 threw "not in list")
    const game = board(
      [],
      [DEMONIC_CONSULTATION, THASSAS_ORACLE, 'Force of Will'],
    );
    const libraryBefore = game.library.map((card) => card.name);
    game.develop();
    const leftExile = game.libraryExiledForOracle!.cards[0];
    game.takeCard(leftExile, 'exile');
    game.putCard(leftExile, 'hand');
    game.podLose(DEMONIC_CONSULTATION, 'countered');
    check(
      'A countered Consultation puts back only the cards still in exile',
      game.library.map((card) => card.name),
      libraryBefore.slice(1),
    );
  }
  {
    // (seed 1031: Tainted Pact's cast triggered Displacer Kitten, the blinked Kefka discarded our Oracle)
    const game = board([KEFKA], [THASSAS_ORACLE]);
    const kefka = game.findPermanent(KEFKA)!;
    check(
      'Kefka is not blinked when his discard would take a combo piece',
      game.blinkValue(kefka),
      -1,
    );
  }
  // ---- winning lines of several steps (engine/game/win-line.ts)
  const comboLibrary = [
    THASSAS_ORACLE,
    DEMONIC_CONSULTATION,
    REANIMATE,
    ...repeatName('Forest', 40),
  ];
  {
    const game = board(
      [],
      ['Demonic Tutor', THASSAS_ORACLE, 'Lotus Petal'],
      ['Swamp', 'Swamp', 'Island', 'Island'],
      comboLibrary,
    );
    game.develop();
    check(
      "A line: Lotus Petal and four lands pay for Demonic Tutor, which finds Demonic Consultation for Thassa's Oracle",
      game.wonTheGameBy,
      'Oracle',
    );
  }
  {
    // (five mana, no blue)
    const game = board(
      ['Arcane Signet'],
      ['Beseech the Mirror', DEMONIC_CONSULTATION],
      repeatName('Swamp', 5),
      comboLibrary,
    );
    game.develop();
    check(
      "Beseech the Mirror, bargained with a mana rock, casts Thassa's Oracle for free",
      [game.wonTheGameBy, game.isOnBattlefield('Arcane Signet')],
      ['Oracle', false],
    );
  }
  {
    const game = board(
      [],
      ['Demonic Tutor', DEMONIC_CONSULTATION],
      repeatName('Swamp', 4),
      comboLibrary.slice(1),
    );
    game.putCard(C.get(THASSAS_ORACLE), 'graveyard');
    game.develop();
    check(
      "With Thassa's Oracle in the graveyard and only black mana, Demonic Tutor finds Reanimate and wins",
      game.wonTheGameBy,
      'Oracle',
    );
  }
  {
    const game = board(
      [],
      ['Vampiric Tutor', THASSAS_ORACLE],
      ['Swamp', 'Swamp', 'Island', 'Island'],
      comboLibrary,
    );
    game.upkeep();
    check(
      'Vampiric Tutor in the upkeep puts Demonic Consultation on top when it wins this turn',
      game.library[0].name,
      DEMONIC_CONSULTATION,
    );
  }
  {
    const game = board(
      [],
      [WISHCLAW_TALISMAN],
      ['Swamp', 'Swamp', 'Island'],
      comboLibrary,
    );
    game.develop();
    check(
      "Wishclaw Talisman is a tutor: it finds Thassa's Oracle and is gone",
      [
        game.hand.map((card) => card.name),
        game.isOnBattlefield(WISHCLAW_TALISMAN),
      ],
      [[THASSAS_ORACLE], false],
    );
  }
  // ---- Gifts Ungiven for a win (gifts-piles.ts)
  const giftsLibrary = [
    "Lion's Eye Diamond",
    'Brain Freeze',
    THASSAS_ORACLE,
    DEMONIC_CONSULTATION,
    TAINTED_PACT,
    'Demonic Tutor',
    WISHCLAW_TALISMAN,
    'Beseech the Mirror',
    ...repeatName('Forest', 60),
  ];
  const giftsBoard = (
    hand: string[],
    lands: string[],
    graveyardSize: number,
    config = {},
  ) => {
    const game = board([], [GIFTS_UNGIVEN, ...hand], lands, giftsLibrary);
    Object.assign(game.config, config);
    for (let i = 0; i < graveyardSize; i++)
      game.graveyard.push(C.get('Ponder'));
    return game;
  };
  const sixLands = ['Volcanic Island', ...repeatName('Island', 5)];
  {
    const game = giftsBoard(['Underworld Breach'], sixLands, 12);
    game.develop();
    check(
      "Gifts Ungiven with Underworld Breach: Lion's Eye Diamond and Brain Freeze go to the graveyard, the loop wins",
      game.hasWon(),
      true,
    );
  }
  {
    const game = giftsBoard(['Underworld Breach'], sixLands, 0);
    check(
      'With too few cards in the graveyard for the loop, no line is found',
      findWinLine(game),
      null,
    );
  }
  {
    check(
      'The opponent bins two of four cards: six ways; of one or two cards all go to the graveyard',
      [waysToSplit(['a', 'b', 'c', 'd']).length, waysToSplit(['a', 'b'])],
      [6, [[]]],
    );
  }
  {
    const targetWith = (hand: string[]) =>
      board([], hand, sixLands, [
        ...giftsLibrary,
        ...[GIFTS_UNGIVEN, 'Underworld Breach'].filter(
          (name) => !hand.includes(name),
        ),
      ]).tutorTarget(() => true, false)?.name;
    check(
      'A tutor finds the other half: Gifts Ungiven for Underworld Breach, Breach for Gifts; with an exiler held, the Oracle',
      [
        targetWith(['Underworld Breach']),
        targetWith([GIFTS_UNGIVEN]),
        targetWith([GIFTS_UNGIVEN, DEMONIC_CONSULTATION]),
      ],
      [GIFTS_UNGIVEN, 'Underworld Breach', THASSAS_ORACLE],
    );
  }
  {
    // (pod games: an opponent exiled a planned card before Gifts Ungiven resolved)
    const game = giftsBoard([], sixLands, 0);
    const wasCast = castGiftsFor(game, {
      pile: ['Sol Ring', 'Brain Freeze'],
      keptCards: [],
    });
    check(
      'A planned card that left the library is skipped',
      [
        wasCast,
        game.graveyard.map((card) => card.name).includes('Brain Freeze'),
      ],
      [true, true],
    );
  }
  {
    const game = giftsBoard(
      [DEMONIC_CONSULTATION, REANIMATE],
      ['Underground Sea', 'Underground Sea', 'Swamp', 'Swamp'],
      0,
      { opponents_end_step: true },
    );
    playOpponentsEndStep(game);
    check(
      "At the end of the opponents' turns Gifts Ungiven bins Thassa's Oracle for the Reanimate in hand",
      game.graveyard.map((card) => card.name).sort(),
      [GIFTS_UNGIVEN, THASSAS_ORACLE],
    );
  }
  return allPassed;
}
