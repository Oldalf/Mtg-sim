/**
 * The library combo of Kefka's deck (cEDH, step 13 C6): Demonic Consultation or Tainted Pact exiles our library,
 * then Thassa's Oracle wins (devotion to blue is at least the cards left in the library). Gamble and Mystical Tutor
 * find the pieces. Win line 2: Underworld Breach (escape for the graveyard) and Brain Freeze (storm, mill three).
 *
 * The AI always names a card that is not in the library with Demonic Consultation (it names the spell itself), so the
 * top six are exiled and no card is ever found: the whole library goes. Tainted Pact in a singleton deck never sees a
 * repeated name, and the AI never keeps a card: it exiles everything too.
 */
import type { GameCore } from '../game/game-core';
import type { CardRules } from './card-rules';

/** Our devotion to blue: the {U} in the mana costs of our permanents (a hybrid symbol is not counted). */
export function devotionToBlue(game: GameCore): number {
  return game.battlefield.reduce(
    (devotion, permanent) => devotion + game.effectiveCard(permanent).cost.blue,
    0,
  );
}

/** Exiles the whole library (the cards go to exile, in order). */
export function exileLibrary(game: GameCore): void {
  game.putCards(game.takeTopCardsOfLibrary(game.library.length), 'exile');
}

export const LIBRARY_COMBO: CardRules[] = [
  {
    // each nonland card in our graveyard has escape (engine/game/alternative-casts.ts: castWithBreachEscape); the
    // deck plays the loop (Kefka: Lion's Eye Diamond and Brain Freeze)
    names: ['Underworld Breach'],
    onEndStep(game, breach) {
      game.sacrifice(breach);
    },
  },
  {
    // storm is the engine's (casting.ts); each copy picks its own target: us (self-mill) or an opponent
    names: ['Brain Freeze'],
    resolve(game) {
      const target = game.brainFreezeTarget();
      if (target === 'us') game.millOurselves(3);
      else game.millOpponent(target, 3);
    },
  },
  {
    names: ["Thassa's Oracle"],
    // The win is checked with the library as it is when the trigger resolves; if it does not win, we look at the top
    // X cards: the one we want most stays on top, the rest go to the bottom in a random order.
    onEnter(game) {
      game.respondToOracleTrigger();
      const devotion = devotionToBlue(game);
      if (devotion >= game.library.length) {
        game.say(
          `Thassa's Oracle: devotion ${devotion}, library ${game.library.length}: we win`,
        );
        game.winTheGame('Oracle');
        return;
      }
      const looked = game.takeTopCardsOfLibrary(devotion);
      if (!looked.length) return;
      // (the same card may appear twice: take the best one out by its place)
      let bestIndex = 0;
      for (let i = 1; i < looked.length; i++)
        if (game.cardValue(looked[i]) > game.cardValue(looked[bestIndex]))
          bestIndex = i;
      const [best] = looked.splice(bestIndex, 1);
      const rest = looked;
      game.rng.shuffle(rest);
      game.putCards(rest, 'library');
      game.putCardsOnTopOfLibrary([best]);
    },
  },
  {
    names: ['Demonic Consultation'],
    resolve(game) {
      exileLibrary(game);
    },
  },
  {
    names: ['Tainted Pact'],
    resolve(game) {
      exileLibrary(game);
    },
  },
  {
    names: ['Mystical Tutor'],
    resolve(game) {
      game.doTutor((card) => card.isInstantOrSorcery, true);
    },
  },
  {
    // a random card of our hand is discarded after the search, the found card too if it is the one picked
    names: ['Gamble'],
    resolve(game) {
      game.doTutor(() => true, false);
      if (!game.hand.length) return;
      const discarded = game.hand[game.rng.below(game.hand.length)];
      game.takeCard(discarded, 'hand');
      game.toGraveyard(discarded);
      game.say('Gamble: discards at random', discarded);
    },
  },
];
