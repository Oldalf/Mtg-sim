/**
 * Mana and paying for things: what a mana source makes, what the pool is still short of, which source to tap next,
 * tapping it, and paying a cost (rules 601.2g-h and 605: mana abilities are activated while paying, the pool pays).
 * GameCore's manaSourceKind, short, tap and pay call these; a deck that overrides one of those methods still runs
 * where it did, because everything here calls the game's methods (game.tap, game.manaSourceKind), not its own.
 *
 * The greedy order comes first (the best source for what the pool is short of); when it fails while the untapped
 * sources could pay at all, payment-search.ts tries other sources and colours.
 */
import * as C from '../cards/cards';
import * as Facts from '../cards/card-facts';
import { Cost } from '../cards/cards';
import { ELDRAZI_SPAWN, FOOD, TREASURE } from '../cards/tokens';
import type { GameCore } from './game-core';
import { MANA_ABILITY, ManaPool, Permanent } from './game-types';
import { isSourceOfClass } from './search-mana';
import { areArtifactAbilitiesStopped } from './stax-effects';
import { rulesOf } from '../card-rules/card-rules';
import type { CardRules } from '../card-rules/card-rule-types';
import {
  couldOtherOrderHelp,
  canMake,
  couldPayAtAll,
  manaAdded,
  payBySearch,
} from './payment-search';

export const COLOURS: readonly string[] = ['W', 'U', 'B', 'R', 'G'];

/** Which mana source to tap first for what we're short of (a colour, H = hybrid, N = generic). */
const RANK: Record<string, Record<string, number>> = {
  U: { U: 0, UB: 1, A: 2, F: 3, FGU: 3 },
  B: { B: 0, UB: 1, A: 2, F: 3 },
  W: { W: 0, A: 2 },
  R: { R: 0, A: 2 },
  G: { G: 0, A: 2, FGU: 3 },
  H: { U: 0, B: 0, UB: 1, A: 2, F: 3 },
  N: {
    S: 0,
    C2: 1,
    C: 2,
    B: 3,
    U: 4,
    G: 4,
    W: 4,
    R: 4,
    UB: 5,
    A: 6,
    F: 7,
    FGU: 7,
  },
};

/** Ranks for source kinds not in RANK: a two-colour land ("G/W"), n colourless ("C3"), {G}{U} ("GU"). */
function extraRank(short: string, sourceKind: string): number | null {
  if (sourceKind.length === 3 && sourceKind[1] === '/') {
    if (short === 'N') return 5.5;
    if (short === 'H')
      return sourceKind.includes('U') || sourceKind.includes('B') ? 1.5 : null;
    return sourceKind.includes(short) ? 1 : null;
  }
  if (/^[WUBRG](\/[WUBRG]){2}$/.test(sourceKind)) {
    // a three-colour land ("W/U/B")
    if (short === 'N') return 5.6;
    if (short === 'H')
      return sourceKind.includes('U') || sourceKind.includes('B') ? 1.6 : null;
    return sourceKind.includes(short) ? 1.2 : null;
  }
  if (/^C\d+$/.test(sourceKind)) return short === 'N' ? 0.5 : null;
  if (/^[WUBRG](\/[WUBRG]){3,4}$/.test(sourceKind)) {
    // four or five colours (Mox Amber with legends of four colours)
    if (short === 'N') return 5.7;
    if (short === 'H') return 1.7;
    return sourceKind.includes(short) ? 1.3 : null;
  }
  // several mana a tap: tapped last, so they are not spent on small costs
  if (/^A\d+$/.test(sourceKind))
    return short === 'N'
      ? 6.5
      : COLOURS.includes(short) || short === 'H'
        ? 2.5
        : null;
  if (/^\+[WUBRGC]+$/.test(sourceKind)) {
    if (short === 'N') return 6.4;
    if (short === 'H')
      return sourceKind.includes('U') || sourceKind.includes('B') ? 2.4 : null;
    return sourceKind.includes(short) ? 2.4 : null;
  }
  const combination = Facts.parseColourCombinationKind(sourceKind);
  if (combination) {
    // Vivi Ornitier: tapped after every other source (she grows with each spell cast before)
    if (short === 'N') return 8;
    if (short === 'H')
      return combination.colours.includes('U') ||
        combination.colours.includes('B')
        ? 3.5
        : null;
    return combination.colours.includes(short) ? 3.5 : null;
  }
  if (sourceKind === 'GU')
    return short === 'G' || short === 'U' ? 1 : short === 'N' ? 5 : null; // Simic Growth Chamber: both
  if (sourceKind === 'AA')
    // two of one colour (Shang-Chi): tapped late, so it is not spent on one mana
    return short === 'N'
      ? 6.3
      : COLOURS.includes(short) || short === 'H'
        ? 2.3
        : null;
  return null;
}

/** The damage this source deals to us when it is tapped for mana (a pain land: for a colour). */
function damageWhenTapped(permanent: Permanent): number {
  if (permanent.land?.pain) return permanent.land.painAmount ?? 1;
  return rulesOf(permanent.card)?.damageWhenTappedForMana ?? 0;
}

/** What kind of mana a permanent makes (see GameCore.manaSourceKind), or null if it makes none now. A source whose
 *  damage would kill us, after what this payment has cost already, makes none (a pain land still makes {C}). */
