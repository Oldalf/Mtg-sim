/** Rules checks on hand-built boards. Run: npm run sim -- etali --test */
import {
  creaturesToExileForSquee,
  hasFoodChainSqueeLoop,
} from '../../../engine/card-rules/etali-and-food-chain';
import {
  SKIPPED_STOLEN_CARDS,
  STOLEN_CARDS_NEEDING_A_RULE,
} from '../../../engine/game/stolen-cards';
import * as C from '../../../engine/cards/cards';
import {
  creaturesDealtCombatDamageTriggers,
  rulesOf,
} from '../../../engine/card-rules/card-rules';
import { Permanent } from '../../../engine/game/game-types';
import { stubTable } from '../../../engine/pod/stub-table';
import { Rng } from '../../../engine/util/rng';
import { CFG } from '../config';
import { EtaliGame } from '../game';
import {
  hasBreachWheelPieces,
  playBreachWheelLoop,
} from '../breach-wheel-loop';
import { buildCandidates, buildPlayableExileCandidates } from '../candidates';
import { MULLIGAN } from '../mulligan';
import {
  canPayPactsAtNextUpkeep,
  isEvolutionWorthCasting,
} from '../worth-casting';
import { keepsHand } from '../../../engine/game/mulligan';
import { DUALCASTER_MAGE } from '../../../engine/card-rules/dualcaster-and-clone-spells';
import {
  BIRGI,
  ETALI,
  ETERNAL_WITNESS,
  FOOD_CHAIN,
  HARNFEL,
  HELLKITE_COURSER,
  IMPERIAL_RECRUITER,
  JAXIS,
  RIONYA,
  SQUEE,
} from '../cards';

const repeatName = (cardName: string, count: number) =>
  new Array(count).fill(cardName) as string[];

function board(
  battlefieldNames: string[] = [],
  hand: string[] = [],
  graveyardNames: string[] = [],
  lands = repeatName('Mountain', 8),
  library = repeatName('Forest', 60),
  commanders = [ETALI],
): EtaliGame {
  const game = new EtaliGame(commanders, library, new Rng(1), { ...CFG });
  game.startTurn();
  game.turn = 6;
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
  game.graveyard = graveyardNames.map((cardName) => C.get(cardName));
  return game;
}

/** Etali enters from the command zone, as if it were cast. */
function etaliEnters(game: EtaliGame): void {
  game.takeCard(C.get(ETALI), 'command');
  game.enter(C.get(ETALI), 'command');
}

/** The pod decks the goldfish opponents play (the deck's decklist files). */
const podDeckFiles = (game: EtaliGame) => game.goldfishOpponentDecklistFiles();

/** Gives each goldfish opponent a library whose top cards are these (top first), then ten Forests. */
function putOnTopOfOpponentLibraries(game: EtaliGame, topCards: string[][]) {
  game.goldfishOpponentLibraries = topCards.map((names) =>
    [...names, ...repeatName('Forest', 10)].map((name) => C.get(name)),
  );
  game.opponentLibrarySizes = game.goldfishOpponentLibraries.map(
    (library) => library.length,
  );
}

const namesOnBattlefield = (game: EtaliGame) =>
  game.battlefield.map((permanent) => permanent.card.name);

