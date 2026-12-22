/**
 * Channel abilities of land cards in hand. Otawara, Soaring City: {3}{U}, discard it: return a target artifact,
 * creature, enchantment or planeswalker to its owner's hand; {1} less for each legendary creature we control. Only a
 * pod has a permanent of another player to bounce (a goldfish opponent's answers are goldfish-answers.ts), and the
 * deck decides when to channel (GameCore.activateFromHand).
 */
import { Cost } from '../cards/cards';
import type { Answer } from '../game/answers';
import type { GameCore } from '../game/game-core';
import type { CardRules } from './card-rules';
import { payChannelCost } from './tutor-and-value-creatures';

const OTAWARA_GENERIC_COST = 3;
/** The bounce is for a threat, a commander or a permanent its owner values at least this much. */
const OTAWARA_BOUNCE_MINIMUM_VALUE = 50;

const BOUNCE_ONE_PERMANENT: Answer = {
  kind: 'removal',
  instant: true,
  hits: ['creature', 'artifact', 'enchantment', 'planeswalker'],
  how: 'bounce',
  isNotASpell: true,
};

/** "{3}{U}", less {1} for each legendary creature we control (never below {U}). */
function otawaraCost(game: GameCore): string {
  const legendaryCreatures = game
    .creatures()
    .filter((creature) => creature.card.types.has('legendary')).length;
  const generic = Math.max(0, OTAWARA_GENERIC_COST - legendaryCreatures);
  return (generic > 0 ? `{${generic}}` : '') + '{U}';
}

export const LAND_CHANNELS: CardRules[] = [
  {
    names: ['Otawara, Soaring City'],
    handAbilities: [
      {
        name: 'bounce a permanent',
        canActivate: (game) =>
          // (isPodGame: a planner's copy must offer what the real game does; on a copy the bounce hits nothing)
          game.isPodGame() &&
          game.podHasRemovalTarget(
            BOUNCE_ONE_PERMANENT,
            OTAWARA_BOUNCE_MINIMUM_VALUE,
          ) &&
          game.canPay(Cost.parse(otawaraCost(game))),
        resolve(game, card) {
          payChannelCost(game, card, otawaraCost(game));
          game.podSnipeUpTo(
            BOUNCE_ONE_PERMANENT,
            card.name,
            1,
            OTAWARA_BOUNCE_MINIMUM_VALUE,
          );
        },
      },
    ],
  },
];
