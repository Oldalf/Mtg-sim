/**
 * Creatures and enchantments that find, dig or draw (PLAN task 7, Etali and Sisay): Imperial Recruiter, Cream of the
 * Crop, Hellkite Courser, Geosurge, _____ Goblin and Wan Shi Tong, Librarian. Which card a search takes and which
 * card stays on top is the deck's choice (tutorTarget through doTutor, cardValue).
 */
import { Cost } from '../cards/cards';
import type { CardDef } from '../cards/cards';
import type { Answer } from '../game/answers';
import type { GameCore } from '../game/game-core';
import type { CardRules } from './card-rules';
import { returnBestCardToHand } from './permanents';

/** Imperial Recruiter finds a creature with power at most this. */
const RECRUITER_MAXIMUM_POWER = 2;
/** Geosurge's mana. */
const GEOSURGE_RED_MANA = 7;
/** _____ Goblin's red mana the way MTGO's "Name Sticker" Goblin plays it (Pontus, 2026-12-21): a d20 on entry, 1-6
 *  gives 4, 7-14 gives 5, 15-20 gives 6 (cEDH sticker sheets give 4 to 6 unique vowels). */
function rollNameStickerRedMana(game: GameCore): number {
  const roll = game.rng.below(20) + 1;
  if (roll <= 6) return 4;
  if (roll <= 14) return 5;
  return 6;
}

/** Cream of the Crop: look at the top `lookAt` cards, the one we value most goes on top, the rest to the bottom. */
function arrangeTopOfLibrary(game: GameCore, lookAt: number): void {
  const looked = game.takeTopCardsOfLibrary(lookAt);
  if (!looked.length) return;
  let best = looked[0];
  for (const card of looked)
    if (game.cardValue(card) > game.cardValue(best)) best = card;
  game.say('Cream of the Crop keeps', best, 'on top');
  for (const card of looked) if (card !== best) game.putCard(card, 'library');
  game.putCardsOnTopOfLibrary([best]);
}

/** Channel: pays the cost and discards the card from hand (a discard: "whenever you discard" triggers see it). */
export function payChannelCost(
  game: GameCore,
  card: CardDef,
  cost: string,
): void {
  game.pay(Cost.parse(cost));
  game.takeCard(card, 'hand');
  game.toGraveyard(card);
  game.podAnnounceDiscards(1);
  game.discardedCardTriggers(card);
}

export const COLOSSAL_SKYTURTLE = 'Colossal Skyturtle';
/** Colossal Skyturtle's second channel ability bounces a creature: only a pod has one of an opponent's to hit. */
const BOUNCE_ONE_CREATURE: Answer = {
  kind: 'removal',
  instant: true,
  hits: ['creature'],
  how: 'bounce',
};
/** A pod: the bounce is for a threat, a commander or a creature its owner values at least this much. */
const SKYTURTLE_BOUNCE_MINIMUM_VALUE = 50;

export const TUTOR_AND_VALUE_CREATURES: CardRules[] = [
  {
    names: ['Imperial Recruiter'],
    onEnter(game) {
      game.doTutor(
        (card) => card.isCreature && card.power <= RECRUITER_MAXIMUM_POWER,
        false,
      );
    },
  },
  {
    names: ['Cream of the Crop'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: "you may" is always taken; the card kept on top is the one the deck values most
    // (cardValue), not the one it wants next.
    onAnotherOfOursEnters(game, _cream, entered) {
      if (!entered.isCreature) return;
      arrangeTopOfLibrary(game, game.power(entered));
    },
  },
  {
    names: ['Hellkite Courser'],
    // A commander of ours from the command zone enters with haste (no cast: no commander tax; its enter trigger runs)
    // and goes back at the next end step (atNextEndStep). With more than one commander the first is borrowed.
    onEnter(game, courser) {
      const commander = game.command[0];
      if (!commander) return;
      game.takeCard(commander, 'command');
      game.say('Hellkite Courser puts', commander, 'onto the battlefield');
      const borrowed = game.enter(commander, 'command');
      borrowed.sick = false;
      game.atBeginningOfNextEndStep(courser.card, commander);
    },
    atNextEndStep(game, commander) {
      const borrowed = game.battlefield.find(
        (permanent) => permanent.card === commander,
      );
      if (!borrowed) return;
      game.takeFromBattlefield(borrowed);
      game.putCard(commander, 'command');
    },
  },
  {
    names: ['Geosurge'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the mana is for artifact and creature spells only; here it is plain {R}. Right
    // for Etali, who casts it only to cast Etali ({5}{R}{R}); another player's Geosurge is never cast
    // (SKIPPED_STOLEN_CARDS).
    resolve(game) {
      game.pool.R += GEOSURGE_RED_MANA;
    },
  },
  {
    names: [COLOSSAL_SKYTURTLE],
    handAbilities: [
      {
        name: 'return from graveyard',
        canActivate: (game) =>
          game.graveyard.length > 0 && game.canPay(Cost.parse('{2}{G}')),
        resolve(game, card) {
          payChannelCost(game, card, '{2}{G}');
          returnBestCardToHand(game);
        },
      },
      {
        name: 'bounce a creature',
        canActivate: (game) =>
          // (isPodGame: a planner's copy must offer what the real game does; on a copy the bounce hits nothing)
          game.isPodGame() &&
          game.podHasRemovalTarget(
            BOUNCE_ONE_CREATURE,
            SKYTURTLE_BOUNCE_MINIMUM_VALUE,
          ) &&
          game.canPay(Cost.parse('{1}{U}')),
        resolve(game, card) {
          payChannelCost(game, card, '{1}{U}');
          game.podSnipeUpTo(
            BOUNCE_ONE_CREATURE,
            card.name,
            1,
            SKYTURTLE_BOUNCE_MINIMUM_VALUE,
          );
        },
      },
    ],
  },
  {
    names: ['_____ Goblin'],
    onEnter(game) {
      game.pool.R += rollNameStickerRedMana(game);
    },
  },
  {
    names: ['Wan Shi Tong, Librarian'],
    // Enters with X +1/+1 counters and draws half X rounded down (the deck casts it with castPermanentWithX); each
    // opponent's library search (a pod) gives it a counter and draws a card.
    onEnter(game, permanent) {
      const x = game.xOfSpellBeingCast;
      if (x > 0) game.addCounters(permanent, x);
      game.draw(Math.floor(x / 2));
    },
    onOpponentSearchesLibrary(game, permanent) {
      game.addCounters(permanent, 1);
      game.draw(1);
    },
  },
];
