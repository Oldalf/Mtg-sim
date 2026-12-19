/**
 * Witherbloom's mulligan rule. Plain data: change a number below and compare with `--set smart_mulligan=0` (the old
 * "keep 2 to 5 lands"). How rules work: engine/game/mulligan.ts. The primer: keep a hand that develops creatures
 * (a mana creature on turn 1 is best) and has a payoff.
 */
import { MulliganRule } from '../../engine/game/mulligan';

/** Mana creatures that tap for mana from turn 2. */
export const MANA_CREATURES = [
  'Birds of Paradise',
  'Elvish Mystic',
  'Fyndhorn Elves',
  'Llanowar Elves',
  'Delighted Halfling',
  'Elves of Deep Shadow',
  'Deathrite Shaman',
];

/** Mana sources that are not lands: the mana creatures, the rocks and moxes. */
export const FAST_MANA = [
  ...MANA_CREATURES,
  'Sol Ring',
  'Mana Vault',
  'Chrome Mox',
  'Mox Diamond',
  'Lotus Petal',
  'Elvish Spirit Guide',
];

/** The searches that find a loop's pieces. */
export const SEARCHES = [
  'Chord of Calling',
  "Green Sun's Zenith",
  "Nature's Rhythm",
  'Finale of Devastation',
  'Demonic Tutor',
  'Vampiric Tutor',
  'Beseech the Queen',
  'Tainted Pact',
  'Entomb',
];

/** The loops' pieces (loops.ts, spell-lines.ts). */
export const LOOP_PIECES = [
  'Warren Soultrader',
  'Chatterfang, Squirrel General',
  'Sephiroth, Fabled SOLDIER',
  'Marionette Apprentice',
  'Hoarding Broodlord',
  'Razaketh, the Foulblooded',
  'Corpse Dance',
  'Sprout Swarm',
  'Saw in Half',
];

/** Attempt 0 (the first 7): three mana sources (lands, mana creatures, rocks) and a payoff (a search or a loop
 *  piece). Attempt 1 (the free mulligan's 7): three sources, or 2-5 lands. Then two sources. Measured on 8,000 games
 *  (2026-12-20): win by T5/T6/T10 9.3/20.5/57.5% against 8.5/19.6/57.4% for "keep 2-5 lands": within noise. */
export const MULLIGAN: MulliganRule = {
  fastMana: FAST_MANA,
  tags: { payoff: [...SEARCHES, ...LOOP_PIECES] },
  keep: [
    [{ sources: [3, 99], need: ['payoff'] }],
    [{ sources: [3, 99] }, { lands: [2, 5] }],
    [{ sources: [2, 99] }],
  ],
  alwaysKeep: 5,
};