export function manaSourceKindOf(
  game: GameCore,
  permanent: Permanent,
  ignoreSick: boolean,
  ignoreEnergybending: boolean,
): string | null {
  const damage = damageWhenTapped(permanent);
  if (damage > 0 && game.myLife - game.painTaps <= damage)
    return permanent.land?.pain && permanent.land.colourless ? 'C' : null;
  return manaSourceKindAtAnyLife(
    game,
    permanent,
    ignoreSick,
    ignoreEnergybending,
  );
}

function manaSourceKindAtAnyLife(
  game: GameCore,
  permanent: Permanent,
  ignoreSick: boolean,
  ignoreEnergybending: boolean,
): string | null {
  // a creature with haste, or one we may activate as though it had (Tyvar), taps for mana the turn it entered
  if (
    permanent.sick &&
    !ignoreSick &&
    permanent.isCreature &&
    (game.mayActivateAsThoughHaste() ||
      game.hasOwnKeyword(permanent, 'haste') ||
      game.ourCreaturesHave('haste'))
  )
    ignoreSick = true;
  // Collector Ouphe: an artifact's mana ability can't be activated (Treasures and rocks)
  if (
    permanent.card.types.has('artifact') &&
    game.mayFaceStax &&
    areArtifactAbilitiesStopped(game)
  )
    return null;
  if (permanent.card === TREASURE)
    return game.isKeepingExpendableManaBack ? null : 'A';
  if (permanent.card === ELDRAZI_SPAWN)
    return game.isKeepingExpendableManaBack ? null : 'C';
  if (permanent.card === FOOD && isStandingForFoodPair(game, permanent))
    return 'A';
  if (permanent.land !== null)
    return landSourceKind(game, permanent, ignoreSick, ignoreEnergybending);
  if (permanent.card.name === "Sarevok's Tome" && game.hasInitiative)
    return 'C2';
  // four mana of the chosen colour, spent only on spells of that colour: played as four colourless (not a rock, which
  // the planners would cast as early ramp)
  if (permanent.card.name === 'Throne of Eldraine') return 'C4';
  if (permanent.card.rock && !rulesOf(permanent.card)?.manaSourceKind)
    return permanent.card.rock;
  const manaForCreatureAbilities = rulesOf(
    permanent.card,
  )?.manaForCreatureAbilities;
  if (
    manaForCreatureAbilities &&
    game.isPayingForCreatureAbility &&
    !(permanent.isCreature && permanent.sick && !ignoreSick)
  )
    return manaForCreatureAbilities;
  const itsRules = rulesOf(permanent.card);
  if (itsRules?.manaSourceKind)
    return sourceKindByItsRule(game, permanent, itsRules, ignoreSick);
  if (
    permanent.card.name === 'Curious Homunculus' &&
    !permanent.transformed &&
    (ignoreSick || !permanent.sick)
  )
    return 'S';
  const manaCreatureKind = Facts.MANA_CREATURES[permanent.card.name];
  if (manaCreatureKind && (ignoreSick || !permanent.sick))
    return manaCreatureKind;
  if (permanent.isCreature && game.mayHaveStaticEffects)
    return grantedManaKind(game, permanent, ignoreSick);
  return null;
}

function landSourceKind(
  game: GameCore,
  land: Permanent,
  ignoreSick: boolean,
  ignoreEnergybending: boolean,
): string | null {
  // a land that is a creature (Dryad Arbor, Nature's Revolt...) can't tap the turn it entered, unless it has haste
  if (
    land.sick &&
    !ignoreSick &&
    (land.card.isCreature ||
      (game.areOurLandsCreatures() && !game.doOurLandsHaveHaste()) ||
      land.untilEndOfTurn?.isCreature)
  )
    return null;
  // Energybending: every land is also an Island and a Swamp, so it taps for either colour
  if (game.isEnergybendingActive && !ignoreEnergybending && land.land!.mana)
    return 'A';
  return withBlackOfASwamp(game, landManaKind(game, land));
}

/** The kind the card's own rule gives, if its mana ability can be used now. */
function sourceKindByItsRule(
  game: GameCore,
  permanent: Permanent,
  itsRules: CardRules,
  ignoreSick: boolean,
): string | null {
  // a creature can't tap for mana the turn it came under our control
  if (
    permanent.isCreature &&
    permanent.sick &&
    !ignoreSick &&
    !itsRules.hasManaAbilityWithoutTap
  )
    return null;
  if (
    itsRules.manaAbilityUsesEachTurn !== undefined &&
    permanent.timesUsedThisTurn(MANA_ABILITY) >=
      itsRules.manaAbilityUsesEachTurn
  )
    return null;
  // Selvala: her {G} must be in the pool first (feedingGreenSource taps for it)
  if (itsRules.manaAbilityCostsGreen && game.pool.G < 1) return null;
  return itsRules.manaSourceKind!(game, permanent);
}

/** "Tap two untapped Foods: add one mana of any color" (The Cabbage Merchant). A payment taps one source at a time,
 *  so every second Food stands for itself and the Food before it: n Foods make n / 2 mana. */
function isStandingForFoodPair(game: GameCore, food: Permanent): boolean {
  const facts = boardFactsOfThisChoice(game);
  facts.foodsStandingForAPair ??= foodsStandingForAPair(game);
  return facts.foodsStandingForAPair.has(food);
}

