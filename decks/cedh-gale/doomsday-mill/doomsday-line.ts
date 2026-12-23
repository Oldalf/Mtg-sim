/**
 * Doomsday (primer: PRIMER.txt, win line 4). A Doomsday that wins this turn is a line of the shared search
 * (../shared/line-search.ts), and so is the finish once a pile is our library. This file adds the Doomsday that wins
 * next turn: cast now, with the pile the same search finds for our next turn (pileToWinNextTurn). With Valley
 * Floodcaller or Wizards of Thay out it is also cast in the end step of the opponent before us.
 */
import { CardDef } from '../../../engine/cards/cards';
import { Candidate } from '../../../engine/game/game-types';
import { mayCastWithFlash } from '../../../engine/game/instant-speed';
import {
  COMBO_SCORE,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import { sortDesc } from '../../../engine/util/lists';
import {
  hasLineNextTurn,
  pileToWinNextTurn,
  winningLineCandidatesWithPile,
} from '../shared/line-player';
import { DOOMSDAY } from '../shared/line-search';
import type { GaleDoomsdayMillGame } from './game';

/** Below every line that wins this turn. */
const DOOMSDAY_FOR_NEXT_TURN_SCORE = COMBO_SCORE - 2;
const PILE_SIZE = 5;
/** What the opponents may still do to us before the turn we win. */
const LIFE_KEPT_WITH_NECROPOTENCE = 5;

export function pileNamesForNextTurn(
  game: GaleDoomsdayMillGame,
): string[] | null {
  if (game.skipsOurDrawStep()) return pileForNecropotence(game);
  const isScionDrawActive =
    game.isGaleOut() && game.isOnBattlefield('Scion of Halaster');
  return pileToWinNextTurn(game, isScionDrawActive);
}

/** Necropotence skips our draw step, but at the end of this turn we pay 5 life for the whole pile: Thassa's Oracle wins
 *  next turn from an empty library, and the other four cards (counterspells) protect it. */
function pileForNecropotence(game: GaleDoomsdayMillGame): string[] | null {
  const lifeAfterDoomsday = Math.floor(game.myLife / 2);
  if (lifeAfterDoomsday - PILE_SIZE < LIFE_KEPT_WITH_NECROPOTENCE) return null;
  return game.oracleInHand() ? [] : [THASSAS_ORACLE];
}

/** The five cards of the pile: the ones named, and in the other places the best of the rest as fillers. */
export function pileCards(
  names: string[],
  candidates: CardDef[],
  fillerValue: (card: CardDef) => number,
): CardDef[] {
  const left = candidates.slice();
  const take = (card: CardDef | undefined): CardDef | null =>
    card ? left.splice(left.indexOf(card), 1)[0] : null;
  const named = names.map((name) =>
    take(left.find((card) => card.name === name)),
  );
  const fillers = sortDesc(left, fillerValue);
  const pile = named.map((card) => card ?? fillers.shift());
  while (pile.length < PILE_SIZE && fillers.length) pile.push(fillers.shift());
  return pile.filter((card) => card !== undefined);
}

/** One card of each name, as far as they are among `cards`. */
export function cardsNamed(names: string[], cards: CardDef[]): CardDef[] {
  return names
    .map((name) => cards.find((card) => card.name === name))
    .filter((card) => card !== undefined);
}

function castDoomsday(game: GaleDoomsdayMillGame, pile: string[]): boolean {
  const doomsday = game.hand.find((card) => card.name === DOOMSDAY);
  if (!doomsday) return false;
  game.plannedDoomsdayPile = pile;
  try {
    return game.castInstantOrSorcery(doomsday);
  } finally {
    game.plannedDoomsdayPile = null;
  }
}

/** Doomsday now, to win next turn (none when we can already win next turn without it). */
function doomsdayForNextTurnCandidates(
  game: GaleDoomsdayMillGame,
): Candidate[] {
  const doomsday = game.hand.find((card) => card.name === DOOMSDAY);
  if (!doomsday || !game.isWinAllowedNow() || hasLineNextTurn(game)) return [];
  const pile = pileNamesForNextTurn(game);
  if (!pile) return [];
  return [
    {
      score: DOOMSDAY_FOR_NEXT_TURN_SCORE,
      cost: game.effectiveCost(doomsday),
      isInstantOrSorcery: true,
      isPaidInItsAction: true,
      action: () => castDoomsday(game, pile),
    },
  ];
}

/** Main phase: the finish when a pile is our library, else Doomsday for next turn. */
export function doomsdayCandidates(game: GaleDoomsdayMillGame): Candidate[] {
  if (!game.isDoomsdayPileInLibrary())
    return doomsdayForNextTurnCandidates(game);
  return game.isWinAllowedNow()
    ? winningLineCandidatesWithPile(game, game.library)
    : [];
}

/** The end step of the opponent before us: with a flash enabler out, Doomsday now and the finish on our turn. */
export function doomsdayEndStepCandidates(
  game: GaleDoomsdayMillGame,
): Candidate[] {
  const doomsday = game.hand.find((card) => card.name === DOOMSDAY);
  return doomsday && mayCastWithFlash(game, doomsday)
    ? doomsdayForNextTurnCandidates(game)
    : [];
}
