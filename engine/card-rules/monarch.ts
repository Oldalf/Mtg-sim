/**
 * Cards that make us the monarch (rule 724; GameCore.becomeMonarch): Grave Venerations and Regal Behemoth. The
 * monarch's card at each of its end steps, and combat damage to the monarch taking it, are the engine's
 * (GameCore.endStepTriggersOfTheGame, pod-combat.ts); in a goldfish game nobody takes it from us.
 */
import type { CardRules } from './card-rules';
import { returnBestCreatureCardToHand } from './self-mill';

const COLOURS = ['W', 'U', 'B', 'R', 'G'];

export const MONARCH: CardRules[] = [
  {
    names: ['Grave Venerations'],
    onEnter(game) {
      game.becomeMonarch();
    },
    onEndStep(game) {
      if (game.isMonarch) returnBestCreatureCardToHand(game);
    },
    onOurPermanentDies(game, _permanent, dead) {
      if (dead.card.isCreature) game.drainAllOpponents(1);
    },
  },
  {
    names: ['Regal Behemoth'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the extra mana is the land's own colour (or our first colour for a land that
    // makes colourless or several colours); the card: any colour, its controller's choice.
    onEnter(game) {
      game.becomeMonarch();
    },
    onLandTappedForMana(game, _permanent, land) {
      if (!game.isMonarch || !land.land) return;
      const colour = COLOURS.includes(land.land.mana)
        ? land.land.mana
        : game.colors[0];
      game.pool[colour as keyof typeof game.pool] += 1;
    },
  },
];