/** The Foods that stand for a pair now (none without a card that lets Food pairs tap for mana). */
function foodsStandingForAPair(game: GameCore): Set<Permanent> {
  const hasFoodPairRule = game.battlefield.some(
    (permanent) => rulesOf(permanent.card)?.foodPairsTapForMana,
  );
  const foods = hasFoodPairRule ? game.foodsOnBattlefield() : [];
  return new Set(foods.filter((_, index) => index % 2 === 1));
}

/** Facts about the battlefield that the mana-source checks need for each permanent. */
interface BoardFacts {
  game: GameCore;
  foodsStandingForAPair: Set<Permanent> | null;
  manaAbilityGranters: Permanent[] | null;
}

/** While a payment chooses its next source (it only reads the battlefield), these facts are worked out once, not once
 *  per permanent: a token board of a hundred Foods made each choice scan the battlefield a hundred times. */
let boardFactsWhileChoosing: BoardFacts | null = null;

/** The facts of the choice under way, or fresh ones (worked out again at each call) outside a choice. */
function boardFactsOfThisChoice(game: GameCore): BoardFacts {
  return boardFactsWhileChoosing?.game === game
    ? boardFactsWhileChoosing
    : { game, foodsStandingForAPair: null, manaAbilityGranters: null };
}

/** What a source would make with a {G} in the pool to pay its mana ability (Selvala), else what it makes now. */
export function manaSourceKindIfFedGreen(
  game: GameCore,
  permanent: Permanent,
  ignoreSick = false,
): string | null {
  if (!rulesOf(permanent.card)?.manaAbilityCostsGreen || game.pool.G > 0)
    return game.manaSourceKind(permanent, ignoreSick);
  game.pool.G += 1;
  try {
    return game.manaSourceKind(permanent, ignoreSick);
  } finally {
    game.pool.G -= 1;
  }
}

/** The mana ability another permanent of ours gives this creature (Cryptolith Rite, Esika, Relic of Legends), or
 *  null. A {T} ability can't be used while the creature is summoning sick; Relic's taps it as a cost, so it can. */
function grantedManaKind(
  game: GameCore,
  creature: Permanent,
  ignoreSick: boolean,
): string | null {
  const facts = boardFactsOfThisChoice(game);
  facts.manaAbilityGranters ??= game.battlefield.filter(
    (permanent) => rulesOf(permanent.card)?.grantsManaAbility,
  );
  for (const granter of facts.manaAbilityGranters) {
    const grants = rulesOf(granter.card)!.grantsManaAbility!;
    const granted = grants(game, granter, creature);
    if (granted && (ignoreSick || granted.evenIfSick || !creature.sick))
      return granted.kind;
  }
  return null;
}

/** "Activate only if you control a Swamp" (Tainted Wood), "an Island or a Swamp" (Gloomlake Verge), "an artifact"
 *  (Spire of Industry): do we control another permanent of one of these types? */
function isLandConditionMet(
  game: GameCore,
  land: Permanent,
  types: string[],
): boolean {
  const isOfType = (other: Permanent, type: string): boolean => {
    if (type === 'artifact') return other.card.types.has('artifact');
    if (other.land === null) return false;
    return type === 'swamp'
      ? game.swampTyped(other)
      : (other.land as unknown as Record<string, boolean>)[type];
  };
  return game.battlefield.some(
    (other) => other !== land && types.some((type) => isOfType(other, type)),
  );
}

/** What a land taps for by its own text (see manaSourceKindOf). */
function landManaKind(game: GameCore, permanent: Permanent): string | null {
  const land = permanent.land!;
  if (land.colourIf && !isLandConditionMet(game, permanent, land.colourIf))
    return land.manaWithoutCondition ?? 'C';
  const landKindFromItsRule = rulesOf(permanent.card)?.manaSourceKind;
  if (landKindFromItsRule) return landKindFromItsRule(game, permanent);
  const landMana = land.mana;
  if (landMana.length === 3 && landMana[1] === '/')
    return game.colors.length <= 2 ? 'A' : landMana; // a two-colour land
  return landMana || null;
}

/** Urborg makes every land a Swamp, so a land also taps for {B} (for a deck that plays black): a land of one colour
 *  becomes a two-colour one ("R/B"), a two-colour one a three-colour one, a land of no colour makes {B}. */
function withBlackOfASwamp(game: GameCore, kind: string | null): string | null {
  if (!game.colors.includes('B') || !game.isEveryLandASwamp()) return kind;
  if (kind === null || kind === 'C') return 'B';
  if (/^[WURG]$/.test(kind) || /^[WURG]\/[WURG]$/.test(kind))
    return `${kind}/B`;
  return kind; // any colour, {B} already, or a kind that makes more than one mana
}

