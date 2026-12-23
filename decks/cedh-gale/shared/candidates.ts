/** What the cEDH Gale AI may do now, with a score each (higher first): the win line, protection, Gale, the rest. */
import { Candidate } from '../../../engine/game/game-types';
import { CardDef, Cost } from '../../../engine/cards/cards';
import { RITUALS } from '../../../engine/cards/card-facts';
import { playBestLand } from '../../../engine/game/land-play';
import {
  COMBO_SCORE,
  LIBRARY_EXILERS,
  ORACLE_COMBO_PIECES,
  oracleComboCandidates,
} from '../../../engine/game/oracle-combo-deck';
import type { CedhGaleGame } from './game';
import { winningLineCandidates } from './line-player';
import {
  DRAW_SPELLS,
  GALE,
  LABORATORY_MANIAC,
  PROTECTION_FIRST,
  SCION_OF_HALASTER,
  TUTORS,
} from './cards';

export const COMMANDER_SCORE = 60;
/** Before every play, a win included: the land's mana may pay for a counterspell behind it. */
export const LAND_DRAWN_SCORE = 120;
const TUTOR_FOR_MISSING_PIECE_SCORE = 85;
const TUTOR_SCORE = 35;
const INSTANT_OR_SORCERY_SCORE = 30;
/** Gale's recast bonus: a tenth of what the recast is worth, so sequencing breaks ties but never beats a tutor. */
const GALE_RECAST_BONUS_DIVISOR = 10;

export function buildGaleCandidates(
  game: CedhGaleGame,
  main2: boolean,
): Candidate[] {
  if (game.isWaitingToAttackWithGale(main2)) return [];
  const winLines = protectedWinLines(game, main2);
  const candidates: Candidate[] = [
    ...winLines,
    ...withProtectionFirst(game, winLines),
    ...landDrawnThisTurnCandidates(game),
    ...game.extraCandidates(),
  ];
  const canWinNow = winLines.some((line) =>
    game.canPay(line.cost, line.isInstantOrSorcery),
  );
  if (!canWinNow) addCommanderCandidates(game, candidates);
  addHandCandidates(game, candidates);
  return candidates;
}

// ================================================================ the win line
/** The Oracle lines (the engine's) and Laboratory Maniac, held in a pod until a counterspell can protect the win:
 *  from go_unprotected_turn on, or with two library exilers in hand, it goes without. */
function protectedWinLines(game: CedhGaleGame, main2: boolean): Candidate[] {
  const lines = [
    ...oracleComboCandidates(game),
    ...winningLineCandidates(game, main2),
    ...maniacLines(game),
  ];
  const hasSecondExiler =
    game.hand.filter((card) => LIBRARY_EXILERS.includes(card.name)).length >= 2;
  return game.isWinAllowedNow() || hasSecondExiler ? lines : [];
}

/** Laboratory Maniac, a library exiler, then any draw: the draw from the empty library wins. */
function maniacLines(game: CedhGaleGame): Candidate[] {
  const maniac = game.hand.find((card) => card.name === LABORATORY_MANIAC);
  const exiler = game.libraryExilerInHand();
  const drawSpell = game.hand.find((card) => DRAW_SPELLS.includes(card.name));
  if (!maniac || !exiler || !drawSpell) return [];
  const cost = game
    .effectiveCost(maniac)
    .plus(game.effectiveCost(exiler))
    .plus(game.effectiveCost(drawSpell));
  return [
    {
      score: COMBO_SCORE,
      cost,
      isInstantOrSorcery: false,
      isPaidInItsAction: true,
      winsTheGame: true,
      action: () => {
        // (a countered Maniac must stop the line: the exiler would then lose us the game)
        if (
          !game.castPermanent(maniac) ||
          !game.isOnBattlefield(LABORATORY_MANIAC)
        )
          return false;
        if (!game.castInstantOrSorcery(exiler)) return false;
        // (looked up again: the cast above may have changed the hand)
        const drawSpellLeft = game.hand.find(
          (card) => card.name === drawSpell.name,
        );
        return !!drawSpellLeft && game.castInstantOrSorcery(drawSpellLeft);
      },
    },
  ];
}

