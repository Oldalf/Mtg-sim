/**
 * The Archaeomancer loop. Saw in Half on an Archaeomancer makes two token copies; each enters and returns an instant or
 * sorcery from the graveyard (Saw in Half, Culling the Weak). Culling the Weak sacrifices a token for BBBB. A cycle is
 * Saw (3, or 2 with Baral) + Culling (B) for 4 mana back, so it never costs mana and every copy of the spells adds to
 * the storm of Brain Freeze, which mills the opponents. The deck finds Brain Freeze with a tutor on the way.
 */
import { CardDef, Cost } from '../../../engine/cards/cards';
import { Permanent } from '../../../engine/game/game-types';
import type { GaleHauntedReanimatorGame } from './game';
import {
  ARCHAEOMANCER,
  BRAIN_FREEZE,
  CULLING_THE_WEAK,
  SAW_IN_HALF,
} from './card-names';

/** Storm needed per card still in the opponents' libraries: Brain Freeze mills three per copy. */
const CARDS_MILLED_PER_COPY = 3;
/** Cycles stop here even if the storm is still short (the cards run out first in a real game). */
const MOST_CYCLES = 40;
/** Brain Freeze resolves once more than its storm count: the spells cast before it plus itself. */
const BRAIN_FREEZE_ITSELF = 1;

const totalMana = (cost: Cost): number =>
  cost.generic + cost.blue + cost.black + cost.hybrid.length;

const findIn = (cards: CardDef[], name: string): CardDef | undefined =>
  cards.find((card) => card.name === name);

/** The Archaeomancers on the battlefield, tokens first (Saw in Half and Culling the Weak use up the tokens). */
export function archaeomancersOnBattlefield(
  game: GaleHauntedReanimatorGame,
): Permanent[] {
  return game.battlefield
    .filter((permanent) => permanent.card.name === ARCHAEOMANCER)
    .sort((first, second) => Number(second.token) - Number(first.token));
}

/** Mana one cycle costs (Saw in Half plus Culling the Weak, minus the four it adds): 0 or less keeps the loop going. */
function netManaPerCycle(game: GaleHauntedReanimatorGame): number | null {
  const saw =
    findIn(game.hand, SAW_IN_HALF) ?? findIn(game.graveyard, SAW_IN_HALF);
  const culling =
    findIn(game.hand, CULLING_THE_WEAK) ??
    findIn(game.graveyard, CULLING_THE_WEAK);
  if (!saw || !culling) return null;
  return (
    totalMana(game.effectiveCost(saw)) +
    totalMana(game.effectiveCost(culling)) -
    4
  );
}

/** The storm that mills every living opponent: the card count of the fullest library, three cards per copy of the
 *  spell cast (the copies go to the opponent with the fewest cards left, so the total is what counts). */
export function stormNeededToMillOpponents(
  game: GaleHauntedReanimatorGame,
): number {
  let cardsLeft = 0;
  for (let slot = 0; slot < game.opponentLibrarySizes.length; slot++)
    if (game.isOpponentAlive(slot))
      cardsLeft += game.opponentLibrarySizes[slot];
  return Math.ceil(cardsLeft / CARDS_MILLED_PER_COPY);
}

/** Can the loop start? An Archaeomancer out, Saw in Half in hand, Culling the Weak in hand or in the graveyard (the
 *  tokens return it), a cycle that does not cost mana, and a way to reach Brain Freeze. */
export function canStartArchaeomancerLoop(
  game: GaleHauntedReanimatorGame,
): boolean {
  if (!archaeomancersOnBattlefield(game).length) return false;
  if (!findIn(game.hand, SAW_IN_HALF)) return false;
  const net = netManaPerCycle(game);
  if (net === null || net > 0) return false;
  return game.canFindBrainFreezeInLoop();
}

/** Plays the loop: Saw in Half on an Archaeomancer, then Culling the Weak on a token, until the storm is enough; then
 *  Brain Freeze. False when nothing was cast. */
export function playArchaeomancerLoop(
  game: GaleHauntedReanimatorGame,
): boolean {
  const spellsBefore = game.spellsCast;
  game.isPlayingArchaeomancerLoop = true;
  try {
    for (let cycle = 0; cycle < MOST_CYCLES; cycle++) {
      if (game.died || game.hasWon()) break;
      if (isStormEnough(game) && castBrainFreeze(game)) break;
      if (!fetchBrainFreezeIfMissing(game)) continue;
      if (!playOneCycle(game)) break;
    }
  } finally {
    game.isPlayingArchaeomancerLoop = false;
  }
  return game.spellsCast > spellsBefore;
}

function isStormEnough(game: GaleHauntedReanimatorGame): boolean {
  return (
    game.spellsCast + BRAIN_FREEZE_ITSELF >= stormNeededToMillOpponents(game)
  );
}

/** One round: Saw in Half on an Archaeomancer, then Culling the Weak (when a spare Archaeomancer can be sacrificed). */
function playOneCycle(game: GaleHauntedReanimatorGame): boolean {
  const saw = findIn(game.hand, SAW_IN_HALF);
  const target = archaeomancersOnBattlefield(game)[0];
  if (!saw || !target) return false;
  if (!game.castInstantOrSorceryChoosing(saw, target)) return false;
  const culling = findIn(game.hand, CULLING_THE_WEAK);
  if (culling && archaeomancersOnBattlefield(game).length >= 2)
    game.castInstantOrSorcery(culling);
  return true;
}

/** With the storm enough: Brain Freeze, which ends the game when every opponent's library is gone. */
function castBrainFreeze(game: GaleHauntedReanimatorGame): boolean {
  const brainFreeze = findIn(game.hand, BRAIN_FREEZE);
  if (
    !brainFreeze ||
    !game.castAsTheStartOfOurWin(() => game.castInstantOrSorcery(brainFreeze))
  )
    return false;
  if (game.countOpponentsAlive() === 0) game.hasMilledOpponentsOut = true;
  return true;
}

/** Brain Freeze is in hand, or a tutor in hand finds it (the loop's tutor pick is Brain Freeze). True when it is. */
function fetchBrainFreezeIfMissing(game: GaleHauntedReanimatorGame): boolean {
  if (findIn(game.hand, BRAIN_FREEZE)) return true;
  const tutor = game.hand.find((card) => game.isTutorForBrainFreeze(card));
  if (!tutor) return true; // (the cycles may return one)
  game.castInstantOrSorcery(tutor);
  return true;
}
