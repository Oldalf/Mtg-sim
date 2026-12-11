/**
 * Hasty token copies of a creature of ours that leave at the next end step: the red clone spells
 * (dualcaster-and-clone-spells.ts), Jaxis, the Troublemaker and Rionya, Fire Dancer. A copy of a legendary creature
 * enters (its enter trigger runs: a copy of Etali exiles and casts again) and the legend rule puts it away at once; we
 * keep the original. The engine has no general legend rule, so these cards apply it to their own copies.
 */
import { CardDef, makeTokenCopy } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import { firstMin } from '../util/lists';
import type { CardRules } from './card-rules';

export const JAXIS = 'Jaxis, the Troublemaker';
export const RIONYA = 'Rionya, Fire Dancer';

/** Makes `count` hasty token copies of the target, which leave at the next end step (the source's atNextEndStep runs
 *  removeHastyCopies). Returns how many were put away at once by the legend rule (all or none). */
export function makeHastyCopiesUntilEndStep(
  game: GameCore,
  source: CardDef,
  target: Permanent,
  count = 1,
): number {
  const copy = makeTokenCopy(target.card, {
    power: target.card.power,
    toughness: target.card.toughness,
  });
  const copies =
    count === 1 ? 'a hasty token copy' : `${count} hasty token copies`;
  game.say(source, `makes ${copies} of`, target.card);
  const tokens = game.createTokens(copy, count);
  if (copy.types.has('legendary')) {
    // their enter triggers have run; the legend rule puts the copies away, and we keep the original
    game.say('  the legend rule: the copy of', target.card, 'goes');
    for (const token of tokens) game.takeFromBattlefieldIfThere(token);
    return tokens.length;
  }
  for (const token of tokens)
    game.giveUntilEndOfTurn(token, { keywords: ['haste'] });
  game.atBeginningOfNextEndStep(source, copy);
  return 0;
}

/** At the end step: the copies leave. Returns how many there were. */
export function removeHastyCopies(game: GameCore, copy: CardDef): number {
  const tokens = game.battlefield.filter(
    (permanent) => permanent.card === copy,
  );
  for (const token of tokens) game.takeFromBattlefieldIfThere(token);
  return tokens.length;
}

/** Jaxis's cost: our least wanted card in hand is discarded. */
function discardLeastWantedCard(game: GameCore): void {
  const discarded = firstMin(game.hand, (card) => game.discardValue(card));
  game.moveCard(discarded, 'hand', 'graveyard');
  game.say('  discard', discarded);
  game.podAnnounceDiscards(1);
}

export const HASTY_TOKEN_COPIERS: CardRules[] = [
  {
    names: [JAXIS],
    // CHECK WHEN ANOTHER DECK PLAYS IT: blitz {1}{R} is not modelled; "activate only as a sorcery" is left to the
    // deck. Its token dies when sacrificed or put away by the legend rule: "when this token dies, draw a card".
    activatedAbilities: [
      {
        name: 'copy',
        manaCost: '{R}',
        tapsIt: true,
        canActivate: (game, jaxis, chosen) =>
          game.hand.length > 0 &&
          (chosen[0] ?? game.creatureToMakeTokenCopyOf(jaxis)) !== null,
        resolve(game, jaxis, chosen) {
          const target = chosen[0] ?? game.creatureToMakeTokenCopyOf(jaxis)!;
          discardLeastWantedCard(game);
          const putAway = makeHastyCopiesUntilEndStep(game, jaxis.card, target);
          if (putAway) game.draw(putAway, JAXIS);
        },
      },
    ],
    atNextEndStep(game, copy) {
      // sacrificed: each one dies, and draws a card
      const sacrificed = removeHastyCopies(game, copy);
      if (sacrificed) game.draw(sacrificed, JAXIS);
    },
  },
  {
    names: [RIONYA],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the copies are exiled at the end step (no death triggers).
    onBeginningOfCombat(game, rionya) {
      if (!game.isOurTurn()) return;
      const target = game.creatureToMakeTokenCopyOf(rionya);
      if (!target) return;
      makeHastyCopiesUntilEndStep(
        game,
        rionya.card,
        target,
        1 + game.instantsAndSorceriesCastThisTurn,
      );
    },
    atNextEndStep(game, copy) {
      removeHastyCopies(game, copy);
    },
  },
];
