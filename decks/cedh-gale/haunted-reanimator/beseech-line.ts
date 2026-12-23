/**
 * Beseech the Mirror, bargained (an artifact, enchantment or token sacrificed): the card it finds is cast for free, so
 * it is a winning line with one piece in hand.
 *   - The library exiler in hand: Beseech casts Thassa's Oracle, the exiler answers her trigger. 5 mana.
 *   - Thassa's Oracle in hand: Beseech casts Demonic Consultation, then we cast her. 6 mana.
 */
import { areSpellsWithoutManaCountered } from '../../../engine/game/stax-effects';
import { CardDef, Cost } from '../../../engine/cards/cards';
import { Candidate, Permanent } from '../../../engine/game/game-types';
import {
  COMBO_SCORE,
  DEMONIC_CONSULTATION,
  TAINTED_PACT,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import { LineCardName } from '../shared/line-cards';
import { BESEECH_THE_MIRROR } from './card-names';
import type { GaleHauntedReanimatorGame } from './game';

/** What the bargain takes: a tapped artifact first (its mana is spent), then anything else it accepts. */
function permanentToBargain(game: GaleHauntedReanimatorGame): Permanent | null {
  const accepted = game.battlefield.filter(
    (permanent) =>
      permanent.token ||
      permanent.card.types.has('artifact') ||
      permanent.card.types.has('enchantment'),
  );
  return accepted.find((permanent) => permanent.tapped) ?? accepted[0] ?? null;
}

/** Casts Beseech for its paid mana and bargains; it finds this card and casts it for free. */
function castBargained(
  game: GaleHauntedReanimatorGame,
  beseech: CardDef,
  cardToFind: LineCardName,
): boolean {
  const bargained = permanentToBargain(game);
  if (!bargained) return false;
  game.plannedChoices = [{ kind: 'find', card: cardToFind }];
  try {
    return game.castInstantOrSorceryChoosing(beseech, bargained);
  } finally {
    game.plannedChoices = null;
  }
}

/** Pays for both spells at once, so neither takes the colours of the other; these costs then wait in the pool. */
function payTogether(
  game: GaleHauntedReanimatorGame,
  paidNow: Cost,
  waitingInPool: Cost,
): boolean {
  if (!game.pay(paidNow.plus(waitingInPool), true)) return false;
  game.pool.U += waitingInPool.blue;
  game.pool.B += waitingInPool.black;
  game.pool.C += waitingInPool.generic;
  return true;
}

function playForOracle(
  game: GaleHauntedReanimatorGame,
  beseech: CardDef,
  exiler: CardDef,
): boolean {
  const exilerCost = game.effectiveCost(exiler);
  if (!payTogether(game, exilerCost, game.effectiveCost(beseech))) return false;
  game.oracleCameBy = 'cast';
  game.exilerForOracleTrigger = exiler;
  try {
    return castBargained(game, beseech, THASSAS_ORACLE);
  } finally {
    game.exilerForOracleTrigger = null;
  }
}

function playForExiler(
  game: GaleHauntedReanimatorGame,
  beseech: CardDef,
  oracle: CardDef,
  exilerName: LineCardName,
): boolean {
  const bothCosts = game
    .effectiveCost(beseech)
    .plus(game.effectiveCost(oracle));
  if (!payTogether(game, new Cost(), bothCosts)) return false;
  if (!castBargained(game, beseech, exilerName)) return false;
  // (countered: the library is still there, and Oracle is kept)
  if (game.library.length > 0) return true;
  game.oracleCameBy = 'cast';
  return game.castPermanent(oracle);
}

/** The line Beseech makes with the piece in hand; none without something to sacrifice, or when an opponent's Vexing
 *  Bauble would counter the free spell. */
export function beseechLineCandidates(
  game: GaleHauntedReanimatorGame,
): Candidate[] {
  const beseech = game.hand.find((card) => card.name === BESEECH_THE_MIRROR);
  if (!beseech || !permanentToBargain(game) || !game.isWinAllowedNow())
    return [];
  if (areSpellsWithoutManaCountered(game)) return [];
  const isInLibrary = (name: string) =>
    game.library.some((card) => card.name === name);
  const oracle = game.oracleInHand();
  const exiler = game.libraryExilerInHand();
  if (oracle && exiler) return []; // (the shorter line)
  const beseechCost = game.effectiveCost(beseech);
  const winWith = (partner: CardDef, action: () => boolean): Candidate => ({
    score: COMBO_SCORE - 2,
    cost: beseechCost.plus(game.effectiveCost(partner)),
    isInstantOrSorcery: true,
    isPaidInItsAction: true,
    winsTheGame: true,
    action,
  });
  if (exiler && isInLibrary(THASSAS_ORACLE))
    return [winWith(exiler, () => playForOracle(game, beseech, exiler))];
  const exilerName = ([DEMONIC_CONSULTATION, TAINTED_PACT] as const).find(
    isInLibrary,
  );
  if (oracle && exilerName)
    return [
      winWith(oracle, () => playForExiler(game, beseech, oracle, exilerName)),
    ];
  return [];
}
