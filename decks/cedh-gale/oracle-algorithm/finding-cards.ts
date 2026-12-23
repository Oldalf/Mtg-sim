/**
 * How the Oracle deck finds its two pieces (Thassa's Oracle, and Demonic Consultation or Tainted Pact): what each card
 * is worth to it while it digs, which tutor another tutor takes, and the piles of Intuition and Gifts Ungiven.
 */
import { CardDef, Cost } from '../../../engine/cards/cards';
import { RITUALS } from '../../../engine/cards/card-facts';
import { Candidate } from '../../../engine/game/game-types';
import { LIBRARY_EXILERS } from '../../../engine/game/oracle-combo-deck';
import type { GaleOracleAlgorithmGame } from './game';

export const MUDDLE_THE_MIXTURE = 'Muddle the Mixture';
const LIM_DULS_VAULT = "Lim-Dûl's Vault";
const PERSONAL_TUTOR = 'Personal Tutor';
const MYSTICAL_TUTOR = 'Mystical Tutor';
const SPELLSEEKER = 'Spellseeker';

/** The cards that find a piece, the one we like best first. */
const FINDERS = [
  'Demonic Tutor',
  'Vampiric Tutor',
  'Imperial Seal',
  'Grim Tutor',
  SPELLSEEKER,
  MYSTICAL_TUTOR,
  MUDDLE_THE_MIXTURE,
  'Dark Petition',
  'Intuition',
  'Gifts Ungiven',
  LIM_DULS_VAULT,
  PERSONAL_TUTOR,
];
/** These find an instant or sorcery only, so never Thassa's Oracle itself. */
const FINDERS_OF_AN_EXILER_ONLY = [SPELLSEEKER, MYSTICAL_TUTOR];
/** What we may bin and still find a piece with the rest: a pile of these never loses us the game. */
const FINDERS_NOT_FOR_A_PILE = [
  'Intuition',
  'Gifts Ungiven',
  LIM_DULS_VAULT,
  PERSONAL_TUTOR,
];

const MISSING_PIECE_VALUE = 120;
const FINDER_VALUE = 100;
const SPARE_FINDER_VALUE = 45;
const COUNTERSPELL_VALUE = 55;
const RITUAL_VALUE = 50;
/** As the shared candidates score a tutor while a piece is missing. */
const FINDER_SCORE = 85;
const TRANSMUTE_COST = new Cost(1, 2);
/** Lim-Dûl's Vault pays 1 life for the next five cards while we stay above this. */
const LIFE_KEPT_FROM_THE_VAULT = 20;
const VAULT_CARDS = 5;

export const isFinder = (card: CardDef): boolean => FINDERS.includes(card.name);

/** Can this card find one of the pieces we miss (itself, or by finding another tutor)? */
export function findsAMissingPiece(
  game: GaleOracleAlgorithmGame,
  card: CardDef,
): boolean {
  if (!isFinder(card)) return false;
  return FINDERS_OF_AN_EXILER_ONLY.includes(card.name)
    ? !game.libraryExilerInHand()
    : game.oracleLinePiecesMissing().length > 0;
}

/** What a card is worth to a cantrip, a pile or a discard, or null when the shared value will do. The shared table
 *  knows permanents only, so without this Opt puts Demonic Tutor on the bottom. */
export function valueWhileDigging(
  game: GaleOracleAlgorithmGame,
  card: CardDef,
): number | null {
  if (game.oracleLinePiecesMissing().includes(card.name))
    return MISSING_PIECE_VALUE;
  if (isFinder(card))
    return findsAMissingPiece(game, card) ? FINDER_VALUE : SPARE_FINDER_VALUE;
  if (game.counterspellNames.includes(card.name)) return COUNTERSPELL_VALUE;
  if (LIBRARY_EXILERS.includes(card.name)) return SPARE_FINDER_VALUE;
  if (RITUALS.has(card.name)) return RITUAL_VALUE;
  return null;
}

/** The best of these cards that finds a missing piece, or null. */
export function bestFinder(
  game: GaleOracleAlgorithmGame,
  cards: CardDef[],
): CardDef | null {
  const useful = cards.filter((card) => findsAMissingPiece(game, card));
  return (
    FINDERS.map((name) => useful.find((card) => card.name === name)).find(
      (card) => card !== undefined,
    ) ?? null
  );
}

/** A pile (taken from the library, best first) that finds a missing piece whatever the opponent gives us: tutors
 *  only. (With the pieces themselves in it the opponent bins them, and a tutor finds none.) Null when the library
 *  holds too few tutors, or nothing is missing. */
export function takePileOfFinders(
  game: GaleOracleAlgorithmGame,
  count: number,
): CardDef[] | null {
  const pile: CardDef[] = [];
  for (let i = 0; i < count; i++) {
    const finder = bestFinder(
      game,
      game.library.filter(
        (card) =>
          !pile.includes(card) && !FINDERS_NOT_FOR_A_PILE.includes(card.name),
      ),
    );
    if (!finder) return null;
    pile.push(finder);
  }
  for (const card of pile) game.takeCard(card, 'library');
  return pile;
}

/** Lim-Dûl's Vault: we stop at the first five cards that hold a missing piece, or when life runs low. */
export function vaultWindowWithAPiece(game: GaleOracleAlgorithmGame): number {
  const missingPieces = game.oracleLinePiecesMissing();
  const mostPaid = Math.max(
    0,
    Math.min(
      game.myLife - LIFE_KEPT_FROM_THE_VAULT,
      Math.floor(game.library.length / VAULT_CARDS) - 1,
    ),
  );
  if (!missingPieces.length) return 0;
  for (let paid = 0; paid < mostPaid; paid++) {
    const window = game.library.slice(
      paid * VAULT_CARDS,
      (paid + 1) * VAULT_CARDS,
    );
    if (window.some((card) => missingPieces.includes(card.name))) return paid;
  }
  return mostPaid;
}

/** The tutors the shared candidates don't know as tutors (they would wait behind Ponder), and Muddle the Mixture's
 *  transmute: every piece but Demonic Consultation has mana value 2, and so has Demonic Tutor. */
export function finderCandidates(game: GaleOracleAlgorithmGame): Candidate[] {
  if (!game.isComboPieceMissing()) return [];
  const candidates: Candidate[] = [];
  for (const name of [PERSONAL_TUTOR, LIM_DULS_VAULT, 'Dark Petition']) {
    const card = game.hand.find((held) => held.name === name);
    if (!card) continue;
    candidates.push({
      score: FINDER_SCORE,
      cost: game.effectiveCost(card),
      isInstantOrSorcery: true,
      action: () => game.castInstantOrSorcery(card),
    });
  }
  const muddle = game.hand.find((card) => card.name === MUDDLE_THE_MIXTURE);
  if (muddle)
    candidates.push({
      score: FINDER_SCORE,
      cost: TRANSMUTE_COST,
      isInstantOrSorcery: false,
      action: () => game.transmute(muddle),
    });
  return candidates;
}
