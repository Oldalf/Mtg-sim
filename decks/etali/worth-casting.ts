/**
 * When Etali's deck casts a card that may cost it more than it gives (Eldritch Evolution, Wheel of Fortune, Summoner's
 * Pact), and its choice of what to play from the playable exile and in what order: the group Etali's trigger exiles,
 * and Harnfel's and Jeska's Will's cards.
 */
import { ELDRITCH_EVOLUTION, LOOP_PIECES, WHEEL_OF_FORTUNE } from './cards';
import type { EtaliGame } from './game';
import { CardDef } from '../../engine/cards/cards';
import { EXTRA_TURN_SPELLS } from '../../engine/card-rules/extra-turn-spells';
import { PROTECTION_CARDS } from '../../engine/card-rules/protection';
import { isTutor } from '../../engine/game/cedh-measures';
import { SKIPPED_STOLEN_CARDS } from '../../engine/game/stolen-cards';
import { UNDERWORLD_BREACH } from '../../engine/game/alternative-casts';
import { hasBreachWheelPieces } from './breach-wheel-loop';
import {
  canPlayFromExileNow,
  castAndCounterOurOwnSpell,
  isInItsOwnersExile,
  type PlayableExileEntry,
} from '../../engine/game/playable-exile';
import { ANSWERS } from '../../engine/game/answers';
import { COUNTERS } from '../../engine/cards/card-facts';
import { sortDesc } from '../../engine/util/lists';

