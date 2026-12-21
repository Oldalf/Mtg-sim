/**
 * Other players' cards the engine does not cast for us yet when an effect lets us cast them (Etali's trigger, on the
 * playable exile). The cards are the nonland cards of the pod's four cEDH decks (Brigid, Kefka, Kinnan, Sisay),
 * sorted in decks/etali/stolen-cards.md: the cards there "skipped" do nothing for us or hurt us, and the ones that
 * "need a rule" do something the engine's rules don't model for us yet (their batches are step C6b-9b's point (4)).
 * Every other card is cast by its engine rules, or played by its type when it has none. Names are front faces.
 */

/** Never cast: no target but our own, an X spell with X 0, symmetric stax, or it hurts us. (Counterspells and the
 *  answer table's cards are never cast from the playable exile anyway: canPlayFromExileNow.) */
export const SKIPPED_STOLEN_CARDS: ReadonlySet<string> = new Set([
  'Dryad Arbor',
  "Legolas's Quick Reflexes",
  'Walking Ballista',
  'Vexing Bauble',
  'Chord of Calling',
  'Finale of Devastation',
  "Green Sun's Zenith",
  'Invasion of Ikoria',
  "Nature's Rhythm",
  'Flusterstorm',
  'Force of Negation',
  'Force of Will',
  'Mindbreak Trap',
  'Miscast',
  'Pact of Negation',
  'Mystic Remora',
  'Brain Freeze',
  'Redirect Lightning',
  'Underworld Breach',
  // its mana is for artifact and creature spells only, which the engine's pool can't hold apart (only Etali's own
  // Geosurge is cast, to cast Etali)
  'Geosurge',
  'Fierce Guardianship',
  'Sink into Stupor',
  'Toxic Deluge',
  'Defense Grid',
  'Demonic Consultation',
  'Tainted Pact',
  'Mental Misstep',
  'Collector Ouphe',
  'Damping Sphere',
  'Root Maze',
  'Soulless Jailer',
  'Deflecting Swat',
  'Abrupt Decay',
  'Cyclonic Rift',
]);

/** Removal of the answer table (ANSWERS), cast in a pod only, on the other opponents' best permanent: in a goldfish
 *  game its only targets are ours (canPlayFromExileNow; the hit: castAnotherPlayersCard). */
export const STOLEN_REMOVAL_CAST_IN_A_POD: ReadonlySet<string> = new Set([
  'Swords to Plowshares',
  'Into the Flood Maw',
  'Chain of Vapor',
  'Force of Vigor',
  'Pyroblast',
  'Red Elemental Blast',
]);

/** Answers (ANSWERS: never cast from the playable exile) that also have a mode that helps us, which their engine rule
 *  casts: Archdruid's Charm's search. */
export const STOLEN_ANSWERS_CAST_FOR_ANOTHER_MODE: ReadonlySet<string> =
  new Set(["Archdruid's Charm"]);

/** Not cast until the engine has their rule for us. */
export const STOLEN_CARDS_NEEDING_A_RULE: ReadonlySet<string> = new Set([
  // A: tutors and draw (Necropotence and the Sphinx stay: a draw step replacement and an extra turn step)
  'Necropotence',
  'Sphinx of the Second Sun',
]);

/** May the engine cast this card for a player who doesn't own it? */
export function canCastAnotherPlayersCard(cardName: string): boolean {
  return (
    !SKIPPED_STOLEN_CARDS.has(cardName) &&
    !STOLEN_CARDS_NEEDING_A_RULE.has(cardName)
  );
}
