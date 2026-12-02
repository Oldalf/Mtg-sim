/**
 * The Moonfolk of Saviors of Kamigawa: "{N}, Return M lands you control to their owner's hand: an effect". The deck
 * picks the lands (`chosen`, else GameCore.landsToReturnFor) and decides when to activate (RETURN_LANDS). Patron of
 * the Moon's offering is engine/game/offering.ts.
 */
import { FLYING_ILLUSION } from '../cards/tokens';
import type { Answer } from '../game/answers';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import { copySpell } from '../game/spell-copies';
import type { CardRules } from './card-rules';

/** The name of every Moonfolk's land-returning ability (GameCore.activateAbility). */
export const RETURN_LANDS = 'return lands';

/** Soratami Mirror-Mage's ability: return target creature to its owner's hand. */
const BOUNCE_A_CREATURE: Answer = {
  kind: 'removal',
  instant: true,
  hits: ['creature'],
  how: 'bounce',
};
/** A pod: only a creature its owner values at least this much is worth three lands and {3}. */
const MIRROR_MAGE_TARGET_MINIMUM_VALUE = 50;

/** A Moonfolk's ability: pay `manaCost` and return `landCount` lands of ours to hand, then `effect`. */
function returnLandsAbility(
  names: string[],
  manaCost: string,
  landCount: number,
  effect: (game: GameCore, moonfolk: Permanent) => void,
  canActivate?: (game: GameCore) => boolean,
): CardRules {
  return {
    names,
    activatedAbilities: [
      {
        name: RETURN_LANDS,
        manaCost,
        canActivate: (game, _moonfolk, chosen) =>
          (chosen.length
            ? areLandsToReturn(game, chosen, landCount)
            : game.landsOnBattlefield().length >= landCount) &&
          (canActivate?.(game) ?? true),
        resolve(game, moonfolk, chosen) {
          const lands = chosen.length
            ? chosen
            : game.landsToReturnFor(moonfolk, landCount);
          for (const land of lands) {
            game.takeFromBattlefieldIfThere(land);
            game.putCard(land.card, 'hand');
          }
          game.say(
            `${moonfolk.card.name.split(',')[0]}: return`,
            ...lands.map((land) => land.card),
          );
          effect(game, moonfolk);
        },
      },
    ],
  };
}

/** The deck's pick for the cost: `landCount` lands on our battlefield. */
function areLandsToReturn(
  game: GameCore,
  lands: Permanent[],
  landCount: number,
): boolean {
  return (
    lands.length === landCount &&
    lands.every((land) => land.land !== null && game.battlefield.includes(land))
  );
}

export const MOONFOLK: CardRules[] = [
  returnLandsAbility(['Meloku the Clouded Mirror'], '{1}', 1, (game) => {
    game.createTokens(FLYING_ILLUSION);
  }),
  returnLandsAbility(['Oboro Breezecaller'], '{2}', 1, (game, moonfolk) => {
    // untap target land (the deck picks: landToUntapFor)
    const land = game.landToUntapFor(moonfolk);
    if (land) land.tapped = false;
  }),
  returnLandsAbility(['Soratami Cloudskater'], '{2}', 1, (game) => {
    game.draw(1);
    game.discard(1);
  }),
  returnLandsAbility(['Soratami Mindsweeper'], '{2}', 1, (game) => {
    // target player mills two (the deck picks: opponentToMill)
    const slot = game.opponentToMill();
    if (slot !== null) game.millOpponent(slot, 2);
  }),
  returnLandsAbility(
    ['Uyo, Silent Prophet'],
    '{2}',
    2,
    (game) => {
      // copy target instant or sorcery spell we control: the one being cast ('copy' tells a rule that the copy
      // doesn't pay the spell's costs again: Harrow's land)
      const spell = game.instantOrSorceryBeingCast!;
      copySpell(game, spell.card, 1, spell.mode ?? 'copy');
    },
    (game) => game.instantOrSorceryBeingCast !== null,
  ),
  returnLandsAbility(['Soratami Mirror-Mage'], '{3}', 3, (game, moonfolk) => {
    // return target creature to its owner's hand (a pod only)
    game.podSnipeUpTo(
      BOUNCE_A_CREATURE,
      moonfolk.card.name,
      1,
      MIRROR_MAGE_TARGET_MINIMUM_VALUE,
    );
  }),
  // CHECK WHEN ANOTHER DECK PLAYS IT: countering a spell unless its controller pays {3} isn't modelled.
  returnLandsAbility(['Soratami Savant'], '{3}', 1, () => {}),
  // CHECK WHEN ANOTHER DECK PLAYS IT: their effects aren't modelled (tap target land; a land becomes a basic land
  // type; a creature with power 2 or less can't be blocked; a creature gets -X/-0; a creature of ours gains shroud).
  returnLandsAbility(
    ['Floodbringer', 'Moonbow Illusionist'],
    '{2}',
    1,
    () => {},
  ),
  returnLandsAbility(
    ['Soratami Mirror-Guard', 'Oboro Envoy'],
    '{2}',
    1,
    () => {},
  ),
  returnLandsAbility(['Soratami Rainshaper'], '{3}', 1, () => {}),
  {
    names: ['Patron of the Moon'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its "{1}: put up to two land cards from your hand onto the battlefield tapped"
    // is Aesi's land drops (decks/aesi/land-drops.ts), not an engine rule.
    offeringType: 'Moonfolk',
  },
];
