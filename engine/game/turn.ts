/**
 * The turn: the opening hand with its mulligans, the start of our turn (untap, the per-turn flags), moving from step to
 * step, and one full turn of ours (upkeep, draw, land, the first main phase, combat, the second main phase, the end
 * step). GameCore's setup, takeTurn, startTurn, beginNewTurn, enterStep and developWin call these; every step calls
 * the game's own methods, so a deck's hooks (upkeep, combat, endStep, ...) run as before.
 */
import { payCostsDueAtUpkeep } from '../card-rules/tutors-onto-battlefield';
import type { GameCore, TurnStep } from './game-core';
import { emptyPool, endCombatForOurCreatures } from './game-types';
import { DEFAULT_MULLIGAN } from './mulligan';
import { formatList } from './log-format';
import { playOpponentsEndStep } from './instant-speed';
import { castExtraTurnSpellIfItWins } from './extra-turns';
import { castMnemonicBetrayalIfWorthIt } from '../card-rules/mnemonic-betrayal';
import {
  beginningOfCombatTriggers,
  rulesOf,
  secondMainPhaseTriggers,
  firstMainPhaseTriggers,
  goldfishOpponentSpellTriggers,
} from '../card-rules/card-rules';

/** Draws the opening hand: one free mulligan (a new 7), then London (draw 7, put cards back), kept by the deck's
 *  mulligan rule (engine/game/mulligan.ts). */
export function drawOpeningHand(game: GameCore): void {
  const rule = game.mulliganRule() ?? DEFAULT_MULLIGAN;
  const sizes = [7, 7, 6, 5];
  for (let attempt = 0; attempt < sizes.length; attempt++) {
    const size = sizes[attempt];
    for (const card of game.hand.slice())
      game.moveCard(card, 'hand', 'library');
    game.shuffle();
    for (const card of game.takeTopCardsOfLibrary(7))
      game.putCard(card, 'hand');
    if (
      size <= (rule.alwaysKeep ?? 5) ||
      game.keepsOpeningHand(rule, attempt)
    ) {
      for (let i = 0; i < 7 - size; i++)
        game.moveCard(game.cardToBottomOfOpeningHand(), 'hand', 'library');
      return;
    }
  }
}

/** The goldfish opponents' turns between two of ours: each living opponent's upkeep and end step, for a deck's hooks
 *  (Ophiomancer's Snake, sacrifices at instant speed). The opponents do nothing else. A pod plays the real turns. */
export function playGoldfishOpponentsTurns(game: GameCore): void {
  game.isInOpponentsTurn = true;
  const opponentsAlive = game.countOpponentsAlive();
  const busyOpponents =
    game.turn >= 3 ? ((game.config.busy_opponents as number) ?? 0) : 0;
  const livingSlots = game.life
    .map((_life, slot) => slot)
    .filter((slot) => game.isOpponentAlive(slot));
  for (let i = 0; i < opponentsAlive && !game.died; i++) {
    game.startOfOtherPlayersTurn();
    game.opponentUpkeep(livingSlots[i]);
    if (i < busyOpponents) goldfishOpponentSpellTriggers(game);
    game.otherPlayersEndStep();
    game.opponentEndStep();
  }
  game.isInOpponentsTurn = false;
  game.drawGoldfishOpponentsAnswers();
}

/** One full turn of ours (see GameCore.takeTurn). Returns true when the game ended in it (a win, or we lost). */
export function playTurn(game: GameCore): boolean {
  game.extraTurnSource = game.pendingExtraTurns.shift() ?? null;
  if (game.extraTurnSource !== null) game.extraTurnsTaken++;
  game.startTurn();
  game.sayEvent('turn-start');
  if (game.extraTurnSource !== null)
    game.say(`an extra turn (${game.extraTurnSource})`);
  game.enterStep('upkeep');
  // (first: paying for something else, Mystic Remora, could leave too little for a pact)
  payCostsDueAtUpkeep(game);
  game.upkeep();
  game.upkeepTriggersOfTheGame();
  game.enterStep('draw');
  if (game.skipsOurDrawStep()) game.say('draw step skipped');
  else if (!(game.turn === 1 && game.onPlay)) game.draw(1);
  game.logCardMovesSoFar();
  game.enterStep('main1');
  game.useLoyaltyAbilities();
  game.playLand();
  castMnemonicBetrayalIfWorthIt(game);
  if (game.developWin()) return true;
  game.useLoyaltyAbilities(); // a planeswalker cast in this main phase
  game.logCardMovesSoFar();
  game.enterStep('combat');
  game.combat();
  game.attackWithForcedCreatures();
  game.logCardMovesSoFar();
  if (game.areOpponentsBeaten()) {
    game.recordFirstWin();
    game.protectedKillTurn = game.turnForResults();
    game.sayEvent('win', 'Opponents beaten in combat');
    return true;
  }
  game.lastKey = null;
  game.enterStep('main2');
  if (game.developWin(true)) return true;
  game.useLoyaltyAbilities();
  castExtraTurnSpellIfItWins(game, false);
  game.enterStep('end');
  if (game.extraTurnSource !== null) {
    // Final Fortune, Last Chance: "at the beginning of that turn's end step, you lose the game"
    game.died = true;
    game.sayHighlight(
      `the extra turn's end step: we lose (${game.extraTurnSource})`,
    );
    return true;
  }
  if (game.inArena() && game.config.pod_defence !== false) game.podDefence();
  game.logCardMovesSoFar();
  game.hasWonInOurEndStep = false;
  game.endTurn();
  if (game.hasWonInOurEndStep) return true;
  game.endUntilEndOfTurnEffects();
  game.expirePlayableExileAtEndOfOurTurn();
  game.onOurTurnEnds();
  // an extra turn comes next: no opponent's turn before it
  const isExtraTurnNext = game.pendingExtraTurns.length > 0;
  if (!game.inArena() && !isExtraTurnNext) playOpponentsEndStep(game);
  if (
    !game.inArena() &&
    !isExtraTurnNext &&
    game.turnForResults() < (game.config.max_turn as number) &&
    !game.areOpponentsBeaten()
  )
    playGoldfishOpponentsTurns(game);
  if (game.turn === 4) {
    // for the card ranking: every card seen by the end of turn 4
    game.seen4 = new Set(
      [...game.hand, ...game.graveyard, ...game.exile].map((card) => card.name),
    );
    for (const permanent of game.battlefield)
      game.seen4.add(permanent.card.name);
  }
  game.sayEvent(
    'turn-end',
    'end: hand',
    formatList(game.hand.map((card) => card.name)),
  );
  return false;
}

