/** The Oracle deck's mulligan: the shared one, with a piece of the win or a way to find one required in a seven or a
 *  six. */
import { MulliganRule } from '../../../engine/game/mulligan';
import {
  LIBRARY_EXILERS,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import { GALE_MULLIGAN } from '../shared/mulligan';
import { FINDERS } from './finding-cards';

export const ORACLE_MULLIGAN: MulliganRule = {
  ...GALE_MULLIGAN,
  tags: {
    plan: [
      THASSAS_ORACLE,
      ...LIBRARY_EXILERS,
      ...FINDERS,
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
