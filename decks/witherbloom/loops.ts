/**
 * Witherbloom's wins (see PLAN.md "Simulation rules"): three infinite lines, declared when their pieces are out. All
 * need Warren Soultrader (a sacrifice makes a Treasure) and a drain, and drain the table for ever:
 *
 *   squirrels  Chatterfang + Soultrader: pay 1 life, sacrifice a Squirrel, make a Treasure; Chatterfang makes a new
 *              Squirrel each time.
 *   dance      Witherbloom, Corpse Dance in hand, a creature card in the graveyard: Corpse Dance with buyback costs one
 *              mana (affinity), the Treasure from sacrificing the creature it returns pays for the next one.
 *   swarm      Witherbloom and Sprout Swarm in hand: the same, with a Saproling a round.
 *
 * The drain: Sephiroth (the sacrifice drains one opponent and gains 1 life: neutral), or Marionette Apprentice (an
 * opponent loses 1 for the creature and 1 for the Treasure spent, so two for each life paid: our life must be more
 * than half of the biggest opponent's).
 */
import { ComboLine, linesByFewestMissing } from '../../engine/game/combo-line';
import {
  CHATTERFANG,
  CORPSE_DANCE,
  CULLING_THE_WEAK,
  ENTOMB,
  HOARDING_BROODLORD,
  LOTUS_PETAL,
  MARIONETTE_APPRENTICE,
  RAZAKETH,
  SAW_IN_HALF,
  SEPHIROTH,
  SPROUT_SWARM,
  WARREN_SOULTRADER,
  WITHERBLOOM,
} from './cards';
import type { WitherbloomGame } from './game';
import {
  LoopLine,
  WinPlan,
  doesMarionetteWin,
  isFound,
  isInHand,
  isInLibrary,
  isOut,
  isStillReachable,
} from './pieces';
import { spellLine } from './spell-lines';
import { isUntappedGreenCreature } from './saproling-line';
import * as C from '../../engine/cards/cards';
import { Cost } from '../../engine/cards/cards';
import { buybackCostOf } from '../../engine/game/casting';

/** A Treasure pays for one mana, so a round of the dance or swarm may cost that much. */
const MANA_A_TREASURE_PAYS = 1;

/** The creatures the loops need: never sacrificed as fodder. */
export const LOOP_CREATURES = new Set([
  WARREN_SOULTRADER,
  SEPHIROTH,
  MARIONETTE_APPRENTICE,
  CHATTERFANG,
  WITHERBLOOM,
  RAZAKETH,
]);

/** The drain that is out and works now, or null. */
export function drainOnBattlefield(game: WitherbloomGame): string | null {
  if (isOut(game, SEPHIROTH)) return SEPHIROTH;
  if (
    isOut(game, MARIONETTE_APPRENTICE) &&
    doesMarionetteWin(game, game.myLife)
  )
    return MARIONETTE_APPRENTICE;
  return null;
}

/** What a round of the spell costs now (buyback included, affinity and convoke taken off). */
function roundCost(game: WitherbloomGame, spellName: string): Cost {
  const card = game.hand.find((candidate) => candidate.name === spellName)!;
  return game.effectiveCost(card, card.cost.plus(buybackCostOf(card)!));
}

/** Does a round of this spell cost at most a Treasure, and can we pay its first one now? */
function isRoundSelfPaying(game: WitherbloomGame, spellName: string): boolean {
  const cost = roundCost(game, spellName);
  if (cost.manaValue > MANA_A_TREASURE_PAYS) return false;
  return (
    game.canPay(cost, true) ||
    (spellName === SPROUT_SWARM &&
      game.creatures().some(isUntappedGreenCreature))
  );
}

/** Soultrader asks 1 life for each Treasure; Razaketh 2 life for each search. */
const LIFE_A_TREASURE_COSTS = 1;
const LIFE_A_RAZAKETH_SEARCH_COSTS = 2;

/** With Soultrader out, a loop that makes a Treasure for each life and needs no mana itself: Chatterfang's Squirrels,
 *  or Witherbloom's Sprout Swarm (once four creatures make a round cost {G}, the new Saproling convokes it). */
