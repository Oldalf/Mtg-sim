/** Checks of the pod's shared blocking rule on hand-built combats. Run: npm run pod -- --test */
import { Evasion, Fighter, Permanent } from '../game/game-types';
import { assignBlocks, duel } from './pod-blocking';
import { printEachCheck } from '../testing/checks';

let nextPermanentId = 0;
/** A creature: f("Bear", 2, 2). opts: evasion, air (flying or reach), deathtouch, value (default 10 + 10 x power), commander. */
function makeFighter(
  name: string,
  power: number,
  toughness: number,
  overrides: Partial<Fighter> & { evasion?: Evasion } = {},
): Fighter {
  return {
    permanent: { id: nextPermanentId++ } as unknown as Permanent,
    name,
    power,
    toughness,
    evasion: 'none',
    air: false,
    deathtouch: false,
    value: 10 + 10 * power,
    commander: false,
    ...overrides,
  };
}

export function runPodBlockingTests(): boolean {
  const { check, haveAllPassed } = printEachCheck();
  /** Who blocks each attacker (null = nobody), at this life. */
  const blocks = (attackers: Fighter[], blk: Fighter[], life = 40) =>
    assignBlocks(
      attackers,
      blk,
      life,
      (open) =>
        open.reduce((total, fighter) => total + fighter.power, 0) >= life,
    ).map((fighter) => (fighter ? fighter.name : null));
  const token = { value: 5 };

  check(
    'a blocker that survives and kills blocks',
    blocks([makeFighter('Bear', 2, 2)], [makeFighter('Giant', 4, 4)]),
    ['Giant'],
  );
  check(
    "a wall that survives blocks even if it can't kill",
    blocks([makeFighter('Bear', 2, 2)], [makeFighter('Wall', 0, 4)]),
    ['Wall'],
  );
  check(
    'no block that only loses the blocker (life is high)',
    blocks([makeFighter('Giant', 4, 4)], [makeFighter('Bear', 2, 2)]),
    [null],
  );
  check(
    'a trade when the blocker is worth less',
    blocks(
      [makeFighter('Ogre', 4, 2, { value: 50 })],
      [makeFighter('Bear', 2, 2, { value: 30 })],
    ),
    ['Bear'],
  );
  check(
    'no trade when the blocker is worth more',
    blocks(
      [makeFighter('Elf', 2, 2, { value: 20 })],
      [makeFighter('Engine', 2, 2, { value: 60 })],
    ),
    [null],
  );
  check(
    'a deathtouch blocker trades with a big attacker',
    blocks(
      [makeFighter('Titan', 6, 6, { value: 70 })],
      [makeFighter('Snake', 1, 1, { deathtouch: true, ...token })],
    ),
    ['Snake'],
  );
  check(
    "a deathtouch attacker: no 'safe' block",
    blocks(
      [makeFighter('Asp', 1, 1, { deathtouch: true, value: 20 })],
      [makeFighter('Giant', 4, 4, { value: 60 })],
    ),
    [null],
  );
  check(
    'flying: only flying or reach blocks',
    blocks(
      [makeFighter('Drake', 2, 2, { evasion: 'flying' })],
      [makeFighter('Giant', 4, 4), makeFighter('Spider', 1, 3, { air: true })],
    ),
    ['Spider'],
  );
  check(
    'unblockable is never blocked, even when lethal',
    blocks(
      [makeFighter('Blade', 5, 1, { evasion: 'unblockable' })],
      [makeFighter('Giant', 4, 4)],
      5,
    ),
    [null],
  );
  check(
    "skulk: a creature with greater power can't block",
    blocks(
      [makeFighter('Gollum', 1, 2, { evasion: 'skulk' })],
      [makeFighter('Giant', 4, 4)],
    ),
    [null],
  );
  check(
    'skulk: a creature with equal or less power can',
    blocks(
      [makeFighter('Gollum', 1, 2, { evasion: 'skulk' })],
      [makeFighter('Wall', 0, 4)],
    ),
    ['Wall'],
  );
  check(
    'legendary (Midnight Pathlighter): only a legendary creature blocks',
    blocks(
      [
        makeFighter('Wizard', 2, 3, { evasion: 'legendary' }),
        makeFighter('Paladin', 3, 3, { evasion: 'legendary' }),
      ],
      [
        makeFighter('Giant', 4, 4),
        makeFighter('Commander', 4, 4, { legendary: true }),
      ],
    ),
    [null, 'Commander'],
  );
  check(
    'lethal: chump the biggest attacker with the cheapest creature',
    blocks(
      [makeFighter('Giant', 6, 6), makeFighter('Bear', 2, 2)],
      [
        makeFighter('Elf', 1, 1, { value: 20 }),
        makeFighter('Commander', 1, 1, { value: 130, commander: true }),
      ],
      7,
    ),
    ['Elf', null],
  );
  check(
    'lethal: even the commander chumps when that is what it takes',
    blocks(
      [makeFighter('Giant', 6, 6), makeFighter('Ogre', 5, 5)],
      [
        makeFighter('Elf', 1, 1, { value: 20 }),
        makeFighter('Commander', 1, 1, { value: 130, commander: true }),
      ],
      5,
    ),
    ['Elf', 'Commander'],
  );
  check(
    "not lethal, life stays high: the token doesn't chump",
    blocks(
      [makeFighter('Giant', 6, 6)],
      [makeFighter('Zombie', 2, 2, token)],
      30,
    ),
    [null],
  );
  check(
    'life would drop to 10 or less: a token chumps',
    blocks(
      [makeFighter('Giant', 6, 6)],
      [makeFighter('Zombie', 2, 2, token)],
      15,
    ),
    ['Zombie'],
  );
  check(
    "life would drop to 10 or less: a valuable creature doesn't chump",
    blocks(
      [makeFighter('Giant', 6, 6)],
      [makeFighter('Engine', 1, 1, { value: 50 })],
      15,
    ),
    [null],
  );
  check(
    'an 8-power attacker is chumped by a token at any life',
    blocks(
      [makeFighter('Kraken', 8, 8)],
      [makeFighter('Zombie', 2, 2, token)],
      40,
    ),
    ['Zombie'],
  );
  check(
    'one blocker blocks one attacker (the biggest it can safely stop)',
    blocks(
      [makeFighter('Bear', 2, 2), makeFighter('Ogre', 3, 3)],
      [makeFighter('Giant', 4, 4)],
    ),
    [null, 'Giant'],
  );

  // ---- first strike, menace
  check(
    'first strike: the attacker kills the blocker before it deals damage',
    duel(
      makeFighter('Knight', 2, 2, { first: true }),
      makeFighter('Bear', 2, 2),
    ),
    { attackerDies: false, blockerDies: true },
  );
  check(
    'first strike on the blocker',
    duel(
      makeFighter('Bear', 2, 2),
      makeFighter('Knight', 2, 2, { first: true }),
    ),
    { attackerDies: true, blockerDies: false },
  );
  check(
    "first strike that doesn't kill: normal damage both ways",
    duel(
      makeFighter('Squire', 1, 1, { first: true }),
      makeFighter('Bear', 2, 2),
    ),
    { attackerDies: true, blockerDies: false },
  );
  check(
    'no block into a first striker that would kill the blocker first',
    blocks(
      [makeFighter('Knight', 3, 1, { first: true })],
      [makeFighter('Bear', 2, 2)],
    ),
    [null],
  );
  check(
    "menace: one blocker can't block",
    blocks(
      [makeFighter('Rogue', 2, 2, { menace: true })],
      [makeFighter('Giant', 4, 4)],
    ),
    [null],
  );
  check(
    'menace: two blockers can',
    blocks(
      [makeFighter('Rogue', 2, 2, { menace: true })],
      [makeFighter('Giant', 4, 4), makeFighter('Elf', 1, 1)],
    ),
    ['Giant'],
  );
  check(
    '... and both are used up',
    blocks(
      [makeFighter('Rogue', 2, 2, { menace: true }), makeFighter('Bear', 2, 2)],
      [makeFighter('Giant', 4, 4), makeFighter('Elf', 1, 1)],
    ),
    ['Giant', null],
  );

  return haveAllPassed();
}
