/**
 * Airbend ("exile it; while it is exiled, its owner may cast it for {2}"): modelled as a return to its owner's hand,
 * cast again at its full cost (a commander goes to the command zone). Avatar's Wrath here; Airbender Ascension's
 * enter trigger is with its other rules (blink-and-dungeons.ts). What is spared is the deck's choice
 * (GameCore.creatureToSpareFromWipe). Wash Out's return of one colour is here too.
 */
import * as C from '../cards/cards';
import type { Answer } from '../game/answers';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import { removeOurPermanent } from '../game/pod-answers';
import type { CardRules } from './card-rules';

/** Airbend an opponent's creature (a pod: the pod's snipe picks the best one). */
export const AIRBEND_A_CREATURE: Answer = {
  kind: 'removal',
  instant: false,
  hits: ['creature'],
  how: 'bounce',
};

/** Airbends a permanent of ours. */
export function airbendOurPermanent(
  game: GameCore,
  permanent: Permanent,
): void {
  removeOurPermanent(game, permanent, 'bounce');
}

export const AIRBEND: CardRules[] = [
  {
    names: ["Avatar's Wrath"],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the {2} recast from exile is a recast from hand at full cost; the opponents'
    // creature it would spare isn't chosen (all of theirs go); "your opponents can't cast spells from anywhere other
    // than their hands" isn't modelled, and it goes to the graveyard (not exile).
    resolve(game, spell) {
      // up to one creature is spared (ours: the deck's choice), every other creature is airbended
      const spared = game.creatureToSpareFromWipe(spell);
      game.podBounceEveryOpponentsCreatures(spell.name);
      for (const creature of game.creatures())
        if (creature !== spared) airbendOurPermanent(game, creature);
    },
  },
  {
    names: ['Wash Out'],
    // every permanent of the chosen colour (the deck's chosenColour) returns to its owner's hand, ours too
    resolve(game, spell) {
      const colour = game.chosenColour(spell) as 'W' | 'U' | 'B' | 'R' | 'G';
      if (game.podBounceEveryPermanentOfColour(colour, spell.name)) return;
      for (const permanent of game.battlefield.filter((candidate) =>
        C.coloursOf(candidate.card).includes(colour),
      ))
        removeOurPermanent(game, permanent, 'bounce');
    },
  },
];
