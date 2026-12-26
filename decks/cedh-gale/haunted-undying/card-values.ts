/** How much this deck wants each card in hand: what the draw spells keep, what is discarded or put back last. */
import type { CardDef } from '../../../engine/cards/cards';
import {
  DEMONIC_CONSULTATION,
  LIBRARY_EXILERS,
  TAINTED_PACT,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import { DARK_RITUAL, DEMONIC_TUTOR } from '../shared/cards';

/** Mana rocks: worth casting before most spells (the shared table leaves them at 30). */
export const ROCK_VALUES: Record<string, number> = {
  'Arcane Signet': 78,
  'Talisman of Dominance': 76,
  'Dimir Signet': 74,
  'Fellwar Stone': 72,
  'Mind Stone': 68,
  'Thought Vessel': 66,
};

const MISSING_PIECE_VALUES: Record<string, number> = {
  [DEMONIC_CONSULTATION]: 120,
  [THASSAS_ORACLE]: 118,
  [TAINTED_PACT]: 112,
};
const SPARE_EXILER_VALUE = 45;

/** The cards that find a missing piece, the cheapest and freest first. */
const TUTOR_VALUES: Record<string, number> = {
  [DEMONIC_TUTOR]: 98,
  Spellseeker: 94,
  'Vampiric Tutor': 94,
  'Imperial Seal': 93,
  'Scheming Symmetry': 91,
  'Mystical Tutor': 92,
  'Grim Tutor': 91,
  Intuition: 90,
  'Wishclaw Talisman': 90,
  "Lim-Dûl's Vault": 88,
  'Step Through': 89,
  'Vedalken Aethermage': 87,
  'Beseech the Mirror': 87,
  'Solve the Equation': 85,
  'Shred Memory': 84,
  'Dizzy Spell': 80,
  'Muddle the Mixture': 84,
  'Personal Tutor': 83,
  'Dark Petition': 70,
  'Diabolic Intent': 60,
};
const SPARE_TUTOR_VALUE = 42;

export const isTutorForAPiece = (card: CardDef): boolean =>
  card.name in TUTOR_VALUES;

const RITUAL_VALUE = 58;
const COUNTERSPELL_VALUE = 50;

export interface ComboNeeds {
  isOracleMissing: boolean;
  isExilerMissing: boolean;
}

/** The value of a card in hand for the Oracle combo, or null when it has nothing to do with it. */
export function comboCardValue(
  cardName: string,
  needs: ComboNeeds,
  counterspellNames: readonly string[],
): number | null {
  if (cardName === THASSAS_ORACLE) return MISSING_PIECE_VALUES[cardName];
  if (LIBRARY_EXILERS.includes(cardName))
    return needs.isExilerMissing || cardName === DEMONIC_CONSULTATION
      ? MISSING_PIECE_VALUES[cardName]
      : SPARE_EXILER_VALUE;
  const tutorValue = TUTOR_VALUES[cardName];
  if (tutorValue !== undefined)
    return needs.isOracleMissing || needs.isExilerMissing
      ? tutorValue
      : SPARE_TUTOR_VALUE;
  if (cardName === DARK_RITUAL) return RITUAL_VALUE;
  return counterspellNames.includes(cardName) ? COUNTERSPELL_VALUE : null;
}
