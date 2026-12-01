/**
 * Draw replacements ("if you would draw a card, draw two cards instead": GameCore.draw applies each once to a draw),
 * the replacements of a draw from an empty library (GameCore.drawFromEmptyLibrary) and "whenever you draw a card"
 * triggers (triggersOnCardDrawn; Krang adds a time to each: trigger-doublers.ts).
 */
import type { CardRules } from './card-rules';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import { ELDRAZI_SPAWN, FLYING_FAERIE, KRAKEN } from '../cards/tokens';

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
    names: ['Laboratory Maniac'],
    winsTheGame: true,
    insteadOfDrawingFromEmptyLibrary: winInsteadOfDrawingFromEmptyLibrary,
  },
  {
    names: ['Jace, Wielder of Mysteries'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its loyalty abilities (+1 mill two, draw; -8) are Mike's (candidates.ts; its
    // loyalty is permanent.counters).
    winsTheGame: true,
    insteadOfDrawingFromEmptyLibrary: winInsteadOfDrawingFromEmptyLibrary,
  },
  {
    names: ['Ormos, Archive Keeper'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its {1}{U}{U}, discard three: draw five is Mike's (candidates.ts).
    insteadOfDrawingFromEmptyLibrary(game, ormos) {
      game.addCounters(ormos, 5);
    },
  },
  {
    names: ['Living Conundrum'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its base 10/10 with flying and vigilance while the library is empty is Mike's
    // (powerBonus, toughnessBonus).
    insteadOfDrawingFromEmptyLibrary() {
      // the draw is skipped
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
      seas.otherCounters = (seas.otherCounters ?? 0) + 1;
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
    // CHECK WHEN ANOTHER DECK PLAYS IT: its level is permanent.counters, set and levelled up by Mike (onEnter,
    // decks/mike/actions.ts levelUpWizardClass); its level-2 draw is Mike's too.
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
