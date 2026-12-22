/**
 * Copy effects: Cursed Mirror and Aurora Shifter become copies of a creature (Permanent.copyOf, GameCore.becomeCopy),
 * Slick Imitator copies a spell we cast (spell-copies.ts copySpell), Deadpool, Trading Card exchanges text boxes with
 * another creature (Permanent.textBoxOf, GameCore.exchangeTextBoxes).
 */
import { rulesOf, rulesOfPermanent } from './card-rules';
import type { CardRules } from './card-rules';
import { bestCreatureToBlink } from '../game/blink';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import type { CardDef } from '../cards/cards';
import { firstMax } from '../util/lists';
import { copySpell } from '../game/spell-copies';
import { REANIMATION_SPELLS } from '../cards/card-facts';
import { reanimateAsAuraEnters } from '../game/reanimation';

export const DEADPOOL = 'Deadpool, Trading Card';

/** "You may have this creature enter as a copy of any creature": the creature of ours with the best enter trigger
 *  (the deck's blinkValue) that has an enter rule other than a clone's, or null. The opponents' creatures are not copied. */
function creatureToEnterAsACopyOf(
  game: GameCore,
  clone: Permanent,
): Permanent | null {
  return bestCreatureToBlink(game, (creature) => {
    const enterRule = rulesOf(creature.card)?.onEnter;
    // (a clone that copied nothing is no copy target: its enter rule would copy again, endlessly)
    return creature !== clone && !!enterRule && enterRule !== enterAsACopy;
  });
}

/** The clone enters as a copy of one of our creatures: its enter trigger runs for the clone, and when the copy is
 *  legendary the legend rule puts the clone away (we keep the original), as for the hasty token copies. */
function enterAsACopy(game: GameCore, clone: Permanent): void {
  const original = creatureToEnterAsACopyOf(game, clone);
  if (!original) return;
  game.becomeCopy(clone, original.card);
  rulesOf(original.card)!.onEnter!(game, clone);
  if (original.card.types.has('legendary')) {
    game.say('  the legend rule: the copy of', original.card, 'goes');
    game.dies(clone);
  }
}

export const CURSED_MIRROR = 'Cursed Mirror';
export const MOCKINGBIRD = 'Mockingbird';
const ENTER_AS_A_COPY = [
  'Phantasmal Image',
  'Clever Impersonator',
  'Flesh Duplicate',
  'Gigantoplasm',
];
export const IMPOSTER_MECH = 'Imposter Mech';
/** Creatures that copy as they enter: a copy of one would copy again (nothing to copy as itself). */
const CLONES = [...ENTER_AS_A_COPY, MOCKINGBIRD];

/** The opponent's creature Imposter Mech copies: of those with an enter trigger (all the copy does here), the one we
 *  value most on the battlefield; null for none. A clone's copy rule would have nothing to copy. */
export function creatureForImposterMechToCopy(game: GameCore): CardDef | null {
  const cards = game
    .opponentsCreatures()
    .map((other) => other.permanent.copyOf ?? other.permanent.card)
    .filter((card) => !!rulesOf(card)?.onEnter && !CLONES.includes(card.name));
  return cards.length
    ? firstMax(cards, (card) => game.battlefieldValue(card))
    : null;
}

/** Mockingbird may enter as a copy of a creature with mana value at most the mana spent to cast it (0 cast free):
 *  the one the combo chose (GameCore.mockingbirdCopyTarget), else our creature with the best enter trigger. */
function creatureForMockingbirdToCopy(
  game: GameCore,
  bird: Permanent,
): Permanent | null {
  const manaSpent = game.manaSpentOnPermanentSpell;
  const chosen = game.mockingbirdCopyTarget;
  if (chosen && game.battlefield.includes(chosen)) return chosen;
  // (a clone is no copy target: its enter rule would copy again, endlessly)
  return bestCreatureToBlink(
    game,
    (creature) =>
      creature !== bird &&
      !CLONES.includes(creature.card.name) &&
      game.effectiveCard(creature).manaValue <= manaSpent &&
      !!rulesOf(creature.card)?.onEnter,
  );
}

export const COPY_ENCHANTMENT = 'Copy Enchantment';

/** Does copying this enchantment do something when the copy enters: a reanimation Aura with a creature in our graveyard
 *  to return (Animate Dead, Necromancy, Dance of the Dead), or an enter rule (not another Copy Enchantment's). */
function hasEnterEffectWorthCopying(game: GameCore, enchantment: CardDef) {
  if (REANIMATION_SPELLS[enchantment.name]?.isAura)
    return game.graveyard.some((card) => card.isCreature);
  return (
    enchantment.name !== COPY_ENCHANTMENT && !!rulesOf(enchantment)?.onEnter
  );
}

