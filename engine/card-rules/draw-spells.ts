/**
 * Draw, scry and "look at the top cards" spells. Which cards to keep is the deck's choice (cardValue).
 */
import type { CardDef } from '../cards/cards';
import { TREASURE } from '../cards/tokens';
import type { GameCore } from '../game/game-core';
import { firstMax, firstMin, sortDesc } from '../util/lists';
import type { AdditionalCost, CardRules, HowCast } from './card-rules';
import { SACRIFICE_A_CREATURE } from './creature-spells';
import type { Permanent } from '../game/game-types';

/** "As an additional cost to cast this spell, discard a card": our least wanted other card (discardValue). */
const DISCARD_A_CARD: AdditionalCost = {
  canPay: (game, spell) => game.hand.some((card) => card !== spell),
  pay(game, spell) {
    const others = game.hand.filter((card) => card !== spell);
    const discarded = firstMin(others, (card) => game.discardValue(card));
    game.moveCard(discarded, 'hand', 'graveyard');
    game.say('  discard', discarded);
    game.podAnnounceDiscards(1);
    game.discardedCardTriggers(discarded);
  },
};

function untappedTreasure(game: GameCore): Permanent | null {
  return (
    game.battlefield.find(
      (permanent) => permanent.card.name === 'Treasure' && !permanent.tapped,
    ) ?? null
  );
}

const TIMETWISTER_DRAW = 7;
const GUSH_ISLANDS = 2;

/** Disciple of Freyalise sacrifices only a creature that draws at least this many cards. */
const MINIMUM_POWER_WORTH_SACRIFICING = 3;

