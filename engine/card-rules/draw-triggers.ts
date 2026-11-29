/**
 * Draw replacements ("if you would draw a card, draw two cards instead": GameCore.draw applies each once to a draw)
 * and "whenever you draw a card" triggers (triggersOnCardDrawn; Krang adds a time to each: trigger-doublers.ts).
 */
import type { CardRules } from './card-rules';
import { ELDRAZI_SPAWN, FLYING_FAERIE, KRAKEN } from '../cards/tokens';

/** Is this the second card we drew this turn? */
const isSecondCardThisTurn = (cardsDrawnThisTurn: number) =>
  cardsDrawnThisTurn === 2;

export const DRAW_TRIGGERS: CardRules[] = [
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
    // (its power and toughness, the cards in our hand, are its deck's)
    onWeDrawCard(game, crawler) {
      game.drainEach(1, crawler.card.name);
    },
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
