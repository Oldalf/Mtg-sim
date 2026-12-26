/**
 * The loop that mills the table (rock-rounds.ts): round after round until enough spells were cast, then Brain Freeze,
 * from hand, through Gale, or found by a tutor the loop pays for. Its storm copies do the milling, so a counterspell on
 * Brain Freeze itself is too late.
 *
 * The loop is played on a copy of the game first; it is played for real only when the copy wins. The others may counter
 * Banishing Knack as it is cast, and answer the loop once: a counterspell on the artifact or removal on the creature.
 */
import { CardDef, Cost } from '../../../engine/cards/cards';
import { Candidate } from '../../../engine/game/game-types';
import {
  BRAIN_FREEZE,
  COMBO_SCORE,
} from '../../../engine/game/oracle-combo-deck';
import { HULLBREAKER_HORROR, RETURN_SPELLS, VALLEY_FLOODCALLER } from './cards';
import { cardInHand, castInstantAtHand, isInstantAtHand } from './gale-casts';
import type { GaleFloodcallerMillGame } from './game';
import {
  ColouredMana,
  floodcallerWithKnack,
  loopRocksAtHand,
  makeColouredMana,
  makesBlue,
  manaInPool,
  playRound,
  RockLoop,
} from './rock-rounds';

const MILL_PER_COPY = 3;
/** A few copies more than the libraries need. */
const SPARE_MILL_COPIES = 4;
/** Rounds beyond the storm we need, to make the mana for the tutor and Brain Freeze. */
const MOST_EXTRA_ROUNDS = 24;
/** After this many rounds a loop shows whether it gains mana. */
const ROUNDS_TO_JUDGE_THE_MANA = 6;
/** For the finisher: Muddle the Mixture's {1}{U}{U} and Brain Freeze's {1}{U}. */
const MANA_FOR_FINISHER: ColouredMana = { blue: 3, black: 2 };
const TRANSMUTE_COST = new Cost(1, 2);
const MUDDLE_THE_MIXTURE = 'Muddle the Mixture';
/** Tutors that put Brain Freeze into our hand. */
const TUTORS_FOR_BRAIN_FREEZE = [
  'Demonic Tutor',
  'Spellseeker',
  MUDDLE_THE_MIXTURE,
  'Grim Tutor',
  'Solve the Equation',
];

/** The tutor in hand that finds Brain Freeze in our library, or undefined. */
export function tutorForBrainFreeze(
  game: GaleFloodcallerMillGame,
): CardDef | undefined {
  if (!game.library.some((card) => card.name === BRAIN_FREEZE))
    return undefined;
  return TUTORS_FOR_BRAIN_FREEZE.map((name) => cardInHand(game, name)).find(
    (card) => card !== undefined,
  );
}

const hasFinisher = (game: GaleFloodcallerMillGame): boolean =>
  isInstantAtHand(game, BRAIN_FREEZE) || !!tutorForBrainFreeze(game);

const canFloodcallerStart = (game: GaleFloodcallerMillGame): boolean =>
  !!floodcallerWithKnack(game) ||
  (game.battlefield.some(
    (permanent) =>
      permanent.card.name === VALLEY_FLOODCALLER && !permanent.sick,
  ) &&
    RETURN_SPELLS.some((name) => isInstantAtHand(game, name)));

/** Every loop our cards allow now; whether it has the mana is tried on a copy. */
export function possibleLoops(game: GaleFloodcallerMillGame): RockLoop[] {
  const rocks = loopRocksAtHand(game);
  const loops: RockLoop[] = [];
  if (game.isOnBattlefield(HULLBREAKER_HORROR) && rocks.length >= 2) {
    // (the best two, and the two that cost nothing)
    loops.push({ creature: HULLBREAKER_HORROR, rocks: rocks.slice(0, 2) });
    if (rocks.length > 2)
      loops.push({ creature: HULLBREAKER_HORROR, rocks: rocks.slice(-2) });
  }
  if (canFloodcallerStart(game))
    for (const rock of rocks)
      loops.push({ creature: VALLEY_FLOODCALLER, rocks: [rock] });
  return loops;
}

/** A copy of the game to try a loop on. */
export function copyToTryOn(
  game: GaleFloodcallerMillGame,
): GaleFloodcallerMillGame {
  const copy = game.clone();
  copy.verbose = false;
  copy.inRollout = true;
  return copy;
}

export function millLoopCandidates(game: GaleFloodcallerMillGame): Candidate[] {
  if (
    !hasFinisher(game) ||
    !game.isWinAllowedNow() ||
    !possibleLoops(game).length
  )
    return [];
  return [
    {
      score: COMBO_SCORE + 2,
      cost: new Cost(0),
      isInstantOrSorcery: false,
      isPaidInItsAction: true,
      winsTheGame: true,
      action: () => {
        const winner = loopThatWins(game);
        return (
          winner !== null && playMillLoop(game, winner.loop, winner.blueLands)
        );
      },
    },
  ];
}

/** Does a loop win now, tried on a copy of the game? */
export const canLoopWinNow = (game: GaleFloodcallerMillGame): boolean =>
  hasFinisher(game) && loopThatWins(game) !== null;

