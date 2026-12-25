/**
 * How the Oracle deck finds its two pieces (Thassa's Oracle, and Demonic Consultation or Tainted Pact): what each card
 * is worth to it while it digs, which tutor another tutor takes, the piles of Intuition and Gifts Ungiven, and when
 * the tutors are cast.
 */
import { CardDef, Cost } from '../../../engine/cards/cards';
import { RITUALS } from '../../../engine/cards/card-facts';
import { Candidate } from '../../../engine/game/game-types';
import { LIBRARY_EXILERS } from '../../../engine/game/oracle-combo-deck';
import { DRAW_SPELLS } from '../shared/cards';
import type { GaleOracleAlgorithmGame } from './game';
import { needsManaForTheWin } from './mana-for-the-win';

export const MUDDLE_THE_MIXTURE = 'Muddle the Mixture';
const LIM_DULS_VAULT = "Lim-Dûl's Vault";
const PERSONAL_TUTOR = 'Personal Tutor';
const MYSTICAL_TUTOR = 'Mystical Tutor';
const SPELLSEEKER = 'Spellseeker';

/** The cards that find a piece, the one we like best first. */
export const FINDERS = [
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
  'Solve the Equation',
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

const INSTANTS_TO_THE_TOP = ['Vampiric Tutor', MYSTICAL_TUTOR, LIM_DULS_VAULT];
/** Cast for a missing piece only. */
const FINDERS_OF_PIECES_ONLY = [
  MUDDLE_THE_MIXTURE,
  LIM_DULS_VAULT,
  PERSONAL_TUTOR,
];

const PIECE_VALUE = 120;
/** Both pieces held, but not the mana for them. */
const MISSING_MANA_VALUE = 110;
const FINDER_VALUE = 100;
const SPARE_FINDER_VALUE = 45;
const COUNTERSPELL_VALUE = 55;
const RITUAL_VALUE = 50;
/** As the shared candidates score a tutor while a piece is missing. */
const FINDER_SCORE = 85;
const SPARE_FINDER_SCORE = 35;
const TRANSMUTE_COST = new Cost(1, 2);
/** Lim-Dûl's Vault pays 1 life for the next five cards while we stay above this. */
const LIFE_KEPT_FROM_THE_VAULT = 20;
const VAULT_CARDS = 5;

/** A finder we need is discarded after any counterspell, the one we like least first. */
const NEEDED_FINDER_DISCARD_VALUE = 75;

export const isFinder = (card: CardDef): boolean => FINDERS.includes(card.name);

/** Can this card find one of the pieces we miss (itself, or by finding another tutor)? */
export const findsAMissingPiece = (
  game: GaleOracleAlgorithmGame,
  card: CardDef,
): boolean => isFinder(card) && game.canFinderFindAMissingPiece(card);

/** The same for the Oracle line (GaleOracleAlgorithmGame.canFinderFindAMissingPiece). */
export function findsAPieceOfTheOracleLine(
  game: GaleOracleAlgorithmGame,
  card: CardDef,
): boolean {
  return FINDERS_OF_AN_EXILER_ONLY.includes(card.name)
    ? !game.libraryExilerInHand()
    : game.winPiecesMissing().length > 0;
}

/** A piece of the win we miss, or the one we hold (Brainstorm and Chrome Mox leave it alone). */
const isPieceWeNeed = (game: GaleOracleAlgorithmGame, card: CardDef): boolean =>
  game.winPiecesMissing().includes(card.name) || game.isHeldPieceOfOurWin(card);

/** What a card is worth to a cantrip, a pile or a discard, or null when the shared value will do. The shared table
 *  knows permanents only, so without this Opt puts Demonic Tutor on the bottom. */
export function valueWhileDigging(
  game: GaleOracleAlgorithmGame,
  card: CardDef,
): number | null {
  if (isPieceWeNeed(game, card)) return PIECE_VALUE;
  const isMana = card.land !== null || card.rock || RITUALS.has(card.name);
  if (isMana && needsManaForTheWin(game)) return MISSING_MANA_VALUE;
  if (isFinder(card))
    return findsAMissingPiece(game, card) ? FINDER_VALUE : SPARE_FINDER_VALUE;
  if (game.counterspellNames.includes(card.name)) return COUNTERSPELL_VALUE;
  if (LIBRARY_EXILERS.includes(card.name)) return SPARE_FINDER_VALUE;
  if (RITUALS.has(card.name)) return RITUAL_VALUE;
  return null;
}

/** What a finder is worth to us in hand (discards, Chrome Mox's imprint). */
export function finderDiscardValue(
  game: GaleOracleAlgorithmGame,
  card: CardDef,
): number {
  return findsAMissingPiece(game, card)
    ? NEEDED_FINDER_DISCARD_VALUE + FINDERS.length - FINDERS.indexOf(card.name)
    : SPARE_FINDER_VALUE;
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
  const missingPieces = game.winPiecesMissing();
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

// ================================================================ when to cast them
/** A tutor held for the end step before our turn: its card is on top for our draw, and no opponent's turn (Etali's
 *  attack exiles the top card) comes in between. */
const isHeldForTheEndStep = (
  game: GaleOracleAlgorithmGame,
  card: CardDef,
): boolean =>
  game.config.opponents_end_step === true &&
  INSTANTS_TO_THE_TOP.includes(card.name) &&
  !canDrawTheTopCardAfter(game, card);

/** Can we also pay for a cantrip that draws the card this tutor puts on top? */
function canDrawTheTopCardAfter(
  game: GaleOracleAlgorithmGame,
  tutor: CardDef,
): boolean {
  const tutorCost = game.effectiveCost(tutor);
  return game.hand.some(
    (card) =>
      DRAW_SPELLS.includes(card.name) &&
      game.canPay(tutorCost.plus(game.effectiveCost(card)), true),
  );
}

/** What casting (or transmuting) this finder takes. */
const castFinder = (
  game: GaleOracleAlgorithmGame,
  card: CardDef,
): Pick<Candidate, 'cost' | 'isInstantOrSorcery' | 'action'> => {
  if (card.name === MUDDLE_THE_MIXTURE)
    return {
      cost: TRANSMUTE_COST,
      isInstantOrSorcery: false,
      action: () => game.transmute(card),
    };
  return {
    cost: game.effectiveCost(card),
    isInstantOrSorcery: card.isInstantOrSorcery,
    action: () =>
      card.isInstantOrSorcery
        ? game.castInstantOrSorcery(card)
        : game.castPermanent(card),
  };
};

/** The tutors in hand, on our turn. While a card we tutored for waits on top of the library nothing may shuffle it
 *  away. With both pieces held a tutor still finds a counterspell or mana, but Muddle the Mixture stays one. */
export function finderCandidates(game: GaleOracleAlgorithmGame): Candidate[] {
  if (game.isTutoredCardOnTop()) return [];
  const isPieceMissing = game.winPiecesMissing().length > 0;
  const candidates: Candidate[] = [];
  for (const card of game.hand.filter(isFinder)) {
    if (isPieceMissing && !findsAMissingPiece(game, card)) continue;
    if (!isPieceMissing && FINDERS_OF_PIECES_ONLY.includes(card.name)) continue;
    const score = isPieceMissing ? FINDER_SCORE : SPARE_FINDER_SCORE;
    const cast = castFinder(game, card);
    if (!isHeldForTheEndStep(game, card)) candidates.push({ ...cast, score });
    else if (game.manaHeldForEndStep() === 0)
      candidates.push({
        ...cast,
        score,
        action: () => game.holdManaForEndStep(cast.cost.manaValue),
      });
  }
  return candidates;
}

export const AD_NAUSEAM = 'Ad Nauseam';
/** Oracle and the exiler: what we want to have left when Ad Nauseam is cast on our own turn. */
const MANA_FOR_THE_WIN = 3;
/** Below this much life Ad Nauseam finds too little. */
const LEAST_LIFE_FOR_AD_NAUSEAM = 22;

/** Ad Nauseam for a missing piece, or null: it is not held, or we have too little life for it. */
function adNauseamWorthCasting(game: GaleOracleAlgorithmGame): CardDef | null {
  if (!game.isComboPieceMissing() || game.myLife < LEAST_LIFE_FOR_AD_NAUSEAM)
    return null;
  return game.hand.find((card) => card.name === AD_NAUSEAM) ?? null;
}

/** Ad Nauseam on our turn when mana for the win is left after it, else its mana is kept for the end step before our
 *  turn (we untap right after). */
export function adNauseamCandidates(
  game: GaleOracleAlgorithmGame,
): Candidate[] {
  const adNauseam = adNauseamWorthCasting(game);
  if (!adNauseam) return [];
  const cost = game.effectiveCost(adNauseam);
  const play = { score: FINDER_SCORE + 1, cost, isInstantOrSorcery: true };
  if (game.canPay(cost.plus(new Cost(MANA_FOR_THE_WIN)), true))
    return [{ ...play, action: () => game.castInstantOrSorcery(adNauseam) }];
  if (game.manaHeldForEndStep() >= cost.manaValue) return [];
  return [{ ...play, action: () => game.holdManaForEndStep(cost.manaValue) }];
}

/** The end step before our turn: Ad Nauseam, else the best of the instants that put a card on top (one only). */
export function endStepFinderCandidates(
  game: GaleOracleAlgorithmGame,
): Candidate[] {
  const adNauseam = adNauseamWorthCasting(game);
  if (adNauseam && game.canPay(game.effectiveCost(adNauseam), true))
    return [
      {
        score: FINDER_SCORE + 1,
        cost: game.effectiveCost(adNauseam),
        isInstantOrSorcery: true,
        action: () => game.castInstantOrSorcery(adNauseam),
      },
    ];
  if (game.isTutoredCardOnTop()) return [];
  const finder = bestFinder(
    game,
    game.hand.filter(
      (card) =>
        INSTANTS_TO_THE_TOP.includes(card.name) &&
        game.canPay(game.effectiveCost(card), true),
    ),
  );
  return finder ? [{ ...castFinder(game, finder), score: FINDER_SCORE }] : [];
}