export const DRAW_SPELLS: CardRules[] = [
  {
    // (looking at a hand tells a goldfish nothing; the Phyrexian mana is paid by the cost)
    names: ['Gitaxian Probe'],
    resolve(game, spell) {
      game.draw(1, spell.name);
    },
  },
  {
    // we may sacrifice another creature: gain life and draw cards equal to its power (the deck picks which one)
    names: ['Disciple of Freyalise'],
    onEnter(game, disciple) {
      const sacrificed = game.creatureToSacrificeFor(disciple);
      if (!sacrificed) return;
      const power = game.power(sacrificed);
      if (power < MINIMUM_POWER_WORTH_SACRIFICING) return;
      game.sacrifice(sacrificed);
      game.gainLife(power);
      game.draw(power, disciple.card.name);
    },
  },
  {
    names: ['Decode Transmissions'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: a warped spell doesn't count for the void
    resolve(game, spell) {
      game.draw(2, spell.name);
      if (!game.hasNonlandPermanentLeftThisTurn) {
        game.loseLife(2);
        return;
      }
      for (let slot = 0; slot < game.life.length; slot++)
        if (game.isOpponentAlive(slot)) game.opponentLosesLife(slot, 2);
    },
  },
  {
    names: ['Windfall'],
    resolve(game) {
      const handSize = game.discardHand();
      game.draw(game.opponentsWheelTheirHands(handSize));
    },
  },
  {
    names: ['Wheel of Fortune'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the opponents draw as many as the biggest hand had, at least 7 (Windfall's
    // helper), where the card says exactly 7.
    resolve(game) {
      game.discardHand();
      game.opponentsWheelTheirHands(7);
      game.draw(7);
    },
  },
  {
    names: ['Timetwister'],
    // each player shuffles their hand and graveyard into their library and draws seven (the opponents too: a goldfish
    // game keeps their library counts only)
    resolve(game, spell) {
      game.shuffleHandAndGraveyardIntoLibrary();
      game.opponentsShuffleHandsAndGraveyardsAndDraw(TIMETWISTER_DRAW);
      game.draw(TIMETWISTER_DRAW, spell.name);
    },
  },
  {
    names: ['Gush'],
    // "You may return two Islands you control to their owner's hand rather than pay this spell's mana cost": cast
    // that way with castWithOtherCost (engine/game/alternative-casts.ts); Snow-Covered Island and the like are Islands
    otherCost: {
      canPay: (game) => game.islandsToReturnToHand(GUSH_ISLANDS) !== null,
      pay(game) {
        for (const island of game.islandsToReturnToHand(GUSH_ISLANDS)!) {
          game.takeFromBattlefield(island);
          game.putCard(island.card, 'hand');
          game.say('  return', island.card);
        }
      },
    },
    resolve(game, spell) {
      game.draw(2, spell.name);
    },
  },
  {
    names: ['Careful Study'],
    resolve(game, spell) {
      game.draw(2, spell.name);
      game.discard(2, spell.name);
    },
  },
  {
    names: ['Thought Scour'],
    // target player mills two: chooseMillTarget (ourselves unless the deck says an opponent)
    resolve(game, spell) {
      const target = game.chooseMillTarget(spell.name);
      if (target === 'us') game.millOurselves(2);
      else game.millOpponent(target, 2);
      game.draw(1, spell.name);
    },
  },
  {
    names: ['Harmonize'],
    resolve(game) {
      game.draw(3);
    },
  },
  {
    names: ['Flux'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the opponents' discards and draws are not modelled.
    resolve(game, spell) {
      const discarded = game.handCardsToDiscardAndRedraw(spell);
      for (const card of discarded) {
        game.takeCardIfThere(card, 'hand');
        game.toGraveyard(card);
      }
      game.draw(discarded.length + 1);
    },
  },
  {
    names: ['Big Score', 'Unexpected Windfall'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: a free cast (Arcane Bombardment) doesn't pay the discard either.
    additionalCost: DISCARD_A_CARD,
    resolve(game) {
      game.draw(2);
      game.createTokens(TREASURE, 2);
    },
  },
  {
    names: ['Demand Answers'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: only a Treasure is sacrificed (never another artifact); a free cast doesn't
    // pay the cost.
    additionalCost: {
      // sacrifice an artifact (an untapped Treasure) or discard a card
      canPay: (game, spell) =>
        untappedTreasure(game) !== null || DISCARD_A_CARD.canPay(game, spell),
      pay(game, spell) {
        const treasure = untappedTreasure(game);
        if (treasure) game.sacrifice(treasure);
        else DISCARD_A_CARD.pay(game, spell);
      },
    },
    resolve(game) {
      game.draw(2);
    },
  },
  {
    names: ['Sea Gate Restoration'],
    resolve(game) {
      game.hasNoMaximumHandSizeForTheGame = true;
      game.draw(game.hand.length + 1);
    },
  },
  {
    names: ['Treasure Cruise'],
    // (delve: GameCore.castWithDelve)
    resolve(game) {
      game.draw(3);
    },
  },
  {
    names: ['Brainstorm'],
    resolve(game) {
      game.draw(3);
      for (let i = 0; i < Math.min(2, game.hand.length); i++) {
        const card = firstMin(
          game.hand,
          (anotherCard) =>
            game.cardValue(anotherCard) +
            (game.cardsTheKillLineNeeds.has(anotherCard.name) ? 1000 : 0),
        );
        game.takeCard(card, 'hand');
        game.putCardsOnTopOfLibrary([card]);
      }
    },
  },
  {
    names: ['Consider'],
    resolve(game) {
      game.scry(1, true);
      game.draw(1);
    },
  },
  {
    names: ['Opt'],
    resolve(game) {
      game.scry(1);
      game.draw(1);
    },
  },
  {
    names: ['Chart a Course'],
    resolve(game) {
      game.draw(2);
      if (!game.attacked) game.discard(1);
    },
  },
  {
    names: ['Read the Bones'],
    resolve(game) {
      game.scry(2);
      game.draw(2);
      game.myLife -= 2;
    },
  },
  {
    names: ['Pieces of the Puzzle'],
    resolve(game) {
      // up to two instants/sorceries to hand, the rest to the graveyard
      const top = game.takeTopCardsOfLibrary(5);
      const keep = sortDesc(
        top.filter((card) => card.isInstantOrSorcery),
        (card) => game.cardValue(card),
      ).slice(0, 2);
      keepTheseRestToGraveyard(game, top, keep);
    },
  },
  {
    names: ['Fact or Fiction'],
    resolve(game) {
      // the opponent splits: the best card alone vs the other four
      const top = game.takeTopCardsOfLibrary(5);
      sortDesc(top, (card) => game.cardValue(card));
      const rest = top.slice(1);
      const keep =
        top.length &&
        game.cardValue(top[0]) >
          rest.reduce((total, card) => total + game.cardValue(card), 0) * 0.6
          ? top.slice(0, 1)
          : rest;
      keepTheseRestToGraveyard(game, top, keep);
    },
  },
  {
    names: ['Ponder'],
    resolve(game) {
      // look at the top three: shuffle them away if none is good, otherwise put them back best first; then draw
      const top = game.library.slice(0, 3);
      if (
        top.length &&
        Math.max(...top.map((card) => game.cardValue(card))) < 40
      )
        game.shuffle();
      else {
        game.takeTopCardsOfLibrary(3);
        sortDesc(top, (card) => game.cardValue(card));
        game.putCardsOnTopOfLibrary(top);
      }
      game.draw(1);
    },
  },
  {
    names: ["Blue Sun's Zenith"],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the target is always us; an opponent drawing X (Aesi's mill) is Aesi's loop
    // solver (decks/aesi/loops.ts). (Shuffled back into the library: casting.ts.)
    resolve(game) {
      game.draw(game.xOfSpellBeingCast);
    },
  },
  {
    names: ['Preordain'],
    resolve(game) {
      game.scry(2);
      game.draw(1);
    },
  },
  {
    names: ['Deep Analysis', "Archmage's Charm"],
    resolve(game) {
      game.draw(2);
    },
  },
  {
    names: ["Night's Whisper"],
    resolve(game, spell) {
      game.draw(2, spell.name);
      game.loseLife(2);
    },
  },
  {
    names: ['Diresight'],
    resolve(game, spell) {
      game.scry(2, true);
      game.draw(2, spell.name);
    },
  },
  {
    names: ['Stock Up'],
    resolve(game) {
      keepBestOfTopRestToBottom(game, 5, 2);
    },
  },
  {
    names: ['Flow State'],
    // with an instant card and a sorcery card in our graveyard, two go to hand instead of one
    resolve(game) {
      const hasBoth =
        game.graveyard.some((card) => card.isInstant) &&
        game.graveyard.some((card) => card.isSorcery);
      keepBestOfTopRestToBottom(game, 3, hasBoth ? 2 : 1);
    },
  },
  {
    names: ['Valakut Awakening'],
    resolve(game, spell) {
      // any cards from hand to the bottom (handCardsToRedraw), then draw that many plus one
      const putBack = game.handCardsToRedraw(spell);
      for (const card of putBack) {
        game.takeCardIfThere(card, 'hand');
        game.putCard(card, 'library');
      }
      game.draw(putBack.length + 1);
    },
  },
  {
    names: ['Ad Nauseam'],
    resolve(game) {
      // reveal the top card, to hand, lose life equal to its mana value; again as long as we want
      while (game.library.length && !game.died) {
        const card = game.library[0];
        if (!game.keepsRevealingForAdNauseam(card)) break;
        game.takeTopCardsOfLibrary(1);
        game.putCard(card, 'hand');
        game.loseLife(card.manaValue);
      }
      game.say('Ad Nauseam: hand', game.hand.length, 'life', game.myLife);
    },
  },
  {
    names: ['See the Truth'],
    resolve(game, _spell, howCast) {
      // the top three: from the graveyard all go to hand, otherwise the best one does and the rest go to the bottom
      const top = game.takeTopCardsOfLibrary(3);
      if (howCast.fromGraveyard || !top.length)
        for (const card of top) game.putCard(card, 'hand');
      else {
        sortDesc(top, (card) => game.cardValue(card));
        game.putCard(top[0], 'hand');
        for (const card of top.slice(1)) game.putCard(card, 'library');
      }
    },
  },
  {
    names: ['Energybending'],
    resolve(game) {
      game.isEnergybendingActive = true;
      game.draw(1);
    },
  },
  {
    names: ['Focus the Mind'],
    resolve(game) {
      game.draw(3);
      game.discard(1);
    },
  },
  {
    names: ['Frantic Search'],
    resolve(game) {
      game.draw(2);
      game.discard(2);
      game.untapLands(3);
    },
  },
  {
    names: ['Village Rites'],
    additionalCost: SACRIFICE_A_CREATURE,
    resolve(game, spell) {
      game.draw(2, spell.name);
    },
  },
  {
    names: ['Grisly Salvage'],
    resolve(game) {
      // the top five: a creature or land card to hand (the best), the rest to the graveyard
      const top = game.takeTopCardsOfLibrary(5);
      const keep = top.filter(
        (candidate) => candidate.isCreature || candidate.land !== null,
      );
      const kept = keep.length
        ? firstMax(keep, (candidate) => game.cardValue(candidate))
        : null;
      if (kept) game.putCard(kept, 'hand');
      game.cardsFromLibraryToGraveyard(
        top.filter((topCard) => topCard !== kept),
      );
    },
  },
  {
    names: ['Tune the Narrative'],
    resolve(game) {
      game.draw(1);
      game.gainEnergy(2);
    },
  },
  {
    names: ['Prologue to Phyresis'],
    resolve(game) {
      // a poison counter for each opponent still in the game
      for (let i = 0; i < game.life.length; i++)
        if (game.life[i] > 0 && game.opponentLibrarySizes[i] > 0)
          game.poison[i] += 1;
      game.draw(1);
    },
  },
  {
    // Proliferate X times: each opponent that has poison counters gets X more, and so does each of our permanents with
    // +1/+1 counters (X is the cast's X). CHECK WHEN ANOTHER DECK PLAYS IT: other counters (loyalty, charge) and
    // opponents' counters in a pod aren't proliferated.
    names: ['Expansion Algorithm'],
    resolve(game, _spell, howCast) {
      const times = xValueOf(howCast);
      for (let slot = 0; slot < game.poison.length; slot++)
        if (game.poison[slot] > 0 && game.life[slot] > 0)
          game.giveOpponentPoison(slot, times);
      for (const permanent of game.battlefield)
        if (permanent.counters > 0) game.addCounters(permanent, times);
    },
  },
  {
    names: ['Pull from Tomorrow'],
    resolve(game, _spell, howCast) {
      game.draw(xValueOf(howCast));
      game.discard(1);
    },
  },
];

/** The X a spell was cast with: its mode is 'x=N'. */
export function xValueOf(howCast: HowCast): number {
  return parseInt((howCast.mode ?? 'x=0').slice(2), 10);
}

/** The best cards of the top ones to hand, the rest to the bottom. */
function keepBestOfTopRestToBottom(
  game: GameCore,
  lookCount: number,
  keepCount: number,
): void {
  const top = game.takeTopCardsOfLibrary(lookCount);
  sortDesc(top, (card) => game.cardValue(card));
  game.putCards(top.slice(0, keepCount), 'hand');
  game.putCards(top.slice(keepCount), 'library');
}

/** The kept cards go to hand, the other looked-at cards to the graveyard. */
function keepTheseRestToGraveyard(
  game: GameCore,
  lookedAt: CardDef[],
  keep: CardDef[],
): void {
  for (const card of keep) game.putCard(card, 'hand');
  game.cardsFromLibraryToGraveyard(
    lookedAt.filter((card) => !keep.includes(card)),
  );
}
