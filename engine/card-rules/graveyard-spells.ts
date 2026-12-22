/**
 * Spells that fill the graveyard and bring creatures back from it fast: Entomb, Lively Dirge, Corpse Dance and Shallow Grave (cEDH
 * reanimator and Witherbloom lines), Death (Life // Death), Yawgmoth's Will and Noxious Revival. Which card a tutor puts into the graveyard is the deck's choice (cardToPutInGraveyard),
 * and so is the Dirge's mode (the log mode 'search', 'return' or 'both').
 */
import type { CardDef } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import type { CardRules } from './card-rules';

/** Lively Dirge returns creature cards with this total mana value or less. */
const DIRGE_MANA_VALUE_BUDGET = 4;
const DIRGE_CREATURE_LIMIT = 2;

/** The top creature card of our graveyard: the card put there last (Corpse Dance). */
function topCreatureCardInGraveyard(game: GameCore): CardDef | null {
  for (let i = game.graveyard.length - 1; i >= 0; i--)
    if (game.graveyard[i].isCreature) return game.graveyard[i];
  return null;
}

/** Lively Dirge's second mode: up to two creature cards, together worth 4 or less, the ones we want most first. */
function returnCreaturesWithinBudget(game: GameCore): void {
  const wanted = game.graveyard
    .filter(
      (card) => card.isCreature && card.manaValue <= DIRGE_MANA_VALUE_BUDGET,
    )
    .sort(
      (first, second) =>
        game.reanimationValue(second) - game.reanimationValue(first),
    );
  let budgetLeft = DIRGE_MANA_VALUE_BUDGET;
  let returned = 0;
  for (const card of wanted) {
    if (returned === DIRGE_CREATURE_LIMIT) break;
    if (card.manaValue > budgetLeft) continue;
    budgetLeft -= card.manaValue;
    returned++;
    game.reanimate(card);
  }
}

/** Corpse Dance and Shallow Grave: the top creature card of our graveyard enters with haste and is exiled at the
 *  beginning of the next end step. */
function reanimateTopCreatureUntilEndStep(
  game: GameCore,
  spell: CardDef,
): void {
  const creature = topCreatureCardInGraveyard(game);
  if (!creature) return;
  const permanent = game.reanimate(creature);
  game.giveUntilEndOfTurn(permanent, { keywords: ['haste'] });
  game.atBeginningOfNextEndStep(spell, creature);
}

function exileCreatureAtEndStep(game: GameCore, creature: CardDef): void {
  const permanent = game.battlefield.find(
    (candidate) => candidate.card === creature && !candidate.token,
  );
  if (!permanent) return;
  game.takeFromBattlefield(permanent);
  game.putCard(creature, 'exile');
}

export const GRAVEYARD_SPELLS: CardRules[] = [
  {
    // put target card from a graveyard on top of its owner's library: the card is the deck's choice
    names: ['Noxious Revival'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: only our own graveyard is a target.
    resolve(game) {
      const card = game.cardToPutOnTopFromGraveyard();
      if (!card) return;
      game.takeCard(card, 'graveyard');
      game.putCardsOnTopOfLibrary([card]);
      game.say('put on top of the library', card);
    },
  },
  {
    // Life // Death's other half (C.backFaceOf). The deck decides whether the life is worth it.
    names: ['Death'],
    resolve(game) {
      const creature = game.bestCreatureInGraveyard(
        (card) => card.manaValue < game.myLife,
      );
      if (!creature) return;
      game.reanimate(creature);
      game.loseLife(creature.manaValue);
    },
  },
  {
    // the graveyard plays are graveyard-casting.ts's; the deck picks them (cardsCastableFromGraveyardThisTurn)
    names: ["Yawgmoth's Will"],
    resolve(game) {
      game.mayPlayFromGraveyardThisTurn = true;
      game.say('we may play cards from our graveyard this turn');
    },
  },
  {
    names: ['Entomb'],
    resolve(game) {
      game.tutorToGraveyard(() => true);
    },
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: the cost of each mode is the deck's to add ({1} search, {2} return: cast it
    // with a base cost of {1}{B}, {2}{B} or {3}{B}{1}...) and its mode is passed as 'search', 'return' or 'both'
    names: ['Lively Dirge'],
    resolve(game, _spell, howCast) {
      const mode = howCast.mode ?? 'both';
      if (mode === 'search' || mode === 'both')
        game.tutorToGraveyard(() => true);
      if (mode === 'return' || mode === 'both')
        returnCreaturesWithinBudget(game);
    },
  },
  {
    // Buyback is the engine's (castInstantOrSorceryWithBuyback). Exiled at the next end step, ours or another's.
    names: ['Corpse Dance'],
    resolve: reanimateTopCreatureUntilEndStep,
    atNextEndStep: exileCreatureAtEndStep,
  },
  {
    // (the card says "the top creature card of your graveyard")
    names: ['Shallow Grave'],
    resolve: reanimateTopCreatureUntilEndStep,
    atNextEndStep: exileCreatureAtEndStep,
  },
];
