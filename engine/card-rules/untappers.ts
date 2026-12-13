/**
 * Untaps, haste and Mount Doom, added for Sisay (cEDH, step 13 C2d): Ioreth of the Healing House, Formidable
 * Speaker's untap, Fleet Captain Christopher Pike's untap, Marvin (the activated abilities of our other creatures), Tyvar and Shang-Chi ("as though they had
 * haste": GameCore.mayActivateAsThoughHaste), Samut (haste), Derevi's untap, Emiel's blink, Teferi, Who Slows the
 * Sunset's +1, and Mount Doom's damage.
 *
 * What an untap untaps: the permanents the deck passes as `chosen` to activateAbility, else the deck's choice
 * GameCore.permanentsToUntap (a trigger, Derevi's, always asks it). The deck's loops (decks/sisay/loops.ts) use the
 * abilities' names: 'untap ...' for an untap, 'blink' for Emiel's, 'damage' for Mount Doom's.
 */
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import { blink, bestCreatureToBlink } from '../game/blink';
import { hasSubtype, type CardDef } from '../cards/cards';
import type { CardRules } from './card-rules';

export const IORETH = 'Ioreth of the Healing House';
export const FORMIDABLE_SPEAKER = 'Formidable Speaker';
export const MARVIN = 'Marvin, Murderous Mimic';
export const PIKE = 'Fleet Captain Christopher Pike';
export const MOUNT_DOOM = 'Mount Doom';

const isLegendaryCreature = (permanent: Permanent) =>
  permanent.isCreature && permanent.card.types.has('legendary');

/** Untaps up to `count` permanents that pass `allowed`: the deck's picks in `chosen`, else GameCore.permanentsToUntap.
 *  `source` names the card for the log. */
export function untapPermanents(
  game: GameCore,
  source: Permanent,
  chosen: Permanent[],
  count: number,
  allowed: (permanent: Permanent) => boolean,
): void {
  const targets = chosen.length
    ? chosen.filter(allowed).slice(0, count)
    : game.permanentsToUntap(source, count, allowed);
  if (!targets.length) return;
  for (const target of targets) target.tapped = false;
  game.say(
    source.card,
    `untaps ${targets.map((target) => target.card.name).join(' and ')}`,
  );
}

/** "Untap another target permanent." */
const anotherPermanent = (source: Permanent) => (permanent: Permanent) =>
  permanent !== source;

/** Name of the "return a permanent: untap target creature, once each turn" ability (Quirion Ranger, Wirewood
 *  Symbiote): the deck passes the creature to untap. */
export const UNTAP_BY_RETURNING = 'untap one by returning';

/** "Return a <subtype> you control to its owner's hand: Untap target creature. Activate only once each turn." The
 *  permanent returned: a tapped one first (its mana is spent), never the creature to untap. */
function untapByReturning(subtype: string): CardRules['activatedAbilities'] {
  const returnable = (game: GameCore, target: Permanent | undefined) =>
    game.battlefield
      .filter(
        (permanent) =>
          permanent !== target && hasSubtype(permanent.card, subtype),
      )
      .sort((first, second) => Number(second.tapped) - Number(first.tapped));
  return [
    {
      name: UNTAP_BY_RETURNING,
      canActivate: (game, source, chosen) =>
        source.timesUsedThisTurn(UNTAP_BY_RETURNING) === 0 &&
        returnable(game, chosen[0]).length > 0,
      resolve(game, source, chosen) {
        const [returned] = returnable(game, chosen[0]);
        if (!returned || !source.useLimitedAbility(UNTAP_BY_RETURNING)) return;
        game.takeFromBattlefield(returned);
        game.putCard(returned.card, 'hand');
        game.say(source.card, `returns ${returned.card.name} to hand`);
        untapPermanents(
          game,
          source,
          chosen,
          1,
          (permanent) => permanent.isCreature,
        );
      },
    },
  ];
}

