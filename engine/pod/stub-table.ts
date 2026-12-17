import { Arena } from '../game/game-types';

/** A pod table for a hand-built test game: real, our turn, these calls; every other call does nothing. */
export function stubTable(calls: Record<string, unknown>): Arena {
  const tableCalls: Record<string, unknown> = {
    real: () => true,
    go: () => true,
    isTurnOf: () => true,
    ...calls,
  };
  return new Proxy(tableCalls, {
    get: (allCalls, name: string) => allCalls[name] ?? (() => undefined),
  }) as unknown as Arena;
}
