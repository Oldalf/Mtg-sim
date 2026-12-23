/**
 * Checks of the cards whose abilities and special casts the decks used to code (U1c tasks 5 to 7b): the Moonfolk,
 * offering, adventures, casting from the top, the lands and creatures with activated abilities, and the last ones
 * (task 7b): sacrifice spells, Pippin, Gale's Guildmage and Monument and the counters on our own spells.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { FOOD, GOAT } from '../cards/tokens';
import { Deck } from '../run/runner';
import { Permanent } from '../game/game-types';
import { castAdventure, castFromAdventure } from '../game/adventures';
import { castWithOffering, offeringCost } from '../game/offering';
import {
  UNDERWORLD_BREACH,
  canEscapeWithBreach,
  castWithBreachEscape,
  castWithEscape,
  castWithEvoke,
} from '../game/alternative-casts';
import { rulesOf } from './card-rules';
import { RETURN_LANDS } from './moonfolk';
import { newGame, putOnBattlefield } from './merged-cards.test';

type TestGame = ReturnType<typeof newGame>;

const putLands = (game: TestGame, cardName: string, count: number) =>
  Array.from({ length: count }, () => putOnBattlefield(game, cardName));
const namesOf = (cards: C.CardDef[]) => cards.map((card) => card.name);
const cardsNamed = (cardName: string, count: number) =>
  Array.from({ length: count }, () => C.get(cardName));
const permanentNames = (permanents: Permanent[]) =>
  permanents.map((permanent) => permanent.card.name);

/** A game whose library has these cards on top, in this order (the Game shuffles the one it is given). */
function newGameWithTopCards(
  allDecks: Record<string, Deck>,
  topCards: string[],
): TestGame {
  const game = newGame(allDecks);
  game.library.unshift(...topCards.map((cardName) => C.get(cardName)));
  return game;
}

