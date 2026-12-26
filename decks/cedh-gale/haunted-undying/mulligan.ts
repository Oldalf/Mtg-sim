/** This deck's mulligan: the shared one, with a way to find or make the win required in a seven or a six. */
import { MulliganRule } from '../../../engine/game/mulligan';
import { GALE_MULLIGAN } from '../shared/mulligan';

export const HAUNTED_UNDYING_MULLIGAN: MulliganRule = {
  ...GALE_MULLIGAN,
  tags: {
    plan: [
      "Thassa's Oracle",
      'Demonic Consultation',
      'Tainted Pact',
      'Spellseeker',
      'Entomb',
      'Demonic Tutor',
      'Grim Tutor',
      'Diabolic Intent',
      'Vampiric Tutor',
      'Imperial Seal',
      'Scheming Symmetry',
      'Mystical Tutor',
      'Personal Tutor',
      'Dark Petition',
      'Intuition',
      'Step Through',
      'Vedalken Aethermage',
      'Beseech the Mirror',
      'Wishclaw Talisman',
      'Muddle the Mixture',
      'Shred Memory',
      'Dizzy Spell',
      'Solve the Equation',
      "Lim-Dûl's Vault",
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
