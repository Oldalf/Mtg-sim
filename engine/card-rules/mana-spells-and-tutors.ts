/**
 * Rituals, untap spells and tutors (Praetor's Grasp: from an opponent's library). Which card a tutor fetches is the deck's choice (tutorTarget, through doTutor);
 * which lands an untap spell untaps is the engine's (GameCore.untapLands).
 */
import * as Facts from '../cards/card-facts';
import * as C from '../cards/cards';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import { TREASURE } from '../cards/tokens';
import type { CardRules } from './card-rules';
import { playThisTurnTerms } from '../game/playable-exile';

/** Turnabout's modes. */
const TURNABOUT_LANDS = 'untap all lands';
const TURNABOUT_ARTIFACTS = 'untap all artifacts';
const TURNABOUT_CREATURES = 'untap all creatures';

/** Final Parting: search for two cards, one into hand and the other into the graveyard, then shuffle. */
function tutorToHandAndGraveyard(game: GameCore): void {
  if (game.avoidsSearchingLibrary()) return;
  game.searchLibrary(() => {
    const forHand = game.tutorTarget(() => true, false, null, true);
    if (forHand !== null && !game.opponentTakesFoundCard(forHand)) {
      game.takeCard(forHand, 'library');
      game.putCard(forHand, 'hand');
      game.say('tutor ->', forHand);
    }
    if (game.library.length) {
      const forGraveyard = game.cardToPutInGraveyard(game.library.slice());
      if (!game.opponentTakesFoundCard(forGraveyard)) {
        game.takeCard(forGraveyard, 'library');
        game.cardsFromLibraryToGraveyard([forGraveyard]);
      }
    }
    game.shuffle();
  });
}

