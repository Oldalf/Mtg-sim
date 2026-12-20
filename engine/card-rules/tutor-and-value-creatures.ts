/**
 * Creatures and enchantments that find, dig or draw (PLAN task 7, Etali and Sisay): Imperial Recruiter, Cream of the
 * Crop, Hellkite Courser, Geosurge, _____ Goblin and Wan Shi Tong, Librarian. Which card a search takes and which
 * card stays on top is the deck's choice (tutorTarget through doTutor, cardValue).
 */
import type { GameCore } from '../game/game-core';
import type { CardRules } from './card-rules';

/** Imperial Recruiter finds a creature with power at most this. */
const RECRUITER_MAXIMUM_POWER = 2;
/** Geosurge's mana. */
const GEOSURGE_RED_MANA = 7;
/** The unique vowels (A, E, I, O, U, Y) on the name sticker _____ Goblin gets. The sticker is chosen from the
 *  deck's sticker sheets, which we don't know: three is a modest guess (Pontus to confirm). */
const NAME_STICKER_UNIQUE_VOWELS = 3;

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
    // CHECK WHEN ANOTHER DECK PLAYS IT: the mana is for artifact and creature spells only; here it is plain {R} (Etali
    // casts it to cast Etali).
    resolve(game) {
      game.pool.R += GEOSURGE_RED_MANA;
    },
  },
  {
    names: ['_____ Goblin'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: "you may put a name sticker on it" is always taken, with a fixed number of
    // unique vowels (NAME_STICKER_UNIQUE_VOWELS).
    onEnter(game) {
      game.pool.R += NAME_STICKER_UNIQUE_VOWELS;
    },
  },
  {
    names: ['Wan Shi Tong, Librarian'],
    // Enters with X +1/+1 counters and draws half X rounded down (the deck casts it with castPermWithX); each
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
