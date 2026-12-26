/**
 * A loop without a finisher in hand. An artifact that gains mana each round fills our pool, then we dig for Brain Freeze
 * (or Thassa's Oracle and its exiler) with everything we have. Valley Floodcaller also returns The One Ring: cast again
 * for {4} it draws a card each time; Faerie Mastermind draws for its mana; tutors and draw spells are cast as usual (the
 * planner sees the mana in the pool). The others answer this loop as they answer the mill: once, when it is declared.
 */
import { Cost } from '../../../engine/cards/cards';
import { Candidate, Permanent } from '../../../engine/game/game-types';
import {
  BRAIN_FREEZE,
  COMBO_SCORE,
} from '../../../engine/game/oracle-combo-deck';
import { FINDERS } from '../oracle-algorithm/finding-cards';
import { DRAW_SPELLS } from '../shared/cards';
import { cardInHand } from '../shared/mill-loops/gale-casts';
import type { GaleFloodcallerMillGame } from './game';
import {
  canLoopWinNow,
  copyToTryOn,
  possibleLoops,
  startLoop,
} from '../shared/mill-loops/mill-loop';
import {
  ColouredMana,
  floodcallerWithKnack,
  makeColouredMana,
  manaInPool,
  playRound,
  recastWithFloodcaller,
  RockLoop,
} from '../shared/mill-loops/rock-rounds';

const THE_ONE_RING = 'The One Ring';
const FAERIE_MASTERMIND = 'Faerie Mastermind';
/** Each of these may find the finisher once the mana is endless. */
const DIGGERS = [
  ...DRAW_SPELLS,
  ...FINDERS,
  THE_ONE_RING,
  FAERIE_MASTERMIND,
  'Timetwister',
  'Windfall',
  'Necropotence',
];
const ROUNDS_TO_FILL_THE_POOL = 90;
const LEAST_MANA_IN_A_FULL_POOL = 30;
const POOL_FOR_DIGGING: ColouredMana = { blue: 16, black: 10 };
const COLOURS_TO_DIG_WITH = Cost.parse('{U}{U}');
/** Before any other play, after the wins. */
const DRAW_WITH_THE_LOOP_SCORE = COMBO_SCORE - 1;
/** After the tutors, before Gale. */
const DRAW_WITH_THE_RING_SCORE = 80;

const hasDigger = (game: GaleFloodcallerMillGame): boolean =>
  game.hand.some((card) => DIGGERS.includes(card.name)) ||
  game.isOnBattlefield(THE_ONE_RING) ||
  game.isOnBattlefield(FAERIE_MASTERMIND);

export function endlessManaCandidates(
  game: GaleFloodcallerMillGame,
): Candidate[] {
  if (game.isPoolFull)
    return manaInPool(game) < LEAST_MANA_IN_A_FULL_POOL
      ? refillCandidates(game)
      : digCandidates(game);
  if (
    !hasDigger(game) ||
    !game.isWinAllowedNow() ||
    !possibleLoops(game).length ||
    canLoopWinNow(game)
  )
    return [];
  const loop = loopThatFillsThePool(game);
  if (!loop) return [];
  return [
    {
      score: COMBO_SCORE + 1,
      cost: new Cost(0),
      isInstantOrSorcery: false,
      isPaidInItsAction: true,
      winsTheGame: true,
      action: () => fillThePool(game, loop),
    },
  ];
}

/** The first loop that leaves us a full pool on a copy of the game, or undefined. */
const loopThatFillsThePool = (
  game: GaleFloodcallerMillGame,
): RockLoop | undefined =>
  possibleLoops(game).find((loop) => {
    const copy = copyToTryOn(game);
    return fillThePool(copy, loop) && copy.isPoolFull;
  });

