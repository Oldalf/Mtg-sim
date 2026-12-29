/**
 * Checks on a hand-built table of the answers that are no counterspells (pod-line-stoppers.ts: Silence, Ranger-Captain
 * of Eos, Endurance, a Silence in the leader's upkeep), of Lavinia, of a free Mindbreak Trap, and of the colours
 * Exotic Orchard and Fellwar Stone make. Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Game } from '../game/game';
import { Permanent } from '../game/game-types';
import { Deck } from '../run/runner';
import { playTurn, podSpec, seatPlayers } from './pod';
import { silenceTheLeaderInUpkeep } from './pod-line-stoppers';
import { PodTable } from './pod-table';
import { answerWin } from './pod-win-answers';

const KEFKA = 0;

function putOnBattlefield(game: Game<unknown>, cardName: string): Permanent {
  const card = C.get(cardName);
  const permanent = new Permanent(card, card.land);
  permanent.sick = false;
  game.putOntoBattlefield(permanent);
  return permanent;
}

/** Kefka's turn, every hand and battlefield empty. */
function emptyTable(allDecks: Record<string, Deck>): PodTable {
  const spec = podSpec(allDecks, ['kefka', 'brigid', 'sisay'], 17, {});
  const table = seatPlayers(allDecks, spec, 1, false);
  for (const game of table.games) {
    game.hand = [];
    game.battlefield = [];
    game.mayFaceStax = true;
  }
  table.startTurnLog(KEFKA);
  table.refreshView(KEFKA);
  return table;
}

/** Kefka cast Thassa's Oracle, then Demonic Consultation in response to her trigger: the library is gone. */
function tableWithOracleWin(allDecks: Record<string, Deck>): PodTable {
  const table = emptyTable(allDecks);
  const kefka = table.games[KEFKA];
  for (const landName of ['Island', 'Swamp', 'Swamp'])
    putOnBattlefield(kefka, landName);
  putOnBattlefield(kefka, "Thassa's Oracle");
  kefka.weCastSpell(C.get("Thassa's Oracle"));
  kefka.weCastSpell(C.get('Demonic Consultation'));
  kefka.graveyard = ['Demonic Consultation', 'Ponder', 'Duress', 'Island'].map(
    (name) => C.get(name),
  );
  kefka.saveOpponentsBeforeWin();
  const oracleDeck = kefka as Game<unknown> & {
    libraryExiledForOracle: { exiler: string; cards: C.CardDef[] };
  };
  oracleDeck.libraryExiledForOracle = {
    exiler: 'Demonic Consultation',
    cards: kefka.library.slice(),
  };
  kefka.exile.push(...kefka.library.splice(0));
  kefka.winTheGame('Oracle');
  return table;
}

