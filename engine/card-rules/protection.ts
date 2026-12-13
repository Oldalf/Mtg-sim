/**
 * Cards that keep the opponents from answering us (the pod and the interactive goldfish read the state:
 * Game.areOpponentsLockedOutOfSpells, isOneOpponentLockedOutOfSpells, areBlueAndBlackAnswersStopped). Each protects
 * whoever casts or controls it: a stolen Silence (Etali) stops the thief's opponents, not the card's owner.
 */
import type { CardRules } from './card-rules';

export const PROTECTION_CARDS: CardRules[] = [
  {
    names: ['Silence'],
    resolve(game) {
      game.turnOpponentsCantCastSpells = game.turn;
      game.say("Silence: the opponents can't cast spells this turn");
    },
  },
  {
    names: ["Orim's Chant"],
    // CHECK WHEN ANOTHER DECK PLAYS IT: kicker (creatures can't attack) is not modelled; the interactive goldfish has
    // no single opponent to stop, so only a pod reads it.
    resolve(game) {
      game.turnOneOpponentCantCastSpells = game.turn;
      game.say("Orim's Chant: one opponent can't cast spells this turn");
    },
  },
  {
    names: ['Veil of Summer'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its draw (an opponent cast a blue or black spell this turn) is not modelled.
    resolve(game) {
      game.turnBlueAndBlackAnswersAreStopped = game.turn;
      game.turnOurSpellsCantBeCountered = game.turn;
      game.say(
        "Veil of Summer: our spells can't be countered and blue and black answers are stopped this turn",
      );
    },
  },
  {
    names: ['Grand Abolisher', 'Voice of Victory', 'Jennifer Walters'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: Grand Abolisher also stops activated abilities of artifacts, creatures and
    // enchantments, Voice's mobilize 2 and Jennifer's transform are not modelled.
    opponentsCantCastSpellsOnOurTurn: true,
  },
];
