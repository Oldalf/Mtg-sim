/** Both pieces in hand but not the mana for them ({U}{U}{B} or {1}{U}{U}{B}): what the tutors and cantrips look for
 *  then. And which moxes make mana. */
import {
  CardDef,
  coloursOf,
  get as getCard,
} from '../../../engine/cards/cards';
import {
  Candidate,
  emptyPool,
  Permanent,
} from '../../../engine/game/game-types';
import type { GaleOracleAlgorithmGame } from './game';

const LOTUS_PETAL = 'Lotus Petal';
const LAND_A_FETCH_FINDS = 'Watery Grave';
/** They don't untap in our untap step. */
const ROCKS_THAT_STAY_TAPPED = ['Mana Vault', 'Grim Monolith'];

/** Could our permanents pay for both pieces next turn, with this permanent added? */
function canPayForTheWinNextTurn(
  game: GaleOracleAlgorithmGame,
  added: Permanent | null,
): boolean {
  const oracle = game.oracleInHand();
  const exiler = game.libraryExilerInHand();
  if (!oracle || !exiler) return false;
  const tappedNow = game.battlefield.filter(
    (permanent) =>
      permanent.tapped && !ROCKS_THAT_STAY_TAPPED.includes(permanent.card.name),
  );
  const poolNow = game.pool;
  for (const permanent of tappedNow) permanent.tapped = false;
  game.pool = emptyPool();
  if (added) game.battlefield.push(added);
  const isPayable = game.canPay(
    game.effectiveCost(oracle).plus(game.effectiveCost(exiler)),
    true,
  );
  if (added) game.battlefield.pop();
  game.pool = poolNow;
  for (const permanent of tappedNow) permanent.tapped = true;
  return isPayable;
}

/** The land a land card puts out for us, untapped, or null: a fetch land finds a shock land. */
function untappedLandFrom(
  game: GaleOracleAlgorithmGame,
  card: CardDef,
): Permanent | null {
  if (card.land?.special === 'fetch') {
    const dual = getCard(LAND_A_FETCH_FINDS);
    return new Permanent(dual, dual.land);
  }
  return card.land !== null && !game.entersTapped(card)
    ? new Permanent(card, card.land)
    : null;
}

/** Do we hold both pieces, with no land in hand that would pay for them next turn? */
export function needsManaForTheWin(game: GaleOracleAlgorithmGame): boolean {
  if (!game.oracleInHand() || !game.libraryExilerInHand()) return false;
  return (
    !canPayForTheWinNextTurn(game, null) &&
    !game.hand.some((card) => {
      const land = untappedLandFrom(game, card);
      return land !== null && canPayForTheWinNextTurn(game, land);
    })
  );
}

/** The card among these that pays for the win next turn: an untapped land when we have none to play, else Lotus
 *  Petal; null when no single card does. */
export function mostNeededManaCard(
  game: GaleOracleAlgorithmGame,
  candidates: CardDef[],
): CardDef | null {
  const hasLandToPlay = game.hand.some((card) => card.land !== null);
  const isPaying = (card: CardDef): boolean => {
    if (card.name === LOTUS_PETAL)
      return canPayForTheWinNextTurn(game, new Permanent(card));
    const land = hasLandToPlay ? null : untappedLandFrom(game, card);
    return land !== null && canPayForTheWinNextTurn(game, land);
  };
  return candidates.find(isPaying) ?? null;
}

const MOX_DIAMOND = 'Mox Diamond';
const CHROME_MOX = 'Chrome Mox';
export const MOXES_WITH_A_COST = [MOX_DIAMOND, CHROME_MOX];

/** Chrome Mox waits for a coloured card that is no piece of the win, Mox Diamond for a land: they make no mana
 *  without. */
function isMoxWorthCasting(game: GaleOracleAlgorithmGame, mox: CardDef) {
  if (mox.name === MOX_DIAMOND)
    return game.hand.some((card) => card.land !== null);
  return game.hand.some(
    (card) =>
      card.land === null &&
      !card.types.has('artifact') &&
      coloursOf(card).length > 0 &&
      card !== game.oracleInHand() &&
      card !== game.libraryExilerInHand(),
  );
}

export const moxCandidates = (game: GaleOracleAlgorithmGame): Candidate[] =>
  game.hand
    .filter(
      (card) =>
        MOXES_WITH_A_COST.includes(card.name) && isMoxWorthCasting(game, card),
    )
    .map((mox) => ({
      score: game.battlefieldValue(mox),
      cost: game.effectiveCost(mox),
      isInstantOrSorcery: false,
      action: () => game.castPermanent(mox),
    }));