/** What the pool is still short of to pay cost (null = enough). With mutate, pays it. */
export function whatPoolIsShortOf(
  game: GameCore,
  cost: Cost,
  isInstantOrSorcery: boolean,
  mutate: boolean,
): string | null {
  const poolLeft = mutate ? game.pool : { ...game.pool };
  if (poolLeft.U < cost.blue) return 'U';
  poolLeft.U -= cost.blue;
  if (poolLeft.B < cost.black) return 'B';
  poolLeft.B -= cost.black;
  if (poolLeft.G < cost.green) return 'G';
  poolLeft.G -= cost.green;
  if (poolLeft.W < cost.white) return 'W';
  poolLeft.W -= cost.white;
  if (poolLeft.R < cost.red) return 'R';
  poolLeft.R -= cost.red;
  // a Phyrexian symbol takes its colour if that is in the pool already, else 2 life (never our last 2)
  let lifePaid = 0;
  for (const pip of cost.hybrid) {
    if (pip === 'UB') {
      if (poolLeft.U >= poolLeft.B && poolLeft.U > 0) poolLeft.U -= 1;
      else if (poolLeft.B > 0) poolLeft.B -= 1;
      else return 'H';
      continue;
    }
    const colours = [...pip].filter((letter) => letter !== 'P') as Colour[];
    const inPool = colours.find((colour) => poolLeft[colour] > 0);
    if (inPool) poolLeft[inPool] -= 1;
    else if (pip.includes('P') && game.myLife - game.painTaps - lifePaid > 2)
      lifePaid += 2;
    else return colourToTapFor(game, colours);
  }
  let genericLeft = cost.generic;
  // with Selvala out, {G} goes last: it pays her next activation
  const keepsGreen =
    genericLeft > 0 &&
    poolLeft.G > 0 &&
    game.battlefield.some(
      (permanent) => rulesOf(permanent.card)?.manaAbilityCostsGreen,
    );
  const order: (keyof ManaPool)[] = [
    ...(isInstantOrSorcery ? ['S' as const] : []),
    'C',
    ...(poolLeft.B >= poolLeft.U
      ? (['B', 'U'] as const)
      : (['U', 'B'] as const)),
    ...(keepsGreen ? (['W', 'R', 'G'] as const) : (['G', 'W', 'R'] as const)),
  ];
  for (const manaType of order) {
    const spent = Math.min(poolLeft[manaType], genericLeft);
    poolLeft[manaType] -= spent;
    genericLeft -= spent;
  }
  if (genericLeft > 0) return 'N';
  // (dealt with the pain lands' damage when the payment is committed)
  if (mutate) game.painTaps += lifePaid;
  return null;
}

type Colour = 'W' | 'U' | 'B' | 'R' | 'G';

/** Of the two colours of a hybrid symbol, the one an untapped source of ours can make (else the first). */
function colourToTapFor(game: GameCore, colours: Colour[]): Colour {
  const canBeMade = (colour: Colour) =>
    game.battlefield.some(
      (permanent) =>
        !permanent.tapped &&
        game.manaSourceKind(permanent) !== null &&
        canMake(game, permanent, colour),
    );
  return colours.find(canBeMade) ?? colours[0];
}

/** While a kill line is played (kill-line.ts): how much later than its rank a source is tapped. A source the deck
 *  keeps back (avoidsSource) comes last; with one of the shuffled tapping orders (after the deck's own) each source
 *  gets a fixed small change (0 to 4), the same for the same order, source and need. */
function killLineRankChange(
  game: GameCore,
  permanent: Permanent,
  short: string,
): number {
  let change = game.avoidsSource(permanent) ? 10 : 0;
  const shuffledOrder =
    game.killLineTappingOrder - game.killLineTappingOrders() + 1;
  if (shuffledOrder > 0) {
    const sourceIndex = game.battlefield.indexOf(permanent);
    const hash =
      (shuffledOrder * 7919 + sourceIndex * 104729 + short.charCodeAt(0) * 31) %
      1000;
    change += hash / 250;
  }
  return change;
}

/** The untapped source to tap next for what the pool is short of (the lowest rank), or null. */
function pickSource(
  game: GameCore,
  short: string,
  isInstantOrSorcery: boolean,
): Permanent | null {
  const rank = RANK[short];
  let best: Permanent | null = null,
    bestRank = 99;
  // what can feed a filter source: not the colour we are short of (it would only trade it for itself)
  const feed =
    game.pool.C +
    (short === 'U' ? 0 : game.pool.U) +
    (short === 'B' ? 0 : game.pool.B) +
    (short === 'G' ? 0 : game.pool.G);
  for (const permanent of game.battlefield) {
    if (permanent.tapped) continue;
    const sourceKind = game.manaSourceKind(permanent);
    if (sourceKind === null) continue;
    if (!(sourceKind in rank)) {
      const extra = extraRank(short, sourceKind);
      if (extra === null) continue;
      let fallbackRank = game.rankAdjust(short, sourceKind, extra);
      if (game.isPlayingKillLine)
        fallbackRank += killLineRankChange(game, permanent, short);
      if (fallbackRank < bestRank) {
        best = permanent;
        bestRank = fallbackRank;
      }
      continue;
    }
    if (sourceKind === 'S' && !isInstantOrSorcery) continue;
    if (Facts.isFilterKind(sourceKind) && feed < 1) continue;
    let adjustedRank = game.rankAdjust(short, sourceKind, rank[sourceKind]);
    if (game.isPlayingKillLine)
      adjustedRank += killLineRankChange(game, permanent, short);
    if (
      game.highTidesThisTurn &&
      game.islandTyped(permanent) &&
      (short === 'U' || short === 'N' || short === 'H')
    )
      adjustedRank -= 0.5;
    if (adjustedRank < bestRank) {
      best = permanent;
      bestRank = adjustedRank;
    }
  }
  return best;
}

