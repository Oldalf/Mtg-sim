/** This deck's own plays, on top of the shared ones (../shared/candidates.ts). */
import {
  CardDef,
  Cost,
  transmuteCost,
  wizardcyclingCost,
} from '../../../engine/cards/cards';
import { Candidate } from '../../../engine/game/game-types';
import { THASSAS_ORACLE } from '../../../engine/game/oracle-combo-deck';
import { MNEMONIC_BETRAYAL } from '../../../engine/card-rules/mnemonic-betrayal';
import { BORNE_UPON_A_WIND } from '../../../engine/game/instant-speed';
import { BRAIN_FREEZE } from '../../../engine/game/oracle-combo-deck';
import { COMMANDER_SCORE } from '../shared/candidates';
import { BASE_HOLD, DRAW_SPELLS, GALE, TUTORS } from '../shared/cards';
import { brainFreezeForBetrayalCandidates } from '../shared/mill-loops/betrayal-recast';
import { VALLEY_FLOODCALLER } from '../shared/mill-loops/cards';
import { hullbreakerReanimationCandidates } from '../shared/mill-loops/hullbreaker-reanimation';
import { millLoopCandidates } from '../shared/mill-loops/mill-loop';
import {
  BESEECH_THE_MIRROR,
  GRISELBRAND,
  HAUNTED_ONE,
  LIM_DULS_VAULT,
  SCHOLAR_LOOP_CARDS,
  RAIN_OF_FILTH,
  WIZARDCYCLING_CARDS,
  TIMETWISTER,
  TRANSMUTE_CARDS,
  WISHCLAW_TALISMAN,
} from './cards';
import type { GaleHauntedUndyingGame } from './game';
import { instantSpeedWinCandidates } from './flash';
import { griselbrandCandidates } from './griselbrand';
import { oracleLineCandidates } from './oracle-lines';
import { scholarLoopCandidates } from './scholar-loop';

export const BACKGROUND_SCORE = COMMANDER_SCORE - 5;
const TUTOR_FOR_MISSING_PIECE_SCORE = 84;
const SPARE_TUTOR_SCORE = 34;
/** Above the tutors: a draw spell takes the card we know is on top. */
const DRAW_KNOWN_CARD_SCORE = 90;
const TIMETWISTER_SCORE = 45;
/** Timetwister is cast with at most this many other cards in hand. */
const MOST_CARDS_TO_SHUFFLE_AWAY = 2;

const DIABOLIC_INTENT = 'Diabolic Intent';
/** The tutors the shared candidates don't play as tutors. */
const OWN_TUTORS = [
  'Personal Tutor',
  'Dark Petition',
  BESEECH_THE_MIRROR,
  LIM_DULS_VAULT,
  'Solve the Equation',
];

/** Kept for an opponent's win or a threat: cast in our own turn they do nothing for us. */
const ANSWERS_TO_HOLD = [
  'Into the Flood Maw',
  'Chain of Vapor',
  'Toxic Deluge',
  'Sink into Stupor',
];

/** Played by this file instead of the shared candidates. */
export const HOLD: ReadonlySet<string> = new Set([
  ...BASE_HOLD,
  ...ANSWERS_TO_HOLD,
  ...OWN_TUTORS,
  WISHCLAW_TALISMAN,
  ...TRANSMUTE_CARDS,
  ...WIZARDCYCLING_CARDS,
  RAIN_OF_FILTH,
  TIMETWISTER,
  ...SCHOLAR_LOOP_CARDS,
  GRISELBRAND,
  BRAIN_FREEZE,
  MNEMONIC_BETRAYAL,
  BORNE_UPON_A_WIND,
  VALLEY_FLOODCALLER,
]);
/** While we know the top card: nothing that shuffles it away, and the draw spells are played by this file. */
export const HOLD_WITH_KNOWN_TOP_CARD: ReadonlySet<string> = new Set([
  ...HOLD,
  ...TUTORS,
  ...DRAW_SPELLS,
]);

export function ownCandidates(game: GaleHauntedUndyingGame): Candidate[] {
  if (game.isInOurEndStep || game.isInWinWindowOnOpponentsTurn)
    return instantSpeedWinCandidates(game);
  const knowsTopCard = game.knownTopCards > 0;
  return [
    ...oracleLineCandidates(game),
    ...scholarLoopCandidates(game),
    ...millLoops(game),
    ...griselbrandCandidates(game),
    ...brainFreezeForBetrayalCandidates(game),
    ...snapOnOracle(game),
    ...hauntedOne(game),
    ...(knowsTopCard
      ? drawKnownCard(game)
      : [...tutors(game), ...timetwister(game)]),
  ];
}

/** Haunted One once Gale is out (the shared candidates cast Gale, and Scion of Halaster). */
function hauntedOne(game: GaleHauntedUndyingGame): Candidate[] {
  const background = game.command.find((card) => card.name === HAUNTED_ONE);
  if (!background || !game.isGaleOut()) return [];
  return [
    {
      score: BACKGROUND_SCORE,
      cost: game.commanderCost(background, game.effectiveCost(background)),
      isInstantOrSorcery: false,
      action: () => game.castPermanent(background, true),
    },
  ];
}

