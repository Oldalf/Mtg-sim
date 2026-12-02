/**
 * Doublers: more tokens, counters or mana while they are on the battlefield (GameCore.createTokens, addCounters, tap).
 */
import type { CardRules } from './card-rules';

export const DOUBLERS: CardRules[] = [
  {
    names: ['Doubling Season'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: a saga's lore counters are not doubled.
    tokenMultiplier: () => 2,
    counterMultiplier: () => 2,
  },
  {
    names: ['Parallel Lives'],
    tokenMultiplier: () => 2,
  },
  {
    names: ['Nyxbloom Ancient'],
    manaMultiplier: () => 3,
  },
];