/** A pain land: the colour we need costs 1 life, {C} (for generic costs) is free. The engine taps lands to test a
 *  payment and then undoes it, so the damage is only counted here (painTaps) and dealt when pay() commits. */
function tapPainLand(
  game: GameCore,
  permanent: Permanent,
  short: string,
): void {
  const isColourLethal = game.manaSourceKind(permanent) === 'C';
  permanent.tapped = true;
  if (isColourLethal) {
    game.pool.C += 1;
    return;
  }
  const land = permanent.land!;
  const pain = land.pain ?? '';
  // (with Urborg out it is a Swamp: {B} without pain)
  const makes = (colour: string) =>
    C.landMakes(permanent.card, colour) ||
    (colour === 'B' && game.isEveryLandASwamp());
  let colour: string | null = null;
  if (COLOURS.includes(short) && makes(short)) colour = short;
  else if (short === 'H') colour = ['U', 'B'].find(makes) ?? null;
  else {
    // a generic cost: colourless if the land can, else a colour that costs no life, else any
    if (land.colourless) {
      game.pool.C += 1;
      return;
    }
    colour =
      game.colors.find((colour) => makes(colour) && !pain.includes(colour)) ??
      game.colors.find(makes) ??
      null;
  }
  if (colour === null) {
    game.pool.C += 1;
    return;
  }
  game.pool[colour as keyof ManaPool] += 1;
  if (pain.includes(colour)) game.painTaps += land.painAmount ?? 1;
}

/** Taps a source for the mana we are short of and adds it to the pool (see GameCore.tap). */
export function tapForMana(
  game: GameCore,
  permanent: Permanent,
  short: string,
): void {
  if (permanent.land?.pain) {
    tapPainLand(game, permanent, short);
    addLandTypeBonus(game, permanent); // (an Island or Swamp only under Energybending)
    return;
  }
  const sourceKind = game.manaSourceKind(permanent);
  markManaSourceUsed(permanent);
  game.painTaps += damageWhenTapped(permanent);
  const pool = game.pool;
  if (sourceKind !== null && rulesOf(permanent.card)?.manaAbilityCostsGreen) {
    // Selvala: spend the {G} (her kind made sure one is in the pool), then add all she makes
    pool.G -= 1;
    const manaNetted =
      sourceKind === 'A' ? 1 : parseInt(sourceKind.slice(1), 10);
    addManaOfAnyColours(game, manaNetted + 1, short, true);
    return;
  }
  if (sourceKind !== null) addManaOfKind(game, sourceKind, short);
  addLandTypeBonus(game, permanent);
}

/** Adds what a source of this kind makes (the kinds: see GameCore.manaSourceKind). */
function addManaOfKind(
  game: GameCore,
  sourceKind: string,
  short: string,
): void {
  const pool = game.pool;
  if (sourceKind === 'U') pool.U += 1;
  else if (sourceKind === 'B') pool.B += 1;
  else if (sourceKind === 'G') pool.G += 1;
  else if (sourceKind === 'W') pool.W += 1;
  else if (sourceKind === 'R') pool.R += 1;
  else if (sourceKind === 'A') {
    // either of the deck's colours: the one we're short of; for generic, black if the deck plays it
    if (COLOURS.includes(short)) pool[short as keyof ManaPool] += 1;
    else if (short === 'N')
      pool[
        (game.colors.includes('B') ? 'B' : game.colors[0]) as keyof ManaPool
      ] += 1;
    else
      pool[
        (game.colors.includes('U') ? 'U' : game.colors[0]) as keyof ManaPool
      ] += 1;
  } else if (sourceKind === 'UB') {
    pool.U += 1;
    pool.B += 1;
  } else if (sourceKind === 'GU') {
    pool.G += 1;
    pool.U += 1;
  } else if (sourceKind === 'C') pool.C += 1;
  else if (sourceKind === 'C2') pool.C += 2;
  else if (sourceKind === 'AA') {
    // two of one colour: the one we are short of, else the one the deck picks
    const colour = COLOURS.includes(short)
      ? short
      : short === 'H'
        ? 'U'
        : game.manaColoursToAdd(1)[0];
    pool[colour as keyof ManaPool] += 2;
  } else if (/^C\d+$/.test(sourceKind))
    pool.C += parseInt(sourceKind.slice(1), 10);
  else if (/^A\d+$/.test(sourceKind))
    addManaOfAnyColours(game, parseInt(sourceKind.slice(1), 10), short);
  else if (Facts.parseColourCombinationKind(sourceKind)) {
    const { colours, count } = Facts.parseColourCombinationKind(sourceKind)!;
    addManaOfColourCombination(game, count, colours, short);
  } else if (sourceKind.startsWith('+'))
    for (const manaType of sourceKind.slice(1))
      pool[manaType as keyof ManaPool] += 1;
  else if (sourceKind.includes('/')) {
    // a two- or three-colour land ("G/W", "W/U/B"): the colour we're short of if it makes it, else its first colour
    const colour =
      sourceKind.includes(short) && COLOURS.includes(short)
        ? short
        : short === 'H' && sourceKind.includes('B')
          ? 'B'
          : sourceKind[0];
    pool[colour as keyof ManaPool] += 1;
  } else if (sourceKind === 'S') pool.S += 1;
  else if (Facts.isFilterKind(sourceKind))
    addManaOfFilter(game, sourceKind, short);
}