export function runEtaliTests(): boolean {
  let allPassed = true;
  const check = (label: string, got: unknown, expect: unknown) => {
    const good = JSON.stringify(got) === JSON.stringify(expect);
    console.log(
      `${good ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expect)}`,
    );
    if (!good) allPassed = false;
  };

  // ---------------------------------------------------------------- Etali's enter trigger
  {
    const game = board([], [], [], undefined, [
      'Sol Ring',
      'Forest',
      'Forest',
      'Mountain',
    ]);
    game.library = [
      'Mountain',
      'Forest',
      'Sol Ring',
      ...repeatName('Forest', 20),
    ].map((name) => C.get(name));
    const libraryBefore = game.opponentLibrarySizes.slice();
    etaliEnters(game);
    check(
      'Etali: we exile cards until a nonland one and cast it free (Sol Ring enters), the lands stay in exile',
      [game.isOnBattlefield('Sol Ring'), game.exile.map((card) => card.name)],
      [true, ['Mountain', 'Forest']],
    );
    check(
      'Etali: each opponent exiles at least one card from its library',
      game.opponentLibrarySizes.every(
        (size, slot) => size < libraryBefore[slot],
      ),
      true,
    );
  }
  {
    const game = board([], [], [], undefined, []);
    game.library = ['Desperate Ritual', 'Forest'].map((name) => C.get(name));
    etaliEnters(game);
    check(
      'Etali: a free instant is cast and resolves (Desperate Ritual: RRR), then goes to the graveyard',
      [game.pool.R >= 3, game.graveyard.map((card) => card.name)],
      [true, ['Desperate Ritual']],
    );
  }
  {
    const game = board([], [], [], undefined, []);
    game.library = ['Pyroblast', 'Forest'].map((name) => C.get(name));
    etaliEnters(game);
    check(
      'Etali: a counterspell has nothing to answer and stays in exile',
      game.exile.map((card) => card.name),
      ['Pyroblast'],
    );
  }
  // ---------------------------------------------------------------- the opponents' real cards
  {
    const game = board([], [], [], undefined, ['Forest']);
    const librariesBefore = game.opponentLibrarySizes.slice();
    etaliEnters(game);
    const podDeckLibraries = podDeckFiles(game).map((file) =>
      C.loadDecklist(file).library.slice().sort(),
    );
    const deckOfEachOpponent = (game.goldfishOpponentLibraries ?? []).map(
      (library) =>
        podDeckLibraries.findIndex(
          (deckLibrary) =>
            JSON.stringify(deckLibrary) ===
            JSON.stringify(library.map((card) => card.name).sort()),
        ),
    );
    check(
      "Etali in a goldfish game: each opponent's library is a different pod deck (no commander), shuffled, and Etali exiles from its top",
      [
        deckOfEachOpponent.length,
        deckOfEachOpponent.every((deckIndex) => deckIndex >= 0),
        new Set(deckOfEachOpponent).size,
        game.opponentLibrarySizes.every(
          (size, slot) => size < librariesBefore[slot],
        ),
      ],
      [3, true, 3, true],
    );
    const sameSeed = board([], [], [], undefined, ['Forest']);
    etaliEnters(sameSeed);
    const namesOfLibraries = (libraries: readonly (readonly C.CardDef[])[]) =>
      libraries.map((library) => library.map((card) => card.name).join('|'));
    check(
      "The opponents' libraries come from the game's random numbers: the same seed, the same cards",
      namesOfLibraries(sameSeed.goldfishOpponentLibraries!).join('/') ===
        namesOfLibraries(game.goldfishOpponentLibraries!).join('/'),
      true,
    );
    const otherDeck = board();
    check(
      "A game where Etali never enters builds no library for the opponents (other decks' games don't change)",
      otherDeck.goldfishOpponentLibraries,
      null,
    );
  }
  {
    const game = board();
    game.library = ['Forest', 'Pyroblast', FOOD_CHAIN].map((name) =>
      C.get(name),
    );
    putOnTopOfOpponentLibraries(game, [
      ['Forest', 'Sol Ring'],
      ['Demonic Tutor'],
      ['Birds of Paradise'],
    ]);
    etaliEnters(game);
    const stolen = game.battlefield.filter(
      (permanent) => permanent.isOwnedByGoldfishOpponent,
    );
    check(
      "Etali casts the opponents' real cards free: a rock and a creature stay theirs on our battlefield, a tutor finds Food Chain and goes back to its owner",
      [
        stolen.map((permanent) => permanent.card.name).sort(),
        game.hand.map((card) => card.name),
        game.graveyard.map((card) => card.name),
        game.exile.map((card) => card.name),
        game.anotherPlayersCardsCast,
        game.opponentLibrarySizes,
      ],
      [
        ['Birds of Paradise', 'Sol Ring'],
        [FOOD_CHAIN],
        [],
        ['Forest', 'Pyroblast'],
        3,
        [10, 10, 10],
      ],
    );
    const birds = game.findPermanent('Birds of Paradise')!;
    game.sacrifice(birds);
    check(
      'A stolen permanent that leaves the battlefield goes to its owner: not into our graveyard',
      [game.isOnBattlefield('Birds of Paradise'), game.graveyard.length],
      [false, 0],
    );
  }
  {
    const game = board([], [], [], undefined, ['Forest']);
    putOnTopOfOpponentLibraries(game, [
      ['Toxic Deluge'],
      ['Necropotence'],
      ['Force of Will'],
    ]);
    etaliEnters(game);
    check(
      "Etali skips the opponents' cards the engine doesn't cast for us yet (Toxic Deluge and Force of Will skipped, Necropotence needs a rule): none cast",
      [
        game.anotherPlayersCardsExiledForUs,
        game.anotherPlayersCardsWeCantCastYet,
        game.anotherPlayersCardsCast,
        namesOnBattlefield(game).filter((name) => name !== 'Mountain'),
      ],
      [3, 3, 0, [ETALI]],
    );
  }
  {
    const game = board([], [], [], undefined, [
      'Birds of Paradise',
      ...repeatName('Forest', 20),
    ]);
    putOnTopOfOpponentLibraries(game, [
      ['Ranger of Eos'],
      ['Gitaxian Probe'],
      ["Archdruid's Charm"],
    ]);
    const libraryBefore = game.library.length;
    etaliEnters(game);
    check(
      "Etali casts the opponents' tutors and draw cards: they search and draw from our library, the creature stays theirs",
      [
        game.anotherPlayersCardsCast,
        game.anotherPlayersCardsWeCantCastYet,
        game.findPermanent('Ranger of Eos')?.isOwnedByGoldfishOpponent,
        libraryBefore - game.library.length >= 3,
        game.hand.some((card) => card.name === 'Birds of Paradise') ||
          game.isOnBattlefield('Birds of Paradise'),
      ],
      [3, 0, true, true, true],
    );
  }
  {
    const game = board([], [], [], undefined, ['Pyroblast']);
    putOnTopOfOpponentLibraries(game, [
      ['Eldritch Evolution'],
      ["Summoner's Pact"],
      ['Diabolic Intent'],
    ]);
    etaliEnters(game);
    check(
      'With Etali our only creature, a stolen Eldritch Evolution or Diabolic Intent is not cast (it would sacrifice Etali), nor a Pact without green mana for its upkeep',
      [namesOnBattlefield(game).includes(ETALI), game.costsDueAtNextUpkeep],
      [true, []],
    );
  }
  {
    const game = board([], [], [], undefined, ['Silence', FOOD_CHAIN]);
    putOnTopOfOpponentLibraries(game, [
      ['Diabolic Intent'],
      ['Esper Sentinel'],
      ['Sol Ring'],
    ]);
    const castOrder: string[] = [];
    const playFromExile = game.playFromPlayableExile.bind(game);
    game.playFromPlayableExile = (entry) => {
      castOrder.push(entry.card.name);
      return playFromExile(entry);
    };
    etaliEnters(game);
    check(
      "Etali's group in play order: Silence first, then mana, the sacrifice tutor last (it sacrifices the stolen creature, not Etali)",
      [
        castOrder,
        namesOnBattlefield(game).filter((name) => name !== 'Mountain'),
      ],
      [
        ['Silence', 'Sol Ring', 'Esper Sentinel', 'Diabolic Intent'],
        [ETALI, 'Sol Ring'],
      ],
    );
  }
  {
    const game = board([], [], [], undefined, ['Underworld Breach']);
    putOnTopOfOpponentLibraries(game, [['Forest'], ['Forest'], ['Forest']]);
    etaliEnters(game);
    check(
      'Our own Underworld Breach, exiled by Etali, is skipped (escape is not modelled)',
      game.exile.map((card) => card.name),
      ['Underworld Breach'],
    );
  }
  {
    const afterEtali = (topCards: string[][]) => {
      const game = board([], [], [], undefined, ['Forest']);
      putOnTopOfOpponentLibraries(game, topCards);
      etaliEnters(game);
      return [
        namesOnBattlefield(game).filter(
          (name) => name !== 'Mountain' && name !== ETALI,
        ),
        game.anotherPlayersCardsCast,
      ];
    };
    check(
      "An Offer You Can't Refuse counters a stolen spell we would skip (Toxic Deluge) for 2 Treasures; Swan Song counters Chord of Calling (X 0) for a Bird; with nothing we would skip, Offer is not cast",
      [
        afterEtali([
          ["An Offer You Can't Refuse"],
          ['Toxic Deluge'],
          ['Sol Ring'],
        ]),
        afterEtali([['Swan Song'], ['Chord of Calling'], ['Forest']]),
        afterEtali([["An Offer You Can't Refuse"], ['Sol Ring'], ['Forest']]),
      ],
      [
        [['Treasure', 'Treasure', 'Sol Ring'], 3],
        [['Bird'], 2],
        [['Sol Ring'], 1],
      ],
    );
  }
  {
    const sacrificed = (
      battlefield: string[],
      spell: string,
      library = ['Forest'],
    ) => {
      const game = board(battlefield, [], [], undefined, library);
      return game.creatureToSacrificeForSpell(C.get(spell))?.card.name ?? null;
    };
    check(
      'A spell sacrifices the creature we miss least, never Etali; Eldritch Evolution may take Etali when it finds Hellkite Courser, Diabolic Intent never',
      [
        sacrificed([ETALI, 'Birds of Paradise'], 'Eldritch Evolution'),
        sacrificed([ETALI], 'Eldritch Evolution'),
        sacrificed([ETALI], 'Eldritch Evolution', [HELLKITE_COURSER]),
        sacrificed([ETALI], 'Diabolic Intent', [HELLKITE_COURSER]),
      ],
      ['Birds of Paradise', null, ETALI, null],
    );
  }
  {
    const game = board([ETALI, 'Birds of Paradise'], ['Eldritch Evolution']);
    game.library = ['Forest', 'Forest'].map((name) => C.get(name));
    check(
      'Eldritch Evolution is not cast when the library has no creature card for it to find',
      isEvolutionWorthCasting(game, C.get('Eldritch Evolution')),
      false,
    );
  }
  {
    const canPayPact = (lands: string[], pactsDue = 0) => {
      const game = board(['Lotus Petal'], [], [], lands);
      game.costsDueAtNextUpkeep = new Array(pactsDue).fill('{2}{G}{G}');
      return canPayPactsAtNextUpkeep(game);
    };
    check(
      "Summoner's Pact only when the mana that untaps pays {2}{G}{G} at our next upkeep (Lotus Petal doesn't count): 2 Forests and 2 Mountains yes; 1 Forest and 3 Mountains no; 3 lands no; a second pact needs 8",
      [
        canPayPact(['Forest', 'Forest', 'Mountain', 'Mountain']),
        canPayPact(['Forest', 'Mountain', 'Mountain', 'Mountain']),
        canPayPact(['Forest', 'Forest', 'Mountain']),
        canPayPact(['Forest', 'Forest', 'Mountain', 'Mountain'], 1),
      ],
      [true, false, false, false],
    );
  }
  {
    const game = board([BIRGI], [], [], ['Forest'], ['Forest']);
    putOnTopOfOpponentLibraries(game, [
      ['Sol Ring'],
      ['Arcane Signet'],
      ['Birds of Paradise'],
    ]);
    const redBefore = game.pool.R;
    etaliEnters(game);
    check(
      "Birgi adds {R} for each of the opponents' cards we cast",
      [game.anotherPlayersCardsCast, game.pool.R - redBefore],
      [3, 3],
    );
  }
  {
    const game = board([], [], [], undefined, ['Forest']);
    putOnTopOfOpponentLibraries(game, [
      ['Boreal Druid'],
      ['Grim Monolith'],
      ['Talisman of Creativity'],
    ]);
    etaliEnters(game);
    const kindOf = (cardName: string) =>
      game.manaSourceKind(game.findPermanent(cardName)!, true);
    check(
      "Etali casts the opponents' mana sources: Boreal Druid {C}, Grim Monolith {C}{C}{C}, Talisman of Creativity {U} or {R}",
      [
        game.anotherPlayersCardsCast,
        kindOf('Boreal Druid'),
        kindOf('Grim Monolith'),
        kindOf('Talisman of Creativity'),
      ],
      [3, 'C', 'C3', 'U/R'],
    );
    const lifeBefore = game.myLife;
    const paid = game.pay(C.Cost.parse('{U}'), false, true);
    check(
      'Talisman of Creativity deals 1 damage to us when it is tapped for mana',
      [paid, lifeBefore - game.myLife],
      [true, 1],
    );
  }
  {
    const game = board([], [], [], ['Forest'], ['Forest']);
    const arborElf = new Permanent(C.get('Arbor Elf'));
    arborElf.sick = false;
    game.putOntoBattlefield(arborElf);
    const withoutForest = board(['Arbor Elf'], [], [], ['Mountain']);
    withoutForest.battlefield.forEach((permanent) => (permanent.sick = false));
    check(
      'Arbor Elf: {G} with a Forest of ours (it untaps it), none without one',
      [
        game.manaSourceKind(arborElf),
        withoutForest.manaSourceKind(withoutForest.findPermanent('Arbor Elf')!),
      ],
      ['G', null],
    );
  }
  {
    const game = board([], [], [], undefined, ['Forest']);
    putOnTopOfOpponentLibraries(game, [
      ['Rite of Flame'],
      ['Great Oak Guardian'],
      ['Professional Face-Breaker'],
    ]);
    const mystic = new Permanent(C.get('Elvish Mystic'));
    mystic.sick = false;
    mystic.tapped = true;
    game.putOntoBattlefield(mystic);
    const redBefore = game.pool.R;
    etaliEnters(game);
    check(
      "Etali casts the opponents' Rite of Flame ({R}{R}) and Great Oak Guardian (our creatures untap, +2/+2)",
      [
        game.anotherPlayersCardsCast,
        game.pool.R - redBefore,
        mystic.tapped,
        game.power(mystic) - mystic.card.power,
      ],
      [3, 2, false, 2],
    );
    const faceBreaker = game.findPermanent('Professional Face-Breaker')!;
    creaturesDealtCombatDamageTriggers(game, [faceBreaker]);
    check(
      "Professional Face-Breaker: a Treasure when our creatures deal combat damage (the opponent's creature is ours to use)",
      game.battlefield.filter((permanent) => permanent.card.name === 'Treasure')
        .length,
      1,
    );
  }
  {
    const game = board([], [], [], undefined, ['Forest']);
    putOnTopOfOpponentLibraries(game, [
      ['Phantasmal Image', 'Boreal Druid'],
      ['Arcane Signet', 'Elvish Mystic'],
      ['Fellwar Stone', 'Birds of Paradise'],
    ]);
    const firstEtali = new Permanent(C.get(ETALI));
    firstEtali.sick = false;
    game.putOntoBattlefield(firstEtali);
    etaliEnters(game);
    check(
      "A clone cast from the exile copies Etali: its trigger runs again (a second set of the opponents' cards is cast), and the legend rule puts the clone away to its owner",
      [
        game.anotherPlayersCardsCast,
        namesOnBattlefield(game).includes('Phantasmal Image'),
        namesOnBattlefield(game).includes('Boreal Druid'),
        namesOnBattlefield(game).includes('Birds of Paradise'),
        game.graveyard.length,
      ],
      [6, false, true, true, 0],
    );
  }
  {
    const game = board(
      ['Displacer Kitten', ETERNAL_WITNESS],
      ['Desperate Ritual'],
      ['Brainstorm'],
    );
    game.castInstantOrSorcery(C.get('Desperate Ritual'));
    check(
      'Displacer Kitten: a noncreature spell blinks a creature with an enter trigger (Eternal Witness returns a card)',
      game.hand.map((card) => card.name),
      ['Brainstorm'],
    );
  }
  {
    const pod = podDeckFiles(board()).flatMap((file) =>
      C.loadDecklist(file).library.map((cardName) => C.get(cardName)),
    );
    const listed = [...SKIPPED_STOLEN_CARDS, ...STOLEN_CARDS_NEEDING_A_RULE];
    check(
      "The stolen cards' lists name the pod decks' cards (a typo would let a card through)",
      listed.filter(
        (cardName) =>
          !pod.some((card) => card.name === cardName) &&
          cardName !== 'Dryad Arbor' &&
          // (Etali's own: Blue Farm's Mnemonic Betrayal can steal it)
          cardName !== 'Geosurge',
      ),
      [],
    );
    check(
      "Every card of the pod decks has card data (an opponent's library is real cards)",
      pod.filter((card) => !card.name).length,
      0,
    );
  }

  // ---------------------------------------------------------------- Wheel of Fortune and The One Ring
  {
    const game = board([], ['Forest', 'Sol Ring']);
    game.resolve(C.get('Wheel of Fortune'));
    check(
      'Wheel of Fortune: the hand is discarded and we draw 7',
      [game.hand.length, game.graveyard.map((card) => card.name).sort()],
      [7, ['Forest', 'Sol Ring']],
    );
  }
  {
    const wheelCasts = (hand: string[]) =>
      buildCandidates(
        board([], hand, [], repeatName('Mountain', 3)),
        false,
      ).some(
        (candidate) =>
          candidate.isInstantOrSorcery && candidate.cost.manaValue === 3,
      );
    check(
      'Wheel of Fortune is cast with two other cards in hand, not three, and never throws away Food Chain',
      [
        wheelCasts(['Wheel of Fortune', 'Forest', 'Forest']),
        wheelCasts(['Wheel of Fortune', 'Forest', 'Forest', 'Forest']),
        wheelCasts(['Wheel of Fortune', 'Forest', FOOD_CHAIN]),
      ],
      [true, false, false],
    );
  }
  {
    const game = board(['The One Ring'], [], [], repeatName('Mountain', 3));
    game.hand = [];
    const ring = game.findPermanent('The One Ring')!;
    const hasRingCandidate = () =>
      buildCandidates(game, false).some(
        (candidate) => candidate.score === 90 && candidate.cost.manaValue === 0,
      );
    const offeredFirst = hasRingCandidate();
    game.activateAbility(ring, 'draw');
    const afterFirst = [ring.otherCounters, game.hand.length, ring.tapped];
    ring.tapped = false;
    game.activateAbility(ring, 'draw');
    const lifeBefore = game.myLife;
    rulesOf(ring.card)!.onUpkeep!(game, ring);
    ring.otherCounters = 4;
    check(
      'The One Ring: tap for a burden counter, draw that many (1, then 2); lose 1 life a counter each upkeep; no more draws at 4 counters',
      [
        offeredFirst,
        afterFirst,
        game.hand.length,
        lifeBefore - game.myLife,
        hasRingCandidate(),
      ],
      [true, [1, 1, true], 3, 2, false],
    );
  }

  // ---------------------------------------------------------------- Jaxis and Rionya copy Etali
  {
    const game = board([ETALI, JAXIS], ['Forest', FOOD_CHAIN]);
    // (the copy's trigger exiles our library down to a nonland card: Sol Ring, cast free)
    game.library = ['Sol Ring', ...repeatName('Forest', 20)].map((name) =>
      C.get(name),
    );
    const librariesBefore = game.opponentLibrarySizes.slice();
    const jaxisCandidate = buildCandidates(game, false).find(
      (candidate) => candidate.score === 78,
    );
    const activated = jaxisCandidate?.action() ?? false;
    check(
      'Jaxis copies Etali ({R}, discard the Forest, never Food Chain): the copy exiles from every library, the legend rule leaves one Etali, the copy dies and draws a card',
      [
        activated,
        game.opponentLibrarySizes.every(
          (size, slot) => size < librariesBefore[slot],
        ),
        namesOnBattlefield(game).filter((name) => name === ETALI).length,
        game.graveyard.map((card) => card.name),
        game.hand.length,
        game.hand.some((card) => card.name === FOOD_CHAIN),
      ],
      [true, true, 1, ['Forest'], 2, true],
    );
  }
  {
    const game = board([ETALI, JAXIS], [FOOD_CHAIN, 'Twinflame']);
    check(
      'Jaxis does not copy Etali when the hand holds only loop pieces',
      buildCandidates(game, false).some((candidate) => candidate.score === 78),
      false,
    );
  }
  {
    const game = board(['Birds of Paradise', JAXIS], ['Forest']);
    const jaxis = game.findPermanent(JAXIS)!;
    game.activateAbility(jaxis, 'copy');
    const birdsAfterCopy = namesOnBattlefield(game).filter(
      (name) => name === 'Birds of Paradise',
    ).length;
    game.runDelayedTriggersAtEndStep();
    check(
      'Jaxis copies a nonlegendary creature: a hasty token until the end step, then it is sacrificed and draws a card',
      [
        birdsAfterCopy,
        namesOnBattlefield(game).filter((name) => name === 'Birds of Paradise')
          .length,
        game.hand.length,
      ],
      [2, 1, 1],
    );
  }
  {
    const game = board([ETALI, RIONYA]);
    game.instantsAndSorceriesCastThisTurn = 2;
    const librariesBefore = game.opponentLibrarySizes.slice();
    const rionya = game.findPermanent(RIONYA)!;
    rulesOf(rionya.card)!.onBeginningOfCombat!(game, rionya);
    check(
      'Rionya at the beginning of combat, two instants cast: three copies of Etali, three more triggers (each library loses 3+), one Etali left',
      [
        game.opponentLibrarySizes.every(
          (size, slot) => librariesBefore[slot] - size >= 3,
        ),
        namesOnBattlefield(game).filter((name) => name === ETALI).length,
      ],
      [true, 1],
    );
  }
  {
    const tutorTarget = (
      battlefield: string[],
      hand: string[],
      setting = 1,
      lands?: string[],
    ) => {
      const game = board(battlefield, hand, [], lands);
      game.step = 'main1';
      game.config.tutor_etali_copiers = setting;
      game.library = [SQUEE, RIONYA, JAXIS, 'Forest'].map((name) =>
        C.get(name),
      );
      return game.tutorTarget(() => true, false)?.name;
    };
    check(
      'Tutors with Etali out: Rionya when no loop is one piece short and it can be cast now; a loop piece when it cannot; Squee when Food Chain is in hand; a loop piece with the setting off; a loop piece when Rionya is already in hand',
      [
        tutorTarget([ETALI], []),
        tutorTarget([ETALI], [], 1, []),
        tutorTarget([ETALI], [FOOD_CHAIN]),
        tutorTarget([ETALI], [], 0),
        tutorTarget([ETALI], [RIONYA]),
      ],
      [RIONYA, SQUEE, SQUEE, SQUEE, SQUEE],
    );
  }

  // ---------------------------------------------------------------- the Breach and Wheel loop (breach-wheel-loop.ts)
  {
    const breachBoard = (graveyard: string[], library: string[]) => {
      const fuel = repeatName('Lightning Bolt', 9);
      const game = board(
        [],
        ['Underworld Breach'],
        graveyard.concat(fuel),
        repeatName('Mountain', 8).concat(repeatName('Forest', 2)),
        library.concat(repeatName('Forest', 40)),
      );
      game.step = 'main1';
      return game;
    };
    // (Jeska's Will exiles the top three, then the Wheel draws seven)
    const digToFoodChain = repeatName('Mountain', 5).concat(
      'Food Chain',
      'Squee, the Immortal',
    );
    const withJeska = breachBoard(
      ['Wheel of Fortune', "Jeska's Will"],
      digToFoodChain,
    );
    const withGamble = breachBoard(
      ['Gamble', "Lion's Eye Diamond"],
      ['Wheel of Fortune'].concat(digToFoodChain),
    );
    const withoutManaPiece = breachBoard(['Wheel of Fortune'], digToFoodChain);
    check(
      "Breach, Wheel of Fortune and Jeska escaped dig to Food Chain and Squee (the loop declared); Gamble escaped finds the Wheel (Lion\'s Eye Diamond the mana piece); no Jeska or Diamond: no loop",
      [
        playBreachWheelLoop(withJeska, true) && withJeska.declaredLoop,
        playBreachWheelLoop(withGamble, true) && withGamble.declaredLoop,
        hasBreachWheelPieces(withoutManaPiece),
      ],
      ['food chain', 'food chain', false],
    );
  }

  // ---------------------------------------------------------------- Food Chain and Squee
  {
    const game = board([FOOD_CHAIN, SQUEE]);
    check(
      'Food Chain, Squee and Etali (in the command zone): the loop is there',
      hasFoodChainSqueeLoop(game),
      true,
    );
    check(
      'The loop: Etali is cast again and again, every opponent is out',
      [game.goForTheLoop(), game.areOpponentsBeaten(), game.declaredLoop],
      [true, true, 'food chain'],
    );
    check(
      'The loop can be answered only by removing Food Chain (Etali and Squee are cast again)',
      game.winAttempt(),
      { spells: [], perms: [FOOD_CHAIN], abilities: [], backup: 0 },
    );
    game.podWinStopped();
    check(
      'An answered loop: the opponents are back, no win declared',
      [game.areOpponentsBeaten(), game.winAttempt()],
      [false, null],
    );
  }
  {
    // a pod: Food Chain with Etali out and Squee in reach completes the loop and weighs as the start of the win
    const foodChainWeightSeen = (graveyardNames: string[]) => {
      const game = board(
        [ETALI],
        [FOOD_CHAIN],
        graveyardNames,
        repeatName('Forest', 3),
        undefined,
        [],
      );
      let weightSeen = 0;
      game.arena = stubTable({
        counter: (_caster: unknown, spell: C.CardDef) => {
          if (spell.name === FOOD_CHAIN) weightSeen = game.podWeight(spell);
          return false;
        },
      });
      game.develop();
      return weightSeen;
    };
    check(
      'A pod: Food Chain with Squee in the graveyard weighs 180, without Squee 80',
      [foodChainWeightSeen([SQUEE]), foodChainWeightSeen([])],
      [180, 80],
    );
  }
  {
    const game = board([SQUEE]);
    check(
      'Squee without Food Chain: no loop',
      [hasFoodChainSqueeLoop(game), game.goForTheLoop()],
      [false, false],
    );
  }
  {
    const game = board([FOOD_CHAIN]);
    check(
      'Food Chain without Squee anywhere: no loop (the mana is for creature spells and Squee is the engine)',
      hasFoodChainSqueeLoop(game),
      false,
    );
  }
  {
    const game = board([FOOD_CHAIN, SQUEE], [], [], undefined, [], []);
    check(
      'Food Chain and Squee without Etali (not in the command zone): no win, the mana only casts creatures',
      hasFoodChainSqueeLoop(game),
      false,
    );
  }
  {
    const game = board([FOOD_CHAIN], [SQUEE], [], repeatName('Mountain', 3));
    check(
      'Squee in hand and {1}{R}{R} to pay: the loop starts with him',
      hasFoodChainSqueeLoop(game),
      true,
    );
    game.goForTheLoop();
    check(
      'The loop: Squee is cast from the hand, the opponents are out',
      [game.isOnBattlefield(SQUEE), game.areOpponentsBeaten()],
      [true, true],
    );
  }
  {
    const game = board(
      [FOOD_CHAIN, 'Birds of Paradise', 'Wild Cantor'],
      [],
      [SQUEE],
      [],
    );
    check(
      "Squee in the graveyard, no mana: Food Chain's creature mana (two creatures of mana value 1) casts him",
      [hasFoodChainSqueeLoop(game), creaturesToExileForSquee(game)?.length],
      [true, 2],
    );
    game.goForTheLoop();
    check(
      'The loop: the creatures are exiled to Food Chain, Squee is cast from the graveyard',
      [
        game.isOnBattlefield(SQUEE),
        game.exile.map((card) => card.name).sort(),
        game.areOpponentsBeaten(),
      ],
      [true, ['Birds of Paradise', 'Wild Cantor'], true],
    );
  }
  {
    const game = board([FOOD_CHAIN, 'Birds of Paradise'], [], [SQUEE], []);
    check(
      'Squee in the graveyard, no mana, creature mana of 2 only: Squee costs 3, no loop',
      hasFoodChainSqueeLoop(game),
      false,
    );
  }
  {
    const game = board([FOOD_CHAIN], [], [SQUEE], repeatName('Mountain', 3));
    const casts = buildCandidates(game, false).filter(
      (candidate) => candidate.cost.manaValue === 3 && candidate.score < 200,
    ).length;
    check(
      'Squee in the graveyard may be cast from there ({1}{R}{R}): the loop is the top candidate',
      [
        hasFoodChainSqueeLoop(game),
        buildCandidates(game, false)[0].score,
        casts >= 1,
      ],
      [true, 200, true],
    );
  }

  // ---------------------------------------------------------------- the deck's own cards
  {
    const game = board([FOOD_CHAIN], [], [], undefined, [
      IMPERIAL_RECRUITER,
      SQUEE,
      'Birds of Paradise',
    ]);
    game.library = [
      'Birds of Paradise',
      SQUEE,
      FOOD_CHAIN,
      'Worldly Tutor',
    ].map((name) => C.get(name));
    game.enter(C.get(IMPERIAL_RECRUITER), 'hand');
    check(
      'Imperial Recruiter finds Squee (a creature with power 2 or less: the combo piece first)',
      game.hand.map((card) => card.name),
      [SQUEE],
    );
  }
  {
    const game = board([], ['Worldly Tutor'], [], ['Forest', 'Mountain']);
    game.library = [C.get('Birds of Paradise'), C.get(SQUEE)];
    game.castInstantOrSorcery(C.get('Worldly Tutor'));
    check(
      'Worldly Tutor puts a creature on top: Squee, the combo piece',
      game.library[0].name,
      SQUEE,
    );
  }
  {
    const game = board([], ['Gamble', 'Birds of Paradise', 'Wild Cantor']);
    game.library = [C.get(FOOD_CHAIN), C.get('Sol Ring')];
    game.castInstantOrSorcery(C.get('Gamble'));
    check(
      'Gamble fetches Food Chain, then discards a card of the hand at random (two cards left, Gamble and the discard in the graveyard)',
      [game.hand.length, game.graveyard.length],
      [2, 2],
    );
  }
  {
    const game = board([], [], [], undefined, repeatName('Forest', 5), [ETALI]);
    game.takeCard(C.get(ETALI), 'command');
    game.putCard(C.get(ETALI), 'command');
    const commandCastsBefore = game.commandCasts.length;
    game.enter(C.get(HELLKITE_COURSER), 'hand');
    const etali = game.findPermanent(ETALI);
    check(
      'Hellkite Courser: Etali enters from the command zone with haste, no cast (no commander tax)',
      [!!etali, etali?.sick, game.commandCasts.length - commandCastsBefore],
      [true, false, 0],
    );
    game.endStepTriggersOfTheGame();
    check(
      'Hellkite Courser: Etali returns to the command zone at the end step',
      [game.isOnBattlefield(ETALI), game.command.map((card) => card.name)],
      [false, [ETALI]],
    );
  }
  {
    const game = board([], ['Desperate Ritual'], [], repeatName('Mountain', 6));
    const castsEtali = buildCandidates(game, false).some(
      (candidate) => candidate.score === 96,
    );
    check(
      'Desperate Ritual with six Mountains: paid for to cast Etali (7 mana) at once',
      castsEtali,
      true,
    );
    const short = board(
      [],
      ['Desperate Ritual'],
      [],
      repeatName('Mountain', 5),
    );
    check(
      'Desperate Ritual with five Mountains: only six mana, no ritual play',
      buildCandidates(short, false).some((candidate) => candidate.score === 96),
      false,
    );
  }

  // ---------------------------------------------------------------- Dualcaster Mage and the clone spells
  {
    const game = board(['Birds of Paradise'], [DUALCASTER_MAGE, 'Twinflame']);
    check(
      'Dualcaster Mage, Twinflame, a creature and five mana: the loop is a candidate before combat, not after',
      [
        buildCandidates(game, false).some(
          (candidate) => candidate.score === 200,
        ),
        buildCandidates(game, true).some(
          (candidate) => candidate.score === 200,
        ),
      ],
      [true, false],
    );
    check(
      'The Dualcaster loop: endless hasty 2/2s, every opponent is out',
      [
        game.goForTheDualcasterLoop(),
        game.areOpponentsBeaten(),
        game.declaredLoop,
        game.isOnBattlefield(DUALCASTER_MAGE),
        game.graveyard.map((card) => card.name),
      ],
      [true, true, 'dualcaster', true, ['Twinflame']],
    );
    check(
      'The Dualcaster loop names what can be answered: Dualcaster Mage and the clone spell',
      game.winAttempt(),
      {
        spells: [DUALCASTER_MAGE, 'Twinflame'],
        perms: [DUALCASTER_MAGE],
        abilities: [DUALCASTER_MAGE],
        backup: 0,
      },
    );
  }
  {
    const noCreature = board([], [DUALCASTER_MAGE, 'Twinflame']);
    const noMana = board(
      ['Birds of Paradise'],
      [DUALCASTER_MAGE, 'Twinflame'],
      [],
      repeatName('Mountain', 3),
    );
    check(
      'No Dualcaster loop without a creature to copy first, or without the mana for both',
      [noCreature.goForTheDualcasterLoop(), noMana.goForTheDualcasterLoop()],
      [false, false],
    );
  }
  {
    const game = board(['Birds of Paradise'], ['Molten Duplication']);
    game.castInstantOrSorcery(C.get('Molten Duplication'));
    const copies = () =>
      game.battlefield.filter(
        (permanent) =>
          permanent.card.name === 'Birds of Paradise' && permanent.token,
      );
    check(
      'A clone spell makes a hasty token copy that leaves at the end step',
      [
        copies().length,
        copies().length > 0 && game.hasOwnKeyword(copies()[0], 'haste'),
      ],
      [1, true],
    );
    game.runDelayedTriggersAtEndStep();
    check(
      'The clone spell: the copy is gone at the end step',
      copies().length,
      0,
    );
  }
  {
    const game = board([], ['Twinflame'], [], undefined, []);
    game.library = repeatName('Forest', 20).map((name) => C.get(name));
    etaliEnters(game);
    const cloneOnEtali = buildCandidates(game, false).find(
      (candidate) => candidate.score === 75,
    );
    check(
      'With Etali out, a clone spell on Etali is a candidate',
      !!cloneOnEtali,
      true,
    );
    const librariesBefore = game.opponentLibrarySizes.slice();
    cloneOnEtali?.action();
    check(
      "Twinflame on Etali: the copy's enter trigger runs (every opponent exiles again), then the legend rule puts the copy away",
      [
        game.opponentLibrarySizes.every(
          (size, slot) => size < librariesBefore[slot],
        ),
        game.battlefield.filter((permanent) => permanent.card.name === ETALI)
          .length,
      ],
      [true, 1],
    );
    const waitsForDualcaster = board([], ['Twinflame'], [], undefined, []);
    waitsForDualcaster.library = repeatName('Forest', 20).map((name) =>
      C.get(name),
    );
    etaliEnters(waitsForDualcaster);
    waitsForDualcaster.library.push(C.get(DUALCASTER_MAGE));
    waitsForDualcaster.config.keep_clone_for_dualcaster = 1;
    const isCloneOnEtaliOffered = () =>
      buildCandidates(waitsForDualcaster, false).some(
        (candidate) => candidate.score === 75,
      );
    const withOneCloneSpell = isCloneOnEtaliOffered();
    waitsForDualcaster.hand.push(C.get('Heat Shimmer'));
    check(
      'keep_clone_for_dualcaster 1, Dualcaster Mage still in the library: the last clone spell waits for it, a second one may copy Etali',
      [withOneCloneSpell, isCloneOnEtaliOffered()],
      [false, true],
    );
    const keptForLoop = board([], ['Twinflame', DUALCASTER_MAGE]);
    etaliEnters(keptForLoop);
    check(
      'With Dualcaster Mage in hand, the clone spell is kept for the loop (not cast on Etali)',
      buildCandidates(keptForLoop, false).some(
        (candidate) => candidate.score === 75,
      ),
      false,
    );
  }
  {
    const game = board(
      [FOOD_CHAIN],
      ['Worldly Tutor', 'Twinflame'],
      [],
      ['Forest', 'Mountain'],
    );
    game.library = [SQUEE, DUALCASTER_MAGE].map((name) => C.get(name));
    game.castInstantOrSorcery(C.get('Worldly Tutor'));
    check(
      'A tutor with each line one piece short: Squee (Food Chain first on a tie)',
      game.library[0].name,
      SQUEE,
    );
    const dualcasterShort = board(
      [],
      ['Worldly Tutor', 'Twinflame'],
      [],
      ['Forest', 'Mountain'],
    );
    dualcasterShort.library = [SQUEE, DUALCASTER_MAGE].map((name) =>
      C.get(name),
    );
    dualcasterShort.castInstantOrSorcery(C.get('Worldly Tutor'));
    check(
      'A tutor with the Dualcaster line one piece short and Food Chain two: Dualcaster Mage',
      dualcasterShort.library[0].name,
      DUALCASTER_MAGE,
    );
  }
  // ---------------------------------------------------------------- the mulligan and the fast mana kept for Etali
  {
    const keeps = (names: string[], attempt = 0) =>
      keepsHand(
        MULLIGAN,
        attempt,
        names.map((name) => C.get(name)),
      );
    check(
      'Mulligan: two lands, Sol Ring and Mana Vault make 7 on turn 2 (Etali): keep',
      keeps([
        'Mountain',
        'Forest',
        'Sol Ring',
        'Mana Vault',
        'Fury',
        'Fury',
        'Fury',
      ]),
      true,
    );
    check(
      'Mulligan: three lands and nothing else make 2 on turn 2: mulligan; with Food Chain and Sol Ring: keep',
      [
        keeps(['Mountain', 'Forest', 'Taiga', 'Fury', 'Fury', 'Fury', 'Fury']),
        keeps([
          'Mountain',
          'Forest',
          'Taiga',
          FOOD_CHAIN,
          'Sol Ring',
          'Fury',
          'Fury',
        ]),
      ],
      [false, true],
    );
  }
  {
    const game = board(
      ['Mana Vault', 'Lotus Petal'],
      ['Arcane Signet', FOOD_CHAIN],
      [],
      [],
    );
    const manaValuesOfPlays = buildCandidates(game, false).map(
      (candidate) => candidate.cost.manaValue,
    );
    check(
      'Etali in the command zone: Mana Vault and Lotus Petal pay for Food Chain, not for Arcane Signet',
      [manaValuesOfPlays.includes(3), manaValuesOfPlays.includes(2)],
      [true, false],
    );
  }

  // ---------------------------------------------------------------- fast mana for Etali
  const etaliPlay = (game: EtaliGame) =>
    buildCandidates(game, false).find((candidate) => candidate.score === 96);
  {
    const game = board(
      [],
      ['Desperate Ritual', 'Simian Spirit Guide'],
      [],
      repeatName('Mountain', 5),
    );
    const played = etaliPlay(game)?.action();
    check(
      'Five Mountains, Desperate Ritual and Simian Spirit Guide: the guide is exiled for the seventh mana, Etali is cast',
      [played, game.isOnBattlefield(ETALI), game.exile.at(0)?.name],
      [true, true, 'Simian Spirit Guide'],
    );
  }
  {
    const game = board(
      [],
      ['Tinder Wall'],
      [],
      [...repeatName('Mountain', 5), 'Forest'],
    );
    const played = etaliPlay(game)?.action();
    check(
      'Six lands and Tinder Wall: the Wall is cast for {G} and sacrificed for {R}{R} at once, Etali is cast',
      [
        played,
        game.isOnBattlefield(ETALI),
        game.isOnBattlefield('Tinder Wall'),
      ],
      [true, true, false],
    );
  }
  {
    const game = board(
      [],
      ["Lion's Eye Diamond", 'Birds of Paradise', 'Simian Spirit Guide'],
      [],
      repeatName('Mountain', 6),
    );
    etaliPlay(game)?.action();
    check(
      "Six Mountains and Simian Spirit Guide: Etali without Lion's Eye Diamond (it would discard the hand)",
      [game.isOnBattlefield(ETALI), game.hand.map((card) => card.name)],
      [true, ["Lion's Eye Diamond", 'Birds of Paradise']],
    );
  }
  {
    const game = board(
      [],
      ["Lion's Eye Diamond", 'Birds of Paradise'],
      [],
      repeatName('Mountain', 4),
    );
    const played = etaliPlay(game)?.action();
    check(
      "Four Mountains and Lion's Eye Diamond: cast for {0}, the hand discarded for {R}{R}{R}, Etali is cast",
      [
        played,
        game.isOnBattlefield(ETALI),
        game.graveyard.map((card) => card.name).sort(),
      ],
      [true, true, ['Birds of Paradise', "Lion's Eye Diamond"]],
    );
    const holdingFoodChain = board(
      [],
      ["Lion's Eye Diamond", FOOD_CHAIN],
      [],
      repeatName('Mountain', 4),
    );
    check(
      "Lion's Eye Diamond is not used while the hand holds Food Chain",
      etaliPlay(holdingFoodChain),
      undefined,
    );
  }
  {
    const game = board(
      ["Lion's Eye Diamond", 'Mox Opal', 'Sol Ring'],
      ['Birds of Paradise'],
      [],
      repeatName('Mountain', 3),
    );
    game.findPermanent('Sol Ring')!.tapped = true;
    check(
      "Lion's Eye Diamond is not used when sacrificing it turns Mox Opal's metalcraft off and Etali can't be paid",
      etaliPlay(game),
      undefined,
    );
  }
  for (const isPaidInItsAction of [true, false]) {
    const game = board([], ['Sol Ring', 'Mox Opal']);
    game.config = { ...game.config, planner: 0 };
    let staleRuns = 0;
    // a play that throws the hand away and then fails, ahead of one that casts from that hand
    game.candidates = function (this: EtaliGame) {
      const cost = new C.Cost();
      const failingPlay = {
        score: 90,
        cost,
        isInstantOrSorcery: false,
        isPaidInItsAction,
        action: () => {
          for (const card of this.takeAllCards('hand')) this.toGraveyard(card);
          return false;
        },
      };
      const solRing = this.hand.find((card) => card.name === 'Sol Ring');
      if (!solRing) return this.hand.length ? [] : [failingPlay];
      const castSolRing = {
        score: 80,
        cost,
        isInstantOrSorcery: false,
        action: () => {
          if (!this.hand.includes(solRing)) staleRuns++;
          return this.castPermanent(solRing);
        },
      };
      return [failingPlay, castSolRing];
    };
    game.develop(false);
    check(
      isPaidInItsAction
        ? 'A play of several steps that would fail is rolled back: the hand is kept and the next play is made'
        : 'A play that fails after spending cards fizzles: no later play of the old list runs',
      [game.isOnBattlefield('Sol Ring'), game.hand.length, staleRuns],
      isPaidInItsAction ? [true, 1, 0] : [false, 0, 0],
    );
  }
  {
    const game = board(
      ['Birds of Paradise'],
      ['Eldritch Evolution', 'Twinflame'],
      [],
      repeatName('Forest', 4),
    );
    game.library = [DUALCASTER_MAGE, 'Birds of Paradise'].map((name) =>
      C.get(name),
    );
    game.castInstantOrSorcery(game.hand[0]);
    check(
      'Eldritch Evolution never fetches Dualcaster Mage (it would enter, of no use to the loop)',
      [
        game.isOnBattlefield(DUALCASTER_MAGE),
        game.isOnBattlefield('Birds of Paradise'),
      ],
      [false, true],
    );
  }
  {
    const evolution = C.get('Eldritch Evolution');
    const game = board(['Tinder Wall'], [], [], ['Forest', 'Forest']);
    game.hand = [evolution];
    check(
      "Eldritch Evolution ({1}{G}{G}) with Tinder Wall the only creature and two Forests: the Wall can't be both the mana and the sacrifice, so it can't be cast",
      [
        game.castInstantOrSorcery(evolution),
        game.isOnBattlefield('Tinder Wall'),
      ],
      [false, true],
    );
    const withBirds = board(
      ['Tinder Wall', 'Birds of Paradise'],
      [],
      [],
      ['Forest', 'Forest'],
    );
    withBirds.hand = [evolution];
    check(
      'Eldritch Evolution with Tinder Wall and Birds of Paradise: cast (the Forests and the Birds pay, the Wall, wanted least, is sacrificed)',
      [
        withBirds.castInstantOrSorcery(evolution),
        withBirds.isOnBattlefield('Birds of Paradise'),
        withBirds.isOnBattlefield('Tinder Wall'),
      ],
      [true, true, false],
    );
  }
  {
    const game = board(
      [ETALI],
      ["Jeska's Will"],
      [],
      repeatName('Mountain', 3),
    );
    check(
      "Jeska's Will with Etali out: cast for its mana and three cards",
      buildCandidates(game, false).some((candidate) => candidate.score === 80),
      true,
    );
    buildCandidates(game, false)
      .find((candidate) => candidate.score === 80)
      ?.action();
    check(
      "Jeska's Will: its three cards are on the playable exile for this turn",
      game.playableExile.map((entry) => [entry.source, entry.duration]),
      [
        ["Jeska's Will", 1],
        ["Jeska's Will", 1],
        ["Jeska's Will", 1],
      ],
    );
  }
  {
    const game = board([], ['Wild Cantor'], [], ['Mountain']);
    check(
      'Wild Cantor ({R/G}): castable with one red mana',
      game.canPay(game.effectiveCost(C.get('Wild Cantor'))),
      true,
    );
  }

  // ---------------------------------------------------------------- Birgi // Harnfel, Eternal Witness copied
  {
    const game = board([BIRGI], ['Lightning Bolt'], [], ['Mountain']);
    game.enterStep('main1');
    game.castInstantOrSorcery(C.get('Lightning Bolt'));
    game.pool.G += 1;
    const redAfterBolt = game.pool.R;
    game.enterStep('combat');
    check(
      "Birgi: a spell cast adds {R}; as the step ends only Birgi's {R} stays (the {G} is lost)",
      [redAfterBolt, game.pool.R, game.pool.G],
      [1, 1, 0],
    );
    game.pool.R = 0;
    game.enterStep('main2');
    game.pool.R += 1;
    game.enterStep('end');
    check(
      "Birgi's {R} spent: other red mana is not kept as the step ends",
      game.pool.R,
      0,
    );
  }
  {
    const faceCast = (setting: number, lands: number) => {
      const game = board([], [BIRGI], [], repeatName('Mountain', lands));
      game.config.birgi_face = setting;
      const play = buildCandidates(game, false).find(
        (candidate) => candidate.score === 60,
      );
      play?.action();
      return [BIRGI, HARNFEL].filter((name) => game.isOnBattlefield(name));
    };
    check(
      'Birgi // Harnfel: setting 2 casts Harnfel with five mana and Birgi with three; setting 0 Birgi, setting 1 Harnfel',
      [faceCast(2, 5), faceCast(2, 3), faceCast(0, 5), faceCast(1, 5)],
      [[HARNFEL], [BIRGI], [BIRGI], [HARNFEL]],
    );
  }
  {
    const game = board([HARNFEL], ['Fury', FOOD_CHAIN]);
    game.library = ['Sol Ring', 'Mountain', ...repeatName('Forest', 20)].map(
      (name) => C.get(name),
    );
    const dig = buildCandidates(game, false).find(
      (candidate) => candidate.score === 25,
    );
    dig?.action();
    const zoneNames = () =>
      game.playableExile.map((entry) => entry.card.name).sort();
    check(
      'Harnfel digs: Fury discarded (never Food Chain), the top two on the playable exile for this turn',
      [
        game.graveyard.map((card) => card.name),
        game.hand.map((card) => card.name),
        zoneNames(),
        game.playableExile.map((entry) => entry.duration),
      ],
      [['Fury'], [FOOD_CHAIN], ['Mountain', 'Sol Ring'], [1, 1]],
    );
    check(
      'Harnfel: the cards it exiled are not in hand (only Food Chain is left to discard: no dig)',
      [
        game.cardToDiscardForCost()?.name,
        buildCandidates(game, false).some(
          (candidate) => candidate.score === 25,
        ),
      ],
      [FOOD_CHAIN, false],
    );
    check(
      'Harnfel: its cards are candidates of the turn (Sol Ring cast, the Mountain played)',
      buildPlayableExileCandidates(game).length,
      2,
    );
    game.expirePlayableExileAtEndOfOurTurn();
    check(
      'Harnfel: the cards not played stay exiled at the end of the turn',
      [zoneNames(), game.exile.map((card) => card.name).sort()],
      [[], ['Mountain', 'Sol Ring']],
    );
  }
  {
    const lowLibrary = board([HARNFEL], ['Fury']);
    lowLibrary.library = repeatName('Forest', 15).map((name) => C.get(name));
    const noMana = board([HARNFEL], ['Fury'], [], []);
    noMana.landPlayed = true;
    const digs = (game: EtaliGame) =>
      buildCandidates(game, false).some((candidate) => candidate.score === 25);
    check(
      'Harnfel stops with 15 cards left in the library, and with no mana and no land drop left',
      [digs(lowLibrary), digs(noMana)],
      [false, false],
    );
  }
  {
    const game = board(
      [ETERNAL_WITNESS],
      ['Twinflame', 'Heat Shimmer'],
      [FOOD_CHAIN, 'Sol Ring'],
    );
    const cloneOnWitness = buildCandidates(game, false).find(
      (candidate) => candidate.score === 77,
    );
    cloneOnWitness?.action();
    check(
      'Food Chain in the graveyard: a clone spell copies Eternal Witness, and the copy returns Food Chain (not Sol Ring)',
      [!!cloneOnWitness, game.hand.some((card) => card.name === FOOD_CHAIN)],
      [true, true],
    );
    const nothingToReturn = board(
      [ETERNAL_WITNESS],
      ['Twinflame', 'Heat Shimmer'],
      ['Sol Ring'],
    );
    check(
      'No loop piece in the graveyard: no clone spell on Eternal Witness',
      buildCandidates(nothingToReturn, false).some(
        (candidate) => candidate.score === 77,
      ),
      false,
    );
  }
  {
    const loopWithSqueeIn = (zone: 'hand' | 'graveyard' | 'exile') => {
      const game = board([FOOD_CHAIN], [], [], []);
      // (never cast from a flip)
      putOnTopOfOpponentLibraries(
        game,
        repeatName('Force of Will', 3).map((name) => [name]),
      );
      etaliEnters(game);
      game[zone].push(C.get(SQUEE));
      return [
        game.goForTheLoop(),
        game.isOnBattlefield(SQUEE),
        game.command.some((card) => card.name === ETALI),
      ];
    };
    check(
      'Food Chain and Etali out, no mana: Etali is exiled to cast Squee from hand, graveyard or exile, and waits in the command zone',
      [
        loopWithSqueeIn('hand'),
        loopWithSqueeIn('graveyard'),
        loopWithSqueeIn('exile'),
      ],
      repeatName('', 3).map(() => [true, true, true]),
    );
  }
  {
    const flip = (cardName: string, library: string[]) => {
      const game = board([], [], [], []);
      game.library = ['Sol Ring', ...library].map((name) => C.get(name));
      putOnTopOfOpponentLibraries(game, [[cardName], [], []]);
      etaliEnters(game);
      return game;
    };
    const cardsAboveFoodChain = ['Taiga', SQUEE, 'Command Tower'];
    const pact = flip('Tainted Pact', [
      ...cardsAboveFoodChain,
      FOOD_CHAIN,
      'Stomping Ground',
    ]);
    const consultation = flip('Demonic Consultation', [
      ...repeatName('Forest', 6),
      ...cardsAboveFoodChain,
      FOOD_CHAIN,
      'Stomping Ground',
    ]);
    const namesOf = (cards: C.CardDef[]) => cards.map((card) => card.name);
    check(
      'Tainted Pact and Demonic Consultation off a flip find Food Chain; Squee, exiled on the way, can still be cast',
      [
        namesOf(pact.hand),
        namesOf(pact.library),
        namesOf(consultation.hand),
        namesOf(consultation.library),
        namesOf(consultation.exile).includes(SQUEE),
      ],
      [
        [FOOD_CHAIN],
        ['Stomping Ground'],
        [FOOD_CHAIN],
        ['Stomping Ground'],
        true,
      ],
    );
  }
  {
    const game = board([], [], [], []);
    putOnTopOfOpponentLibraries(game, [['Last Chance'], ['Final Fortune'], []]);
    etaliEnters(game);
    check(
      'Last Chance and Final Fortune off a flip are not cast: they lose the game',
      game.pendingExtraTurns.length,
      0,
    );
  }
  {
    const castFromHand = (hand: string[]) => {
      const game = board([ETALI], hand, [], undefined, undefined, []);
      return buildCandidates(game, false).length;
    };
    check(
      'Mox Diamond waits for a land to discard; a clone spell copies Etali, but with Dualcaster Mage in hand only a spare one',
      [
        castFromHand(['Mox Diamond']),
        castFromHand(['Mox Diamond', 'Forest']),
        castFromHand(['Twinflame']),
      ],
      [0, 1, 1],
    );
    const copiesEtaliWith = (cloneSpells: string[]) => {
      const game = board(
        [ETALI],
        [DUALCASTER_MAGE, ...cloneSpells],
        [],
        repeatName('Mountain', 3),
        undefined,
        [],
      );
      return buildCandidates(game, false).length;
    };
    check(
      'Dualcaster Mage in hand, no mana for the loop: one clone spell is kept, the second may copy Etali',
      [
        copiesEtaliWith(['Twinflame']),
        copiesEtaliWith(['Twinflame', 'Molten Duplication']),
      ],
      [0, 1],
    );
  }
  {
    const isLoopThereAgainst = (opponentsPermanent: string) => {
      const game = board([FOOD_CHAIN, SQUEE]);
      game.mayFaceStax = true;
      game.otherPlayersStaxPermanents = () => [
        {
          controller: board(),
          permanent: new Permanent(C.get(opponentsPermanent)),
        },
      ];
      return hasFoodChainSqueeLoop(game);
    };
    check(
      'Drannith Magistrate stops the Food Chain loop (Etali is cast from the command zone); Deafening Silence does not',
      [
        isLoopThereAgainst('Drannith Magistrate'),
        isLoopThereAgainst('Deafening Silence'),
      ],
      [false, true],
    );
  }
  return allPassed;
}
