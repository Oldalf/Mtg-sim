import { FRODO, GOLLUM } from './cards';
import type { SamFrodoGame } from './game';
import { Permanent } from '../../engine/game/game-types';

// ================================================================ combat
/** Goldfish combat: only Frodo (for the Ring) and Gollum (for its end-step drain) attack, unless everything kills the table. */
export function playCombat(game: SamFrodoGame): void {
  if (game.checkKill() === 2) return;
  if (game.inArena()) {
    playPodCombat(game);
    return;
  }
  if (tryAllInAttack(game)) return;
  const frodo = game.findPermanent(FRODO);
  const gollum = game.findPermanent(GOLLUM);
  const isReady = (permanent: Permanent | null) =>
    permanent !== null && !permanent.sick && !permanent.tapped;
  // Frodo wants 3 life gained this turn before attacking: crack a Food (cheaper with Sam)
  if (isReady(frodo) && game.lifeGainedThisTurn < 3)
    eatFoodsToGainLife(game, 3 - game.lifeGainedThisTurn);
  const attackers: Permanent[] = [];
  if (isReady(frodo) && (game.lifeGainedThisTurn >= 3 || game.ringTempts >= 1))
    attackers.push(frodo!);
  if (isReady(gollum)) attackers.push(gollum!);
  if (!attackers.length) return;
  game.attacked = true;
  for (const attacker of attackers)
    if (attacker !== frodo) attacker.tapped = true; // Frodo has vigilance
  // the attack triggers are the engine's: Frodo's Ring, the Ring's loot, Meriadoc's Food
  game.onAttack(attackers);
  const connected: Permanent[] = [];
  if (attackers.includes(frodo!)) {
    const target = game.opponentWithMostLife();
    if (target !== null) {
      game.damageOpponent(target, game.power(frodo!));
      game.recordCombatHit(FRODO, target);
      connected.push(frodo!);
    }
  }
  if (attackers.includes(gollum!)) {
    // skulk: it connects. Hit an opponent Gollum hasn't hit yet
    let target: number | null = null;
    for (let i = 0; i < game.life.length; i++)
      if (
        game.isOpponentAlive(i) &&
        !game.wasHitBy(GOLLUM, i) &&
        (target === null || game.life[i] > game.life[target])
      )
        target = i;
    if (target === null) target = game.opponentWithMostLife();
    if (target !== null) {
      game.damageOpponent(target, game.power(gollum!));
      game.recordCombatHit(GOLLUM, target);
      connected.push(gollum!);
    }
  }
  // the Ring's drain, Rapacious Guest's Food
  game.onCombatDamage(connected);
  game.say(
    `attack with ${attackers.map((permanent) => permanent.card.name.split(',')[0]).join(' + ')}: ${game.describeOpponentLife()}`,
  );
  game.checkKill();
}

/** Combat in a pod: Frodo and Gollum each pick an opponent whose blockers can't stop them; the rest of the team
 *  attacks by the shared rule (engine arenaCombat). Pippin's all-in pump isn't used in a pod yet. */
export function playPodCombat(game: SamFrodoGame): void {
  const frodo = game.findPermanent(FRODO);
  const gollum = game.findPermanent(GOLLUM);
  const isReady = (permanent: Permanent | null) =>
    permanent !== null && !permanent.sick && !permanent.tapped;
  if (isReady(frodo) && game.lifeGainedThisTurn < 3)
    eatFoodsToGainLife(game, 3 - game.lifeGainedThisTurn);
  const frodoTarget =
    isReady(frodo) && (game.lifeGainedThisTurn >= 3 || game.ringTempts >= 1)
      ? game.pickDefender([frodo!])
      : null;
  // Gollum: an opponent it hasn't hit yet first
  const gollumTarget = isReady(gollum)
    ? game.pickDefender([gollum!], (slot) =>
        game.wasHitBy(GOLLUM, slot) ? 0 : 50,
      )
    : null;
  const declared = [
    ...(frodoTarget ? [frodo!] : []),
    ...(gollumTarget ? [gollum!] : []),
  ];
  const attackerNames = declared.map((permanent) =>
    permanent === frodo ? 'Frodo' : 'Gollum',
  );
  const connected: Permanent[] = [];
  if (declared.length) {
    game.attacked = true;
    if (gollumTarget) gollum!.tapped = true;
    game.onAttack(declared); // Frodo's Ring, the Ring's loot, Meriadoc's Food
    if (frodoTarget)
      connected.push(...game.strike(frodoTarget.slot, [frodo!]).connected);
    if (gollumTarget && game.battlefield.includes(gollum!))
      connected.push(...game.strike(gollumTarget.slot, [gollum!]).connected);
    // the Ring's drain, Rapacious Guest's Food (a strike records Gollum's hits)
    game.onCombatDamage(
      connected.filter((permanent) => game.battlefield.includes(permanent)),
    );
  }
  if (attackerNames.length)
    game.say(
      `attack with ${attackerNames.join(' + ')}: ${game.describeOpponentLife()}`,
    );
  const went = new Set<Permanent>([
    ...(frodoTarget ? [frodo!] : []),
    ...(gollumTarget ? [gollum!] : []),
  ]);
  tryPippinPumpAttack(game, went);
  const rest = game
    .creatures()
    .filter(
      (permanent) =>
        game.canAttack(permanent) &&
        permanent !== frodo &&
        permanent !== gollum,
    );
  if (rest.length) game.arenaCombat(rest);
  game.checkKill();
}

