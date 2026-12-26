/**
 * "Whenever you cast a spell" triggers (onWeCastSpell, run by GameCore.weCastSpell before the spell resolves): Ruric
 * Thar, Vivi Ornitier, Fire Lord Azula, Storm of Saruman, Prismari, Kykar, Hullbreaker Horror, Tomb of Horrors
 * Adventurer; Gale's "from your hand" (onWeCastInstantOrSorceryFromHand). What a blink or a bounce takes is the
 * deck's choice (blinkValue, creatureToBlinkUntilNextEndStep, the pod's snipe).
 */
import { colourCombinationKind } from '../cards/card-facts';
import { FLYING_SPIRIT } from '../cards/tokens';
import type { Answer } from '../game/answers';
import { bestCreatureToBlink, blink } from '../game/blink';
import type { GameCore } from '../game/game-core';
import { copySpell } from '../game/spell-copies';
import type { CardDef } from '../cards/cards';
import { rulesOf } from './card-rules';
import type { CardRules } from './card-rules';

/** Hullbreaker Horror's "return target nonland permanent to its owner's hand" (an opponent's, in a pod). */
export const BOUNCE_NONLAND_PERMANENT: Answer = {
  kind: 'removal',
  instant: false,
  hits: ['creature', 'artifact', 'enchantment', 'planeswalker'],
  how: 'bounce',
};

/** "Whenever you cast your second spell each turn": counted in our own turn only (Oji's: blink-and-dungeons.ts). */
export function isOurSecondSpellThisTurn(game: GameCore): boolean {
  return game.isOurTurn() && game.spellsCast === 2;
}

export const CAST_TRIGGERS: CardRules[] = [
  {
    // a noncreature spell: blink a creature of ours that has an enter trigger (Etali again). It may blink itself or a
    // noncreature permanent too (not modelled), and a creature that could still attack this turn loses its attack.
    names: ['Displacer Kitten'],
    onWeCastSpell(game, kitten, spell) {
      if (spell.isCreature) return;
      const target = bestCreatureToBlink(
        game,
        (creature) =>
          creature !== kitten &&
          !creature.isAnotherPlayersCard &&
          !!rulesOf(creature.card)?.onEnter,
      );
      if (!target) return;
      game.say(`${kitten.card.name} blinks`, target.card);
      blink(game, target);
    },
  },
  {
    names: ['Ruric Thar, the Unbowed'],
    // a player casts a noncreature spell: 6 damage to that player (an opponent's spell: opponent-cast-triggers.ts)
    onWeCastSpell(game, permanent, spell) {
      if (spell.isCreature) return;
      game.say(`${spell.name}: 6 damage to us from`, permanent.card);
      game.loseLife(6);
    },
  },
  {
    names: ['Vivi Ornitier'],
    // {0}: X mana in any combination of {U} and/or {R}, X her power; only in our turn, once each turn. No {T}: she
    // makes it the turn she enters and stays untapped (the use is counted in usesThisTurn). The payment uses her
    // last: she grows with each spell cast before.
    manaSourceKind(game, vivi) {
      const power = game.power(vivi);
      if (power <= 0 || !game.isOurTurn()) return null;
      return colourCombinationKind('UR', power);
    },
    hasManaAbilityWithoutTap: true,
    manaAbilityUsesEachTurn: 1,
    onWeCastSpell(game, vivi, spell) {
      // a noncreature spell: a +1/+1 counter on Vivi, 1 damage to each opponent
      if (spell.isCreature) return;
      game.addCounters(vivi, 1);
      game.drainEach(1);
    },
  },
  {
    names: ['Fire Lord Azula'],
    onWeCastSpell(game, azula, spell) {
      // a spell cast while she attacks is copied
      if (!azula.isAttacking) return;
      game.say(`  ${azula.card.name} copies`, spell);
      copySpell(game, spell);
    },
  },
  {
    names: ['Storm of Saruman'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the second spell of another player's turn isn't counted.
    onWeCastSpell(game, _permanent, spell) {
      // our second spell each turn: a copy that isn't legendary
      if (!isOurSecondSpellThisTurn(game)) return;
      copyAsNonlegendary(game, spell);
    },
  },
  {
    names: ['Prismari, the Inspiration'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: storm counts only our spells of our own turn.
    onWeCastSpell(game, permanent, spell) {
      // our instants and sorceries have storm: a copy for each spell cast before it this turn
      if (!spell.isInstantOrSorcery || !game.isOurTurn()) return;
      const stormCount = game.spellsCast - 1;
      if (stormCount <= 0) return;
      game.say(`  storm (${permanent.card.name}): ${stormCount}`);
      copySpell(game, spell, stormCount);
    },
  },
  {
    names: ['Kykar, Zephyr Awakener'],
    onWeCastSpell(game, kykar, spell) {
      // a noncreature spell: another creature of ours is exiled until the next end step, or a 1/1 flying Spirit
      if (spell.isCreature) return;
      const creature = game.creatureToBlinkUntilNextEndStep(kykar);
      if (creature)
        blink(game, creature, {
          returnsAtEndStep: true,
          inOpponentTurn: !game.isOurTurn(),
        });
      else game.createTokens(FLYING_SPIRIT);
    },
  },
  {
    names: ['Hullbreaker Horror'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: returning a spell isn't modelled.
    onWeCastSpell(game, permanent) {
      // a spell: a permanent of ours the deck wants to cast again (its loop), else return an opponent's best nonland
      // permanent to its owner's hand (a pod only)
      const ownPermanent = game.ownPermanentToReturnWithHullbreaker();
      if (ownPermanent && game.takeFromBattlefieldIfThere(ownPermanent)) {
        game.putCard(ownPermanent.card, 'hand');
        game.say(permanent.card, `returns ${ownPermanent.card.name} to hand`);
        return;
      }
      game.podSnipe(BOUNCE_NONLAND_PERMANENT, permanent.card.name);
    },
  },
  {
    names: ['Tomb of Horrors Adventurer'],
    // (its enter trigger, the initiative: blink-and-dungeons.ts)
    // CHECK WHEN ANOTHER DECK PLAYS IT: the second spell of another player's turn isn't counted.
    onWeCastSpell(game, _permanent, spell) {
      // our second spell each turn: copied, twice after a completed dungeon
      if (!isOurSecondSpellThisTurn(game)) return;
      copySpell(game, spell, game.completedDungeons > 0 ? 2 : 1);
    },
  },
  {
    names: ['Gale, Waterdeep Prodigy'],
    // an instant or sorcery cast from hand: we may cast a card of the other type from our graveyard (cast while the
    // trigger resolves, so a sorcery ignores its timing); cast from the graveyard, it is exiled afterwards
    // (castAndResolveInstantOrSorcery). Which card is the deck's choice.
    onWeCastInstantOrSorceryFromHand(game, _gale, spell) {
      const options = game.graveyard.filter(
        (card) =>
          (spell.isInstant ? card.isSorcery : card.isInstant) &&
          game.canPay(game.effectiveCost(card, null, true), true),
      );
      const chosen = game.instantOrSorceryToCastFromGraveyard(spell, options);
      if (chosen) game.castInstantOrSorcery(chosen, true);
    },
  },
];

/** Storm of Saruman's copy "isn't legendary": a legendary permanent's copy stays as a token. */
function copyAsNonlegendary(game: GameCore, spell: CardDef): void {
  if (spell.isInstantOrSorcery || !spell.types.has('legendary')) {
    copySpell(game, spell);
    return;
  }
  game.say('  token copy of', spell, '(not legendary)');
  game.enter(spell, 'token', { token: true });
}
