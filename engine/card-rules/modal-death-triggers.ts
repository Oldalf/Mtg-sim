/**
 * Death triggers with modes (Vindictive Lich, Junji). The card says what each mode does; the deck picks the mode and
 * the targets (chooseVindictiveLichTargets, chooseMode, creatureCardToReturn), so any deck that plays the card gets
 * all of it and only scores the choices.
 */
import { hasCreatureType } from '../cards/cards';
import type { GameCore, GraveyardCreatureCard } from '../game/game-core';
import type { CardRules } from './card-rules';

export const JUNJI_DISCARD_MODE = 'each opponent discards two and loses 2';
export const JUNJI_RETURN_MODE = 'return a non-Dragon creature card';

/** The non-Dragon creature cards Junji can return: from our graveyard (slot null), and in a pod from the opponents'. */
export function junjiTargets(game: GameCore): GraveyardCreatureCard[] {
  const isNonDragon = (card: GraveyardCreatureCard['card']) =>
    !hasCreatureType(card, 'Dragon');
  const targets: GraveyardCreatureCard[] = game.graveyard
    .filter((card) => card.isCreature && isNonDragon(card))
    .map((card) => ({ card, slot: null }));
  for (let slot = 0; slot < game.life.length; slot++)
    if (game.isOpponentAlive(slot))
      for (const card of game.creatureCardsOfOpponentGraveyard(slot))
        if (isNonDragon(card)) targets.push({ card, slot });
  return targets;
}

export const MODAL_DEATH_TRIGGERS: CardRules[] = [
  {
    names: ['Vindictive Lich'],
    // choose one or more, each mode on a different opponent
    // CHECK WHEN ANOTHER DECK PLAYS IT: a target's Siren Stormtamer doesn't counter it (targetOpponentFor).
    onDies(game, lich) {
      const targets = game.chooseVindictiveLichTargets();
      const sourceName = lich.card.name;
      if (targets.loseLife !== null)
        game.opponentLosesLife(targets.loseLife, 5);
      if (targets.sacrifice !== null)
        game.opponentSacrificesCreature(targets.sacrifice, sourceName);
      if (targets.discard !== null)
        game.opponentDiscards(targets.discard, 2, sourceName);
    },
  },
  {
    names: ['Junji, the Midnight Sky'],
    onDies(game, junji) {
      const targets = junjiTargets(game);
      const modes = targets.length
        ? [JUNJI_DISCARD_MODE, JUNJI_RETURN_MODE]
        : [JUNJI_DISCARD_MODE];
      if (game.chooseMode(junji.card, modes) === JUNJI_RETURN_MODE) {
        const target = game.creatureCardToReturn(junji.card, targets);
        if (target) {
          game.say('  Junji returns', target.card);
          if (target.slot === null) game.reanimate(target.card);
          else game.stealCardFromGraveyard(target.slot, target.card);
          game.loseLife(2);
          return;
        }
      }
      for (let slot = 0; slot < game.life.length; slot++)
        if (game.isOpponentAlive(slot)) {
          game.opponentDiscards(slot, 2, junji.card.name);
          game.opponentLosesLife(slot, 2);
        }
      game.say('  Junji: each opponent discards 2 and loses 2');
    },
  },
];
