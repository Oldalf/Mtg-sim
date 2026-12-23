/**
 * Checks of the stax pieces (engine/card-rules/stax.ts) on a hand-built table: Defense Grid's {3} off its caster's
 * turn (Force of Will's pitch too), Tax Collector's {1} until its controller's next turn, Drannith Magistrate's
 * hand-only casting, Vexing Bauble's lock on spells cast with no mana, Opposition Agent taking a found card,
 * Collector Ouphe stopping artifact mana (anyone's) and Dauthi Voidwalker exiling the opponents' cards bound for the
 * graveyard.
 * Run: npm run pod -- --test
 */
import { dareWeCastAnswer } from '../game/pod-answers';
import { rulesOf } from '../card-rules/card-rules';
import * as C from '../cards/cards';
import { Game } from '../game/game';
import { Permanent } from '../game/game-types';
import { fetchLand } from '../game/land-search';
import { Deck } from '../run/runner';
import { podSpec, seatPlayers } from './pod';
import { PodTable } from './pod-table';

const MEREN = 1;
const GALE = 2;

function putOnBattlefield(game: Game<unknown>, cardName: string): Permanent {
  const card = C.get(cardName);
  const permanent = new Permanent(card, card.land);
  permanent.sick = false;
  game.putOntoBattlefield(permanent);
  return permanent;
}

/** A table in Meren's turn, every player looking for stax (as pod.ts sets it when a deck has a piece). */
function newTable(allDecks: Record<string, Deck>): PodTable {
  const spec = podSpec(allDecks, ['mike', 'meren', 'gale', 'aesi'], 17, {
    pod_answers: false,
  });
  const table = seatPlayers(allDecks, spec, 1, false);
  for (const game of table.games) game.mayFaceStax = true;
  table.startTurnLog(MEREN);
  table.refreshView(MEREN);
  return table;
}

