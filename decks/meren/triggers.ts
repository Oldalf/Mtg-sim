/** What happens when a permanent enters the battlefield or dies: the engine's card rules (engine/card-rules/) in the
 *  order Meren had them, and the triggers of Meren's own cards (the ones other decks code too, or that hang on
 *  Meren's state and choices). */
import { MEREN } from './cards';
import type { MerenGame } from './game';
import { Permanent, Zone } from '../../engine/game/game-types';
import { firstMax } from '../../engine/util/lists';
import { drawWhenCreatureDies } from '../../engine/game/card-draw';
import { JUNJI, resolveJunjiDeath } from './junji';
import { triggersOfCreatureEntering } from '../../engine/game/creature-enter-triggers';
import {
  deathTriggerOfCommonCard,
  enterTriggerOfCommonCard,
  triggersOfOthersOnEnter,
  triggersOnDeath,
} from '../../engine/card-rules/card-rules';

// ================================================================ entering the battlefield
export function onPermanentEntered(
  game: MerenGame,
  permanent: Permanent,
  from: Zone,
): void {
  const name = permanent.card.name;
  if (name === MEREN && game.merenOut === null) game.merenOut = game.turn;
  if (from === 'graveyard' && !permanent.token) game.reanimated++;
  triggersOfOthersOnEnter(game, permanent, from); // Liliana, Packleader, Twilight Diviner
  triggersOfCreatureEntering(game, permanent); // Ayara
  // enters-the-battlefield effects (token copies have them too): the engine's rules (Gray Merchant, Disciple of
  // Bolas, Rune-Scarred Demon, Satyr Wayfinder, Grave Titan, Shriekmaw, Puppeteer Clique, the edicts, Solemn...)
  enterTriggerOfCommonCard(game, permanent);
}

// ================================================================ dying
export function onPermanentDied(game: MerenGame, permanent: Permanent): void {
  triggersOnDeath(game, permanent); // Butcher of Malakir, Meren's experience, Grim Haruspex, Morbid Opportunist
  if (permanent.card.isCreature) drawWhenCreatureDies(game, permanent); // Midnight Reaper, Moldervine Reclamation
  resolveDeathEffect(game, permanent);
  game.returnWithPersist(permanent);
}

/** Vindictive Lich in a pod: each mode on a different opponent. The 5 life to the one closest to dead, the sacrifice
 *  to the one with the biggest board, the discard of two to the one with the most cards in hand. */
function resolveVindictiveLichInPod(game: MerenGame): void {
  const sourceName = 'Vindictive Lich';
  const arena = game.arena!;
  const loseLifeSlot = game.chooseTargetOpponent();
  if (loseLifeSlot !== null) game.damageOpponent(loseLifeSlot, 5);
  const otherSlots = game.life
    .map((_life, slot) => slot)
    .filter((slot) => slot !== loseLifeSlot && game.isOpponentAlive(slot));
  const boardPower = (slot: number) =>
    arena.board(game, slot).reduce((total, power) => total + power, 0);
  const slotsWithCreatures = otherSlots.filter(
    (slot) => arena.board(game, slot).length > 0,
  );
  const sacrificeSlot = slotsWithCreatures.length
    ? firstMax(slotsWithCreatures, boardPower)
    : null;
  if (sacrificeSlot !== null)
    arena.sacrificeOneOpponentsCreature(game, sacrificeSlot, sourceName);
  const discardSlots = otherSlots.filter(
    (slot) => slot !== sacrificeSlot && arena.handSize(game, slot) > 0,
  );
  if (discardSlots.length)
    arena.discardOneOpponentsCards(
      game,
      firstMax(discardSlots, (slot) => arena.handSize(game, slot)),
      2,
      sourceName,
    );
}

/** What the creature itself does when it dies (draw, drain, reanimate, put creatures onto the battlefield). */
function resolveDeathEffect(game: MerenGame, permanent: Permanent): void {
  const name = permanent.card.name;
  if (deathTriggerOfCommonCard(game, permanent)) {
    // the engine's rules (Simulacrum Shaper, Stitcher's Supplier, Protean Hulk, Solemn Simulacrum)
  } else if (name === 'Vindictive Lich') {
    if (game.inArena()) resolveVindictiveLichInPod(game);
    else {
      const target = game.chooseTargetOpponent();
      if (target !== null) game.damageOpponent(target, 5);
    }
  } else if (name === JUNJI) {
    resolveJunjiDeath(game);
  }
}
