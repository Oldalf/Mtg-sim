/**
 * The library combo of Kefka's deck (cEDH, step 13 C6): Demonic Consultation or Tainted Pact exiles our library,
 * then Thassa's Oracle wins (devotion to blue is at least the cards left in the library). Gamble and Mystical Tutor
 * find the pieces. Win line 2: Underworld Breach (escape for the graveyard) and Brain Freeze (storm, mill three).
 *
 * The AI always names a card that is not in the library with Demonic Consultation (it names the spell itself), so the
 * top six are exiled and no card is ever found: the whole library goes. Tainted Pact exiles until the deck keeps a
 * card (GameCore.keepsCardFromTaintedPact; the Oracle decks keep none, so the whole library goes) or a name repeats.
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

/** Tainted Pact: exile the top card; we may put it into our hand unless its name was exiled this way before; repeat
 *  until a card is kept or a name repeats. */
function resolveTaintedPact(game: GameCore): void {
  const namesExiled = new Set<string>();
  for (let i = 0; i < game.library.length; i++) {
    const card = game.library[i];
    if (namesExiled.has(card.name)) {
      game.putCards(game.takeTopCardsOfLibrary(i + 1), 'exile');
      return;
    }
    namesExiled.add(card.name);
    if (!game.keepsCardFromTaintedPact(card)) continue;
    game.putCards(game.takeTopCardsOfLibrary(i), 'exile');
    game.takeCard(card, 'library');
    game.putCard(card, 'hand');
    game.say(`Tainted Pact: ${i} cards exiled, keeps`, card);
    return;
  }
  exileLibrary(game);
}

const CARDS_CONSULTATION_EXILES_FIRST = 6;

/** Demonic Consultation: name a card, exile the top six, then exile cards until the named one, which goes to our
 *  hand. When it is not there (or was among the six), the whole library is exiled. */
function resolveDemonicConsultation(game: GameCore): void {
  const named = game.cardToNameForConsultation();
  const index = game.library.findIndex(
    (card, position) =>
      position >= CARDS_CONSULTATION_EXILES_FIRST && card.name === named,
  );
  if (index < 0) return exileLibrary(game);
  const card = game.library[index];
  game.putCards(game.takeTopCardsOfLibrary(index), 'exile');
  game.takeCard(card, 'library');
  game.putCard(card, 'hand');
  game.say(`Demonic Consultation: ${index} cards exiled, finds`, card);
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
      resolveDemonicConsultation(game);
    },
  },
  {
    names: ['Tainted Pact'],
    resolve(game) {
      resolveTaintedPact(game);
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
