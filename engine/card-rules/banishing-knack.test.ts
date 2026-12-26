/**
 * Checks of Banishing Knack (the ability a creature gains until end of turn, with Valley Floodcaller's untap) and of
 * Chrome Mox without an imprint.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import type { Permanent } from '../game/game-types';
import { Deck } from '../run/runner';
import { BANISHING_KNACK, RETURN_NONLAND_PERMANENT } from './banishing-knack';
import { newGame, putOnBattlefield, TestGame } from './merged-cards.test';

/** Our turn, with an Island to cast Banishing Knack from hand on this creature. */
function castKnackOn(game: TestGame, creature: Permanent): void {
  putOnBattlefield(game, 'Island');
  const knack = C.get(BANISHING_KNACK);
  game.hand = [knack];
  game.castInstantOrSorceryChoosing(knack, creature);
}

export function runBanishingKnackTests(
  allDecks: Record<string, Deck>,
): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const game = newGame(allDecks);
    game.startTurn();
    const floodcaller = putOnBattlefield(game, 'Valley Floodcaller');
    putOnBattlefield(game, 'Lotus Petal');
    castKnackOn(game, floodcaller);
    const spellsBefore = game.spellsCast;
    let rounds = 0;
    while (rounds < 5) {
      const petal = game.findPermanent('Lotus Petal')!;
      if (!game.activateAbility(floodcaller, RETURN_NONLAND_PERMANENT, [petal]))
        break;
      if (!game.castPermanent(C.get('Lotus Petal'))) break;
      rounds += 1;
    }
    check(
      'Banishing Knack on Valley Floodcaller: Lotus Petal is returned and cast again and again, each cast untaps the Floodcaller',
      [rounds, game.spellsCast - spellsBefore, floodcaller.tapped],
      [5, 5, false],
    );
    const copy = game.clone();
    copy.endUntilEndOfTurnEffects();
    const petalOfTheCopy = copy.findPermanent('Lotus Petal')!;
    check(
      'the ability ends at cleanup, on a copy of the game only',
      [
        copy.activateAbility(
          copy.findPermanent('Valley Floodcaller')!,
          RETURN_NONLAND_PERMANENT,
          [petalOfTheCopy],
        ),
        game.activateAbility(floodcaller, RETURN_NONLAND_PERMANENT, [
          game.findPermanent('Lotus Petal')!,
        ]),
      ],
      [false, true],
    );
  }
  {
    const game = newGame(allDecks);
    game.startTurn();
    const floodcaller = putOnBattlefield(game, 'Valley Floodcaller');
    floodcaller.sick = true;
    const ring = putOnBattlefield(game, 'Sol Ring');
    castKnackOn(game, floodcaller);
    check(
      'a summoning-sick creature cannot use the ability',
      game.activateAbility(floodcaller, RETURN_NONLAND_PERMANENT, [ring]),
      false,
    );
    floodcaller.sick = false;
    check(
      'the ability returns no land',
      game.activateAbility(floodcaller, RETURN_NONLAND_PERMANENT, [
        game.findPermanent('Island')!,
      ]),
      false,
    );
  }
  {
    const game = newGame(allDecks);
    game.startTurn();
    game.hand = [C.get('Counterspell')];
    game.wantsToImprintOnChromeMox = () => false;
    const mox = game.enter(C.get('Chrome Mox'), 'hand')!;
    check(
      'Chrome Mox: a deck may choose not to imprint, and it then makes no mana',
      [game.hand.length, game.manaSourceKind(mox)],
      [1, null],
    );
  }

  const wrong = checks
    .map(([label, actual, expected]) => [
      label,
      JSON.stringify(actual),
      JSON.stringify(expected),
    ])
    .filter(([, actual, expected]) => actual !== expected);
  const isGood = wrong.length === 0;
  console.log(
    `${isGood ? 'OK ' : 'BAD'} Banishing Knack: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const [label, actual, expected] of wrong)
    console.log(`      ${label}: ${actual}, expected ${expected}`);
  return isGood;
}
