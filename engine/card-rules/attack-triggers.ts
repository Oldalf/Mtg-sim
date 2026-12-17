/**
 * Cards with attack triggers: a creature's own ("whenever this attacks") and our permanents' "whenever you attack".
 */
import * as C from '../cards/cards';
import {
  FIREBENDING_SOLDIER,
  LIFELINK_VAMPIRE,
  VAMPIRE,
} from '../cards/tokens';
import { firebendingOf } from '../game/firebending';
import { addCounterToEachVampire } from './aristocrats';
import type { GameCore } from '../game/game-core';
import type { CardRules } from './card-rules';

export const LEGIONS_LANDING = "Legion's Landing";

/** Firebender Ascension copies the firebending triggers from this many quest counters on. */
const FIREBENDER_QUEST_COUNTERS = 4;

/** Glissa Sunslayer's modes. */
export const GLISSA_DRAW = 'draw a card and lose 1 life';
export const GLISSA_DESTROY_ENCHANTMENT = 'destroy an enchantment';
export const GLISSA_REMOVE_COUNTERS = 'remove counters';

/** Tymna the Weaver's draw is taken while our life stays at least this high after paying (life matters to Ad Nauseam
 *  and Necropotence). */
const TYMNA_LIFE_KEPT = 10;

export const ATTACK_TRIGGERS: CardRules[] = [
  {
    // "At the beginning of your postcombat main phase, you may pay X life, where X is the number of opponents that were
    // dealt combat damage this turn. If you do, draw X cards." Taken right after combat damage, once a turn.
    names: ['Tymna the Weaver'],
    wantsEachOpponentHit: true,
    onOurCreaturesDealCombatDamage(game, tymna) {
      const opponentsHit = game.opponentsDealtCombatDamageThisTurn.length;
      if (opponentsHit === 0 || game.myLife - opponentsHit < TYMNA_LIFE_KEPT)
        return;
      if (!tymna.useLimitedAbility('draw')) return;
      game.say(tymna.card, `pays ${opponentsHit} life to draw ${opponentsHit}`);
      game.loseLife(opponentsHit);
      game.draw(opponentsHit);
    },
  },
  {
    names: ['Shoreline Looter'],
    // (its evasion is the deck's)
    onCombatDamageToPlayer(game) {
      game.draw(1);
      if (game.graveyard.length < 7) game.discard(1);
    },
  },
  {
    names: ['Looter il-Kor'],
    onCombatDamageToPlayer(game) {
      game.draw(1);
      game.discard(1);
    },
  },
  {
    names: ['Firebender Ascension'],
    onEnter(game) {
      game.createTokens(FIREBENDING_SOLDIER);
    },
    onWeAttack(game, permanent, attackers) {
      for (const attacker of attackers) {
        const firebending = firebendingOf(attacker);
        if (firebending === 0) continue;
        game.addOtherCounters(permanent, 1);
        if (permanent.otherCounters! >= FIREBENDER_QUEST_COUNTERS) {
          game.pool.R += firebending;
          game.say(`  ${permanent.card.name} copies firebending`);
        }
      }
    },
  },
  {
    names: ['Archon of Cruelty'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: only a creature is sacrificed, never a planeswalker.
    onEnter(game) {
      archonStrikes(game);
    },
    onAttacks(game) {
      archonStrikes(game);
    },
  },
  {
    names: ['Alesha, Who Laughs at Fate'],
    onAttacks(game, permanent) {
      game.addCounters(permanent, 1);
    },
    onEndStep(game, permanent) {
      // raid: a creature card with mana value up to her power comes back
      if (!game.attacked) return;
      const creature = game.bestCreatureInGraveyard(
        (card) => card.manaValue <= game.power(permanent),
      );
      if (creature) game.reanimate(creature);
    },
  },
  {
    names: ['Raph & Mikey, Troublemakers'],
    onAttacks(game) {
      // the first creature card from the top enters tapped and attacking
      const creature = game.revealUntilCreature();
      return creature
        ? [game.enter(creature, 'library', { tapped: true })]
        : [];
    },
  },
  {
    names: ['Glissa Sunslayer'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the counters it removes are only the -1/-1 counters on our permanents.
    // "Choose one": which is the deck's choice (chooseMode)
    onCombatDamageToPlayer(game, permanent) {
      const mode = game.chooseMode(permanent.card, [
        GLISSA_DRAW,
        GLISSA_DESTROY_ENCHANTMENT,
        GLISSA_REMOVE_COUNTERS,
      ]);
      if (mode === GLISSA_DRAW) {
        game.draw(1);
        game.loseLife(1);
      } else if (mode === GLISSA_DESTROY_ENCHANTMENT)
        game.podSnipe(
          {
            kind: 'removal',
            instant: false,
            hits: ['enchantment'],
            how: 'destroy',
            count: 1,
          },
          permanent.card.name,
        );
      else removeNegativeCounters(game);
    },
  },
  {
    names: ['Thantis, the Warweaver'],
    // (all creatures attacking each combat is the pod's: makesAllCreaturesAttack)
    onCreaturesAttackUs(game, permanent, attackerCount) {
      game.addCounters(permanent, attackerCount);
    },
  },
  {
    names: ['Beastmaster Ascension'],
    onWeAttack(game, permanent, attackers) {
      // a quest counter for each attacking creature
      game.addCounters(permanent, attackers.length);
    },
    powerAndToughnessBonus(_game, permanent) {
      return permanent.counters >= 7 ? 5 : 0;
    },
  },
  {
    names: ['Edgar Markov'],
    onAttacks(game) {
      addCounterToEachVampire(game);
    },
    // eminence: another Vampire spell makes a 1/1 Vampire
    eminenceOnWeCastSpell(game, edgar, spell) {
      if (spell.name !== edgar.name && C.hasCreatureType(spell, 'Vampire'))
        game.createTokens(VAMPIRE);
    },
  },
  {
    names: ['Preacher of the Schism'],
    onAttacks(game) {
      // a Vampire when we attack the player with the most life (we assume the opponent with the most life), a card
      // (and 1 life) when we have the most life
      const mostOpponentLife = Math.max(...game.life);
      if (mostOpponentLife >= game.myLife) game.createTokens(LIFELINK_VAMPIRE);
      if (game.myLife >= mostOpponentLife) {
        game.draw(1);
        game.loseLife(1);
      }
    },
  },
  {
    names: ['Vampire Gourmand'],
    onAttacks(game, permanent) {
      // may sacrifice another creature (an untapped token) to draw a card
      const fodder = game
        .creatures()
        .find(
          (creature) =>
            creature !== permanent && creature.token && !creature.tapped,
        );
      if (!fodder) return;
      game.sacrifice(fodder);
      game.draw(1);
    },
  },
  {
    names: [LEGIONS_LANDING],
    // CHECK WHEN ANOTHER DECK PLAYS IT: Adanto's {2}{W}, {T}: a 1/1 lifelink Vampire is not modelled.
    // Adanto, the First Fort taps for {W}
    manaSourceKind: (_game, permanent) => (permanent.transformed ? 'W' : null),
    onEnter(game) {
      game.createTokens(LIFELINK_VAMPIRE);
    },
    onWeAttack(game, permanent, attackers) {
      // becomes Adanto, the First Fort (a land that makes {W}) when we attack with three or more creatures
      if (attackers.length < 3 || permanent.transformed) return;
      permanent.transformed = true;
      game.say("  Legion's Landing transforms");
    },
  },
];

/** Removes up to three -1/-1 counters from our creature that has the most (a persisted creature can persist again). */
function removeNegativeCounters(game: GameCore): void {
  const weakened = game.battlefield.filter(
    (permanent) => permanent.counters < 0,
  );
  if (!weakened.length) return;
  const worst = weakened.reduce((first, second) =>
    second.counters < first.counters ? second : first,
  );
  worst.counters = Math.min(0, worst.counters + 3);
}

/** Archon of Cruelty: the target opponent sacrifices a creature, discards a card and loses 3 life; we draw a card and
 *  gain 3 life. */
function archonStrikes(game: GameCore): void {
  // countered (Siren Stormtamer), the whole trigger does nothing
  const target = game.targetOpponentFor('Archon of Cruelty', 3);
  if (target === null) return;
  game.opponentSacrificesCreature(target, 'Archon of Cruelty');
  game.opponentDiscards(target, 1, 'Archon of Cruelty');
  game.damageOpponent(target, 3);
  game.draw(1);
  game.gainLife(3);
}