/** A filter land or rock is fed a mana from the pool: colourless first, never the colour we are short of if another
 *  will do. */
function addManaOfFilter(
  game: GameCore,
  sourceKind: string,
  short: string,
): void {
  const pool = game.pool;
  const [firstColour, secondColour] = Facts.FILTER_COLOURS[sourceKind];
  const feedOrder =
    short === secondColour
      ? (['C', firstColour, secondColour] as const)
      : (['C', secondColour, firstColour] as const);
  for (const manaType of feedOrder)
    if (pool[manaType as keyof ManaPool] > 0) {
      pool[manaType as keyof ManaPool] -= 1;
      break;
    }
  pool[firstColour as keyof ManaPool] += 1;
  pool[secondColour as keyof ManaPool] += 1;
}

/** "Add N mana in any combination of colors" (Selvala): the colour we are short of first, then what the cost being
 *  paid still needs, then a {G} for her next activation if the pool has none, then the colours we are shortest of
 *  (GameCore.manaColoursToAdd). */
function addManaOfAnyColours(
  game: GameCore,
  count: number,
  short: string,
  keepsGreenForNextTap = false,
): void {
  const pool = game.pool;
  let manaLeft = count;
  if (COLOURS.includes(short)) {
    pool[short as keyof ManaPool] += 1;
    manaLeft -= 1;
  }
  const payment = game.costBeingPaid;
  while (manaLeft > 0 && payment) {
    const stillShort = game.short(payment.cost, payment.isInstantOrSorcery);
    if (stillShort === null) break;
    const colour =
      stillShort === 'H' ? 'U' : stillShort === 'N' ? 'C' : stillShort;
    pool[colour as keyof ManaPool] += 1;
    manaLeft -= 1;
  }
  if (keepsGreenForNextTap && manaLeft > 0 && pool.G < 1) {
    pool.G += 1;
    manaLeft -= 1;
  }
  for (const colour of game.manaColoursToAdd(manaLeft))
    pool[colour as keyof ManaPool] += 1;
}

/** A mana source is used: tapped, or one more use this turn for an ability with no {T} and a limit each turn
 *  (Vivi Ornitier). */
export function markManaSourceUsed(permanent: Permanent): void {
  if (rulesOf(permanent.card)?.manaAbilityUsesEachTurn !== undefined)
    permanent.usesThisTurn.push(MANA_ABILITY);
  else permanent.tapped = true;
}

/** Undoes markManaSourceUsed (a payment that was only tried). */
export function unmarkManaSourceUsed(permanent: Permanent): void {
  if (rulesOf(permanent.card)?.manaAbilityUsesEachTurn !== undefined)
    permanent.usesThisTurn.splice(
      permanent.usesThisTurn.lastIndexOf(MANA_ABILITY),
      1,
    );
  else permanent.tapped = false;
}

/** "Add N mana in any combination of these colours" (Vivi Ornitier): what the cost being paid needs first, then the
 *  colours the deck wants (GameCore.manaColoursToAdd); a colour the source can't make becomes its first colour. */
function addManaOfColourCombination(
  game: GameCore,
  count: number,
  colours: string,
  short: string,
): void {
  const pool = game.pool;
  const makeableColour = (wanted: string) =>
    colours.includes(wanted) ? wanted : colours[0];
  let manaLeft = count;
  if (COLOURS.includes(short)) {
    pool[makeableColour(short) as keyof ManaPool] += 1;
    manaLeft -= 1;
  }
  const payment = game.costBeingPaid;
  while (manaLeft > 0 && payment) {
    const stillShort = game.short(payment.cost, payment.isInstantOrSorcery);
    if (stillShort === null) break;
    const colour =
      stillShort === 'H' ? 'U' : stillShort === 'N' ? colours[0] : stillShort;
    if (!colours.includes(colour)) break; // another source pays that colour
    pool[colour as keyof ManaPool] += 1;
    manaLeft -= 1;
  }
  for (const colour of game.manaColoursToAdd(manaLeft))
    pool[makeableColour(colour) as keyof ManaPool] += 1;
}

/** High Tide's {U} for a tapped Island and Bubbling Muck's {B} for a tapped Swamp. */
function addLandTypeBonus(game: GameCore, permanent: Permanent): void {
  if (permanent.land === null) return;
  if (game.highTidesThisTurn && game.islandTyped(permanent))
    game.pool.U += game.highTidesThisTurn;
  if (game.muck && game.swampTyped(permanent)) game.pool.B += game.muck;
}

/** Pays a cost (payFromSources). Treasures and Eldrazi Spawn are spent last: only when lands, rocks and mana
 *  creatures are not enough. A committed payment sacrifices the ones it tapped; a tested one keeps them. */
export function payCost(
  game: GameCore,
  cost: Cost,
  isInstantOrSorcery: boolean,
  commit: boolean,
): boolean {
  if (!commit || !game.mayHaveStaticEffects || game.isTestingPaymentsInSnapshot)
    return payExpendableManaLast(game, cost, isInstantOrSorcery, commit);
  // the sources whose mana ability does something more (Gilded Goose, Pristine Talisman): it happens once paid
  const untappedWithSideEffect = game.battlefield.filter((permanent) => {
    const rules = rulesOf(permanent.card);
    return (
      !permanent.tapped &&
      (rules?.onTappedForMana || game.hasBecomesTappedTrigger(permanent))
    );
  });
  if (!payExpendableManaLast(game, cost, isInstantOrSorcery, true))
    return false;
  for (const source of untappedWithSideEffect) {
    if (!source.tapped) continue;
    rulesOf(source.card)!.onTappedForMana?.(game, source);
    // (Gran-Gran's loot waits until the card paid for has left our hand)
    if (game.hasBecomesTappedTrigger(source))
      game.tappedForManaWaiting.push(source);
  }
  return true;
}

