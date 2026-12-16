/**
 * Playing cards from our graveyard by a permanent's permission (Muldrotha, the Gravetide: "During each of your turns,
 * you may play a land and cast a permanent spell of each permanent type from your graveyard"). The permanent's rule
 * names the types (`typesPlayableFromGraveyard`); each type is used once a turn for each such permanent. The deck
 * decides what to cast (`permanentCardsCastableFromGraveyard`, then `castPermanentFromGraveyard`); the land is
 * played with the turn's land drop (land-play.ts asks `landsPlayableFromGraveyard`).
 */
import type { CardDef } from '../cards/cards';
import { rulesOf } from '../card-rules/card-rules';
import type { GameCore } from './game-core';
import type { Permanent } from './game-types';

/** The order a card of several permanent types uses its permission in: creature last, the type most cards need. */
const TYPES_TO_USE_FIRST = [
  'planeswalker',
  'battle',
  'enchantment',
  'artifact',
  'creature',
];

/** Our permanent that still lets us play a card of this type from our graveyard this turn, or null. */
function permissionToPlayFromGraveyard(
  game: GameCore,
  typeName: string,
): Permanent | null {
  if (!game.isOurTurn()) return null;
  return (
    game.battlefield.find(
      (permanent) =>
        rulesOf(permanent.card)?.typesPlayableFromGraveyard?.includes(
          typeName,
        ) && !hasUsedThisTurn(game, permanent, typeName),
    ) ?? null
  );
}

function hasUsedThisTurn(
  game: GameCore,
  permanent: Permanent,
  typeName: string,
): boolean {
  return (
    permanent.graveyardPlays?.turn === game.turn &&
    permanent.graveyardPlays.types.includes(typeName)
  );
}

function usePermission(
  game: GameCore,
  permanent: Permanent,
  typeName: string,
): void {
  if (permanent.graveyardPlays?.turn !== game.turn)
    permanent.graveyardPlays = { turn: game.turn, types: [] };
  permanent.graveyardPlays.types.push(typeName);
}

/** The type a nonland card would be cast as from our graveyard now, with the permanent that allows it, or null. */
function permissionToCast(
  game: GameCore,
  card: CardDef,
): { permanent: Permanent; typeName: string } | null {
  if (card.isInstantOrSorcery || card.land !== null) return null;
  if (!game.mayCastFromOutsideHand()) return null;
  for (const typeName of TYPES_TO_USE_FIRST) {
    if (!card.types.has(typeName)) continue;
    const permanent = permissionToPlayFromGraveyard(game, typeName);
    if (permanent) return { permanent, typeName };
  }
  return null;
}

/** The land cards in our graveyard we may play now (a land drop is still needed). */
export function landsPlayableFromGraveyard(game: GameCore): CardDef[] {
  if (!permissionToPlayFromGraveyard(game, 'land')) return [];
  return game.graveyard.filter((card) => card.land !== null);
}

/** A land from our graveyard is being played: its permission is used. */
export function useLandPermission(game: GameCore): void {
  const permanent = permissionToPlayFromGraveyard(game, 'land');
  if (permanent) usePermission(game, permanent, 'land');
}

/** The permanent cards in our graveyard we may cast now (one of each name), cost aside. */
export function permanentCardsCastableFromGraveyard(game: GameCore): CardDef[] {
  const seenNames = new Set<string>();
  return game.graveyard.filter((card) => {
    if (seenNames.has(card.name) || !permissionToCast(game, card)) return false;
    seenNames.add(card.name);
    return true;
  });
}

/** Casts a permanent card from our graveyard by a permission. False when none allows it or we can't pay. */
export function castPermanentFromGraveyard(
  game: GameCore,
  card: CardDef,
): boolean {
  const permission = permissionToCast(game, card);
  if (!permission) return false;
  if (!game.castPermFromGraveyard(card)) return false;
  usePermission(game, permission.permanent, permission.typeName);
  return true;
}
