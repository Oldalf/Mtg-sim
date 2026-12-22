import { MELOKU, SORATAMI_MINDSWEEPER, RETURNERS, UYO } from './cards';
import type { AesiGame } from './game';
import { RETURN_LANDS } from '../../engine/card-rules/moonfolk';
import { Permanent } from '../../engine/game/game-types';
import { firstMin } from '../../engine/util/lists';

// ---------------------------------------------------------------- actions
/** A Moonfolk returns a land that comes back untapped (a tapped one first; an untapped one is tapped for mana
 *  first), and we play it again: a landfall trigger. */
export function bounceAndReplayLand(
  game: AesiGame,
  permanent: Permanent,
): boolean {
  const basics = game
    .landsOnBattlefield()
    .filter((otherPermanent) => game.untappedLand(otherPermanent.card));
  if (!basics.length) return false;
  let land = basics.find((otherPermanent) => otherPermanent.tapped) ?? null;
  if (!land) {
    land = basics[0];
    if (game.manaSourceKind(land)) game.tap(land, 'N'); // float its mana first
  }
  if (!game.activateAbility(permanent, RETURN_LANDS, [land])) return false;
  return game.playLandVia(null, land.card);
}

/** Meloku in the second main phase: a tapped basic becomes an Illusion (the land is replayed next turn). */
export function melokuEndOfTurn(game: AesiGame): boolean {
  const meloku = game.findPermanent(MELOKU);
  const land = game
    .landsOnBattlefield()
    .find((permanent) => permanent.tapped && permanent.land!.basic);
  if (!meloku || !land) return false;
  return game.activateAbility(meloku, RETURN_LANDS, [land]);
}

/** Moonfolk offering: the least useful moonfolk (not a loop piece). */
export function chooseOfferingFodder(game: AesiGame): Permanent | null {
  const keepers = new Set([
    MELOKU,
    UYO,
    SORATAMI_MINDSWEEPER,
    'Oboro Breezecaller',
  ]);
  const permanents = game.battlefield.filter(
    (permanent) =>
      RETURNERS[permanent.card.name] && !keepers.has(permanent.card.name),
  );
  return permanents.length
    ? firstMin(permanents, (permanent) => game.battlefieldValue(permanent.card))
    : null;
}
