/**
 * Checks of the protection a deck casts before going for the win (Silence, Orim's Chant, Autumn's Veil), on a hand-built
 * table: Codie's finisher is counterspelled unless protection stops the answers. Run: npm run pod -- --test
 */
import { hasSplitSecond, rulesOf } from '../card-rules/card-rules';
import * as C from '../cards/cards';
import { Game } from '../game/game';
import { Permanent } from '../game/game-types';
import { Deck } from '../run/runner';
import { podSpec, seatPlayers } from './pod';
import { PodTable } from './pod-table';
import { answerWin, counterSpell } from './pod-win-answers';

const CODIE_SEAT = 0;
const GALE_SEAT = 2;

function putOnBattlefield(game: Game<unknown>, cardName: string): Permanent {
  const card = C.get(cardName);
  const permanent = new Permanent(card, card.land);
  permanent.sick = false;
  game.putOntoBattlefield(permanent);
  return permanent;
}

/** Codie has just found a kill with Exsanguinate and holds `protection`; Gale holds a counterspell with mana for it. */
function tableWithWinAttempt(
  allDecks: Record<string, Deck>,
  protection: string[],
  galeHand: string[],
): PodTable {
  const spec = podSpec(allDecks, ['codie', 'meren', 'gale', 'mike'], 17, {});
  const table = seatPlayers(allDecks, spec, 1, false);
  table.startTurnLog(CODIE_SEAT);
  table.refreshView(CODIE_SEAT);
  const codie = table.games[CODIE_SEAT];
  codie.battlefield = [];
  for (const landName of ['Swamp', 'Swamp', 'Swamp', 'Plains', 'Forest'])
    putOnBattlefield(codie, landName);
  codie.hand = ['Exsanguinate', ...protection].map((name) => C.get(name));
  codie.lastKillLine = ['cast Exsanguinate X=1 (3 mana)'];
  const gale = table.games[GALE_SEAT];
  gale.battlefield = [];
  for (let island = 0; island < 3; island++) putOnBattlefield(gale, 'Island');
  gale.hand = galeHand.map((name) => C.get(name));
  return table;
}

