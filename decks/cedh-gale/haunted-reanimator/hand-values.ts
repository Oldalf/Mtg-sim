/** How much we want a card in hand: what Brainstorm puts back, what Preordain and Ponder keep (40 or more), what we
 *  discard. The engine's default values a spell at 30 whatever it does, so the cantrips sent tutors to the bottom. */
import { CardDef } from '../../../engine/cards/cards';
import { RITUALS } from '../../../engine/cards/card-facts';
import {
  LIBRARY_EXILERS,
  ORACLE_COMBO_PIECES,
} from '../../../engine/game/oracle-combo-deck';
import { COUNTERSPELLS, DRAW_SPELLS, TUTORS } from '../shared/cards';
import type { GaleHauntedReanimatorGame } from './game';

const MISSING_PIECE = 200;
const SPARE_EXILER = 65;
const TUTOR_WITH_A_PIECE_MISSING = 95;
const TUTOR_WITH_BOTH_PIECES = 45;
const COUNTERSPELL = 60;
const RITUAL = 58;
const DRAW_SPELL = 42;
const REANIMATION = 41;
/** Cards that do nothing by themselves: we look for better ones. */
const LITTLE_USE_ALONE = 25;
const LITTLE_USE_CARDS = [
  'Laboratory Maniac',
  'Brain Freeze',
  'Scholar of the Ages',
  'Saw in Half',
  'Archaeomancer',
];
const OTHER_TUTORS = [
  'Diabolic Intent',
  'Beseech the Mirror',
  'Wishclaw Talisman',
];
const REANIMATION_CARDS = [
  'Entomb',
  'Reanimate',
  'Animate Dead',
  'Persist',
  'Unearth',
];

/** The value of a spell in hand, or null for the deck's ordinary value (lands, mana rocks, draw engines). */
export function spellValueInHand(
  game: GaleHauntedReanimatorGame,
  card: CardDef,
): number | null {
  const { name } = card;
  const missingPieces = game.oracleLinePiecesMissing();
  if (missingPieces.includes(name)) return MISSING_PIECE;
  if (LIBRARY_EXILERS.includes(name)) return SPARE_EXILER;
  if (ORACLE_COMBO_PIECES.includes(name)) return MISSING_PIECE;
  if (TUTORS.includes(name) || OTHER_TUTORS.includes(name))
    return missingPieces.length
      ? TUTOR_WITH_A_PIECE_MISSING
      : TUTOR_WITH_BOTH_PIECES;
  if (COUNTERSPELLS.includes(name)) return COUNTERSPELL;
  if (RITUALS.has(name)) return RITUAL;
  if (DRAW_SPELLS.includes(name)) return DRAW_SPELL;
  if (REANIMATION_CARDS.includes(name)) return REANIMATION;
  return LITTLE_USE_CARDS.includes(name) ? LITTLE_USE_ALONE : null;
}
