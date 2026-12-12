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
  'Swords to Plowshares',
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
  'Final Fortune',
  'Brain Freeze',
  'Redirect Lightning',
  'Underworld Breach',
  'Fierce Guardianship',
  'Pyroblast',
  'Red Elemental Blast',
  'Sink into Stupor',
  'Toxic Deluge',
  'Defense Grid',
  'Demonic Consultation',
  'Tainted Pact',
  'Mental Misstep',
  'Force of Vigor',
  'Into the Flood Maw',
  'Collector Ouphe',
  'Damping Sphere',
  'Root Maze',
  'Soulless Jailer',
  'Deflecting Swat',
  'Abrupt Decay',
  'Cyclonic Rift',
  // an answer of the answer table: canPlayFromExileNow never casts it, and bouncing our own Etali to replay it is the
  // plan's choice, not a free cast's
  'Chain of Vapor',
]);

/** Not cast until the engine has their rule for us (or, for the last three, until the deck's plan decides). */
export const STOLEN_CARDS_NEEDING_A_RULE: ReadonlySet<string> = new Set([
  // A: tutors and draw
  'Disciple of Freyalise',
  "Archdruid's Charm",
  'Brightglass Gearhulk',
  'Ranger of Eos',
  'Recruiter of the Guard',
  'Borne Upon a Wind',
  'Gitaxian Probe',
  'Necropotence',
  'Wishclaw Talisman',
  'Sphinx of the Second Sun',
  'Woodland Bellower',
  // D: pod protection
  'Grand Abolisher',
  'Jennifer Walters',
  "Orim's Chant",
  'Silence',
  'Veil of Summer',
  'Voice of Victory',
  // E: counter our own spell
  "An Offer You Can't Refuse",
  'Swan Song',
  // the plan decides (point (3)): with Etali our only creature, the sacrifice would take Etali; the pact's upkeep
  // cost loses the game when it can't be paid
  'Eldritch Evolution',
  'Diabolic Intent',
  "Summoner's Pact",
]);

/** May the engine cast this card for a player who doesn't own it? */
export function canCastAnotherPlayersCard(cardName: string): boolean {
  return (
    !SKIPPED_STOLEN_CARDS.has(cardName) &&
    !STOLEN_CARDS_NEEDING_A_RULE.has(cardName)
  );
}
