/**
 * More ways to pay for the Thassa's Oracle win than the engine's own candidates:
 *   - with the mana for a counterspell set aside, so the lands left over can still pay for it;
 *   - Beseech the Mirror, bargained, casts Oracle for free: the exiler needs no blue mana then;
 *   - after Vexing Bauble (a spell cast with no mana is countered) or Defense Grid: most counterspells of a cEDH table
 *     are free;
 *   - Oracle herself is tapped for the exiler's mana while her trigger waits (Springleaf Drum, Holdout Settlement).
 */
import { CardDef, Cost, get as getCard } from '../../../engine/cards/cards';
import { Candidate, Permanent } from '../../../engine/game/game-types';
import {
  COMBO_SCORE,
  oracleComboCandidates,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import { firstMin } from '../../../engine/util/lists';
import {
  BESEECH_THE_MIRROR,
  CREATURE_TAPPERS,
  HAUNTED_ONE,
  PROTECTION_ARTIFACTS,
} from './cards';
import type { GaleHauntedUndyingGame } from './game';

/** Pays for several spells at once and keeps the mana in the pool: one after the other, the first could take the
 *  colour the next one needs. */
function payIntoPool(game: GaleHauntedUndyingGame, cost: Cost): boolean {
  if (!game.pay(cost, true)) return false;
  game.pool.U += cost.blue;
  game.pool.B += cost.black;
  game.pool.C += cost.generic;
  return true;
}

export function oracleLineCandidates(
  game: GaleHauntedUndyingGame,
): Candidate[] {
  return [
    ...winsWithACounterspellPaidFor(game),
    ...winWithBeseech(game),
    ...winByTappingOracle(game),
  ];
}

/** The counterspells in hand that cost mana now, the cheapest first. */
function counterspellCosts(game: GaleHauntedUndyingGame): Cost[] {
  return game
    .counterspellsWeCanCast()
    .map((card) => game.answerCost(card))
    .filter((cost) => cost.manaValue > 0 && cost.hybrid.length === 0)
    .sort((first, second) => first.manaValue - second.manaValue);
}

function winsWithACounterspellPaidFor(
  game: GaleHauntedUndyingGame,
): Candidate[] {
  const counterCosts = counterspellCosts(game);
  if (!counterCosts.length) return [];
  return oracleComboCandidates(game).flatMap((win) => {
    const totalCost = counterCosts
      .map((counterCost) => win.cost.plus(counterCost))
      .find((cost) => game.canPay(cost, true));
    if (!totalCost) return [];
    return [
      {
        ...win,
        score: COMBO_SCORE + 1,
        cost: totalCost,
        isPaidInItsAction: true,
        action: () => payIntoPool(game, totalCost) && win.action(),
      },
    ];
  });
}

/** The artifact or enchantment Beseech the Mirror's bargain costs us least: a tapped one first. */
function bargainFodder(game: GaleHauntedUndyingGame): Permanent | null {
  const fodder = game.battlefield.filter(
    (permanent) =>
      permanent.card.name !== HAUNTED_ONE &&
      permanent.land === null &&
      (permanent.token ||
        permanent.card.types.has('artifact') ||
        permanent.card.types.has('enchantment')),
  );
  return fodder.length
    ? firstMin(
        fodder,
        (permanent) =>
          game.battlefieldValue(permanent.card) + (permanent.tapped ? 0 : 1000),
      )
    : null;
}

function winWithBeseech(game: GaleHauntedUndyingGame): Candidate[] {
  const beseech = game.hand.find((card) => card.name === BESEECH_THE_MIRROR);
  const exiler = game.libraryExilerInHand();
  const isOracleInLibrary = game.library.some(
    (card) => card.name === THASSAS_ORACLE,
  );
  if (!beseech || !exiler || !isOracleInLibrary || !bargainFodder(game))
    return [];
  const cost = game.effectiveCost(beseech).plus(game.effectiveCost(exiler));
  return [
    {
      score: COMBO_SCORE,
      cost,
      isInstantOrSorcery: true,
      isPaidInItsAction: true,
      winsTheGame: true,
      action: () => castBeseechForOracle(game, beseech, exiler),
    },
  ];
}

function castBeseechForOracle(
  game: GaleHauntedUndyingGame,
  beseech: CardDef,
  exiler: CardDef,
): boolean {
  // (Oracle is cast with no mana spent: Vexing Bauble would counter her)
  const isFreeSpellAllowed = game.isSpellAllowedByStax(
    getCard(THASSAS_ORACLE),
    new Cost(),
    true,
  );
  if (!isFreeSpellAllowed) return false;
  const beseechCost = game.effectiveCost(beseech);
  if (!game.pay(game.effectiveCost(exiler).plus(beseechCost), true))
    return false;
  game.pool.B += beseechCost.black;
  game.pool.C += beseechCost.generic;
  game.oracleCameBy = 'cast';
  game.exilerForOracleTrigger = exiler;
  game.plannedChoices = [{ kind: 'find', card: THASSAS_ORACLE }];
  try {
    // (chosen after paying: a rock tapped for the mana goes first)
    return game.castInstantOrSorceryChoosing(beseech, bargainFodder(game)!);
  } finally {
    game.plannedChoices = null;
    game.exilerForOracleTrigger = null;
  }
}

/** Two blue mana, and a permanent that taps a creature for mana: Oracle pays for the exiler as her trigger waits. */
function winByTappingOracle(game: GaleHauntedUndyingGame): Candidate[] {
  const oracle = game.oracleInHand();
  const exiler = game.libraryExilerInHand();
  const tapper = game.battlefield.find(
    (permanent) =>
      !permanent.tapped && CREATURE_TAPPERS.includes(permanent.card.name),
  );
  if (!oracle || !exiler || !tapper) return [];
  const oracleCost = game.effectiveCost(oracle);
  if (game.canPay(oracleCost.plus(game.effectiveCost(exiler)), true)) return [];
  return [
    {
      score: COMBO_SCORE - 1,
      cost: oracleCost,
      isInstantOrSorcery: false,
      isPaidInItsAction: true,
      winsTheGame: true,
      action: () => {
        tapper.tapped = true;
        game.oracleCameBy = 'cast';
        game.exilerPaidForByTappingOracle = exiler;
        try {
          return game.castPermanent(oracle) && game.hasWon();
        } finally {
          game.exilerPaidForByTappingOracle = null;
        }
      },
    },
  ];
}

/** Each win again with Vexing Bauble or Defense Grid cast before it, when there is mana for both. */
export function withProtectionArtifactFirst(
  game: GaleHauntedUndyingGame,
  candidates: Candidate[],
): Candidate[] {
  if (!game.isPodGame()) return candidates;
  const wins = candidates.filter((candidate) => candidate.winsTheGame);
  const protectedWins = PROTECTION_ARTIFACTS.flatMap((name) => {
    const artifact = game.hand.find((card) => card.name === name);
    if (!artifact) return [];
    return wins.map((win) => {
      const cost = win.cost.plus(game.effectiveCost(artifact));
      return {
        ...win,
        score: win.score + 2,
        cost,
        isPaidInItsAction: true,
        action: () =>
          payIntoPool(game, cost) &&
          game.castPermanent(artifact) &&
          win.action(),
      };
    });
  }).filter((win) => game.canPay(win.cost, true));
  return [...protectedWins, ...candidates];
}
