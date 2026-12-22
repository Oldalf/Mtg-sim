/**
 * The Doomsday win line: cast Doomsday with a pile chosen for the hand (doomsday-pile.ts), then finish with the draws,
 * Thought Scour and Thassa's Oracle (primer win lines 1-3). The finish is played on a copy of the game first; it is
 * played for real only when the copy wins. In a pod it is held for a counterspell like the other win lines
 * (go_unprotected_turn). With Valley Floodcaller or Wizards of Thay out, Doomsday is also cast in the end step of the
 * opponent before us, and the finish is our next turn.
 */
import { Candidate } from '../../../engine/game/game-types';
import { devotionToBlue } from '../../../engine/card-rules/library-combo';
import {
  COMBO_SCORE,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import { Cost } from '../../../engine/cards/cards';
import { mayCastWithFlash } from '../../../engine/game/instant-speed';
import {
  DOOMSDAY,
  PilePlan,
  cardsNamed,
  nextFinishSpell,
  planDoomsdayPile,
} from './doomsday-pile';
import type { GaleDoomsdayMillGame } from './game';
import { isWinAllowedNow } from './win-timing';

/** Life Doomsday leaves us above this: the finish pays 2 life for Gitaxian Probe and Night's Whisper. */
const LIFE_NEEDED_AFTER_DOOMSDAY = 4;
const MOST_FINISH_STEPS = 12;

/** The pile for the hand we hold (Doomsday cast from hand, or from anywhere else: pilePlanFor), or null. */
export function doomsdayPlanFor(game: GaleDoomsdayMillGame): PilePlan | null {
  const doomsday = game.hand.find((card) => card.name === DOOMSDAY);
  return doomsday ? pilePlanFor(game) : null;
}

export function pilePlanFor(game: GaleDoomsdayMillGame): PilePlan | null {
  if (Math.ceil(game.myLife / 2) < LIFE_NEEDED_AFTER_DOOMSDAY) return null;
  const candidates = [...game.library, ...game.graveyard];
  const oracle = candidates.find((card) => card.name === THASSAS_ORACLE);
  const oracleInHand = game.oracleInHand();
  const oracleCard = oracleInHand ?? oracle;
  if (!oracleCard) return null;
  const isScionDrawActive =
    game.isGaleOut() && game.isOnBattlefield('Scion of Halaster');
  return planDoomsdayPile(
    {
      handNames: game.hand.map((card) => card.name),
      candidateNames: candidates.map((card) => card.name),
      devotionWithOracle: devotionToBlue(game) + oracleCard.cost.blue,
      isScionDrawActive,
    },
    candidates
      .slice()
      .sort((first, second) => game.cardValue(second) - game.cardValue(first))
      .map((card) => card.name),
  );
}

/** The finish for real: Oracle when the library is small enough, else the next draw spell. True when we have won. */
export function playDoomsdayFinish(game: GaleDoomsdayMillGame): boolean {
  for (let step = 0; step < MOST_FINISH_STEPS && !game.died; step++) {
    const oracle = game.oracleInHand();
    if (
      oracle &&
      devotionToBlue(game) + oracle.cost.blue >= game.library.length &&
      game.canPay(game.effectiveCost(oracle))
    ) {
      game.oracleCameBy = 'cast';
      return game.castPermanent(oracle) && game.hasWon();
    }
    const payableHandNames = game.hand
      .filter((card) => game.canPay(game.effectiveCost(card), true))
      .map((card) => card.name);
    const spellName = nextFinishSpell(payableHandNames, game.library.length);
    const spell = game.hand.find((card) => card.name === spellName);
    if (!spell || !game.castInstantOrSorcery(spell)) return false;
    if (game.hasWon()) return true;
  }
  return false;
}

function finishWinsOnACopy(game: GaleDoomsdayMillGame): boolean {
  const copy = game.clone();
  copy.verbose = false;
  copy.inRollout = true;
  return playDoomsdayFinish(copy) && copy.hasWon();
}

function castDoomsday(game: GaleDoomsdayMillGame, plan: PilePlan): boolean {
  const doomsday = game.hand.find((card) => card.name === DOOMSDAY);
  if (!doomsday) return false;
  game.plannedDoomsdayPile = plan.pile;
  const isCast = game.castInstantOrSorcery(doomsday);
  game.plannedDoomsdayPile = null;
  // (in the opponent's end step there is no mana: the finish is our next turn's)
  if (isCast && game.isDoomsdayPileInLibrary() && finishWinsOnACopy(game))
    playDoomsdayFinish(game);
  return isCast;
}

/** Main phase: Doomsday and the finish (this turn when the pile wins now and we can pay for all of it), and the
 *  finish alone when the pile is already in the library. */
export function doomsdayCandidates(game: GaleDoomsdayMillGame): Candidate[] {
  if (!isWinAllowedNow(game)) return [];
  if (game.isDoomsdayPileInLibrary())
    return [
      {
        score: COMBO_SCORE,
        cost: new Cost(),
        isInstantOrSorcery: false,
        isPaidInItsAction: true,
        action: () => finishWinsOnACopy(game) && playDoomsdayFinish(game),
      },
    ];
  const plan = doomsdayPlanFor(game);
  const doomsday = game.hand.find((card) => card.name === DOOMSDAY);
  if (!plan || !doomsday) return [];
  const doomsdayCost = game.effectiveCost(doomsday);
  // (not payable together now: Doomsday alone, the finish is next turn's)
  const isFinishNow =
    plan.winsThisTurn && isFinishAffordableNow(game, plan, doomsdayCost);
  if (!isFinishNow && !plan.winsNextTurn) return [];
  return [
    {
      score: COMBO_SCORE,
      cost: doomsdayCost,
      isInstantOrSorcery: false,
      isPaidInItsAction: true,
      action: () => castDoomsday(game, plan),
    },
  ];
}

/** Can Doomsday, the spells of the finish and Oracle all be paid for now? */
function isFinishAffordableNow(
  game: GaleDoomsdayMillGame,
  plan: PilePlan,
  doomsdayCost: Cost,
): boolean {
  const finishCost = plan.spellsCast
    .map((name) => cardsNamed([name], [...game.hand, ...game.library])[0])
    .filter((card) => card !== undefined)
    .reduce((total, card) => total.plus(game.effectiveCost(card)), new Cost());
  return game.canPay(
    doomsdayCost.plus(finishCost).plus(game.effectiveCost(oracleOf(game))),
    true,
  );
}

function oracleOf(game: GaleDoomsdayMillGame) {
  return (
    game.oracleInHand() ??
    [...game.library, ...game.graveyard].find(
      (card) => card.name === THASSAS_ORACLE,
    )!
  );
}

/** The end step of the opponent before us: with a flash enabler out, Doomsday now and the finish on our turn. */
export function doomsdayEndStepCandidates(
  game: GaleDoomsdayMillGame,
): Candidate[] {
  if (game.isDoomsdayPileInLibrary() || !isWinAllowedNow(game)) return [];
  const plan = doomsdayPlanFor(game);
  const doomsday = game.hand.find((card) => card.name === DOOMSDAY);
  if (!plan?.winsNextTurn || !doomsday || !mayCastWithFlash(game, doomsday))
    return [];
  return [
    {
      score: COMBO_SCORE,
      cost: game.effectiveCost(doomsday),
      isInstantOrSorcery: true,
      isPaidInItsAction: true,
      action: () => castDoomsday(game, plan),
    },
  ];
}
