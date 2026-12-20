/**
 * Landfall ("whenever a land enters under your control") and the permanents that give extra land drops.
 */
import { BEAST, FOOD, GREEN_INSECT, TREASURE } from '../cards/tokens';
import type { CardRules } from './card-rules';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import type { ActivatedAbility } from './card-rules';
import { fetchLand } from '../game/land-search';
import { makeToken } from '../cards/cards';
import { removeIfPresent } from '../util/lists';

/** A level of Druid Class (a Class gains its next level as a sorcery): its mana cost, from the level below. */
function druidClassLevelUp(level: number, manaCost: string): ActivatedAbility {
  return {
    name: `level ${level}`,
    manaCost,
    canActivate: (_game, druidClass) => druidClass.counters === level - 1,
    resolve(game, druidClass) {
      druidClass.counters = level;
      game.say(`Druid Class: level ${druidClass.counters}`);
    },
  };
}

export const LANDFALL: CardRules[] = [
  {
    // landfall: a 1/1 green Insect (bestowed, it may copy the creature it enchants for {1}{G} instead)
    names: ['Springheart Nantuko'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: it is always cast as a creature (bestow is not modelled).
    onLandfall(game) {
      game.createTokens(GREEN_INSECT);
    },
  },
  {
    names: ['Tatyova, Benthic Druid'],
    onLandfall(game) {
      game.gainLife(1);
      game.draw(1);
    },
  },
  {
    names: ['Roil Cartographer'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: no energy for a land that is gone at once (Evolving Wilds).
    onLandfall(game, _permanent, land) {
      if (game.battlefield.includes(land)) game.gainEnergy(1);
    },
    activatedAbilities: [
      {
        name: 'draw three',
        tapsIt: true,
        canActivate: (game) => game.energyCounters >= 6,
        resolve(game) {
          game.payEnergy(6);
          game.draw(3);
        },
      },
    ],
  },
  {
    names: ['Mystic Sanctuary'],
    // its own entering untapped: an instant or sorcery from the graveyard on top (instantOrSorceryToPutOnTop picks)
    onLandfall(game, permanent, land) {
      if (land !== permanent || permanent.tapped) return;
      const card = game.instantOrSorceryToPutOnTop();
      if (!card) return;
      game.takeCardIfThere(card, 'graveyard');
      game.putCardsOnTopOfLibrary([card]);
      game.say('Mystic Sanctuary: put', card, 'on top');
    },
  },
  {
    names: ['Tireless Provisioner'],
    onLandfall(game) {
      game.createTokens(game.chooseTokenToCreate([FOOD, TREASURE]));
    },
  },
  {
    names: ['Graypelt Refuge', 'Scoured Barrens'],
    // its own "when this enters, you gain 1 life" (a land enters through landfall, not onEnter)
    onLandfall(game, permanent, land) {
      if (land === permanent) game.gainLife(1);
    },
  },
  {
    names: ['Geode Rager'],
    onLandfall(game) {
      game.podGoadStrongestOpponentsCreatures();
    },
  },
  {
    names: ['Rampaging Baloths'],
    onLandfall(game) {
      game.createTokens(BEAST);
    },
  },
  {
    names: ['Ob Nixilis, the Fallen'],
    onLandfall(game, permanent) {
      // may have an opponent lose 3 life; then three +1/+1 counters on it
      const target = game.targetOpponentFor(permanent.card.name, 3);
      if (target === null) return;
      game.damageOpponent(target, 3);
      game.addCounters(permanent, 3);
    },
  },
  {
    names: ['Aesi, Tyrant of Gyre Strait'],
    onLandfall(game) {
      // draw a card (not from a library down to the cards we keep)
      if (game.library.length > game.libraryCardsToKeep()) game.draw(1);
    },
    landDropsItGives: () => 1,
  },
  {
    names: ['Lotus Cobra'],
    // one mana of any colour: the deck's choice (landfallManaColour)
    onLandfall(game, permanent) {
      const colour = game.landfallManaColour(permanent);
      game.pool[colour as keyof typeof game.pool] += 1;
    },
  },
  {
    names: ['Druid Class'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: level 3's land creature (haste, as big as our land count) is Aesi's combat
    // (decks/aesi/combat.ts), not an engine rule.
    onEnter(_game, permanent) {
      permanent.counters = 1; // its level
    },
    onLandfall(game) {
      game.gainLife(1);
    },
    // level 2: an additional land each turn
    landDropsItGives: (_game, permanent) => (permanent.counters >= 2 ? 1 : 0),
    activatedAbilities: [
      druidClassLevelUp(2, '{2}{G}'),
      druidClassLevelUp(3, '{4}{G}'),
    ],
  },
  {
    names: ['Khalni Heart Expedition'],
    onLandfall(game, permanent) {
      game.addCounters(permanent, 1); // a quest counter
    },
    activatedAbilities: [
      {
        name: 'two basics',
        canActivate: (_game, expedition) => expedition.counters >= 3,
        resolve(game, expedition) {
          game.sacrifice(expedition);
          game.say('Khalni Heart Expedition: two basics');
          game.searchLibrary(() => {
            fetchLand(game, 'basic', true);
            fetchLand(game, 'basic', true);
          });
        },
      },
    ],
  },
  {
    names: ['Loot, Exuberant Explorer'],
    landDropsItGives: () => 1,
    activatedAbilities: [
      {
        name: 'dig',
        manaCost: '{4}{G}{G}',
        tapsIt: true,
        resolve(game) {
          // the top six: a creature card with mana value up to our land count onto the battlefield (the deck picks:
          // creatureCardToPutOntoBattlefield); the rest on the bottom (in the order they were: a shuffled library's
          // top cards are already in a random order)
          const top = game.takeTopCardsOfLibrary(6);
          const landCount = game.landsOnBattlefield().length;
          const pick = game.creatureCardToPutOntoBattlefield(
            top.filter(
              (card) => card.isCreature && card.manaValue <= landCount,
            ),
          );
          if (pick) removeIfPresent(top, pick);
          game.putCards(top, 'library');
          game.say('Loot digs:', pick ?? 'nothing');
          if (pick) game.enter(pick, 'library');
        },
      },
    ],
  },
  {
    names: ['Budoka Gardener'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its "{T}: put a land card from your hand onto the battlefield" and the flip at
    // ten lands are Aesi's land drops (decks/aesi/land-drops.ts); flipped is `transformed`.
    activatedAbilities: [
      {
        name: 'elemental',
        manaCost: '{4}{G}{G}',
        tapsIt: true,
        canActivate: (_game, budoka) => budoka.transformed,
        resolve(game) {
          // Dokai, Weaver of Life: an X/X green Elemental, X our land count
          const size = game.landsOnBattlefield().length;
          game.createTokens(makeToken('Elemental', size, size, 'green'));
          game.say(`Dokai: a ${size}/${size} Elemental`);
        },
      },
    ],
  },
  {
    names: ['Case of the Locked Hothouse'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: solved, playing lands from the top is the deck's (Aesi's land drops).
    landDropsItGives: () => 1,
    // solved: creature and enchantment spells from the top of the library (the deck decides: castFromTopOfLibrary)
    allowsCastingFromTopOfLibrary: (_game, caseCard, card) =>
      caseCard.transformed &&
      (card.isCreature || card.types.has('enchantment')),
    // to solve: seven or more lands (checked at our end step); solved is `transformed`
    onEndStep(game, permanent) {
      if (permanent.transformed || game.landsOnBattlefield().length < 7) return;
      permanent.transformed = true;
      game.say('Case of the Locked Hothouse solved');
    },
  },
  {
    names: ['Azusa, Lost but Seeking'],
    landDropsItGives: () => 2,
  },
  {
    names: ['Retreat to Coralhelm'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the tap mode isn't modelled (only untapping ours)
    onLandfall(game, retreat) {
      if (!untapCreatureOnLandfall(game, retreat)) game.scry(1);
    },
  },
  {
    names: ['Elven Raft-Steerer'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: tapping an opponent's creature isn't modelled
    onLandfall(game, raftSteerer) {
      untapCreatureOnLandfall(game, raftSteerer);
    },
  },
  {
    names: ['Kodama of the East Tree'],
    onLandfall(game, _kodama, land) {
      putPermanentWithKodama(game, land);
    },
    onAnotherOfOursEnters(game, _kodama, entered) {
      if (entered.land === null) putPermanentWithKodama(game, entered);
    },
  },
];

/** "Untap target creature you control": the one the deck picks (creatureToUntapOnLandfall). False if none. */
function untapCreatureOnLandfall(game: GameCore, source: Permanent): boolean {
  const creature = game.creatureToUntapOnLandfall(source);
  if (!creature) return false;
  creature.tapped = false;
  return true;
}

/** True while Kodama of the East Tree puts a card onto the battlefield (that card doesn't trigger it). */
let isKodamaPuttingACard = false;

/** Kodama of the East Tree: another permanent of ours entered; we may put a permanent card with equal or lesser mana
 *  value from hand onto the battlefield (the deck picks: permanentCardToPutFromHand). */
function putPermanentWithKodama(game: GameCore, entered: Permanent): void {
  if (isKodamaPuttingACard) return;
  const cards = game.hand.filter(
    (card) =>
      !card.isInstantOrSorcery && card.manaValue <= entered.card.manaValue,
  );
  if (!cards.length) return;
  const card = game.permanentCardToPutFromHand(cards);
  if (!card) return;
  isKodamaPuttingACard = true;
  try {
    if (card.land !== null) game.putLandFromHand(card);
    else {
      game.takeCardIfThere(card, 'hand');
      game.say('Kodama puts', card);
      game.enter(card);
    }
  } finally {
    isKodamaPuttingACard = false;
  }
}
