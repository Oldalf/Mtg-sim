/**
 * Mana creatures that need more than a line in card-facts.ts (MANA_CREATURES), added for Kinnan (cEDH, step 13 C6): the
 * Elf and creature counters (Priest of Titania, Circle of Dreams Druid), Fanatic of Rhonas, Incubation Druid, Armored
 * Scrapgorger, Sanctum Weaver, Devoted Druid, Rok-Tahk, the three that tap another permanent as a cost (Jaspera
 * Sentinel, Saruli Caretaker, Gene Pollinator) and Pili-Pala, whose mana ability untaps it (it is not tapped for mana:
 * Kinnan and Badgermole Cub add nothing, Scryfall ruling 2018-04-27).
 */
import { hasCreatureType } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import type { CardRules } from './card-rules';

/** The mana of `count` green sources ("+GGG"), at least one. */
const greenMana = (count: number) => '+' + 'G'.repeat(Math.max(1, count));

/** Can this creature use an ability with {T} or {Q} in its cost now (not the turn it came under our control, unless
 *  it has haste or we may activate its abilities as though it had)? */
function isFreeToUseItsAbilities(game: GameCore, creature: Permanent): boolean {
  return (
    !creature.sick ||
    game.hasOwnKeyword(creature, 'haste') ||
    game.ourCreaturesHave('haste') ||
    game.mayActivateAsThoughHaste()
  );
}

// the cards whose cost taps another permanent: they never count as the one that is tapped (it would loop)
const TAPS_ANOTHER_PERMANENT = new Set([
  'Jaspera Sentinel',
  'Saruli Caretaker',
  'Gene Pollinator',
]);

/** The permanent that "tap an untapped creature (permanent) you control" taps: the one we want least, among those that
 *  make no mana now (a summoning-sick dork, a defender), so the cost is never a mana we would have had. Null for none:
 *  then the source makes no mana. */
function permanentToTapAsCost(
  game: GameCore,
  source: Permanent,
  mustBeCreature: boolean,
): Permanent | null {
  const choices = game.battlefield.filter(
    (other) =>
      other !== source &&
      !other.tapped &&
      (other.isCreature || !mustBeCreature) &&
      !TAPS_ANOTHER_PERMANENT.has(other.card.name) &&
      game.manaSourceKind(other) === null,
  );
  return choices.length ? game.permanentToTapForCost(source, choices) : null;
}

/** A rule for a source of one mana of any colour whose cost also taps another permanent. */
function tapsAnotherPermanentForMana(
  names: string[],
  mustBeCreature: boolean,
): CardRules {
  return {
    names,
    manaSourceKind: (game, source) =>
      permanentToTapAsCost(game, source, mustBeCreature) ? 'A' : null,
    onTappedForMana(game, source) {
      const tapped = permanentToTapAsCost(game, source, mustBeCreature);
      if (tapped) game.tapAsCost(tapped);
    },
  };
}

export const MANA_CREATURE_RULES: CardRules[] = [
  {
    // "{T}: Add {C}", or "{T}, tap an untapped creature you control: Add one mana of any color"
    ...tapsAnotherPermanentForMana(
      ['Holdout Settlement', "Survivors' Encampment"],
      true,
    ),
    manaSourceKind: (game, source) =>
      permanentToTapAsCost(game, source, true) ? 'A' : 'C',
  },
  {
    // "{T}: Untap target Forest": a Forest tapped for {G} and untapped again is one {G} more, so it makes {G} while we
    // have a Forest (its own mana is not kept by the engine's payment: the Forest taps for itself)
    names: ['Arbor Elf'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: it can untap a Forest only; a Forest that is not a basic land type of ours
    // (no Forest on the battlefield) leaves it with no mana.
    manaSourceKind: (game) =>
      game.landsOnBattlefield().some((land) => land.land?.forest) ? 'G' : null,
  },
  {
    // {G} for each Elf on the battlefield (ours: the opponents' Elves are not counted)
    names: ['Priest of Titania'],
    manaSourceKind: (game) =>
      greenMana(
        game.battlefield.filter((permanent) =>
          hasCreatureType(permanent.card, 'Elf'),
        ).length,
      ),
  },
  {
    names: ['Circle of Dreams Druid'],
    manaSourceKind: (game) => greenMana(game.creatures().length),
  },
  {
    // {G}, or {G}{G}{G}{G} while we control a creature with power 4 or more
    names: ['Fanatic of Rhonas'],
    manaSourceKind: (game) =>
      game.creatures().some((creature) => game.power(creature) >= 4)
        ? greenMana(4)
        : 'G',
  },
  {
    // one mana of a type a land of ours could make; three with a +1/+1 counter (its adapt ability is not used)
    names: ['Incubation Druid'],
    manaSourceKind: (_game, druid) => (druid.counters > 0 ? 'A3' : 'A'),
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: its oil counters (and the +3/+0 they give) are not counted.
    names: ['Armored Scrapgorger'],
    manaSourceKind: () => 'A',
  },
  {
    // X mana of one colour, X the enchantments we control (itself is one)
    names: ['Sanctum Weaver'],
    manaSourceKind: (game) => {
      const enchantments = game.battlefield.filter((permanent) =>
        permanent.card.types.has('enchantment'),
      ).length;
      return enchantments > 1 ? `A${enchantments}` : 'A';
    },
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: "put a -1/-1 counter on it: untap it" is not modelled (it taps for {G} once).
    names: ['Devoted Druid'],
    manaSourceKind: () => 'G',
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: the Ooze Slug token Murf it makes as it enters is not made.
    names: ['Rok-Tahk, Budding Scientist'],
    grantsManaAbility: () => ({ kind: '+GG' }),
  },
  tapsAnotherPermanentForMana(['Jaspera Sentinel', 'Saruli Caretaker'], true),
  tapsAnotherPermanentForMana(['Gene Pollinator'], false),
  // Springleaf Drum: its cost taps an untapped creature we control, even a summoning-sick one (Gale's tap trigger)
  tapsAnotherPermanentForMana(['Springleaf Drum'], true),
  {
    // {2}, {Q}: one mana of any colour. {Q} untaps it, so it must be tapped (by another card's cost) and not summoning
    // sick; the mana is made by untapping, not tapping, so Kinnan and Badgermole Cub add nothing. A deck uses it for
    // a loop or a filter: the planner does not (it has no {T}).
    names: ['Pili-Pala'],
    activatedAbilities: [
      {
        name: 'untap for mana',
        manaCost: '{2}',
        canActivate: (game, pili) =>
          pili.tapped && isFreeToUseItsAbilities(game, pili),
        resolve(game, pili) {
          pili.tapped = false;
          game.pool[game.manaColoursToAdd(1)[0] as 'G'] += 1;
          game.say(pili.card, 'untaps for one mana');
        },
      },
    ],
  },
];
