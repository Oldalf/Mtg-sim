/**
 * The shared combat rules of a pod game: who may block whom, who dies in a fight, and which blocks a defender
 * chooses. Pure functions of the creatures involved, so they are easy to test (see pod-blocking.test.ts).
 */
import { Fighter } from '../game/game-types';

/** May this blocker block this attacker? */
function canBlock(blocker: Fighter, attacker: Fighter): boolean {
  if (attacker.evasion === 'unblockable') return false;
  if (
    attacker.protectionFrom?.some((colour) => blocker.colours?.includes(colour))
  )
    return false;
  if (attacker.evasion === 'flying') return blocker.air;
  if (attacker.evasion === 'skulk') return blocker.power <= attacker.power;
  if (attacker.evasion === 'legendary') return !!blocker.legendary;
  return true;
}

/** Does this creature deal enough damage to kill the other one? */
function wouldKill(attacker: Fighter, victim: Fighter): boolean {
  return (
    attacker.power > 0 &&
    (attacker.power >= victim.toughness || attacker.deathtouch)
  );
}

/** An attacker and its blocker fight: who dies. First strike kills before the other deals damage. */
export function duel(
  attacker: Fighter,
  blocker: Fighter,
): { attackerDies: boolean; blockerDies: boolean } {
  const attackerKills = wouldKill(attacker, blocker);
  const blockerKills = wouldKill(blocker, attacker);
  if (attacker.first && !blocker.first && attackerKills)
    return { attackerDies: false, blockerDies: true };
  if (blocker.first && !attacker.first && blockerKills)
    return { attackerDies: true, blockerDies: false };
  return { attackerDies: blockerKills, blockerDies: attackerKills };
}

/** Does the blocker survive the block (and so is a "safe" block)? */
function survivesBlock(blocker: Fighter, attacker: Fighter): boolean {
  return !duel(attacker, blocker).blockerDies;
}

function cheapestOf(fighters: Fighter[]): Fighter {
  return fighters.reduce((cheapest, fighter) =>
    fighter.value < cheapest.value ? fighter : cheapest,
  );
}

/** Blockers this cheap (tokens, small creatures) are the ones we are willing to chump with. */
const CHEAP_BLOCKER_VALUE = 20;
/** An attacker with this much power is blocked by a cheap creature even when we would survive the hit. */
const HUGE_ATTACKER_POWER = 8;

/**
 * The shared blocking rule (one blocker per attacker). In order:
 * 1. a block the blocker survives (best if it also kills the attacker), biggest attackers first;
 * 2. a trade (both die) when the blocker is worth less than the attacker;
 * 3. if the damage still coming through is lethal: chump the biggest attackers, cheapest blockers first, with anything;
 * 4. if it leaves us at chumpLife or less, or an attacker has 8+ power: chump with tokens and cheap creatures only.
 * `isLethal(unblocked)` says whether the unblocked attackers kill the defender.
 * Returns, for each attacker, the creature that blocks it (null = unblocked).
 */
export function assignBlocks(
  attackers: Fighter[],
  blockers: Fighter[],
  life: number,
  isLethal: (unblocked: Fighter[]) => boolean,
  chumpLife = 10,
): (Fighter | null)[] {
  const blocks = new BlockAssignment(attackers, blockers);
  blockThoseThatMustBeBlocked(blocks);
  makeSafeBlocks(blocks);
  makeTrades(blocks);

  const isDying = () => isLethal(blocks.unblockedAttackers());
  if (isDying())
    chump(
      blocks,
      () => true,
      () => !isDying(),
    );

  const isLow = () => life - blocks.unblockedDamage() <= chumpLife;
  if (!isDying() && isLow()) chump(blocks, isCheap, () => !isLow());

  chumpHugeAttackers(blocks);
  return blocks.blockerFor;
}

const isCheap = (fighter: Fighter) => fighter.value <= CHEAP_BLOCKER_VALUE;

/** Who blocks whom so far, and the creatures still free to block. */
class BlockAssignment {
  /** For each attacker the creature that blocks it (null = unblocked). */
  readonly blockerFor: (Fighter | null)[];
  readonly freeBlockers: Fighter[];
  /** The indexes of the attackers. */
  readonly biggestAttackerFirst: number[];

