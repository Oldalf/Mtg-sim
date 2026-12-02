/**
 * The Ring tempts you (rule 701.54) and the cards of Sam & Frodo's attack: Frodo (the Ring), Meriadoc Brandybuck and
 * Rapacious Guest (Food), Gollum, Obsessed Stalker (its end step drain). The Ring-bearer is the creature whose
 * trigger tempted us (GameCore.ringBearerName); the Ring's abilities run from the attack and combat damage
 * dispatchers (card-rules.ts).
 */
import * as C from '../cards/cards';
import { FOOD } from '../cards/tokens';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import type { CardRules } from './card-rules';

export const GOLLUM = 'Gollum, Obsessed Stalker';

/** The Ring tempts us: one more temptation, and this creature becomes our Ring-bearer. */
export function theRingTemptsYou(game: GameCore, bearer: Permanent): void {
  game.ringTempts += 1;
  game.ringBearerName = bearer.card.name;
  game.say(`the Ring tempts you (${game.ringTempts})`);
}

/** Is this our Ring-bearer? */
export function isRingBearer(game: GameCore, permanent: Permanent): boolean {
  return game.ringBearerName === permanent.card.name;
}

/** The Ring's second ability, read as the bearer attacks: "whenever your Ring-bearer attacks, draw a card, then
 *  discard a card". */
export function hasRingLoot(game: GameCore, attacker: Permanent): boolean {
  return isRingBearer(game, attacker) && game.ringTempts >= 2;
}

/** The Ring's fourth ability: "whenever your Ring-bearer deals combat damage to a player, each opponent loses 3
 *  life". */
export function ringBearerDealtCombatDamage(
  game: GameCore,
  creature: Permanent,
): void {
  if (isRingBearer(game, creature) && game.ringTempts >= 4) game.drainEach(3);
}

function isHalfling(card: C.CardDef): boolean {
  return (C.cardDatabase()[card.name]?.type_line ?? card.logName).includes(
    'Halfling',
  );
}

export const THE_RING: CardRules[] = [
  {
    names: ['Frodo, Adventurous Hobbit'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the Ring's first and third abilities (legendary and skulk-like, the blocker
    // sacrificed) are not modelled.
    onAttacks(game, frodo) {
      if (game.lifeGainedThisTurn < 3) return;
      theRingTemptsYou(game, frodo);
      if (isRingBearer(game, frodo) && game.ringTempts >= 2) game.draw(1);
    },
  },
  {
    names: ['Meriadoc Brandybuck'],
    onWeAttack(game, _permanent, attackers) {
      if (attackers.some((attacker) => isHalfling(attacker.card)))
        game.createTokenGroup([FOOD]);
    },
  },
  {
    names: [GOLLUM],
    // "each opponent dealt combat damage this game by a creature named Gollum" (GameCore.recordCombatHit)
    onEndStep(game) {
      const gained = game.lifeGainedThisTurn;
      if (gained <= 0) return;
      for (let slot = 0; slot < game.life.length; slot++)
        if (game.wasHitBy(GOLLUM, slot) && game.isOpponentAlive(slot))
          game.damageOpponent(slot, gained);
    },
  },
];
