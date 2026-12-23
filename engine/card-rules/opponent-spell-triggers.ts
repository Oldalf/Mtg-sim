/**
 * Draw engines that trigger on an opponent's spell (a pod: GameCore.onOpponentCast). The caster may pay to stop the
 * draw: it pays when it has the mana left after its spell, as for Rhystic Study (opponent-cast-triggers.ts). A
 * goldfish game has no opponents who cast spells.
 *   Esper Sentinel: each opponent's first noncreature spell each turn, a draw unless it pays {X} (X its power).
 *   Mystic Remora: each noncreature spell, a draw unless its caster pays {4}; cumulative upkeep {1}.
 *   Kraum, Ludevic's Opus: each opponent's second spell each turn, a draw (no payment).
 */
import { Cost } from '../cards/cards';
import type { CardDef } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import type { CardRules } from './card-rules';

/** Mystic Remora is kept while its upkeep costs at most this much (its age counters). */
const MOST_REMORA_UPKEEP = 3;

/** The key of "the first noncreature spell each turn" of one opponent, in the watcher's usesThisTurn. */
export const firstNoncreatureSpellOf = (casterSlot: number) =>
  `first noncreature spell of opponent ${casterSlot}`;

/** Is this the opponent's first noncreature spell this turn (counted on our permanent)? */
export function isFirstNoncreatureSpellThisTurn(
  permanent: Permanent,
  spell: CardDef,
  casterSlot: number,
): boolean {
  return (
    !spell.isCreature &&
    permanent.useLimitedAbility(firstNoncreatureSpellOf(casterSlot))
  );
}

/** We draw unless the caster pays this much. */
function drawUnlessCasterPays(
  game: GameCore,
  permanent: Permanent,
  spell: CardDef,
  caster: GameCore,
  amount: number,
): void {
  if (
    amount > 0 &&
    caster.isWorthPayingToStopADraw(amount) &&
    caster.pay(new Cost(amount), false)
  ) {
    game.say(`${spell.name} was cast: it pays {${amount}} for`, permanent.card);
    return;
  }
  game.say(`${spell.name} was cast: we draw from`, permanent.card);
  game.draw(1);
}

export const OPPONENT_SPELL_TRIGGERS: CardRules[] = [
  {
    names: ['Esper Sentinel'],
    onOpponentCasts(game, sentinel, spell, caster, casterSlot) {
      if (!isFirstNoncreatureSpellThisTurn(sentinel, spell, casterSlot)) return;
      drawUnlessCasterPays(game, sentinel, spell, caster, game.power(sentinel));
    },
  },
  {
    // the upkeep is paid in a pod while it is small; a goldfish game has no spells to draw from: sacrificed
    names: ['Mystic Remora'],
    onUpkeep(game, remora) {
      const age = (remora.otherCounters ?? 0) + 1;
      remora.otherCounters = age;
      const isKept =
        game.inArena() &&
        age <= MOST_REMORA_UPKEEP &&
        game.pay(new Cost(age), false);
      if (isKept) {
        game.say(remora.card, `cumulative upkeep {${age}} paid`);
        return;
      }
      game.say(remora.card, 'is sacrificed (cumulative upkeep not paid)');
      game.sacrifice(remora);
    },
    onOpponentCasts(game, remora, spell, caster) {
      if (spell.isCreature) return;
      drawUnlessCasterPays(game, remora, spell, caster, 4);
    },
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: the spells are counted from when Kraum is on the battlefield, not from the
    // turn's start
    names: ["Kraum, Ludevic's Opus"],
    onOpponentCasts(game, kraum, spell, _caster, casterSlot) {
      const spellOfOpponent = `spell of opponent ${casterSlot}`;
      if (!kraum.useLimitedAbility(spellOfOpponent, 2)) return;
      if (kraum.timesUsedThisTurn(spellOfOpponent) < 2) return;
      game.say(
        `${spell.name} was an opponent's second spell: we draw from`,
        kraum.card,
      );
      game.draw(1);
    },
  },
];
