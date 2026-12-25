/** Settings of the Scepter deck: the Oracle deck's, and which win it goes for. */
import { Config } from '../../../engine/game/game-types';
import {
  ORACLE_CONFIG,
  ORACLE_SETTING_DESCRIPTIONS,
} from '../oracle-algorithm/config';

export const SCEPTER_CONFIG: Config = {
  ...ORACLE_CONFIG,
  scepter_head_start: 1,
  betrayal_least_cards: 4,
};

export const SCEPTER_SETTING_DESCRIPTIONS: Record<string, string> = {
  ...ORACLE_SETTING_DESCRIPTIONS,
  scepter_head_start:
    "AI choice. The tutors look for the Scepter loop when it misses at most this many cards more than Thassa's Oracle does (-9 = always Oracle, 9 = always the Scepter).",
  betrayal_least_cards:
    "AI choice. Gale recasts Mnemonic Betrayal when the opponents' graveyards hold at least this many spells we could cast (99 = never).",
};