function treasureEngine(game: WitherbloomGame): 'squirrels' | 'swarm' | null {
  if (isOut(game, CHATTERFANG)) return 'squirrels';
  if (
    isOut(game, WITHERBLOOM) &&
    isInHand(game, SPROUT_SWARM) &&
    isRoundSelfPaying(game, SPROUT_SWARM)
  )
    return 'swarm';
  return null;
}

/** A drain not on the battlefield yet, cast with the engine's Treasures: from hand, or found by Razaketh (its fodder
 *  is the engine's tokens). Sephiroth first; Marionette Apprentice needs our life at half the biggest opponent's. */
function drainToCast(
  game: WitherbloomGame,
  lifeSpentBefore: number,
  mayUseRazaketh: boolean,
): { drain: string; lifeCost: number; usesRazaketh: boolean } | null {
  for (const drain of [SEPHIROTH, MARIONETTE_APPRENTICE]) {
    const castCost = C.get(drain).manaValue * LIFE_A_TREASURE_COSTS;
    let lifeCost = lifeSpentBefore + castCost;
    const usesRazaketh = !isInHand(game, drain);
    if (usesRazaketh) {
      if (!mayUseRazaketh || !isInLibrary(game, drain)) continue;
      lifeCost += LIFE_A_RAZAKETH_SEARCH_COSTS;
    }
    const lifeLeft = game.myLife - lifeCost;
    if (lifeLeft < 1) continue;
    if (drain === MARIONETTE_APPRENTICE && !doesMarionetteWin(game, lifeLeft))
      continue;
    return { drain, lifeCost, usesRazaketh };
  }
  return null;
}

/** The line with every piece out: Soultrader, a drain that works, and Chatterfang, or Witherbloom with a round of
 *  Corpse Dance or Sprout Swarm that pays for itself. */
function lineWithPiecesOut(game: WitherbloomGame): LoopLine | null {
  if (isOut(game, CHATTERFANG)) return 'squirrels';
  if (!isOut(game, WITHERBLOOM)) return null;
  if (
    !game.isGraveyardReplacedByExile() &&
    isInHand(game, CORPSE_DANCE) &&
    game.graveyard.some((card) => card.isCreature) &&
    isRoundSelfPaying(game, CORPSE_DANCE)
  )
    return 'dance';
  if (isInHand(game, SPROUT_SWARM) && isRoundSelfPaying(game, SPROUT_SWARM))
    return 'swarm';
  return null;
}

/** What pays for Soultrader when we have no mana for it: Lotus Petal's {B} casts Culling the Weak on a Saproling. */
const SOULTRADER_FAST_MANA = [LOTUS_PETAL, CULLING_THE_WEAK];

/** Razaketh with Witherbloom's endless Saprolings and no Soultrader: find Soultrader (or cast it from hand) with the
 *  mana we have or the fast mana Razaketh finds, then the drain with its Treasures. */
function razakethFindsSoultrader(game: WitherbloomGame): WinPlan | null {
  if (
    !isOut(game, RAZAKETH) ||
    !isOut(game, WITHERBLOOM) ||
    !isInHand(game, SPROUT_SWARM) ||
    !isRoundSelfPaying(game, SPROUT_SWARM)
  )
    return null;
  const fastMana = game.canPay(C.get(WARREN_SOULTRADER).cost)
    ? []
    : SOULTRADER_FAST_MANA;
  const toSearchFor = [WARREN_SOULTRADER, ...fastMana].filter(
    (name) => !isInHand(game, name),
  );
  if (!toSearchFor.every((name) => isInLibrary(game, name))) return null;
  const searchLife = toSearchFor.length * LIFE_A_RAZAKETH_SEARCH_COSTS;
  const found = drainToCast(game, searchLife, true);
  if (!found) return null;
  return {
    line: 'razaketh',
    drain: found.drain,
    castDuringWin: [...fastMana, WARREN_SOULTRADER, found.drain],
    lifeCost: found.lifeCost,
  };
}

/** The rituals that pay for the first Corpse Dance cast from hand in the Broodlord loop. */
const LOOP_RITUALS = [CULLING_THE_WEAK, 'Dark Ritual', 'Cabal Ritual'];
/** The creatures the Broodlord loop needs out: Witherbloom, Broodlord and two more (affinity makes Saw in Half and
 *  Corpse Dance cost {B}, which the convoke of Broodlord's copies pays). */
