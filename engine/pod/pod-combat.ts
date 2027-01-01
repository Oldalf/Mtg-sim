/**
 * One attack in a pod game: the defender answers with instant removal, blocks by the shared rule (pod-blocking.ts),
 * and the damage that gets through is worked out. Commander damage is counted here (21 from one commander kills).
 */
import { Fighter, FightResult, FightRow } from '../game/game-types';
import { Game } from '../game/game';
import { assignBlocks, duel } from './pod-blocking';
import { hitWithRemoval } from './pod-interaction';
import { PodTable } from './pod-table';

const COMMANDER_DAMAGE_TO_KILL = 21;
/** The defender starts answering attacks with removal when a hit would leave it this low (unless set in its config). */
const DEFAULT_CHUMP_LIFE = 10;
const MAX_REMOVAL_ANSWERS_PER_ATTACK = 3;

/**
 * `attackingGame` attacks the opponent in `slot` with these creatures. With apply = false it only forecasts the result.
 */
export function fightOpponent(
  table: PodTable,
  attackingGame: Game<unknown>,
  slot: number,
  attackersIn: Fighter[],
  apply: boolean,
): FightResult {
  const attackerPlayer = table.playerOf(attackingGame);
  const defenderPlayer = table.opponentsOf[attackerPlayer][slot];
  const defender = table.games[defenderPlayer];
  const defenderLife = attackingGame.life[slot];

  const isLethal = (unblocked: Fighter[]) =>
    !table.fogActive &&
    (totalPower(unblocked) >= defenderLife ||
      unblocked.some(
        (fighter) =>
          fighter.commander &&
          commanderDamageSoFar(table, attackerPlayer, defenderPlayer, fighter) +
            fighter.power >=
            COMMANDER_DAMAGE_TO_KILL,
      ));
  // the trigger is on the stack once attackers are declared: before blocks and before any removal
  if (apply) defender.onAttackedBy(attackersIn.length);
  const blockers = defender
    .blockers()
    .filter((blocker) => !table.creaturesThatBlocked.has(blocker.permanent));
  const chumpLife =
    (defender.config.chump_life as number) ?? DEFAULT_CHUMP_LIFE;

  let attackers = attackersIn;
  if (apply && table.answersEnabled && !table.fogActive)
    attackers = removeAttackersWithInstants(
      table,
      attackingGame,
      defenderPlayer,
      attackers,
      blockers,
      defenderLife,
      isLethal,
      chumpLife,
    );

  const blocksByAttacker = assignBlocks(
    attackers,
    blockers,
    defenderLife,
    isLethal,
    chumpLife,
  );
  const rows = fightRows(table, attackers, blocksByAttacker);
  const unblocked = unblockedIn(rows);
  const damage = table.fogActive
    ? 0
    : totalPower(unblocked) + trampleDamage(rows);
  const isKill = isLethal(unblocked);
  if (!apply) return { rows, damage, kills: isKill };
  return carryOutFight(
    table,
    attackingGame,
    defenderPlayer,
    defenderLife,
    rows,
    damage,
    isKill,
  );
}

/** The blocks are made: the defender's last answer (a fog, a bounce), then the damage. */
function carryOutFight(
  table: PodTable,
  attackingGame: Game<unknown>,
  defenderPlayer: number,
  defenderLife: number,
  rows: FightRow[],
  expectedDamage: number,
  isExpectedKill: boolean,
): FightResult {
  const attackerPlayer = table.playerOf(attackingGame);
  const defender = table.games[defenderPlayer];
  let damage = expectedDamage;
  let isKill = isExpectedKill;
  for (const row of rows)
    if (row.blocker) table.creaturesThatBlocked.add(row.blocker.permanent);
  attackingGame.onOurCreaturesFightOrBecomeBlocked(
    rows.filter((row) => row.blocker).map((row) => row.attacker.permanent),
  );
  const defence = defendAgainstDamage(table, defenderPlayer, damage, isKill);
  if (defence === 'fog') {
    table.fogActive = true;
    damage = 0;
    isKill = false;
    for (const row of rows) row.attackerDies = row.blockerDies = false;
    table.sayAs(
      defenderPlayer,
      'prevents all combat damage this turn',
      'answer',
    );
  } else if (defence === 'bounce') {
    table.sayAs(
      defenderPlayer,
      "returns the attacking creatures to their owner's hand",
      'answer',
    );
    table.stats.removals[defenderPlayer]++;
    return bouncedAttack(rows);
  }

  blockersFight(table, defenderPlayer, rows);
  if (damage > 0)
    countCommanderDamage(
      table,
      attackerPlayer,
      defenderPlayer,
      unblockedIn(rows),
    );
  if (isKill && damage < defenderLife)
    table.commanderKilled.add(defenderPlayer);
  // combat damage to the initiative's holder takes it
  if (damage > 0 && defender.hasInitiative) attackingGame.takeInitiative();
  // and the monarch's
  if (damage > 0 && defender.isMonarch) attackingGame.becomeMonarch();
  return { rows, damage: damage, kills: isKill };
}

const unblockedIn = (rows: FightRow[]): Fighter[] =>
  rows.filter((row) => row.blocker === null).map((row) => row.attacker);

const commanderDamageKey = (
  attackerPlayer: number,
  defenderPlayer: number,
  commander: Fighter,
) => `${defenderPlayer}|${attackerPlayer}|${commander.name}`;

const commanderDamageSoFar = (
  table: PodTable,
  attackerPlayer: number,
  defenderPlayer: number,
  commander: Fighter,
): number =>
  table.commanderDamage.get(
    commanderDamageKey(attackerPlayer, defenderPlayer, commander),
  ) ?? 0;

