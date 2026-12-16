/**
 * Land-search spells (Rampant Growth, Cultivate, Farseek...): what they do is a card fact (LAND_SEARCH in
 * card-facts.ts), which lands to take is the deck's choice (GameCore.chooseLandToFetch).
 */
import { CardDef } from '../cards/cards';
import { LAND_SEARCH, LandKind } from '../cards/card-facts';
import type { GameCore } from './game-core';

/** Plays a land-search spell. Returns false if the spell isn't one. */
export function resolveLandSearch(game: GameCore, spell: CardDef): boolean {
  const search = LAND_SEARCH[spell.name];
  if (!search) return false;
  for (let i = 0; i < (search.landsToSacrifice ?? 0); i++)
    sacrificeLandForSearch(game);
  // every land it takes is one search
  game.searchLibrary(() => {
    for (let i = 0; i < search.landCount; i++) {
      const toHand = search.toHand || (search.secondLandToHand && i === 1);
      fetchLand(game, search.kind, search.tapped, !!toHand);
    }
  });
  return true;
}

export function isLandOfKind(card: CardDef, kind: LandKind): boolean {
  const landInfo = card.land;
  if (!landInfo) return false;
  if (kind === 'basic') return !!landInfo.basic;
  if (kind === 'forest') return !!landInfo.forest;
  if (kind === 'plains') return !!landInfo.plains;
  if (kind === 'types')
    return !!(
      landInfo.plains ||
      landInfo.island ||
      landInfo.swamp ||
      landInfo.mountain
    );
  return true;
}

/** Searches the library for a land of this kind (the deck picks which), then shuffles. It goes to the hand, or onto
 *  the battlefield (tapped when the spell says so or the land always enters tapped). Returns the land, or null. A
 *  card that takes several lands in one search calls it inside game.searchLibrary. */
export function fetchLand(
  game: GameCore,
  kind: LandKind,
  tapped: boolean,
  toHand = false,
): CardDef | null {
  // "you may search": not into Ob Nixilis, Unshackled
  if (game.avoidsSearchingLibrary()) return null;
  return game.searchLibrary(() => {
    const candidates = game.library.filter((card) => isLandOfKind(card, kind));
    if (!candidates.length) return null;
    const pick =
      kind === 'any'
        ? game.chooseAnyLandToFetch(candidates, toHand)
        : game.chooseLandToFetch(candidates, toHand);
    if (game.opponentTakesFoundCard(pick)) return null;
    game.takeCardIfThere(pick, 'library');
    if (toHand) {
      game.shuffle();
      game.putCard(pick, 'hand');
    } else {
      const entersTapped =
        tapped || game.entersTapped(pick) || pick.land!.etb === 'tapped';
      game.putSearchedLand(pick, entersTapped);
    }
    return pick;
  });
}

const BASIC_LAND_TYPES = [
  'plains',
  'island',
  'swamp',
  'mountain',
  'forest',
] as const;

function sharesBasicLandType(card: CardDef, otherCard: CardDef): boolean {
  return BASIC_LAND_TYPES.some(
    (landType) => card.land?.[landType] && otherCard.land?.[landType],
  );
}

/** "Search for up to `count` basic land cards that share a land type" (Myriad Landscape), onto the battlefield: the
 *  first among the basics whose type has `count` in the library (any basic when none has), then basics that share a
 *  type with it. The deck picks each (chooseLandToFetch). */
export function fetchBasicsSharingALandType(
  game: GameCore,
  count: number,
  tapped: boolean,
): void {
  if (game.avoidsSearchingLibrary()) return;
  game.searchLibrary(() => {
    const basics = game.library.filter((card) => card.land?.basic);
    const withEnoughOfType = basics.filter(
      (card) =>
        basics.filter((otherCard) => sharesBasicLandType(card, otherCard))
          .length >= count,
    );
    let candidates = withEnoughOfType.length ? withEnoughOfType : basics;
    for (let i = 0; i < count && candidates.length; i++) {
      const pick = game.chooseLandToFetch(candidates, false);
      if (game.opponentTakesFoundCard(pick)) return;
      game.takeCardIfThere(pick, 'library');
      game.putSearchedLand(pick, tapped || game.entersTapped(pick));
      candidates = game.library.filter(
        (card) => card.land?.basic && sharesBasicLandType(card, pick),
      );
    }
  });
}

/** Sacrifices a land for a spell's cost: a basic, tapped ones first. It goes to the graveyard. */
function sacrificeLandForSearch(game: GameCore): void {
  const permanent =
    game
      .landsOnBattlefield()
      .filter((basicLand) => basicLand.land?.basic)
      .sort((first, second) => +second.tapped - +first.tapped)[0] ??
    game.landsOnBattlefield()[0];
  if (permanent && game.takeFromBattlefieldIfThere(permanent))
    game.toGraveyard(permanent.card);
}
