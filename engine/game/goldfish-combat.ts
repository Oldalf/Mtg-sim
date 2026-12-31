/**
 * Goldfish combat for creature decks (rules agreed for creature decks):
 * - flying attackers always connect; of the others, opponents block half (rounded down), the biggest ones;
 * - crackback: we take back what we dealt, minus a third for each untapped creature kept home
 *   (none if a fog creature such as Spore Frog stays home; it is sacrificed before our next turn);
 * - if attacking with everything wins, do it; otherwise the biggest attack that keeps us above
 *   config.combat_safety life (default 10).
 * Damage goes to the opponent closest to dead first, the rest to the next one. With the setting
 * blockers_per_opponent (Sisay: 1) each opponent blocks that many of the ground attackers sent at it, the biggest,
 * and an attacker's damage goes to its opponent only (playCombatWithBlockersPerOpponent). In a pod the attack goes to
 * arenaCombat instead. GameCore.creatureCombat calls this; a deck steers it with canAttack, fogBlocker, evasive,
 * winsWith, onAttack and onCombatDamage.
 */
import type { GameCore } from './game-core';
import { rulesOf } from '../card-rules/card-rules';
import { Permanent, declareAttacking } from './game-types';
import { addFirebendingMana } from './firebending';

export function playGoldfishCombat(game: GameCore): void {
  if (game.attacked) return;
  const candidates = game
    .creatures()
    .filter((permanent) => game.canAttack(permanent));
  if (!candidates.length) return;
  if (game.inArena()) {
    game.arenaCombat(candidates);
    return;
  }
  const blockersPerOpponent = game.config.blockers_per_opponent as
    number | undefined;
  if (blockersPerOpponent !== undefined) {
    playCombatWithBlockersPerOpponent(game, candidates, blockersPerOpponent);
    return;
  }
  const fog = game.fogBlocker();
  const pool = fog
    ? candidates.filter((permanent) => permanent !== fog)
    : candidates;
  pool.sort((first, second) => game.power(second) - game.power(first));
  const best = chooseGoldfishAttackers(game, pool, fog);
  if (!best.length) return;
  game.attacked = true;
  for (const otherPermanent of best) {
    otherPermanent.tapped = true;
    game.becameTapped(otherPermanent);
  }
  addFirebendingMana(game, best);
  declareAttacking(best);
  const joined = game.onAttack(best);
  declareAttacking(joined);
  const all = [...best, ...joined].filter((permanent) =>
    game.battlefield.includes(permanent),
  );
  const total = connectingDamage(game, all);
  dealGoldfishCombatDamage(game, all, total);
  game.onCombatDamage(connectingAttackers(game, all), total);
  game.pendingCrackback += crackbackDamage(game, best, total, fog);
  if (fog) game.fogUsed = true;
  game.sayEvent(
    'attack',
    `attack with ${all.length} creature(s): ${total} damage, ${game.describeOpponentLife()}` +
      (fog
        ? ` (${fog.card.name} stays home)`
        : `, crackback ${crackbackDamage(game, best, total, fog)}`),
  );
}

/** The biggest attack that keeps us above combat_safety life, or the first that wins. `pool` is biggest first. */
function chooseGoldfishAttackers(
  game: GameCore,
  pool: Permanent[],
  fog: Permanent | null,
): Permanent[] {
  const safety = (game.config.combat_safety as number) ?? 10;
  let best: Permanent[] = [];
  let bestDamage = 0;
  for (let attackerCount = 1; attackerCount <= pool.length; attackerCount++) {
    const attackers = pool.slice(0, attackerCount);
    const damage = connectingDamage(game, attackers);
    if (game.winsWith(damage)) return attackers;
    if (
      game.myLife - crackbackDamage(game, attackers, damage, fog) > safety &&
      damage > bestDamage
    ) {
      best = attackers;
      bestDamage = damage;
    }
  }
  return best;
}

/** The attackers that get through: the opponents block the biggest half of those they can block. */
function connectingAttackers(
  game: GameCore,
  attackers: Permanent[],
): Permanent[] {
  const evasive = attackers.filter((permanent) => game.evasive(permanent));
  const ground = attackers.filter((permanent) => !game.evasive(permanent));
  const blockedCount = Math.floor(ground.length / 2);
  const unblocked = ground
    .slice()
    .sort((first, second) => game.power(second) - game.power(first))
    .slice(blockedCount);
  return [...evasive, ...unblocked];
}

const connectingDamage = (game: GameCore, attackers: Permanent[]): number =>
  connectingAttackers(game, attackers).reduce(
    (total, permanent) => total + game.power(permanent),
    0,
  );

/** What the opponents deal back: a third less for each untapped creature kept home, nothing with a fog creature. */
function crackbackDamage(
  game: GameCore,
  attackers: Permanent[],
  damage: number,
  fog: Permanent | null,
): number {
  if (fog) return 0;
  const attacking = new Set(attackers);
  const creaturesHome = game
    .creatures()
    .filter((permanent) => !permanent.tapped && !attacking.has(permanent));
  return Math.round(damage * Math.max(0, 1 - creaturesHome.length / 3));
}

/** The opponent closest to dead first, the rest to the next one. */
function dealGoldfishCombatDamage(
  game: GameCore,
  attackers: Permanent[],
  total: number,
): void {
  let damage = total;
  if (wantsEachOpponentHit(game))
    damage -= spreadOverOpponents(game, connectingAttackers(game, attackers));
  while (damage > 0) {
    const targetIndex = game.chooseTargetOpponent();
    if (targetIndex === null) break;
    const hit = Math.min(damage, game.life[targetIndex]);
    game.dealCombatDamageToOpponent(targetIndex, hit);
    damage -= hit;
  }
}

