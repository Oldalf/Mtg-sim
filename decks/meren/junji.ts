/**
 * Junji, the Midnight Sky dies: choose one (Pontus, 2026-11-23: its value is in the choice, so weigh both modes). The
 * card's rule is the engine's (engine/card-rules/modal-death-triggers.ts); Meren scores the modes and the creature
 * (MerenGame.chooseMode, creatureCardToReturn).
 *   - Each opponent discards two cards and loses 2 life.
 *   - Put target non-Dragon creature card from a graveyard (ours, or in a pod an opponent's) onto the battlefield
 *     under our control. We lose 2 life.
 * Both are scored in battlefield-value points (cards.ts VALUE) and the higher one is taken.
 */
import { TRIGGER } from '../../engine/game/game-types';
import { ENTER_AGAIN } from './cards';
import type { MerenGame } from './game';
import { CardDef } from '../../engine/cards/cards';

export const JUNJI = 'Junji, the Midnight Sky';

/** One life an opponent loses to the discard mode: 2 life from each of 3 opponents is 60, the creature value the old
 *  fixed rule asked for before it reanimated. */
const OPPONENT_LIFE_WORTH = 10;
/** One card an opponent discards: it slows the table (a pod only; goldfish opponents hold no cards). */
const OPPONENT_CARD_WORTH = 8;
/** The 2 life the discard mode takes is the last 2 an opponent has. */
const OPPONENT_KILL_WORTH = 50;
/** The returned creature's enter trigger happens again (Gray Merchant's drain, Grave Titan's Zombies...). */
const ENTER_TRIGGER_WORTH = 15;
/** Twilight Diviner copies the returned creature: it is worth this much more. */
const DIVINER_COPY_FACTOR = 1.5;
/** At this life or less, the 2 life the creature mode costs us matter. */
const LOW_LIFE = 10;
const LOW_LIFE_COST = 40;

/** What the returned creature is worth to us now. */
export function junjiTargetWorth(game: MerenGame, card: CardDef): number {
  const isOurs = !game.inArena() || game.graveyard.includes(card);
  let worth = game.battlefieldValue(card);
  if (isOurs && ENTER_AGAIN.has(card.name)) worth += ENTER_TRIGGER_WORTH;
  if (game.isLimitedAbilityLeft('Twilight Diviner', TRIGGER))
    worth *= DIVINER_COPY_FACTOR;
  if (game.myLife <= LOW_LIFE) worth -= LOW_LIFE_COST;
  return worth;
}

/** What the discard mode is worth: each opponent's 2 life (more if it kills), and in a pod the cards discarded. */
export function junjiDiscardWorth(game: MerenGame): number {
  let worth = 0;
  for (const slot of livingOpponentSlots(game)) {
    const life = game.life[slot];
    worth += OPPONENT_LIFE_WORTH * Math.min(2, life);
    if (life <= 2) worth += OPPONENT_KILL_WORTH;
    worth += OPPONENT_CARD_WORTH * Math.min(2, game.cardsInOpponentHand(slot));
  }
  return worth;
}

function livingOpponentSlots(game: MerenGame): number[] {
  return game.life
    .map((_life, slot) => slot)
    .filter((slot) => game.isOpponentAlive(slot));
}
