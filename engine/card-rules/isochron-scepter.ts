/**
 * Isochron Scepter and Dramatic Reversal. The deck chooses what the Scepter exiles
 * (GameCore.cardToExileWithIsochronScepter) and when to activate it (GameCore.activateAbility). With Reversal exiled
 * and two mana from nonland permanents the Scepter untaps itself: endless spells cast, and endless mana with three.
 */
import type { CardDef } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import { areArtifactAbilitiesStopped } from '../game/stax-effects';
import type { CardRules } from './card-rules';

export const ISOCHRON_SCEPTER = 'Isochron Scepter';
export const DRAMATIC_REVERSAL = 'Dramatic Reversal';
/** The name of the Scepter's ability. */
export const COPY_EXILED_CARD = 'copy the exiled card';
const MOST_MANA_VALUE_EXILED = 2;

/** The instant cards in hand the Scepter may exile. */
export const cardsForIsochronScepter = (game: GameCore): CardDef[] =>
  game.hand.filter(
    (card) => card.isInstant && card.manaValue <= MOST_MANA_VALUE_EXILED,
  );

const exiledCard = (scepter: Permanent): CardDef | undefined =>
  scepter.cardsExiledWithIt?.[0];

export const ISOCHRON_SCEPTER_RULES: CardRules[] = [
  {
    names: [ISOCHRON_SCEPTER],
    onEnter(game, scepter) {
      const options = cardsForIsochronScepter(game);
      const card = options.length
        ? game.cardToExileWithIsochronScepter(options)
        : null;
      if (!card) return;
      game.takeCard(card, 'hand');
      game.putCard(card, 'exile');
      scepter.cardsExiledWithIt = [card];
      game.say(scepter.card, `exiles ${card.name}`);
    },
    activatedAbilities: [
      {
        // {2}, {T}: copy the exiled card; we may cast the copy without paying its mana cost
        name: COPY_EXILED_CARD,
        manaCost: '{2}',
        tapsIt: true,
        canActivate: (game, scepter) =>
          exiledCard(scepter) !== undefined &&
          !areArtifactAbilitiesStopped(game),
        resolve(game, scepter) {
          game.castCopyWithoutPaying(exiledCard(scepter)!, ISOCHRON_SCEPTER);
        },
      },
    ],
  },
  {
    // untap all nonland permanents we control
    names: [DRAMATIC_REVERSAL],
    resolve(game) {
      for (const permanent of game.battlefield)
        if (permanent.land === null) permanent.tapped = false;
    },
  },
];
