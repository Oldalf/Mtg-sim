/**
 * Draw replacements ("if you would draw a card, draw two cards instead": GameCore.draw applies each once to a draw),
 * the replacements of a draw from an empty library (GameCore.drawFromEmptyLibrary) and "whenever you draw a card"
 * triggers (triggersOnCardDrawn; Krang adds a time to each: trigger-doublers.ts).
 */
import type { CardRules } from './card-rules';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import { ELDRAZI_SPAWN, FLYING_FAERIE, KRAKEN } from '../cards/tokens';
import { Cost } from '../cards/cards';

/** Is this the second card we drew this turn? */
const isSecondCardThisTurn = (cardsDrawnThisTurn: number) =>
  cardsDrawnThisTurn === 2;

/** "If you would draw a card while your library has no cards in it, you win the game instead." */
function winInsteadOfDrawingFromEmptyLibrary(game: GameCore): void {
  game.winTheGame('mill');
  game.say('draw from an empty library: WIN');
}

/** "Its power and toughness are each equal to the number of cards in your hand" (its printed star is 0). */
function powerAndToughnessEqualToHandSize(
  game: GameCore,
  permanent: Permanent,
  creature: Permanent,
): number {
  return creature === permanent ? game.hand.length : 0;
}

export const DRAW_TRIGGERS: CardRules[] = [
  {
    names: ['Spectral Sailor'],
    activatedAbilities: [
      { name: 'draw', manaCost: '{3}{U}', resolve: (game) => game.draw(1) },
    ],
  },
  {
    names: ['Strix Lookout'],
    activatedAbilities: [
      {
        name: 'loot',
        manaCost: '{1}{U}',
        tapsIt: true,
        resolve(game) {
          game.draw(1);
          game.discard(1);
        },
      },
    ],
  },
  {
    names: ['Shielded Aether Thief'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its energy when it blocks is not modelled.
    activatedAbilities: [
      {
        name: 'draw',
        tapsIt: true,
        canActivate: (game) => game.energyCounters >= 3,
        resolve(game) {
          game.payEnergy(3);
          game.draw(1);
        },
      },
    ],
  },
  {
    names: ["Commander's Sphere"],
    // (its mana: card-facts.ts)
    activatedAbilities: [
      {
        name: 'draw',
        resolve(game, sphere) {
          game.sacrifice(sphere);
          game.draw(1);
        },
      },
    ],
  },
  {
    names: ['Folio of Fancies'],
    // (no maximum hand size: GameCore.hasNoMaximumHandSize)
    // CHECK WHEN ANOTHER DECK PLAYS IT: its {2}{U}, {T} mill for each opponent is not modelled.
    activatedAbilities: [
      {
        // {X}{X}, {T}: each player draws X (X is xForFolio, the deck's choice)
        name: 'each player draws',
        tapsIt: true,
        canActivate: (game) => game.xForFolio() >= 1,
        resolve(game) {
          const x = game.xForFolio();
          if (!game.pay(new Cost(2 * x))) return;
          game.draw(x);
          game.eachOpponentDraws(x);
        },
      },
    ],
  },
  {
    names: ['Laboratory Maniac'],
    winsTheGame: true,
    insteadOfDrawingFromEmptyLibrary: winInsteadOfDrawingFromEmptyLibrary,
  },
  {
    names: ['Jace, Wielder of Mysteries'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the +1 mills only us (when millsOurselves says so), never an opponent.
    winsTheGame: true,
    insteadOfDrawingFromEmptyLibrary: winInsteadOfDrawingFromEmptyLibrary,
    startingLoyalty: 4,
    activatedAbilities: [
      {
        name: '+1',
        loyalty: 1,
        resolve(game, jace) {
          // target player mills two (the deck's choice: millsOurselves), then we draw
          const millsUs = game.millsOurselves(jace.card);
          if (millsUs) game.millOurselves(2);
          game.say(`Jace +1${millsUs ? ' (mills us two)' : ''}`);
          game.draw(1);
        },
      },
      {
        name: '-8',
        loyalty: -8,
        resolve(game) {
          game.draw(7);
          if (!game.library.length) game.winTheGame('mill');
        },
      },
    ],
  },
  {
    names: ['Ormos, Archive Keeper'],
    insteadOfDrawingFromEmptyLibrary(game, ormos) {
      game.addCounters(ormos, 5);
    },
    activatedAbilities: [
      {
        // {1}{U}{U}, discard three cards with different names (cardsToDiscardForOrmos picks them): draw five
        name: 'draw five',
        manaCost: '{1}{U}{U}',
        canActivate: (game) => game.cardsToDiscardForOrmos() !== null,
        resolve(game) {
          const discardedCards = game.cardsToDiscardForOrmos() ?? [];
          for (const card of discardedCards) {
            game.takeCardIfThere(card, 'hand');
            game.toGraveyard(card);
          }
          game.podAnnounceDiscards(3);
          for (const card of discardedCards) game.discardedCardTriggers(card);
          game.draw(5);
        },
      },
    ],
  },
  {
    names: ['Living Conundrum'],
    insteadOfDrawingFromEmptyLibrary() {
      // the draw is skipped
    },
    // with no cards in our library: base 10/10, flying and vigilance
    powerAndToughnessBonus(game, permanent, creature) {
      if (creature !== permanent || game.library.length) return 0;
      return {
        power: 10 - creature.card.power,
        toughness: 10 - creature.card.toughness,
      };
    },
    keywordsItGivesTo(game, permanent, creature) {
      return creature === permanent && !game.library.length
        ? ['flying', 'vigilance']
        : [];
    },
  },
  {
    names: ['Vnwxt, Verbose Host'],
    // (Start your engines! is read from its text: engine/game/speed.ts; no maximum hand size:
    // GameCore.hasNoMaximumHandSize)
    drawsTwoInstead: (game) => game.hasMaxSpeed(),
  },
  {
    names: ["Teferi's Ageless Insight"],
    // except the first card we draw in each of our draw steps
    drawsTwoInstead: (game) => !game.isFirstDrawOfOurDrawStep(),
  },
  {
    names: ['Psychosis Crawler'],
    powerAndToughnessBonus: powerAndToughnessEqualToHandSize,
    onWeDrawCard(game, crawler) {
      game.drainEach(1, crawler.card.name);
    },
  },
  {
    names: ['Body of Knowledge'],
    // (no maximum hand size: GameCore.hasNoMaximumHandSize)
    // CHECK WHEN ANOTHER DECK PLAYS IT: "whenever this creature is dealt damage, draw that many cards" isn't modelled
    // (a goldfish game deals it none; in a pod it is the blocks and the removal).
    powerAndToughnessBonus: powerAndToughnessEqualToHandSize,
  },
  {
    names: ['Clinquant Skymage', 'Oneirophage'],
    onWeDrawCard(game, permanent) {
      game.addCounters(permanent, 1);
    },
  },
  {
    names: ['Ominous Seas'],
    // a foreshadow counter; eight make an 8/8 Kraken at once (they do nothing else, and the Kraken is better sooner)
    onWeDrawCard(game, seas) {
      game.addOtherCounters(seas, 1);
      while (game.activateAbility(seas, 'kraken'));
    },
    activatedAbilities: [
      {
        name: 'kraken',
        canActivate: (_game, seas) => (seas.otherCounters ?? 0) >= 8,
        resolve(game, seas) {
          seas.otherCounters! -= 8;
          game.createTokens(KRAKEN, 1);
          game.say('Ominous Seas: an 8/8 Kraken');
        },
      },
    ],
  },
  {
    names: ['Wizard Class'],
    // its level is permanent.counters (a level is no counter: a doubler doesn't double it)
    onEnter(_game, wizardClass) {
      wizardClass.counters = 1;
    },
    activatedAbilities: [
      {
        name: 'level 2',
        manaCost: '{2}{U}',
        canActivate: (_game, wizardClass) => wizardClass.counters === 1,
        resolve(game, wizardClass) {
          wizardClass.counters = 2;
          game.draw(2); // "when this Class becomes level 2, draw two cards"
        },
      },
      {
        name: 'level 3',
        manaCost: '{4}{U}',
        canActivate: (_game, wizardClass) => wizardClass.counters === 2,
        resolve(_game, wizardClass) {
          wizardClass.counters = 3;
        },
      },
    ],
    onWeDrawCard(game, wizardClass) {
      if (wizardClass.counters !== 3) return; // level 3: a +1/+1 counter on target creature we control
      const creature = game.creatureForCounter();
      if (creature) game.addCounters(creature, 1);
    },
  },
  {
    names: ["Emrakul's Messenger"],
    onWeDrawCard(game) {
      if (isSecondCardThisTurn(game.cardsDrawnThisTurn))
        game.createTokens(ELDRAZI_SPAWN, 1);
    },
  },
  {
    names: ['Mischievous Mystic'],
    onWeDrawCard(game) {
      if (isSecondCardThisTurn(game.cardsDrawnThisTurn))
        game.createTokens(FLYING_FAERIE, 1);
    },
  },
  {
    names: ['Krang, the All-Powerful'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: "whenever a player draws their second card each turn": only our own draws
    // count, from the start of our turn (the other players' draws aren't seen).
    onWeDrawCard(game, krang) {
      if (isSecondCardThisTurn(game.cardsDrawnThisTurn))
        game.addCounters(krang, 1);
    },
  },
];
