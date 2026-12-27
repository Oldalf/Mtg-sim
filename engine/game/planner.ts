/**
 * Choosing what to do: the deck's candidates in order (plus the rituals that help, and a mana rock moved first when
 * it still leaves enough for the best play), develop (do the best thing we can pay for, again and again, checking for
 * a kill before each), and the turn planner: it tries the best few options on copies of the game, finishes the turn
 * and plays the next one greedily, and keeps the option whose copy ends best (the deck's positionValue).
 * GameCore's ritualCandidates, orderedCandidates, plan and develop call these.
 */
import { payCostsDueAtUpkeep } from '../card-rules/tutors-onto-battlefield';
import { Rng } from '../util/rng';
import { CardDef, Cost } from '../cards/cards';
import { rulesOf } from '../card-rules/card-rules';
import type { GameCore } from './game-core';
import { Candidate, ManaPool, Permanent } from './game-types';
import { abilityManaCostNow, canActivateAbility } from './activated-abilities';
import { playOpponentsEndStep } from './instant-speed';
import { cardsCastableFromGraveyardThisTurn } from './graveyard-casting';
import { playGoldfishOpponentsTurns } from './turn';

/** A ritual that only adds a small play must add at least this much (the score of a decent play). */
const RITUAL_EXTRA_PLAYS_SCORE = 40;
/** A ritual with an additional cost: a creature sacrificed (GameCore.creatureToSacrificeForSpell). */
const CULLING_THE_WEAK = 'Culling the Weak';

/** What the plays we can pay for are worth together: the best one first, then the best we can still pay for, and so on
 *  (the payments are only tried, the game is restored). Returns the sum of their scores and how many there are. */
function affordablePlays(
  game: GameCore,
  candidates: Candidate[],
): { total: number; count: number } {
  const snapshot = game.takeSnapshot();
  const remaining = candidates.filter((candidate) => candidate.score > 0);
  let total = 0;
  let count = 0;
  for (;;) {
    const affordable = remaining.filter((candidate) =>
      game.canPay(candidate.cost, candidate.isInstantOrSorcery),
    );
    if (!affordable.length) break;
    const best = affordable.reduce((first, second) =>
      second.score > first.score ? second : first,
    );
    if (!game.pay(best.cost, best.isInstantOrSorcery)) break;
    remaining.splice(remaining.indexOf(best), 1);
    total += best.score;
    count++;
  }
  game.restore(snapshot);
  return { total, count };
}

/** The score of the best play we can pay for now (0 for none). */
function bestAffordableScore(game: GameCore, candidates: Candidate[]): number {
  return Math.max(
    0,
    ...candidates
      .filter((candidate) =>
        game.canPay(candidate.cost, candidate.isInstantOrSorcery),
      )
      .map((candidate) => candidate.score),
  );
}

/** The cards in hand, then those Yawgmoth's Will lets us cast from our graveyard (one of each name). */
function ritualsWeMayCast(
  game: GameCore,
): { card: CardDef; fromGraveyard: boolean }[] {
  return [
    ...game.hand.map((card) => ({ card, fromGraveyard: false })),
    ...cardsCastableFromGraveyardThisTurn(game).map((card) => ({
      card,
      fromGraveyard: true,
    })),
  ];
}

/** Use a ritual only if it lets us cast something good we otherwise can't (see GameCore.ritualCandidates). A deck that
 *  asks for it (ritualsEnableSeveralPlays) also uses one that lets us make one more play, even a smaller one: two
 *  creatures instead of one. That ritual goes first, before the plays it pays for. Our permanents' mana abilities
 *  that cost more than {T} come after (manaAbilityCandidatesThatHelp). */
