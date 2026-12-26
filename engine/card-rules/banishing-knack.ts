/**
 * Banishing Knack and Retraction Helix: until end of turn a creature gains "{T}: Return target nonland permanent to its
 * owner's hand". The deck picks the creature (GameCore.castInstantOrSorceryChoosing) and passes the permanent of ours to
 * return as the ability's `chosen`; without one, an opponent's best permanent goes (a pod). With Valley Floodcaller
 * (flash.ts) as the creature, each noncreature spell cast untaps it: a cheap artifact is returned and cast endlessly.
 */
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import type { ActivatedAbility, CardRules } from './card-rules';
import { BOUNCE_NONLAND_PERMANENT } from './cast-triggers';

export const BANISHING_KNACK = 'Banishing Knack';
export const RETRACTION_HELIX = 'Retraction Helix';
/** The name of the ability the creature gains. */
export const RETURN_NONLAND_PERMANENT = 'return a nonland permanent';

const RETURN_ABILITY: ActivatedAbility = {
  name: RETURN_NONLAND_PERMANENT,
  tapsIt: true,
  canActivate: (_game, _creature, chosen) =>
    chosen.every((permanent) => permanent.land === null),
  resolve(game, creature, chosen) {
    const [ownPermanent] = chosen;
    if (!ownPermanent) {
      game.podSnipe(BOUNCE_NONLAND_PERMANENT, creature.card.name);
      return;
    }
    if (!game.takeFromBattlefieldIfThere(ownPermanent)) return;
    if (!ownPermanent.token) game.putCard(ownPermanent.card, 'hand'); // (a token is gone)
    game.say(creature.card, `returns ${ownPermanent.card.name} to hand`);
  },
};

/** The deck's pick, or else a creature of ours that can tap now. */
function creatureThatGainsTheAbility(game: GameCore): Permanent | null {
  return (
    game.permanentChosenForSpell ??
    game.creatures().find((creature) => !creature.sick && !creature.tapped) ??
    null
  );
}

export const BANISHING_KNACK_RULES: CardRules[] = [
  {
    names: [BANISHING_KNACK, RETRACTION_HELIX],
    resolve(game) {
      const creature = creatureThatGainsTheAbility(game);
      if (creature && game.battlefield.includes(creature))
        game.giveUntilEndOfTurn(creature, { abilities: [RETURN_ABILITY] });
    },
  },
];
