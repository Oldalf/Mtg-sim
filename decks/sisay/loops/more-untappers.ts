/**
 * Endless mana but no damage round: more untappers, by way of Mount Doom as a creature or Ioreth in Agatha's Soul
 * Cauldron.
 */
import { DEADPOOL } from '../../../engine/card-rules/copies';
import { MOUNT_DOOM } from '../../../engine/card-rules/untappers';
import { Permanent } from '../../../engine/game/game-types';
import { SISAY } from '../cards';
import { IORETH } from '../fetch-order';
import type { SisayGame } from '../game';
import {
  type ManaSupply,
  makeManaFrom,
  fetchWithSisay,
  canSisayFetch,
} from './mana-rounds';
import { KATILDA, putKatildasCounters } from './counter-rounds';
import { canActivateNow } from './moves';
import { DEADPOOL_TEXT_SACRIFICE, loopAbilitiesOf } from './pieces';

const BADGERMOLE_CUB = 'Badgermole Cub';

const NEOFORM = 'Neoform';

const SOUL_CAULDRON = "Agatha's Soul Cauldron";

/** With endless mana and no damage round: more copies of Ioreth's untaps, or Mount Doom as a creature (Pontus's
 *  game 2 and the Discord's lines, 2026-12-07). Deadpool enters as Badgermole Cub, whose earthbend makes Mount Doom
 *  a legendary creature (Ioreth's second untap reaches it); else Ioreth goes to the graveyard (Deadpool takes her
 *  text box and she sacrifices herself with his, or Neoform sacrifices her), Agatha's Soul Cauldron exiles her, and
 *  Katilda's counters give her untaps to each creature. True when the board changed. */
export function addUntappers(game: SisayGame, supply: ManaSupply): boolean {
  // Katilda and the Cauldron tap for their own abilities: no payment taps them first
  const before = game.loopPieceNames;
  game.loopPieceNames = [...before, KATILDA, SOUL_CAULDRON];
  try {
    const isDoomACreature = earthbendMountDoom(game, supply);
    const isIorethExiled = exileIorethWithCauldron(game, supply);
    const haveCounters =
      hasIorethInCauldron(game) && putKatildasCounters(game, supply);
    return isDoomACreature || isIorethExiled || haveCounters;
  } finally {
    game.loopPieceNames = before;
  }
}

/** Deadpool enters as Badgermole Cub (it is out): earthbend on Mount Doom. */
function earthbendMountDoom(game: SisayGame, supply: ManaSupply): boolean {
  const mountDoom = game.findPermanent(MOUNT_DOOM);
  if (!mountDoom || mountDoom.isCreature) return false;
  if (!game.isOnBattlefield(BADGERMOLE_CUB)) return false;
  if (!bringDeadpoolAs(game, BADGERMOLE_CUB, supply)) return false;
  return mountDoom.isCreature;
}

/** Deadpool enters (fetched by Sisay, or cast from hand) with this creature's text box. */
function bringDeadpoolAs(
  game: SisayGame,
  name: string,
  supply: ManaSupply,
): boolean {
  game.textBoxForDeadpool = name;
  try {
    const deadpoolInHand = game.hand.find((card) => card.name === DEADPOOL);
    if (deadpoolInHand) {
      const cost = game.effectiveCost(deadpoolInHand);
      return (
        makeManaFrom(game, supply, () => game.canPay(cost)) &&
        game.castPermanent(deadpoolInHand)
      );
    }
    return fetchWithSisay(game, DEADPOOL, supply);
  } finally {
    game.textBoxForDeadpool = null;
  }
}

/** Has the Cauldron exiled Ioreth? */
function hasIorethInCauldron(game: SisayGame): boolean {
  return game.battlefield.some((permanent) =>
    permanent.cardsExiledWithIt?.some((card) => card.name === IORETH),
  );
}

/** Ioreth into the graveyard (Deadpool's text box, else Neoform), then the Cauldron exiles her. */
function exileIorethWithCauldron(game: SisayGame, supply: ManaSupply): boolean {
  if (hasIorethInCauldron(game) || !game.isOnBattlefield(IORETH)) return false;
  if (!game.isOnBattlefield(SOUL_CAULDRON))
    fetchWithSisay(game, SOUL_CAULDRON, supply);
  const cauldron = game.findPermanent(SOUL_CAULDRON);
  if (!cauldron || cauldron.tapped) return false;
  if (!putIorethInGraveyard(game, supply)) return false;
  const counterTarget = creatureForIorethsCounter(game);
  return (
    game.activateAbility(
      cauldron,
      'exile',
      counterTarget ? [counterTarget] : [],
    ) && hasIorethInCauldron(game)
  );
}

/** Deadpool takes Ioreth's text box and she sacrifices herself with his ({3}); else Neoform sacrifices her. */
function putIorethInGraveyard(game: SisayGame, supply: ManaSupply): boolean {
  const isInGraveyard = () =>
    game.graveyard.some((card) => card.name === IORETH);
  const canBringDeadpool =
    game.hand.some((card) => card.name === DEADPOOL) ||
    canSisayFetch(game, DEADPOOL);
  if (canBringDeadpool && bringDeadpoolAs(game, IORETH, supply)) {
    const ioreth = game.findPermanent(IORETH);
    const canSacrifice = () =>
      canActivateNow(game, game.findPermanent(IORETH), DEADPOOL_TEXT_SACRIFICE);
    if (ioreth && makeManaFrom(game, supply, canSacrifice))
      game.activateAbility(ioreth, DEADPOOL_TEXT_SACRIFICE);
    return isInGraveyard();
  }
  const neoform = game.hand.find((card) => card.name === NEOFORM);
  const ioreth = game.findPermanent(IORETH);
  if (!neoform || !ioreth) return false;
  const cost = game.effectiveCost(neoform);
  if (!makeManaFrom(game, supply, () => game.canPay(cost, true))) return false;
  game.castInstantOrSorceryChoosing(neoform, ioreth);
  return isInGraveyard();
}

/** The Cauldron's counter: a legend with no loop ability (so it becomes a new untapper), Sisay last. */
function creatureForIorethsCounter(game: SisayGame): Permanent | null {
  const legends = game
    .creatures()
    .filter(
      (creature) =>
        creature.card.types.has('legendary') &&
        creature.counters <= 0 &&
        loopAbilitiesOf(game, creature).length === 0,
    );
  return (
    legends.find((creature) => creature.card.name !== SISAY) ??
    legends[0] ??
    null
  );
}
