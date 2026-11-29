/**
 * Auras and Equipment (rules 301.5, 303.4). A creature keeps the cards attached to it (Permanent.attached), so a copy
 * of the game keeps them too. An Equipment's 'equip' ability (equipAbility) attaches it to the creature the deck
 * picks (or GameCore.creatureToEquip); an Aura attaches as it enters (attachAuraAsItEnters, to
 * GameCore.creatureToEnchant) and goes to the graveyard when its creature leaves (leaveTheBattlefieldWithAttachments).
 * What they give is the card rule's: powerAndToughnessBonus and keywordsItGivesTo for the creature it is attached to
 * (isAttachedTo), whenAttachedCreatureAttacks.
 */
import type { ActivatedAbility } from '../card-rules/card-rules';
import { rulesOf } from '../card-rules/card-rules';
import type { GameCore } from './game-core';
import type { Permanent } from './game-types';

/** Is this Aura or Equipment attached to this creature? */
export function isAttachedTo(
  creature: Permanent,
  attachment: Permanent,
): boolean {
  return creature.attached.includes(attachment.card);
}

/** The creature this Aura or Equipment is attached to, or null. */
export function attachedCreatureOf(
  game: GameCore,
  attachment: Permanent,
): Permanent | null {
  return (
    game.battlefield.find((creature) => isAttachedTo(creature, attachment)) ??
    null
  );
}

/** Attaches it to this creature (and off the one it was on). */
export function attach(
  game: GameCore,
  attachment: Permanent,
  creature: Permanent,
): void {
  detach(game, attachment);
  creature.attached = [...creature.attached, attachment.card];
  game.say(`  ${attachment.card.name} ->`, creature.card);
}

/** Takes it off the creature it is attached to. */
function detach(game: GameCore, attachment: Permanent): void {
  for (const creature of game.battlefield)
    if (isAttachedTo(creature, attachment))
      creature.attached = creature.attached.filter(
        (card) => card !== attachment.card,
      );
}

/** "Equip {cost}": attach it to the creature the deck picked (chosen[0]), else GameCore.creatureToEquip. (Equip only
 *  as a sorcery: the decks equip in their main phases.) */
export function equipAbility(manaCost: string): ActivatedAbility {
  return {
    name: 'equip',
    manaCost,
    canActivate: (game, equipment, chosen) =>
      creatureToEquipNow(game, equipment, chosen) !== null,
    resolve(game, equipment, chosen) {
      attach(game, equipment, creatureToEquipNow(game, equipment, chosen)!);
    },
  };
}

/** The creature of ours an equip ability attaches it to now, or null when there is none it isn't on already. */
export function creatureToEquipNow(
  game: GameCore,
  equipment: Permanent,
  chosen: Permanent[],
): Permanent | null {
  const creature = chosen[0] ?? game.creatureToEquip(equipment);
  if (
    !creature ||
    !game.battlefield.includes(creature) ||
    !creature.isCreature ||
    isAttachedTo(creature, equipment)
  )
    return null;
  return creature;
}

/** An Aura enters attached to the creature GameCore.creatureToEnchant picks; with none it goes to the graveyard. */
export function attachAuraAsItEnters(game: GameCore, aura: Permanent): void {
  const creature = game.creatureToEnchant(aura);
  if (creature) attach(game, aura, creature);
  else game.dies(aura);
}

/** A permanent left the battlefield: an Aura or Equipment comes off its creature, and a creature's Auras go to the
 *  graveyard (its Equipment stays, unattached). */
export function leaveTheBattlefieldWithAttachments(
  game: GameCore,
  permanent: Permanent,
): void {
  if (rulesOf(permanent.card)?.attachment) detach(game, permanent);
  for (const card of permanent.attached) {
    if (rulesOf(card)?.attachment !== 'aura') continue;
    const aura = game.battlefield.find((other) => other.card === card);
    if (aura) game.dies(aura);
  }
}
