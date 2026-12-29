/**
 * Draw and value cards: Stinging Study (draws for our commander's mana value), Last March of the Ents (draws, then
 * puts creatures from hand onto the battlefield), Culling Ritual (a wipe of small permanents that pays mana) and
 * Wandering Archaic (copies an opponent's instant or sorcery in a pod). When to cast them is the deck's choice.
 */
import type { CardDef } from '../cards/cards';
import { ANSWERS } from '../game/answers';
import type { GameCore } from '../game/game-core';
import { copySpell } from '../game/spell-copies';
import type { CardRules } from './card-rules';

/** Culling Ritual destroys permanents with at most this mana value. */
const CULLING_RITUAL_MAXIMUM_MANA_VALUE = 2;

/** The mana value of the commander of ours that is on the battlefield or in the command zone (0 with none). */
export function commanderManaValueInPlay(game: GameCore): number {
  const commanders = [
    ...game.command,
    ...game.battlefield
      .filter((permanent) => game.isCommander(permanent))
      .map((permanent) => permanent.card),
  ];
  return Math.max(0, ...commanders.map((commander) => commander.manaValue));
}

/** Can this creature card enter now? A legendary one whose namesake we control would be put away at once. */
function mayPutOntoBattlefield(game: GameCore, card: CardDef): boolean {
  return !card.types.has('legendary') || !game.isOnBattlefield(card.name);
}

export const VALUE_SPELLS: CardRules[] = [
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: with two commanders (partners) the greater mana value is used.
    names: ['Stinging Study'],
    resolve(game, spell) {
      const cardCount = commanderManaValueInPlay(game);
      game.draw(cardCount, spell.name);
      game.loseLife(cardCount);
    },
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: "can't be countered" is not modelled (a pod's counterspell may meet it); every
    // creature card in hand that can enter does (no choice to keep one back).
    names: ['Last March of the Ents'],
    resolve(game, spell) {
      const greatestToughness = Math.max(
        0,
        ...game.creatures().map((creature) => game.toughness(creature)),
      );
      game.draw(greatestToughness, spell.name);
      for (const card of game.hand.slice()) {
        // (one that entered may have made us discard it: Formidable Speaker)
        if (!game.hand.includes(card)) continue;
        if (!card.isCreature || !mayPutOntoBattlefield(game, card)) continue;
        game.say(spell, `-> ${card.name} onto the battlefield`);
        game.takeCard(card, 'hand');
        game.enter(card, 'hand');
      }
    },
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: the mana is always {B} (Witherbloom's colour; the {G} choice is never made).
    names: ['Culling Ritual'],
    resolve(game) {
      const small = game.battlefield.filter(
        (permanent) =>
          permanent.card.land === null &&
          permanent.card.manaValue <= CULLING_RITUAL_MAXIMUM_MANA_VALUE,
      );
      for (const permanent of small) game.dies(permanent);
      // In a pod the opponents' small permanents die too and pay mana as well.
      const opponentsDestroyed = game.podDestroySmallPermanents(
        CULLING_RITUAL_MAXIMUM_MANA_VALUE,
      );
      game.pool.B += small.length + opponentsDestroyed;
    },
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: only a copy that needs no target of ours: an answer (removal, a counterspell)
    // is never copied, and a copy of a spell that is cast in a pod runs our rules for that card, so an opponent's
    // card nobody codes does nothing. The caster pays {2} when it has the mana left over after its spell.
    names: ['Wandering Archaic'],
    onOpponentCasts(game, archaic, spell, caster) {
      if (!spell.isInstantOrSorcery || ANSWERS[spell.name]) return;
      if (caster.paysForOpponentsTrigger(2)) {
        game.say(`${spell.name} was cast: it pays {2} for`, archaic.card);
        return;
      }
      game.say(`${spell.name} was cast: we copy it with`, archaic.card);
      copySpell(game, spell);
    },
  },
];
