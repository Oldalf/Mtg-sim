/** Settings of the Floodcaller deck: the Oracle deck's, and which win it goes for. */
import { Config } from '../../../engine/game/game-types';
import {
  ORACLE_CONFIG,
  ORACLE_SETTING_DESCRIPTIONS,
} from '../oracle-algorithm/config';

export const FLOODCALLER_CONFIG: Config = {
  ...ORACLE_CONFIG,
  loop_head_start: 0,
  betrayal_least_cards: 4,
};

export const FLOODCALLER_SETTING_DESCRIPTIONS: Record<string, string> = {
  ...ORACLE_SETTING_DESCRIPTIONS,
  loop_head_start:
    "AI choice. The tutors look for a mill loop when it misses at most this many cards more than Thassa's Oracle does (-9 = always Oracle, 9 = always a loop).",
  betrayal_least_cards:
    "AI choice. Gale recasts Mnemonic Betrayal when the opponents' graveyards hold at least this many spells we could cast (99 = never).",
};
