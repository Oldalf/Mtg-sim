/**
 * Mnemonic Betrayal ({1}{U}{B}, sorcery): "Exile all opponents' graveyards. You may cast spells from among those cards
 * this turn, and you may spend mana as though it were mana of any type to cast those spells. At the beginning of the
 * next end step, if any of those cards remain exiled, return them to their owners' graveyards. Exile Mnemonic
 * Betrayal." (EXILES_ITSELF.)
 *
 * A pod only: a goldfish opponent keeps no graveyard. The cards go on our playable exile and are cast like any other
 * player's card there (stolen-cards.ts, the deck's scoreToPlayFromExile). The AI casts it in main 1 when the
 * graveyards hold enough spells we could cast and 2 mana is left over (castMnemonicBetrayalIfWorthIt).
 */
import type { CardDef } from '../cards/cards';
import { COUNTERS } from '../cards/card-facts';
import type { GameCore } from '../game/game-core';
import { ANSWERS } from '../game/answers';
import { canCastAnotherPlayersCard } from '../game/stolen-cards';
import {
  PlayableExileTerms,
  removePlayableExileEntry,
} from '../game/playable-exile';
import type { CardRules } from './card-rules';

export const MNEMONIC_BETRAYAL = 'Mnemonic Betrayal';
/** Cast only when the graveyards hold this many spells we could cast with the mana left after it... */
const SPELLS_WORTH_STEALING = 3;
/** ...and this much mana is left after it: with less the deck passes on the cheap ones (seen in pod logs). */
const MANA_LEFT_AFTER_BETRAYAL = 2;

const BETRAYAL_TERMS: Omit<PlayableExileTerms, 'owner'> = {
  playableBy: 'us',
  cost: 'any type of mana',
  mayPlayLands: false,
  duration: 1,
  source: MNEMONIC_BETRAYAL,
};

export const MNEMONIC_BETRAYAL_RULES: CardRules[] = [
  {
    names: [MNEMONIC_BETRAYAL],
    resolve(game, spell) {
      const exiled = livingOpponentSlots(game).flatMap((slot) =>
        game
          .exileOpponentGraveyard(slot, spell.name)
          .map((card) => ({ card, owner: slot })),
      );
      if (!exiled.length) return;
      game.exileGroupAsPlayable(exiled, BETRAYAL_TERMS);
      for (const { card } of exiled) game.atBeginningOfNextEndStep(spell, card);
    },
    atNextEndStep(game, card) {
      // still exiled (not cast): back to its owner's graveyard
      const entry = game.playableExile.find((exiled) => exiled.card === card);
      if (!entry || typeof entry.owner !== 'number') return;
      removePlayableExileEntry(game, entry);
      game.returnCardToOpponentGraveyard(entry.owner, card);
    },
  },
];

function livingOpponentSlots(game: GameCore): number[] {
  return game.life
    .map((_life, slot) => slot)
    .filter((slot) => game.isOpponentAlive(slot));
}

/** Main 1 of the real pod game: cast Mnemonic Betrayal from hand when the opponents' graveyards hold enough spells
 *  we could cast with the mana left after it. (Not in the planner's copies: they can't see other players' cards.) */
export function castMnemonicBetrayalIfWorthIt(game: GameCore): void {
  if (!game.inArena() || !game.canCastSpells()) return;
  const betrayal = game.hand.find((card) => card.name === MNEMONIC_BETRAYAL);
  if (!betrayal) return;
  const cost = game.effectiveCost(betrayal);
  if (
    !game.canPay(
      cost.withGeneric(cost.generic + MANA_LEFT_AFTER_BETRAYAL),
      true,
    )
  )
    return;
  // (the stolen spells cost mana of any type: generic on top of Betrayal's cost)
  const spellsWeCouldCast = livingOpponentSlots(game)
    .flatMap((slot) => game.cardsOfOpponentGraveyard(slot))
    .filter(
      (card) =>
        isSpellWeMayCast(card) &&
        game.canPay(cost.withGeneric(cost.generic + card.manaValue), true),
    ).length;
  if (spellsWeCouldCast < SPELLS_WORTH_STEALING) return;
  game.castInstantOrSorcery(betrayal);
}

/** Can the engine cast this card of another player for us from the playable exile (canPlayFromExileNow)? */
function isSpellWeMayCast(card: CardDef): boolean {
  return (
    card.land === null &&
    !COUNTERS.has(card.name) &&
    !ANSWERS[card.name] &&
    canCastAnotherPlayersCard(card.name)
  );
}
