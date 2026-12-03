/**
 * Ramp spells: basic lands from the library, extra land drops, lands untapped. Which basic to fetch is the deck's
 * choice (chooseLandToFetch); which land to sacrifice too (chooseLandToSacrifice).
 */
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import { fetchLand } from '../game/land-search';
import { firstMax, removeIfPresent } from '../util/lists';
import type { CardRules } from './card-rules';

export const RAMP_SPELLS: CardRules[] = [
  {
    names: ['Beanstalk Giant'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its power and toughness (each equal to the lands we control) aren't modelled.
    // its adventure Fertile Footsteps: a basic land onto the battlefield (untapped)
    adventure: {
      name: 'Fertile Footsteps',
      manaCost: '{2}{G}',
      resolve(game) {
        fetchLand(game, 'basic', false);
      },
    },
  },
  {
    // a basic onto the battlefield; kicked ({4}), two
    names: ['Grow from the Ashes'],
    resolve(game, _spell, { mode }) {
      const basicCount = mode === 'kicked' ? 2 : 1;
      game.searchLibrary(() => {
        for (let i = 0; i < basicCount; i++) fetchLand(game, 'basic', false);
      });
    },
  },
  {
    // sacrificing a land is part of its cost; then any land card onto the battlefield (chooseAnyLandToFetch)
    names: ['Crop Rotation'],
    resolve(game) {
      const landToSacrifice = game.chooseLandToSacrifice();
      if (landToSacrifice) putLandIntoGraveyard(game, landToSacrifice);
      fetchLand(game, 'any', false);
    },
  },
  {
    names: ['Explore'],
    resolve(game) {
      game.draw(1);
      game.useAdditionalLandDrop();
    },
  },
  {
    names: ['Growth Spiral'],
    // which land is the deck's choice (landToPutFromHand)
    resolve(game) {
      game.draw(1);
      const land = game.landToPutFromHand();
      if (land) game.putLandFromHand(land);
    },
  },
  {
    names: ['Skyshroud Claim'],
    resolve(game) {
      // two Forest cards onto the battlefield untapped
      game.searchLibrary(() => {
        fetchLand(game, 'forest', false);
        fetchLand(game, 'forest', false);
      });
    },
  },
  {
    names: ['Search for Tomorrow'],
    resolve(game) {
      fetchLand(game, 'basic', false);
    },
  },
  {
    names: ['Circuitous Route', 'Reach the Horizon'],
    resolve(game) {
      game.searchLibrary(() => {
        fetchLand(game, 'basic', true);
        fetchLand(game, 'basic', true);
      });
    },
  },
  {
    names: ["Nissa's Pilgrimage"],
    resolve(game) {
      // spell mastery (two or more instants and sorceries in our graveyard): one more Forest to hand
      const hasSpellMastery =
        game.graveyard.filter((card) => card.isInstantOrSorcery).length >= 2;
      game.searchLibrary(() => {
        fetchLand(game, 'forest', true);
        fetchLand(game, 'forest', false, true);
        if (hasSpellMastery) fetchLand(game, 'forest', false, true);
      });
    },
  },
  {
    names: ['Bushwhack'],
    resolve(game, _spell, { mode }) {
      // 'fight': our biggest creature fights the best opposing one (a pod only); otherwise a basic to hand
      const fighter = game.biggestCreature();
      if (mode === 'fight') {
        if (fighter) game.podFightBestCreature(fighter, 'Bushwhack');
      } else fetchLand(game, 'basic', false, true);
    },
  },
  {
    // sacrifice a land, then two basics (Harrow: untapped; Entish Restoration: tapped, three with a 4-power creature)
    names: ['Harrow', 'Entish Restoration'],
    resolve(game, spell, { mode }) {
      const isHarrow = spell.name === 'Harrow';
      const landToSacrifice =
        isHarrow && mode === 'copy'
          ? undefined // Harrow's sacrifice is a cost (a copy doesn't pay it)
          : game.chooseLandToSacrifice();
      if (landToSacrifice) putLandIntoGraveyard(game, landToSacrifice);
      const hasBigCreature = game
        .creatures()
        .some((creature) => game.power(creature) >= 4);
      const basicCount = !isHarrow && hasBigCreature ? 3 : 2;
      game.searchLibrary(() => {
        for (let i = 0; i < basicCount; i++)
          fetchLand(game, 'basic', !isHarrow);
      });
    },
  },
  {
    names: ['Splendid Reclamation'],
    // every land card in our graveyard onto the battlefield tapped
    resolve(game) {
      game.returnLandsFromGraveyard();
    },
  },
  {
    names: ['Summer Bloom'],
    resolve(game) {
      game.extraLandDropsThisTurn += 3;
    },
  },
  {
    names: ['Early Harvest'],
    resolve(game) {
      for (const land of game.landsOnBattlefield())
        if (land.land!.basic) land.tapped = false;
    },
  },
  {
    names: ['Seismic Sense'],
    resolve(game) {
      // look at the top X (X = our lands): a creature or land card to hand, the rest to the bottom
      const lookCount = Math.min(
        game.landsOnBattlefield().length,
        Math.max(0, game.library.length - game.libraryCardsToKeep()),
      );
      const top = game.takeTopCardsOfLibrary(lookCount);
      const choices = top.filter(
        (card) => card.isCreature || card.land !== null,
      );
      const pick = choices.length
        ? firstMax(
            choices,
            (card) => game.cardValue(card) + (card.isCreature ? 5 : 0),
          )
        : null;
      if (pick) {
        removeIfPresent(top, pick);
        game.putCard(pick, 'hand');
      }
      game.putCards(top, 'library');
      game.say('Seismic Sense:', pick ?? 'nothing');
    },
  },
];

/** A sacrificed land goes to the graveyard. (As Aesi modelled it: no "leaves" or "dies" triggers, which no land
 *  needed.) */
function putLandIntoGraveyard(game: GameCore, land: Permanent): void {
  game.takeFromBattlefieldIfThere(land);
  game.putCard(land.card, 'graveyard');
}
