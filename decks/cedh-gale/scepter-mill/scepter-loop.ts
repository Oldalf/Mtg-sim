/**
 * The Scepter loop. Isochron Scepter exiles Dramatic Reversal; {2} from nonland permanents then untaps them and the
 * Scepter, so every round is one more spell cast (and mana, when they make three or more). Once enough spells were cast
 * Brain Freeze, from hand or found by a tutor the loop pays for, mills every opponent out: its storm copies do that, so
 * a counterspell on Brain Freeze itself is too late.
 *
 * With a mana to spare each round the loop also makes endless mana, to dig for a finisher (endless-mana.ts).
 *
 * The loop is played on a copy of the game first; it is played for real only when the copy wins. The others answer it
 * once, at the first copy of Dramatic Reversal: a counterspell on the copy, or removal on the Scepter.
 */
import { CardDef, Cost } from '../../../engine/cards/cards';
import {
  COPY_EXILED_CARD,
  DRAMATIC_REVERSAL,
  ISOCHRON_SCEPTER,
} from '../../../engine/card-rules/isochron-scepter';
import { Candidate, Permanent } from '../../../engine/game/game-types';
import * as Facts from '../../../engine/cards/card-facts';
import {
  BRAIN_FREEZE,
  COMBO_SCORE,
} from '../../../engine/game/oracle-combo-deck';
import type { GaleScepterMillGame } from './game';

const MILL_PER_COPY = 3;
/** A few copies more than the libraries need. */
const SPARE_MILL_COPIES = 4;
/** Rounds beyond the storm we need, to make the mana for the tutor and Brain Freeze. */
const MOST_EXTRA_ROUNDS = 12;
/** The blue and black mana the pool should hold; what comes after that is of any type. */
export interface ColouredMana {
  blue: number;
  black: number;
}
/** For the finisher: Muddle the Mixture's {1}{U}{U} and Brain Freeze's {1}{U}. */
const MANA_FOR_FINISHER: ColouredMana = { blue: 3, black: 2 };
const TRANSMUTE_COST = new Cost(1, 2);
const MUDDLE_THE_MIXTURE = 'Muddle the Mixture';
/** Tutors that put Brain Freeze into our hand. */
export const TUTORS_FOR_BRAIN_FREEZE = [
  'Demonic Tutor',
  'Spellseeker',
  MUDDLE_THE_MIXTURE,
  'Grim Tutor',
  'Solve the Equation',
];
/** The Scepter with Reversal in hand comes down a turn ahead: after the tutors, before Gale. */
const SCEPTER_A_TURN_AHEAD_SCORE = 75;

const cardInHand = (game: GaleScepterMillGame, name: string) =>
  game.hand.find((card) => card.name === name);

/** Our Scepter with Dramatic Reversal exiled, or undefined. */
export const scepterWithReversal = (
  game: GaleScepterMillGame,
): Permanent | undefined =>
  game.battlefield.find(
    (permanent) =>
      permanent.card.name === ISOCHRON_SCEPTER &&
      permanent.cardsExiledWithIt?.[0]?.name === DRAMATIC_REVERSAL,
  );

/** The tutor in hand that finds Brain Freeze in our library, or undefined. */
export function tutorForBrainFreeze(
  game: GaleScepterMillGame,
): CardDef | undefined {
  if (!game.library.some((card) => card.name === BRAIN_FREEZE))
    return undefined;
  return TUTORS_FOR_BRAIN_FREEZE.map((name) => cardInHand(game, name)).find(
    (card) => card !== undefined,
  );
}

const hasFinisher = (game: GaleScepterMillGame): boolean =>
  !!cardInHand(game, BRAIN_FREEZE) || !!tutorForBrainFreeze(game);

/** Is the loop ready but for its mana: the Scepter with Reversal (out or in hand), and a finisher? */
const hasEveryCard = (game: GaleScepterMillGame): boolean =>
  hasFinisher(game) && hasScepterAndReversal(game);

/** The Scepter with Reversal: out, or both in hand. */
export const hasScepterAndReversal = (game: GaleScepterMillGame): boolean =>
  !!scepterWithReversal(game) ||
  (!!cardInHand(game, ISOCHRON_SCEPTER) &&
    !!cardInHand(game, DRAMATIC_REVERSAL));

