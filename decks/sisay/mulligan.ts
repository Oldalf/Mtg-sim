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

/** Keep 2 to 5 lands. From --hands (8,000 hands, 2026-12-06): 0 or 1 land is worse than a mulligan (avg turn 10.55
 *  and 10.10, a 6 is 9.80), 2 to 5 lands better. A pickier rule (the first 7: 3 lands, or 2 with fast mana, or 1 with
 *  two fast mana) was no better: win by turn 10 57.4 against 58.1% (8,000 games, noise about 1.6). */
export const MULLIGAN: MulliganRule = {
  tags: { fast: FAST_MANA },
  keep: [[{ lands: [2, 5] }]],
  alwaysKeep: 5,
};