/** Pippin: sacrifice four Foods, the other creatures get +3/+3 and haste: only for an attack that kills a player. */
function tryPippinPumpAttack(
  game: SamFrodoGame,
  alreadyAttacked: Set<Permanent>,
): void {
  const pippin = game.findPermanent('Pippin, Warden of Isengard');
  if (
    !pippin ||
    pippin.tapped ||
    pippin.sick ||
    game.foodsOnBattlefield().length < 4
  )
    return;
  const team = game
    .creatures()
    .filter(
      (permanent) =>
        !permanent.tapped &&
        permanent !== pippin &&
        !alreadyAttacked.has(permanent),
    );
  const pumpedPower = (permanent: Permanent) => game.power(permanent) + 3;
  const pumpedToughness = (permanent: Permanent) =>
    game.toughness(permanent) + 3;
  for (let slot = 0; slot < game.life.length && team.length; slot++) {
    if (!game.isOpponentAlive(slot)) continue;
    const plan = game.planAttack(slot, team, pumpedPower, pumpedToughness);
    if (plan.score < 1000) continue;
    pippin.tapped = true;
    for (const food of game.foodsOnBattlefield().slice(0, 4))
      game.sacrifice(food);
    for (const attacker of plan.attackers) attacker.tapped = true;
    game.attacked = true;
    const result = game.strike(
      slot,
      plan.attackers,
      pumpedPower,
      pumpedToughness,
    );
    game.say(
      `Pippin: +3/+3 and haste, attack ${game.opponentName(slot)} with ${plan.attackers.length} creature(s): ${result.damage} damage`,
    );
    break;
  }
}

/** Eat Foods (gain 3 each) until we've gained `need` more life, if we can pay. */
export function eatFoodsToGainLife(game: SamFrodoGame, need: number): void {
  while (need > 0) {
    const permanent = game.foodsOnBattlefield()[0];
    if (!permanent || !game.activateAbility(permanent, 'eat')) return;
    need -= 3;
  }
}

/** Attack with everything if that kills the whole table (Pippin's +3/+3 and haste if needed).
 *  Opponents block half the ground attackers (rounded down), the biggest; flyers connect. */
export function tryAllInAttack(game: SamFrodoGame): boolean {
  if (!game.config.all_in) return false;
  const deal = (pump: boolean): [Permanent[], number] => {
    const pip = game.findPermanent('Pippin, Warden of Isengard');
    const attackers = game
      .creatures()
      .filter(
        (permanent) =>
          !permanent.tapped &&
          permanent !== (pump ? pip : null) &&
          (pump || !permanent.sick || permanent.card.haste) &&
          game.power(permanent) + (pump ? 3 : 0) > 0,
      );
    const pumpedPower = (permanent: Permanent) =>
      game.power(permanent) + (pump ? 3 : 0);
    const fly = attackers.filter((permanent) => permanent.card.flying),
      ground = attackers
        .filter((permanent) => !permanent.card.flying)
        .sort((first, second) => pumpedPower(second) - pumpedPower(first));
    const permanents = ground.slice(Math.floor(ground.length / 2));
    return [
      attackers,
      [...fly, ...permanents].reduce(
        (total, permanent) => total + pumpedPower(permanent),
        0,
      ),
    ];
  };
  let [attackers, damage] = deal(false);
  let pump = false;
  if (!game.winsWith(damage)) {
    const pip = game.findPermanent('Pippin, Warden of Isengard');
    if (!pip || pip.tapped || pip.sick || game.foodsOnBattlefield().length < 4)
      return false;
    [attackers, damage] = deal(true);
    if (!game.winsWith(damage)) return false;
    pump = true;
    pip.tapped = true;
    for (const food of game.foodsOnBattlefield().slice(0, 4))
      game.sacrifice(food);
    game.say('Pippin: other creatures get +3/+3 and haste');
  }
  game.attacked = true;
  for (const attacker of attackers) attacker.tapped = true;
  let left = damage;
  while (left > 0) {
    const target = game.chooseTargetOpponent();
    if (target === null) break;
    const hit = Math.min(left, game.life[target]);
    game.damageOpponent(target, hit);
    left -= hit;
  }
  game.allInWin = game.hasWon();
  game.say(
    `all-in attack${pump ? ' (Pippin)' : ''}: ${damage} damage, ${game.describeOpponentLife()}`,
  );
  game.checkKill();
  return true;
}
