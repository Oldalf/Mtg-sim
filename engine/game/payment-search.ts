/**
 * When pay()'s greedy order fails (game-core.ts: tap the best source for what we are short of, again and again),
 * a cost may still be payable in another order: a dual land made the wrong colour, a filter Signet needed feeding.
 * Then, if the untapped sources could pay the cost at all (couldPayAtAll, a quick count), payBySearch tries the
 * sources one by one: which to tap, and for a source of more than one colour which colour it makes. It stops at
 * the first way that pays, and gives up after a fixed number of tries.
 */
import {
  FILTER_COLOURS,
  isFilterKind,
  parseColourCombinationKind,
} from '../cards/card-facts';
import { Cost } from '../cards/cards';
import * as C from '../cards/cards';
import type { GameCore } from './game-core';
import { rulesOf } from '../card-rules/card-rules';
import { Permanent } from './game-types';
import { manaSourceKindIfFedGreen, unmarkManaSourceUsed } from './mana-payment';

/** How many tries the search makes before it gives up. */
const SEARCH_TRIES = 2000;
const COLOURS = ['W', 'U', 'B', 'R', 'G'] as const;
type Colour = (typeof COLOURS)[number];

/** The pips of a colour in a cost. */
function pipsOf(cost: Cost, colour: Colour): number {
  return {
    W: cost.white,
    U: cost.blue,
    B: cost.black,
    R: cost.red,
    G: cost.green,
  }[colour];
}

/** The untapped sources a payment could tap (filter sources last: they need a mana from the others). */
function untappedSources(
  game: GameCore<unknown>,
  isInstantOrSorcery: boolean,
): Permanent[] {
  const sources = game.battlefield.filter((permanent) => {
    if (permanent.tapped) return false;
    const kind = manaSourceKindIfFedGreen(game, permanent);
    return kind !== null && (kind !== 'S' || isInstantOrSorcery);
  });
  // (Selvala too: her {G} comes from the others)
  const isFilter = (permanent: Permanent) =>
    isFilterKind(game.manaSourceKind(permanent)) ||
    !!rulesOf(permanent.card)?.manaAbilityCostsGreen;
  return [
    ...sources.filter((permanent) => !isFilter(permanent)),
    ...sources.filter(isFilter),
  ];
}

/** Can this source make a mana of this colour? */
export function canMake(
  game: GameCore<unknown>,
  permanent: Permanent,
  colour: Colour,
): boolean {
  const kind = manaSourceKindIfFedGreen(game, permanent) ?? '';
  if (permanent.land?.pain) return C.landMakes(permanent.card, colour);
  if (kind === colour) return true;
  if (kind === 'A') return game.colors.includes(colour);
  if (kind === 'UB') return colour === 'U' || colour === 'B';
  if (isFilterKind(kind)) return FILTER_COLOURS[kind].includes(colour);
  if (kind === 'GU') return colour === 'G' || colour === 'U';
  if (/^A\d+$/.test(kind) || kind === 'AA') return true;
  const combination = parseColourCombinationKind(kind);
  if (combination) return combination.colours.includes(colour);
  if (kind.startsWith('+')) return kind.includes(colour);
  return kind.includes('/') && kind.includes(colour);
}

/** How much mana a source adds when tapped (a filter source: one more than it is fed). */
function manaOf(game: GameCore<unknown>, permanent: Permanent): number {
  const kind = manaSourceKindIfFedGreen(game, permanent) ?? '';
  let mana = 1;
  if (kind === 'C2' || kind === 'UB' || kind === 'GU' || kind === 'AA')
    mana = 2;
  else if (/^[CA]\d+$/.test(kind)) mana = parseInt(kind.slice(1), 10);
  else if (kind.startsWith('+')) mana = kind.length - 1;
  else if (parseColourCombinationKind(kind))
    mana = parseColourCombinationKind(kind)!.count;
  if (permanent.land !== null) {
    if (game.islandTyped(permanent)) mana += game.highTidesThisTurn;
    if (game.swampTyped(permanent)) mana += game.muck;
  } else if (game.mayHaveStaticEffects)
    // what our other permanents add when it is tapped (Kinnan, Badgermole Cub)
    for (const other of game.battlefield)
      if (other !== permanent)
        mana +=
          rulesOf(other.card)?.extraManaWhenTapped?.(game, other, permanent) ??
          0;
  return mana;
}

/** The greedy order ran out of a colour (or of hybrid {U/B}, "H"): another order can only help if a source it tapped
 *  for something else could have made that colour (or it tapped a filter source, which another order may feed). */
