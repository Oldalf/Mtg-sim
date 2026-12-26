/**
 * Searches that put a permanent onto the battlefield or a card into hand or on top of the library, added for Sisay
 * (cEDH, step 13 C2c): Sisay's own ability, Green Sun's Zenith, Chord of Calling, Nature's Rhythm, Neoform, Eladamri's
 * Call, Enlightened Tutor, Imperial Seal, Summoner's Pact, Ranger-Captain of Eos and Formidable Speaker. Which card a
 * search takes is the deck's choice: `cardToPutOntoBattlefieldFromLibrary` for one that goes onto the battlefield,
 * `tutorTarget` (through doTutor) for one that goes to hand or on top.
 */
import { Cost, coloursOf, hasSubtype } from '../cards/cards';
import type { CardDef } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import type { CardRules } from './card-rules';
import { SACRIFICE_A_CREATURE } from './creature-spells';
import { FORMIDABLE_SPEAKER, untapPermanents } from './untappers';

export const SISAY = 'Sisay, Weatherlight Captain';
/** What Summoner's Pact costs at our next upkeep (we lose the game if we can't pay). */
export const SUMMONERS_PACT_UPKEEP_COST = '{2}{G}{G}';

const isLegendary = (card: CardDef) => card.types.has('legendary');
const isGreen = (card: CardDef) => coloursOf(card).includes('G');
const isPermanentCard = (card: CardDef) =>
  !card.isInstantOrSorcery && !card.types.has('battle');

/** Sisay's power bonus: one for each colour among our other legendary permanents. */
export function coloursAmongOtherLegends(
  game: GameCore,
  sisay: Permanent,
): number {
  const colours = new Set<string>();
  for (const permanent of game.battlefield)
    if (permanent !== sisay && isLegendary(permanent.card))
      for (const colour of coloursOf(permanent.card)) colours.add(colour);
  return colours.size;
}

/** The X of the spell being resolved ("x=3"), 0 without one. */
function xOf(mode: string | null): number {
  return mode?.startsWith('x=') ? Number(mode.slice(2)) : 0;
}

/** Searches our library for a card that passes `allowed` and puts the one the deck picks onto the battlefield (a
 *  land as a land drop would, untapped). `source` names the card for the log. Returns the card, or null. */
export function putCardFromLibraryOntoBattlefield(
  game: GameCore,
  allowed: (card: CardDef) => boolean,
  source: CardDef,
): CardDef | null {
  if (game.avoidsSearchingLibrary()) return null;
  return game.searchLibrary(() => {
    const candidates = game.library.filter(allowed);
    if (!candidates.length) {
      game.shuffle();
      return null;
    }
    const chosen = game.cardToPutOntoBattlefieldFromLibrary(candidates, source);
    if (game.opponentTakesFoundCard(chosen)) return null;
    // (putLandFromLibrary takes the land out of the library and logs it itself)
    if (chosen.land !== null) game.putLandFromLibrary(chosen, source.name);
    else {
      game.say(source, `-> ${chosen.name} onto the battlefield`);
      game.takeCard(chosen, 'library');
      game.enter(chosen, 'library');
    }
    game.shuffle();
    return chosen;
  });
}

/** Searches for up to `count` cards that pass `allowed`, to hand: one search, one card at a time (the deck picks). */
function tutorUpTo(
  game: GameCore,
  count: number,
  allowed: (card: CardDef) => boolean,
): void {
  game.searchLibrary(() => {
    for (let found = 0; found < count; found++) game.doTutor(allowed, false);
  });
}

/** May Sisay's ability find a card now (a legendary permanent card with mana value less than her power)? */
function legendsSisayCanFind(game: GameCore, sisay: Permanent): CardDef[] {
  const power = game.power(sisay);
  return game.library.filter(
    (card) =>
      isLegendary(card) && isPermanentCard(card) && card.manaValue < power,
  );
}

