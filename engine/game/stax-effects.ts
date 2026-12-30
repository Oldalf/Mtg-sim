/**
 * What the stax pieces on the battlefields (engine/card-rules/stax.ts) do to a player's spells and searches. A game
 * sees its own stax pieces and, in a pod, the other players' (GameCore.staxPermanents). The cast paths ask these
 * before paying: a spell that can't be cast, or would be countered for its lack of mana, is not cast at all (the AI
 * keeps the card), and the deck's plans see it the same way.
 */
import type { CardDef } from '../cards/cards';
import { rulesOf } from '../card-rules/card-rules';
import type { PermanentOfAnotherPlayer } from '../card-rules/card-rules';
import type { GameCore } from './game-core';

/** How much more (generic mana) this spell costs us now (Defense Grid, Tax Collector). */
export function spellTaxOf(game: GameCore, spell: CardDef): number {
  let tax = 0;
  for (const { controller, permanent } of game.staxPermanents())
    tax +=
      rulesOf(permanent.card)?.spellTax?.(game, permanent, controller, spell) ??
      0;
  return tax;
}

/** Does an opponent's permanent keep us from casting spells from anywhere but our hand (Drannith Magistrate)? */
export function isCastingOnlyFromHand(game: GameCore): boolean {
  return game
    .staxPermanents()
    .some(
      ({ controller, permanent }) =>
        controller !== game &&
        rulesOf(permanent.card)?.opponentsCastOnlyFromHand === true,
    );
}

/** Is a spell cast with no mana spent countered now (Vexing Bauble, anyone's; Lavinia, an opponent's)? */
export function areSpellsWithoutManaCountered(game: GameCore): boolean {
  return game
    .staxPermanents()
    .some(
      ({ controller, permanent }) =>
        rulesOf(permanent.card)?.countersSpellsCastWithoutMana === true ||
        (controller !== game && hasLaviniasRules(permanent.card)),
    );
}

/** Does an opponent's Lavinia stop this noncreature spell: its mana value is greater than our land count? */
export function isDearerThanOurLandsAllow(
  game: GameCore,
  spell: CardDef,
): boolean {
  return (
    !spell.isCreature &&
    spell.manaValue > game.landsOnBattlefield().length &&
    game
      .staxPermanents()
      .some(
        ({ controller, permanent }) =>
          controller !== game && hasLaviniasRules(permanent.card),
      )
  );
}

const hasLaviniasRules = (card: CardDef): boolean =>
  rulesOf(card)?.opponentsNeedLandsAndManaForSpells === true;

/** The opponent's permanent that takes the cards we find in our library (Opposition Agent), or null. */
export function opponentTakingOurSearches(
  game: GameCore,
): PermanentOfAnotherPlayer | null {
  return (
    game
      .staxPermanents()
      .find(
        ({ controller, permanent }) =>
          controller !== game &&
          rulesOf(permanent.card)?.takesOpponentsSearches === true,
      ) ?? null
  );
}

/** Are activated abilities of artifacts stopped now (Collector Ouphe, anyone's)? */
export function areArtifactAbilitiesStopped(game: GameCore): boolean {
  return game
    .staxPermanents()
    .some(({ permanent }) => rulesOf(permanent.card)?.stopsArtifactAbilities);
}

/** Does an opponent's permanent exile the cards that would go to our graveyard (Dauthi Voidwalker)? */
export function isOurGraveyardExiledByOpponent(game: GameCore): boolean {
  return game
    .staxPermanents()
    .some(
      ({ controller, permanent }) =>
        controller !== game &&
        rulesOf(permanent.card)?.exilesOpponentsCardsGoingToGraveyard === true,
    );
}
