/** The Doomsday deck's mulligan: the shared one, with a way to find or make the win required in a seven or a six. */
import { MulliganRule } from '../../../engine/game/mulligan';
import { GALE_MULLIGAN } from '../shared/mulligan';

export const DOOMSDAY_MULLIGAN: MulliganRule = {
  ...GALE_MULLIGAN,
  tags: {
    plan: [
      "Thassa's Oracle",
      'Doomsday',
      'Demonic Consultation',
      'Tainted Pact',
      'Spellseeker',
      'Demonic Tutor',
      'Grim Tutor',
      'Vampiric Tutor',
      'Imperial Seal',
      'Mystical Tutor',
      'Personal Tutor',
      'Muddle the Mixture',
      'Dark Petition',
      'Beseech the Mirror',
      'Wishclaw Talisman',
      'Diabolic Intent',
      'Intuition',
      'Gifts Ungiven',
      'Necropotence',
      'Rhystic Study',
    ],
  },
  keep: [
    [{ sources: [3, 6], need: ['plan'] }],
    [{ sources: [2, 6], need: ['plan'] }],
    [{ sources: [2, 7] }],
  ],
};
