/**
 * Battles (rule 310) and the saga of Aesi's deck. A battle enters with its defense counters (Permanent.counters);
 * when the last one is gone it is defeated (defeatBattle): Invasion of Zendikar is exiled and cast transformed, as
 * Awakened Skyclave, a land creature. Who attacks a battle is the deck's combat.
 */
import { CardDef } from '../cards/cards';
import * as C from '../cards/cards';
import type { GameCore } from '../game/game-core';
import { Permanent } from '../game/game-types';
import { fetchLand } from '../game/land-search';
import type { CardRules } from './card-rules';

export const INVASION_OF_ZENDIKAR = 'Invasion of Zendikar';
const INVASION_DEFENSE = 3;

/** Invasion of Zendikar's back face: a 4/4 vigilance, haste creature that is also a land. Off the battlefield it is
 *  Invasion of Zendikar again (frontFaceOf). */
export const AWAKENED_SKYCLAVE = new CardDef('Awakened Skyclave', {
  name: 'Awakened Skyclave',
  type_line: 'Creature — Elemental Land',
  oracle: '{T}: Add one mana of any color.',
  power: '4',
  toughness: '4',
  keywords: ['Vigilance', 'Haste'],
} as never);

/** The card a transformed card, or a modal double-faced card cast as its back face, is again once it leaves the
 *  battlefield. */
export function frontFaceOf(card: CardDef): CardDef {
  if (card === AWAKENED_SKYCLAVE) return C.get(INVASION_OF_ZENDIKAR);
  return C.frontOfBackFace(card) ?? card;
}

/** A battle's last defense counter is gone: it is defeated (its rule's whenDefeated, else it goes to the
 *  graveyard). */
export function defeatBattle(game: GameCore, battle: Permanent): void {
  if (!game.takeFromBattlefieldIfThere(battle)) return;
  if (battle.card.name === INVASION_OF_ZENDIKAR) {
    // exiled, then cast transformed: Awakened Skyclave enters (a land: a landfall trigger)
    game.putCard(battle.card, 'exile'); // (for the log: the Siege goes to exile first)
    game.takeCard(battle.card, 'exile');
    const skyclave = new Permanent(AWAKENED_SKYCLAVE, AWAKENED_SKYCLAVE.land);
    game.putOntoBattlefield(skyclave);
    game.say('Invasion of Zendikar defeated: cast Awakened Skyclave (a land)');
    game.onLandEnter(skyclave, false);
    return;
  }
  game.putCard(battle.card, 'graveyard');
}

export const BATTLES: CardRules[] = [
  {
    names: [INVASION_OF_ZENDIKAR],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the opponent protecting it is not chosen (the deck's combat attacks it).
    onEnter(game, siege) {
      if (siege.token) return;
      siege.counters = INVASION_DEFENSE; // its defense counters
      // up to two basic lands onto the battlefield tapped (one search)
      game.searchLibrary(() => {
        fetchLand(game, 'basic', true);
        fetchLand(game, 'basic', true);
      });
    },
  },
  {
    names: ["Azusa's Many Journeys"],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the next lore counter comes at our upkeep (the card: after the draw step);
    // chapter III's Likeness of the Seeker is only `transformed`.
    onEnter(game, saga) {
      saga.counters = 1; // its lore counter: chapter I, an additional land this turn
      game.extraLandDropsThisTurn += 1;
    },
    onUpkeep(game, saga) {
      game.addCounters(saga, 1);
      if (saga.counters === 2) game.gainLife(3);
      else if (saga.counters >= 3) saga.transformed = true;
    },
  },
  {
    names: ['Into the Wilds'],
    // a land on top of our library may go onto the battlefield (not into the cards we keep in the library)
    onUpkeep(game) {
      const top = game.library[0];
      if (
        top &&
        top.land !== null &&
        game.library.length > game.libraryCardsToKeep()
      )
        game.putLandFromLibrary(top, 'Into the Wilds');
    },
  },
];
