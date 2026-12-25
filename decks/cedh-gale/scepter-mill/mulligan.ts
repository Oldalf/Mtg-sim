/** The Scepter deck's mulligan: the Oracle deck's, where a piece of the Scepter loop is part of a plan too. */
import { MulliganRule } from '../../../engine/game/mulligan';
import { ORACLE_MULLIGAN } from '../oracle-algorithm/mulligan';
import { GALE_FAST_MANA } from '../shared/mulligan';
import { SCEPTER_PIECES } from './cards';

export const SCEPTER_MULLIGAN: MulliganRule = {
  ...ORACLE_MULLIGAN,
  fastMana: GALE_FAST_MANA,
  tags: { plan: [...ORACLE_MULLIGAN.tags!.plan, ...SCEPTER_PIECES] },
};
