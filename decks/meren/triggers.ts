/** What happens when a permanent enters the battlefield or dies: the engine's card rules (engine/card-rules/) in the
 *  order Meren had them, and the triggers of Meren's own cards (the ones other decks code too, or that hang on
 *  Meren's state and choices). */
import { MEREN } from './cards';
import type { MerenGame } from './game';
import { Permanent, Zone } from '../../engine/game/game-types';
import { drawWhenCreatureDies } from '../../engine/game/card-draw';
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
  // the engine's death rules (Simulacrum Shaper, Protean Hulk, Solemn Simulacrum, Vindictive Lich, Junji...)
  deathTriggerOfCommonCard(game, permanent);
  game.returnWithPersist(permanent);
}