export function runProtectionTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);
  const wasStopped = (protection: string[], galeHand: string[]) => {
    const table = tableWithWinAttempt(allDecks, protection, galeHand);
    return answerWin(table, table.games[CODIE_SEAT]);
  };

  check(
    "Codie's Exsanguinate is countered by Gale's Counterspell",
    wasStopped([], ['Counterspell']),
    true,
  );
  check(
    'With no other answer Gale casts Pact of Negation, also when it cannot be paid for next turn',
    wasStopped([], ['Pact of Negation']),
    true,
  );
  const isOracleCountered = (galeHand: string[]) => {
    const table = tableWithWinAttempt(allDecks, [], galeHand);
    putOnBattlefield(table.games[GALE_SEAT], 'Mountain');
    return counterSpell(
      table,
      table.games[CODIE_SEAT],
      C.get("Thassa's Oracle"),
    );
  };
  check(
    "Red Elemental Blast counters Thassa's Oracle as she is cast; one Counterspell waits for the spell that wins",
    [
      isOracleCountered(['Red Elemental Blast']),
      isOracleCountered(['Counterspell']),
    ],
    [true, false],
  );
  check(
    'Silence: no one can cast spells, the win stands',
    wasStopped(['Silence'], ['Counterspell']),
    false,
  );
  check(
    "Orim's Chant stops the one opponent with the counterspell",
    wasStopped(["Orim's Chant"], ['Counterspell']),
    false,
  );
  check(
    "Autumn's Veil: a blue counterspell can't stop it",
    wasStopped(["Autumn's Veil"], ['Counterspell']),
    false,
  );
  {
    const table = tableWithWinAttempt(allDecks, ['Silence'], []);
    const attempt = table.games[CODIE_SEAT].winAttempt();
    check(
      "Codie's win attempt names the finisher and the protection it can still pay for",
      [attempt?.spells, attempt?.protect],
      [['Exsanguinate'], 'Silence'],
    );
  }
  {
    const table = tableWithWinAttempt(allDecks, ['Silence'], []);
    for (const permanent of table.games[CODIE_SEAT].battlefield)
      permanent.tapped = true;
    check(
      "no mana for Silence: Codie's win attempt names no protection",
      table.games[CODIE_SEAT].winAttempt()?.protect,
      undefined,
    );
  }

  // a win that took the opponents' life in the winner's game before the others answer (podPre, as Etali's loops):
  // the real players lose that life only if the win stands
  const lifeAfterDeclaredWin = (galeHand: string[]) => {
    const table = tableWithWinAttempt(allDecks, [], galeHand);
    const codie = table.games[CODIE_SEAT];
    codie.podPre = [
      codie.life.slice(),
      codie.opponentLibrarySizes.slice(),
      codie.poison.slice(),
    ];
    codie.life = codie.life.map(() => 0);
    codie.arena!.answerWin(codie);
    table.applyChangesFrom(CODIE_SEAT);
    return table.games[GALE_SEAT].myLife;
  };
  check(
    "a declared win stopped by Gale's Counterspell: Gale keeps its life",
    lifeAfterDeclaredWin(['Counterspell']),
    40,
  );
  check('... and with no answer the win takes it', lifeAfterDeclaredWin([]), 0);

  // cards we cast (a stolen Silence is cast the same way): the state is the caster's, set before the win attempt
  const castBeforeTheWin = (spellName: string, galeHand: string[]) => {
    const table = tableWithWinAttempt(allDecks, [], galeHand);
    const codie = table.games[CODIE_SEAT];
    const spell = C.get(spellName);
    rulesOf(spell)?.resolve?.(codie, spell, {
      fromGraveyard: false,
      mode: null,
    });
    return {
      table,
      isStopped: answerWin(table, codie),
      gale: table.games[GALE_SEAT],
    };
  };
  check(
    'Silence cast earlier in the turn: the win stands, Gale is not locked',
    [
      castBeforeTheWin('Silence', ['Counterspell']).isStopped,
      castBeforeTheWin('Silence', []).gale.areOpponentsLockedOutOfSpells(),
    ],
    [false, false],
  );
  check(
    "Orim's Chant cast earlier: the opponent with the counterspell is stopped",
    castBeforeTheWin("Orim's Chant", ['Counterspell']).isStopped,
    false,
  );
  check(
    'Veil of Summer cast earlier: a blue counterspell is no answer',
    castBeforeTheWin('Veil of Summer', ['Counterspell']).isStopped,
    false,
  );
  for (const creatureName of [
    'Grand Abolisher',
    'Voice of Victory',
    'Jennifer Walters',
  ]) {
    const table = tableWithWinAttempt(allDecks, [], ['Counterspell']);
    putOnBattlefield(table.games[CODIE_SEAT], creatureName);
    check(
      `${creatureName} out: the others can't answer the win`,
      answerWin(table, table.games[CODIE_SEAT]),
      false,
    );
  }

  {
    // split second: Samut, Tyrant of Naktamun gives Codie's sorcery split second, Legolas's Quick Reflexes has it
    const withSamut = (hasSamut: boolean) => {
      const table = tableWithWinAttempt(allDecks, [], ['Counterspell']);
      const codie = table.games[CODIE_SEAT];
      if (hasSamut) putOnBattlefield(codie, 'Samut, Tyrant of Naktamun');
      return { table, codie };
    };
    const counteredAtCast = (hasSamut: boolean) => {
      const { table, codie } = withSamut(hasSamut);
      // Gale counters any spell
      table.settings.counterAtWeight = 0;
      table.settings.counterAnyWeight = 0;
      return codie.podCounters(C.get('Exsanguinate'));
    };
    const { table, codie } = withSamut(true);
    check(
      "split second: Samut's sorcery can't be countered (cast or win), a creature spell can, Legolas's Quick Reflexes has it",
      [
        counteredAtCast(false),
        counteredAtCast(true),
        answerWin(table, codie),
        hasSplitSecond(codie, C.get("Thassa's Oracle")),
        hasSplitSecond(
          withSamut(false).codie,
          C.get("Legolas's Quick Reflexes"),
        ),
      ],
      [true, false, false, false, true],
    );
  }

  {
    // protection also stops the counterspell when a spell is cast (Gale counters any spell, Codie casts Exsanguinate)
    const counteredAfter = (protection: string | null) => {
      const table = tableWithWinAttempt(allDecks, [], ['Counterspell']);
      table.settings.counterAtWeight = 0;
      table.settings.counterAnyWeight = 0;
      const codie = table.games[CODIE_SEAT];
      if (protection === 'Grand Abolisher') putOnBattlefield(codie, protection);
      else if (protection) {
        const spell = C.get(protection);
        rulesOf(spell)?.resolve?.(codie, spell, {
          fromGraveyard: false,
          mode: null,
        });
      }
      return codie.podCounters(C.get('Exsanguinate'));
    };
    check(
      "countered at the cast: with nothing, Silence, Grand Abolisher, Veil of Summer, Orim's Chant (Gale holds the counterspell)",
      [
        counteredAfter(null),
        counteredAfter('Silence'),
        counteredAfter('Grand Abolisher'),
        counteredAfter('Veil of Summer'),
        counteredAfter("Orim's Chant"),
      ],
      [true, false, false, false, false],
    );
    // Ranger-Captain of Eos sacrificed: no counterspell at the cast or at the win
    const table = tableWithWinAttempt(allDecks, [], ['Counterspell']);
    table.settings.counterAtWeight = 0;
    table.settings.counterAnyWeight = 0;
    const codie = table.games[CODIE_SEAT];
    const captain = putOnBattlefield(codie, 'Ranger-Captain of Eos');
    codie.activateAbility(captain, 'lock noncreature spells');
    check(
      'Ranger-Captain of Eos sacrificed: gone, no counter at the cast, the win stands',
      [
        codie.isOnBattlefield('Ranger-Captain of Eos'),
        codie.podCounters(C.get('Exsanguinate')),
        answerWin(table, codie),
      ],
      [false, false, false],
    );
  }

  {
    // removal on our creature: Giver of Runes taps to protect it (once), then Legolas's Quick Reflexes from hand
    const table = tableWithWinAttempt(allDecks, [], []);
    const codie = table.games[CODIE_SEAT];
    const giver = putOnBattlefield(codie, 'Giver of Runes');
    const elves = putOnBattlefield(codie, 'Llanowar Elves');
    codie.hand = [C.get("Legolas's Quick Reflexes")];
    check(
      "shields from removal: Giver of Runes, then Legolas's Quick Reflexes ({G}), then none",
      [
        codie.podShield(elves),
        codie.podShield(elves),
        codie.podShield(elves),
        codie.podShield(giver),
      ],
      ['Giver of Runes', "Legolas's Quick Reflexes", null, null],
    );
  }

  {
    // the win was played out before the others answered: a countered Walking Ballista never resolved
    const table = tableWithWinAttempt(allDecks, [], []);
    const codie = table.games[CODIE_SEAT];
    putOnBattlefield(codie, 'Walking Ballista');
    codie.podLose('Walking Ballista', 'countered');
    check(
      "a win attempt's countered spell leaves the battlefield for the graveyard (Walking Ballista)",
      [
        codie.isOnBattlefield('Walking Ballista'),
        codie.graveyard.map((card) => card.name),
      ],
      [false, ['Walking Ballista']],
    );
  }
  const wrong = checks
    .map(([label, actual, expected]) => [
      label,
      JSON.stringify(actual),
      JSON.stringify(expected),
    ])
    .filter(([, actual, expected]) => actual !== expected)
    .map(
      ([label, actual, expected]) =>
        `${label}: ${actual}, expected ${expected}`,
    );
  const isGood = wrong.length === 0;
  console.log(
    `${isGood ? 'OK ' : 'BAD'} protection before a win: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