export function ritualCandidatesThatHelp(
  game: GameCore,
  candidates: Candidate[],
): Candidate[] {
  const out: Candidate[] = [];
  const bestAffordable = () => bestAffordableScore(game, candidates);
  let affordableBest: number | null = null; // (worked out only if there is a ritual in hand)
  const severalPlays = game.ritualsEnableSeveralPlays();
  const playsWithoutRitual = severalPlays
    ? affordablePlays(game, candidates)
    : null;
  for (const { card, fromGraveyard } of ritualsWeMayCast(game)) {
    const cardName = card.name;
    if (
      cardName !== 'Dark Ritual' &&
      cardName !== 'High Tide' &&
      cardName !== 'Cabal Ritual' &&
      cardName !== 'Drain Power' &&
      cardName !== 'Energy Tap' &&
      cardName !== 'Rite of Flame' &&
      cardName !== CULLING_THE_WEAK
    )
      continue;
    if (
      cardName === CULLING_THE_WEAK &&
      game.creatureToSacrificeForSpell(card) === null
    )
      continue;
    if (affordableBest === null) affordableBest = bestAffordable();
    const snapshot = game.takeSnapshot();
    const cost = game.effectiveCost(card, null, fromGraveyard);
    if (!game.pay(cost, true)) {
      game.restore(snapshot);
      continue;
    }
    if (cardName === 'Dark Ritual') game.pool.B += 3;
    else if (cardName === 'High Tide') game.highTidesThisTurn += 1;
    else if (cardName === 'Cabal Ritual')
      game.pool.B += game.cabalMana(fromGraveyard ? 1 : 0);
    else if (cardName === 'Drain Power') game.pool.C += game.drainPowerMana();
    else if (cardName === 'Rite of Flame')
      game.pool.R += game.riteOfFlameMana();
    else if (cardName === CULLING_THE_WEAK) game.pool.B += 4;
    else game.pool.C += game.energyTapTarget()?.card.manaValue ?? 0;
    const gain = bestAffordable();
    const playsWithRitual = severalPlays
      ? affordablePlays(game, candidates)
      : null;
    if (cardName === 'High Tide') game.highTidesThisTurn -= 1;
    game.restore(snapshot);
    const makesBigPlay = gain >= 60 && gain > affordableBest!;
    const makesMorePlays =
      playsWithRitual !== null &&
      playsWithRitual.count > playsWithoutRitual!.count &&
      playsWithRitual.total - playsWithoutRitual!.total >=
        RITUAL_EXTRA_PLAYS_SCORE;
    if (makesBigPlay || makesMorePlays)
      out.push({
        score: makesMorePlays ? Math.max(gain, affordableBest!) + 1 : gain - 1,
        cost,
        isInstantOrSorcery: true,
        action: () => game.castRitual(card, fromGraveyard),
      });
  }
  out.push(...manaAbilityCandidatesThatHelp(game, candidates));
  return out;
}

/** Our permanents' mana abilities that cost more than {T} (Cabal Coffers: {2}, {T}: {B} for each Swamp), tried like a
 *  ritual. They cost no card, so one is used whenever its mana lets us cast something better than we can now, or make
 *  one more play. */
function manaAbilityCandidatesThatHelp(
  game: GameCore,
  candidates: Candidate[],
): Candidate[] {
  const out: Candidate[] = [];
  let bestWithout: number | null = null; // (worked out only if an ability can be activated)
  let playsWithout = 0;
  for (const permanent of game.battlefield) {
    const abilities = rulesOf(permanent.card)?.activatedAbilities ?? [];
    for (const ability of abilities) {
      if (!ability.manaMade || !canActivateAbility(game, permanent, ability))
        continue;
      if (bestWithout === null) {
        bestWithout = bestAffordableScore(game, candidates);
        playsWithout = affordablePlays(game, candidates).count;
      }
      const cost = abilityManaCostNow(game, permanent, ability.name);
      const snapshot = game.takeSnapshot();
      if (ability.tapsIt) permanent.tapped = true;
      if (cost && !game.pay(cost)) {
        game.restore(snapshot);
        continue;
      }
      const manaMade = ability.manaMade(game, permanent);
      for (const manaType of Object.keys(manaMade) as (keyof ManaPool)[])
        game.pool[manaType] += manaMade[manaType] ?? 0;
      const bestWith = bestAffordableScore(game, candidates);
      const playsWith = affordablePlays(game, candidates).count;
      game.restore(snapshot);
      if (bestWith > bestWithout || playsWith > playsWithout)
        out.push({
          score: Math.max(bestWith, bestWithout) + 1,
          cost: cost ?? new Cost(),
          isInstantOrSorcery: false,
          action: () => game.activateAbility(permanent, ability.name),
        });
    }
  }
  return out;
}

/** If casting a mana rock first still leaves enough (with the rock's own mana) for the best play,
 *  move the rock to the front: e.g. Waterskin, tap it, then Scion with the rest. */
