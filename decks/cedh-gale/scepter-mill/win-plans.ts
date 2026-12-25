/**
 * Which win the tutors look for: the Scepter loop or Thassa's Oracle. The Scepter loop needs its three cards and two
 * mana from nonland permanents, the Oracle line two cards; the Scepter goes first while it misses at most
 * `scepter_head_start` cards more.
 */
import { CardDef } from '../../../engine/cards/cards';
import {
  DRAMATIC_REVERSAL,
  ISOCHRON_SCEPTER,
} from '../../../engine/card-rules/isochron-scepter';
import {
  BRAIN_FREEZE,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import type { GaleScepterMillGame } from './game';
import {
  nonlandManaMade,
  scepterWithReversal,
  tutorForBrainFreeze,
} from './scepter-loop';

/** What a round of the loop costs. */
const MANA_OF_A_ROUND = 2;
/** The rocks a tutor takes for the loop's mana, the best first (each pays for a round alone). */
const ROCKS_FOR_THE_LOOP = ['Sol Ring', 'Mana Vault', 'Grim Monolith'];
/** The cheap rocks in hand that count as mana for the loop. */
const NET_MANA_OF_ROCKS_IN_HAND: Record<string, number> = {
  'Sol Ring': 2,
  'Mana Vault': 3,
  'Grim Monolith': 3,
  'Chrome Mox': 1,
  'Mox Diamond': 1,
  'Arcane Signet': 1,
  'Dimir Signet': 1,
  'Fellwar Stone': 1,
  'Talisman of Dominance': 1,
  'Mind Stone': 1,
  'Thought Vessel': 1,
};

export interface WinPlan {
  /** The cards the plan misses (one of several names may do). */
  names: string[];
  /** How many cards it misses; Infinity when it can't be done any more. */
  missingCount: number;
}
const IMPOSSIBLE: WinPlan = { names: [], missingCount: Infinity };

const isInHand = (game: GaleScepterMillGame, name: string) =>
  game.hand.some((card) => card.name === name);

const isInLibrary = (game: GaleScepterMillGame, name: string) =>
  game.library.some((card) => card.name === name);

/** The nonland mana we have or hold for the loop. */
const manaForTheLoop = (game: GaleScepterMillGame): number =>
  nonlandManaMade(game) +
  game.hand.reduce(
    (total, card) => total + (NET_MANA_OF_ROCKS_IN_HAND[card.name] ?? 0),
    0,
  );

export function scepterPlan(game: GaleScepterMillGame): WinPlan {
  const isScepterReady = !!scepterWithReversal(game);
  const missing: string[] = [];
  if (!isScepterReady)
    for (const name of [ISOCHRON_SCEPTER, DRAMATIC_REVERSAL])
      if (!isInHand(game, name)) missing.push(name);
  if (!isInHand(game, BRAIN_FREEZE)) {
    // (a tutor in hand finds it during the loop, once the other cards are there)
    if (missing.length || !tutorForBrainFreeze(game))
      missing.push(BRAIN_FREEZE);
  }
  if (missing.some((name) => !isInLibrary(game, name))) return IMPOSSIBLE;
  if (manaForTheLoop(game) >= MANA_OF_A_ROUND)
    return { names: missing, missingCount: missing.length };
  const rocks = ROCKS_FOR_THE_LOOP.filter((name) => isInLibrary(game, name));
  return {
    names: [...missing, ...rocks],
    missingCount: missing.length + 1,
  };
}

/** `names`: the pieces the Oracle deck would look for (GaleOracleAlgorithmGame.winPiecesMissing). */
export function oraclePlan(
  game: GaleScepterMillGame,
  names: string[],
): WinPlan {
  if (!game.hasOracle() && !isInLibrary(game, THASSAS_ORACLE))
    return IMPOSSIBLE;
  const isExilerMissing = !game.libraryExilerInHand();
  if (isExilerMissing && !names.some((name) => isInLibrary(game, name)))
    return IMPOSSIBLE;
  return {
    names,
    missingCount: (game.hasOracle() ? 0 : 1) + (isExilerMissing ? 1 : 0),
  };
}

/** The two plans, the one to go for first. */
export function plansInOrder(
  game: GaleScepterMillGame,
  scepter: WinPlan,
  oracle: WinPlan,
): WinPlan[] {
  const headStart = game.config.scepter_head_start as number;
  if (scepter.missingCount === Infinity) return [oracle, scepter];
  return scepter.missingCount <= oracle.missingCount + headStart
    ? [scepter, oracle]
    : [oracle, scepter];
}

/** What each tutor may search for; the tutors not named here find any card. */
const TUTOR_FINDS: Record<string, (card: CardDef) => boolean> = {
  Spellseeker: (card) => card.isInstantOrSorcery && card.manaValue <= 2,
  'Mystical Tutor': (card) => card.isInstantOrSorcery,
  'Solve the Equation': (card) => card.isInstantOrSorcery,
  'Personal Tutor': (card) => card.isSorcery,
  'Muddle the Mixture': (card) => card.manaValue === 2,
};

/** Can this tutor find one of these cards in our library? */
export function canFindOneOf(
  game: GaleScepterMillGame,
  tutor: CardDef,
  names: string[],
): boolean {
  const mayFind = TUTOR_FINDS[tutor.name] ?? (() => true);
  return game.library.some(
    (card) => names.includes(card.name) && mayFind(card),
  );
}
