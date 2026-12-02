/**
 * Suspend (rule 702.62): instead of casting the card, pay its suspend cost and exile it with N time counters. At the
 * beginning of each of our upkeeps a counter comes off; when the last one does, it is cast without paying its mana
 * cost (GameCore.upkeepTriggersOfTheGame). The cost and N are read from the card's text. Which card to suspend, and
 * when, is the deck's choice (GameCore.suspend).
 */
import { Cost } from '../cards/cards';
import type { CardDef } from '../cards/cards';
import { castFromExileForFree } from './casting';
import type { GameCore } from './game-core';

/** A card waiting in exile with its time counters. Replaced, never changed, so a game copy can share it. */
export interface SuspendedCard {
  readonly card: CardDef;
  readonly timeCounters: number;
}

/** The card's suspend: its time counters and cost ("Suspend 2—{1}{B}"), or null when it has none. */
export function suspendOf(
  card: CardDef,
): { timeCounters: number; cost: Cost } | null {
  const found = /Suspend (\d+)—((?:\{[^}]+\})+)/.exec(card.oracle);
  return found
    ? { timeCounters: Number(found[1]), cost: Cost.parse(found[2]) }
    : null;
}

/** Suspends this card from our hand: pays its suspend cost and exiles it. False when it can't. */
export function suspendCard(game: GameCore, card: CardDef): boolean {
  const suspend = suspendOf(card);
  if (!suspend || !game.hand.includes(card) || !game.pay(suspend.cost, true))
    return false;
  game.takeCard(card, 'hand');
  game.putCard(card, 'exile');
  game.suspendedCards = [
    ...game.suspendedCards,
    { card, timeCounters: suspend.timeCounters },
  ];
  game.say('suspend', card);
  return true;
}

/** Our upkeep: a time counter comes off each suspended card; one with none left is cast for free. */
export function removeTimeCounters(game: GameCore): void {
  if (!game.suspendedCards.length) return;
  const afterUpkeep = game.suspendedCards.map((suspended) => ({
    card: suspended.card,
    timeCounters: suspended.timeCounters - 1,
  }));
  game.suspendedCards = afterUpkeep.filter(
    (suspended) => suspended.timeCounters > 0,
  );
  for (const suspended of afterUpkeep)
    if (suspended.timeCounters <= 0 && game.exile.includes(suspended.card))
      castFromExileForFree(game, suspended.card, 'suspend');
}