export function moveRockFirst(game: GameCore, candidates: Candidate[]): void {
  const top = candidates.find(
    (candidate) =>
      candidate.score > 0 &&
      game.canPay(candidate.cost, candidate.isInstantOrSorcery),
  );
  if (!top || top.isPaidInItsAction) return;
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    if (candidate.score < 50 || !candidate.rock || candidate === top) continue;
    const snapshot = game.takeSnapshot();
    let topSpellPayable = false;
    game.withoutExpendableMana(() => {
      if (game.pay(candidate.cost, false)) {
        const permanent = new Permanent(candidate.rock!);
        game.battlefield.push(permanent);
        topSpellPayable = game.canPay(top.cost, top.isInstantOrSorcery);
        game.battlefield.pop();
      }
    });
    game.restore(snapshot);
    if (topSpellPayable) {
      candidates.splice(i, 1);
      candidates.unshift(candidate);
      return;
    }
  }
}

/** Try each option on a copy of the game (library re-shuffled, so no peeking at draws), finish the
 *  turn greedily, and score where it ends up. Returns the best index. */
export function planBestOption(
  game: GameCore,
  options: number[],
  main2: boolean,
): number {
  let best = options[0];
  let bestValue: number | null = null;
  const rolloutCount = (game.config.planner_rollouts as number) ?? 2;
  for (const index of options) {
    let totalValue: number | null = 0;
    for (let rolloutIndex = 0; rolloutIndex < rolloutCount; rolloutIndex++) {
      const rolloutCopy = game.clone();
      rolloutCopy.verbose = false;
      rolloutCopy.inRollout = true;
      rolloutCopy.mode = 'any';
      rolloutCopy.killNow = false;
      rolloutCopy.config = {
        ...game.config,
        search_budget: (game.config.planner_budget as number) ?? 600,
      };
      rolloutCopy.rng = new Rng(Math.floor(game.rng.random() * 4294967296));
      rolloutCopy.rng.shuffle(rolloutCopy.library);
      // (a play may be missing in the copy: its library is shuffled, and the play used a card we knew was on top)
      const candidate = rolloutCopy.orderedCandidates(main2)[index];
      if (!candidate || candidate.action() === false) {
        totalValue = null;
        break;
      }
      totalValue += rolloutValue(rolloutCopy, main2);
    }
    if (totalValue === null) continue;
    if (bestValue === null || totalValue > bestValue) {
      best = index;
      bestValue = totalValue;
    }
  }
  return best;
}

/** Finish this turn greedily, then play the next turn greedily (with random draws). Rollouts always
 *  play in "any" mode and score kills the same way in both modes, so the "any" and "protected"
 *  games make identical choices until the first kill appears (that's what lets the runner get both
 *  results from one game). */
function rolloutValue(game: GameCore, main2: boolean): number {
  const killScore = (): number | null => {
    if (game.protectedKillTurn !== null) return 10000;
    if (game.unprotectedKillTurn !== null) return 9000;
    if (game.areOpponentsBeaten()) return 10000; // e.g. Mindskinner combat kill
    return null;
  };
  let won = game.develop(main2);
  if (!won && !main2) {
    game.enterStep('combat');
    game.combat();
    if (!game.areOpponentsBeaten()) {
      game.enterStep('main2');
      game.develop(true);
    }
  }
  let killResult = killScore();
  if (killResult !== null) return killResult;
  game.enterStep('end');
  game.endTurn();
  game.endUntilEndOfTurnEffects();
  game.expirePlayableExileAtEndOfOurTurn();
  if (!game.inArena()) playOpponentsEndStep(game);
  const valueAtTurnEnd = game.positionValue();
  if (game.turn >= (game.config.max_turn as number) + 1) return valueAtTurnEnd;
  playGoldfishOpponentsTurns(game);
  game.startTurn();
  game.enterStep('upkeep');
  // (first: paying for something else, Mystic Remora, could leave too little for a pact)
  payCostsDueAtUpkeep(game);
  game.upkeep();
  game.upkeepTriggersOfTheGame();
  game.enterStep('draw');
  game.draw(1);
  game.enterStep('main1');
  game.playLand();
  won = game.develop();
  if (!won) {
    game.enterStep('combat');
    game.combat();
    if (!game.areOpponentsBeaten()) {
      game.enterStep('main2');
      game.develop(true);
    }
  }
  killResult = killScore();
  if (killResult !== null) return killResult / 2 + 0.2 * valueAtTurnEnd;
  return valueAtTurnEnd + 0.3 * game.positionValue();
}