export const UNTAPPERS: CardRules[] = [
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: Scryb Ranger's protection from blue is not modelled.
    names: ['Quirion Ranger', 'Scryb Ranger'],
    activatedAbilities: untapByReturning('forest'),
  },
  {
    names: ['Wirewood Symbiote'],
    activatedAbilities: untapByReturning('elf'),
  },
  {
    // enters: untap target creature (the deck's choice); CHECK WHEN ANOTHER DECK PLAYS IT: the "tap target creature"
    // mode is not modelled.
    names: ['Flash Thompson, Spider-Fan'],
    onEnter(game, flash) {
      untapPermanents(game, flash, [], 1, (permanent) => permanent.isCreature);
    },
  },
  {
    // {2}{G}{W}: target creature gets +3/+3 until end of turn; untap it (no {T}: a loop for an untapped mana creature)
    names: ['Seedcradle Witch'],
    activatedAbilities: [
      {
        name: 'untap one',
        manaCost: '{2}{G}{W}',
        resolve(game, witch, chosen) {
          const isCreature = (permanent: Permanent) => permanent.isCreature;
          const [target] = chosen.length
            ? chosen.filter(isCreature)
            : game.permanentsToUntap(witch, 1, isCreature);
          if (!target) return;
          game.giveUntilEndOfTurn(target, { power: 3, toughness: 3 });
          target.tapped = false;
          game.say(witch.card, `gives ${target.card.name} +3/+3 and untaps it`);
        },
      },
    ],
  },
  {
    // flash (card text); enters: our creatures get +2/+2 until end of turn and untap (target player: us)
    names: ['Great Oak Guardian'],
    onEnter(game) {
      for (const creature of game.creatures()) {
        creature.tapped = false;
        game.giveUntilEndOfTurn(creature, { power: 2, toughness: 2 });
      }
      game.say('Great Oak Guardian: our creatures get +2/+2 and untap');
    },
  },
  {
    names: [IORETH],
    activatedAbilities: [
      {
        name: 'untap one',
        tapsIt: true,
        resolve(game, source, chosen) {
          untapPermanents(game, source, chosen, 1, anotherPermanent(source));
        },
      },
      {
        name: 'untap two legends',
        tapsIt: true,
        resolve(game, source, chosen) {
          untapPermanents(
            game,
            source,
            chosen,
            2,
            (permanent) =>
              permanent !== source && isLegendaryCreature(permanent),
          );
        },
      },
    ],
  },
  {
    // Yes: {1},{T}: untap two other target creatures (any creatures, not only legends)
    // CHECK WHEN ANOTHER DECK PLAYS IT: his No ({2},{T}: tap two other target creatures, the opponents') is not
    // modelled.
    names: [PIKE],
    activatedAbilities: [
      {
        name: 'untap two creatures',
        manaCost: '{1}',
        tapsIt: true,
        resolve(game, source, chosen) {
          untapPermanents(
            game,
            source,
            chosen,
            2,
            (permanent) => permanent !== source && permanent.isCreature,
          );
        },
      },
    ],
  },
  {
    // it has all activated abilities of our creatures with another name (engine/game/activated-abilities.ts)
    // CHECK WHEN ANOTHER DECK PLAYS IT: their mana abilities are not copied (Marvin makes no mana of his own).
    names: [MARVIN],
    hasActivatedAbilitiesOfOurOtherCreatures: true,
  },
  {
    // creatures' abilities may be paid with mana of any colour; our creatures with a +1/+1 counter have the
    // activated abilities of the creature cards exiled with it (engine/game/activated-abilities.ts)
    // CHECK WHEN ANOTHER DECK PLAYS IT: it exiles only creature cards from our graveyard (GameCore's choice:
    // creatureCardToExileWithCauldron); the opponents' graveyards are not kept.
    names: ["Agatha's Soul Cauldron"],
    letsCreatureAbilitiesSpendAnyColour: true,
    givesAbilitiesOfExiledCreatureCards: true,
    activatedAbilities: [
      {
        // {T}: exile target card from a graveyard; if it was a creature card, a +1/+1 counter on target creature
        // we control. `chosen`: the creature for the counter.
        name: 'exile',
        tapsIt: true,
        canActivate: (game) => game.creatureCardToExileWithCauldron() !== null,
        resolve(game, cauldron, chosen) {
          const card = game.creatureCardToExileWithCauldron()!;
          game.takeCard(card, 'graveyard');
          game.putCard(card, 'exile');
          cauldron.cardsExiledWithIt = [
            ...(cauldron.cardsExiledWithIt ?? []),
            card,
          ];
          const creature = chosen[0] ?? game.creatureForCounter();
          game.say(cauldron.card, `exiles ${card.name}`);
          if (creature) game.addCounters(creature, 1);
        },
      },
    ],
  },
  {
    // {T}: two mana of any one colour, spent only on activated abilities of creatures ('AA', counted only while one
    // is paid: GameCore.isPayingForCreatureAbility)
    // CHECK WHEN ANOTHER DECK PLAYS IT: mana of his left in the pool after a payment may pay anything.
    names: ['Shang-Chi, Master of Kung Fu'],
    letsOurCreaturesActivateAsThoughHaste: true,
    manaForCreatureAbilities: 'AA',
  },
  {
    names: ["Samut, Hazoret's Champion"],
    givesOurCreaturesKeywords: () => ['haste'],
  },
  {
    // -2 when our graveyard already has a creature card it could bring back (mana value 2 or less: a mana dork, The
    // Queen of Dale), else +1 (Pontus, 2026-12-07: -2 isn't always best). A deck may choose otherwise.
    names: ['Tyvar, Jubilant Brawler'],
    letsOurCreaturesActivateAsThoughHaste: true,
    startingLoyalty: 3,
    activatedAbilities: [
      {
        name: '+1',
        loyalty: 1,
        resolve(game, tyvar, chosen) {
          untapPermanents(
            game,
            tyvar,
            chosen,
            1,
            (permanent) => permanent.isCreature,
          );
        },
      },
      {
        // mill three, then a creature card with mana value 2 or less from our graveyard onto the battlefield
        name: '-2',
        loyalty: -2,
        resolve(game) {
          game.millOurselves(3);
          const creature = game.bestCreatureInGraveyard(isSmallForTyvar);
          if (creature) game.reanimate(creature);
        },
      },
    ],
    chooseLoyaltyAbility: (game, tyvar) =>
      (tyvar.loyalty ?? 0) >= 2 &&
      game.graveyard.some((card) => card.isCreature && isSmallForTyvar(card))
        ? '-2'
        : '+1',
  },
  {
    // +1: untap up to one artifact, one creature and one land of ours, gain 2 life
    // CHECK WHEN ANOTHER DECK PLAYS IT: -2 (one of the top three to hand) and -7 (the emblem) are never chosen.
    names: ['Teferi, Who Slows the Sunset'],
    startingLoyalty: 4,
    activatedAbilities: [
      {
        name: '+1',
        loyalty: 1,
        resolve(game, teferi, chosen) {
          for (const isOfType of [
            (permanent: Permanent) => permanent.card.types.has('artifact'),
            (permanent: Permanent) => permanent.isCreature,
            (permanent: Permanent) => permanent.land !== null,
          ])
            untapPermanents(game, teferi, chosen.filter(isOfType), 1, isOfType);
          game.gainLife(2);
        },
      },
    ],
    chooseLoyaltyAbility: () => '+1',
  },
  {
    // as it enters (and when our creature deals combat damage to a player): untap a permanent (tapping one of the
    // opponents' is not modelled)
    // CHECK WHEN ANOTHER DECK PLAYS IT: its command zone ability (it is in the library here) is not modelled.
    names: ['Derevi, Empyrial Tactician'],
    onEnter(game, derevi) {
      untapPermanents(game, derevi, [], 1, () => true);
    },
    onOurCreaturesDealCombatDamage(game, derevi) {
      untapPermanents(game, derevi, [], 1, () => true);
    },
  },
  {
    // {3}: blink another creature of ours
    // CHECK WHEN ANOTHER DECK PLAYS IT: {G/W} for a +1/+1 counter on a creature that enters is never paid.
    names: ['Emiel the Blessed'],
    activatedAbilities: [
      {
        name: 'blink',
        manaCost: '{3}',
        canActivate: (game, emiel, chosen) =>
          chosen.length
            ? chosen[0] !== emiel && chosen[0].isCreature
            : bestCreatureToBlink(game, (creature) => creature !== emiel) !==
              null,
        resolve(game, emiel, chosen) {
          const creature =
            chosen[0] ??
            bestCreatureToBlink(game, (creature) => creature !== emiel);
          if (creature && game.battlefield.includes(creature))
            blink(game, creature);
        },
      },
    ],
  },
  {
    // {1}{B}{R}, {T}: 1 damage to each opponent
    // CHECK WHEN ANOTHER DECK PLAYS IT: its sweep ({5}{B}{R}, sacrifice it and a legendary artifact) is not modelled.
    names: [MOUNT_DOOM],
    activatedAbilities: [
      {
        name: 'damage',
        manaCost: '{1}{B}{R}',
        tapsIt: true,
        resolve(game) {
          game.withCardDealingDamage(MOUNT_DOOM, () => {
            for (let i = 0; i < game.life.length; i++)
              if (game.isOpponentAlive(i)) game.damageOpponent(i, 1);
          });
          game.say(
            `Mount Doom: 1 damage to each opponent, ${game.describeOpponentLife()}`,
          );
        },
      },
    ],
  },
];

/** Tyvar's -2 brings back a creature card with mana value 2 or less. */
function isSmallForTyvar(card: CardDef): boolean {
  return card.manaValue <= 2;
}
