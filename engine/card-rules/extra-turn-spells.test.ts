/**
 * Checks of the extra-turn spells (Final Fortune, Last Chance: engine/game/extra-turns.ts): the turn is taken with no
 * opponent's turn before it, a win in it counts for the turn it follows, we lose at its end step, and the AI casts
 * one only when the extra turn wins.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Deck } from '../run/runner';
import { castExtraTurnSpellIfItWins } from '../game/extra-turns';
import { playTurn } from '../game/turn';
import { Rng } from '../util/rng';
import { putOnBattlefield, TestGame } from './merged-cards.test';

/** A game of Kefka's deck (it plays Final Fortune) on an empty board: the goldfish deck has no win check. */
function newKefkaGame(allDecks: Record<string, Deck>): TestGame {
  const deck = allDecks.kefka;
  const game = new deck.Game(
    [],
    new Array(40).fill('Island'),
    new Rng(1),
    { ...deck.config },
    false,
  );
  game.mayHaveStaticEffects = true;
  return game;
}

export function runExtraTurnSpellTests(
  allDecks: Record<string, Deck>,
): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const game = newKefkaGame(allDecks);
    game.turn = 5;
    putOnBattlefield(game, 'Mountain');
    putOnBattlefield(game, 'Mountain');
    game.hand.push(C.get('Final Fortune'));
    game.castInstantOrSorcery(game.hand[0]);
    const lifeBefore = game.life.slice();
    const hasEnded = playTurn(game);
    check(
      'Final Fortune: the extra turn is turn 6 of the game but counts as turn 5; we lose at its end step',
      [hasEnded, game.died, game.turn, game.turnForResults()],
      [true, true, 6, 5],
    );
    check(
      'Final Fortune: no opponent turn comes before the extra turn (their life is the same)',
      game.life,
      lifeBefore,
    );
  }
  {
    const game = newKefkaGame(allDecks);
    game.turn = 5;
    for (const land of ['Underground Sea', 'Underground Sea', 'Mountain'])
      putOnBattlefield(game, land);
    putOnBattlefield(game, 'Mountain');
    game.hand.push(
      ...["Thassa's Oracle", 'Demonic Consultation', 'Final Fortune'].map(
        C.get,
      ),
    );
    const isCast = castExtraTurnSpellIfItWins(game, true);
    check(
      'Final Fortune: cast in our end step when the extra turn wins (Oracle and Demonic Consultation in hand, four lands)',
      [isCast, game.pendingExtraTurns],
      [true, ['Final Fortune']],
    );
  }
  {
    const game = newKefkaGame(allDecks);
    game.turn = 5;
    putOnBattlefield(game, 'Mountain');
    putOnBattlefield(game, 'Mountain');
    game.hand.push(C.get('Final Fortune'));
    game.hand.push(C.get('Last Chance'));
    check(
      'Final Fortune, Last Chance: not cast when the extra turn does not win',
      [castExtraTurnSpellIfItWins(game, false), game.hand.length],
      [false, 2],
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
    `${isGood ? 'OK ' : 'BAD'} extra-turn spells: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
