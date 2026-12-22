/**
 * Putting a big creature onto the battlefield without casting it: Polymorph, Show and Tell and Proteus Staff. What we
 * give up (the creature Polymorph targets) and what we put in from hand are the deck's choices
 * (GameCore.creatureToPolymorph, permanentCardToPutFromHand); the opponents' half of Show and Tell is a pod rule.
 */
import type { CardDef } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import type { CardRules } from './card-rules';

/** The creature a Polymorph effect aims at: the deck's pick (for the spell, or for the ability), else the default
 *  choice. */
function targetOfPolymorph(
  game: GameCore,
  picked: Permanent | null | undefined = game.permanentChosenForSpell,
): Permanent | null {
  if (picked && game.battlefield.includes(picked)) return picked;
  return game.creatureToPolymorph();
}

/** Puts the creature card that was revealed onto the battlefield (nothing when the library had none). */
function enterRevealedCreature(game: GameCore, creature: CardDef | null): void {
  if (!creature) {
    game.say('  no creature card in the library');
    return;
  }
  game.say('  reveals and puts onto the battlefield', creature);
  game.enter(creature, 'library');
}

/** Show and Tell: we put the permanent card we want most (artifact, creature, enchantment, land) from hand onto the
 *  battlefield. */
function putPermanentFromHand(game: GameCore): void {
  const choices = game.hand.filter(
    (card) =>
      card.land !== null ||
      card.isCreature ||
      card.types.has('artifact') ||
      card.types.has('enchantment'),
  );
  const chosen = choices.length
    ? game.permanentCardToPutFromHand(choices)
    : null;
  if (!chosen) return;
  game.takeCard(chosen, 'hand');
  game.say('  puts onto the battlefield', chosen);
  game.enter(chosen, 'hand');
}

export const CHEAT_INTO_PLAY: CardRules[] = [
  {
    // Destroy target creature (its controller can't regenerate it), then its controller reveals until a creature card,
    // puts it onto the battlefield and shuffles the rest into the library. The target is a creature of ours (the deck's
    // pick, else the cheapest); an opponent's creature is never the target here.
    names: ['Polymorph'],
    resolve(game) {
      const target = targetOfPolymorph(game);
      if (!target) return;
      game.dies(target);
      enterRevealedCreature(game, game.revealUntilCreatureAndShuffleIn());
    },
  },
  {
    // Each player may put an artifact, creature, enchantment or land card from hand onto the battlefield. A pod's
    // opponents do too (their own deck picks); a goldfish opponent has no hand.
    names: ['Show and Tell'],
    resolve(game, spell) {
      putPermanentFromHand(game);
      game.podEachOpponentPutsPermanentFromHand(spell.name);
    },
  },
  {
    // {2}{U}, {T}, only as a sorcery: put target creature on the bottom of its owner's library; its controller reveals
    // until a creature card, puts it onto the battlefield and the rest on the bottom (a random order).
    names: ['Proteus Staff'],
    activatedAbilities: [
      {
        name: 'proteus',
        manaCost: '{2}{U}',
        tapsIt: true,
        canActivate: (game) =>
          game.isOurTurn() &&
          (game.step === 'main1' || game.step === 'main2') &&
          game.creatureToPolymorph() !== null,
        resolve(game, _staff, chosen) {
          const target = targetOfPolymorph(game, chosen[0]);
          if (!target) return;
          putOnBottomOfLibrary(game, target);
          enterRevealedCreature(game, game.revealUntilCreature());
        },
      },
    ],
  },
];

/** A creature goes to the bottom of its owner's library (a token ceases to exist; a commander may go to the command
 *  zone instead). */
function putOnBottomOfLibrary(game: GameCore, creature: Permanent): void {
  game.takeFromBattlefield(creature);
  if (!creature.token)
    game.putCard(
      creature.card,
      game.commanderNames.includes(creature.card.name) ? 'command' : 'library',
    );
  game.say('  to the bottom of the library', creature.card);
  game.onLeave(creature);
}