/** Wheel of Fortune is cast when the hand holds at most this many other cards. */
const MOST_CARDS_THROWN_AWAY_BY_WHEEL = 2;
const DIABOLIC_INTENT = 'Diabolic Intent';
const SUMMONERS_PACT = "Summoner's Pact";
/** What Summoner's Pact costs at our next upkeep: {2}{G}{G}. */
const PACT_MANA = 4;
const PACT_GREEN_MANA = 2;
/** The tutors that sacrifice a creature: cast after the stolen creatures, which can go instead of Etali. */
const SACRIFICE_TUTORS = [ELDRITCH_EVOLUTION, DIABOLIC_INTENT];
/** Cards that stop the opponents' answers this turn (engine/card-rules/protection.ts). */
const PROTECTION_CARD_NAMES = new Set(
  PROTECTION_CARDS.flatMap((rules) => rules.names),
);
/** Mana abilities and Treasures in a card's text ("Add {R}", "Add one mana of any color", "create a Treasure"). */
const MAKES_MANA = /\badd (\{|one mana|two mana|three mana|x mana)|treasure/i;

/** Eldritch Evolution sacrifices a creature (game.creatureToSacrificeForSpell: not Etali, unless Hellkite Courser can
 *  bring it back at once) and must find a creature card of up to its mana value plus 2. */
export function isEvolutionWorthCasting(
  game: EtaliGame,
  evolution: CardDef,
): boolean {
  const sacrificed = game.creatureToSacrificeForSpell(evolution);
  if (!sacrificed) return false;
  const maximumManaValue = sacrificed.card.manaValue + 2;
  return game.library.some(
    (card) => card.isCreature && card.manaValue <= maximumManaValue,
  );
}

/** Wheel of Fortune refills the hand: only when it throws away little (two other cards or fewer) and none of them is
 *  a piece of a loop. */
export function isWheelWorthCasting(game: EtaliGame): boolean {
  const otherCards = game.hand.filter((card) => card.name !== WHEEL_OF_FORTUNE);
  return (
    otherCards.length <= MOST_CARDS_THROWN_AWAY_BY_WHEEL &&
    !otherCards.some((card) => LOOP_PIECES.includes(card.name))
  );
}

/** Could we pay {2}{G}{G} for each pact at our next upkeep (or lose the game)? Counted from the mana sources that
 *  untap and stay: lands, rocks, dorks; not Treasures, Lotus Petal or Mana Vault. */
export function canPayPactsAtNextUpkeep(game: EtaliGame): boolean {
  const pactsDue = game.costsDueAtNextUpkeep.length + 1;
  let mana = 0;
  let greenMana = 0;
  for (const permanent of game.battlefield) {
    const kind = game.manaSourceKind(permanent, true);
    if (!kind || game.isExpendableManaSource(permanent)) continue;
    if (permanent.card.name === 'Mana Vault') continue;
    const amount = Number(/\d+$/.exec(kind)?.[0] ?? 1);
    mana += amount;
    if (/[GA]/.test(kind)) greenMana += amount;
  }
  return (
    mana >= PACT_MANA * pactsDue && greenMana >= PACT_GREEN_MANA * pactsDue
  );
}

/** Is the entry's card worth playing now? Not a card skipped when stolen (ours too: Underworld Breach, Deflecting
 *  Swat), nor a costly card at a bad time. Checked as each card is cast, after the ones before it. */
export function isWorthPlayingFromExile(
  game: EtaliGame,
  entry: PlayableExileEntry,
): boolean {
  const card = entry.card;
  // the primer: a flipped Breach with Wheel of Fortune and Jeska's Will (or Lion's Eye Diamond) at hand starts the
  // storm (breach-wheel-loop.ts)
  if (card.name === UNDERWORLD_BREACH)
    return (
      hasBreachWheelPieces(game) && !game.isOnBattlefield(UNDERWORLD_BREACH)
    );
  if (SKIPPED_STOLEN_CARDS.has(card.name))
    return game.canUseSkippedStolenCard(card);
  // Final Fortune and Last Chance lose the game: only when the extra turn wins (engine/game/extra-turns.ts)
  if (EXTRA_TURN_SPELLS.has(card.name)) return false;
  if (card.name === ELDRITCH_EVOLUTION)
    return isEvolutionWorthCasting(game, card);
  if (card.name === WHEEL_OF_FORTUNE) return isWheelWorthCasting(game);
  if (card.name === SUMMONERS_PACT) return canPayPactsAtNextUpkeep(game);
  return true;
}

/** The order the playable exile's cards are played in: protection first (Silence, Grand Abolisher: the opponents
 *  can't answer what follows), then mana, then tutors (through tutorTarget), then the rest, and the sacrifice tutors
 *  last. */
function playOrder(card: CardDef): number {
  if (PROTECTION_CARD_NAMES.has(card.name)) return -1;
  if (SACRIFICE_TUTORS.includes(card.name)) return 3;
  if (card.land !== null || card.rock || MAKES_MANA.test(card.oracle)) return 0;
  if (isTutor(card)) return 1;
  return 2;
}

/** The entries worth playing, in play order (best first within each kind, as the default). A sacrifice tutor is kept
 *  even with no creature to sacrifice yet: the stolen creatures cast before it may pay (checked as it is cast). */
export function orderEntriesToPlayFromExile(
  game: EtaliGame,
  entries: readonly PlayableExileEntry[],
): PlayableExileEntry[] {
  const playable = entries.filter(
    (entry) =>
      SACRIFICE_TUTORS.includes(entry.card.name) ||
      canPlayFromExileNow(game, entry),
  );
  return sortDesc(playable, (entry) => game.cardValue(entry.card))
    .filter((entry) => isWorthPlayingFromExile(game, entry))
    .sort((first, second) => playOrder(first.card) - playOrder(second.card));
}

/** The counterspells Etali turns on a spell of its own group for value, and the spells each may target. */
const COUNTERSPELLS_FOR_VALUE: Record<string, (card: CardDef) => boolean> = {
  // 2 Treasures: any noncreature spell
  "An Offer You Can't Refuse": (card) => !card.isCreature,
  // a 2/2 flying Bird: an instant, sorcery or enchantment spell
  'Swan Song': (card) =>
    card.isInstantOrSorcery || card.types.has('enchantment'),
};

/** Is the entry's card one we would skip anyway (worth nothing to us), and castable with no target of its own (not a
 *  counterspell, nor targeted removal: a board wipe is fine)? Then it costs us nothing to cast it only to counter it. */
function isSpellWeWouldSkip(
  game: EtaliGame,
  entry: PlayableExileEntry,
): boolean {
  const card = entry.card;
  return (
    card.land === null &&
    !COUNTERS.has(card.name) &&
    (ANSWERS[card.name]?.kind ?? 'wipe') === 'wipe' &&
    orderEntriesToPlayFromExile(game, [entry]).length === 0
  );
}

/** Etali's group holds An Offer You Can't Refuse or Swan Song: each counters a spell of the group we would skip
 *  anyway, so its reward is free. Without such a spell it is skipped (a spell we would cast is worth more than 2
 *  Treasures or a Bird). */
export function counterOurOwnSpellsForValue(
  game: EtaliGame,
  group: number,
): void {
  if (!game.canCastSpells()) return;
  for (const [counterspellName, canTarget] of Object.entries(
    COUNTERSPELLS_FOR_VALUE,
  )) {
    // (an entry's card may have left exile some other way: only the ones still there)
    const entriesOfGroup = game.playableExile.filter(
      (entry) => entry.group === group && isInItsOwnersExile(game, entry),
    );
    const counterspell = entriesOfGroup.find(
      (entry) => entry.card.name === counterspellName,
    );
    if (!counterspell) continue;
    const target = entriesOfGroup.find(
      (entry) =>
        entry !== counterspell &&
        canTarget(entry.card) &&
        isSpellWeWouldSkip(game, entry),
    );
    if (target) castAndCounterOurOwnSpell(game, target, counterspell);
  }
}