export function runStaxTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);
  const solRing = C.get('Sol Ring');
  const genericOf = (game: Game<unknown>) =>
    game.effectiveCost(solRing).manaValue;

  {
    const table = newTable(allDecks);
    const [meren, gale] = [table.games[MEREN], table.games[GALE]];
    check('no stax: Sol Ring costs 1', genericOf(gale), 1);
    putOnBattlefield(gale, 'Defense Grid');
    check(
      "Defense Grid: Meren's turn, Meren pays 1, Gale (its controller) 4",
      [genericOf(meren), genericOf(gale)],
      [1, 4],
    );
    const forceOfWill = C.get('Force of Will');
    gale.hand = [forceOfWill, C.get('Brainstorm')];
    check(
      "Defense Grid: Force of Will's pitch costs 3",
      gale.answerCost(forceOfWill).manaValue,
      3,
    );
  }
  {
    const table = newTable(allDecks);
    const [meren, gale] = [table.games[MEREN], table.games[GALE]];
    const collector = putOnBattlefield(gale, 'Tax Collector');
    rulesOf(collector.card)!.onEnter!(gale, collector);
    check(
      "Tax Collector: Meren pays 1 more, Gale doesn't",
      [genericOf(meren), genericOf(gale)],
      [2, 1],
    );
    gale.turn++;
    check("Tax Collector: over at Gale's next turn", genericOf(meren), 1);
  }
  {
    const table = newTable(allDecks);
    const [meren, gale] = [table.games[MEREN], table.games[GALE]];
    putOnBattlefield(gale, 'Drannith Magistrate');
    check(
      'Drannith Magistrate: Meren casts only from hand, Gale anywhere',
      [meren.mayCastFromOutsideHand(), gale.mayCastFromOutsideHand()],
      [false, true],
    );
    const commander = meren.command[0];
    meren.pool.B = 10;
    meren.pool.G = 10;
    check(
      'Drannith Magistrate: no commander cast',
      [meren.castPermanent(commander, true), meren.command.includes(commander)],
      [false, true],
    );
  }
  {
    const table = newTable(allDecks);
    const [meren, gale] = [table.games[MEREN], table.games[GALE]];
    putOnBattlefield(gale, 'Vexing Bauble');
    const lotusPetal = C.get('Lotus Petal');
    meren.hand.push(lotusPetal);
    check(
      'Vexing Bauble: Lotus Petal (no mana spent) is kept in hand',
      [meren.castPermanent(lotusPetal), meren.hand.includes(lotusPetal)],
      [false, true],
    );
    check(
      "Vexing Bauble: its controller's free spells too; Sol Ring is fine",
      [
        gale.isSpellAllowedByStax(lotusPetal, new C.Cost(), true),
        gale.isSpellAllowedByStax(solRing, solRing.cost, true),
      ],
      [false, true],
    );
    const forceOfWill = C.get('Force of Will');
    gale.hand = [forceOfWill, C.get('Brainstorm')];
    check(
      "Vexing Bauble: Force of Will's pitch is off, its own cost is left",
      gale.answerCost(forceOfWill).manaValue,
      5,
    );
    const pact = C.get('Pact of Negation');
    gale.hand.push(pact);
    check(
      'Vexing Bauble: no Pact of Negation',
      gale.canCastAnswer(pact),
      false,
    );
    gale.spellPaidForInAdvance = lotusPetal;
    check(
      'Vexing Bauble: a spell whose mana was paid in advance is fine',
      gale.isSpellAllowedByStax(lotusPetal, new C.Cost(), true),
      true,
    );
  }
  {
    const table = newTable(allDecks);
    const gale = table.games[GALE];
    const pact = C.get('Pact of Negation');
    gale.hand = [pact];
    const islands = [1, 2, 3, 4].map(() => putOnBattlefield(gale, 'Island'));
    const isCastWithFourLands = dareWeCastAnswer(gale, pact);
    putOnBattlefield(gale, 'Island');
    // (tapped now, untapped by our upkeep)
    for (const island of islands) island.tapped = true;
    const isCastWithFiveLands = dareWeCastAnswer(gale, pact);
    gale.podCast(pact);
    check(
      "Pact of Negation off our turn: only when next upkeep's {3}{U}{U} can be paid",
      [isCastWithFourLands, isCastWithFiveLands, gale.costsDueAtNextUpkeep],
      [false, true, ['{3}{U}{U}']],
    );
  }
  {
    const table = newTable(allDecks);
    const [meren, gale] = [table.games[MEREN], table.games[GALE]];
    putOnBattlefield(gale, 'Opposition Agent');
    const tutored = C.get('Sol Ring');
    meren.library = [C.get('Forest'), tutored, C.get('Forest')];
    meren.doTutor((card) => card === tutored, false);
    const entry = gale.playableExile.find((each) => each.card === tutored);
    check(
      'Opposition Agent: the found Sol Ring is exiled, not in hand',
      [meren.hand.includes(tutored), meren.exile.includes(tutored)],
      [false, true],
    );
    check(
      'Opposition Agent: Gale may play it for the rest of the game',
      [entry?.owner, entry?.duration],
      [table.opponentsOf[GALE].indexOf(MEREN), 'while it stays exiled'],
    );
    const forest = C.get('Forest');
    meren.library = [forest];
    fetchLand(meren, 'forest', false);
    check(
      "Opposition Agent: Meren's fetched Forest is exiled; Gale can't play another player's land",
      [
        meren.exile.includes(forest),
        meren.battlefield.some((permanent) => permanent.card === forest),
        gale.playableExile.find((each) => each.card === forest)?.mayPlayLands,
      ],
      [true, false, false],
    );
  }
  {
    const table = newTable(allDecks);
    const [meren, gale] = [table.games[MEREN], table.games[GALE]];
    const merenSolRing = putOnBattlefield(meren, 'Sol Ring');
    const galeSolRing = putOnBattlefield(gale, 'Sol Ring');
    const kindBefore = meren.manaSourceKind(merenSolRing);
    putOnBattlefield(gale, 'Collector Ouphe');
    check(
      "Collector Ouphe: no one's Sol Ring taps for mana, its controller's included",
      [
        kindBefore !== null,
        meren.manaSourceKind(merenSolRing),
        gale.manaSourceKind(galeSolRing),
      ],
      [true, null, null],
    );
  }
  {
    const table = newTable(allDecks);
    const [meren, gale] = [table.games[MEREN], table.games[GALE]];
    putOnBattlefield(gale, 'Dauthi Voidwalker');
    const brainstorm = C.get('Brainstorm');
    meren.putCard(brainstorm, 'graveyard');
    gale.putCard(brainstorm, 'graveyard');
    check(
      "Dauthi Voidwalker: Meren's card is exiled, Gale's own goes to the graveyard",
      [meren.exile.length, meren.graveyard.length, gale.graveyard.length],
      [1, 0, 1],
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
    `${isGood ? 'OK ' : 'BAD'} stax pieces: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
