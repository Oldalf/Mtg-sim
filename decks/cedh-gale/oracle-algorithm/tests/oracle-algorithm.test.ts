/** Tests of the shared cEDH Gale choices, through the Oracle deck (npm run sim -- gale-oracle-algorithm --test). */
import * as C from '../../../../engine/cards/cards';
import { Permanent } from '../../../../engine/game/game-types';
import { Rng } from '../../../../engine/util/rng';
import { ORACLE_CONFIG } from '../config';
import { GALE } from '../../shared/cards';
import { COMMANDER_SCORE } from '../../shared/candidates';
import { shieldATurnAheadCandidates } from '../before-the-win';
import { takePileOfFinders } from '../finding-cards';
import { GaleOracleAlgorithmGame } from '../game';
import { keepsHand } from '../../../../engine/game/mulligan';
import { ORACLE_MULLIGAN } from '../mulligan';
import { returnSpentOracleCandidates } from '../oracle-again';
import { stubTable } from '../../../../engine/pod/stub-table';
import * as fs from 'fs';
import * as path from 'path';

function board(
  hand: string[],
  graveyard: string[] = [],
  battlefield: string[] = [],
  library = new Array(40).fill('Island') as string[],
): GaleOracleAlgorithmGame {
  const game = new GaleOracleAlgorithmGame([], library, new Rng(1), {
    ...ORACLE_CONFIG,
  });
  game.startTurn();
  game.turn = 6;
  game.mayHaveStaticEffects = true;
  for (const name of ['Underground Sea', 'Island', 'Swamp', ...battlefield]) {
    const card = C.get(name);
    const permanent = new Permanent(card, card.land);
    permanent.sick = false;
    game.putOntoBattlefield(permanent);
  }
  game.hand = hand.map((name) => C.get(name));
  game.graveyard = graveyard.map((name) => C.get(name));
  return game;
}