export const COPIES: CardRules[] = [
  {
    // "You may have this enchantment enter as a copy of any enchantment on the battlefield": a reanimation Aura
    // reanimates again, or the copied enchantment's enter rule runs (enchantmentToCopy picks)
    // CHECK WHEN ANOTHER DECK PLAYS IT: only enchantments we control are copied (not an opponent's), and a copied
    // Aura is not attached to the creature it returned.
    names: [COPY_ENCHANTMENT],
    onEnter(game, copy) {
      const original = game.enchantmentToCopy(copy, (enchantment) =>
        hasEnterEffectWorthCopying(game, enchantment),
      );
      if (!original) return;
      game.becomeCopy(copy, original.card);
      if (REANIMATION_SPELLS[original.card.name]?.isAura)
        reanimateAsAuraEnters(game, original.card);
      else rulesOf(original.card)?.onEnter?.(game, copy);
    },
  },
  {
    // As it enters it may become a copy of a creature until end of turn, with haste: the copied card's enter trigger
    // runs for it, and a copy of a legendary creature of ours goes at once (the legend rule: we keep the original).
    // Its {T}: Add {R} is in the ROCKS table.
    // CHECK WHEN ANOTHER DECK PLAYS IT: only creatures of ours with an enter trigger are copied; a nonlegendary copy
    // gets the trigger but is not a creature (it doesn't attack) and still taps for {R}; it is itself again at the
    // end step.
    names: [CURSED_MIRROR],
    onEnter(game, mirror) {
      const original = game.creatureForCursedMirrorToCopy(mirror);
      if (!original) return;
      game.becomeCopy(mirror, original.card);
      rulesOf(original.card)?.onEnter?.(game, mirror);
      if (original.card.types.has('legendary')) {
        game.say('  the legend rule: the copy of', original.card, 'goes');
        game.dies(mirror);
        return;
      }
      game.atBeginningOfNextEndStep(mirror.card, mirror.card);
    },
    atNextEndStep(game, mirrorCard) {
      for (const permanent of game.battlefield)
        if (permanent.card === mirrorCard) permanent.copyOf = null;
    },
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: only the copied card's enter trigger is used, and only for a creature of ours
    // (never an opponent's, nor a nonland permanent: Clever Impersonator copies creatures only); the copy keeps its
    // own printed power and toughness, and the Illusion sacrifice, vanishing 3 and Gigantoplasm's {X} are not
    // modelled. A copy of a legendary creature is put away at once by the legend rule.
    names: ENTER_AS_A_COPY,
    onEnter: enterAsACopy,
  },
  {
    // Flying; it may enter as a copy of a creature with mana value at most the mana spent on it. A copy of a
    // legendary creature goes to the legend rule before its enter trigger resolves (Thassa's Oracle's devotion then
    // counts the original only).
    // CHECK WHEN ANOTHER DECK PLAYS IT: only creatures of ours with an enter trigger are copied, and only the enter
    // trigger is used.
    names: [MOCKINGBIRD],
    onEnter(game, bird) {
      const original = creatureForMockingbirdToCopy(game, bird);
      game.mockingbirdCopyTarget = null;
      if (!original) return;
      game.becomeCopy(bird, original.card);
      if (original.card.types.has('legendary')) {
        game.say('  the legend rule: the copy of', original.card, 'goes');
        game.dies(bird);
      }
      rulesOf(original.card)!.onEnter!(game, bird);
    },
  },
  {
    // It may enter as a copy of a creature an opponent controls, except it's a Vehicle artifact with crew 3 that loses
    // its other card types: the copied card's enter trigger runs for us.
    // CHECK WHEN ANOTHER DECK PLAYS IT: it is never a creature here (crew is not modelled), and the copy's other
    // abilities count only where the engine asks GameCore.effectiveCard (as for Aurora Shifter).
    names: [IMPOSTER_MECH],
    onEnter(game, mech) {
      const original = creatureForImposterMechToCopy(game);
      if (!original) return;
      game.becomeCopy(mech, original);
      rulesOf(original)?.onEnter?.(game, mech);
    },
  },
  {
    // as he enters, he may exchange text boxes with another creature of ours (the deck's choice); the upkeep loss and
    // the sacrifice belong to whichever creature has his text box (rulesOfPermanent)
    // the exchange is "as he enters", so he enters with the other text box: its enters trigger is his (Badgermole
    // Cub's earthbend)
    // CHECK WHEN ANOTHER DECK PLAYS IT: only activated abilities, the enters trigger and the upkeep trigger follow
    // the text box; other triggers and static abilities (Sisay's power bonus, Badgermole's extra {G}) stay with the
    // card.
    names: [DEADPOOL],
    onEnter(game, deadpool) {
      const other = game.creatureToExchangeTextBoxWith(deadpool);
      if (!other || other === deadpool || !game.battlefield.includes(other))
        return;
      game.exchangeTextBoxes(deadpool, other);
      rulesOfPermanent(deadpool)?.onEnter?.(game, deadpool);
    },
    onUpkeep(game) {
      game.loseLife(3);
    },
    activatedAbilities: [
      {
        // {3}, sacrifice this creature: each other player draws a card
        name: 'each other player draws',
        manaCost: '{3}',
        resolve(game, source) {
          game.sacrifice(source);
          game.eachOpponentDraws(1);
        },
      },
    ],
  },
  {
    names: ['Aurora Shifter'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: as a copy, the engine reads the copied card only where it asks
    // GameCore.effectiveCard (the draw triggers and replacements, countOnBattlefield); its power, keywords and other
    // triggers are the deck's (Mike's powerBonus, evasive). It keeps its own combat-damage energy.
    onCombatDamageToPlayer(game, shifter) {
      game.gainEnergy(game.power(shifter));
    },
    onBeginningOfCombat(game, shifter) {
      // on our turn we may pay {E}{E}: it becomes a copy of another creature of ours
      if (!game.isOurTurn() || game.energyCounters < 2) return;
      const target = game.creatureToBecomeACopyOf(shifter);
      if (!target) return;
      game.payEnergy(2);
      game.becomeCopy(shifter, target.card);
    },
  },
  {
    names: ['Slick Imitator'],
    // (Start your engines! is read from its text: engine/game/speed.ts)
    activatedAbilities: [
      {
        name: 'copy',
        manaCost: '{1}',
        // max speed: {1}, sacrifice it: copy target spell we control (the last one we cast: the deck activates it
        // right after casting the spell it copies)
        canActivate: (game) =>
          game.hasMaxSpeed() && game.lastSpellCast !== null,
        resolve(game, imitator) {
          const spell = game.lastSpellCast!;
          game.sacrifice(imitator);
          copySpell(game, spell.card, 1, spell.mode);
        },
      },
    ],
  },
];
