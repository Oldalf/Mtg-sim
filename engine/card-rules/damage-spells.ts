/**
 * Spells that deal damage to or drain the opponents. X comes with the cast (the mode 'x=N'); which opponents a
 * targeted spell hits is in its rule.
 */
import type { GameCore } from '../game/game-core';
import type { CardRules } from './card-rules';
import { xValueOf } from './draw-spells';

export const DAMAGE_SPELLS: CardRules[] = [
  {
    names: ['Exsanguinate'],
    resolve(game, _spell, howCast) {
      game.gainLife(game.drainEach(xValueOf(howCast)));
    },
  },
  {
    names: ['Crackle with Power'],
    // up to X targets: the opponents with the most life first, then creatures and planeswalkers it kills (a pod)
    resolve(game, spell, howCast) {
      const xValue = xValueOf(howCast);
      const targets = game.life
        .map((life, slot) => ({ life, slot }))
        .filter(({ slot }) => game.isOpponentAlive(slot))
        .sort((first, second) => second.life - first.life)
        .slice(0, xValue);
      // one target counters it (Siren Stormtamer): the whole spell does nothing
      if (
        targets.some(({ slot }) =>
          game.isTargetingCountered(slot, spell.name, 5 * xValue),
        )
      )
        return;
      for (const { slot } of targets) game.damageOpponent(slot, 5 * xValue);
      if (xValue > targets.length)
        game.podDamagePermanents(
          xValue - targets.length,
          5 * xValue,
          spell.name,
        );
    },
  },
  {
    names: ['Lightning Bolt', 'Kill! Maim! Burn!'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: as a finisher it deals 3 to the opponent closest to dead (never a creature;
    // Kill! Maim! Burn!'s other modes are the pod's removal, answers.ts).
    resolve(game, spell) {
      damageTargetOpponent(game, 3, spell.name);
    },
  },
  {
    names: ['Electrodominance'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: X to the opponent closest to dead (never a creature); the free cast of a spell
    // with mana value X or less is not modelled.
    resolve(game, spell, howCast) {
      damageTargetOpponent(game, xValueOf(howCast), spell.name);
    },
  },
  {
    names: ['Breath of Malfegor'],
    resolve(game) {
      game.drainEach(5);
    },
  },
  {
    names: ['Torment of Hailfire'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: what an opponent gives up isn't used up: each copy finds its hand and
    // permanents whole again (Codie's kill resolves every copy at once: its planning).
    resolve(game, _spell, howCast) {
      // X times, each opponent loses 3 life unless it sacrifices a nonland permanent or discards: it pays while it
      // has cards and permanents to give (cardsAndPermanentsOfOpponent)
      const timesRepeated = xValueOf(howCast);
      for (let slot = 0; slot < game.life.length; slot++) {
        if (!game.isOpponentAlive(slot)) continue;
        const payments = game.cardsAndPermanentsOfOpponent(slot);
        const lifeLosses = Math.max(0, timesRepeated - payments);
        game.opponentLosesLife(slot, 3 * lifeLosses);
      }
    },
  },
];

/** "Deals N damage to any target", at the opponent closest to dead. */
function damageTargetOpponent(
  game: GameCore,
  damage: number,
  sourceName: string,
): void {
  const target = game.targetOpponentFor(sourceName, damage);
  if (target !== null) game.damageOpponent(target, damage);
}