export function runLineStopperTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);
  const handNames = (game: Game<unknown>) => game.hand.map((card) => card.name);

  {
    const table = tableWithOracleWin(allDecks);
    const kefka = table.games[KEFKA];
    check('no answer: Oracle wins', answerWin(table, kefka), false);
  }
  {
    const table = tableWithOracleWin(allDecks);
    const [kefka, brigid] = table.games;
    const librarySize = kefka.exile.length;
    putOnBattlefield(brigid, 'Plains');
    brigid.hand = [C.get('Silence')];
    check(
      'Silence with Oracle on the stack: Consultation stays in hand, the library too, and Kefka casts no more',
      [
        answerWin(table, kefka),
        handNames(kefka),
        kefka.library.length,
        kefka.canCastSpells(),
        kefka.wonTheGameBy,
      ],
      [true, ['Demonic Consultation'], librarySize, false, null],
    );
  }
  {
    const table = tableWithOracleWin(allDecks);
    const [kefka, , sisay] = table.games;
    putOnBattlefield(sisay, 'Ranger-Captain of Eos');
    check(
      'Ranger-Captain of Eos is sacrificed to stop it; creature spells may still be cast',
      [
        answerWin(table, kefka),
        sisay.battlefield.length,
        kefka.isSpellAllowedByStax(C.get('Ponder'), new C.Cost(1), true),
        kefka.isSpellAllowedByStax(C.get('Spellseeker'), new C.Cost(3), true),
      ],
      [true, 0, false, true],
    );
  }
  {
    const table = tableWithOracleWin(allDecks);
    const [kefka, brigid] = table.games;
    brigid.hand = [C.get('Endurance'), C.get('Birds of Paradise')];
    check(
      "Endurance, evoked: the graveyard is Kefka's library and Oracle finds too many cards",
      [
        answerWin(table, kefka),
        kefka.library.length,
        kefka.graveyard.length,
        brigid.hand.length,
      ],
      [true, 4, 0, 0],
    );
  }
  {
    const table = tableWithOracleWin(allDecks);
    const [kefka, brigid] = table.games;
    for (let forest = 0; forest < 3; forest++)
      putOnBattlefield(brigid, 'Forest');
    brigid.hand = [C.get('Endurance')];
    check(
      'Endurance for its mana stays on the battlefield',
      [
        answerWin(table, kefka),
        brigid.findPermanent('Endurance') !== null,
        brigid.graveyard.length,
      ],
      [true, true, 0],
    );
  }
  {
    const table = tableWithOracleWin(allDecks);
    const [kefka, , sisay] = table.games;
    sisay.hand = [C.get('Mindbreak Trap')];
    check(
      'Mindbreak Trap after two spells costs its mana',
      answerWin(table, kefka),
      false,
    );
  }
  {
    const table = tableWithOracleWin(allDecks);
    const [kefka, , sisay] = table.games;
    kefka.weCastSpell(C.get('Ponder'));
    sisay.hand = [C.get('Mindbreak Trap')];
    check(
      'Mindbreak Trap after three spells is free',
      answerWin(table, kefka),
      true,
    );
  }
  {
    const table = emptyTable(allDecks);
    const [kefka, brigid, sisay] = table.games;
    putOnBattlefield(sisay, 'Lavinia, Azorius Renegade');
    putOnBattlefield(kefka, 'Island');
    const mayCast = (game: Game<unknown>, name: string, manaSpent: number) =>
      game.isSpellAllowedByStax(C.get(name), new C.Cost(manaSpent), true);
    check(
      'Lavinia: with one land no two-mana noncreature spell, no free spell, but a creature; Sisay is free of her',
      [
        mayCast(kefka, 'Ponder', 1),
        mayCast(kefka, 'Demonic Tutor', 2),
        mayCast(kefka, 'Force of Will', 0),
        mayCast(kefka, 'Lotus Petal', 0),
        mayCast(kefka, 'Spellseeker', 3),
        mayCast(brigid, 'Sol Ring', 1),
        mayCast(sisay, 'Force of Will', 0),
      ],
      [true, false, false, false, true, false, true],
    );
  }
  {
    const table = emptyTable(allDecks);
    const [kefka, brigid] = table.games;
    putOnBattlefield(brigid, 'Plains');
    brigid.hand = [C.get('Silence')];
    table.threats.splice(0, 3, 20, 15, 10);
    silenceTheLeaderInUpkeep(table, KEFKA);
    const isKeptAgainstANarrowLead = brigid.hand.length === 1;
    table.threats.splice(0, 3, 40, 15, 10);
    silenceTheLeaderInUpkeep(table, KEFKA);
    kefka.turn += 1;
    check(
      "Silence in the leader's upkeep, only when it is far ahead",
      [isKeptAgainstANarrowLead, brigid.hand.length, kefka.canCastSpells()],
      [true, 0, false],
    );
  }
  {
    const table = emptyTable(allDecks);
    const [kefka, brigid, sisay] = table.games;
    const orchard = putOnBattlefield(kefka, 'Exotic Orchard');
    const stone = putOnBattlefield(kefka, 'Fellwar Stone');
    const kinds = () => [
      kefka.manaSourceKind(orchard),
      kefka.manaSourceKind(stone),
    ];
    const withoutLands = kinds();
    putOnBattlefield(brigid, 'Plains');
    const withPlains = kinds();
    putOnBattlefield(sisay, 'Tropical Island');
    const withBlue = kinds();
    putOnBattlefield(sisay, 'City of Brass');
    check(
      'Exotic Orchard and Fellwar Stone (Kefka is blue, black and red): nothing, {C}, {U}, any colour',
      [withoutLands, withPlains, withBlue, kinds()],
      [
        [null, null],
        ['C', 'C'],
        ['U', 'U'],
        ['A', 'A'],
      ],
    );
  }

  {
    const table = emptyTable(allDecks);
    const opponents = [table.games[1], table.games[2]];
    const librarySizes = () => opponents.map((game) => game.library.length);
    const before = librarySizes();
    // (two turns: the libraries are only counted from the second on)
    playTurn(table, KEFKA);
    playTurn(table, KEFKA);
    check('turns without plays mill no opponent', librarySizes(), before);
  }

  const wrong = checks.filter(
    ([, actual, expected]) =>
      JSON.stringify(actual) !== JSON.stringify(expected),
  );
  const isGood = wrong.length === 0;
  console.log(
    `${isGood ? 'OK ' : 'BAD'} line stoppers, Lavinia, Mindbreak Trap and Exotic Orchard: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const [label, actual, expected] of wrong)
    console.log(
      `      ${label}: ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`,
    );
  return isGood;
}
