/**
 * Hullbreaker Horror for two mana and 7 life: Entomb puts it in our graveyard, Reanimate brings it back. It loops with
 * two cheap artifacts at once (rock-rounds.ts). Reanimate may also come from our graveyard: an instant cast from hand
 * lets Gale cast it, but only for a creature that is there already (his trigger resolves before Entomb does).
 * Entomb also finds Banishing Knack, for Gale to cast.
 */
import { CardDef } from '../../../engine/cards/cards';
import { Candidate } from '../../../engine/game/game-types';
import { REANIMATE } from '../../../engine/game/oracle-combo-deck';
import {
  ENTOMB,
  HULLBREAKER_HORROR,
  RETURN_SPELLS,
  VALLEY_FLOODCALLER,
} from './cards';
import { cardInHand } from './gale-casts';
import type { GaleFloodcallerMillGame } from './game';
import { loopRocksAtHand } from './rock-rounds';

/** Reanimate costs life equal to the creature's mana value (7); we keep some. */
const LEAST_LIFE_TO_REANIMATE = 13;
const ROCKS_FOR_THE_LOOP = 2;
/** With the tutors: the loop may go right after. */
const REANIMATION_SCORE = 86;

export const isHullbreakerInGraveyard = (
  game: GaleFloodcallerMillGame,
): boolean => game.graveyard.some((card) => card.name === HULLBREAKER_HORROR);

export const canAffordTheLifeForHullbreaker = (
  game: GaleFloodcallerMillGame,
): boolean => game.myLife >= LEAST_LIFE_TO_REANIMATE;

/** Do we want Hullbreaker Horror back now: the artifacts for its loop are there, and the life? */
export const isHullbreakerWanted = (game: GaleFloodcallerMillGame): boolean =>
  !game.isOnBattlefield(HULLBREAKER_HORROR) &&
  canAffordTheLifeForHullbreaker(game) &&
  loopRocksAtHand(game).length >= ROCKS_FOR_THE_LOOP;

/** Gale can cast Banishing Knack from the graveyard next turn at the latest: a Floodcaller and a sorcery are there. */
const isKnackWantedInGraveyard = (game: GaleFloodcallerMillGame): boolean =>
  game.isGaleOut() &&
  game.isOnBattlefield(VALLEY_FLOODCALLER) &&
  game.hand.some((card) => card.isSorcery) &&
  ![...game.hand, ...game.graveyard].some((card) =>
    RETURN_SPELLS.includes(card.name),
  );

/** What Entomb should put into our graveyard now, or null when it should wait. */
export function entombTarget(
  game: GaleFloodcallerMillGame,
  library: CardDef[],
): CardDef | null {
  const find = (names: string[]) =>
    library.find((card) => names.includes(card.name)) ?? null;
  const isForHullbreaker =
    !!cardInHand(game, REANIMATE) &&
    !isHullbreakerInGraveyard(game) &&
    isHullbreakerWanted(game);
  const hullbreaker = isForHullbreaker ? find([HULLBREAKER_HORROR]) : null;
  if (hullbreaker) return hullbreaker;
  return isKnackWantedInGraveyard(game) ? find(RETURN_SPELLS) : null;
}

export function hullbreakerReanimationCandidates(
  game: GaleFloodcallerMillGame,
): Candidate[] {
  const candidates: Candidate[] = [];
  const cast = (card: CardDef, action: () => boolean) =>
    candidates.push({
      score: REANIMATION_SCORE,
      cost: game.effectiveCost(card),
      isInstantOrSorcery: true,
      action,
    });
  const entomb = cardInHand(game, ENTOMB);
  if (entomb && entombTarget(game, game.library))
    cast(entomb, () => game.castInstantOrSorcery(entomb));
  const reanimate = cardInHand(game, REANIMATE);
  if (reanimate && isHullbreakerInGraveyard(game) && isHullbreakerWanted(game))
    cast(reanimate, () => {
      game.isReanimatingHullbreaker = true;
      try {
        return game.castInstantOrSorcery(reanimate);
      } finally {
        game.isReanimatingHullbreaker = false;
      }
    });
  return candidates;
}