/** Is a permanent of ours better off with each opponent dealt combat damage (Tymna the Weaver)? */
export function wantsEachOpponentHit(game: GameCore): boolean {
  return game.battlefield.some(
    (permanent) => rulesOf(permanent.card)?.wantsEachOpponentHit,
  );
}

/** Each connecting attacker, biggest first, hits another opponent, closest to dead first, while one is left unhit.
 *  Returns the damage dealt; the rest goes the usual way. */
function spreadOverOpponents(game: GameCore, connecting: Permanent[]): number {
  const opponents = game.life
    .map((_life, slot) => slot)
    .filter((slot) => game.isOpponentAlive(slot))
    .sort((first, second) => game.life[first] - game.life[second]);
  const attackers = connecting
    .filter((permanent) => game.power(permanent) > 0)
    .sort((first, second) => game.power(second) - game.power(first));
  let dealt = 0;
  for (let i = 0; i < Math.min(opponents.length, attackers.length); i++) {
    const hit = Math.min(game.power(attackers[i]), game.life[opponents[i]]);
    game.dealCombatDamageToOpponent(opponents[i], hit);
    dealt += hit;
  }
  return dealt;
}

/** The attackers sent at each opponent (by index) and what gets through its blockers. */
interface AttackPlan {
  attackersByOpponent: Map<number, Permanent[]>;
  damageByOpponent: Map<number, number>;
  connecting: Permanent[];
  total: number;
}

/** Sends the attackers, biggest first, at the opponents closest to dead first: each gets attackers until what its
 *  blockers let through kills it (they block the biggest ground attackers sent at it); the last one alive gets the
 *  rest. */
function planAttack(
  game: GameCore,
  attackers: Permanent[],
  blockersPerOpponent: number,
): AttackPlan {
  const opponents = game.life
    .map((life, index) => ({ life, index }))
    .filter((opponent) => game.isOpponentAlive(opponent.index))
    .sort((first, second) => first.life - second.life);
  const through = (group: Permanent[]) => {
    const ground = group
      .filter((permanent) => !game.evasive(permanent))
      .sort((first, second) => game.power(second) - game.power(first));
    const unblocked = [
      ...group.filter((permanent) => game.evasive(permanent)),
      ...ground.slice(blockersPerOpponent),
    ];
    return {
      unblocked,
      damage: unblocked.reduce(
        (total, permanent) => total + game.power(permanent),
        0,
      ),
    };
  };
  const plan: AttackPlan = {
    attackersByOpponent: new Map(),
    damageByOpponent: new Map(),
    connecting: [],
    total: 0,
  };
  const pool = attackers
    .slice()
    .sort((first, second) => game.power(second) - game.power(first));
  opponents.forEach((opponent, position) => {
    const isLast = position === opponents.length - 1;
    const group: Permanent[] = [];
    while (pool.length && (isLast || through(group).damage < opponent.life))
      group.push(pool.shift()!);
    if (!group.length) return;
    const { unblocked, damage } = through(group);
    plan.attackersByOpponent.set(opponent.index, group);
    plan.damageByOpponent.set(opponent.index, Math.min(damage, opponent.life));
    plan.connecting.push(...unblocked);
    plan.total += damage;
  });
  return plan;
}

const killsEveryone = (game: GameCore, plan: AttackPlan) =>
  game.life.every(
    (life, index) =>
      !game.isOpponentAlive(index) ||
      (plan.damageByOpponent.get(index) ?? 0) >= life,
  );

/** Goldfish combat where each opponent blocks `blockersPerOpponent` of the attackers sent at it. As above: a
 *  winning attack is always taken, else the biggest one that keeps us above combat_safety after the crackback. */
function playCombatWithBlockersPerOpponent(
  game: GameCore,
  candidates: Permanent[],
  blockersPerOpponent: number,
): void {
  const pool = candidates
    .slice()
    .sort((first, second) => game.power(second) - game.power(first));
  const crackback = (attackers: Permanent[], damage: number) => {
    const home = game
      .creatures()
      .filter(
        (permanent) => !permanent.tapped && !attackers.includes(permanent),
      ).length;
    return Math.round(damage * Math.max(0, 1 - home / 3));
  };
  const safety = (game.config.combat_safety as number) ?? 10;
  let best: Permanent[] = [];
  let bestDamage = 0;
  for (let attackerCount = 1; attackerCount <= pool.length; attackerCount++) {
    const attackers = pool.slice(0, attackerCount);
    const plan = planAttack(game, attackers, blockersPerOpponent);
    if (killsEveryone(game, plan)) {
      best = attackers;
      break;
    }
    if (
      game.myLife - crackback(attackers, plan.total) > safety &&
      plan.total > bestDamage
    ) {
      best = attackers;
      bestDamage = plan.total;
    }
  }
  if (!best.length) return;
  game.attacked = true;
  for (const attacker of best) {
    attacker.tapped = true;
    game.becameTapped(attacker);
  }
  addFirebendingMana(game, best);
  declareAttacking(best);
  const joined = game.onAttack(best);
  declareAttacking(joined);
  const all = [...best, ...joined].filter((permanent) =>
    game.battlefield.includes(permanent),
  );
  const plan = planAttack(game, all, blockersPerOpponent);
  for (const [index, damage] of plan.damageByOpponent)
    if (damage > 0) game.dealCombatDamageToOpponent(index, damage);
  game.onCombatDamage(plan.connecting, plan.total);
  game.pendingCrackback += crackback(best, plan.total);
  game.sayEvent(
    'attack',
    `attack with ${all.length} creature(s), ${blockersPerOpponent} blocker(s) per opponent: ${plan.total} damage, ` +
      `${game.describeOpponentLife()}, crackback ${crackback(best, plan.total)}`,
  );
}