/** Adds the damage of the unblocked commanders to what each has dealt this player so far. */
function countCommanderDamage(
  table: PodTable,
  attackerPlayer: number,
  defenderPlayer: number,
  unblocked: Fighter[],
): void {
  for (const attacker of unblocked)
    if (attacker.commander)
      table.commanderDamage.set(
        commanderDamageKey(attackerPlayer, defenderPlayer, attacker),
        commanderDamageSoFar(table, attackerPlayer, defenderPlayer, attacker) +
          attacker.power,
      );
}

/** The result when the attackers were returned to hand: no damage, and nothing dies. */
function bouncedAttack(rows: FightRow[]): FightResult {
  return {
    rows: rows.map((row) => ({
      ...row,
      attackerDies: false,
      blockerDies: false,
    })),
    damage: 0,
    kills: false,
    bounced: true,
  };
}

const totalPower = (fighters: Fighter[]): number =>
  fighters.reduce((total, fighter) => total + fighter.power, 0);

/** Each attacker with its blocker (null: unblocked), and which of the two dies. */
function fightRows(
  table: PodTable,
  attackers: Fighter[],
  blocksByAttacker: (Fighter | null)[],
): FightRow[] {
  return attackers.map((attacker, index) => {
    const blocker = blocksByAttacker[index];
    const outcome =
      blocker && !table.fogActive
        ? duel(attacker, blocker)
        : { attackerDies: false, blockerDies: false };
    return {
      attacker,
      blocker,
      attackerDies: outcome.attackerDies,
      blockerDies: outcome.blockerDies,
    };
  });
}

/** Trample: the damage the blockers don't soak up. */
function trampleDamage(rows: FightRow[]): number {
  return rows.reduce(
    (total, row) =>
      total +
      (row.blocker && row.attacker.trample
        ? Math.max(
            0,
            row.attacker.power -
              (row.attacker.deathtouch ? 1 : row.blocker.toughness),
          )
        : 0),
    0,
  );
}

/** The blocks as the log shows them; the blockers that die leave the battlefield (the attacker's game buries its own). */
function blockersFight(
  table: PodTable,
  defenderPlayer: number,
  rows: FightRow[],
): void {
  for (const row of rows) {
    if (!row.blocker) continue;
    const outcome =
      row.attackerDies && row.blockerDies
        ? ' (both die)'
        : row.attackerDies
          ? ' and kills it'
          : row.blockerDies
            ? ' and dies'
            : '';
    table.sayAs(
      defenderPlayer,
      `${row.blocker.name} blocks ${row.attacker.name}${outcome}`,
      'note',
      [row.blocker.name, row.attacker.name],
    );
    if (row.blockerDies)
      table.games[defenderPlayer].dies(row.blocker.permanent);
  }
}

/** What the defender's own deck does about the damage: 'fog' (prevent it), 'bounce' (return the attackers) or 'none'. */
function defendAgainstDamage(
  table: PodTable,
  defenderPlayer: number,
  damage: number,
  isKill: boolean,
): string {
  if (damage <= 0) return 'none';
  const defender = table.games[defenderPlayer];
  if (table.answersEnabled) return defender.podDefend(damage, isKill);
  return defender.fogPrevent(damage, isKill) ? 'fog' : 'none';
}

/**
 * The defender answers the attack: instant removal on the biggest attacker that would connect, if the hit is lethal or
 * leaves it low. Returns the attackers that are left.
 */
function removeAttackersWithInstants(
  table: PodTable,
  attackingGame: Game<unknown>,
  defenderPlayer: number,
  attackersIn: Fighter[],
  blockers: Fighter[],
  defenderLife: number,
  isLethal: (unblocked: Fighter[]) => boolean,
  chumpLife: number,
): Fighter[] {
  const attackerPlayer = table.playerOf(attackingGame);
  const defender = table.games[defenderPlayer];
  let attackers = attackersIn;
  for (let tries = 0; tries < MAX_REMOVAL_ANSWERS_PER_ATTACK; tries++) {
    const blocks = assignBlocks(
      attackers,
      blockers,
      defenderLife,
      isLethal,
      chumpLife,
    );
    const unblocked = attackers.filter((_, index) => !blocks[index]);
    const damage = totalPower(unblocked);
    const hitIsDangerous =
      isLethal(unblocked) || (damage > 0 && defenderLife - damage <= chumpLife);
    if (!hitIsDangerous) break;

    let castRemoval = false;
    const biggestFirst = unblocked
      .slice()
      .sort((first, second) => second.power - first.power);
    for (const attacker of biggestFirst) {
      const removalCard = defender.hand.find((card) => {
        const answer = defender.answer(card);
        return (
          answer?.kind === 'removal' &&
          answer.instant &&
          Game.permOk(answer, attacker.permanent.card.types) &&
          attackingGame.podCanTarget(attacker.permanent, answer) &&
          defender.canCastAnswer(card)
        );
      });
      if (!removalCard) continue;
      const answer = defender.answer(removalCard)!;
      defender.podCast(removalCard);
      table.stats.removals[defenderPlayer]++;
      hitWithRemoval(
        table,
        defenderPlayer,
        removalCard.name,
        attackerPlayer,
        attacker.permanent,
        answer,
      );
      if (!attackingGame.battlefield.includes(attacker.permanent))
        attackers = attackers.filter((fighter) => fighter !== attacker);
      castRemoval = true;
      break;
    }
    if (!castRemoval) break;
  }
  return attackers;
}
