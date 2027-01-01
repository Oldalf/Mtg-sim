/** Winning with endless mana by Katilda's +1/+1 counters, then the attack. */
import type { SisayGame } from '../game';
import {
  type ManaSupply,
  worksFromHere,
  MANA_ROUNDS_BEFORE_DAMAGE_SEARCH,
  makeManaUntil,
  fetchWithSisay,
  makeManaFrom,
} from './mana-rounds';
import { findRound } from './find-round';
import { playMoves, quietCopy, describeMoves, canActivateNow } from './moves';
import { positionOf } from './position';
import { COUNTERS } from './pieces';

export const KATILDA = 'Katilda, Dawnhart Prime';

/** How many counters "endless" counters are when the rounds are shortcut. */
const ENDLESS_COUNTERS = 1000;

const COUNTER_ROUNDS_PLAYED_FOR_REAL = 3;

/** Katilda's counters for ever (Pontus, 2026-12-07): her ability untapped by Ioreth's copies (she is a legendary
 *  creature, so Ioreth and Marvin taking turns is enough). Three rounds for real, then each creature gets
 *  ENDLESS_COUNTERS; the attack (combat, Samut's haste) does the rest. True when the counters were made. */
export function playCounterRounds(
  game: SisayGame,
  supply: ManaSupply,
): boolean {
  if (!game.isOnBattlefield(KATILDA)) return false;
  if (!worksFromHere(game, supply.round)) {
    const found = findRound(game, 'mana');
    if (!found || !playMoves(game, found.setup)) return false;
    supply.round = found.repeat;
  }
  const manaRound = supply.round;
  game.isLookingForCounters = true;
  const before = game.loopPieceNames;
  game.loopPieceNames = [...before, KATILDA];
  try {
    const withMana = quietCopy(game);
    for (let rounds = 0; rounds < MANA_ROUNDS_BEFORE_DAMAGE_SEARCH; rounds++)
      playMoves(withMana, manaRound);
    const counterRound = findRound(withMana, 'counters');
    if (!counterRound) return false;
    if (!playMoves(game, counterRound.setup)) return false;
    for (let round = 0; round < COUNTER_ROUNDS_PLAYED_FOR_REAL; round++) {
      const canPlayRound = () =>
        worksFromHere(game, [...counterRound.repeat, ...manaRound]);
      if (!makeManaUntil(game, manaRound, canPlayRound)) return false;
      const countersBefore = positionOf(game).counters;
      if (!playMoves(game, counterRound.repeat)) return false;
      if (positionOf(game).counters <= countersBefore) return false;
    }
    for (const creature of game.creatures())
      game.addCounters(creature, ENDLESS_COUNTERS);
    game.sayHighlight(
      `endless +1/+1 counters: ${describeMoves(counterRound.repeat)}, repeated`,
    );
    game.madeEndlessCounters = true;
    return true;
  } finally {
    game.isLookingForCounters = false;
    game.loopPieceNames = before;
  }
}

/** Katilda (fetched if needed) puts a +1/+1 counter on each creature: each gets the Cauldron's Ioreth. */
export function putKatildasCounters(
  game: SisayGame,
  supply: ManaSupply,
): boolean {
  if (!game.isOnBattlefield(KATILDA)) fetchWithSisay(game, KATILDA, supply);
  const katilda = game.findPermanent(KATILDA);
  if (!katilda) return false;
  const canActivate = () =>
    canActivateNow(game, game.findPermanent(KATILDA), COUNTERS);
  if (!makeManaFrom(game, supply, canActivate)) return false;
  return game.activateAbility(katilda, COUNTERS);
}
