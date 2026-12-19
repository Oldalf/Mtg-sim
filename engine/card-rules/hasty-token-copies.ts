/**
 * Hasty token copies of a creature of ours that leave at the next end step: the red clone spells
 * (dualcaster-and-clone-spells.ts), Jaxis, the Troublemaker, Rionya, Fire Dancer and Chandra, Flameshaper's +1. A copy
 * of a legendary creature enters (its enter trigger runs: a copy of Etali exiles and casts again) and the legend rule
 * puts it away at once; we keep the original. The engine has no general legend rule, so these cards apply it to their
 * own copies. A transformed creature's copy should be of its back face; the engine copies the front (a deck doesn't
 * choose such a copy: Etali's etaliToCopy).
 */
import { CardDef, makeTokenCopy } from '../cards/cards';
import type { Answer } from '../game/answers';
import { playThisTurnTerms } from '../game/playable-exile';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import { rulesOf } from './card-rules';
import type { CardRules } from './card-rules';

export const JAXIS = 'Jaxis, the Troublemaker';
export const RIONYA = 'Rionya, Fire Dancer';
export const CHANDRA_FLAMESHAPER = 'Chandra, Flameshaper';

const CARDS_EXILED_BY_CHANDRA = 3;

/** Chandra, Flameshaper's -4: 8 damage divided among creatures and planeswalkers (a pod only). */
const EIGHT_DAMAGE_DIVIDED: Answer = {
  kind: 'removal',
  instant: false,
  hits: ['creature', 'planeswalker'],
  how: 'destroy',
};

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
          game.cardToDiscardForCost() !== null &&
          (chosen[0] ?? game.creatureToMakeTokenCopyOf(jaxis)) !== null,
        resolve(game, jaxis, chosen) {
          const target = chosen[0] ?? game.creatureToMakeTokenCopyOf(jaxis)!;
          game.discardCardForCost();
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
  {
    names: [CHANDRA_FLAMESHAPER],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the -4 destroys up to two of the opponents' creatures or planeswalkers (8
    // damage divided), and the other players don't attack her.
    startingLoyalty: 6,
    activatedAbilities: [
      {
        // add {R}{R}{R}; exile the top three cards, and we may play one of them this turn
        name: '+2',
        loyalty: 2,
        resolve(game, chandra) {
          game.pool.R += 3;
          game.say(chandra.card, '+2: adds {R}{R}{R}');
          const exiled = game.takeTopCardsOfLibrary(CARDS_EXILED_BY_CHANDRA);
          const chosen = game.cardToPlayOfExiled(exiled);
          // (cards of a name are one object: take out the chosen one by its place)
          if (chosen) exiled.splice(exiled.indexOf(chosen), 1);
          game.putCards(exiled, 'exile');
          if (chosen)
            game.exileAsPlayable(
              [chosen],
              playThisTurnTerms(chandra.card.name),
            );
        },
      },
      {
        // a hasty token copy of a creature of ours, sacrificed at the next end step
        name: '+1',
        loyalty: 1,
        canActivate: (game, chandra) =>
          game.creatureToMakeTokenCopyOf(chandra) !== null,
        resolve(game, chandra) {
          const target = game.creatureToMakeTokenCopyOf(chandra)!;
          makeHastyCopiesUntilEndStep(game, chandra.card, target);
        },
      },
      {
        name: '-4',
        loyalty: -4,
        resolve(game, chandra) {
          game.podSnipeUpTo(EIGHT_DAMAGE_DIVIDED, chandra.card.name, 2, 0);
        },
      },
    ],
    // a copy whose enter trigger runs (any time), or a hasty attacker before combat; else the mana and a card
    chooseLoyaltyAbility(game, chandra) {
      const target = game.creatureToMakeTokenCopyOf(chandra);
      const isCopyWorthIt =
        !!target && (!!rulesOf(target.card)?.onEnter || game.step === 'main1');
      return isCopyWorthIt ? '+1' : '+2';
    },
    atNextEndStep(game, copy) {
      removeHastyCopies(game, copy);
    },
  },
];