const CREATURES_FOR_THE_BROODLORD_LOOP = 4;
/** The life the loop spends before Sephiroth makes it neutral (Soultrader's Treasures). */
const LIFE_FOR_THE_BROODLORD_LOOP = 5;

/** Saw in Half ready for Broodlord: exiled by it (convoke pays the {B}), in hand and paid for, or, while a search is
 *  still to come (Broodlord's own), in the library. */
function isSawInHalfReady(
  game: WitherbloomGame,
  searchToCome: boolean,
): boolean {
  if (game.playableExile.some((entry) => entry.card.name === SAW_IN_HALF))
    return true;
  const inHand = game.hand.find((card) => card.name === SAW_IN_HALF);
  if (inHand && game.canPay(game.effectiveCost(inHand), true)) return true;
  return searchToCome && isInLibrary(game, SAW_IN_HALF);
}

/**
 * The primer's Broodlord loop (line 5): Saw in Half on Hoarding Broodlord makes two copies, each search finds a piece
 * (Corpse Dance, a ritual, Entomb for Soultrader), Corpse Dance with buyback returns Broodlord for another search, and
 * once Soultrader turns Broodlord into a Treasure each round, every card can be found: the drain ends it.
 * `broodlordMayEnter`: Broodlord is not out yet; would it win as it enters (what Chord of Calling should find)?
 * `sawMayBeFound`: a search to come may find Saw in Half (Broodlord's own as it enters).
 */
export function broodlordLoop(
  game: WitherbloomGame,
  options: { broodlordMayEnter?: boolean; sawMayBeFound?: boolean } = {},
): WinPlan | null {
  const { broodlordMayEnter = false, sawMayBeFound = false } = options;
  if (!isOut(game, WITHERBLOOM) || game.myLife < LIFE_FOR_THE_BROODLORD_LOOP)
    return null;
  if (game.isGraveyardReplacedByExile()) return null;
  const broodlordOut = isOut(game, HOARDING_BROODLORD);
  if (!broodlordOut && !broodlordMayEnter) return null;
  const creatures = game.creatures().length + (broodlordOut ? 0 : 1);
  if (creatures < CREATURES_FOR_THE_BROODLORD_LOOP) return null;
  if (!isSawInHalfReady(game, sawMayBeFound || !broodlordOut)) return null;
  if (!isStillReachable(game, CORPSE_DANCE)) return null;
  if (!LOOP_RITUALS.some((name) => isStillReachable(game, name))) return null;
  const soultraderReady =
    isOut(game, WARREN_SOULTRADER) ||
    isFound(game, WARREN_SOULTRADER) ||
    (isInLibrary(game, WARREN_SOULTRADER) && isStillReachable(game, ENTOMB));
  if (!soultraderReady) return null;
  const drain = [SEPHIROTH, MARIONETTE_APPRENTICE].find((name) =>
    isStillReachable(game, name),
  );
  if (!drain) return null;
  return {
    line: 'broodlord',
    drain,
    castDuringWin: [SAW_IN_HALF, CORPSE_DANCE],
    lifeCost: 0,
  };
}

/** The win we can play now, or null: a line of Soultrader, the Broodlord loop, or a line of spells (spell-lines.ts).
 *  While cards going to our graveyard are exiled (Yawgmoth's Will), only the lines of tokens and buyback work: the
 *  dance, the Broodlord loop and the lines of spells need their cards back from the graveyard. */
export function winPlan(game: WitherbloomGame): WinPlan | null {
  return soultraderLine(game) ?? broodlordLoop(game) ?? spellLine(game);
}

/** A line of Soultrader and a drain (found by Razaketh with Witherbloom's Saprolings when Soultrader is not out). */
function soultraderLine(game: WitherbloomGame): WinPlan | null {
  if (!isOut(game, WARREN_SOULTRADER)) return razakethFindsSoultrader(game);
  const drainOut = drainOnBattlefield(game);
  if (drainOut) {
    const line = lineWithPiecesOut(game);
    return line
      ? { line, drain: drainOut, castDuringWin: [], lifeCost: 0 }
      : null;
  }
  const engine = treasureEngine(game);
  if (!engine) return null;
  const found = drainToCast(game, 0, isOut(game, RAZAKETH));
  if (!found) return null;
  return {
    line: found.usesRazaketh ? 'razaketh' : engine,
    drain: found.drain,
    castDuringWin: [found.drain],
    lifeCost: found.lifeCost,
  };
}

