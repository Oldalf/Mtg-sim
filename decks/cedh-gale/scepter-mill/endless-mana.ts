/**
 * The Scepter loop without a finisher in hand. Nonland permanents that make three or more mana leave one over each
 * round: we fill our pool, then dig for Brain Freeze (or Thassa's Oracle and its exiler) with everything we have. The
 * One Ring draws more each round, as Dramatic Reversal untaps it; Faerie Mastermind draws for its mana; tutors and draw
 * spells are cast as usual (the planner sees the mana in the pool). The others answer this loop as they answer the
 * mill: once, when it is declared.
 */
import { COPY_EXILED_CARD } from '../../../engine/card-rules/isochron-scepter';
import { Cost } from '../../../engine/cards/cards';
import { Candidate, Permanent } from '../../../engine/game/game-types';
import { COMBO_SCORE } from '../../../engine/game/oracle-combo-deck';
import { FINDERS } from '../oracle-algorithm/finding-cards';
import { DRAW_SPELLS } from '../shared/cards';
import type { GaleScepterMillGame } from './game';
import {
  canLoopWinNow,
  castScepterForTheLoop,
  ColouredMana,
  hasScepterAndReversal,
  isLoopStopped,
  manaInPool,
  nonlandManaMade,
  scepterWithReversal,
  tapNonlandSources,
} from './scepter-loop';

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
const LEAST_MANA_A_ROUND = 3;
const ROUNDS_TO_FILL_THE_POOL = 60;
const POOL_FOR_DIGGING: ColouredMana = { blue: 25, black: 20 };
/** Before any other play, after the wins. */
const DRAW_WITH_THE_LOOP_SCORE = COMBO_SCORE - 1;
/** After the tutors, before Gale. */
const DRAW_WITH_THE_RING_SCORE = 80;

const hasDigger = (game: GaleScepterMillGame): boolean =>
  game.hand.some((card) => DIGGERS.includes(card.name)) ||
  game.isOnBattlefield(THE_ONE_RING) ||
  game.isOnBattlefield(FAERIE_MASTERMIND);

export function endlessManaCandidates(game: GaleScepterMillGame): Candidate[] {
  if (game.scepterLoop === 'stands') return digCandidates(game);
  if (
    !hasScepterAndReversal(game) ||
    nonlandManaMade(game) < LEAST_MANA_A_ROUND ||
    !hasDigger(game) ||
    !game.isWinAllowedNow() ||
    canLoopWinNow(game) ||
    !doesPoolGrow(game)
  )
    return [];
  return [
    {
      score: COMBO_SCORE + 1,
      cost: new Cost(0),
      isInstantOrSorcery: false,
      isPaidInItsAction: true,
      winsTheGame: true,
      action: () => fillThePool(game),
    },
  ];
}

/** Does the loop leave us a full pool, tried on a copy of the game? */
function doesPoolGrow(game: GaleScepterMillGame): boolean {
  const copy = game.clone();
  copy.verbose = false;
  copy.inRollout = true;
  return fillThePool(copy) && manaInPool(copy) >= ROUNDS_TO_FILL_THE_POOL / 2;
}

function fillThePool(game: GaleScepterMillGame): boolean {
  if (!scepterWithReversal(game) && !castScepterForTheLoop(game)) return false;
  const scepter = scepterWithReversal(game);
  if (!scepter) return true; // (cast, answered)
  if (scepter.tapped) return false;
  if (isLoopStopped(game, scepter)) return true;
  for (let round = 0; round < ROUNDS_TO_FILL_THE_POOL; round++)
    if (!playRound(game, scepter)) return false;
  return true;
}

/** One round: every nonland source tapped, then the Scepter untaps them all. */
function playRound(game: GaleScepterMillGame, scepter: Permanent): boolean {
  tapNonlandSources(game, POOL_FOR_DIGGING);
  return game.activateAbility(scepter, COPY_EXILED_CARD) && !scepter.tapped;
}

/** The endless mana is there: The One Ring draws and is untapped by a round, Faerie Mastermind draws for four mana. */
function digCandidates(game: GaleScepterMillGame): Candidate[] {
  const scepter = scepterWithReversal(game);
  const candidates: Candidate[] = [];
  const play = { score: DRAW_WITH_THE_LOOP_SCORE, isInstantOrSorcery: false };
  const ring = ringThatMayDraw(game);
  if (ring && scepter && !scepter.tapped)
    candidates.push({
      ...play,
      cost: new Cost(0),
      action: () =>
        game.activateAbility(ring, 'draw') && playRound(game, scepter),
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

/** The One Ring, untapped, while its next draw leaves a card in our library. */
function ringThatMayDraw(game: GaleScepterMillGame): Permanent | undefined {
  const ring = game.findPermanent(THE_ONE_RING);
  const cardsDrawn = (ring?.otherCounters ?? 0) + 1;
  return ring && !ring.tapped && game.library.length > cardsDrawn
    ? ring
    : undefined;
}

/** Any turn: The One Ring draws once. */
export function drawWithTheRingCandidates(
  game: GaleScepterMillGame,
): Candidate[] {
  const ring = ringThatMayDraw(game);
  if (!ring || game.scepterLoop === 'stands' || game.isTutoredCardOnTop())
    return [];
  return [
    {
      score: DRAW_WITH_THE_RING_SCORE,
      cost: new Cost(0),
      isInstantOrSorcery: false,
      action: () => game.activateAbility(ring, 'draw'),
    },
  ];
}
