/** Lands that become creatures (GameCore.areAllLandsCreatures, areOurLandsCreatures; a land creature that entered
 *  this turn taps for mana only with haste: mana-payment.ts). */
import type { CardRules } from './card-rules';

export const LANDS_AS_CREATURES: CardRules[] = [
  {
    names: ['Sylvan Awakening'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: reach and indestructible aren't modelled, and the lands' 2/2 bodies are read by
    // Aesi's own combat only
    resolve(game) {
      game.areOurLandsCreaturesWithHasteUntilOurTurn = true;
      game.say('our lands are 2/2 creatures with haste');
    },
  },
  {
    names: ['Natural Affinity'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the lands' 2/2 bodies are read by Aesi's own combat only
    resolve(game) {
      game.areAllLandsCreaturesThisTurn = true;
      game.say('all lands are 2/2 creatures this turn');
    },
  },
  {
    names: ["Nature's Revolt"],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the lands' 2/2 bodies are read by Aesi's own combat only
    makesAllLandsCreatures: true,
  },
];