/** The loop that mills the table, and the reanimation of Hullbreaker Horror while Brain Freeze is within reach. */
function millLoops(game: GaleHauntedUndyingGame): Candidate[] {
  return [
    ...millLoopCandidates(game),
    ...(game.isBrainFreezeWithinReach()
      ? hullbreakerReanimationCandidates(game)
      : []),
  ];
}

const cardsInHand = (game: GaleHauntedUndyingGame, names: readonly string[]) =>
  names
    .map((name) => game.hand.find((card) => card.name === name))
    .filter((card): card is CardDef => card !== undefined);

function drawKnownCard(game: GaleHauntedUndyingGame): Candidate[] {
  return cardsInHand(game, DRAW_SPELLS).map((card) => ({
    score: DRAW_KNOWN_CARD_SCORE,
    cost: game.effectiveCost(card),
    isInstantOrSorcery: true,
    action: () => game.castInstantOrSorcery(card),
  }));
}

/** Oracle's trigger is spent (the win was stopped): Snap returns her to hand, and untaps the lands that paid for it. */
function snapOnOracle(game: GaleHauntedUndyingGame): Candidate[] {
  const oracle = game.findPermanent(THASSAS_ORACLE);
  const [snap] = cardsInHand(game, ['Snap']);
  if (!oracle || !snap) return [];
  return [
    {
      score: TUTOR_FOR_MISSING_PIECE_SCORE,
      cost: game.effectiveCost(snap),
      isInstantOrSorcery: true,
      action: () => game.castInstantOrSorceryChoosing(snap, oracle),
    },
  ];
}

/** A creature that has done its work: neither Gale nor Oracle. */
const hasCreatureToSpare = (game: GaleHauntedUndyingGame): boolean =>
  game
    .creatures()
    .some(
      (creature) =>
        creature.card.name !== GALE && creature.card.name !== THASSAS_ORACLE,
    );

function tutors(game: GaleHauntedUndyingGame): Candidate[] {
  const isPieceMissing = game.winPiecesMissing().length > 0;
  const score = isPieceMissing
    ? TUTOR_FOR_MISSING_PIECE_SCORE
    : SPARE_TUTOR_SCORE;
  const candidates: Candidate[] = cardsInHand(game, OWN_TUTORS).map((card) => ({
    score,
    cost: game.effectiveCost(card),
    isInstantOrSorcery: true,
    action: () => game.castInstantOrSorcery(card),
  }));
  for (const intent of cardsInHand(game, [DIABOLIC_INTENT]))
    if (isPieceMissing && hasCreatureToSpare(game))
      candidates.push({
        score,
        cost: game.effectiveCost(intent),
        isInstantOrSorcery: true,
        action: () => game.castInstantOrSorcery(intent),
      });
  // (cast with the {1} of its ability: alone it would only wait)
  for (const wishclaw of cardsInHand(game, [WISHCLAW_TALISMAN]))
    candidates.push({
      score,
      cost: game.effectiveCost(wishclaw).plus(new Cost(1)),
      isInstantOrSorcery: false,
      action: () => game.wishclaw(wishclaw),
    });
  // discarded to find a card (Muddle the Mixture is a counterspell otherwise)
  if (isPieceMissing) candidates.push(...discardedTutors(game, score));
  return candidates;
}

/** Transmute (a card of the same mana value: Oracle, Tainted Pact, Demonic Tutor) and the wizardcycling cards
 *  (Oracle, Spellseeker). */
function discardedTutors(
  game: GaleHauntedUndyingGame,
  score: number,
): Candidate[] {
  const candidates: Candidate[] = [];
  for (const card of cardsInHand(game, TRANSMUTE_CARDS))
    candidates.push({
      score,
      cost: transmuteCost(card)!,
      isInstantOrSorcery: false,
      action: () => game.transmute(card),
    });
  for (const card of cardsInHand(game, WIZARDCYCLING_CARDS))
    candidates.push({
      score,
      cost: wizardcyclingCost(card)!,
      isInstantOrSorcery: false,
      action: () => game.wizardcycle(card),
    });
  return candidates;
}

/** Timetwister refills an empty hand; it never shuffles a piece of the win away. */
function timetwister(game: GaleHauntedUndyingGame): Candidate[] {
  const [card] = cardsInHand(game, [TIMETWISTER]);
  if (!card || !game.isHandWorthShufflingAway(MOST_CARDS_TO_SHUFFLE_AWAY + 1))
    return [];
  return [
    {
      score: TIMETWISTER_SCORE,
      cost: game.effectiveCost(card),
      isInstantOrSorcery: true,
      action: () => game.castInstantOrSorcery(card),
    },
  ];
}
