/**
 * Cards that make token copies with an exception (rule 707.9b; makeTokenCopy): Ardyn, the Usurper's Starscourge. The
 * copy is the card with its own rules, except for what the card says it is.
 */
import type { CardRules } from './card-rules';
import { hasCreatureType, makeTokenCopy } from '../cards/cards';

export const TOKEN_COPIES: CardRules[] = [
  {
    names: ['Ardyn, the Usurper'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: Starscourge looks at our graveyard only (the card: any graveyard).
    keywordsItGivesTo(_game, _permanent, creature) {
      return hasCreatureType(creature.card, 'Demon')
        ? ['menace', 'lifelink', 'haste']
        : [];
    },
    onBeginningOfCombat(game) {
      // Starscourge: exile the creature card we most want back, and make a 5/5 black Demon token copy of it
      const best = game.bestCreatureInGraveyard();
      if (!best) return;
      game.takeCard(best, 'graveyard');
      game.putCard(best, 'exile');
      game.say('Starscourge: a 5/5 black Demon copy of', best);
      game.createTokens(
        makeTokenCopy(best, {
          power: 5,
          toughness: 5,
          colour: 'black',
          creatureTypes: ['Demon'],
        }),
      );
    },
  },
];
