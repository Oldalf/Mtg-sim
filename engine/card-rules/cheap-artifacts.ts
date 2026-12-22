/**
 * Cheap artifacts that dig: Mishra's Bauble (looks at the top card, draws at the next upkeep) and Sensei's Divining
 * Top (rearranges the top three, or draws and goes on top). Springleaf Drum is a mana source (mana-creatures.ts) and
 * Otawara's channel is in land-channels.ts. The deck decides when to activate them (GameCore.activateAbility); the
 * order of the top cards is GameCore.orderTopCardsOfLibrary.
 */
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import type { CardRules } from './card-rules';

/** Sensei's Divining Top looks at this many cards. */
const TOP_LOOKS_AT = 3;

/** Draws the cards waiting for an upkeep (Mishra's Bauble): called at the beginning of every player's upkeep. */
export function drawCardsWaitingForUpkeep(game: GameCore): void {
  const count = game.cardsToDrawAtNextUpkeep;
  if (count === 0) return;
  game.cardsToDrawAtNextUpkeep = 0;
  game.say("draws for Mishra's Bauble");
  game.draw(count);
}

function putTopOnLibrary(game: GameCore, top: Permanent): void {
  game.takeFromBattlefield(top);
  game.putCardsOnTopOfLibrary([top.card]);
}

export const CHEAP_ARTIFACTS: CardRules[] = [
  {
    names: ["Mishra's Bauble"],
    // CHECK WHEN ANOTHER DECK PLAYS IT: only our own library is looked at (the card: any player's).
    activatedAbilities: [
      {
        name: 'look at the top card',
        tapsIt: true,
        resolve(game, bauble) {
          game.sacrifice(bauble);
          game.say(bauble.card, 'looks at', game.library[0] ?? 'nothing');
          game.cardsToDrawAtNextUpkeep += 1;
        },
      },
    ],
  },
  {
    names: ["Sensei's Divining Top"],
    activatedAbilities: [
      {
        name: 'look at the top three',
        manaCost: '{1}',
        canActivate: (game) => game.library.length > 0,
        resolve(game, top) {
          const looked = game.takeTopCardsOfLibrary(TOP_LOOKS_AT);
          const ordered = game.orderTopCardsOfLibrary(looked);
          game.putCardsOnTopOfLibrary(ordered);
          game.say(top.card, 'puts back', ordered.length, 'cards');
        },
      },
      {
        name: 'draw',
        tapsIt: true,
        canActivate: (game) => game.library.length > 0,
        resolve(game, top) {
          game.draw(1);
          putTopOnLibrary(game, top);
          game.say(top.card, 'goes on top of the library');
        },
      },
    ],
  },
];
