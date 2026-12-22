/** What the Scion reanimator does besides the shared win line: bin Griselbrand, bring it back, draw with it. */
import { CardDef, Cost } from '../../../engine/cards/cards';
import { drawWithGriselbrandAsOftenAsChosen } from '../../../engine/card-rules/black-creatures';
import { mayCastWithFlash } from '../../../engine/game/instant-speed';
import { Candidate } from '../../../engine/game/game-types';
import {
  ARCHON_OF_CRUELTY,
  EXHUME,
  GRAVEYARD_FILLERS,
  GRISELBRAND,
  LOOTING_FILLERS,
  PERSIST,
  REANIMATION_SPELL_NAMES,
} from './cards';
import type { GaleScionReanimatorGame } from './game';

/** Below the win line (100), above every shared hand candidate (a tutor for a missing piece is 85). */
const GRISELBRAND_DRAW_SCORE = 95;
const FILLER_SCORE = 88;
const CAREFUL_STUDY_WITH_GRISELBRAND_IN_HAND_SCORE = 90;
const CAREFUL_STUDY_SCORE = 60;
/** Reanimate costs 8 life for Griselbrand: keep enough to pay and still draw once. */
const LIFE_NEEDED_TO_REANIMATE = 16;
/** Per spell: permanent returns first, then the one that exiles it at the end step; Exhume last. */
const REANIMATION_SCORE: Record<string, number> = {
  Reanimate: 94,
  'Animate Dead': 92,
  Necromancy: 91,
  'Dread Return': 90,
  'Dance of the Dead': 88,
  [PERSIST]: 88,
  'Shallow Grave': 80,
  [EXHUME]: 85,
};
/** Exhume gives each opponent a creature: in a pod only when it is the one reanimation spell in hand. */
const EXHUME_IN_POD_SCORE = 40;

/** The candidates now; at the opponents' end step only what can be cast then (instants, and sorceries or Auras when
 *  Wizards of Thay or Valley Floodcaller give flash). */
export function buildReanimatorCandidates(
  game: GaleScionReanimatorGame,
  isOpponentsEndStep = false,
): Candidate[] {
  const isCastNow = (card: CardDef) =>
    !isOpponentsEndStep || mayCastWithFlash(game, card);
  return [
    ...griselbrandDrawCandidates(game),
    ...reanimationCandidates(game, isCastNow),
    ...fillerCandidates(game, isCastNow),
  ];
}

function castCandidate(
  game: GaleScionReanimatorGame,
  card: CardDef,
  score: number,
): Candidate {
  return {
    score,
    cost: game.effectiveCost(card),
    isInstantOrSorcery: card.isInstantOrSorcery,
    action: () =>
      card.isInstantOrSorcery
        ? game.castInstantOrSorcery(card)
        : game.castPermanent(card),
  };
}

function distinctInHand(
  game: GaleScionReanimatorGame,
  names: string[],
  isCastNow: (card: CardDef) => boolean,
): CardDef[] {
  return names
    .map((name) => game.hand.find((card) => card.name === name))
    .filter((card): card is CardDef => card !== undefined && isCastNow(card));
}

// ================================================================ Griselbrand's draw
function griselbrandDrawCandidates(game: GaleScionReanimatorGame): Candidate[] {
  const griselbrand = game.findPermanent(GRISELBRAND);
  if (!griselbrand || !game.isGriselbrandDrawWanted()) return [];
  return [
    {
      score: GRISELBRAND_DRAW_SCORE,
      cost: new Cost(),
      isInstantOrSorcery: true,
      isPaidInItsAction: true,
      action: () => drawWithGriselbrandAsOftenAsChosen(game, griselbrand) > 0,
    },
  ];
}

// ================================================================ the reanimation
function reanimationCandidates(
  game: GaleScionReanimatorGame,
  isCastNow: (card: CardDef) => boolean,
): Candidate[] {
  if (
    game.isOnBattlefield(GRISELBRAND) ||
    game.myLife < LIFE_NEEDED_TO_REANIMATE
  )
    return [];
  const isGriselbrandBinned = game.graveyard.some(
    (card) => card.name === GRISELBRAND,
  );
  const isArchonBinned = game.graveyard.some(
    (card) => card.name === ARCHON_OF_CRUELTY,
  );
  if (!isGriselbrandBinned && !isArchonBinned) return [];
  const spells = distinctInHand(game, REANIMATION_SPELL_NAMES, isCastNow)
    // Persist takes a nonlegendary creature only: Archon, and only when Griselbrand is not there
    .filter((card) =>
      card.name === PERSIST ? isArchonBinned && !isGriselbrandBinned : true,
    );
  const hasOtherThanExhume = spells.some((card) => card.name !== EXHUME);
  return spells.map((card) =>
    castCandidate(
      game,
      card,
      card.name === EXHUME && game.isPodGame() && hasOtherThanExhume
        ? EXHUME_IN_POD_SCORE
        : REANIMATION_SCORE[card.name],
    ),
  );
}

// ================================================================ the graveyard fillers
/** Entomb and Buried Alive while Griselbrand is not in the graveyard or out; Careful Study to bin it from the
 *  hand (or to dig). */
function fillerCandidates(
  game: GaleScionReanimatorGame,
  isCastNow: (card: CardDef) => boolean,
): Candidate[] {
  if (game.isOnBattlefieldOrInGraveyard(GRISELBRAND)) return [];
  const isGriselbrandInHand = game.hand.some(
    (card) => card.name === GRISELBRAND,
  );
  const isGriselbrandInLibrary = game.library.some(
    (card) => card.name === GRISELBRAND,
  );
  const fillers = isGriselbrandInLibrary
    ? distinctInHand(game, GRAVEYARD_FILLERS, isCastNow).map((card) =>
        castCandidate(game, card, FILLER_SCORE),
      )
    : [];
  const studies = distinctInHand(game, LOOTING_FILLERS, isCastNow).map((card) =>
    castCandidate(
      game,
      card,
      isGriselbrandInHand
        ? CAREFUL_STUDY_WITH_GRISELBRAND_IN_HAND_SCORE
        : CAREFUL_STUDY_SCORE,
    ),
  );
  return [...fillers, ...studies];
}