/** The plays worth comparing (planner_close): those whose score is within maxScoreGap of the best one. A clear
 *  favourite is played without rollouts, which saves most of the planner's time. 0 keeps them all. */
function closePlays(
  candidates: Candidate[],
  options: number[],
  maxScoreGap: number,
): number[] {
  if (maxScoreGap <= 0) return options;
  const bestScore = Math.max(...options.map((i) => candidates[i].score));
  return options.filter((i) => bestScore - candidates[i].score <= maxScoreGap);
}

/** Would this candidate's play succeed? Tried on a copy, so a failure spends nothing of the real game. */
function succeedsOnCopy(
  game: GameCore,
  main2: boolean,
  index: number,
): boolean {
  const copy = game.clone();
  copy.verbose = false;
  copy.inRollout = true;
  return copy.orderedCandidates(main2)[index].action() !== false;
}

/** The zones our plays take cards from. */
function copyZonesPlayedFrom(game: GameCore): CardDef[][] {
  return [game.hand.slice(), game.graveyard.slice(), game.command.slice()];
}

/** Has a card left one of those zones? Cards only added (a land bounced, cards drawn) leave the list good. */
function hasLostACard(game: GameCore, zonesBefore: CardDef[][]): boolean {
  const count = (zone: CardDef[], card: CardDef) =>
    zone.filter((other) => other === card).length;
  const zonesNow = copyZonesPlayedFrom(game);
  return zonesBefore.some((zoneBefore, i) =>
    zoneBefore.some(
      (card) => count(zonesNow[i], card) < count(zoneBefore, card),
    ),
  );
}

/** Do the best thing we can pay for, again and again (see GameCore.develop). Returns true when the game is won. */
export function developTurn(game: GameCore, main2: boolean): boolean {
  for (let step = 0; step < 40; step++) {
    game.logCardMovesSoFar();
    game.playLandDrawnLater();
    if (game.checkKill() === 2) return true;
    const candidates = game.orderedCandidates(main2);
    const afford: number[] = [];
    const reserve = game.podReserve();
    candidates.forEach((candidate, i) => {
      if (
        candidate.score > 0 &&
        game.canPay(candidate.cost, candidate.isInstantOrSorcery) &&
        (reserve === 0 ||
          candidate.winsTheGame ||
          game.openMana() - candidate.cost.manaValue >= reserve)
      )
        afford.push(i);
    });
    if (!afford.length) return false;
    if (game.mode === 'protected' && game.killNow) {
      let done = false;
      for (const index of afford) {
        // try the action on a copy; keep it only if the kill survives
        const rolloutCopy = game.clone();
        // this copy becomes the game if the kill survives, so its moves are recorded
        rolloutCopy.moveRecorder =
          game.moveRecorder?.copy(game.battlefield, rolloutCopy.battlefield) ??
          null;
        if (rolloutCopy.orderedCandidates(main2)[index].action() === false)
          continue;
        if (
          game
            .killSearch()
            .search(
              rolloutCopy.buildKillSearchState(),
              game.config.search_budget as number,
            ) === 0
        )
          continue;
        const log = game.log;
        Object.assign(game, rolloutCopy);
        game.log = [...log, ...rolloutCopy.log.slice(log.length)];
        done = true;
        break;
      }
      if (!done) return false;
      continue;
    }
    let order = afford;
    if (
      game.config.planner &&
      !game.inRollout &&
      afford.length > 1 &&
      game.turn >= 2
    ) {
      const options = closePlays(
        candidates,
        afford.slice(0, (game.config.planner_width as number) ?? 4),
        (game.config.planner_close as number) ?? 0,
      );
      const pick = options.length > 1 ? game.plan(options, main2) : options[0];
      order = [pick, ...afford.filter((i) => i !== pick)];
    }
    let hasActed = false;
    for (const index of order) {
      const candidate = candidates[index];
      // a play of several steps can fail after spending cards: rolled back by trying it on a copy first
      if (candidate.isPaidInItsAction && !succeedsOnCopy(game, main2, index))
        continue;
      const zonesBefore = copyZonesPlayedFrom(game);
      // a play that still fails after spending cards fizzles: the list is out of date, so a new one is made
      if (candidate.action() !== false || hasLostACard(game, zonesBefore)) {
        hasActed = true;
        break;
      }
    }
    if (!hasActed) return false;
  }
  return false;
}