/** Our turn starts: the mana spent last turn is noted, beginNewTurn, and Curious Homunculus transforms with three
 *  instants and sorceries in the graveyard. */
export function startOurTurn(game: GameCore): void {
  if (game.turn > 0) game.spentEnd[game.turn] = game.spent;
  game.beginNewTurn();
  game.clearUsesThisTurn();
  for (const otherPermanent of game.battlefield) {
    if (
      otherPermanent.card.name === 'Curious Homunculus' &&
      !otherPermanent.transformed &&
      game.graveyard.filter((card) => card.isInstantOrSorcery).length >= 3
    ) {
      otherPermanent.transformed = true;
      game.say('Curious Homunculus transforms');
    }
  }
}

/** See GameCore.beginNewTurn. */
export function beginNextTurn(game: GameCore): void {
  game.turn += 1;
  if (game.turn > 1)
    game.opponentLibrarySizes = game.opponentLibrarySizes.map(
      (librarySize, i) =>
        game.life[i] > 0 ? Math.max(0, librarySize - 1) : librarySize,
    );
  for (const permanent of game.battlefield) {
    if (!rulesOf(permanent.card)?.doesNotUntapInOurUntapStep)
      permanent.tapped = false;
    permanent.sick = false;
  }
  endCombatForOurCreatures(game);
  game.pool = emptyPool();
  game.redManaKeptUntilEndOfTurn = 0;
  game.highTidesThisTurn = game.muck = 0;
  game.isEnergybendingActive = false;
  game.areAllLandsCreaturesThisTurn = false;
  game.hasNonlandPermanentLeftThisTurn = false;
  game.areOurLandsCreaturesWithHasteUntilOurTurn = false;
  game.spellsCast = game.isCast = 0;
  game.firstDrawDone = false;
  game.attacked = false;
  game.landPlayed = false;
  game.landDropsUsed = 0;
  game.extraLandDropsThisTurn = 0;
  game.wallUsed = false;
  game.lastKey = null;
  game.sorceriesHaveFlashThisTurn = game.nextSorceryHasFlash = false;
  game.copiesOfNextInstantOrSorcery = 0;
  game.cardsWithGrantedFlashback = [];
}

/** See GameCore.enterStep. */
export function moveToStep(game: GameCore, step: TurnStep): void {
  // Birgi's red mana stays until the end of the turn (as much of it as is still in the pool)
  const redManaKept = Math.min(game.pool.R, game.redManaKeptUntilEndOfTurn);
  game.redManaKeptUntilEndOfTurn = redManaKept;
  const manaLost =
    Object.values(game.pool).reduce((total, amount) => total + amount, 0) -
    redManaKept;
  const manaBecomesRed = manaLost > 0 && isUnspentManaKeptAsRed(game);
  if (manaBecomesRed)
    game.say(
      `${manaLost} mana left in the pool becomes red at the end of ${game.step}`,
    );
  else if (manaLost > 0)
    game.say(
      `${manaLost} mana left in the pool is lost at the end of ${game.step}`,
    );
  game.pool = emptyPool();
  game.pool.R = redManaKept + (manaBecomesRed ? manaLost : 0);
  const isOurMainPhase =
    (step === 'main1' || step === 'main2') && game.isOurTurn();
  if (isOurMainPhase && game.colourlessManaAtNextMainPhase > 0) {
    game.pool.C += game.colourlessManaAtNextMainPhase;
    game.say(
      `${game.colourlessManaAtNextMainPhaseFrom}: ${game.colourlessManaAtNextMainPhase} colourless mana as the main phase begins`,
    );
    game.colourlessManaAtNextMainPhase = 0;
    game.colourlessManaAtNextMainPhaseFrom = '';
  }
  game.step = step;
  if (step !== 'combat') endCombatForOurCreatures(game);
  game.onEnterStep(step);
  if (step === 'combat') beginningOfCombatTriggers(game);
  if (step === 'main1' && game.isOurTurn()) firstMainPhaseTriggers(game);
  if (step === 'main2' && game.isOurTurn()) secondMainPhaseTriggers(game);
  if (step === 'end') game.endStepTriggersOfTheGame();
}

/** Does a permanent of ours turn the mana we would lose into red mana (Ozai)? */
function isUnspentManaKeptAsRed(game: GameCore): boolean {
  return game.battlefield.some(
    (permanent) => rulesOf(permanent.card)?.unspentManaBecomesRed,
  );
}

/** See GameCore.developWin. */
export function developUntilTheWinStands(
  game: GameCore,
  main2: boolean,
): boolean {
  for (let tries = 0; tries < 4; tries++) {
    if (!game.develop(main2)) return false;
    if (game.died || !game.podAnswersWin()) {
      game.adoptKillLineCopy();
      return true;
    }
    game.killLineCopy = null;
    game.unprotectedKillTurn = game.protectedKillTurn = null;
    game.killNow = false;
    game.lastKey = null;
  }
  return false;
}
