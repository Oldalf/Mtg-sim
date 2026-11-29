/**
 * Cards whose effect lasts until end of turn: pumps and keywords for our creatures (Craterhoof Behemoth, Become the
 * Avalanche, Pyrewood Gearhulk, Zopandrel) and firebending (Sozin's Comet). Each effect is on the creatures there when
 * it happens (GameCore.giveUntilEndOfTurn): a creature that enters later doesn't get it. Goreclaw's attack pump is with
 * its cost reduction (cost-and-mana.ts).
 */
import type { CardRules } from './card-rules';

export const UNTIL_END_OF_TURN: CardRules[] = [
  {
    names: ['Craterhoof Behemoth'],
    onEnter(game) {
      const creatures = game.creatures();
      const pump = creatures.length;
      for (const creature of creatures)
        game.giveUntilEndOfTurn(creature, {
          power: pump,
          toughness: pump,
          keywords: ['trample'],
        });
      game.say(`Craterhoof: +${pump}/+${pump} and trample for our creatures`);
    },
  },
  {
    names: ['Become the Avalanche'],
    resolve(game) {
      game.draw(
        game.creatures().filter((creature) => game.power(creature) >= 4).length,
      );
      const pump = game.hand.length;
      for (const creature of game.creatures())
        game.giveUntilEndOfTurn(creature, { power: pump, toughness: pump });
      game.say(`Become the Avalanche: +${pump}/+${pump} for our creatures`);
    },
  },
  {
    names: ['Pyrewood Gearhulk'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: "damage can't be prevented this turn" is not modelled.
    onEnter(game, permanent) {
      for (const creature of game.creatures())
        if (creature !== permanent)
          game.giveUntilEndOfTurn(creature, {
            power: 2,
            toughness: 2,
            keywords: ['vigilance', 'menace'],
          });
    },
  },
  {
    names: ['Zopandrel, Hunger Dominus'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: only our own combats double (the card: each combat, also other players'), and
    // its sacrifice ability (an indestructible counter) is not modelled.
    onBeginningOfCombat(game) {
      const doubled = game.creatures().map((creature) => ({
        creature,
        power: game.power(creature),
        toughness: game.toughness(creature),
      }));
      for (const { creature, power, toughness } of doubled)
        game.giveUntilEndOfTurn(creature, { power, toughness });
      game.say("Zopandrel: our creatures' power and toughness are doubled");
    },
  },
  {
    names: ["Sozin's Comet"],
    // CHECK WHEN ANOTHER DECK PLAYS IT: foretell is not modelled.
    resolve(game) {
      for (const creature of game.creatures())
        game.giveUntilEndOfTurn(creature, { firebending: 5 });
    },
  },
];
