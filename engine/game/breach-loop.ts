/**
 * The Underworld Breach loop of the Thassa's Oracle decks (oracle-combo-deck.ts: Kefka, Blue Farm): Underworld
 * Breach + Lion's Eye Diamond + Brain Freeze. With Breach out every nonland card in our graveyard has escape (its mana
 * cost and three other cards exiled: the engine's castWithBreachEscape). The loop: Lion's Eye Diamond is sacrificed
 * for three blue mana (our hand is discarded: more to exile), escaped again for {0}, and Brain Freeze is escaped for
 * {1}{U}: each round is one mana up, and Brain Freeze's storm grows by two. Brain Freeze mills us first
 * (OracleComboDeckGame.brainFreezeTarget), then Thassa's Oracle (from hand or escaped) wins with an empty library;
 * without the Oracle, the copies mill the opponents out.
 *
 * The line is played on a copy first (breachLoopWins); the candidate is offered only when the copy wins.
 */
import {
  BRAIN_FREEZE,
  LIONS_EYE_DIAMOND,
  THASSAS_ORACLE,
} from './oracle-combo-deck';
import type { OracleComboDeckGame } from './oracle-combo-deck';
import { CardDef } from '../cards/cards';
import {
  UNDERWORLD_BREACH,
  canEscapeWithBreach,
  castWithBreachEscape,
} from './alternative-casts';

/** The rituals the loop casts from hand when it is short of mana (more mana out than in, and a spell for storm),
 *  before Lion's Eye Diamond discards them. */
const RITUALS_FOR_THE_LOOP = ['Dark Ritual', 'Cabal Ritual', 'Rite of Flame'];

/** More rounds than any loop needs (each round is one Lion's Eye Diamond and one Brain Freeze). */
const MOST_ROUNDS = 60;

/** Are the pieces where the loop can use them: Breach in hand or out, the Diamond and Brain Freeze in hand, out or in
 *  the graveyard? (Cheap: checked before the copy is played.) */
export function hasBreachLoopPieces(game: OracleComboDeckGame): boolean {
  const isInPlayableZone = (name: string) =>
    game.hand.some((card) => card.name === name) ||
    game.graveyard.some((card) => card.name === name);
  return (
    (game.isOnBattlefield(UNDERWORLD_BREACH) ||
      game.hand.some((card) => card.name === UNDERWORLD_BREACH)) &&
    (isInPlayableZone(LIONS_EYE_DIAMOND) ||
      game.isOnBattlefield(LIONS_EYE_DIAMOND)) &&
    isInPlayableZone(BRAIN_FREEZE)
  );
}

/** The way the loop wins, played on a copy of the game: milling us for Thassa's Oracle first, else milling the
 *  opponents (a draw on our turn decks us after the self-mill: Kefka, Ruler of Ruin with Vivi's pings). Null when
 *  neither wins. */
export function breachLoopThatWins(
  game: OracleComboDeckGame,
): { millsUsFirst: boolean } | null {
  for (const millsUsFirst of [true, false]) {
    const copy = game.clone();
    copy.verbose = false;
    copy.inRollout = true;
    if (playBreachLoop(copy, millsUsFirst) && !copy.died && copy.hasWon())
      return { millsUsFirst };
  }
  return null;
}

/** Breach cast for the loop starts the win: a pod counters it as it would the win (Game.isCastingTheStartOfOurWin). */
function castBreachToStartTheWin(
  game: OracleComboDeckGame,
  breach: CardDef,
): boolean {
  game.isCastingTheStartOfOurWin = true;
  try {
    return game.castPerm(breach);
  } finally {
    game.isCastingTheStartOfOurWin = false;
  }
}

/** Plays the loop: Breach, then rounds of Brain Freeze and Lion's Eye Diamond until we win or run out. False when
 *  Breach can't be cast (or a pod counters it). */
export function playBreachLoop(
  game: OracleComboDeckGame,
  millsUsFirst: boolean,
): boolean {
  const breachInHand = findIn(game.hand, UNDERWORLD_BREACH);
  // (rituals first: their colour may be the one Breach's payment would use up)
  while (castRitualFromHand(game));
  if (breachInHand && !castBreachToStartTheWin(game, breachInHand))
    return false;
  if (!game.isOnBattlefield(UNDERWORLD_BREACH)) return true; // countered: the cards are spent
  game.breachLoopMillsUs = millsUsFirst;
  try {
    for (let round = 0; round < MOST_ROUNDS; round++) {
      if (game.died || tryOracleWin(game)) return true;
      if (game.countOpponentsAlive() === 0) {
        game.hasMilledOpponentsOut = true;
        return true;
      }
      if (castBrainFreeze(game)) continue;
      if (castRitualFromHand(game)) continue;
      if (!makeManaWithDiamond(game)) break;
    }
  } finally {
    game.breachLoopMillsUs = false;
  }
  return true;
}

/** With our library empty: Thassa's Oracle from hand, else escaped from the graveyard. */
function tryOracleWin(game: OracleComboDeckGame): boolean {
  if (game.library.length > 0) return false;
  const inHand = findIn(game.hand, THASSAS_ORACLE);
  if (inHand && game.canPay(game.effectiveCost(inHand))) {
    game.oracleCameBy = 'cast';
    return game.castPerm(inHand) && game.hasWon();
  }
  const inGraveyard = findIn(game.graveyard, THASSAS_ORACLE);
  if (inGraveyard && canEscapeWithBreach(game, inGraveyard)) {
    game.oracleCameBy = 'escape';
    return castWithBreachEscape(game, inGraveyard) && game.hasWon();
  }
  return false;
}

/** Brain Freeze from hand, else escaped. */
function castBrainFreeze(game: OracleComboDeckGame): boolean {
  const inHand = findIn(game.hand, BRAIN_FREEZE);
  if (inHand && game.canPay(game.effectiveCost(inHand), true))
    return game.castInstantOrSorcery(inHand);
  const inGraveyard = findIn(game.graveyard, BRAIN_FREEZE);
  return !!inGraveyard && castWithBreachEscape(game, inGraveyard);
}

/** A ritual from hand we can pay for (the loop is short of mana for Brain Freeze). */
function castRitualFromHand(game: OracleComboDeckGame): boolean {
  const ritual = game.hand.find(
    (card) =>
      RITUALS_FOR_THE_LOOP.includes(card.name) &&
      game.canPay(game.effectiveCost(card), true),
  );
  return !!ritual && game.castInstantOrSorcery(ritual);
}

/** Lion's Eye Diamond: cast from hand or escaped, then sacrificed for three mana (our hand is discarded). */
function makeManaWithDiamond(game: OracleComboDeckGame): boolean {
  let diamond = game.findPermanent(LIONS_EYE_DIAMOND);
  if (!diamond) {
    const inHand = findIn(game.hand, LIONS_EYE_DIAMOND);
    const inGraveyard = findIn(game.graveyard, LIONS_EYE_DIAMOND);
    const isCast = inHand
      ? game.castPerm(inHand)
      : !!inGraveyard && castWithBreachEscape(game, inGraveyard);
    if (!isCast) return false;
    diamond = game.findPermanent(LIONS_EYE_DIAMOND);
    if (!diamond) return false;
  }
  return game.activateAbility(diamond, 'mana');
}

function findIn(zone: CardDef[], name: string): CardDef | undefined {
  return zone.find((card) => card.name === name);
}
