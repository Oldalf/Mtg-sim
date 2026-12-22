/** Tests of the shared cEDH Gale choices, through the Oracle / Algorithm deck (npm run sim -- gale-oracle-algorithm --test). */
import * as C from '../../../../engine/cards/cards';
import { Permanent } from '../../../../engine/game/game-types';
import { Rng } from '../../../../engine/util/rng';
import { GALE_CONFIG } from '../../shared/config';
import { GALE } from '../../shared/cards';
import { COMMANDER_SCORE } from '../../shared/candidates';
import { GaleOracleAlgorithmGame } from '../game';
import { xToPoisonEveryOpponent } from '../poison-plan';
import { EXPANSION_ALGORITHM } from '../cards';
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
    ...GALE_CONFIG,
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

  // ---- Cavern of Souls, the poison backup, the second try at the exiler (this deck's own plan)
  {
    const game = board([]);
    check(
      'Cavern of Souls names Wizard',
      game.chosenCreatureType(C.get('Cavern of Souls')),
      'Wizard',
    );
  }
  {
    const game = board([], [], [], []);
    check(
      'Poison plan: no opponent has a counter yet, so no X',
      xToPoisonEveryOpponent(game),
      null,
    );
    game.poison = game.poison.map(() => 2);
    check(
      'Poison plan: Prologue cast and recast (2 poison each) needs X = 8',
      xToPoisonEveryOpponent(game),
      8,
    );
  }
  {
    // 1 poison each: X = 9, so 11 mana; 11 lands win, 10 do not
    const poisonLine = (lands: number) => {
      const game = board(
        [EXPANSION_ALGORITHM],
        [],
        new Array(lands - 3).fill('Island'),
      );
      game.poison = game.poison.map(() => 1);
      const line = game.candidates(false).find((one) => one.score === 100);
      if (!line || !game.canPay(line.cost, true)) return null;
      return [
        line.action(),
        game.areOpponentsBeaten(),
        game.winAttempt()?.spells,
      ];
    };
    check('Expansion Algorithm with 11 mana (X = 9) wins', poisonLine(11), [
      true,
      true,
      [EXPANSION_ALGORITHM],
    ]);
    check(
      'Expansion Algorithm with 10 mana is not offered as a win',
      poisonLine(10),
      null,
    );
  }
  {
    const game = board([]);
    game.graveyard = [C.get('Demonic Consultation')];
    check(
      'Gale does not recast anything for the lethal Algorithm',
      game.instantOrSorceryToCastFromGraveyard(
        C.get(EXPANSION_ALGORITHM),
        game.graveyard,
      ),
      null,
    );
  }
  {
    const game = board([], [], ['Swamp', 'Swamp', 'Island', 'Island']);
    game.wonTheGameBy = 'Oracle';
    game.hand = [C.get('Snapcaster Mage'), C.get('Tainted Pact')];
    game.graveyard = [C.get('Demonic Consultation')];
    game.libraryExiledForOracle = { exiler: 'Demonic Consultation', cards: [] };
    game.arena = stubTable({});
    const spareIsFirst = game.exilerRetries().map((retry) => retry.name);
    const backup = game.winAttempt();
    check(
      'Second tries after a countered Consultation: Tainted Pact in hand, then Snapcaster Mage',
      spareIsFirst,
      ['Tainted Pact', 'Snapcaster Mage'],
    );
    check('Each affordable retry is one backup', backup?.backup, 2);
    const spent = game.podBurnCounters(['Counterspell', 'Counterspell']);
    check(
      'Answering back spends them: Pact, then Snapcaster Mage with flashback on Consultation',
      [spent, game.graveyard.map((card) => card.name), game.exile.length],
      [['Tainted Pact', 'Snapcaster Mage'], ['Tainted Pact'], 1],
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
