/** Edicts: each player sacrifices a creature (we pick ours: creatureToSacrificeToEdict; a pod's opponents: podEdict). */
import type { CardRules } from './card-rules';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';

/** Each player sacrifices a creature (nontoken only: Accursed Marauder). Returns the one we sacrificed, or null. */
function eachPlayerSacrificesACreature(
  game: GameCore,
  source: Permanent | null,
  isNontokenOnly: boolean,
): Permanent | null {
  game.podEdict(isNontokenOnly);
  const sacrificed = game.creatureToSacrificeToEdict(source, isNontokenOnly);
  if (sacrificed) game.sacrifice(sacrificed);
  return sacrificed;
}

export const EDICTS: CardRules[] = [
  {
    names: ['Plaguecrafter', "Demon's Disciple", 'Fleshbag Marauder'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: a planeswalker as the sacrifice, and Plaguecrafter's discard for a player
    // with neither
    onEnter(game, permanent) {
      eachPlayerSacrificesACreature(game, permanent, false);
    },
  },
  {
    names: ['Accursed Marauder'],
    onEnter(game, permanent) {
      eachPlayerSacrificesACreature(game, permanent, true);
    },
  },
  {
    names: ["D'Ghor Bloodletter"],
    onEnter(game, permanent) {
      if (game.shouldShrinkAllOtherCreatures(permanent))
        // ours die too (a goldfish game has no opposing creatures, so the deck picks this mode in a pod only)
        game.podShrinkCreatures(1, true, permanent, permanent.card.name);
      else eachPlayerSacrificesACreature(game, permanent, false);
    },
  },
  {
    names: ['Deadly Brew'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: a planeswalker as the sacrifice
    resolve(game) {
      const sacrificed = eachPlayerSacrificesACreature(game, null, false);
      if (!sacrificed) return;
      const permanentCards = game.graveyard.filter(
        (card) => card !== sacrificed.card && !card.isInstantOrSorcery,
      );
      const card = game.cardToReturnToHand(permanentCards);
      if (!card) return;
      game.takeCardIfThere(card, 'graveyard');
      game.putCard(card, 'hand');
    },
  },
];