export function runGaleOracleAlgorithmTests(): boolean {
  let allPassed = true;
  const check = (label: string, got: unknown, expect: unknown) => {
    const good = JSON.stringify(got) === JSON.stringify(expect);
    console.log(
      `${good ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expect)}`,
    );
    if (!good) allPassed = false;
  };

  {
    const game = board([], ['Dark Ritual', 'Demonic Consultation', 'Ponder']);
    const options = game.graveyard.filter((card) => card.isInstant);
    check(
      "Gale's recast: a sorcery cast from hand recasts Dark Ritual (no Oracle, so not Consultation)",
      game.instantOrSorceryToCastFromGraveyard(C.get('Ponder'), options)?.name,
      'Dark Ritual',
    );
  }
  {
    const game = board([], ['Demonic Tutor', 'Dark Ritual']);
    const options = game.graveyard.filter((card) => card.isSorcery);
    check(
      "Gale's recast: an instant tutor from hand recasts Demonic Tutor while a piece is missing",
      game.instantOrSorceryToCastFromGraveyard(C.get('Vampiric Tutor'), options)
        ?.name,
      'Demonic Tutor',
    );
  }
  {
    const game = board([], ['Force of Will']);
    check(
      "Gale's recast: a counterspell is never recast",
      game.instantOrSorceryToCastFromGraveyard(C.get('Ponder'), game.graveyard),
      null,
    );
  }
  {
    const withRitualBinned = board(['Ponder'], ['Dark Ritual'], [GALE]);
    const withoutGale = board(['Ponder'], ['Dark Ritual']);
    check(
      'Sequencing: a sorcery in hand is worth more with Gale out and a Ritual in the graveyard',
      [
        withRitualBinned.galeRecastValueIfCast(C.get('Ponder')) > 0,
        withoutGale.galeRecastValueIfCast(C.get('Ponder')),
      ],
      [true, 0],
    );
  }
  {
    const game = board(["Thassa's Oracle", 'Demonic Consultation']);
    game.myLife = 40;
    const lines = game.candidates(false);
    check(
      'Win line: Oracle and Consultation in hand give a combo candidate scoring 100',
      lines.some((line) => line.score === 100),
      true,
    );
  }
  {
    const game = board([], [], []);
    game.command = [C.get(GALE)];
    game.turn = 1;
    check(
      'Gale is not cast on turn 1 without a counterspell in hand',
      game.candidates(false).some((line) => line.score === COMMANDER_SCORE),
      false,
    );
  }

  // ---- Cavern of Souls, the second try at the exiler (this deck's own plan)
  {
    const game = board([]);
    check(
      'Cavern of Souls names Wizard',
      game.chosenCreatureType(C.get('Cavern of Souls')),
      'Wizard',
    );
  }
  {
    const game = board([], [], ['Swamp', 'Swamp', 'Island', 'Island']);
    game.wonTheGameBy = 'Oracle';
    game.hand = [C.get('Tainted Pact')];
    game.graveyard = [C.get('Demonic Consultation')];
    game.libraryExiledForOracle = { exiler: 'Demonic Consultation', cards: [] };
    game.arena = stubTable({});
    check(
      'Second try after a countered Consultation: Tainted Pact in hand is one backup',
      game.winAttempt()?.backup,
      1,
    );
    check(
      'Answering back spends it',
      [game.podBurnCounters(['Counterspell', 'Counterspell']), game.hand],
      [['Tainted Pact'], []],
    );
  }
  // ---- finding the pieces (finding-cards.ts)
  const handNames = (game: GaleOracleAlgorithmGame) =>
    game.hand.map((card) => card.name);
  {
    const game = board([], [], [], ['Demonic Tutor', 'Island', 'Island']);
    game.scry(1);
    check(
      'Opt and Preordain keep a tutor on top while a piece is missing',
      game.library[0].name,
      'Demonic Tutor',
    );
  }
  {
    const game = board(
      [],
      [],
      [],
      [
        'Island',
        'Demonic Tutor',
        'Vampiric Tutor',
        'Imperial Seal',
        "Thassa's Oracle",
        'Demonic Consultation',
        'Tainted Pact',
      ],
    );
    const { searched, toHand } = game.intuitionPile();
    check(
      'Intuition finds three tutors, never the pieces for the graveyard',
      [searched.map((card) => card.name), toHand?.name],
      [['Demonic Tutor', 'Vampiric Tutor', 'Imperial Seal'], 'Imperial Seal'],
    );
  }
  {
    const game = board(
      ['Demonic Consultation'],
      [],
      [],
      [
        'Mystical Tutor',
        'Spellseeker',
        'Muddle the Mixture',
        'Grim Tutor',
        'Vampiric Tutor',
        'Island',
      ],
    );
    check(
      'Only Oracle missing: a pile leaves out the tutors that find spells only',
      takePileOfFinders(game, 4),
      null,
    );
  }
  {
    const game = board(
      ['Demonic Consultation'],
      [],
      [],
      ['Force of Will', 'Muddle the Mixture', "Thassa's Oracle"],
    );
    check(
      'Mystical Tutor without Oracle takes a tutor that finds it',
      game.tutorTarget((card) => card.isInstant, true)?.name,
      'Muddle the Mixture',
    );
  }
  {
    const game = board(
      ["Thassa's Oracle", 'Tainted Pact'],
      [],
      ['Swamp'],
      ['Vampiric Tutor', 'Force of Will', 'Island'],
    );
    check(
      'Both pieces held: a tutor takes a counterspell, not another tutor',
      game.tutorTarget(() => true, false)?.name,
      'Force of Will',
    );
  }
  {
    const game = board(
      ['Muddle the Mixture', 'Tainted Pact'],
      [],
      ['Island'],
      ["Thassa's Oracle", 'Island', 'Island'],
    );
    const transmute = game.candidates(false).find((line) => line.score === 85);
    transmute?.action();
    check(
      'Muddle the Mixture is transmuted for Oracle, never cast at nothing',
      [handNames(game), game.graveyard.map((card) => card.name)],
      [['Tainted Pact', "Thassa's Oracle"], ['Muddle the Mixture']],
    );
  }
  {
    const library = [
      ...new Array(12).fill('Island'),
      "Thassa's Oracle",
      'Swamp',
      'Swamp',
      'Swamp',
    ];
    const game = board(["Lim-Dûl's Vault", 'Tainted Pact'], [], [], library);
    game.myLife = 40;
    game.castInstantOrSorcery(game.hand[0]);
    check(
      "Lim-Dûl's Vault pays life until it sees the missing piece, and puts it on top",
      [game.myLife, game.library[0].name, game.library.length],
      [38, "Thassa's Oracle", 16],
    );
  }
  {
    const recastOf = (hand: string[], battlefield: string[]) => {
      const game = board(hand, ['Demonic Consultation'], battlefield);
      return game.galeRecastValue(C.get('Demonic Consultation')) > 0;
    };
    check(
      'Gale recasts Consultation with Oracle in hand and paid for, not for an Oracle whose trigger is spent',
      [
        recastOf(["Thassa's Oracle"], []),
        recastOf(["Thassa's Oracle", 'Island'], ["Thassa's Oracle"]),
        recastOf([], ["Thassa's Oracle"]),
      ],
      [true, true, false],
    );
  }
  {
    const game = board(['Island', 'Mind Stone']);
    game.landDropsUsed = 0;
    game.develop(false);
    check(
      'A land drawn after the land step is played',
      game.landsOnBattlefield().length,
      4,
    );
  }
  {
    const game = board(['Dark Ritual', 'Grim Tutor', 'Vampiric Tutor']);
    game.pool.B = 3;
    check(
      'With nothing held, mana in the pool sets no limit to our plays',
      game.podReserve(),
      0,
    );
    game.holdManaForEndStep(1);
    check(
      "Mana held for the end step does not stop a play the ritual's mana pays for",
      game.openMana() - 3 >= game.podReserve(),
      true,
    );
  }
  {
    const game = board([
      "Thassa's Oracle",
      'Tainted Pact',
      'Pact of Negation',
      'Force of Will',
      'Mental Misstep',
      'Fierce Guardianship',
      'Swan Song',
      "An Offer You Can't Refuse",
      'Dark Ritual',
    ]);
    game.discardToMaximumHandSize();
    check(
      'With three lands the cleanup keeps Dark Ritual for Tainted Pact (four mana with Oracle)',
      handNames(game).includes('Dark Ritual'),
      true,
    );
  }
  {
    const firstPlay = (hand: string[], battlefield: string[]) => {
      const game = board(hand, [], battlefield);
      game.orderedCandidates(false)[0].action();
      return game.isOnBattlefield('Vexing Bauble');
    };
    const pieces = ["Thassa's Oracle", 'Demonic Consultation'];
    check(
      'Vexing Bauble comes down just before a win we can pay for after it',
      firstPlay([...pieces, 'Vexing Bauble'], ['Watery Grave']),
      true,
    );
    const shieldsAhead = (hand: string[]) =>
      shieldATurnAheadCandidates(board(hand)).length;
    check(
      'Vexing Bauble a turn ahead of the win: with both pieces in hand and no mox it would counter',
      [
        shieldsAhead([...pieces, 'Vexing Bauble']),
        shieldsAhead([...pieces, 'Vexing Bauble', 'Mox Diamond']),
        shieldsAhead(['Opt', 'Vexing Bauble']),
      ],
      [1, 0, 0],
    );
  }
  {
    const missingWith = (hand: string[], library: string[]) =>
      board(
        hand,
        [],
        ["Thassa's Oracle"],
        library,
      ).oracleLinePiecesMissing()[0];
    check(
      "With Oracle's trigger spent, Snap is the missing piece, else Laboratory Maniac",
      [
        missingWith([], ['Snap', 'Opt']),
        missingWith([], ['Opt']),
        missingWith(['Snap'], ['Opt']),
      ],
      ['Snap', 'Laboratory Maniac', 'Demonic Consultation'],
    );
  }
  {
    const game = board(['Snap'], [], ["Thassa's Oracle"]);
    returnSpentOracleCandidates(game)[0].action();
    check(
      'Snap returns the spent Oracle to hand and untaps its lands',
      [game.hasOracle(), game.openMana()],
      [true, 3],
    );
    check(
      'Snap answers the others, but not while it waits for our spent Oracle',
      [
        !!board(['Snap']).answer(C.get('Snap')),
        !!board([], [], ["Thassa's Oracle"]).answer(C.get('Snap')),
      ],
      [true, false],
    );
    check(
      'Snap stays in hand when no Oracle is spent',
      returnSpentOracleCandidates(board(['Snap'])).length,
      0,
    );
  }
  {
    const game = board([], [], []);
    const paysWhilePlaying = (winTurn: number) => {
      game.winCommittedOnTurn = winTurn;
      return game.paysForOpponentsTrigger(1);
    };
    check(
      'Rhystic Study is paid for, but not with the mana of a winning line',
      [paysWhilePlaying(game.turn), paysWhilePlaying(0)],
      [false, true],
    );
  }
  {
    // Grim Tutor's {1} must come from Sol Ring, not from the ritual's black: Consultation and Oracle need {U}{U}{B}
    const game = board(
      ['Dark Ritual', 'Grim Tutor', 'Demonic Consultation'],
      [],
      ['Sol Ring'],
      ["Thassa's Oracle", 'Opt'],
    );
    game.battlefield = game.battlefield.filter(
      (permanent) => permanent.card.name !== 'Underground Sea',
    );
    const island = new Permanent(C.get('Island'), C.get('Island').land);
    game.putOntoBattlefield(island);
    check(
      'Dark Ritual, Grim Tutor, Consultation, Oracle with two Islands, a Swamp and Sol Ring wins',
      [game.develop(false), game.wonTheGameBy],
      [true, 'Oracle'],
    );
  }
  {
    const library = ["Thassa's Oracle", 'Island', 'Island', 'Demonic Tutor'];
    const game = board(['Vampiric Tutor', 'Tainted Pact'], [], [], library);
    game.develop(false);
    const heldOnOurTurn = [game.manaHeldForEndStep(), handNames(game)];
    const [endStepPlay] = game.opponentsEndStepCandidates();
    endStepPlay.action();
    check(
      'Vampiric Tutor waits for the end step before our turn, its mana kept',
      [heldOnOurTurn, game.library[0].name],
      [[1, ['Vampiric Tutor', 'Tainted Pact']], "Thassa's Oracle"],
    );
    game.hand.push(C.get('Demonic Tutor'));
    check(
      'With Oracle waiting on top, no tutor shuffles it away',
      game.extraCandidates().length,
      0,
    );
  }
  {
    const game = board(['Necropotence']);
    game.myLife = 35;
    const digging = game.lifeToPayForNecropotence();
    game.hand = [C.get("Thassa's Oracle"), C.get('Tainted Pact')];
    check(
      'Necropotence pays the life we can spare for a missing piece, else up to seven cards',
      [digging, game.lifeToPayForNecropotence()],
      [23, 5],
    );
  }
  {
    const game = board(["Night's Whisper", 'Ponder']);
    check(
      'Rhystic Study is not paid for when that stops a play',
      game.paysForOpponentsTrigger(2),
      false,
    );
  }
  {
    const game = board(['Demonic Tutor', 'Spellseeker', 'Force of Will']);
    const worst = game.hand.reduce((least, card) =>
      game.discardValue(card) < game.discardValue(least) ? card : least,
    );
    check(
      'Force of Will is discarded or imprinted before a tutor, Demonic Tutor last',
      [
        worst.name,
        game.discardValue(game.hand[0]) > game.discardValue(game.hand[1]),
      ],
      ['Force of Will', true],
    );
  }
  {
    const bestPlay = (battlefield: string[]) => {
      const game = board(
        ["Thassa's Oracle", 'Demonic Consultation', 'Duress'],
        [],
        battlefield,
      );
      const [best] = game
        .candidates(false)
        .filter((play) => game.canPay(play.cost, true))
        .sort((first, second) => second.score - first.score);
      best.action();
      return game.wonTheGameBy ?? game.graveyard[0].name;
    };
    check(
      'Duress goes before the win when both can be paid for, else we just win',
      [bestPlay(['Swamp']), bestPlay([])],
      ['Duress', 'Oracle'],
    );
  }
  {
    const game = board(
      ['Ad Nauseam'],
      [],
      ['Swamp', 'Island'],
      new Array(60).fill('Dark Petition') as string[],
    );
    game.myLife = 40;
    game.develop(false);
    const manaHeld = game.manaHeldForEndStep();
    game.opponentsEndStepCandidates()[0].action();
    check(
      'Ad Nauseam with five mana waits for the end step, and stops before the next card could kill us',
      [manaHeld, game.myLife, game.hand.length],
      [5, 5, 7],
    );
  }
  {
    const isKept = (hand: string[]) =>
      keepsHand(
        ORACLE_MULLIGAN,
        0,
        hand.map((name) => C.get(name)),
      );
    const lands = ['Island', 'Swamp', 'Underground Sea'];
    check(
      'Mulligan: a seven needs a piece of the win or a way to find one',
      [
        isKept([...lands, 'Force of Will', 'Swan Song', 'Snap', 'Sol Ring']),
        isKept([...lands, 'Force of Will', 'Swan Song', 'Snap', 'Grim Tutor']),
      ],
      [false, true],
    );
  }
  {
    const library = ['Force of Will', 'Island', 'Command Tower', 'Opt'];
    const game = board(["Thassa's Oracle", 'Tainted Pact'], [], [], library);
    const withoutLand = game.tutorTarget(() => true, false)?.name;
    game.hand.push(C.get('Flooded Strand'));
    check(
      'Both pieces but one mana short: a tutor takes a land, unless we hold one',
      [withoutLand, game.tutorTarget(() => true, false)?.name],
      ['Island', 'Force of Will'],
    );
  }
  {
    const game = board([], [], ['Necropotence']);
    const drawn = [
      'Opt',
      'Snap',
      'Island',
      'Pact of Negation',
      'Vampiric Tutor',
      'Demonic Tutor',
      'Sol Ring',
      'Dark Ritual',
      "Thassa's Oracle",
      'Choked Estuary',
      'Baral, Chief of Compliance',
      'Ponder',
    ];
    game.hand = drawn.map((name) => C.get(name));
    game.discardToMaximumHandSize();
    check(
      'The cleanup keeps the hand that wins next turn: Oracle, a tutor to hand, a land, mana, Pact',
      [
        "Thassa's Oracle",
        'Demonic Tutor',
        'Island',
        'Dark Ritual',
        'Pact of Negation',
      ].every((name) => handNames(game).includes(name)),
      true,
    );
  }
  {
    const castsMox = (hand: string[]) =>
      board([...hand, 'Chrome Mox'])
        .candidates(false)
        .some((play) => play.score === 90);
    check(
      "Chrome Mox is not cast to imprint Thassa's Oracle, but for Ponder it is",
      [castsMox(["Thassa's Oracle"]), castsMox(["Thassa's Oracle", 'Ponder'])],
      [false, true],
    );
  }
  {
    const decklist = fs.readFileSync(
      path.join(
        C.ROOT,
        'decks',
        'cedh-gale',
        'oracle-algorithm',
        'decklist.txt',
      ),
      'utf8',
    );
    const counts = new Map<string, number>();
    const mainDeck = decklist.split('Maybeboard')[0];
    for (const line of mainDeck.split('\n')) {
      const match = line.match(/^(\d+)x (.+?)( \(|$)/);
      if (match)
        counts.set(match[2].trim(), (counts.get(match[2].trim()) ?? 0) + 1);
    }
    const repeated = [...counts].filter(([, count]) => count > 1);
    const game = board([], [], [], [...counts.keys()]);
    game.hand = [C.get('Tainted Pact')];
    game.castInstantOrSorcery(game.hand[0]);
    check(
      'Tainted Pact: no name repeats in the deck (four differently named basics), so the whole library is exiled',
      [repeated.length, game.library.length],
      [0, 0],
    );
  }
  return allPassed;
}
