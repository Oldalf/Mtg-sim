/**
 * Witherbloom's lines of spells (primer lines 2 and 3), declared when their cards are ready like the loops in loops.ts.
 * All need Witherbloom and four creatures: affinity makes Corpse Dance with buyback, Entomb, Lively Dirge with both
 * modes and Demonic Tutor cost {B} each.
 *
 *   entomb  Corpse Dance and Entomb in hand: Entomb Eternal Witness, Corpse Dance returns it and it picks up Entomb;
 *           Entomb Soultrader, Corpse Dance returns it; from then on each round sacrifices Witness for a Treasure that
 *           pays Corpse Dance, and Witness picks up a ritual that pays the next Entomb: the drain ends it.
 *   dirge   Lively Dirge (both modes) and Corpse Dance in hand: Dirge puts Witness into the graveyard and returns it,
 *           Witness picks up Dirge; again for Soultrader; Corpse Dance returns Witness for the next Dirge: the drain.
 *   tutor   Demonic Tutor alone (about six black mana) or Beseech the Queen (three lands, six creatures, three black
 *           mana): Dirge, Witness and Saw in Half pick each other up, a ritual pays, and Demonic Tutor comes back
 *           again and again to find whatever the win needs. K'rrik pays each {B} with 2 life.
 */
import {
  CORPSE_DANCE,
  ENTOMB,
  ETERNAL_WITNESS,
  MARIONETTE_APPRENTICE,
  SAW_IN_HALF,
  SEPHIROTH,
  WARREN_SOULTRADER,
  WITHERBLOOM,
} from './cards';
import type { WitherbloomGame } from './game';
import {
  LoopLine,
  WinPlan,
  biggestOpponentLife,
  isInHand,
  isInLibrary,
  isOut,
  isStillReachable,
} from './pieces';
import { Cost } from '../../engine/cards/cards';

const LIVELY_DIRGE = 'Lively Dirge';
const DEMONIC_TUTOR = 'Demonic Tutor';
const BESEECH_THE_QUEEN = 'Beseech the Queen';
const KRRIK = "K'rrik, Son of Yawgmoth";
const LOOP_RITUALS = ['Dark Ritual', 'Cabal Ritual', 'Culling the Weak'];

/** Witherbloom and this many creatures make each spell of the lines cost {B}. */
const CREATURES_FOR_THE_LINES = 4;
/** The black mana each line needs before its first ritual (primer: Entomb, Corpse Dance, Entomb, Corpse Dance, Entomb;
 *  three Dirges; six for Demonic Tutor, three for Beseech the Queen). */
const BLACK_FOR_ENTOMB_LINE = 5;
const BLACK_FOR_DIRGE_LINE = 3;
const BLACK_FOR_DEMONIC_TUTOR_LINE = 6;
const BLACK_FOR_BESEECH_LINE = 3;
/** Beseech the Queen finds the cards of the line with three lands; it needs six creatures for {B} costs. */
const LANDS_FOR_BESEECH_LINE = 3;
const CREATURES_FOR_BESEECH_LINE = 6;
/** K'rrik pays a {B} with this much life. */
const LIFE_FOR_A_BLACK_WITH_KRRIK = 2;
/** The life the lines spend on Soultrader's Treasures before the drain makes them neutral. */
const LIFE_FOR_THE_LINES = 5;

/** Can we pay this many {B} now (or with life, K'rrik out)? */
function canPayBlack(game: WitherbloomGame, amount: number): boolean {
  if (game.canPay(new Cost(0, 0, amount), true)) return true;
  return (
    isOut(game, KRRIK) &&
    game.myLife - amount * LIFE_FOR_A_BLACK_WITH_KRRIK >= LIFE_FOR_THE_LINES
  );
}

/** The drain the line ends with: Sephiroth, or Marionette Apprentice while our life is half the biggest opponent's. */
function reachableDrain(game: WitherbloomGame): string | null {
  if (isStillReachable(game, SEPHIROTH)) return SEPHIROTH;
  const marionetteWorks =
    game.myLife * 2 >= biggestOpponentLife(game) &&
    isStillReachable(game, MARIONETTE_APPRENTICE);
  return marionetteWorks ? MARIONETTE_APPRENTICE : null;
}

/** Soultrader out, or in the library for the line to find. */
function isSoultraderReachable(game: WitherbloomGame): boolean {
  return isOut(game, WARREN_SOULTRADER) || isInLibrary(game, WARREN_SOULTRADER);
}

function planOf(
  line: LoopLine,
  drain: string,
  castDuringWin: string[],
): WinPlan {
  return { line, drain, castDuringWin, lifeCost: 0 };
}

function entombLine(game: WitherbloomGame, drain: string): WinPlan | null {
  if (!isInHand(game, CORPSE_DANCE) || !isInHand(game, ENTOMB)) return null;
  if (!isInLibrary(game, ETERNAL_WITNESS)) return null;
  if (!LOOP_RITUALS.some((name) => isInLibrary(game, name))) return null;
  if (!canPayBlack(game, BLACK_FOR_ENTOMB_LINE)) return null;
  return planOf('entomb', drain, [ENTOMB, CORPSE_DANCE]);
}

function dirgeLine(game: WitherbloomGame, drain: string): WinPlan | null {
  if (!isInHand(game, LIVELY_DIRGE) || !isInHand(game, CORPSE_DANCE))
    return null;
  if (!isInLibrary(game, ETERNAL_WITNESS)) return null;
  if (!canPayBlack(game, BLACK_FOR_DIRGE_LINE)) return null;
  return planOf('dirge', drain, [LIVELY_DIRGE, CORPSE_DANCE]);
}

function tutorLine(game: WitherbloomGame, drain: string): WinPlan | null {
  const piecesInLibrary =
    isInLibrary(game, LIVELY_DIRGE) &&
    isInLibrary(game, ETERNAL_WITNESS) &&
    isInLibrary(game, SAW_IN_HALF) &&
    ['Cabal Ritual', 'Culling the Weak'].some((name) =>
      isInLibrary(game, name),
    );
  if (!piecesInLibrary) return null;
  if (
    isInHand(game, DEMONIC_TUTOR) &&
    canPayBlack(game, BLACK_FOR_DEMONIC_TUTOR_LINE)
  )
    return planOf('tutor', drain, [DEMONIC_TUTOR]);
  const beseechWorks =
    isInHand(game, BESEECH_THE_QUEEN) &&
    game.landsOnBattlefield().length >= LANDS_FOR_BESEECH_LINE &&
    game.creatures().length >= CREATURES_FOR_BESEECH_LINE &&
    canPayBlack(game, BLACK_FOR_BESEECH_LINE);
  return beseechWorks ? planOf('tutor', drain, [BESEECH_THE_QUEEN]) : null;
}

/** The line of spells that wins now, or null. */
export function spellLine(game: WitherbloomGame): WinPlan | null {
  if (!isOut(game, WITHERBLOOM) || game.myLife < LIFE_FOR_THE_LINES)
    return null;
  // each line puts its cards into the graveyard to use them again: Yawgmoth's Will exiles them
  if (game.isGraveyardReplacedByExile()) return null;
  if (game.creatures().length < CREATURES_FOR_THE_LINES) return null;
  if (!isSoultraderReachable(game)) return null;
  const drain = reachableDrain(game);
  if (!drain) return null;
  return (
    entombLine(game, drain) ?? dirgeLine(game, drain) ?? tutorLine(game, drain)
  );
}
