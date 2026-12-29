/**
 * Mana sources that need more than a line in card-facts.ts: fast mana (Mana Vault, Lotus Petal, Tinder Wall, Wild
 * Cantor, Lion's Eye Diamond, the Moxen), lands
 * with a cost or a count (Ancient Tomb, Gaea's Cradle), sources of several colours (Bloom Tender), mana that other
 * permanents add or grant (Kinnan, Badgermole Cub, Esika, Cryptolith Rite, Enduring Vitality, Katilda, Relic of
 * Legends), Treasure makers (Smothering Tithe, Lotho, Ragavan) and The Cabbage Merchant's Foods. Added for Sisay
 * (cEDH), 2026-12-06.
 *
 * Mana kinds (GameCore.manaSourceKind): 'A3' is three mana in any combination of colours, '+WG' is one {W} and one
 * {G} (engine/game/mana-payment.ts).
 */
import { coloursOf, hasCreatureType } from '../cards/cards';
import type { CardDef } from '../cards/cards';
import { FOOD, TREASURE } from '../cards/tokens';
import type { GameCore } from '../game/game-core';
import type { ManaPool, Permanent } from '../game/game-types';
import type { ActivatedAbility, CardRules } from './card-rules';
import { isOurSecondSpellThisTurn } from './cast-triggers';

const COLOUR_ORDER = ['W', 'U', 'B', 'R', 'G'] as const;
/** Orcish Lumberjack's mana for one Forest. */
const LUMBERJACK_MANA = 3;
/** Treasonous Ogre: the life paid for each {R}, and the most {R} one activation of ours makes (one ability each). */
const TREASONOUS_OGRE_LIFE_PER_RED = 3;
const MOST_RED_FROM_TREASONOUS_OGRE = 5;

/** The kind of a source that makes one mana of any of these colours: one colour, or "W/U" style, or null for none. */
function oneManaOfColours(colours: Set<string>): string | null {
  const ordered = COLOUR_ORDER.filter((colour) => colours.has(colour));
  if (!ordered.length) return null;
  return ordered.join('/');
}

const isLegendary = (card: CardDef) => card.types.has('legendary');

/** The colours among our permanents (Bloom Tender), or among some of them. */
function coloursAmong(permanents: Permanent[]): Set<string> {
  const colours = new Set<string>();
  for (const permanent of permanents)
    for (const colour of coloursOf(permanent.card)) colours.add(colour);
  return colours;
}

/** "Add one mana of any color that a land an opponent controls could produce": of our colours among those, {C} when
 *  they are all colours we don't play, nothing when the opponents' lands make no colour. */
function kindOfOpponentsLands(game: GameCore): string | null {
  const colours = game.coloursOfOpponentsLands();
  if (!colours) return 'A';
  if (!colours.size) return null;
  if (game.colors.every((colour) => colours.has(colour))) return 'A';
  const ofOurs = game.colors.filter((colour) => colours.has(colour));
  return oneManaOfColours(new Set(ofOurs)) ?? 'C';
}

const grantsAnyColour = { kind: 'A' };

/** A card of ours that left the battlefield as it entered (Mox Diamond without a land to discard). */
function putIntoGraveyardInstead(game: GameCore, permanent: Permanent): void {
  game.takeFromBattlefield(permanent);
  game.putCard(permanent.card, 'graveyard');
}