export function scepterLoopCandidates(game: GaleScepterMillGame): Candidate[] {
  if (!hasEveryCard(game) || !game.isWinAllowedNow()) return [];
  const scepterInHand = scepterWithReversal(game)
    ? undefined
    : cardInHand(game, ISOCHRON_SCEPTER);
  return [
    {
      score: COMBO_SCORE + 2,
      cost: scepterInHand ? game.effectiveCost(scepterInHand) : new Cost(0),
      isInstantOrSorcery: false,
      isPaidInItsAction: true,
      winsTheGame: true,
      action: () => {
        const blueLandsKept = blueLandsToKeep(game);
        return blueLandsKept !== null && playLoop(game, blueLandsKept);
      },
    },
  ];
}

/** Does the loop win now, tried on a copy of the game? */
export const canLoopWinNow = (game: GaleScepterMillGame): boolean =>
  hasEveryCard(game) && blueLandsToKeep(game) !== null;

/** How many blue lands to keep untapped for Brain Freeze so that the loop wins on a copy, or null when it doesn't. */
function blueLandsToKeep(game: GaleScepterMillGame): number | null {
  for (const blueLandsKept of [0, 1]) {
    const copy = game.clone();
    copy.verbose = false;
    copy.inRollout = true;
    if (playLoop(copy, blueLandsKept) && copy.hasWon()) return blueLandsKept;
  }
  return null;
}

/** Casts the Scepter (when it isn't out), runs the loop and mills the table. True when we started it. */
function playLoop(game: GaleScepterMillGame, blueLandsKept: number): boolean {
  const lands = game.battlefield
    .filter(
      (permanent) =>
        !permanent.tapped &&
        permanent.land !== null &&
        makesColour(game, permanent, 'U'),
    )
    .slice(0, blueLandsKept);
  for (const land of lands) land.tapped = true;
  try {
    if (!scepterWithReversal(game) && !castScepterForTheLoop(game))
      return false;
    const scepter = scepterWithReversal(game);
    if (!scepter) return true; // (cast, answered)
    if (scepter.tapped) return false;
    if (isLoopStopped(game, scepter)) return true;
    if (!runRounds(game, scepter)) return false;
  } finally {
    for (const land of lands) land.tapped = false;
  }
  return millTheTable(game);
}

export function castScepterForTheLoop(game: GaleScepterMillGame): boolean {
  const scepter = cardInHand(game, ISOCHRON_SCEPTER);
  return (
    !!scepter && game.castAsTheStartOfOurWin(() => game.castPermanent(scepter))
  );
}

/** The real game: the others may stop the loop now (once: when it stands it goes on all turn). A stopped loop has spent
 *  the Scepter's activation. */
export function isLoopStopped(
  game: GaleScepterMillGame,
  scepter: Permanent,
): boolean {
  if (game.scepterLoop === 'stands') return false;
  if (game.inRollout) {
    game.scepterLoop = 'stands';
    return false;
  }
  game.winCommittedOnTurn = game.turn;
  game.scepterLoop = 'declared';
  const isStopped = game.podAnswersWin();
  game.scepterLoop = isStopped ? 'none' : 'stands';
  if (isStopped) scepter.tapped = true;
  return isStopped;
}

/** Round after round until enough spells were cast and the finisher can be paid. */
function runRounds(game: GaleScepterMillGame, scepter: Permanent): boolean {
  const librariesLeft = game.opponentLibrarySizes.reduce(
    (total, size, slot) =>
      total +
      (game.isOpponentAlive(slot) ? Math.ceil(size / MILL_PER_COPY) : 0),
    0,
  );
  const spellsNeeded = librariesLeft + SPARE_MILL_COPIES;
  const mostRounds = spellsNeeded + MOST_EXTRA_ROUNDS;
  for (let round = 0; round < mostRounds; round++) {
    tapNonlandSources(game, MANA_FOR_FINISHER);
    if (game.spellsCast >= spellsNeeded && canPayForFinisher(game)) return true;
    if (!game.activateAbility(scepter, COPY_EXILED_CARD)) return false;
    if (scepter.tapped) return false; // (the copy was not cast, or countered)
  }
  return false;
}