/** Pays from the sources that stay first, and only then with Treasures and the like (which are sacrificed). */
function payExpendableManaLast(
  game: GameCore,
  cost: Cost,
  isInstantOrSorcery: boolean,
  commit: boolean,
): boolean {
  if (
    game.isKeepingExpendableManaBack ||
    !game.battlefield.some(
      (permanent) =>
        !permanent.tapped && game.isExpendableManaSource(permanent),
    )
  )
    return payFromSources(game, cost, isInstantOrSorcery, commit);
  const plannedPaymentsBefore = game.plannedPayments.slice();
  const isPaidWithoutThem = game.withoutExpendableMana(() =>
    payFromSources(game, cost, isInstantOrSorcery, commit),
  );
  if (isPaidWithoutThem) return true;
  game.plannedPayments = plannedPaymentsBefore; // the failed try used up this cost's plan
  const untappedBefore = game.battlefield.filter(
    (permanent) => !permanent.tapped && game.isExpendableManaSource(permanent),
  );
  if (!payFromSources(game, cost, isInstantOrSorcery, commit)) return false;
  if (commit)
    for (const source of untappedBefore)
      if (source.tapped) game.sacrifice(source);
  return true;
}

/** Pays a cost: taps sources one by one into the pool (rules 601.2g-h, 605), then pays from the pool. The greedy
 *  order comes first (the best source for what we are short of); if it fails while the sources could pay at all,
 *  payment-search.ts tries other orders and colours. commit = false only tests it (everything is undone). */
function payFromSources(
  game: GameCore,
  cost: Cost,
  isInstantOrSorcery: boolean,
  commit: boolean,
): boolean {
  // undo = untap what this payment tapped and restore the pool (cheaper than a snapshot of a big board)
  const poolBefore = { ...game.pool };
  const tapped: Permanent[] = [];
  const made: string[] = [];
  const undo = () => {
    game.pool = poolBefore;
    for (const permanent of tapped) unmarkManaSourceUsed(permanent);
    tapped.length = 0;
    made.length = 0;
    game.painTaps = 0;
  };
  game.painTaps = 0;
  const outerPayment = game.costBeingPaid;
  game.costBeingPaid = { cost, isInstantOrSorcery };
  try {
    return payFromSourcesFor(game, cost, isInstantOrSorcery, commit, {
      poolBefore,
      tapped,
      made,
      undo,
    });
  } finally {
    game.costBeingPaid = outerPayment;
  }
}

/** payFromSources' work, while game.costBeingPaid names the cost. */
function payFromSourcesFor(
  game: GameCore,
  cost: Cost,
  isInstantOrSorcery: boolean,
  commit: boolean,
  payment: {
    poolBefore: ManaPool;
    tapped: Permanent[];
    made: string[];
    undo: () => void;
  },
): boolean {
  const { poolBefore, tapped, made, undo } = payment;
  const shortAtTheEnd = payGreedily(
    game,
    cost,
    isInstantOrSorcery,
    tapped,
    made,
    commit,
  );
  let isPaid = shortAtTheEnd === null;
  // Another order can only help when a source the greedy order tapped could have made the colour still missing
  // (short of generic mana, it has tapped every source it could).
  if (
    !isPaid &&
    shortAtTheEnd !== 'N' &&
    couldOtherOrderHelp(game, tapped, shortAtTheEnd!)
  ) {
    undo();
    game.pool = { ...poolBefore }; // the search changes the pool: keep poolBefore as it was
    isPaid =
      couldPayAtAll(game, cost, isInstantOrSorcery) &&
      payBySearch(game, cost, isInstantOrSorcery, tapped, made);
  }
  if (!isPaid) {
    undo();
    return false;
  }
  game.short(cost, isInstantOrSorcery, true);
  if (!commit) undo();
  else {
    game.spent += cost.manaValue;
    if (game.painTaps) game.loseLife(game.painTaps);
    game.lastPayment = tapped.map((source, i) => ({
      source,
      made: made[i],
    }));
    if (game.verbose)
      for (const part of game.lastPayment)
        game.paymentsForLog.push({
          card: part.source.card.logName,
          made: part.made,
        });
  }
  game.painTaps = 0;
  return true;
}

/** The greedy order: tap the best source for what we are short of until the pool holds the cost. Returns null when
 *  it does, else what it is still short of. What each source made is only noted for a payment that commits (the
 *  log reads it). */
