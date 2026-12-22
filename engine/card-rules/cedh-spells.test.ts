/**
 * Checks of the cEDH spells of the Gale decks: Thoughtseize, Duress, Timetwister, Gush, Grim Tutor, Final Parting,
 * Careful Study, Thought Scour, Shallow Grave, Dance of the Dead, Copy Enchantment and Snap's creature, and their
 * answers (Misdirection, Miscalculation, Force of Despair, Snuff Out's life).
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { ANSWERS } from '../game/answers';
import { castWithOtherCost } from '../game/alternative-casts';
import { Deck } from '../run/runner';
import { podSpec, seatPlayers } from '../pod/pod';
import type { PodTable } from '../pod/pod-table';
import { newGame, putOnBattlefield } from './merged-cards.test';

const US = 1;
const OPPONENT = 2;
const STARTING_HAND = ['Sol Ring', 'Island', 'Swamp'].map((name) =>
  C.get(name),
);

function newTable(allDecks: Record<string, Deck>): PodTable {
  const spec = podSpec(allDecks, ['mike', 'meren', 'gale', 'aesi'], 17, {
    pod_answers: false,
  });
  const table = seatPlayers(allDecks, spec, 1, false);
  table.startTurnLog(US);
  table.refreshView(US);
  return table;
}

const names = (cards: C.CardDef[]) => cards.map((card) => card.name);

export function runCedhSpellTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const game = newGame(allDecks);
    const lifeBefore = game.myLife;
    game.resolve(C.get('Thoughtseize'), false, null);
    const afterThoughtseize = lifeBefore - game.myLife;
    game.resolve(C.get('Duress'), false, null);
    check(
      'Thoughtseize and Duress (goldfish): no hand to take from; only Thoughtseize costs 2 life',
      [afterThoughtseize, lifeBefore - game.myLife],
      [2, 2],
    );
  }

  {
    const table = newTable(allDecks);
    const us = table.games[US];
    const opponentHands = (cards: string[]) => {
      for (const slot of [0, 2, 3]) table.games[slot].hand = cards.map(C.get);
    };
    opponentHands(['Island', 'Sol Ring', 'Mana Drain', 'Eternal Witness']);
    const lifeBefore = us.myLife;
    us.resolve(C.get('Thoughtseize'), false, null);
    const discarded = [0, 2, 3].map((slot) => table.games[slot].hand.length);
    check(
      'Thoughtseize (pod): one opponent discards the counterspell (an answer first) and we lose 2 life',
      [
        discarded.sort(),
        [0, 2, 3].some(
          (slot) => !names(table.games[slot].hand).includes('Mana Drain'),
        ),
        lifeBefore - us.myLife,
      ],
      [[3, 4, 4], true, 2],
    );
    opponentHands(['Island', 'Eternal Witness', 'Sol Ring']);
    us.resolve(C.get('Duress'), false, null);
    const handsAfterDuress = [0, 2, 3].map((slot) =>
      names(table.games[slot].hand),
    );
    check(
      'Duress (pod): takes Sol Ring (noncreature, nonland), never a creature or a land',
      handsAfterDuress.filter((hand) => hand.length === 2),
      [['Island', 'Eternal Witness']],
    );
  }

  {
    const game = newGame(allDecks);
    game.hand = [C.get('Sol Ring')];
    game.graveyard = [C.get('Island'), C.get('Swamp')];
    const librarySize = game.library.length;
    game.resolve(C.get('Timetwister'), false, null);
    check(
      'Timetwister (goldfish): hand and graveyard shuffle into the library, we draw seven',
      [game.hand.length, game.graveyard.length, game.library.length],
      [7, 0, librarySize + 1 + 2 - 7],
    );
    const table = newTable(allDecks);
    const us = table.games[US];
    const opponent = table.games[OPPONENT];
    opponent.hand = STARTING_HAND.slice();
    opponent.graveyard = [C.get('Forest'), C.get('Mountain')];
    us.resolve(C.get('Timetwister'), false, null);
    check(
      'Timetwister (pod): an opponent also draws seven and has no graveyard',
      [opponent.hand.length, opponent.graveyard.length],
      [7, 0],
    );
  }

  {
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Snow-Covered Island');
    putOnBattlefield(game, 'Island');
    putOnBattlefield(game, 'Swamp');
    game.hand = [C.get('Gush')];
    const wasCast = castWithOtherCost(game, C.get('Gush'));
    check(
      'Gush: returns two Islands (Snow-Covered counts) and draws two',
      [
        wasCast,
        game.hand.length,
        game.battlefield.map((permanent) => permanent.card.name),
        names(game.hand).filter((name) => name.includes('Island')).length,
      ],
      [true, 4, ['Swamp'], 4],
    );
    const lone = newGame(allDecks);
    putOnBattlefield(lone, 'Island');
    putOnBattlefield(lone, 'Swamp');
    lone.hand = [C.get('Gush')];
    check(
      'Gush: not castable for its other cost with one Island',
      [castWithOtherCost(lone, C.get('Gush')), lone.hand.length],
      [false, 1],
    );
  }

  {
    const game = newGame(allDecks, ['Mana Drain', 'Sol Ring']);
    const lifeBefore = game.myLife;
    game.resolve(C.get('Grim Tutor'), false, null);
    check(
      'Grim Tutor: a card from the library to hand, 3 life lost',
      [game.hand.length, lifeBefore - game.myLife],
      [1, 3],
    );
    const parting = newGame(allDecks, ['Mana Drain', 'Sol Ring']);
    const librarySize = parting.library.length;
    parting.resolve(C.get('Final Parting'), false, null);
    check(
      'Final Parting: one card to hand and one to the graveyard',
      [
        parting.hand.length,
        parting.graveyard.length,
        parting.library.length,
        librarySize,
      ],
      [1, 1, librarySize - 2, librarySize],
    );
  }

  {
    const game = newGame(allDecks);
    game.hand = STARTING_HAND.slice();
    game.resolve(C.get('Careful Study'), false, null);
    check(
      'Careful Study: draws two and discards two',
      [game.hand.length, game.graveyard.length],
      [3, 2],
    );
    const scour = newGame(allDecks);
    scour.resolve(C.get('Thought Scour'), false, null);
    check(
      'Thought Scour: we mill two and draw one (ourselves by default)',
      [scour.graveyard.length, scour.hand.length],
      [2, 1],
    );
    const millOpponent = newGame(allDecks);
    millOpponent.chooseMillTarget = () => 0;
    const opponentLibrary = millOpponent.opponentLibrarySizes[0];
    millOpponent.resolve(C.get('Thought Scour'), false, null);
    check(
      'Thought Scour: the deck may mill an opponent instead',
      [
        millOpponent.graveyard.length,
        opponentLibrary - millOpponent.opponentLibrarySizes[0],
        millOpponent.hand.length,
      ],
      [0, 2, 1],
    );
  }

  {
    const game = newGame(allDecks);
    game.graveyard = [C.get('Eternal Witness'), C.get('Griselbrand')];
    game.resolve(C.get('Shallow Grave'), false, null);
    const isBack = game.isOnBattlefield('Griselbrand');
    game.runDelayedTriggersAtEndStep();
    check(
      'Shallow Grave: the top creature card returns, and is exiled at the end step',
      [isBack, game.isOnBattlefield('Griselbrand'), names(game.graveyard)],
      [true, false, ['Eternal Witness']],
    );
  }

  {
    const game = newGame(allDecks);
    game.graveyard = [C.get('Griselbrand')];
    game.enter(C.get('Dance of the Dead'));
    const griselbrand = game.battlefield.find(
      (permanent) => permanent.card.name === 'Griselbrand',
    );
    check(
      'Dance of the Dead: reanimates the creature as it enters, tapped',
      [!!griselbrand, griselbrand?.tapped],
      [true, true],
    );
    const copy = newGame(allDecks);
    copy.graveyard = [C.get('Eternal Witness')];
    copy.enter(C.get('Animate Dead'));
    copy.graveyard = [C.get('Griselbrand')];
    copy.enter(C.get('Copy Enchantment'));
    check(
      'Copy Enchantment: enters as a copy of Animate Dead and reanimates again',
      [
        copy.isOnBattlefield('Eternal Witness'),
        copy.isOnBattlefield('Griselbrand'),
      ],
      [true, true],
    );
    const nothing = newGame(allDecks);
    nothing.graveyard = [C.get('Griselbrand')];
    nothing.enter(C.get('Copy Enchantment'));
    check(
      'Copy Enchantment: with no enchantment to copy it does nothing',
      nothing.isOnBattlefield('Griselbrand'),
      false,
    );
  }

  {
    const game = newGame(allDecks);
    const witness = putOnBattlefield(game, 'Eternal Witness');
    putOnBattlefield(game, 'Island');
    putOnBattlefield(game, 'Island');
    game.battlefield.forEach((permanent) => (permanent.tapped = true));
    game.permanentChosenForSpell = witness;
    game.resolve(C.get('Snap'), false, null);
    check(
      'Snap: returns the creature chosen for it and untaps two lands',
      [
        game.isOnBattlefield('Eternal Witness'),
        names(game.hand),
        game.battlefield.filter((permanent) => !permanent.tapped).length,
      ],
      [false, ['Eternal Witness'], 2],
    );
  }

  {
    const table = newTable(allDecks);
    const us = table.games[US];
    us.hand = ['Misdirection', 'Brainstorm', 'Sol Ring'].map(C.get);
    const used = us.podTurnCounterspell(ANSWERS.Counterspell);
    check(
      'Misdirection: turns a counterspell aimed at our win for free by exiling a blue card',
      [used, names(us.hand), names(us.exile)],
      ['Misdirection', ['Sol Ring'], ['Brainstorm']],
    );
    check(
      'Answers table: Miscalculation counters, Force of Despair is an instant wipe',
      [
        ANSWERS.Miscalculation?.kind,
        ANSWERS['Force of Despair']?.kind,
        ANSWERS['Force of Despair']?.instant,
      ],
      ['counter', 'wipe', true],
    );
  }

  {
    const table = newTable(allDecks);
    const us = table.games[US];
    const snuffOut = C.get('Snuff Out');
    us.hand = [snuffOut];
    const withoutSwamp = us.answerCost(snuffOut).manaValue;
    putOnBattlefield(us, 'Swamp');
    const withSwamp = us.answerCost(snuffOut).manaValue;
    const lifeBefore = us.myLife;
    us.podCast(snuffOut);
    check(
      'Snuff Out: free for 4 life with a Swamp, its mana cost without one',
      [withoutSwamp, withSwamp, lifeBefore - us.myLife],
      [4, 0, 4],
    );
  }

  const wrong = checks
    .map(([label, actual, expected]): [string, string, string] => [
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
    `${isGood ? 'OK ' : 'BAD'} cEDH spells (discard, Timetwister, Gush, tutors, reanimation, Copy Enchantment, Snap, answers): ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