export const MANA_SOURCES: CardRules[] = [
  // ---------------------------------------------------------------- lands
  {
    names: ['Exotic Orchard', 'Fellwar Stone'],
    manaSourceKind: kindOfOpponentsLands,
  },
  {
    names: ['Ancient Tomb'],
    damageWhenTappedForMana: 2,
  },
  {
    // {T}: Add {C}{C} (card-facts.ts); "When you play another land, sacrifice City of Traitors": tapped for its mana
    // first if it is untapped, as a player does in response
    names: ['City of Traitors'],
    onWePlayAnotherLand(game, city) {
      if (!city.tapped) {
        city.tapped = true;
        game.pool.C += 2;
      }
      game.say(city.card, 'is sacrificed (another land played)');
      game.sacrifice(city);
    },
  },
  {
    names: ["Gaea's Cradle"],
    manaSourceKind(game) {
      const creatures = game.creatures().length;
      return creatures ? '+' + 'G'.repeat(creatures) : null;
    },
  },
  // ---------------------------------------------------------------- fast mana
  {
    names: ['Mana Vault'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: paying {4} in the upkeep to untap it, and the 1 damage in the draw step while
    // it is tapped, are not modelled: it is used once.
    manaSourceKind: () => 'C3',
    doesNotUntapInOurUntapStep: true,
  },
  {
    // {T}: {C}{C}{C}, it doesn't untap and {4} untaps it: used once, like Mana Vault
    names: ['Grim Monolith'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: paying {4} to untap it is not modelled. Its mana is in card-facts.ts (ROCKS).
    // The untap matters with a reducer of artifact abilities (Power Artifact, Zirda, the Dawnwaker: {2}, so each loop
    // nets {C}: endless colourless mana) or Rings of Brighthearth; Biomancer's Familiar, Training Grounds and
    // Heartstone reduce creatures' abilities only, and Kinnan's extra {C} makes it break even.
    doesNotUntapInOurUntapStep: true,
  },
  {
    // {T}: {C}, or {T}: {U} or {R} and 1 damage to us. The engine can't tell which a payment uses, so it is {U} or {R}
    // with the damage every time (a payment of generic mana with it costs the life too). Elves of Deep Shadow: {T}: {B}
    // and 1 damage to us.
    // (their mana is in card-facts.ts, ROCKS and MANA_CREATURES)
    names: [
      'Talisman of Creativity',
      'Talisman of Impulse',
      'Elves of Deep Shadow',
    ],
    damageWhenTappedForMana: 1,
  },
  {
    names: ['Lotus Petal'],
    manaSourceKind: (game) => (game.isKeepingExpendableManaBack ? null : 'A'),
    isSacrificedForMana: true,
  },
  {
    // "Sacrifice this creature: Add {R}{R}": no {T}, so it is mana the turn it enters (a ritual for {G})
    names: ['Tinder Wall'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its {R}, sacrifice: 2 damage to a creature it blocks is not modelled.
    manaSourceKind: (game) => (game.isKeepingExpendableManaBack ? null : '+RR'),
    isSacrificedForMana: true,
    hasManaAbilityWithoutTap: true,
  },
  {
    // "Sacrifice this creature: Add one mana of any color": no {T}, so it is mana the turn it enters
    names: ['Wild Cantor'],
    manaSourceKind: (game) => (game.isKeepingExpendableManaBack ? null : 'A'),
    isSacrificedForMana: true,
    hasManaAbilityWithoutTap: true,
  },
  {
    // "Discard your hand, Sacrifice this artifact: Add three mana of any one color. Activate only as an instant."
    // No manaSourceKind: a payment would throw the hand away for any spell, so only a deck activates it.
    names: ["Lion's Eye Diamond"],
    activatedAbilities: [
      {
        name: 'mana',
        resolve(game, diamond) {
          const handSize = game.discardHand();
          game.sacrifice(diamond);
          const colour = game.colourOfAnyColourMana();
          game.pool[colour] += 3;
          game.say(
            diamond.card,
            `discards the hand (${handSize} cards): ${colour.repeat(3)}`,
          );
        },
      },
    ],
  },
  {
    // imprint: the card in hand we want least that has a colour; it makes one mana of the card's colours
    names: ['Chrome Mox'],
    onEnter(game, mox) {
      if (!game.wantsToImprintOnChromeMox()) return;
      const colouredCards = game.hand.filter(
        (card) =>
          card.land === null &&
          !card.types.has('artifact') &&
          coloursOf(card).length > 0,
      );
      if (!colouredCards.length) return;
      const imprinted = colouredCards.reduce((least, card) =>
        game.discardValue(card) < game.discardValue(least) ? card : least,
      );
      game.takeCard(imprinted, 'hand');
      game.putCard(imprinted, 'exile');
      mox.cardsExiledWithIt = [imprinted];
      game.say(mox.card, `imprints ${imprinted.name}`);
    },
    manaSourceKind: (_game, mox) =>
      oneManaOfColours(
        new Set(coloursOf(mox.cardsExiledWithIt?.[0] ?? mox.card)),
      ),
  },
  {
    // it enters only by discarding a land card (the one we want least); with none it goes to the graveyard
    names: ['Mox Diamond'],
    onEnter(game, mox) {
      const lands = game.hand.filter((card) => card.land !== null);
      if (!lands.length) {
        putIntoGraveyardInstead(game, mox);
        game.say(mox.card, 'no land to discard: to the graveyard');
        return;
      }
      const land = lands.reduce((least, card) =>
        game.discardValue(card) < game.discardValue(least) ? card : least,
      );
      game.takeCard(land, 'hand');
      game.toGraveyard(land);
      game.say(mox.card, `discards ${land.name}`);
    },
    manaSourceKind: () => 'A',
  },
  {
    // one mana of any colour among our legendary creatures and planeswalkers
    names: ['Mox Amber'],
    manaSourceKind: (game) =>
      oneManaOfColours(
        coloursAmong(
          game.battlefield.filter(
            (permanent) =>
              isLegendary(permanent.card) &&
              (permanent.card.isCreature ||
                permanent.card.types.has('planeswalker')),
          ),
        ),
      ),
  },
  {
    // its coloured mana is for creature spells of the type named only (engine/game/spell-only-mana.ts)
    names: ['Cavern of Souls'],
    manaSourceKind: () => 'C',
  },
  {
    // metalcraft: three or more artifacts (itself too)
    names: ['Mox Opal'],
    manaSourceKind: (game) =>
      game.battlefield.filter((permanent) =>
        permanent.card.types.has('artifact'),
      ).length >= 3
        ? 'A'
        : null,
  },
  // ---------------------------------------------------------------- mana creatures
  {
    // one mana of each colour among permanents we control
    names: ['Bloom Tender'],
    manaSourceKind(game) {
      const colours = coloursAmong(game.battlefield);
      return (
        '+' + COLOUR_ORDER.filter((colour) => colours.has(colour)).join('')
      );
    },
  },
  {
    // exile a land card from a graveyard (ours: a goldfish opponent's graveyard is not kept)
    names: ['Deathrite Shaman'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the opponents' graveyards, and its {G} ability (gain 2), are not used.
    activatedAbilities: [
      {
        // {B}, {T}: exile an instant or sorcery card from a graveyard; each opponent loses 2 life
        name: 'drain',
        manaCost: '{B}',
        tapsIt: true,
        canActivate: (game) =>
          game.graveyard.some((card) => card.isInstantOrSorcery),
        resolve(game, deathrite) {
          const fuel = game.graveyard.find((card) => card.isInstantOrSorcery)!;
          game.takeCard(fuel, 'graveyard');
          game.putCard(fuel, 'exile');
          game.say(deathrite.card, `exiles ${fuel.name}`);
          game.drainEach(2, deathrite.card.name);
        },
      },
    ],
    manaSourceKind: (game) =>
      game.graveyard.some((card) => card.land !== null) ? 'A' : null,
    onTappedForMana(game) {
      const land = game.graveyard.find((card) => card.land !== null);
      if (!land) return;
      game.takeCard(land, 'graveyard');
      game.putCard(land, 'exile');
    },
  },
  {
    // whenever we tap a nonland permanent for mana, one more mana of a type it made
    names: ['Kinnan, Bonder Prodigy'],
    // {5}{G}{U}: look at the top five; a non-Human creature card among them (the deck's choice:
    // cardToPutOntoBattlefieldFromLibrary) onto the battlefield, the rest on the bottom in a random order. A deck must
    // add it to its candidates (the planner does not use it).
    activatedAbilities: [
      {
        name: 'look at the top five',
        manaCost: '{5}{G}{U}',
        resolve(game, kinnan) {
          const topFive = game.takeTopCardsOfLibrary(5);
          const creatures = topFive.filter(
            (card) => card.isCreature && !hasCreatureType(card, 'Human'),
          );
          const chosen = creatures.length
            ? game.cardToPutOntoBattlefieldFromLibrary(creatures, kinnan.card)
            : null;
          const rest = topFive.filter((card) => card !== chosen);
          game.rng.shuffle(rest);
          game.putCards(rest, 'library');
          if (!chosen) {
            game.say(kinnan.card, 'finds no non-Human creature');
            return;
          }
          game.say(kinnan.card, `-> ${chosen.name} onto the battlefield`);
          game.enter(chosen, 'library');
        },
      },
    ],
    onOurPermanentTappedForMana(game, _kinnan, _tapped, produced) {
      const madeTypes = (Object.keys(produced) as (keyof ManaPool)[]).filter(
        (manaType) => produced[manaType] > 0,
      );
      if (!madeTypes.length) return;
      const payment = game.costBeingPaid;
      const needed = payment
        ? game.short(payment.cost, payment.isInstantOrSorcery)
        : null;
      const manaType =
        madeTypes.find((type) => type === needed) ?? madeTypes[0];
      game.pool[manaType] += 1;
    },
    extraManaWhenTapped: () => 1,
  },
  {
    // as it enters, earthbend 1 (GameCore.earthbend: the choice landToEarthbend); whenever we tap a creature for
    // mana, one more {G}
    names: ['Badgermole Cub'],
    onEnter(game) {
      game.earthbend(1);
    },
    onOurPermanentTappedForMana(game, _cub, tapped) {
      if (tapped.isCreature) game.pool.G += 1;
    },
    extraManaWhenTapped: (_game, _cub, tapped) => (tapped.isCreature ? 1 : 0),
  },
  {
    names: ['Esika, God of the Tree'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the back face (The Prismatic Bridge) is never cast; vigilance for the other
    // legendary creatures is not given.
    manaSourceKind: () => 'A',
    grantsManaAbility: (_game, esika, creature) =>
      creature !== esika && isLegendary(creature.card) ? grantsAnyColour : null,
  },
  {
    names: ['Cryptolith Rite', 'Enduring Vitality'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: Enduring Vitality coming back as an enchantment when it dies is not modelled.
    grantsManaAbility: () => grantsAnyColour,
  },
  {
    // Humans have "{T}: Add one mana of any of this creature's colors"
    // {4}{G}{W}, {T}: a +1/+1 counter on each creature we control
    names: ['Katilda, Dawnhart Prime'],
    activatedAbilities: [
      {
        name: 'counters',
        manaCost: '{4}{G}{W}',
        tapsIt: true,
        resolve(game, katilda) {
          for (const creature of game.creatures())
            game.addCounters(creature, 1);
          game.say(
            katilda.card,
            'puts a +1/+1 counter on each of our creatures',
          );
        },
      },
    ],
    grantsManaAbility(_game, _katilda, creature) {
      if (!hasCreatureType(creature.card, 'Human')) return null;
      const kind = oneManaOfColours(new Set(coloursOf(creature.card)));
      return kind ? { kind } : null;
    },
  },
  {
    // {T}: one mana of any colour; and "tap an untapped legendary creature you control": a cost, so a creature that
    // just arrived can pay it
    names: ['Relic of Legends'],
    manaSourceKind: () => 'A',
    grantsManaAbility: (_game, _relic, creature) =>
      isLegendary(creature.card) ? { kind: 'A', evenIfSick: true } : null,
  },
  // ---------------------------------------------------------------- Treasures
  {
    // whenever an opponent draws a card, a Treasure unless that player pays {2}: they never pay (Pontus, 2026-12-06).
    // A pod counts every real draw; a goldfish opponent's draw step is counted at its upkeep, and its other draws
    // are the ones our cards make (GameCore.opponentDraws).
    names: ['Smothering Tithe'],
    onOpponentUpkeep(game) {
      if (!game.isPodGame()) game.createTokens(TREASURE);
    },
    onOpponentDrawsCard(game) {
      game.createTokens(TREASURE);
    },
  },
  {
    // menace (card text); one or more of our creatures deal combat damage to a player: a Treasure
    names: ['Professional Face-Breaker'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: "sacrifice a Treasure: exile the top card, you may play it this turn" is not
    // modelled (a Treasure is spent as mana).
    onOurCreaturesDealCombatDamage(game) {
      game.createTokens(TREASURE);
    },
  },
  {
    // whenever a player casts their second spell each turn: we lose 1 life and get a Treasure
    names: ['Lotho, Corrupt Shirriff'],
    // (a goldfish opponent's second spell only with the busy_opponents setting; in a pod each opponent's spells are
    // counted on Lotho, per turn)
    onWeCastSpell(game) {
      if (isOurSecondSpellThisTurn(game)) makeLothoTreasure(game);
    },
    onGoldfishOpponentCastsTwoSpells: makeLothoTreasure,
    onOpponentCasts(game, lotho, _spell, _caster, casterSlot) {
      const spellsOfCaster = `spell of opponent ${casterSlot}`;
      lotho.usesThisTurn.push(spellsOfCaster);
      if (lotho.timesUsedThisTurn(spellsOfCaster) === 2)
        makeLothoTreasure(game);
    },
  },
  {
    names: ['Ragavan, Nimble Pilferer'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the exiled card it may cast and its dash are not modelled.
    onCombatDamageToPlayer(game) {
      game.createTokens(TREASURE);
    },
  },
  {
    names: ['Tataru Taru'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the opponent's draw is taken as declined, so Scions' Secretary makes nothing in
    // a goldfish game; in a pod the opponents' draws outside their turns are not watched.
    onEnter(game) {
      game.draw(1);
    },
  },
  // ---------------------------------------------------------------- Foods
  {
    // whenever an opponent casts a noncreature spell, a Food; two untapped Foods tap for one mana of any colour
    names: ['The Cabbage Merchant'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: sacrificing a Food when a creature deals combat damage to us is not modelled; a
    // deck that uses Foods for anything else needs the mana to tap both Foods of a pair (isStandingForFoodPair).
    foodPairsTapForMana: true,
    onOpponentCasts(game, _merchant, spell) {
      if (!spell.isCreature) game.createTokens(FOOD);
    },
    onGoldfishOpponentCastsTwoSpells(game) {
      game.createTokens(FOOD);
    },
  },
  {
    // {T}, sacrifice it: {C}{C} (its plain {T}: {C} comes from its land text). Tried like a ritual (planner.ts).
    names: ['Crystal Vein'],
    activatedAbilities: [
      {
        name: 'sacrifice for mana',
        tapsIt: true,
        manaMade: () => ({ C: 2 }),
        resolve(game, vein) {
          game.sacrifice(vein);
          game.pool.C += 2;
          game.say(vein.card, 'is sacrificed for {C}{C}');
        },
      },
    ],
  },
  {
    // {T}, sacrifice a Forest: three mana in any combination of {R} and/or {G}. Tried like a ritual (planner.ts):
    // used only when its mana lets us cast something better.
    names: ['Orcish Lumberjack'],
    activatedAbilities: [
      {
        name: 'mana',
        tapsIt: true,
        canActivate: (game) => game.forestToSacrifice() !== null,
        manaMade: (game) => lumberjackMana(game),
        resolve(game, lumberjack) {
          const forest = game.forestToSacrifice();
          if (!forest) return;
          // an untapped Forest makes its mana first (a mana ability, activated while we pay)
          if (!forest.tapped) game.tap(forest, 'N');
          game.sacrifice(forest);
          const mana = lumberjackMana(game);
          for (const colour of ['R', 'G'] as const)
            game.pool[colour] += mana[colour] ?? 0;
          game.say(lumberjack.card, 'sacrifices', forest.card, 'for 3 mana');
        },
      },
    ],
  },
  {
    // Pay 3 life: {R}, as often as we like, down to lifeToKeepWhenPayingLifeForMana. One ability per number of {R}
    // (1 to 5), so the planner, which tries each like a ritual, can find the amount a play needs.
    names: ['Treasonous Ogre'],
    activatedAbilities: Array.from(
      { length: MOST_RED_FROM_TREASONOUS_OGRE },
      (_, index) => treasonousOgreAbility(index + 1),
    ),
  },
];

/** Orcish Lumberjack's three mana, each {R} or {G}: the colour the deck picks for "any colour" if it is one of those,
 *  else {R}. */
function lumberjackMana(game: GameCore): Partial<ManaPool> {
  const picked = game.colourOfAnyColourMana();
  const colour = picked === 'G' ? 'G' : 'R';
  return { [colour]: LUMBERJACK_MANA };
}

/** Treasonous Ogre paying 3 life `redMana` times for that much {R}. */
function treasonousOgreAbility(redMana: number): ActivatedAbility {
  const life = TREASONOUS_OGRE_LIFE_PER_RED * redMana;
  return {
    name: `mana ${redMana}`,
    canActivate: (game) =>
      game.myLife - life >= game.lifeToKeepWhenPayingLifeForMana(),
    manaMade: () => ({ R: redMana }),
    resolve(game, ogre) {
      game.loseLife(life);
      game.pool.R += redMana;
      game.say(ogre.card, `: pay ${life} life for ${redMana} {R}`);
    },
  };
}

/** Lotho's trigger: we lose 1 life and get a Treasure. */
function makeLothoTreasure(game: GameCore): void {
  game.loseLife(1);
  game.createTokens(TREASURE);
}
