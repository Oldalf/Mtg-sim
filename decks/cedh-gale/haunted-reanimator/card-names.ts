/** Card names of the Haunted One deck: the Wizard engine, the reanimator part and the Archaeomancer loop. */
export const HAUNTED_ONE = 'Haunted One';
export const SPELLSEEKER = 'Spellseeker';
export const ARCHAEOMANCER = 'Archaeomancer';
export const SAW_IN_HALF = 'Saw in Half';
export const CULLING_THE_WEAK = 'Culling the Weak';
export const BRAIN_FREEZE = 'Brain Freeze';
export const ENTOMB = 'Entomb';
export const SPRINGLEAF_DRUM = 'Springleaf Drum';
export const BARAL = 'Baral, Chief of Compliance';
export const SCHOLAR_OF_THE_AGES = 'Scholar of the Ages';
export const BESEECH_THE_MIRROR = 'Beseech the Mirror';
export const DEFENSE_GRID = 'Defense Grid';
export const GRISELBRAND = 'Griselbrand';

/** Spells that bring a creature back from the graveyard (the deck picks which creature: reanimationValue). */
export const REANIMATION_SPELLS = ['Reanimate', 'Animate Dead', 'Persist'];

/** Thassa's Oracle has mana value 2 and is not legendary: any of them returns her. The cheapest first. */
export const SORCERIES_THAT_BRING_ORACLE_BACK = [
  'Reanimate',
  'Unearth',
  'Persist',
];
export const SPELLS_THAT_BRING_ORACLE_BACK = [
  ...SORCERIES_THAT_BRING_ORACLE_BACK,
  'Animate Dead',
];

/** Creatures worth reanimating, best first: they find or return spells when they enter. */
export const REANIMATION_TARGETS = [
  SCHOLAR_OF_THE_AGES,
  SPELLSEEKER,
  ARCHAEOMANCER,
  GRISELBRAND,
];

/** Creatures whose enter trigger was their work, or that do little: the ones Diabolic Intent may take. */
export const SPARE_CREATURES = [
  'Viscera Seer',
  SPELLSEEKER,
  'Snapcaster Mage',
  ARCHAEOMANCER,
  SCHOLAR_OF_THE_AGES,
  'Orcish Bowmasters',
  'Orc Army',
  "Thassa's Oracle",
];

export const HAUNTED_ONE_KNOWN_CARDS = [
  HAUNTED_ONE,
  SPELLSEEKER,
  ARCHAEOMANCER,
  SAW_IN_HALF,
  CULLING_THE_WEAK,
  ENTOMB,
  SPRINGLEAF_DRUM,
  BARAL,
  SCHOLAR_OF_THE_AGES,
  GRISELBRAND,
  DEFENSE_GRID,
  ...REANIMATION_SPELLS,
];
