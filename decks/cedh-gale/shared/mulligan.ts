/** The mulligan basics of the cEDH Gale decks: plain data (format: engine/game/mulligan.ts). A deck may spread it. */
import { MulliganRule } from '../../../engine/game/mulligan';

/** Mana that costs 0 or 1 to put out: in cEDH it counts nearly like a land. */
export const GALE_FAST_MANA = [
  'Sol Ring',
  'Mana Vault',
  'Lotus Petal',
  'Chrome Mox',
  'Mox Diamond',
  'Mox Amber',
  'Dark Ritual',
  'Cabal Ritual',
];

/** Keep seven with 3+ sources that make the hand's colours, or 4+; the six with 2+. The primer: mulligan a hand with
 *  no spells or no way to find the win. */
export const GALE_MULLIGAN: MulliganRule = {
  fastMana: GALE_FAST_MANA,
  keep: [
    [{ sources: [3, 7], need: ['colours', 'cheap'] }, { sources: [4, 7] }],
    [{ sources: [3, 7], need: ['colours'] }, { sources: [4, 7] }],
    [{ sources: [2, 7] }],
  ],
  alwaysKeep: 5,
};
