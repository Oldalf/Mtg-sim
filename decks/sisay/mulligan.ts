/**
 * Sisay mulligan rule. Plain data: change a list below and re-run `npm run sim -- sisay --hands` or the deck with
 * `--set smart_mulligan=0` (the old "keep 2 to 5 lands") to compare. How rules work: engine/game/mulligan.ts.
 */
import { MulliganRule } from '../../engine/game/mulligan';

/** Mana that costs 0 or 1 to put out: in cEDH it counts nearly like a land. */
export const FAST_MANA = [
  'Sol Ring',
  'Mana Vault',
  'Lotus Petal',
  'Chrome Mox',
  'Mox Diamond',
  'Mox Amber',
  'Mox Opal',
  'Birds of Paradise',
  'Noble Hierarch',
  'Ignoble Hierarch',
  "Avacyn's Pilgrim",
  'Delighted Halfling',
  'Deathrite Shaman',
  'Bloom Tender',
  'Elvish Spirit Guide',
];

/** cEDH hands are judged by mana sources, not lands (Pontus, 2026-12-07): lands plus fast mana, and the lands must
 *  make the colours of the hand's spells costing 1-3 ("colours"; a green dork needs a green land). From 8,000 opening
 *  sevens of the classic list (2026-12-09, eco): 3 sources with the colours average a win on turn 6.81, without
 *  them 7.68, worse than a mulligan to six (7.44); 4 sources 6.59 and 7.14; 2 sources 7.58 even with the colours. A
 *  white or a green land adds nothing once the colours fit. The first two sevens: 3+ sources with the colours, or 4+;
 *  the six: 2+ sources. (Before: keep 2 to 5 lands.) */
export const MULLIGAN: MulliganRule = {
  fastMana: FAST_MANA,
  keep: [
    [{ sources: [3, 7], need: ['colours'] }, { sources: [4, 7] }],
    [{ sources: [3, 7], need: ['colours'] }, { sources: [4, 7] }],
    [{ sources: [2, 7] }],
  ],
  alwaysKeep: 5,
};
