/**
 * Kefka, Court Mage (cEDH, step 13 C6): each player discards a card, then we draw a card for each card type among the
 * cards discarded. The opponents' discards are real in a pod (GameCore.opponentDiscards). A goldfish opponent has no
 * hand to look at, so it discards a card of a random type from a plain table (GOLDFISH_DISCARDS), drawn with the
 * game's rng: the same seed plays the same game.
 */
import type { CardDef } from '../cards/cards';
import { enterTriggerCount } from '../game/trigger-doublers';
import { itemsRemoved } from '../util/lists';
import type { GameCore } from '../game/game-core';
import type { CardRules } from './card-rules';

const CARD_TYPES = [
  'artifact',
  'battle',
  'creature',
  'enchantment',
  'instant',
  'kindred',
  'land',
  'planeswalker',
  'sorcery',
];

/** The card types of what a goldfish opponent may discard, each entry one card of a typical Commander hand (about
 *  four in ten are lands). */
const GOLDFISH_DISCARDS: string[][] = [
  ...new Array<string[]>(15).fill(['land']),
  ...new Array<string[]>(9).fill(['creature']),
  ...new Array<string[]>(4).fill(['instant']),
  ...new Array<string[]>(3).fill(['sorcery']),
  ...new Array<string[]>(3).fill(['artifact']),
  ...new Array<string[]>(2).fill(['enchantment']),
  ['planeswalker'],
  ['artifact', 'creature'],
];

const cardTypesOf = (card: CardDef): string[] =>
  CARD_TYPES.filter((type) => card.types.has(type));

/** Each player discards a card (we first, the card we want least); then we draw a card for each card type among them.
 *  Returns how many we drew. */
export function eachPlayerDiscardsThenWeDraw(
  game: GameCore,
  sourceName: string,
): number {
  const typesDiscarded = new Set<string>();
  const handBefore = game.hand.slice();
  game.discard(1, sourceName);
  for (const card of itemsRemoved(handBefore, game.hand))
    for (const type of cardTypesOf(card)) typesDiscarded.add(type);
  for (let slot = 0; slot < game.life.length; slot++) {
    if (!game.isOpponentAlive(slot)) continue;
    const discardedTypes = game.inArena()
      ? game
          .opponentDiscards(slot, 1, sourceName)
          .flatMap((card) => cardTypesOf(card))
      : GOLDFISH_DISCARDS[game.rng.below(GOLDFISH_DISCARDS.length)];
    for (const type of discardedTypes) typesDiscarded.add(type);
  }
  const cardsToDraw = typesDiscarded.size;
  game.say(
    `${sourceName}: each player discards (${[...typesDiscarded].join(', ') || 'nothing'}), we draw ${cardsToDraw}`,
  );
  game.draw(cardsToDraw);
  return cardsToDraw;
}

export const DISCARD_DRAWS: CardRules[] = [
  {
    names: ['Kefka, Court Mage'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the {8} ability's sacrifice (each opponent sacrifices a permanent) is not
    // modelled; Scryfall's keyword list gives the front face Flying, which only the back face has.
    onEnter(game, kefka) {
      // (an enter trigger that triggers again: Harmonic Prodigy, Panharmonicon)
      for (let i = 0; i < enterTriggerCount(game, kefka); i++)
        eachPlayerDiscardsThenWeDraw(game, 'Kefka');
    },
    onAttacks(game) {
      eachPlayerDiscardsThenWeDraw(game, 'Kefka');
    },
    // Kefka, Ruler of Ruin: a 5/7 (+1/+2 over the Court Mage)
    powerAndToughnessBonus(_game, kefka, creature) {
      return creature === kefka && kefka.transformed
        ? { power: 1, toughness: 2 }
        : 0;
    },
    // Ruler of Ruin: whenever an opponent loses life during our turn, we draw that many cards
    onOpponentLosesLife(game, kefka, lost) {
      if (kefka.transformed && game.isOurTurn()) game.draw(lost, 'Kefka');
    },
    activatedAbilities: [
      {
        name: 'transform',
        manaCost: '{8}',
        canActivate: (_game, kefka) => !kefka.transformed,
        resolve(game, kefka) {
          kefka.transformed = true;
          game.say('Kefka transforms into Kefka, Ruler of Ruin');
        },
      },
    ],
  },
];
