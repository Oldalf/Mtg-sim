/** The mulligan of the Griselbrand deck: the shared rule, but a hand needs a way to get Griselbrand out. */
import { MulliganRule } from '../../../engine/game/mulligan';
import { GALE_FAST_MANA } from '../shared/mulligan';

/** Cards that find Griselbrand or put him in play, or the creature Polymorph needs. */
const GRISELBRAND_PLAN = [
  'Baral, Chief of Compliance',
  'Valley Floodcaller',
  'Wizards of Thay',
  'Bitterblossom',
  'Entomb',
  'Reanimate',
  'Animate Dead',
  'Necromancy',
  'Polymorph',
  'Show and Tell',
  'Proteus Staff',
  'Vampiric Tutor',
  'Demonic Tutor',
  'Imperial Seal',
  'Intuition',
  'Gifts Ungiven',
  'Spellseeker',
  'Mystical Tutor',
  'Personal Tutor',
  'Griselbrand',
];

export const GRISELBRAND_MULLIGAN: MulliganRule = {
  tags: { plan: GRISELBRAND_PLAN },
  fastMana: GALE_FAST_MANA,
  keep: [
    [
      { sources: [2, 7], need: ['colours', 'plan>=2'] },
      { sources: [3, 7], need: ['colours', 'plan'] },
    ],
    [
      { sources: [3, 7], need: ['colours', 'plan'] },
      { sources: [2, 7], need: ['plan>=2'] },
    ],
    [{ sources: [2, 7] }],
  ],
  alwaysKeep: 5,
};