const makesColour = (
  game: GaleScepterMillGame,
  permanent: Permanent,
  colour: 'U' | 'B',
): boolean => {
  const kind = game.manaSourceKind(permanent) ?? '';
  return kind === 'A' || (kind.includes(colour) && /^[WUBRG/]+$/.test(kind));
};

/** Every nonland source that untaps (not Lotus Petal) is tapped into the pool: blue first, then black. The filter
 *  rocks (Dimir Signet) come last: they need a mana to feed them. */
export function tapNonlandSources(
  game: GaleScepterMillGame,
  wanted: ColouredMana,
): void {
  const isFilter = (permanent: Permanent) =>
    Facts.isFilterKind(game.manaSourceKind(permanent) ?? '');
  const sources = game.battlefield.filter(
    (permanent) =>
      !permanent.tapped &&
      permanent.land === null &&
      !game.isExpendableManaSource(permanent) &&
      game.manaSourceKind(permanent) !== null,
  );
  for (const source of sources.filter((other) => !isFilter(other)))
    game.tap(source, typeToTapFor(game, source, wanted));
  for (const source of sources.filter(isFilter))
    if (manaInPool(game) > 0) game.tap(source, 'N');
}

function typeToTapFor(
  game: GaleScepterMillGame,
  source: Permanent,
  wanted: ColouredMana,
): string {
  if (game.pool.U < wanted.blue && makesColour(game, source, 'U')) return 'U';
  if (game.pool.B < wanted.black && makesColour(game, source, 'B')) return 'B';
  return makesColour(game, source, 'U') ? 'U' : 'N';
}

export const manaInPool = (game: GaleScepterMillGame): number =>
  Object.values(game.pool).reduce((total, amount) => total + amount, 0);

/** The mana sources of the loop: what our nonland permanents make in one round, tapped or not. */
export function nonlandManaMade(game: GaleScepterMillGame): number {
  return game.battlefield
    .filter(
      (permanent) =>
        permanent.land === null && !game.isExpendableManaSource(permanent),
    )
    .reduce((total, permanent) => {
      const kind = game.manaSourceKind(permanent);
      if (kind === null) return total;
      const colourlessCount = /^C(\d+)$/.exec(kind);
      return total + (colourlessCount ? Number(colourlessCount[1]) : 1);
    }, 0);
}

function costOfTutor(game: GaleScepterMillGame, tutor: CardDef): Cost {
  return tutor.name === MUDDLE_THE_MIXTURE
    ? TRANSMUTE_COST
    : game.effectiveCost(tutor);
}

function canPayForFinisher(game: GaleScepterMillGame): boolean {
  const brainFreeze = cardInHand(game, BRAIN_FREEZE);
  if (brainFreeze) return game.canPay(game.effectiveCost(brainFreeze), true);
  const tutor = tutorForBrainFreeze(game);
  if (!tutor) return false;
  const inLibrary = game.library.find((card) => card.name === BRAIN_FREEZE)!;
  return game.canPay(
    costOfTutor(game, tutor).plus(game.effectiveCost(inLibrary)),
    tutor.isInstantOrSorcery,
  );
}

function castTutorForBrainFreeze(game: GaleScepterMillGame): void {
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

function millTheTable(game: GaleScepterMillGame): boolean {
  if (!cardInHand(game, BRAIN_FREEZE)) castTutorForBrainFreeze(game);
  const brainFreeze = cardInHand(game, BRAIN_FREEZE);
  if (!brainFreeze) return true; // (the tutor was countered)
  if (!game.castInstantOrSorcery(brainFreeze)) return false;
  if (game.countOpponentsAlive() === 0) game.hasMilledOpponentsOut = true;
  return true;
}

/** The Scepter comes down with Reversal as soon as it can: the loop then costs only its activation. */
export function scepterAheadCandidates(game: GaleScepterMillGame): Candidate[] {
  const scepter = cardInHand(game, ISOCHRON_SCEPTER);
  if (!scepter || !cardInHand(game, DRAMATIC_REVERSAL)) return [];
  return [
    {
      score: SCEPTER_A_TURN_AHEAD_SCORE,
      cost: game.effectiveCost(scepter),
      isInstantOrSorcery: false,
      action: () => game.castPermanent(scepter),
    },
  ];
}
