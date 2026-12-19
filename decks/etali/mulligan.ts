/**
 * Etali's mulligan rule. Plain data: change a number below and compare with `--set smart_mulligan=0` (the old "keep
 * 2 to 5 lands"). How rules work: engine/game/mulligan.ts.
 */
import { MulliganRule } from '../../engine/game/mulligan';
import type { OpeningHandLine } from './etali-line';

/** The primer's mulligan (setting primer_mulligan=1, game.ts): the slowest line to Etali (etali-line.ts) that each
 *  attempt keeps; the last entry is used for later attempts. A 5-card hand is always kept (alwaysKeep below). */
export const SLOWEST_LINE_KEPT: OpeningHandLine[] = [
  'turn 2',
  'turn 2',
  'turn 2 drawing a land',
];

/** The mana each card adds on turn 2, the turn the primer casts Etali (7 mana): a rock or dork cast on turn 1, a
 *  ritual's net gain, the extra mana of a land that makes two. Lands count one each (two by turn 2). */
const MANA_ON_TURN_TWO: Record<string, number> = {
  'Ancient Tomb': 1,
  'City of Traitors': 1,
  'Crystal Vein': 1,
  'Sol Ring': 2,
  'Mana Vault': 3,
  'Grim Monolith': 2,
  'Chrome Mox': 1,
  'Mox Diamond': 1,
  'Lotus Petal': 1,
  'Birds of Paradise': 1,
  'Delighted Halfling': 1,
  'Tinder Wall': 1,
  'Elvish Spirit Guide': 1,
  'Simian Spirit Guide': 1,
  "Lion's Eye Diamond": 3,
  'Desperate Ritual': 1,
  'Pyretic Ritual': 1,
  'Rite of Flame': 1,
  'Seething Song': 2,
  Geosurge: 3,
  "Jeska's Will": 4,
};

/** The rule before the primer's mulligan (primer_mulligan=0): count the hand's mana for turn 2. */
export const MULLIGAN: MulliganRule = {
  manaOnTurn: { turn: 2, cards: MANA_ON_TURN_TWO },
  tags: {
    combo: [
      'Food Chain',
      'Squee, the Immortal',
      'Gamble',
      'Worldly Tutor',
      'Imperial Recruiter',
      'Eldritch Evolution',
    ],
  },
  keep: [
    [{ mana: [5, 99] }, { mana: [3, 99], need: ['combo'] }],
    [{ mana: [5, 99] }, { mana: [3, 99], need: ['combo'] }],
    [{ mana: [3, 99] }],
  ],
  alwaysKeep: 5,
};
