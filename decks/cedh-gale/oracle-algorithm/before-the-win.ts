/** What we cast just before a win we can still pay for after it: Thoughtseize and Duress take an answer, Vexing Bauble
 *  and Defense Grid stop the free counterspells (Force of Will, Fierce Guardianship) that stop most of our wins. */
import { CardDef } from '../../../engine/cards/cards';
import { Candidate } from '../../../engine/game/game-types';
import { COMBO_SCORE } from '../../../engine/game/oracle-combo-deck';
import type { GaleOracleAlgorithmGame } from './game';

export const HAND_DISCARDS = ['Duress', 'Thoughtseize'];
const VEXING_BAUBLE = 'Vexing Bauble';
/** They hurt our own free spells too: held until the win is near. */
export const SHIELDS_OF_THE_WIN = [VEXING_BAUBLE, 'Defense Grid'];
/** With the win a turn away: after the tutors, before Gale. */
const SHIELD_A_TURN_AHEAD_SCORE = 70;

const castFromHand = (game: GaleOracleAlgorithmGame, card: CardDef) =>
  card.isInstantOrSorcery
    ? game.castInstantOrSorcery(card)
    : game.castPermanent(card);

/** The discard spells and shields in hand as the play before one of these winning lines, when we can pay for both. (A
 *  line of the search names no cost: it counts on all our mana.) */
export function beforeTheWinCandidates(
  game: GaleOracleAlgorithmGame,
  candidates: Candidate[],
): Candidate[] {
  const payableWins = candidates.filter(
    (candidate) => candidate.winsTheGame && candidate.cost.manaValue > 0,
  );
  const canWinAfter = (card: CardDef) =>
    payableWins.some((win) =>
      game.canPay(win.cost.plus(game.effectiveCost(card)), true),
    );
  const isCastBeforeTheWin = (card: CardDef) =>
    HAND_DISCARDS.includes(card.name) || SHIELDS_OF_THE_WIN.includes(card.name);
  return game.hand
    .filter((card) => isCastBeforeTheWin(card) && canWinAfter(card))
    .map((card) => ({
      score: COMBO_SCORE + 1,
      cost: game.effectiveCost(card),
      isInstantOrSorcery: card.isInstantOrSorcery,
      winsTheGame: true,
      action: () => castFromHand(game, card),
    }));
}

/** Vexing Bauble would counter the free artifacts we still hold (moxes, Lotus Petal). */
const isShieldInOurWay = (game: GaleOracleAlgorithmGame, shield: CardDef) =>
  shield.name === VEXING_BAUBLE &&
  game.hand.some(
    (card) => card.types.has('artifact') && card.cost.manaValue === 0,
  );

/** A shield with both pieces in hand and no mana for them yet: the win then keeps all its mana. */
export function shieldATurnAheadCandidates(
  game: GaleOracleAlgorithmGame,
): Candidate[] {
  if (game.isComboPieceMissing()) return [];
  return game.hand
    .filter(
      (card) =>
        SHIELDS_OF_THE_WIN.includes(card.name) && !isShieldInOurWay(game, card),
    )
    .map((card) => ({
      score: SHIELD_A_TURN_AHEAD_SCORE,
      cost: game.effectiveCost(card),
      isInstantOrSorcery: false,
      action: () => castFromHand(game, card),
    }));
}