function payGreedily(
  game: GameCore,
  cost: Cost,
  isInstantOrSorcery: boolean,
  tapped: Permanent[],
  made: string[],
  commit: boolean,
): string | null {
  const plannedTaps = commit ? tapsPlannedFor(game, cost) : [];
  for (;;) {
    const short = game.short(cost, isInstantOrSorcery);
    // every source the search tapped is tapped, also when the cost is paid already: what it made more floats
    if (short === null && !plannedTaps.some((tap) => !tap.source.tapped))
      return null;
    let plannedTap: PlannedTap | undefined;
    while (plannedTaps.length && !plannedTap) {
      const candidate = plannedTaps.shift()!;
      if (!candidate.source.tapped) plannedTap = candidate;
    }
    const shortOrGeneric = short ?? 'N'; // (paid already: only planned sources are left to tap)
    const { source, greenFeeder } = chooseSourceToTap(
      game,
      plannedTap,
      shortOrGeneric,
      isInstantOrSorcery,
    );
    if (source === null) return shortOrGeneric;
    // a planned flexible source makes the colour the search counted; a feeder makes {G}
    const colourToMake =
      plannedTap?.colour || (greenFeeder !== null ? 'G' : shortOrGeneric);
    if (commit) {
      const poolBefore = { ...game.pool };
      game.tap(source, colourToMake);
      made.push(manaAdded(poolBefore, game.pool));
    } else game.tap(source, colourToMake);
    tapped.push(source);
  }
}

/** The next source a payment taps: the planned one, else the best for what we are short of, else one to feed a filter
 *  Signet or a green-hungry source (greenFeeder). */
function chooseSourceToTap(
  game: GameCore,
  plannedTap: PlannedTap | undefined,
  short: string,
  isInstantOrSorcery: boolean,
): { source: Permanent | null; greenFeeder: Permanent | null } {
  const outerFacts = boardFactsWhileChoosing;
  boardFactsWhileChoosing = {
    game,
    foodsStandingForAPair: null,
    manaAbilityGranters: null,
  };
  try {
    const source =
      plannedTap?.source ??
      pickSource(game, short, isInstantOrSorcery) ??
      filterSignetFeeder(game, short, isInstantOrSorcery);
    const greenFeeder =
      source === null
        ? feedingGreenSource(game, short, isInstantOrSorcery)
        : null;
    return { source: greenFeeder ?? source, greenFeeder };
  } finally {
    boardFactsWhileChoosing = outerFacts;
  }
}

/** A source a search tapped for a payment, and the colour it made there ('' = no choice, see PaymentRecord). */
interface PlannedTap {
  source: Permanent;
  colour: string;
}

/** A search that planned this payment (a kill line it paid for) names the sources to tap first
 *  (GameCore.plannedPayments). Only the greedy order uses them; what is still short is paid the usual way. */
function tapsPlannedFor(game: GameCore, cost: Cost): PlannedTap[] {
  const index = game.plannedPayments.findIndex(
    (payment) => payment.cost === `${cost}`,
  );
  if (index < 0) return [];
  const [payment] = game.plannedPayments.splice(index, 1);
  const plannedTaps: PlannedTap[] = [];
  payment.taps.forEach((landClass, tapIndex) => {
    const source = game.battlefield.find(
      (permanent) =>
        !permanent.tapped &&
        !plannedTaps.some((plannedTap) => plannedTap.source === permanent) &&
        isSourceOfClass(game, permanent, landClass),
    );
    if (source)
      plannedTaps.push({ source, colour: payment.colours?.[tapIndex] ?? '' });
  });
  // a filter is tapped last, so the others' mana is in the pool to feed it (the search may have fed it from
  // mana it had floating)
  const isFilter = (plannedTap: PlannedTap) =>
    Facts.isFilterKind(game.manaSourceKind(plannedTap.source, false, true));
  return [
    ...plannedTaps.filter((plannedTap) => !isFilter(plannedTap)),
    ...plannedTaps.filter(isFilter),
  ];
}

/** Nothing can make what we are short of, but an untapped Selvala could once a {G} is in the pool to pay her ability:
 *  the source to tap for that {G}, or null. */
function feedingGreenSource(
  game: GameCore,
  short: string,
  isInstantOrSorcery: boolean,
): Permanent | null {
  if (game.pool.G > 0) return null; // (she would be a source already)
  const hasHungrySource = game.battlefield.some(
    (permanent) =>
      !permanent.tapped &&
      rulesOf(permanent.card)?.manaAbilityCostsGreen &&
      manaSourceKindIfFedGreen(game, permanent) !== null,
  );
  if (!hasHungrySource || short === 'G') return null;
  return pickSource(game, 'G', isInstantOrSorcery);
}

/** Nothing can make what we are short of, but an untapped filter Signet could (it turns {1} into {U}{B}) if a mana
 *  were in the pool to feed it: the source to tap for that mana (as for a generic cost), or null. */
function filterSignetFeeder(
  game: GameCore,
  short: string,
  isInstantOrSorcery: boolean,
): Permanent | null {
  if (!['U', 'B', 'G', 'H', 'N'].includes(short)) return null;
  const canMakeShort = (kind: string) =>
    short === 'H' || short === 'N'
      ? kind === 'F'
      : Facts.FILTER_COLOURS[kind].includes(short);
  const hasUntappedFilterSignet = game.battlefield.some((permanent) => {
    if (permanent.tapped) return false; // (first: a board of tokens is big)
    const kind = game.manaSourceKind(permanent);
    return kind !== null && Facts.isFilterKind(kind) && canMakeShort(kind);
  });
  return hasUntappedFilterSignet
    ? pickSource(game, 'N', isInstantOrSorcery)
    : null;
}
