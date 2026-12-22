/** The Haunted One deck's mulligan: the shared one, with a card of the plan required (the primer: mulligan a hand with
 *  no way to find the win). Plain data, format in engine/game/mulligan.ts. */
import { MulliganRule } from '../../../engine/game/mulligan';
import { GALE_MULLIGAN } from '../shared/mulligan';

export const HAUNTED_ONE_MULLIGAN: MulliganRule = {
  ...GALE_MULLIGAN,
  tags: {
    plan: [
      "Thassa's Oracle",
      'Demonic Consultation',
      'Tainted Pact',
      'Spellseeker',
      'Archaeomancer',
      'Demonic Tutor',
      'Vampiric Tutor',
      'Mystical Tutor',
      'Imperial Seal',
      'Entomb',
      'Reanimate',
      'Scholar of the Ages',
      'Snapcaster Mage',
      'Baral, Chief of Compliance',
    ],
  },
  keep: [
    [
      { sources: [3, 7], need: ['colours', 'cheap', 'plan'] },
      { sources: [4, 7], need: ['plan'] },
    ],
    [{ sources: [3, 7], need: ['colours'] }, { sources: [4, 7] }],
    [{ sources: [2, 7] }],
  ],
};
