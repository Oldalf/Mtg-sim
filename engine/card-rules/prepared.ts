/** Prepared creatures (what prepares them again) and the spells on their backs (engine/game/prepared.ts casts them). */
import type { CardRules } from './card-rules';
import { hasCreatureType } from '../cards/cards';
import { becomePrepared } from '../game/prepared';
import { blinkBestCreature } from '../game/blink';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';

/** Our other untapped creatures, the ones we value least first. */
function otherUntappedCreatures(game: GameCore, permanent: Permanent) {
  return game
    .creatures()
    .filter((creature) => creature !== permanent && !creature.tapped)
    .sort(
      (first, second) =>
        game.battlefieldValue(first.card) - game.battlefieldValue(second.card),
    );
}

export const PREPARED: CardRules[] = [
  {
    names: ['Harmonized Trio'],
    // {T}, tap two untapped creatures we control (the deck picks them, else the two we value least): it becomes
    // prepared (its spell, Brainstorm, is cast with GameCore.castPreparedSpell)
    activatedAbilities: [
      {
        name: 'prepare',
        tapsIt: true,
        canActivate: (game, trio, chosen) =>
          (chosen.length ? chosen : otherUntappedCreatures(game, trio))
            .length >= 2,
        resolve(game, trio, chosen) {
          const tapped = (
            chosen.length ? chosen : otherUntappedCreatures(game, trio)
          ).slice(0, 2);
          for (const creature of tapped) creature.tapped = true;
          becomePrepared(game, trio);
        },
      },
    ],
  },
  {
    names: ['Emeritus of Woe'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: only our own creatures dying count (in a pod, other players' do too)
    onEndStep(game, permanent) {
      if (game.creaturesDiedThisTurn >= 2) becomePrepared(game, permanent);
    },
  },
  {
    names: ['Scheming Silvertongue'],
    onOurSecondMainPhase(game, permanent) {
      if (game.lifeGainedThisTurn >= 2) becomePrepared(game, permanent);
    },
  },
  {
    names: ['Grave Researcher'],
    onUpkeep(game, permanent) {
      game.scry(1, true); // surveil 1
      if (game.creaturesInGraveyard() >= 3) becomePrepared(game, permanent);
    },
  },
  {
    names: ['Emeritus of Ideation'],
    onAttacks(game, permanent) {
      if (permanent.isPrepared) return; // exiling would gain nothing
      const cardsToExile = game.cardsToExileFromGraveyard(8);
      if (!cardsToExile) return;
      for (const card of cardsToExile)
        game.moveCard(card, 'graveyard', 'exile');
      becomePrepared(game, permanent);
    },
  },
  {
    names: ['Sign in Blood'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: "target player": always us (an opponent at 2 life could be the target)
    resolve(game) {
      game.draw(2);
      game.loseLife(2);
    },
  },
  {
    names: ['Reanimate'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: "from a graveyard": ours only
    resolve(game) {
      const creature = game.bestCreatureInGraveyard();
      if (!creature) return;
      game.reanimate(creature);
      game.loseLife(creature.manaValue);
    },
  },
  {
    names: ['All Aboard'],
    resolve(game) {
      blinkBestCreature(
        game,
        (creature) => !hasCreatureType(creature.card, 'Pilot'),
      );
    },
  },
  {
    names: ['Ancestral Recall'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: "target player": always us
    resolve(game) {
      game.draw(3);
    },
  },
];