/** A pod: each win line again with protection (Grand Abolisher, Silence) cast first when we can pay for both. */
function withProtectionFirst(
  game: CedhGaleGame,
  winLines: Candidate[],
): Candidate[] {
  if (!game.isPodGame() || game.areOpponentsLockedOutOfSpells()) return [];
  const protection = PROTECTION_FIRST.map((name) =>
    game.hand.find((card) => card.name === name),
  ).find((card) => card !== undefined);
  if (!protection) return [];
  const protectionCost = game.effectiveCost(protection);
  const castProtection = () =>
    protection.isInstantOrSorcery
      ? game.castInstantOrSorcery(protection)
      : game.castPermanent(protection);
  return winLines
    .filter((line) => game.canPay(line.cost.plus(protectionCost)))
    .map((line) => ({
      ...line,
      score: line.score + 1,
      cost: line.cost.plus(protectionCost),
      isPaidInItsAction: true,
      action: () => castProtection() && line.action(),
    }));
}

// ================================================================ a land drawn this turn
/** The engine plays our land at the start of the main phase: with the land drop still left, a land drawn after that
 *  (a cantrip, a wheel) is played too. */
function landDrawnThisTurnCandidates(game: CedhGaleGame): Candidate[] {
  const canPlayALand =
    game.landDropsUsed < game.landDropsAllowed() &&
    game.hand.some((card) => card.land !== null && !game.isLandToKeep(card));
  if (!canPlayALand) return [];
  return [
    {
      score: LAND_DRAWN_SCORE,
      cost: new Cost(0),
      isInstantOrSorcery: false,
      action: () => playBestLand(game),
    },
  ];
}

// ================================================================ Gale and the background
/** Gale and the background are often not cast early (primers): from gale_earliest_turn, or with a counterspell held
 *  for them; the background only once Gale is out. */
function addCommanderCandidates(
  game: CedhGaleGame,
  candidates: Candidate[],
): void {
  const isTimeForGale =
    game.turn >= (game.config.gale_earliest_turn as number) ||
    game.counterspellsWeCanCast().length > 0;
  if (!isTimeForGale) return;
  for (const commander of game.command.slice()) {
    if (commander.name === SCION_OF_HALASTER && !game.isGaleOut()) continue;
    if (commander.name !== GALE && commander.name !== SCION_OF_HALASTER)
      continue;
    candidates.push({
      score: COMMANDER_SCORE,
      cost: game.commanderCost(commander, game.effectiveCost(commander)),
      isInstantOrSorcery: false,
      action: () => game.castPermanent(commander, true),
    });
  }
}

// ================================================================ the cards in hand
function addHandCandidates(game: CedhGaleGame, candidates: Candidate[]): void {
  const seenNames = new Set<string>();
  for (const card of game.hand.slice()) {
    // (the rituals are the engine's: cast only when they pay for a play)
    if (
      seenNames.has(card.name) ||
      card.land !== null ||
      game.holdNames.has(card.name) ||
      RITUALS.has(card.name) ||
      ORACLE_COMBO_PIECES.includes(card.name) ||
      card.name === LABORATORY_MANIAC
    )
      continue;
    seenNames.add(card.name);
    candidates.push(handCardCandidate(game, card));
  }
}

function handCardCandidate(game: CedhGaleGame, card: CardDef): Candidate {
  const cost = game.effectiveCost(card);
  const action = () =>
    card.isInstantOrSorcery
      ? game.castInstantOrSorcery(card)
      : game.castPermanent(card);
  if (TUTORS.includes(card.name))
    return {
      score:
        game.oracleLinePiecesMissing().length > 0
          ? TUTOR_FOR_MISSING_PIECE_SCORE
          : TUTOR_SCORE,
      cost,
      isInstantOrSorcery: true,
      action,
    };
  if (card.isInstantOrSorcery)
    return {
      score:
        INSTANT_OR_SORCERY_SCORE +
        game.galeRecastValueIfCast(card) / GALE_RECAST_BONUS_DIVISOR,
      cost,
      isInstantOrSorcery: true,
      action,
    };
  return {
    score: game.battlefieldValue(card),
    cost,
    isInstantOrSorcery: false,
    action,
    rock: card.rock ? card : undefined,
  };
}
