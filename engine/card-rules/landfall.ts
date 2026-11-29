/**
 * Landfall ("whenever a land enters under your control") and the permanents that give extra land drops.
 */
import { BEAST, FOOD, TREASURE } from '../cards/tokens';
import type { CardRules } from './card-rules';
import type { ActivatedAbility } from './card-rules';
import { fetchLand } from '../game/land-search';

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
    // CHECK WHEN ANOTHER DECK PLAYS IT: a land that is gone at once (Evolving Wilds) doesn't trigger it (the card: it
    // does).
    onLandfall(game, _permanent, land) {
      if (game.battlefield.includes(land))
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
      const target = game.chooseTargetOpponent();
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
    // CHECK WHEN ANOTHER DECK PLAYS IT: its "any colour" mana is always blue or green (the colours of Aesi, who plays it): a deck of other colours needs a colour choice hook here
    onLandfall(game) {
      // one mana of any colour: blue or green, whichever the pool has less of
      if (game.pool.U <= game.pool.G) game.pool.U += 1;
      else game.pool.G += 1;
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
    onLandfall(_game, permanent) {
      permanent.counters += 1; // a quest counter
    },
    activatedAbilities: [
      {
        name: 'two basics',
        canActivate: (_game, expedition) => expedition.counters >= 3,
        resolve(game, expedition) {
          game.sacrifice(expedition);
          game.say('Khalni Heart Expedition: two basics');
          fetchLand(game, 'basic', true);
          fetchLand(game, 'basic', true);
        },
      },
    ],
  },
  {
    names: ['Loot, Exuberant Explorer', 'Case of the Locked Hothouse'],
    landDropsItGives: () => 1,
  },
  {
    names: ['Azusa, Lost but Seeking'],
    landDropsItGives: () => 2,
  },
];