/** True when we started the loop (it may have been answered). */
function fillThePool(game: GaleFloodcallerMillGame, loop: RockLoop): boolean {
  game.loopBeingPlayed = loop;
  try {
    const start = startLoop(game, loop);
    if (start !== 'runs') return start === 'answered';
    const manaAtStart = manaInPool(game);
    for (let round = 1; round <= ROUNDS_TO_FILL_THE_POOL; round++) {
      if (!playRound(game, loop, POOL_FOR_DIGGING)) return false;
      if (round === 6 && manaInPool(game) <= manaAtStart) return false;
    }
    while (makeColouredMana(game, loop, POOL_FOR_DIGGING));
  } finally {
    game.loopBeingPlayed = null;
  }
  // (colourless mana alone casts none of our spells, but it does cast The One Ring)
  const isManaUseful =
    game.canPay(COLOURS_TO_DIG_WITH, true) ||
    ringThatMayDraw(game) !== undefined ||
    !!cardInHand(game, THE_ONE_RING);
  game.isPoolFull =
    isManaUseful && manaInPool(game) >= LEAST_MANA_IN_A_FULL_POOL;
  return true;
}

/** The loop stands, so it goes on: the pool is filled again before we dig further. */
function refillCandidates(game: GaleFloodcallerMillGame): Candidate[] {
  const loop = loopThatFillsThePool(game);
  if (!loop) return digCandidates(game);
  return [
    {
      score: DRAW_WITH_THE_LOOP_SCORE,
      cost: new Cost(0),
      isInstantOrSorcery: false,
      isPaidInItsAction: true,
      action: () => fillThePool(game, loop),
    },
  ];
}

function digCandidates(game: GaleFloodcallerMillGame): Candidate[] {
  const candidates: Candidate[] = [];
  const play = { score: DRAW_WITH_THE_LOOP_SCORE, isInstantOrSorcery: false };
  const canRecastTheRing =
    game.isOnBattlefield(THE_ONE_RING) && !!floodcallerWithKnack(game);
  if (ringThatMayDraw(game) || canRecastTheRing)
    candidates.push({
      ...play,
      cost: new Cost(0),
      action: () => digWithTheRing(game),
    });
  const mastermind = game.findPermanent(FAERIE_MASTERMIND);
  if (mastermind && game.library.length > 1)
    candidates.push({
      ...play,
      cost: Cost.parse('{3}{U}'),
      isPaidInItsAction: true,
      action: () => game.activateAbility(mastermind, 'each player draws'),
    });
  return candidates;
}

/** The One Ring draws, is returned and cast again, until Brain Freeze comes or the pool runs low. */
function digWithTheRing(game: GaleFloodcallerMillGame): boolean {
  let hasDrawn = false;
  while (
    !cardInHand(game, BRAIN_FREEZE) &&
    manaInPool(game) >= LEAST_MANA_IN_A_FULL_POOL
  ) {
    const isTapped = game.findPermanent(THE_ONE_RING)?.tapped;
    if (
      isTapped &&
      !recastWithFloodcaller(game, THE_ONE_RING, POOL_FOR_DIGGING)
    )
      break;
    const ring = ringThatMayDraw(game);
    if (!ring || !game.activateAbility(ring, 'draw')) break;
    hasDrawn = true;
  }
  return hasDrawn;
}

/** The One Ring, untapped, while its next draw leaves a card in our library. */
function ringThatMayDraw(game: GaleFloodcallerMillGame): Permanent | undefined {
  const ring = game.findPermanent(THE_ONE_RING);
  const cardsDrawn = (ring?.otherCounters ?? 0) + 1;
  return ring && !ring.tapped && game.library.length > cardsDrawn
    ? ring
    : undefined;
}

/** Any turn: The One Ring draws once. */
export function drawWithTheRingCandidates(
  game: GaleFloodcallerMillGame,
): Candidate[] {
  const ring = ringThatMayDraw(game);
  if (!ring || game.isPoolFull || game.isTutoredCardOnTop()) return [];
  return [
    {
      score: DRAW_WITH_THE_RING_SCORE,
      cost: new Cost(0),
      isInstantOrSorcery: false,
      action: () => game.activateAbility(ring, 'draw'),
    },
  ];
}