export function couldOtherOrderHelp(
  game: GameCore<unknown>,
  tapped: Permanent[],
  short: string,
): boolean {
  const colours: Colour[] =
    short === 'H' ? ['U', 'B'] : COLOURS.filter((colour) => colour === short);
  return tapped.some(
    (source) =>
      isFilterKind(game.manaSourceKind(source)) ||
      colours.some((colour) => canMake(game, source, colour)),
  );
}

/** The mana of a colour that tapping the sources adds on top of their own: High Tide's U from Islands, Bubbling
 *  Muck's B from Swamps (whatever colour the land was tapped for). */
function bonusMana(
  game: GameCore<unknown>,
  sources: Permanent[],
  colour: Colour,
): number {
  if (colour === 'U')
    return (
      game.highTidesThisTurn *
      sources.filter((source) => game.islandTyped(source)).length
    );
  if (colour === 'B')
    return (
      game.muck * sources.filter((source) => game.swampTyped(source)).length
    );
  return 0;
}

/** A quick count: is there enough mana in the pool and the untapped sources, in all and of each colour? */
export function couldPayAtAll(
  game: GameCore<unknown>,
  cost: Cost,
  isInstantOrSorcery: boolean,
): boolean {
  const sources = untappedSources(game, isInstantOrSorcery);
  const pool = game.pool;
  let manaInAll =
    pool.U +
    pool.B +
    pool.C +
    pool.W +
    pool.R +
    pool.G +
    (isInstantOrSorcery ? pool.S : 0);
  for (const source of sources) manaInAll += manaOf(game, source);
  const payableWithLife = cost.hybrid.filter((pip) => pip.includes('P')).length;
  if (manaInAll < cost.manaValue - payableWithLife) return false;
  for (const colour of COLOURS) {
    const pips = pipsOf(cost, colour);
    if (pips === 0) continue;
    const sourcesOfColour = sources.filter((source) =>
      canMake(game, source, colour),
    ).length;
    if (
      pool[colour] + sourcesOfColour + bonusMana(game, sources, colour) <
      pips
    )
      return false;
  }
  return true;
}

/** Tries the untapped sources in turn until the cost can be paid from the pool. Returns true with the pool holding
 *  the mana (the cost is not yet taken out) and `tapped` / `made` naming each source tapped and what it added; or
 *  false with everything as it was. */
export function payBySearch(
  game: GameCore<unknown>,
  cost: Cost,
  isInstantOrSorcery: boolean,
  tapped: Permanent[],
  made: string[],
): boolean {
  const sources = untappedSources(game, isInstantOrSorcery);
  const neededColours = [
    ...new Set([
      ...COLOURS.filter((colour) => pipsOf(cost, colour) > 0),
      // {U/B} is asked for as "H", another hybrid symbol as each of its colours
      ...cost.hybrid.flatMap((pip) =>
        pip === 'UB' ? ['H'] : COLOURS.filter((colour) => pip.includes(colour)),
      ),
      'N',
    ]),
  ];
  let tries = 0;
  const tryFrom = (firstSource: number): boolean => {
    if (game.short(cost, isInstantOrSorcery) === null) return true;
    if (++tries > SEARCH_TRIES) return false;
    for (let index = firstSource; index < sources.length; index++) {
      const source = sources[index];
      const kind = game.manaSourceKind(source) ?? '';
      const pool = game.pool;
      if (isFilterKind(kind) && pool.C + pool.U + pool.B + pool.G < 1) continue; // nothing to feed it
      if (rulesOf(source.card)?.manaAbilityCostsGreen && pool.G < 1) continue; // Selvala: no {G} for her
      const hasChoice =
        kind === 'A' || kind.includes('/') || !!source.land?.pain;
      for (const short of hasChoice ? neededColours : ['N']) {
        const poolBefore = { ...game.pool };
        const painTapsBefore = game.painTaps;
        game.tap(source, short);
        tapped.push(source);
        made.push(manaAdded(poolBefore, game.pool));
        if (tryFrom(index + 1)) return true;
        tapped.pop();
        made.pop();
        unmarkManaSourceUsed(source);
        game.pool = poolBefore;
        game.painTaps = painTapsBefore;
      }
    }
    return false;
  };
  return tryFrom(0);
}

/** What a tap added to the pool, as mana symbols ("U", "UB", "CC"). */
export function manaAdded(
  poolBefore: Record<string, number>,
  poolAfter: Record<string, number>,
): string {
  let symbols = '';
  for (const kind of Object.keys(poolAfter))
    symbols += kind.repeat(Math.max(0, poolAfter[kind] - poolBefore[kind]));
  return symbols;
}