export function runActivatedAbilityCardTests(
  allDecks: Record<string, Deck>,
): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const game = newGame(allDecks);
    putLands(game, 'Island', 3);
    const meloku = putOnBattlefield(game, 'Meloku the Clouded Mirror');
    game.activateAbility(meloku, RETURN_LANDS);
    check(
      'Meloku: {1}, return a land: a 1/1 Illusion',
      [
        namesOf(game.hand),
        game.landsOnBattlefield().length,
        permanentNames(game.battlefield).includes('Illusion'),
      ],
      [['Island'], 2, true],
    );
  }

  {
    const game = newGame(allDecks);
    const lands = putLands(game, 'Island', 4);
    const breezecaller = putOnBattlefield(game, 'Oboro Breezecaller');
    lands[3].tapped = true;
    game.landToUntapFor = () => lands[3];
    game.activateAbility(breezecaller, RETURN_LANDS, [lands[0]]);
    check('Oboro Breezecaller: untaps a land', lands[3].tapped, false);

    const mindsweeper = putOnBattlefield(game, 'Soratami Mindsweeper');
    putLands(game, 'Island', 2);
    const librarySizes = game.opponentLibrarySizes.slice();
    game.activateAbility(mindsweeper, RETURN_LANDS);
    check(
      'Soratami Mindsweeper: one opponent mills two',
      librarySizes.reduce(
        (milled, size, slot) => milled + size - game.opponentLibrarySizes[slot],
        0,
      ),
      2,
    );

    const cloudskater = putOnBattlefield(game, 'Soratami Cloudskater');
    putLands(game, 'Island', 3);
    const librarySize = game.library.length;
    game.activateAbility(cloudskater, RETURN_LANDS);
    check(
      'Soratami Cloudskater: draw a card, then discard one',
      [librarySize - game.library.length, game.graveyard.length],
      [1, 1],
    );
  }

  {
    const game = newGameWithTopCards(allDecks, ['Forest', 'Forest']);
    putLands(game, 'Island', 4);
    const uyo = putOnBattlefield(game, 'Uyo, Silent Prophet');
    const withoutSpell = game.activateAbility(uyo, RETURN_LANDS);
    game.instantOrSorceryBeingCast = {
      card: C.get('Rampant Growth'),
      mode: null,
    };
    game.activateAbility(uyo, RETURN_LANDS);
    check(
      'Uyo: only with an instant or sorcery on the stack; return two lands, copy it',
      [
        withoutSpell,
        game.hand.length,
        permanentNames(game.landsOnBattlefield()).includes('Forest'),
      ],
      [false, 2, true],
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Island', 4);
    const meloku = putOnBattlefield(game, 'Meloku the Clouded Mirror');
    const patron = C.get('Patron of the Moon');
    game.hand = [patron];
    const cost = offeringCost(patron, meloku);
    const wasCast = castWithOffering(game, patron, meloku);
    check(
      'Patron of the Moon: sacrifice Meloku and pay the difference, {1}{U}',
      [
        cost.generic,
        cost.blue,
        wasCast,
        permanentNames(game.battlefield).includes('Patron of the Moon'),
        namesOf(game.graveyard),
      ],
      [1, 1, true, true, ['Meloku the Clouded Mirror']],
    );
  }

  {
    const game = newGameWithTopCards(allDecks, ['Forest']);
    putLands(game, 'Forest', 10);
    const giant = C.get('Beanstalk Giant');
    game.hand = [giant];
    castAdventure(game, giant);
    const onAdventure = [namesOf(game.exile), game.landsOnBattlefield().length];
    castFromAdventure(game, giant);
    check(
      'Beanstalk Giant: Fertile Footsteps fetches a basic and exiles it, then the Giant is cast from exile',
      [
        onAdventure,
        namesOf(game.exile),
        permanentNames(game.battlefield).includes('Beanstalk Giant'),
      ],
      [[['Beanstalk Giant'], 11], [], true],
    );
  }

  {
    const game = newGameWithTopCards(allDecks, ['Llanowar Elves']);
    putLands(game, 'Forest', 3);
    const caseCard = putOnBattlefield(game, 'Case of the Locked Hothouse');
    const unsolved = game.castFromTopOfLibrary(game.library[0]);
    caseCard.transformed = true;
    game.castFromTopOfLibrary(game.library[0]);
    check(
      'Case of the Locked Hothouse: a creature from the top of the library once solved',
      [
        unsolved,
        permanentNames(game.battlefield).includes('Llanowar Elves'),
        game.library[0].name,
      ],
      [false, true, 'Island'],
    );
  }

  {
    const game = newGameWithTopCards(allDecks, [
      'Forest',
      'Llanowar Elves',
      'Forest',
      'Forest',
      'Forest',
      'Forest',
    ]);
    putLands(game, 'Forest', 6);
    const loot = putOnBattlefield(game, 'Loot, Exuberant Explorer');
    game.activateAbility(loot, 'dig');
    check(
      'Loot: a creature from the top six onto the battlefield, the rest on the bottom',
      [
        permanentNames(game.battlefield).includes('Llanowar Elves'),
        game.library[0].name,
        namesOf(game.library.slice(-5)),
      ],
      [true, 'Island', new Array(5).fill('Forest')],
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Forest', 6);
    const budoka = putOnBattlefield(game, 'Budoka Gardener');
    const unflipped = game.activateAbility(budoka, 'elemental');
    budoka.transformed = true;
    game.activateAbility(budoka, 'elemental');
    const elemental = game.findPermanent('Elemental');
    check(
      'Dokai: a flipped Budoka Gardener makes an X/X Elemental, X our lands',
      [unflipped, elemental?.card.power, elemental?.card.toughness],
      [false, 6, 6],
    );
  }

  {
    const game = newGameWithTopCards(allDecks, ['Forest', 'Forest']);
    putLands(game, 'Forest', 2);
    const landscape = putOnBattlefield(game, 'Myriad Landscape');
    game.activateAbility(landscape, 'two basics');
    const fetched = game.landsOnBattlefield().slice(2);
    check(
      'Myriad Landscape: two basics that share a land type, tapped',
      [
        fetched.length,
        new Set(permanentNames(fetched)).size,
        fetched.every((land) => land.tapped),
        namesOf(game.graveyard),
      ],
      [2, 1, true, ['Myriad Landscape']],
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Forest', 2);
    const field = putOnBattlefield(game, 'Demolition Field');
    game.activateAbility(field, 'basic land');
    check(
      'Demolition Field: sacrificed for a basic',
      [game.landsOnBattlefield().length, namesOf(game.graveyard)],
      [3, ['Demolition Field']],
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Island', 6);
    const zenith = C.get("Blue Sun's Zenith");
    game.hand = [zenith];
    game.castInstantOrSorceryWithX(zenith, 3);
    check(
      "Blue Sun's Zenith: we draw X, and it is shuffled back",
      [game.hand.length, game.library.includes(zenith), game.xOfSpellBeingCast],
      [3, true, 0],
    );
  }

  {
    const game = newGame(allDecks);
    const loot = putOnBattlefield(game, 'Loot, Exuberant Explorer');
    const mindsweeper = putOnBattlefield(game, 'Soratami Mindsweeper');
    putOnBattlefield(game, 'Heartstone');
    const digCost = game.abilityManaCost(loot, 'dig')!.manaValue;
    putOnBattlefield(game, 'Training Grounds');
    check(
      "Heartstone and Training Grounds: creatures' abilities cost less, never below one mana",
      [digCost, game.abilityManaCost(mindsweeper, RETURN_LANDS)!.manaValue],
      [5, 1],
    );
  }

  {
    // Meren's cards (U1c task 6)
    const game = newGame(allDecks);
    putLands(game, 'Forest', 2);
    const shaman = putOnBattlefield(game, 'Fauna Shaman');
    game.hand = [C.get('Llanowar Elves')];
    game.activateAbility(shaman, 'tutor');
    check(
      'Fauna Shaman: {G}, tap, discard a creature card: a creature card to hand',
      [namesOf(game.graveyard), shaman.tapped],
      [['Llanowar Elves'], true],
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Swamp', 12);
    const liliana = putOnBattlefield(game, 'Liliana the Repentant');
    game.graveyard = [C.get('Llanowar Elves'), C.get('Shriekmaw')];
    game.activateAbility(liliana, 'return a creature');
    const wasTwice = game.activateAbility(liliana, 'return a creature');
    check(
      'Liliana: return a creature once (exhaust), a +1/+1 counter on her, mill two as it enters',
      [liliana.counters, wasTwice, game.graveyard.length],
      [1, false, 3],
    );
  }

  {
    const game = newGameWithTopCards(allDecks, ['Sakura-Tribe Elder']);
    const grist = game.enter(C.get('Grist, the Hunger Tide'));
    const startingLoyalty = grist.loyalty;
    game.activateAbility(grist, '+1');
    const insects = game.battlefield.filter(
      (permanent) => permanent.card.name === 'Insect',
    );
    check(
      'Grist +1: loyalty 3 to 4, an Insect, mill a card',
      [startingLoyalty, grist.loyalty, insects.length, game.graveyard.length],
      [3, 4, 1, 1],
    );
    grist.loyalty = 5;
    grist.loyaltyAbilityTurn = undefined;
    const startingLife = game.life.slice();
    game.activateAbility(grist, '-5');
    check(
      'Grist -5: each opponent loses the creature cards in our graveyard',
      startingLife.map((life, slot) => life - game.life[slot]),
      game.life.map(() => 1),
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Forest', 2);
    const fungus = putOnBattlefield(game, 'Insidious Fungus');
    game.hand = [C.get('Forest')];
    game.library.unshift(C.get('Swamp'));
    game.activateAbility(fungus, 'destroy or draw');
    check(
      'Insidious Fungus without a target: draw, a land from hand tapped',
      [
        game.landsOnBattlefield().length,
        game.landsOnBattlefield()[2].tapped,
        game.hand.length,
      ],
      [3, true, 1],
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Swamp', 2);
    putLands(game, 'Forest', 2);
    const backwoods = putOnBattlefield(game, 'Grim Backwoods');
    const elves = putOnBattlefield(game, 'Llanowar Elves');
    game.activateAbility(backwoods, 'draw', [elves]);
    check(
      'Grim Backwoods: sacrifice a creature, draw',
      [namesOf(game.graveyard), game.hand.length, backwoods.tapped],
      [['Llanowar Elves'], 1, true],
    );
  }

  {
    const game = newGame(allDecks);
    const priest = putOnBattlefield(game, 'Priest of Forgotten Gods');
    putOnBattlefield(game, 'Llanowar Elves');
    putOnBattlefield(game, 'Llanowar Elves');
    const startingLife = game.life.slice();
    game.activateAbility(priest, 'sacrifice two');
    check(
      'Priest of Forgotten Gods: each opponent loses 2, {B}{B}, a card',
      [
        startingLife.map((life, slot) => life - game.life[slot]),
        game.pool.B,
        game.hand.length,
        game.battlefield.length,
      ],
      [game.life.map(() => 2), 2, 1, 1],
    );
  }

  {
    const game = newGame(allDecks);
    const wight = putOnBattlefield(game, 'Wight of the Reliquary');
    putOnBattlefield(game, 'Llanowar Elves');
    game.activateAbility(wight, 'land');
    check(
      'Wight of the Reliquary: sacrifice a creature, a land tapped',
      [game.landsOnBattlefield().length, game.landsOnBattlefield()[0]?.tapped],
      [1, true],
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Swamp', 2);
    const shriekmaw = C.get('Shriekmaw');
    game.hand = [shriekmaw];
    const wasCast = castWithEvoke(game, shriekmaw);
    check(
      'Shriekmaw evoked for {1}{B}: cast, then sacrificed',
      [wasCast, game.spellsCast, namesOf(game.graveyard)],
      [true, 1, ['Shriekmaw']],
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Swamp', 5);
    const strider = C.get('Woe Strider');
    game.graveyard = [strider, ...cardsNamed('Swamp', 4)];
    castWithEscape(game, strider);
    check(
      'Woe Strider escapes: four cards exiled, two +1/+1 counters, a Goat',
      [
        game.exile.length,
        game.findPermanent('Woe Strider')?.counters,
        permanentNames(game.battlefield).includes('Goat'),
      ],
      [4, 2, true],
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Island', 2);
    putOnBattlefield(game, UNDERWORLD_BREACH);
    const brainFreeze = C.get('Brain Freeze');
    game.graveyard = [brainFreeze, ...cardsNamed('Swamp', 3)];
    const librariesBefore = game.opponentLibrarySizes.slice();
    const wasCast = castWithBreachEscape(game, brainFreeze);
    check(
      'Underworld Breach: Brain Freeze escapes for {1}{U} and three cards exiled, an opponent mills 3, it goes back to the graveyard',
      [
        wasCast,
        game.exile.length,
        librariesBefore[0] - game.opponentLibrarySizes[0],
        namesOf(game.graveyard),
      ],
      [true, 3, 3, ['Brain Freeze']],
    );
    check(
      'Underworld Breach: no escape without three other cards to exile',
      canEscapeWithBreach(game, brainFreeze),
      false,
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Island', 2);
    putOnBattlefield(game, UNDERWORLD_BREACH);
    const vivi = putOnBattlefield(game, 'Vivi Ornitier');
    const brainFreeze = C.get('Brain Freeze');
    game.graveyard = [brainFreeze, ...cardsNamed('Swamp', 3)];
    const lifeBefore = game.life[0];
    castWithBreachEscape(game, brainFreeze);
    check(
      'Underworld Breach: an escaped spell is cast, so Vivi Ornitier pings each opponent and grows',
      [lifeBefore - game.life[0], vivi.counters],
      [1, 1],
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Island', 2);
    const breach = putOnBattlefield(game, UNDERWORLD_BREACH);
    const diamond = C.get("Lion's Eye Diamond");
    game.graveyard = [diamond, ...cardsNamed('Swamp', 3)];
    castWithBreachEscape(game, diamond);
    check(
      "Underworld Breach: a permanent card (Lion's Eye Diamond) escapes onto the battlefield for its mana cost",
      [game.isOnBattlefield("Lion's Eye Diamond"), game.exile.length],
      [true, 3],
    );
    rulesOf(breach.card)!.onEndStep!(game, breach);
    check(
      'Underworld Breach is sacrificed at the end step',
      game.isOnBattlefield(UNDERWORLD_BREACH),
      false,
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Island', 2);
    game.spellsCast = 2;
    const brainFreeze = C.get('Brain Freeze');
    game.hand = [brainFreeze];
    const librariesBefore = game.opponentLibrarySizes.reduce(
      (total, size) => total + size,
      0,
    );
    game.castInstantOrSorcery(brainFreeze);
    const librariesAfter = game.opponentLibrarySizes.reduce(
      (total, size) => total + size,
      0,
    );
    check(
      'Storm: Brain Freeze as the third spell of the turn is copied twice (9 cards milled)',
      librariesBefore - librariesAfter,
      9,
    );
  }

  {
    const game = newGameWithTopCards(allDecks, ['Shriekmaw']);
    putLands(game, 'Forest', 2);
    // (the Elves tap for the third mana, then are sacrificed)
    const elves = putOnBattlefield(game, 'Llanowar Elves');
    game.tutorTarget = (allowed) => game.library.find(allowed) ?? null;
    const evolution = C.get('Eldritch Evolution');
    game.hand = [evolution];
    game.castInstantOrSorceryChoosing(evolution, elves);
    check(
      'Eldritch Evolution: sacrifice the Elves, no creature over mana value 3, exiled',
      [
        namesOf(game.graveyard),
        namesOf(game.exile),
        permanentNames(game.battlefield).includes('Shriekmaw'),
      ],
      [['Llanowar Elves'], ['Eldritch Evolution'], false],
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Swamp', 3);
    const titan = putOnBattlefield(game, 'Grave Titan');
    const sawInHalf = C.get('Saw in Half');
    game.hand = [sawInHalf];
    game.castInstantOrSorceryChoosing(sawInHalf, titan);
    const copies = game.battlefield.filter(
      (permanent) => permanent.card.name === 'Grave Titan',
    );
    check(
      'Saw in Half: two token copies with half the power and toughness',
      copies.map((copy) => [
        copy.token,
        game.power(copy),
        game.toughness(copy),
      ]),
      [
        [true, 3, 3],
        [true, 3, 3],
      ],
    );
  }

  {
    const game = newGameWithTopCards(allDecks, ['Grave Titan']);
    putLands(game, 'Swamp', 2);
    const konrad = putOnBattlefield(game, 'Syr Konrad, the Grim');
    const opponentLibraryBefore = game.opponentLibrarySizes[0];
    game.activateAbility(konrad, 'each player mills');
    check(
      'Syr Konrad: each player mills one, our creature card pings each opponent',
      [
        opponentLibraryBefore - game.opponentLibrarySizes[0],
        namesOf(game.graveyard),
        game.life[0],
      ],
      [1, ['Grave Titan'], 39],
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Swamp', 2);
    const reclamation = putOnBattlefield(game, 'Phyrexian Reclamation');
    game.graveyard = [C.get('Grave Titan')];
    const lifeBefore = game.myLife;
    game.activateAbility(reclamation, 'return a creature');
    check(
      'Phyrexian Reclamation: pay 2 life, the creature card to hand',
      [lifeBefore - game.myLife, namesOf(game.hand)],
      [2, ['Grave Titan']],
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Swamp', 3);
    const elves = putOnBattlefield(game, 'Llanowar Elves');
    const victimize = C.get('Victimize');
    game.hand = [victimize];
    game.graveyard = [C.get('Grave Titan'), C.get('Shriekmaw')];
    game.castInstantOrSorceryChoosing(victimize, elves);
    check(
      'Victimize: sacrifice the Elves, both creature cards return tapped, the Elves stay',
      [
        namesOf(game.graveyard).sort(),
        game.battlefield
          .filter((permanent) =>
            ['Grave Titan', 'Shriekmaw'].includes(permanent.card.name),
          )
          .map((permanent) => permanent.tapped),
      ],
      [
        ['Llanowar Elves', 'Victimize'],
        [true, true],
      ],
    );
  }

  {
    const game = newGameWithTopCards(allDecks, ['Forest', 'Forest']);
    putLands(game, 'Swamp', 1);
    const villageRites = C.get('Village Rites');
    game.hand = [villageRites];
    const castWithoutCreature = game.castInstantOrSorcery(villageRites);
    putOnBattlefield(game, 'Llanowar Elves');
    game.castInstantOrSorcery(villageRites);
    check(
      'Village Rites: needs a creature to sacrifice, then draws two',
      [castWithoutCreature, namesOf(game.hand), namesOf(game.graveyard).sort()],
      [false, ['Forest', 'Forest'], ['Llanowar Elves', 'Village Rites']],
    );
  }

  {
    const game = newGameWithTopCards(allDecks, ['Forest', 'Swamp']);
    const prophet = putOnBattlefield(game, 'Skull Prophet');
    prophet.sick = false;
    game.activateAbility(prophet, 'mill');
    check(
      'Skull Prophet: {T}, mill two',
      [prophet.tapped, namesOf(game.graveyard)],
      [true, ['Forest', 'Swamp']],
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Swamp', 2);
    const skeleton = C.get('Reassembling Skeleton');
    game.graveyard = [skeleton];
    game.activateFromGraveyard(skeleton, 'return');
    check(
      'Reassembling Skeleton: {1}{B}, back from the graveyard tapped',
      game.battlefield
        .filter((permanent) => permanent.card === skeleton)
        .map((permanent) => permanent.tapped),
      [true],
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Mountain', 5);
    const azula = putOnBattlefield(game, 'Fire Lord Azula');
    azula.isAttacking = true;
    const electrodominance = C.get('Electrodominance');
    game.hand = [electrodominance];
    game.castInstantOrSorceryWithX(electrodominance, 3);
    check(
      "Electrodominance with X = 3: 3 damage, and Fire Lord Azula's copy deals 3 too",
      game.life.reduce((total, life) => total + (40 - life), 0),
      6,
    );
  }

  {
    const game = newGameWithTopCards(allDecks, ['Forest', 'Swamp']);
    putLands(game, 'Swamp', 1);
    const elves = putOnBattlefield(game, 'Llanowar Elves');
    const conviction = C.get('Corrupted Conviction');
    game.hand = [conviction];
    game.castInstantOrSorceryChoosing(conviction, elves);
    check(
      'Corrupted Conviction: sacrifice the picked creature, draw two',
      [namesOf(game.hand), namesOf(game.graveyard).sort()],
      [
        ['Forest', 'Swamp'],
        ['Corrupted Conviction', 'Llanowar Elves'],
      ],
    );
  }

  {
    const game = newGameWithTopCards(allDecks, ['Grave Titan']);
    putLands(game, 'Swamp', 2);
    const elves = putOnBattlefield(game, 'Llanowar Elves');
    const intent = C.get('Diabolic Intent');
    game.hand = [intent];
    game.tutorTarget = (allowed) => game.library.find(allowed) ?? null;
    game.castInstantOrSorceryChoosing(intent, elves);
    check(
      'Diabolic Intent: sacrifice the picked creature, search for a card',
      [namesOf(game.hand), namesOf(game.graveyard).sort()],
      [['Grave Titan'], ['Diabolic Intent', 'Llanowar Elves']],
    );
  }

  {
    const game = newGameWithTopCards(allDecks, ['Grave Titan']);
    putLands(game, 'Swamp', 4);
    const beseech = C.get('Beseech the Mirror');
    game.hand = [beseech];
    game.tutorTarget = (allowed) => game.library.find(allowed) ?? null;
    game.castInstantOrSorcery(beseech);
    check(
      'Beseech the Mirror without a bargain: the card to hand',
      [namesOf(game.hand), game.spellsCast],
      [['Grave Titan'], 1],
    );
  }

  {
    const game = newGameWithTopCards(allDecks, ['Llanowar Elves']);
    putLands(game, 'Swamp', 4);
    const [goat] = game.createTokens(GOAT);
    const beseech = C.get('Beseech the Mirror');
    game.hand = [beseech];
    game.tutorTarget = (allowed) => game.library.find(allowed) ?? null;
    game.castInstantOrSorceryChoosing(beseech, goat);
    check(
      'Beseech the Mirror bargained: the token goes, the card found is cast for free',
      [permanentNames(game.creatures()), game.spellsCast, game.hand.length],
      [['Llanowar Elves'], 2, 0],
    );
  }

  {
    const game = newGameWithTopCards(allDecks, ['Diabolic Intent']);
    putLands(game, 'Swamp', 4);
    const [goat] = game.createTokens(GOAT);
    const beseech = C.get('Beseech the Mirror');
    game.hand = [beseech];
    game.tutorTarget = (allowed) => game.library.find(allowed) ?? null;
    game.castInstantOrSorceryChoosing(beseech, goat);
    check(
      'Beseech the Mirror finds Diabolic Intent: not cast for free without a creature to sacrifice, so to hand',
      [namesOf(game.hand), game.spellsCast],
      [['Diabolic Intent'], 1],
    );
  }

  {
    const game = newGame(allDecks);
    const yahenni = putOnBattlefield(game, 'Yahenni, Undying Partisan');
    check(
      'Yahenni: "another creature", it can not sacrifice itself',
      game.activateAbility(yahenni, 'indestructible'),
      false,
    );
  }

  {
    const game = newGame(allDecks);
    const pippin = putOnBattlefield(game, 'Pippin, Warden of Isengard');
    const elves = putOnBattlefield(game, 'Llanowar Elves');
    game.createTokens(FOOD, 4);
    game.activateAbility(pippin, 'pump');
    check(
      'Pippin: four Foods, the other creatures get +3/+3 and haste',
      [
        game.foodsOnBattlefield().length,
        game.power(elves),
        game.hasOwnKeyword(elves, 'haste'),
        pippin.tapped,
        game.hasOwnKeyword(pippin, 'haste'),
      ],
      [0, 4, true, true, false],
    );
  }

  {
    const game = newGame(allDecks);
    const islands = putLands(game, 'Island', 8);
    const swamps = putLands(game, 'Swamp', 3);
    const guildmage = putOnBattlefield(game, 'Duskmantle Guildmage');
    const monument = putOnBattlefield(game, 'Riverchurn Monument');
    const libraryTotal = () =>
      game.opponentLibrarySizes.reduce((total, size) => total + size, 0);
    const before = libraryTotal();
    game.activateAbility(guildmage, 'life loss');
    game.activateAbility(guildmage, 'mill two');
    check(
      'Duskmantle Guildmage: life per card until end of turn; one opponent mills two',
      [
        game.lifeLostPerCardToOpponentGraveyardThisTurn,
        before - libraryTotal(),
      ],
      [1, 2],
    );
    game.opponentGraveyardSizes = game.life.map(() => 5);
    const beforeExhaust = libraryTotal();
    game.activateAbility(monument, 'mill their graveyards');
    // everything untaps, so only the exhaust stops a second use
    for (const permanent of [monument, ...islands, ...swamps])
      permanent.tapped = false;
    check(
      'Riverchurn Monument exhaust: each opponent mills their graveyard size, once',
      [
        beforeExhaust - libraryTotal(),
        game.activateAbility(monument, 'mill their graveyards'),
      ],
      [5 * game.life.length, false],
    );
  }

  {
    const game = newGame(allDecks);
    const lands = putLands(game, 'Island', 5);
    for (const land of lands) land.tapped = true;
    const opt = C.get('Opt');
    game.weCounteredOurOwnSpell(C.get('Rewind'), opt, 1);
    game.weCounteredOurOwnSpell(C.get("An Offer You Can't Refuse"), opt, 1);
    check(
      'our own counters: Rewind untaps four lands, An Offer gives two Treasures',
      [
        lands.filter((land) => !land.tapped).length,
        permanentNames(game.battlefield).filter((name) => name === 'Treasure')
          .length,
      ],
      [4, 2],
    );
  }

  {
    const game = newGame(allDecks);
    const manaSculpt = C.get('Mana Sculpt');
    const ponder = C.get('Ponder');
    game.weCounteredOurOwnSpell(manaSculpt, ponder, 3);
    const withoutWizard = game.colourlessManaAtNextMainPhase;
    putOnBattlefield(game, 'Baral, Chief of Compliance');
    game.weCounteredOurOwnSpell(manaSculpt, ponder, 3);
    const withWizard = game.colourlessManaAtNextMainPhase;
    game.weCounteredSpell(manaSculpt, C.get('Grave Titan'));
    game.enterStep('main2');
    check(
      "Mana Sculpt: no mana without a Wizard; with one, the mana spent on our own spell (3), an opponent's spell's " +
        'mana value (6), all as the next main phase begins',
      [withoutWizard, withWizard, game.pool.C],
      [0, 3, 9],
    );
  }

  const wrong = checks
    .map(([label, actual, expected]): [string, string, string] => [
      label,
      JSON.stringify(actual),
      JSON.stringify(expected),
    ])
    .filter(([, actual, expected]) => actual !== expected)
    .map(
      ([label, actual, expected]) =>
        `${label}: ${actual}, expected ${expected}`,
    );
  const isGood = wrong.length === 0;
  console.log(
    `${isGood ? 'OK ' : 'BAD'} activated ability card rules: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