export const MANA_SPELLS_AND_TUTORS: CardRules[] = [
  {
    // takes an opponent's card (cardToTakeFromOpponentsLibrary); a goldfish game keeps no opponent library, so it
    // finds nothing there
    names: ["Praetor's Grasp"],
    resolve(game) {
      const choice = game.cardToTakeFromOpponentsLibrary();
      if (!choice) return;
      game.say("Praetor's Grasp takes an opponent's card:", choice.card);
      game.takeFromOpponentsLibrary(
        choice.slot,
        choice.card,
        "Praetor's Grasp",
      );
    },
  },
  {
    names: ["Dina's Guidance"],
    // into the graveyard when the deck casts it with the mode 'graveyard', else into hand
    resolve(game, _spell, howCast) {
      const isCreature = (card: C.CardDef) => card.isCreature;
      if (howCast.mode === 'graveyard') game.tutorToGraveyard(isCreature);
      else game.doTutor(isCreature, false);
    },
  },
  {
    // {R}{R}, then {R} for each card named Rite of Flame in each graveyard: only ours are counted (a stolen one goes to
    // its owner, and this one is not in the graveyard yet)
    names: ['Rite of Flame'],
    resolve(game) {
      game.pool.R += game.riteOfFlameMana();
    },
  },
  {
    names: ['Mana Geyser'],
    resolve(game) {
      game.pool.R += game.opponentsTappedLands();
    },
  },
  {
    names: ["Jeska's Will"],
    // the target is the opponent with the most cards; with a commander out both modes
    resolve(game) {
      game.pool.R += game.mostCardsInAnOpponentsHand();
      if (!game.controlsCommander()) return;
      game.exileAsPlayable(
        game.takeTopCardsOfLibrary(3),
        playThisTurnTerms("Jeska's Will"),
      );
    },
  },
  {
    names: ['Seething Song'],
    resolve(game) {
      game.pool.R += 5;
    },
  },
  {
    names: ['Open the Omenpaths'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the mana mode only, as {R}{R}{G}{G} (Etali's colours); its "creature or
    // enchantment spells only" is not tracked (Etali casts it just before a creature spell); the +1/+0 mode is never
    // chosen.
    resolve(game) {
      game.pool.R += 2;
      game.pool.G += 2;
    },
  },
  {
    // As an additional cost, sacrifice a creature (GameCore.creatureToSacrificeForSpell): add {B}{B}{B}{B}. Cast as a
    // ritual (engine/game/planner.ts ritualCandidatesThatHelp) when its mana makes a better play.
    names: ['Culling the Weak'],
    additionalCost: {
      // (on the stack first: an undying Archaeomancer sacrificed to it can't return Culling itself)
      isPaidAfterMana: true,
      canPay: (game, spell) => game.creatureToSacrificeForSpell(spell) !== null,
      pay(game, spell) {
        game.sacrifice(game.creatureToSacrificeForSpell(spell)!);
      },
    },
    resolve(game) {
      game.pool.B += 4;
    },
  },
  {
    // As an additional cost, sacrifice a creature: add {B} equal to its mana value.
    names: ['Sacrifice'],
    additionalCost: {
      isPaidAfterMana: true,
      canPay: (game, spell) => game.creatureToSacrificeForSpell(spell) !== null,
      pay(game, spell) {
        const creature = game.creatureToSacrificeForSpell(spell)!;
        game.manaValueSacrificedForSpell = creature.card.manaValue;
        game.sacrifice(creature);
      },
    },
    resolve(game) {
      game.pool.B += game.manaValueSacrificedForSpell;
    },
  },
  {
    names: ['Metamorphosis'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the mana is red (Etali's), and its "creature spells only" is not tracked (Etali
    // casts it just before a creature spell). The creature sacrificed: GameCore.creatureToSacrificeForSpell.
    additionalCost: {
      isPaidAfterMana: true,
      canPay: (game, spell) => game.creatureToSacrificeForSpell(spell) !== null,
      pay(game, spell) {
        const creature = game.creatureToSacrificeForSpell(spell)!;
        game.manaValueSacrificedForSpell = creature.card.manaValue;
        game.sacrifice(creature);
      },
    },
    resolve(game) {
      game.pool.R += 1 + game.manaValueSacrificedForSpell;
    },
  },
  {
    names: ['Snap'],
    // the creature to return is the permanent the deck chose for the spell (castInstantOrSorceryChoosing: our own
    // creature to use its enter trigger again); an opponent's creature is the pod's answer (answers.ts). (A token
    // returned is gone.)
    resolve(game) {
      const target = game.permanentChosenForSpell;
      if (target && game.takeFromBattlefieldIfThere(target)) {
        if (!target.token) game.putCard(target.card, 'hand');
        game.say('Snap returns', target.card, 'to hand');
      }
      game.untapLands(2);
    },
  },
  {
    names: ['Turnabout'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: only its untap modes on our own permanents (never tapping an opponent's).
    // artifact, creature or land: the deck's choice (chooseMode)
    resolve(game, spell) {
      const mode = game.chooseMode(spell, [
        TURNABOUT_LANDS,
        TURNABOUT_ARTIFACTS,
        TURNABOUT_CREATURES,
      ]);
      if (mode === TURNABOUT_LANDS)
        game.untapLands(game.landsOnBattlefield().length);
      else
        for (const permanent of game.battlefield)
          if (
            mode === TURNABOUT_CREATURES
              ? permanent.card.isCreature
              : permanent.card.types.has('artifact')
          )
            permanent.tapped = false;
    },
  },
  {
    names: ['Songs of the Damned'],
    resolve(game) {
      game.pool.B += game.graveyard.filter(
        (graveyardCard) => graveyardCard.isCreature,
      ).length;
    },
  },
  {
    names: ['Dark Ritual'],
    resolve(game) {
      game.pool.B += 3;
    },
  },
  {
    names: ['Pyretic Ritual'],
    resolve(game) {
      game.pool.R += 3;
    },
  },
  {
    names: ['Strike It Rich'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its flashback ({2}{R}) is not modelled (castWithFlashback is Deep Analysis's).
    resolve(game) {
      game.createTokens(TREASURE);
    },
  },
  {
    names: ["Brass's Bounty"],
    resolve(game) {
      game.createTokens(TREASURE, game.landsOnBattlefield().length);
    },
  },
  {
    names: ['Manamorphose'],
    resolve(game) {
      // two mana in any combination of colours (manaColoursToAdd), then draw
      const pool = game.pool as unknown as Record<string, number>;
      for (const colour of game.manaColoursToAdd(2)) pool[colour] += 1;
      game.draw(1);
    },
  },
  {
    names: ['Cabal Ritual'],
    resolve(game) {
      game.pool.B += game.cabalMana();
    },
  },
  {
    names: ['Drain Power'],
    resolve(game) {
      game.pool.C += game.drainPowerMana();
    },
  },
  {
    names: ['Energy Tap'],
    resolve(game) {
      const target = game.energyTapTarget();
      if (target) {
        target.tapped = true;
        game.pool.C += target.card.manaValue;
        game.becameTapped(target);
      }
    },
  },
  {
    names: ['Rain of Filth'],
    resolve(game) {
      sacrificeAllLandsForMana(game);
    },
  },
  {
    names: ['High Tide'],
    resolve(game) {
      game.highTidesThisTurn += 1;
    },
  },
  {
    names: ['Bubbling Muck'],
    resolve(game) {
      game.muck += 1;
    },
  },
  {
    names: ['Diabolic Tutor', 'Demonic Tutor', 'Profane Tutor'],
    resolve(game) {
      game.doTutor(() => true, false);
    },
  },
  {
    names: ['Grim Tutor'],
    resolve(game) {
      game.doTutor(() => true, false);
      game.loseLife(3);
    },
  },
  {
    names: ['Final Parting'],
    // two cards: the one we want most goes to hand (tutorTarget), then the one we most want on the battlefield to the
    // graveyard (cardToPutInGraveyard)
    resolve(game) {
      tutorToHandAndGraveyard(game);
    },
  },
  {
    names: ['Vampiric Tutor'],
    resolve(game) {
      game.doTutor(() => true, true);
      game.loseLife(2);
    },
  },
  {
    // spell mastery: two or more instants and sorceries in our graveyard as it resolves add {B}{B}{B}
    names: ['Dark Petition'],
    resolve(game) {
      game.doTutor(() => true, false);
      const spellsInGraveyard = game.graveyard.filter(
        (card) => card.isInstantOrSorcery,
      );
      if (spellsInGraveyard.length >= 2) game.pool.B += 3;
    },
  },
  {
    names: ['Demonic Counsel'],
    resolve(game) {
      game.doTutor((otherCard) => C.hasCreatureType(otherCard, 'Demon'), false);
    },
  },
  {
    names: ['Solve the Equation'],
    resolve(game) {
      game.doTutor((otherCard) => otherCard.isInstantOrSorcery, false);
    },
  },
  {
    names: ['Personal Tutor'],
    resolve(game) {
      game.doTutor((otherCard) => otherCard.isSorcery, true);
    },
  },
  {
    names: ['Waterlogged Teachings'],
    resolve(game) {
      game.doTutor((otherCard) => otherCard.isInstant, false);
    },
  },
  {
    names: ['Merchant Scroll'],
    resolve(game) {
      game.doTutor(
        (otherCard) => otherCard.isInstant && otherCard.isBlue,
        false,
      );
    },
  },
  {
    names: ['Intuition'],
    resolve(game) {
      // which three cards, and which one the opponent gives us, are choices (intuitionPile); the rest to the graveyard
      const { searched, toHand } = game.searchLibrary(() =>
        game.intuitionPile(),
      );
      game.shuffle();
      game.say(
        'Intuition finds',
        searched.map((card) => card.name),
        'the opponent gives us',
        toHand?.name ?? 'nothing',
      );
      for (const card of searched) if (card !== toHand) game.toGraveyard(card);
      if (toHand) game.putCard(toHand, 'hand');
    },
  },
  {
    names: ['Gifts Ungiven'],
    resolve(game) {
      // which cards, and which two the opponent bins, are choices (giftsUngivenPile)
      const { searched, toGraveyard } = game.searchLibrary(() =>
        game.giftsUngivenPile(),
      );
      game.shuffle();
      for (const card of toGraveyard) game.toGraveyard(card);
      game.putCards(
        searched.filter((card) => !toGraveyard.includes(card)),
        'hand',
      );
    },
  },
  {
    names: ["Lim-Dûl's Vault"],
    resolve(game) {
      // look at the top five; pay 1 life to put them on the bottom and look at the next five, as often as we like
      // (limDulsVaultWindow); then shuffle and put the five on top in any order
      const windowIndex = game.limDulsVaultWindow();
      const passed = game.takeTopCardsOfLibrary(5 * windowIndex);
      const kept = game.orderForTopOfLibrary(game.takeTopCardsOfLibrary(5));
      game.putCards(passed, 'library');
      game.shuffle();
      game.putCardsOnTopOfLibrary(kept);
      game.loseLife(windowIndex);
    },
  },
  {
    names: ['Insatiable Avarice'],
    resolve(game, _spell, { mode }) {
      if (mode === 'tutor' || mode === 'both') game.doTutor(() => true, true);
      if (mode === 'draw' || mode === 'both') {
        game.draw(3);
        game.myLife -= 3;
      }
    },
  },
];

/** Rain of Filth: tap each untapped land for its mana (black, or the colour the deck wants), then sacrifice every land for {B}. */
function sacrificeAllLandsForMana(game: GameCore): void {
  const lands = game.landsOnBattlefield();
  const filterKindOf = (land: Permanent): string | null => {
    const kind = game.manaSourceKind(land);
    return Facts.isFilterKind(kind) ? kind : null;
  };
  for (const land of lands)
    if (!land.tapped && filterKindOf(land) === null)
      game.tap(land, game.colourFromLandsUnderRainOfFilth());
  // a filter land last, fed a mana the others made (colourless, then its second colour, as the kill search counts)
  for (const land of lands) {
    const filterKind = filterKindOf(land);
    if (land.tapped || filterKind === null) continue;
    const [firstColour, secondColour] = Facts.FILTER_COLOURS[filterKind];
    const pool = game.pool as unknown as Record<string, number>;
    if (pool.C + pool[firstColour] + pool[secondColour] > 0)
      game.tap(land, firstColour);
  }
  for (const land of lands) {
    game.sacrifice(land);
    game.pool.B += 1;
  }
}