/** The line that wins now, or null. */
export function winningLine(game: WitherbloomGame): LoopLine | null {
  return winPlan(game)?.line ?? null;
}

/** The cards the best line still needs (by name, most useful first): what a search should find. */
export function missingLoopPieces(game: WitherbloomGame): string[] {
  // a drain out (Sephiroth, or Marionette Apprentice with the life for it) is the drain piece; else Sephiroth
  const drain = drainOnBattlefield(game) ? [] : [SEPHIROTH];
  const line = (name: string, cardNames: string[]): ComboLine => ({
    name,
    pieces: cardNames.map((cardName) => ({ name: cardName })),
  });
  const lines = [
    line('Chatterfang', [WARREN_SOULTRADER, ...drain, CHATTERFANG]),
    line('Sprout Swarm', [
      WARREN_SOULTRADER,
      ...drain,
      WITHERBLOOM,
      SPROUT_SWARM,
    ]),
  ];
  // the dance needs the creatures it sacrifices back in the graveyard (Yawgmoth's Will exiles them)
  if (!game.isGraveyardReplacedByExile())
    lines.push(
      line('Corpse Dance', [
        WARREN_SOULTRADER,
        ...drain,
        WITHERBLOOM,
        CORPSE_DANCE,
      ]),
    );
  const closest = linesByFewestMissing(game, lines)[0];
  return closest ? closest.missing.map((piece) => piece.name) : [];
}

/** The first card the best line still needs that is in our graveyard (lost there), or null. */
export function lostLoopPiece(game: WitherbloomGame): C.CardDef | null {
  for (const name of missingLoopPieces(game)) {
    const card = game.graveyard.find((candidate) => candidate.name === name);
    if (card) return card;
  }
  return null;
}

/** The lines of spells (spell-lines.ts): Witherbloom makes their spells cheap; the rest is found during the line. */
const SPELL_LINES: LoopLine[] = ['entomb', 'dirge', 'tutor'];

/** The permanents the win needs (removal answers them; a counterspell meets those cast this turn). */
function winPieceNames(game: WitherbloomGame, plan: WinPlan): string[] {
  if (plan.line === 'broodlord') return [HOARDING_BROODLORD, WITHERBLOOM];
  if (SPELL_LINES.includes(plan.line)) return [WITHERBLOOM];
  return [
    WARREN_SOULTRADER,
    plan.drain,
    ...(isOut(game, CHATTERFANG) ? [CHATTERFANG] : [WITHERBLOOM]),
    ...(plan.line === 'razaketh' ? [RAZAKETH] : []),
  ];
}

function winMessage(plan: WinPlan): string {
  if (plan.line === 'broodlord')
    return `the broodlord loop: ${SAW_IN_HALF} on ${HOARDING_BROODLORD}, ${CORPSE_DANCE} returns it for a search each round, ${plan.drain} drains the table`;
  const cast = plan.castDuringWin.length
    ? ` (cast during it: ${plan.castDuringWin.join(', ')})`
    : '';
  if (SPELL_LINES.includes(plan.line))
    return `the ${plan.line} line: ${WITHERBLOOM} makes each spell cost {B}, ${WARREN_SOULTRADER} and ${plan.drain} are found and drain the table${cast}`;
  return `the ${plan.line} loop: ${WARREN_SOULTRADER} makes a Treasure for each sacrifice, ${plan.drain} drains the table${cast}`;
}

/** Plays the win: the opponents lose all their life. False when there is no win now. */
export function goForTheWin(game: WitherbloomGame): boolean {
  // the planner's look-ahead games skip it: the real game tries it first (the top score)
  const plan = game.inRollout ? null : winPlan(game);
  if (plan === null) return false;
  game.wonWithLoop = true;
  game.loopLine = plan.line;
  const pieces = winPieceNames(game, plan);
  game.declareWin({
    spells: plan.castDuringWin,
    perms: pieces,
    abilities: pieces.slice(0, 1),
  });
  game.sayHighlight(winMessage(plan));
  game.loseLife(plan.lifeCost);
  game.withCardDealingDamage(WARREN_SOULTRADER, () => {
    for (let i = 0; i < game.life.length; i++)
      if (game.isOpponentAlive(i)) game.damageOpponent(i, game.life[i]);
  });
  return game.hasWon();
}
