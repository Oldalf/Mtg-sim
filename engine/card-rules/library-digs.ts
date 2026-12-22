/**
 * Cards that dig into the top of the library or search it for a creature or land, added for Brigid's deck (task 7):
 * Duskwatch Recruiter, Beastrider Vanguard and Water Tribe Rallier look at the top cards and take one to hand;
 * Weathered Wayfarer fetches a land when an opponent has more; Invasion of Ikoria puts a creature onto the battlefield;
 * Archivist of Oghma draws when an opponent searches (a pod).
 * Which card is taken is the deck's choice (`tutorTarget`, `cardToPutOntoBattlefieldFromLibrary`).
 */
import { hasSubtype } from '../cards/cards';
import type { CardDef } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import { fetchLand } from '../game/land-search';
import type { Permanent } from '../game/game-types';
import type { CardRules } from './card-rules';
import { putCardFromLibraryOntoBattlefield } from './tutors-onto-battlefield';

export const INVASION_OF_IKORIA = 'Invasion of Ikoria';
const INVASION_OF_IKORIA_DEFENSE = 6;
/** Water Tribe Rallier takes only a creature with at most this much power. */
const RALLIER_GREATEST_POWER = 3;

const isPermanentCard = (card: CardDef) => !card.isInstantOrSorcery;
export const isNonHuman = (card: CardDef) => !hasSubtype(card, 'human');
const isNonHumanCreature = (card: CardDef) =>
  card.isCreature && isNonHuman(card);

/** Looks at the top `count` cards: the deck's pick among those that pass `allowed` goes to hand, the rest to the
 *  bottom (in the order they were, or shuffled when `isRestRandom`). */
function digToHand(
  game: GameCore,
  source: Permanent,
  count: number,
  allowed: (card: CardDef) => boolean,
  isRestRandom: boolean,
): void {
  // the deck picks while the cards are still in the library (tutorTarget looks there)
  const topCards = game.library.slice(0, count);
  const found = game.tutorTarget(
    (card) => topCards.includes(card) && allowed(card),
    false,
  );
  const looked = game.takeTopCardsOfLibrary(count);
  const rest = looked.filter((card) => card !== found);
  if (isRestRandom) game.rng.shuffle(rest);
  game.putCards(rest, 'library');
  if (!found) {
    game.say(source.card, 'digs: nothing taken');
    return;
  }
  game.putCard(found, 'hand');
  game.say(source.card, '-> to hand', found);
}

/** Invasion of Ikoria: a non-Human creature with mana value up to X from our library and/or graveyard onto the
 *  battlefield. The library is shuffled only when we searched it, i.e. unless the card comes from the graveyard. */
function putNonHumanCreatureOntoBattlefield(
  game: GameCore,
  siege: Permanent,
): void {
  const maxManaValue = game.xOfSpellBeingCast;
  const isAllowed = (card: CardDef) =>
    isNonHumanCreature(card) && card.manaValue <= maxManaValue;
  const fromGraveyard = game.graveyard.filter(isAllowed);
  const fromLibrary = game.avoidsSearchingLibrary()
    ? []
    : game.library.filter(isAllowed);
  const candidates = [...fromLibrary, ...fromGraveyard];
  if (!candidates.length) {
    if (!game.avoidsSearchingLibrary())
      game.searchLibrary(() => game.shuffle());
    return;
  }
  const chosen = game.cardToPutOntoBattlefieldFromLibrary(
    candidates,
    siege.card,
  );
  if (fromGraveyard.includes(chosen) && !fromLibrary.includes(chosen)) {
    game.say(siege.card, `-> ${chosen.name} from the graveyard`);
    game.takeCard(chosen, 'graveyard');
    game.enter(chosen, 'graveyard');
    return;
  }
  putCardFromLibraryOntoBattlefield(
    game,
    (card) => card === chosen,
    siege.card,
  );
}

export const LIBRARY_DIGS: CardRules[] = [
  {
    // Never transforms into Krallenhorde Howler ("at the beginning of each upkeep, if no spells were cast last
    // turn"): a real table casts spells every turn, and a goldfish opponent's silent turn would flip it at once
    // and lose the dig that Brigid's combo needs. The engine keeps no count of spells per turn for this.
    names: ['Duskwatch Recruiter'],
    activatedAbilities: [
      {
        name: 'dig',
        manaCost: '{2}{G}',
        resolve: (game, recruiter) =>
          digToHand(game, recruiter, 3, (card) => card.isCreature, false),
      },
    ],
  },
  {
    names: ['Beastrider Vanguard'],
    activatedAbilities: [
      {
        name: 'dig',
        manaCost: '{4}{G}',
        resolve: (game, vanguard) =>
          digToHand(game, vanguard, 3, isPermanentCard, false),
      },
    ],
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: waterbend {5} is paid with mana only; tapping our artifacts and creatures for
    // {1} each is not used.
    names: ['Water Tribe Rallier'],
    activatedAbilities: [
      {
        name: 'dig',
        manaCost: '{5}',
        resolve: (game, rallier) =>
          digToHand(
            game,
            rallier,
            4,
            (card) => card.isCreature && card.power <= RALLIER_GREATEST_POWER,
            true,
          ),
      },
    ],
  },
  {
    names: ['Weathered Wayfarer'],
    activatedAbilities: [
      {
        name: 'fetch land',
        manaCost: '{W}',
        tapsIt: true,
        // only while an opponent controls more lands than we do
        canActivate: (game) =>
          game.mostLandsAmongOpponents() > game.landsOnBattlefield().length,
        resolve: (game) => {
          fetchLand(game, 'any', false, true);
        },
      },
    ],
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: the opponent protecting the battle is not chosen, nothing attacks it (the
    // deck's combat), so Zilortha, Apex of Ikoria never comes. The deck casts it with castPermanentWithX.
    names: [INVASION_OF_IKORIA],
    onEnter(game, siege) {
      if (siege.token) return;
      siege.counters = INVASION_OF_IKORIA_DEFENSE; // its defense counters
      putNonHumanCreatureOntoBattlefield(game, siege);
    },
  },
  {
    names: ['Archivist of Oghma'],
    onOpponentSearchesLibrary(game, archivist) {
      game.say(archivist.card, 'an opponent searched: we gain 1 life and draw');
      game.gainLife(1);
      game.draw(1);
    },
  },
];