/** The first loop that wins on a copy, and how many blue lands it keeps untapped for Brain Freeze. */
function loopThatWins(
  game: GaleFloodcallerMillGame,
): { loop: RockLoop; blueLands: number } | null {
  for (const loop of possibleLoops(game))
    for (const blueLands of [0, 1]) {
      const copy = copyToTryOn(game);
      if (playMillLoop(copy, loop, blueLands) && copy.hasWon())
        return { loop, blueLands };
    }
  return null;
}

/** Runs the loop and mills the table. True when we started it (it may have been answered). */
function playMillLoop(
  game: GaleFloodcallerMillGame,
  loop: RockLoop,
  blueLandsKept: number,
): boolean {
  const lands = game.battlefield
    .filter(
      (permanent) =>
        !permanent.tapped &&
        permanent.land !== null &&
        makesBlue(game, permanent),
    )
    .slice(0, blueLandsKept);
  for (const land of lands) land.tapped = true;
  game.loopBeingPlayed = loop;
  try {
    const start = startLoop(game, loop);
    if (start !== 'runs') return start === 'answered';
    if (!runRounds(game, loop)) return false;
  } finally {
    game.loopBeingPlayed = null;
    for (const land of lands) land.tapped = false;
  }
  return millTheTable(game);
}

/** Casts Banishing Knack when the loop needs it still; then the others may answer the loop. */
export function startLoop(
  game: GaleFloodcallerMillGame,
  loop: RockLoop,
): 'runs' | 'answered' | 'not started' {
  if (loop.creature === VALLEY_FLOODCALLER && !floodcallerWithKnack(game)) {
    const spell = RETURN_SPELLS.find((name) => isInstantAtHand(game, name));
    const isCast =
      !!spell &&
      game.castAsTheStartOfOurWin(() => castInstantAtHand(game, spell));
    if (!isCast) return 'not started';
    if (!floodcallerWithKnack(game)) return 'answered';
  }
  return isLoopStopped(game, loop) ? 'answered' : 'runs';
}

/** The real game: the others may stop the loop now (once: when it stands it goes on all turn). */
function isLoopStopped(game: GaleFloodcallerMillGame, loop: RockLoop): boolean {
  if (game.loopThisTurn === 'stands') return false;
  if (game.inRollout) {
    game.loopThisTurn = 'stands';
    return false;
  }
  game.winCommittedOnTurn = game.turn;
  game.loopThisTurn = 'declared';
  const isStopped = game.podAnswersWin();
  game.loopThisTurn = isStopped ? 'none' : 'stands';
  return isStopped;
}

/** Round after round until enough spells were cast and the finisher can be paid. */
function runRounds(game: GaleFloodcallerMillGame, loop: RockLoop): boolean {
  const copiesNeeded = game.opponentLibrarySizes.reduce(
    (total, size, slot) =>
      total +
      (game.isOpponentAlive(slot) ? Math.ceil(size / MILL_PER_COPY) : 0),
    SPARE_MILL_COPIES,
  );
  const manaAtStart = game.openMana() + manaInPool(game);
  for (let round = 0; round < copiesNeeded + MOST_EXTRA_ROUNDS; round++) {
    if (game.spellsCast >= copiesNeeded) {
      if (canPayForFinisher(game)) return true;
      if (makeColouredMana(game, loop, MANA_FOR_FINISHER)) continue;
    }
    if (
      round === ROUNDS_TO_JUDGE_THE_MANA &&
      game.openMana() + manaInPool(game) <= manaAtStart &&
      !canPayForFinisher(game)
    )
      return false;
    if (!playRound(game, loop, MANA_FOR_FINISHER)) return false;
  }
  return false;
}

function canPayForFinisher(game: GaleFloodcallerMillGame): boolean {
  const brainFreeze = cardInHand(game, BRAIN_FREEZE);
  if (brainFreeze) return game.canPay(game.effectiveCost(brainFreeze), true);
  if (isInstantAtHand(game, BRAIN_FREEZE)) return true; // (through Gale: its mana was checked)
  const tutor = tutorForBrainFreeze(game);
  if (!tutor) return false;
  const inLibrary = game.library.find((card) => card.name === BRAIN_FREEZE)!;
  const tutorCost =
    tutor.name === MUDDLE_THE_MIXTURE
      ? TRANSMUTE_COST
      : game.effectiveCost(tutor);
  return game.canPay(
    tutorCost.plus(game.effectiveCost(inLibrary)),
    tutor.isInstantOrSorcery,
  );
}

function castTutorForBrainFreeze(game: GaleFloodcallerMillGame): void {
  const tutor = tutorForBrainFreeze(game);
  if (!tutor) return;
  game.isLookingForBrainFreeze = true;
  try {
    if (tutor.name === MUDDLE_THE_MIXTURE) game.transmute(tutor);
    else if (tutor.isInstantOrSorcery) game.castInstantOrSorcery(tutor);
    else game.castPermanent(tutor);
  } finally {
    game.isLookingForBrainFreeze = false;
  }
}

function millTheTable(game: GaleFloodcallerMillGame): boolean {
  if (!isInstantAtHand(game, BRAIN_FREEZE)) castTutorForBrainFreeze(game);
  if (!isInstantAtHand(game, BRAIN_FREEZE)) return true; // (the tutor was countered)
  if (!castInstantAtHand(game, BRAIN_FREEZE)) return false;
  if (game.countOpponentsAlive() === 0) game.hasMilledOpponentsOut = true;
  return true;
}
