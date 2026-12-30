/**
 * Stax: permanents that tax or restrict the spells and searches of the players at the table
 * (engine/game/stax-effects.ts reads them for each cast and search; a pod shows each player the others' pieces).
 *   Defense Grid: each spell costs {3} more except during its controller's turn (its controller's too).
 *   Tax Collector: on entering, the opponents' spells cost {1} more until our next turn.
 *   Drannith Magistrate: the opponents cast spells only from their hands (no commander, escape or exile casts).
 *   Vexing Bauble: a spell cast with no mana spent is countered, anyone's.
 *   Lavinia, Azorius Renegade: the opponents' noncreature spells cost at most their land count, and some mana.
 *   Opposition Agent: the opponents exile the cards they find in their libraries, and we may play them.
 *   Collector Ouphe: activated abilities of artifacts can't be activated, anyone's (their mana abilities).
 *   Dauthi Voidwalker: a card that would go to an opponent's graveyard is exiled instead.
 */
import type { CardRules } from './card-rules';

export const STAX: CardRules[] = [
  {
    names: ['Defense Grid'],
    spellTax: (caster) => (caster.isOurTurn() ? 0 : 3),
  },
  {
    names: ['Tax Collector'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the Arrest mode (detain an opponent's creature) is never chosen: the pods'
    // decks win by combos, which the tax slows; a goldfish game has no opponent spells to tax either. The tax is kept
    // on the permanent, so it also ends if Tax Collector leaves the battlefield.
    onEnter(game, collector) {
      collector.taxesOpponentsOnTurn = game.turn;
      game.say(
        collector.card,
        "Tax: the opponents' spells cost {1} more until our next turn",
      );
    },
    spellTax: (caster, collector, controller) =>
      caster !== controller &&
      collector.taxesOpponentsOnTurn === controller.turn
        ? 1
        : 0,
  },
  {
    names: ['Drannith Magistrate'],
    opponentsCastOnlyFromHand: true,
  },
  {
    names: ['Vexing Bauble'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its {1}, sacrifice: draw is never used.
    countersSpellsCastWithoutMana: true,
  },
  {
    names: ['Lavinia, Azorius Renegade'],
    opponentsNeedLandsAndManaForSpells: true,
  },
  {
    names: ['Opposition Agent'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: flash is not used to cast it in answer to a search. The found cards are taken
    // by the tutors, land searches and fetch lands (GameCore.opponentTakesFoundCard); Gifts Ungiven and the rarer
    // search cards are not. The found lands are exiled but not played (pod-arena.ts giveExiledCard).
    takesOpponentsSearches: true,
  },
  {
    names: ['Collector Ouphe'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: only the artifacts' mana abilities are stopped (mana-payment.ts); their
    // other activated abilities (Lion's Eye Diamond, Walking Ballista, a declared combo's artifact) still work.
    stopsArtifactAbilities: true,
  },
  {
    names: ['Dauthi Voidwalker'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the void counters and its sacrifice (play one of those cards free) are not
    // modelled, and a declared graveyard loop (Underworld Breach) is not stopped by the exile.
    exilesOpponentsCardsGoingToGraveyard: true,
  },
];