  constructor(
    readonly attackers: Fighter[],
    blockers: Fighter[],
  ) {
    this.blockerFor = attackers.map(() => null);
    this.freeBlockers = blockers.slice();
    this.biggestAttackerFirst = attackers
      .map((_, index) => index)
      .sort(
        (first, second) => attackers[second].power - attackers[first].power,
      );
  }

  /** Block attacker number `index` with `blocker`. A menace attacker takes a second blocker too (the cheapest other
   *  one): nothing happens if there is none. */
  assign(index: number, blocker: Fighter): void {
    const attacker = this.attackers[index];
    if (attacker.menace) {
      const others = this.freeBlockers.filter(
        (other) => other !== blocker && canBlock(other, attacker),
      );
      if (!others.length) return;
      this.removeFreeBlocker(cheapestOf(others));
    }
    this.blockerFor[index] = blocker;
    this.removeFreeBlocker(blocker);
  }

  private removeFreeBlocker(blocker: Fighter): void {
    this.freeBlockers.splice(this.freeBlockers.indexOf(blocker), 1);
  }

  unblockedAttackers(): Fighter[] {
    return this.attackers.filter((_, index) => !this.blockerFor[index]);
  }

  unblockedDamage(): number {
    return this.unblockedAttackers().reduce(
      (total, fighter) => total + fighter.power,
      0,
    );
  }
}

/** Attackers that must be blocked if able take the cheapest blocker that can. */
function blockThoseThatMustBeBlocked(blocks: BlockAssignment): void {
  for (const index of blocks.biggestAttackerFirst) {
    const attacker = blocks.attackers[index];
    if (!attacker.mustBeBlocked) continue;
    const able = blocks.freeBlockers.filter((fighter) =>
      canBlock(fighter, attacker),
    );
    if (able.length) blocks.assign(index, cheapestOf(able));
  }
}

/** Rule 1: blocks the blocker survives. */
function makeSafeBlocks(blocks: BlockAssignment): void {
  for (const index of blocks.biggestAttackerFirst) {
    if (blocks.blockerFor[index]) continue;
    const attacker = blocks.attackers[index];
    const safe = blocks.freeBlockers.filter(
      (fighter) =>
        canBlock(fighter, attacker) && survivesBlock(fighter, attacker),
    );
    if (!safe.length) continue;
    const killers = safe.filter(
      (fighter) => duel(attacker, fighter).attackerDies,
    );
    blocks.assign(index, cheapestOf(killers.length ? killers : safe));
  }
}

/** Rule 2: both die, and ours is worth less. */
function makeTrades(blocks: BlockAssignment): void {
  for (const index of blocks.biggestAttackerFirst) {
    if (blocks.blockerFor[index]) continue;
    const attacker = blocks.attackers[index];
    const trades = blocks.freeBlockers.filter(
      (fighter) =>
        canBlock(fighter, attacker) &&
        duel(attacker, fighter).attackerDies &&
        fighter.value < attacker.value,
    );
    if (trades.length) blocks.assign(index, cheapestOf(trades));
  }
}

/** Rules 3 and 4: chump the biggest attackers with the cheapest allowed blockers until it is enough. */
function chump(
  blocks: BlockAssignment,
  isAllowed: (fighter: Fighter) => boolean,
  isEnough: () => boolean,
): void {
  for (const index of blocks.biggestAttackerFirst) {
    if (isEnough()) return;
    if (blocks.blockerFor[index] || blocks.attackers[index].power <= 0)
      continue;
    chumpAttacker(blocks, index, isAllowed);
  }
}

/** Huge attackers are always chumped by a cheap creature if there is one. */
function chumpHugeAttackers(blocks: BlockAssignment): void {
  for (const index of blocks.biggestAttackerFirst) {
    if (blocks.blockerFor[index]) continue;
    if (blocks.attackers[index].power < HUGE_ATTACKER_POWER) continue;
    chumpAttacker(blocks, index, isCheap);
  }
}

function chumpAttacker(
  blocks: BlockAssignment,
  index: number,
  isAllowed: (fighter: Fighter) => boolean,
): void {
  const candidates = blocks.freeBlockers.filter(
    (fighter) =>
      isAllowed(fighter) && canBlock(fighter, blocks.attackers[index]),
  );
  if (candidates.length) blocks.assign(index, cheapestOf(candidates));
}
