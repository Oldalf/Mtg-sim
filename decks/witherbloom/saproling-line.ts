/**
 * The primer's line 4: Witherbloom and Sprout Swarm alone. With four creatures affinity and buyback make each Sprout
 * Swarm cost {G}, and the Saproling it makes convokes the next one: as many Saprolings as we like, for no mana. They
 * enter in the end step of the player just before us, untap, and attack for the win.
 */
import { SPROUT_SWARM, WITHERBLOOM } from './cards';
import type { WitherbloomGame } from './game';
import type { AddCandidate } from './recursion';
import { Cost } from '../../engine/cards/cards';
import { SAPROLING } from '../../engine/cards/tokens';
import { buybackCostOf } from '../../engine/game/casting';
import type { Candidate, Permanent } from '../../engine/game/game-types';

/** The Saprolings put onto the battlefield stand for as many as we like: enough for the board to show it. */
const SAPROLINGS_MADE = 30;
/** With this many Saprolings ready to attack, the line was played in the last end step. */
const SAPROLINGS_THAT_WIN = 20;
/** The casts tried before a round pays for itself (each adds a creature, so the next costs {1} less). */
const MOST_CASTS_TO_START = 5;
/** With this many creatures a round costs only {G}. */
const CREATURES_FOR_FREE_ROUNDS = 4;
const LINE_SCORE = 99;
/** Each cast gives an opponent with one of these a card: the primer advises against long lines into them. */
const DRAWS_FROM_OUR_CASTS = ['Rhystic Study', 'Mystic Remora'];

export const isUntappedGreenCreature = (creature: Permanent) =>
  !creature.tapped &&
  (creature.card.name === SAPROLING.name || creature.card.cost.green > 0);

/** Casts Sprout Swarm with buyback; when no mana is left for its {G}, a green creature convokes it. */
function castSproutSwarm(game: WitherbloomGame): boolean {
  const swarm = game.hand.find((card) => card.name === SPROUT_SWARM);
  if (!swarm) return false;
  const roundCost = () =>
    game.effectiveCost(swarm, swarm.cost.plus(buybackCostOf(swarm)!));
  if (!game.canPay(roundCost(), true)) {
    const convoker = game.creatures().find(isUntappedGreenCreature);
    if (!convoker) return false;
    convoker.tapped = true;
    game.pool.G += 1;
    if (!game.canPay(roundCost(), true)) return false;
  }
  return game.castInstantOrSorceryWithBuyback(swarm);
}

/** Does the next round cost only {G}, with a Saproling to convoke it (and may we cast it)? */
function doRoundsPayForThemselves(game: WitherbloomGame): boolean {
  const swarm = game.hand.find((card) => card.name === SPROUT_SWARM);
  if (!swarm) return false;
  const cost = game.effectiveCost(
    swarm,
    swarm.cost.plus(buybackCostOf(swarm)!),
  );
  return (
    cost.manaValue <= 1 &&
    game.isSpellAllowedByStax(swarm, cost, true) &&
    game
      .creatures()
      .some(
        (creature) => !creature.tapped && creature.card.name === SAPROLING.name,
      )
  );
}

/** Casts Sprout Swarm until its rounds pay for themselves. False when they never do (or a cast is countered). */
function startTheRounds(game: WitherbloomGame): boolean {
  for (let casts = 0; casts < MOST_CASTS_TO_START; casts++) {
    if (!castSproutSwarm(game)) return false;
    if (doRoundsPayForThemselves(game)) return true;
  }
  return false;
}

/** The end step of the player just before us: endless Saprolings, when a copy of the game gets the rounds started. */
export function endStepSaprolings(game: WitherbloomGame): Candidate[] {
  const isLineReady =
    game.isOnBattlefield(WITHERBLOOM) &&
    game.hand.some((card) => card.name === SPROUT_SWARM) &&
    !DRAWS_FROM_OUR_CASTS.some((name) => game.opponentControls(name)) &&
    !hasSaprolingArmy(game) &&
    startTheRounds(game.copyForSearch());
  if (!isLineReady) return [];
  return [
    {
      score: LINE_SCORE,
      cost: new Cost(),
      isInstantOrSorcery: true,
      action: () => {
        if (!game.castAsTheStartOfOurWin(() => startTheRounds(game)))
          return false;
        game.sayHighlight(
          `${WITHERBLOOM} and ${SPROUT_SWARM}: endless Saprolings, which attack next turn`,
        );
        game.createTokens(SAPROLING, SAPROLINGS_MADE);
        return true;
      },
    },
  ];
}

/** The line needs its creatures: Razaketh sacrifices only one it can spare. */
export function needsEveryCreature(game: WitherbloomGame): boolean {
  return (
    game.isOnBattlefield(WITHERBLOOM) &&
    game.hand.some((card) => card.name === SPROUT_SWARM) &&
    game.creatures().length <= CREATURES_FOR_FREE_ROUNDS
  );
}

function hasSaprolingArmy(game: WitherbloomGame): boolean {
  const saprolings = game
    .creatures()
    .filter((creature) => creature.card.name === SAPROLING.name);
  return saprolings.length >= SAPROLINGS_THAT_WIN;
}

/** Our turn with the Saprolings still there: they attack before combat ends for everyone. */
export function addSaprolingAttack(
  game: WitherbloomGame,
  isAfterCombat: boolean,
  add: AddCandidate,
): void {
  if (game.inRollout || isAfterCombat || !hasSaprolingArmy(game)) return;
  add(LINE_SCORE, new Cost(), false, () => {
    game.wonWithLoop = true;
    game.loopLine = 'saprolings';
    // (no spell or single permanent to answer any more)
    game.declareWin({ spells: [], perms: [], abilities: [] });
    game.sayHighlight('The endless Saprolings attack every opponent');
    for (let slot = 0; slot < game.life.length; slot++)
      if (game.isOpponentAlive(slot))
        game.damageOpponent(slot, game.life[slot]);
    return game.hasWon();
  });
}
