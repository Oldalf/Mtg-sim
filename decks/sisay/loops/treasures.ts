/** Warren Soultrader and Chatterfang: Squirrels sacrificed for Treasures, which pay Sisay's search for Liliana. */
import { CardDef } from '../../../engine/cards/cards';
import { Permanent } from '../../../engine/game/game-types';
import { CHATTERFANG, LILIANA, WARREN_SOULTRADER } from '../cards';
import type { SisayGame } from '../game';
import { quietCopy, canActivateNow } from './moves';
import { canSisayFetch } from './mana-rounds';
import { creatureToSacrificeForTreasure, loopPieces } from './pieces';

/** Soultrader, Chatterfang and Liliana: each Squirrel sacrificed makes a Treasure and a Squirrel, and the life paid
 *  comes back (Pontus, 2026-12-07). */
export function hasSquirrelTreasures(game: SisayGame): boolean {
  return (
    game.isOnBattlefield(WARREN_SOULTRADER) &&
    game.isOnBattlefield(CHATTERFANG) &&
    game.isOnBattlefield(LILIANA)
  );
}

/** Soultrader out: is Chatterfang the legend that wins? With Liliana out he makes the Treasures endless; without
 *  her, the Treasures may pay Sisay's next search, for her (Pontus's game 3). Tried on a copy of the game. */
export function doesChatterfangStartTheTreasures(
  game: SisayGame,
  chatterfang: CardDef,
): boolean {
  if (
    !game.isOnBattlefield(WARREN_SOULTRADER) ||
    game.isOnBattlefield(CHATTERFANG)
  )
    return false;
  if (game.isOnBattlefield(LILIANA)) return true;
  const copy = quietCopy(game);
  copy.putOntoBattlefield(new Permanent(chatterfang, null, false));
  fetchLilianaWithTreasures(copy);
  return copy.isOnBattlefield(LILIANA);
}

/** Soultrader and Chatterfang out, and enough life and creatures for the Treasures that pay Sisay's search for
 *  Liliana. */
export function canTreasuresPayForLiliana(game: SisayGame): boolean {
  if (
    !game.isOnBattlefield(WARREN_SOULTRADER) ||
    !game.isOnBattlefield(CHATTERFANG) ||
    game.isOnBattlefield(LILIANA)
  )
    return false;
  const copy = quietCopy(game);
  fetchLilianaWithTreasures(copy);
  return copy.isOnBattlefield(LILIANA);
}

/** Our life kept when Soultrader pays life for Treasures without Liliana. */
const LIFE_KEPT_FOR_TREASURES = 10;

/** Soultrader and Chatterfang without Liliana: each Squirrel sacrificed is a Treasure for 1 life. Enough of them pay
 *  Sisay's search for Liliana, and then the Treasures cost no life (Pontus, 2026-12-07). */
export function fetchLilianaWithTreasures(game: SisayGame): void {
  const sisay = game.sisay();
  if (
    !sisay ||
    game.isOnBattlefield(LILIANA) ||
    !game.isOnBattlefield(WARREN_SOULTRADER) ||
    !game.isOnBattlefield(CHATTERFANG) ||
    !canSisayFetch(game, LILIANA)
  )
    return;
  const canSearch = (position: SisayGame) =>
    canActivateNow(position, position.sisay(), 'search');
  // on a copy first: are there life and Squirrels enough?
  if (!makeTreasuresUntil(quietCopy(game), canSearch)) return;
  makeTreasuresUntil(game, canSearch);
  game.legendToFetch = LILIANA;
  try {
    game.activateAbility(sisay, 'search');
  } finally {
    game.legendToFetch = null;
  }
}

/** Soultrader sacrifices Squirrels for Treasures (1 life each) until `canPayNow`. False if it never can. */
function makeTreasuresUntil(
  game: SisayGame,
  canPayNow: (position: SisayGame) => boolean,
): boolean {
  const soultrader = game.findPermanent(WARREN_SOULTRADER);
  if (!soultrader) return false;
  while (!canPayNow(game)) {
    const squirrel = creatureToSacrificeForTreasure(game, loopPieces(game));
    if (!squirrel || game.myLife <= LIFE_KEPT_FOR_TREASURES) return false;
    if (!game.activateAbility(soultrader, 'treasure', [squirrel])) return false;
  }
  return true;
}
