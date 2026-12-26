/**
 * Mnemonic Betrayal ({1}{U}{B}, sorcery): "Exile all opponents' graveyards. You may cast spells from among those cards
 * this turn, and you may spend mana as though it were mana of any type to cast those spells. At the beginning of the
 * next end step, if any of those cards remain exiled, return them to their owners' graveyards. Exile Mnemonic
 * Betrayal." (EXILES_ITSELF.)
 *
 * A pod only: a goldfish opponent keeps no graveyard. The cards go on our playable exile and are cast like any other
 * player's card there (stolen-cards.ts, the deck's scoreToPlayFromExile). The AI casts it in main 1 for a value piece
 * or to take an opponent's Breach loop fuel (castMnemonicBetrayalIfWorthIt).
 */
import type { CardDef } from '../cards/cards';
import { COUNTERS, TUTORS } from '../cards/card-facts';
import { UNDERWORLD_BREACH } from '../game/alternative-casts';
import type { GameCore } from '../game/game-core';
import { ANSWERS } from '../game/answers';
import { canCastAnotherPlayersCard } from '../game/stolen-cards';
import {
  PlayableExileTerms,
  removePlayableExileEntry,
} from '../game/playable-exile';
import type { CardRules } from './card-rules';

export const MNEMONIC_BETRAYAL = 'Mnemonic Betrayal';
/** The spells worth a Betrayal: tutors, wheels and big draws a cEDH graveyard holds (with the engine's TUTORS)... */
const VALUE_SPELLS = new Set([
  'Demonic Tutor',
  'Vampiric Tutor',
  'Imperial Seal',
  'Mystical Tutor',
  'Enlightened Tutor',
  'Worldly Tutor',
  'Gamble',
  'Diabolic Intent',
  'Intuition',
  "Lim-Dûl's Vault",
  "Jeska's Will",
  'Wheel of Fortune',
  'Windfall',
  'Timetwister',
]);
/** ...and the permanents we value at least this much on the battlefield (Blue Farm: Sol Ring, the Moxen, Rhystic
 *  Study, Smothering Tithe). */
const VALUE_PERMANENT_MINIMUM = 80;
/** The Underworld Breach loop's pieces we can cast from an opponent's graveyard, so they are gone when Breach comes
 *  (Brain Freeze can't be cast from another player's cards here: stolen-cards.ts). */
const BREACH_FUEL_WE_CAN_TAKE = ["Lion's Eye Diamond", "Thassa's Oracle"];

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

/** Main 1 of the real pod game: cast Mnemonic Betrayal from hand for a value piece we can cast after it, or to take
 *  the Breach loop's fuel from an opponent who still has Underworld Breach to come. Not for a few cheap spells: the
 *  deck then passes on most of them (seen in pod logs). (Not in the planner's copies: they can't see other players'
 *  cards.) */
export function castMnemonicBetrayalIfWorthIt(game: GameCore): void {
  if (!game.inArena() || !game.canCastSpells()) return;
  const betrayal = game.hand.find((card) => card.name === MNEMONIC_BETRAYAL);
  if (!betrayal || !game.wantsToCastMnemonicBetrayal(betrayal)) return;
  const cost = game.effectiveCost(betrayal);
  // (the stolen spells cost mana of any type: generic on top of Betrayal's cost)
  const canCastAfterBetrayal = (card: CardDef) =>
    isSpellWeMayCast(card) &&
    game.canPay(cost.withGeneric(cost.generic + card.manaValue), true);
  const isWorthIt = livingOpponentSlots(game).some((slot) =>
    game
      .cardsOfOpponentGraveyard(slot)
      .some(
        (card) =>
          canCastAfterBetrayal(card) &&
          (isValuePiece(game, card) ||
            (BREACH_FUEL_WE_CAN_TAKE.includes(card.name) &&
              hasBreachToCome(game, slot))),
      ),
  );
  if (isWorthIt) game.castInstantOrSorcery(betrayal);
}

function isValuePiece(game: GameCore, card: CardDef): boolean {
  if (card.isInstantOrSorcery)
    return VALUE_SPELLS.has(card.name) || TUTORS.has(card.name);
  return game.battlefieldValue(card) >= VALUE_PERMANENT_MINIMUM;
}

/** Does opponent `slot` play the Underworld Breach loop, with Breach not yet in its graveyard? */
function hasBreachToCome(game: GameCore, slot: number): boolean {
  const playsBreach = game
    .opponentLibraries()
    .some(
      (library) =>
        library.slot === slot &&
        library.comboPieces.includes(UNDERWORLD_BREACH),
    );
  return (
    playsBreach &&
    !game
      .cardsOfOpponentGraveyard(slot)
      .some((card) => card.name === UNDERWORLD_BREACH)
  );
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