export const TUTORS_ONTO_BATTLEFIELD: CardRules[] = [
  {
    // enters: may search for an Equipment card, to hand
    // CHECK WHEN ANOTHER DECK PLAYS IT: {1}{W}, {T}: put an Equipment from hand onto the battlefield is not modelled.
    names: ['Stoneforge Mystic'],
    onEnter(game) {
      game.doTutor((card) => hasSubtype(card, 'equipment'), false);
    },
  },
  {
    // {3}{W}: the top four, a creature card with mana value 3 or less to hand (the deck's tutorTarget picks, or none),
    // the rest to the bottom in a random order. Not a search (no shuffle, nothing for Archivist of Oghma).
    names: ['Recruitment Officer'],
    activatedAbilities: [
      {
        name: 'dig',
        manaCost: '{3}{W}',
        resolve(game, officer) {
          const topFour = game.library.slice(0, 4);
          const found = game.tutorTarget(
            (card) =>
              topFour.includes(card) && card.isCreature && card.manaValue <= 3,
            false,
          );
          const looked = game.takeTopCardsOfLibrary(topFour.length);
          const rest = looked.filter((card) => card !== found);
          game.rng.shuffle(rest);
          game.putCards(rest, 'library');
          if (!found) return;
          game.putCard(found, 'hand');
          game.say(officer.card, '-> to hand', found);
        },
      },
    ],
  },
  {
    // she gets +1/+1 for each colour among our other legendary permanents; WUBRG: a legendary permanent card with
    // mana value less than her power onto the battlefield (no {T}: as often as we can pay, at instant speed)
    names: [SISAY],
    powerAndToughnessBonus: (game, sisay, creature) =>
      creature === sisay ? coloursAmongOtherLegends(game, sisay) : 0,
    activatedAbilities: [
      {
        name: 'search',
        manaCost: '{W}{U}{B}{R}{G}',
        // (never into an opponent's Opposition Agent: it would take the legend)
        canActivate: (game, sisay) =>
          legendsSisayCanFind(game, sisay).length > 0 &&
          !game.isSearchTakenByOpponent(),
        resolve(game, sisay) {
          const candidates = legendsSisayCanFind(game, sisay);
          putCardFromLibraryOntoBattlefield(
            game,
            (card) => candidates.includes(card),
            sisay.card,
          );
        },
      },
    ],
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: it goes to the graveyard, not shuffled back into the library.
    names: ["Green Sun's Zenith"],
    resolve(game, spell, { mode }) {
      const x = xOf(mode);
      putCardFromLibraryOntoBattlefield(
        game,
        (card) => card.isCreature && isGreen(card) && card.manaValue <= x,
        spell,
      );
    },
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: convoke (tapping creatures to pay) is not modelled.
    names: ['Chord of Calling'],
    resolve(game, spell, { mode }) {
      const x = xOf(mode);
      putCardFromLibraryOntoBattlefield(
        game,
        (card) => card.isCreature && card.manaValue <= x,
        spell,
      );
    },
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: harmonize (casting it again from the graveyard) is not modelled.
    names: ["Nature's Rhythm"],
    resolve(game, spell, { mode }) {
      const x = xOf(mode);
      putCardFromLibraryOntoBattlefield(
        game,
        (card) => card.isCreature && card.manaValue <= x,
        spell,
      );
    },
  },
  {
    // sacrifice a creature: a creature card with mana value one more, with an extra +1/+1 counter
    names: ['Neoform'],
    additionalCost: {
      ...SACRIFICE_A_CREATURE,
      pay(game, spell) {
        const before = game.creatures();
        SACRIFICE_A_CREATURE.pay(game, spell);
        const sacrificed = before.find(
          (creature) => !game.battlefield.includes(creature),
        );
        game.manaValueSacrificedForSpell = sacrificed?.card.manaValue ?? 0;
      },
    },
    resolve(game, spell) {
      const manaValue = game.manaValueSacrificedForSpell + 1;
      const found = putCardFromLibraryOntoBattlefield(
        game,
        (card) => card.isCreature && card.manaValue === manaValue,
        spell,
      );
      const permanent = found && game.findPermanent(found.name);
      if (permanent) game.addCounters(permanent, 1);
    },
  },
  {
    names: ["Eladamri's Call"],
    resolve(game) {
      game.doTutor((card) => card.isCreature, false);
    },
  },
  {
    names: ['Enlightened Tutor'],
    resolve(game) {
      game.doTutor(
        (card) => card.types.has('artifact') || card.types.has('enchantment'),
        true,
      );
    },
  },
  {
    // a creature card, revealed, on top of the library
    names: ['Worldly Tutor'],
    resolve(game) {
      game.doTutor((card) => card.isCreature, true);
    },
  },
  {
    names: ['Imperial Seal'],
    resolve(game) {
      game.doTutor(() => true, true);
      game.loseLife(2);
    },
  },
  {
    // us and one opponent: each puts a card on top. We choose the opponent whose turn comes last.
    names: ['Scheming Symmetry'],
    resolve(game) {
      game.doTutor(() => true, true);
      game.lastOpponentTutorsToTop();
    },
  },
  {
    // a green creature card to hand; at our next upkeep pay {2}{G}{G} or lose the game
    names: ["Summoner's Pact"],
    resolve(game) {
      game.doTutor((card) => card.isCreature && isGreen(card), false);
      game.costsDueAtNextUpkeep.push(SUMMONERS_PACT_UPKEEP_COST);
    },
  },
  {
    // enters: a creature card with mana value 1 or less; sacrifice it: the opponents can't cast noncreature spells
    // this turn (the deck decides when)
    names: ['Ranger-Captain of Eos'],
    onEnter(game) {
      game.doTutor((card) => card.isCreature && card.manaValue <= 1, false);
    },
    activatedAbilities: [
      {
        name: 'lock noncreature spells',
        resolve(game, captain) {
          game.sacrifice(captain);
          game.turnOpponentsCantCastNoncreatureSpells = game.turn;
          game.say(
            "Ranger-Captain of Eos: the opponents can't cast noncreature spells this turn",
          );
        },
      },
    ],
  },
  {
    // pay {1} and remove a wish counter: any card to hand, then an opponent gets the Talisman (it leaves our
    // battlefield). Used as it enters, when {1} is left: a card cast on its own is a tutor. (A deck that casts it from
    // hand pays the {1} with the cast: castAndActivateWishclaw, so it never enters.)
    names: ['Wishclaw Talisman'],
    onEnter(game, talisman) {
      if (!game.pay(new Cost(1))) return;
      game.say(talisman.card, ': tutor');
      game.doTutor(() => true, false);
      // an opponent gains control: a card of another player goes home, ours is theirs now
      game.takeFromBattlefield(talisman);
      if (talisman.isAnotherPlayersCard)
        game.putCard(talisman.card, 'graveyard');
      else game.moveRecorder?.noteCardGivenAway(talisman.card);
    },
  },
  {
    // up to two creature cards with mana value 1 or less, to hand (our library, whoever owns the card)
    names: ['Ranger of Eos'],
    onEnter(game) {
      tutorUpTo(game, 2, (card) => card.isCreature && card.manaValue <= 1);
    },
  },
  {
    names: ['Brightglass Gearhulk'],
    onEnter(game) {
      tutorUpTo(
        game,
        2,
        (card) =>
          (card.isCreature ||
            card.types.has('artifact') ||
            card.types.has('enchantment')) &&
          card.manaValue <= 1,
      );
    },
  },
  {
    names: ['Recruiter of the Guard'],
    onEnter(game) {
      tutorUpTo(game, 1, (card) => card.isCreature && card.toughness <= 2);
    },
  },
  {
    // a nonlegendary green creature card with mana value 3 or less onto the battlefield
    names: ['Woodland Bellower'],
    onEnter(game, bellower) {
      putCardFromLibraryOntoBattlefield(
        game,
        (card) =>
          card.isCreature &&
          isGreen(card) &&
          !isLegendary(card) &&
          card.manaValue <= 3,
        bellower.card,
      );
    },
  },
  {
    // the first mode only: a creature card to hand, or a land card onto the battlefield tapped (the other modes are
    // the answer table's, ANSWERS)
    names: ["Archdruid's Charm"],
    resolve(game, spell) {
      if (game.avoidsSearchingLibrary()) return;
      game.searchLibrary(() => {
        const found = game.tutorTarget(
          (card) => card.isCreature || card.land !== null,
          false,
          null,
          true,
        );
        if (found === null) return game.shuffle();
        if (game.opponentTakesFoundCard(found)) return;
        if (found.land !== null) {
          game.putLandFromLibrary(found, spell.name);
          game.battlefield[game.battlefield.length - 1].tapped = true;
        } else {
          game.takeCard(found, 'library');
          game.putCard(found, 'hand');
          game.say(spell, '-> tutor', found);
        }
        game.shuffle();
      });
    },
  },
  {
    // it may discard a card (the one we want least) to find a creature card; {1}, {T}: untap another permanent
    // as it enters we may discard a card to search for an enchantment card, to hand
    names: ['Pia, Aether Ascetic'],
    onEnter(game) {
      const isEnchantment = (card: CardDef) => card.types.has('enchantment');
      if (!game.hand.length || !game.library.some(isEnchantment)) return;
      game.discard(1);
      game.doTutor(isEnchantment, false);
    },
  },
  {
    names: [FORMIDABLE_SPEAKER],
    onEnter(game) {
      if (!game.hand.length) return;
      game.discard(1);
      game.doTutor((card) => card.isCreature, false);
    },
    activatedAbilities: [
      {
        name: 'untap one for {1}',
        manaCost: '{1}',
        tapsIt: true,
        resolve(game, speaker, chosen) {
          untapPermanents(
            game,
            speaker,
            chosen,
            1,
            (permanent) => permanent !== speaker,
          );
        },
      },
    ],
  },
];

/** Pays what pacts cost at this upkeep; one we can't pay loses the game (Summoner's Pact). */
export function payCostsDueAtUpkeep(game: GameCore): void {
  const costs = game.costsDueAtNextUpkeep;
  if (!costs.length) return;
  game.costsDueAtNextUpkeep = [];
  for (const cost of costs) {
    if (game.pay(Cost.parse(cost))) game.say(`pay ${cost} for a pact`);
    else {
      game.say(`can't pay ${cost} for a pact: the game is lost`);
      game.died = true;
    }
  }
}
