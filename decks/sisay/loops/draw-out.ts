/** The Deadpool draw-out: each round every opponent draws a card, until their libraries are empty. */
import { DEADPOOL } from '../../../engine/card-rules/copies';
import { Cost } from '../../../engine/cards/cards';
import { Permanent } from '../../../engine/game/game-types';
import {
  RANGER_CAPTAIN,
  SILENCE_PERMANENTS,
  SILENCE_SPELLS,
  SISAY,
} from '../cards';
import { EMIEL } from '../fetch-order';
import type { SisayGame } from '../game';
import { type LoopMove, canActivateNow } from './moves';
import { canSisayFetch, makeManaUntil } from './mana-rounds';
import { DEADPOOL_TEXT_SACRIFICE } from './pieces';

const DRAW_ROUNDS_PLAYED_FOR_REAL = 3;

/** The legends that stop the opponents' spells, fetched by Sisay when no Silence effect is at hand. */
const SILENCE_LEGENDS = ['Lavinia, Azorius Renegade', 'Teferi, Time Raveler'];

/** With endless mana and no damage round: the Deadpool draw-out under a Silence effect. False when it can't be
 *  played (a piece missing, no Silence effect, the mana short of a colour). */
export function playDrawOut(game: SisayGame, manaRound: LoopMove[]): boolean {
  if (game.inArena()) return false;
  fetchDrawOutPieces(game, manaRound);
  const emiel = game.findPermanent(EMIEL);
  if (!emiel || !game.findPermanent(DEADPOOL) || !game.sisay()) return false;
  if (!useSilenceEffect(game, manaRound)) return false;
  for (let round = 0; round < DRAW_ROUNDS_PLAYED_FOR_REAL; round++) {
    if (game.hasWon()) return true;
    if (!playDrawRound(game, manaRound)) return false;
  }
  game.sayHighlight(
    'endless Deadpool draws: Emiel blinks Deadpool, Sisay sacrifices herself with his text and is cast again, repeated',
  );
  game.wonWithLoop = true;
  game.wonWithDrawOut = true;
  game.eachOpponentDraws(Math.max(...game.opponentLibrarySizes));
  return game.hasWon();
}

/** Sisay fetches what the draw-out lacks: Emiel, a legend that silences (when no Silence effect is at hand), then
 *  Deadpool last (his exchange would cost Sisay her search); a Deadpool in hand is cast instead. */
function fetchDrawOutPieces(game: SisayGame, manaRound: LoopMove[]): void {
  const wanted: string[] = [];
  if (!game.isOnBattlefield(EMIEL)) wanted.push(EMIEL);
  if (!hasSilenceEffect(game)) {
    const legend = SILENCE_LEGENDS.find((name) => canSisayFetch(game, name));
    if (legend) wanted.push(legend);
  }
  const deadpoolInHand = game.hand.find((card) => card.name === DEADPOOL);
  if (!game.isOnBattlefield(DEADPOOL) && !deadpoolInHand) wanted.push(DEADPOOL);
  for (const name of wanted) {
    if (!canSisayFetch(game, name)) return;
    const canPay = () => canActivateNow(game, game.sisay(), 'search');
    if (!makeManaUntil(game, manaRound, canPay)) return;
    game.legendToFetch = name;
    try {
      game.activateAbility(game.sisay()!, 'search');
    } finally {
      game.legendToFetch = null;
    }
  }
  if (deadpoolInHand && game.hand.includes(deadpoolInHand)) {
    const cost = game.effectiveCost(deadpoolInHand);
    if (makeManaUntil(game, manaRound, () => game.canPay(cost)))
      game.castPermanent(deadpoolInHand);
  }
}

/** A Silence effect out, or one in hand. */
function hasSilenceEffect(game: SisayGame): boolean {
  return (
    SILENCE_PERMANENTS.some((name) => game.isOnBattlefield(name)) ||
    game.hand.some((card) => SILENCE_SPELLS.includes(card.name))
  );
}

/** Puts a Silence effect in place for the turn: one out already works (Ranger-Captain is sacrificed), else a spell
 *  from hand is cast. False when there is none. */
function useSilenceEffect(game: SisayGame, manaRound: LoopMove[]): boolean {
  const ranger = game.findPermanent(RANGER_CAPTAIN);
  const otherOut = SILENCE_PERMANENTS.find(
    (name) => name !== RANGER_CAPTAIN && game.isOnBattlefield(name),
  );
  if (otherOut) {
    game.say(otherOut, 'stops the opponents casting spells');
    return true;
  }
  if (ranger) {
    game.sacrifice(ranger);
    game.say(RANGER_CAPTAIN, ": the opponents can't cast noncreature spells");
    return true;
  }
  const spell = game.hand.find((card) => SILENCE_SPELLS.includes(card.name));
  if (!spell) return false;
  const cost = game.effectiveCost(spell);
  if (!makeManaUntil(game, manaRound, () => game.canPay(cost, true)))
    return false;
  return game.castInstantOrSorcery(spell);
}

/** One round: Deadpool's text onto Sisay (Emiel blinks him) unless she has it, her sacrifice, then she is cast again.
 *  False unless each opponent drew one and Sisay is back. */
function playDrawRound(game: SisayGame, manaRound: LoopMove[]): boolean {
  const librariesBefore = game.opponentLibrarySizes.slice();
  const pay = (cost: Cost) =>
    makeManaUntil(game, manaRound, () => game.canPay(cost, true));
  const payAbility = (
    permanent: Permanent,
    abilityName: string,
    chosen: Permanent[] = [],
  ) =>
    makeManaUntil(game, manaRound, () =>
      canActivateNow(game, permanent, abilityName, chosen),
    );
  if (game.sisay()?.textBoxOf?.name !== DEADPOOL) {
    const emiel = game.findPermanent(EMIEL);
    const deadpool = game.findPermanent(DEADPOOL);
    if (!emiel || !deadpool || !payAbility(emiel, 'blink', [deadpool]))
      return false;
    game.isDeadpoolExchangingWithSisay = true;
    try {
      game.activateAbility(emiel, 'blink', [deadpool]);
    } finally {
      game.isDeadpoolExchangingWithSisay = false;
    }
  }
  const sisay = game.sisay();
  if (sisay?.textBoxOf?.name !== DEADPOOL) return false;
  if (!payAbility(sisay, DEADPOOL_TEXT_SACRIFICE)) return false;
  if (!game.activateAbility(sisay, DEADPOOL_TEXT_SACRIFICE)) return false;
  const sisayCard = game.command.find((card) => card.name === SISAY);
  if (!sisayCard) return false;
  if (!pay(game.commanderCost(sisayCard, game.effectiveCost(sisayCard))))
    return false;
  if (!game.castPermanent(sisayCard, true)) return false;
  return game.opponentLibrarySizes.every(
    (size, i) => !game.isOpponentAlive(i) || size < librariesBefore[i],
  );
}
