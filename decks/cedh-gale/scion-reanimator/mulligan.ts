/** Mulligan of the Scion reanimator: plain data (format: engine/game/mulligan.ts). Primer: a tutor or filler, a
 *  reanimation spell and 2 mana sources, or a hand that plays the shared game (3 sources). */
import { MulliganRule } from '../../../engine/game/mulligan';
import { GALE_MULLIGAN } from '../shared/mulligan';
import { TUTORS } from '../shared/cards';
import {
  GRAVEYARD_FILLERS,
  GRISELBRAND,
  LOOTING_FILLERS,
  REANIMATION_SPELL_NAMES,
} from './cards';

export const SCION_REANIMATOR_MULLIGAN: MulliganRule = {
  ...GALE_MULLIGAN,
  tags: {
    reanimation: REANIMATION_SPELL_NAMES,
    setup: [...GRAVEYARD_FILLERS, ...LOOTING_FILLERS, ...TUTORS, GRISELBRAND],
    plan: [
      ...REANIMATION_SPELL_NAMES,
      ...GRAVEYARD_FILLERS,
      ...LOOTING_FILLERS,
      ...TUTORS,
      GRISELBRAND,
    ],
  },
  keep: [
    [
      { sources: [2, 7], need: ['colours', 'reanimation', 'setup'] },
      { sources: [3, 7], need: ['colours', 'plan'] },
    ],
    [{ sources: [2, 7], need: ['plan'] }, { sources: [4, 7] }],
    [{ sources: [2, 7] }],
  ],
};
