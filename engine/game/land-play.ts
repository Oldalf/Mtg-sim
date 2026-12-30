/**
 * Lands: whether a land enters tapped by its real text, which land to play this turn and playing it (Evolving Wilds
 * is cracked at once, a bounce land returns a land). GameCore's entersTapped and playLand call these. A deck steers
 * the choice with landWant and landBias, and hears of every land with onLandEnter (landfall).
 */
import { CardDef } from '../cards/cards';
import { LandInfo } from '../cards/card-facts';
import { rulesOf } from '../card-rules/card-rules';
import type { GameCore } from './game-core';
import { Permanent } from './game-types';
import { COLOURS } from './mana-payment';
import { firstMax } from '../util/lists';
import { playLandForThisTurn } from './land-for-this-turn';
import { startsYourEngines, startYourEngines } from './speed';
import {
  landsPlayableFromGraveyard,
  useLandPermission,
} from './graveyard-casting';

/** A land's own enter trigger ("When this land enters, scry 1": the Temples; "Start your engines!": the Raceways). onLandEnter runs it before landfall;
 *  a deck that overrides onLandEnter calls it first. Not for a land that is gone at once (a cracked fetch). */
export function landEnterTrigger(
  game: GameCore,
  land: Permanent,
  isGone: boolean,
): void {
  if (land.land?.scry && !isGone) game.scry(1);
  if (land.land?.surveil && !isGone) game.scry(1, true);
  if (land.land?.etb === 'shock' && !land.tapped && !isGone) {
    const lifePaid = land.land.lifeToEnterUntapped ?? SHOCK_LAND_LIFE;
    game.loseLife(lifePaid);
    game.say(`  ${land.card.name}: pay ${lifePaid} life, it enters untapped`);
  }
  if (startsYourEngines(land.card) && !isGone) startYourEngines(game);
}

/** Gemstone Caverns in the opening hand of a player who doesn't go first: it starts on the battlefield with a luck
 *  counter (any colour instead of {C}), and the least valued other card in hand is exiled. */
export function putOpeningHandGemstoneCavernsOntoBattlefield(
  game: GameCore,
): void {
  if (game.isStartingPlayer) return;
  const caverns = game.hand.find((card) => card.name === GEMSTONE_CAVERNS);
  if (!caverns || game.hand.length < 2) return;
  game.takeCard(caverns, 'hand');
  const permanent = new Permanent(caverns, LUCKY_GEMSTONE_CAVERNS);
  permanent.sick = false;
  game.putOntoBattlefield(permanent);
  const exiled = game.cardToBottomOfOpeningHand();
  game.moveCard(exiled, 'hand', 'exile');
  game.say('Gemstone Caverns starts on the battlefield, exiling', exiled);
}

const GEMSTONE_CAVERNS = 'Gemstone Caverns';
const LUCKY_GEMSTONE_CAVERNS: LandInfo = { mana: 'A' };

/** The life a shock land (Stomping Ground) takes to enter untapped. */
const SHOCK_LAND_LIFE = 2;

/** The basic land type of each colour (a snow basic has it too, so land types are compared, not names). */
const BASIC_TYPE_OF: Record<
  string,
  'plains' | 'island' | 'swamp' | 'mountain' | 'forest'
> = {
  W: 'plains',
  U: 'island',
  B: 'swamp',
  R: 'mountain',
  G: 'forest',
};

/** How good a land that makes this kind of mana is to play (A = any colour, UB = blue and black, F = fetch land). */
const LAND_MANA_SCORE: Record<string, number> = {
  A: 6,
  UB: 7,
  F: 4,
  U: 5,
  B: 5,
  G: 5,
  W: 5,
  R: 5,
  C: 3,
  '': 4,
};

/** A land card's land side (a modal double-faced card has it on the back). */
const landInfoOf = (card: CardDef): LandInfo => (card.land ?? card.mdfcLand)!;

/** Does this land enter tapped right now, by its text? (See GameCore.entersTapped.) */
export function entersTappedByItsText(game: GameCore, card: CardDef): boolean {
  const landInfo = (card.land ?? card.mdfcLand)!;
  const etbRule = landInfo.etb ?? 'untapped';
  if (etbRule === 'tapped') return true;
  if (etbRule === 'shock')
    return !(game.landChoice?.paysLife ?? game.paysLifeForUntappedLand(card));
  const flag = (land: LandInfo | null, landType: string) =>
    !!(land && (land as unknown as Record<string, boolean>)[landType]);
  const lands = game.landsOnBattlefield();
  // (with Urborg out, every land on the battlefield is a Swamp)
  const isEveryLandASwamp = game.isEveryLandASwamp();
  const hasLandType = (permanent: Permanent, landType: string) =>
    flag(permanent.land, landType) ||
    (landType === 'swamp' && isEveryLandASwamp);
  if (etbRule === 'catacomb')
    return !lands.some(
      (permanent) =>
        hasLandType(permanent, 'island') || hasLandType(permanent, 'swamp'),
    );
  if (etbRule === 'hollow')
    return (
      lands.filter((permanent) => permanent.land && permanent.land.basic)
        .length < 2
    );
  if (etbRule.startsWith('reveal:')) {
    const types = etbRule.slice(7).split(',');
    return !game.hand.some(
      (otherCard) =>
        otherCard !== card &&
        otherCard.land !== null &&
        types.some((landType) => flag(otherCard.land, landType)),
    );
  }
  const cond = landInfo.cond;
  if (!cond) return false;
  if (cond.startsWith('check:')) {
    const types = cond.slice(6).split(',');
    return !lands.some((permanent) =>
      types.some((landType) => hasLandType(permanent, landType)),
    );
  }
  if (cond.startsWith('others:')) {
    const [, count, landType] = cond.split(':');
    return (
      lands.filter((permanent) => hasLandType(permanent, landType)).length <
      Number(count)
    );
  }
  if (cond === 'fast') return lands.length > 2;
  if (cond === 'slow') return lands.length < 2;
  if (cond === 'firstThreeTurns') return game.turn > 3; // Starting Town
  if (cond === 'basics2')
    return (
      lands.filter((permanent) => permanent.land && permanent.land.basic)
        .length < 2
    );
  return false;
}

/** Plays the best land from hand, if we have a land drop left this turn (GameCore.landDropsAllowed). Returns
 *  whether it played one. */
export function playBestLand(game: GameCore): boolean {
  if (game.landDropsUsed >= game.landDropsAllowed()) return false;
  if (game.config.tries_each_land && playLandForThisTurn(game)) return true;
  const lands = landsWeCouldPlay(game);
  if (!lands.length) return false;
  const landsOnBattlefield = game.landsOnBattlefield().length;
  const needManaNow = needsManaThisTurn(game);

  const land = firstMax(lands, (candidate) =>
    scoreLandToPlay(game, candidate, landsOnBattlefield, needManaNow),
  );
  const exileEntry = game
    .entriesPlayableFromExile()
    .find((entry) => entry.card === land);
  if (exileEntry) return game.playFromPlayableExile(exileEntry);
  const fromGraveyard = !game.hand.includes(land);
  if (fromGraveyard) useLandPermission(game);
  playLandCard(game, land, fromGraveyard ? 'graveyard' : 'hand');
  return true;
}

/** Plays this land card with a land drop (the caller checked there is one left): from hand, from our graveyard
 *  (Muldrotha) or from the playable exile. */
export function playLandCard(
  game: GameCore,
  land: CardDef,
  fromZone: 'hand' | 'graveyard' | 'exile',
): void {
  game.takeCard(land, fromZone);
  game.landPlayed = true;
  game.landDropsUsed += 1;
  for (const permanent of game.battlefield.slice())
    rulesOf(permanent.card)?.onWePlayAnotherLand?.(game, permanent);
  const landInfo = { ...landInfoOf(land) };
  if (landInfo.oneColourOf) chooseColourOfLand(game, landInfo);
  if (landInfo.special === 'wilds') {
    crackEvolvingWilds(game, land, landInfo);
    return;
  }
  if (landInfo.special === 'fetch') {
    crackFetchLand(game, land, landInfo);
    return;
  }
  const permanent = new Permanent(land, landInfo, landEntersTapped(game, land));
  permanent.sick = isLandCreature(land);
  game.sayEvent(
    'land',
    fromZone === 'hand'
      ? 'play land'
      : fromZone === 'graveyard'
        ? 'play land from the graveyard'
        : 'play land from exile',
    land.land !== null ? land : 'Inundated Archive (MDFC)',
    permanent.tapped ? '(tapped)' : '',
  );
  if (landInfo.special === 'bounce') returnLandToHand(game);
  game.putOntoBattlefield(permanent);
  game.onLandEnter(permanent, false);
}

/** The lands in our graveyard we may play (Muldrotha) and on the playable exile (first, so they win a tie and the
 *  hand keeps its card), then the lands in hand. A land-on-the-back-side card counts only when we have no real land and few lands out. */
export function landsWeCouldPlay(game: GameCore): CardDef[] {
  const lands = [
    ...landsPlayableFromGraveyard(game),
    ...game
      .entriesPlayableFromExile()
      .filter(
        (entry) =>
          entry.mayPlayLands &&
          entry.card.land !== null &&
          game.exile.includes(entry.card),
      )
      .map((entry) => entry.card),
    ...game.hand.filter((card) => card.land !== null),
  ].filter((land) => !wouldFetchingKillUs(game, land));
  const mdfcLands = game.hand.filter((card) => card.mdfcLand);
  if (!lands.length && mdfcLands.length && game.landsOnBattlefield().length < 5)
    return mdfcLands;
  return lands;
}

/** Dryad Arbor: a land that is a creature can't tap for mana the turn it arrives. */
export const isLandCreature = (card: CardDef): boolean =>
  card.land !== null && card.isCreature;

/** A fetch land is cracked as it is played, for 1 life. */
const wouldFetchingKillUs = (game: GameCore, land: CardDef): boolean =>
  land.land?.special === 'fetch' && game.myLife <= 1;

function landEntersTapped(game: GameCore, land: CardDef): boolean {
  return game.entersTapped(land) || landInfoOf(land).special === 'wilds';
}

/** Would a land that enters untapped let us cast a spell we want this turn? (Then a tapped land is bad.) */
export function needsManaThisTurn(game: GameCore): boolean {
  const manaAvailable =
    game.battlefield.filter(
      (permanent) => !permanent.tapped && game.manaSourceKind(permanent),
    ).length +
    game.pool.U +
    game.pool.B +
    game.pool.C +
    game.pool.S;
  for (const card of [...game.hand, ...game.command]) {
    if (card.land !== null) continue;
    // only spells the AI would actually cast proactively (not counters, rituals, combo sorceries)
    const [wantScore, cost] = game.landWant(card);
    if (wantScore >= 50 && cost.manaValue === manaAvailable + 1) return true;
  }
  return false;
}

/** How good a land is to play now (higher is better): its mana, the colour we need, and whether it enters tapped. */
function scoreLandToPlay(
  game: GameCore,
  land: CardDef,
  landsOnBattlefield: number,
  needManaNow: boolean,
): number {
  const info = landInfoOf(land);
  let score =
    LAND_MANA_SCORE[
      info.mana.length === 3 && info.mana[1] === '/' ? 'A' : (info.mana ?? '')
    ] ?? 3;
  if (
    info.mana.length === 1 &&
    COLOURS.includes(info.mana) &&
    info.mana === colourNeededFromNewLand(game)
  )
    score += 1.5;
  if (info.special === 'bounce') score = landsOnBattlefield >= 1 ? 8 : -5;
  if (info.special === 'fetch') score = LAND_MANA_SCORE.A;
  if (landEntersTapped(game, land)) score += needManaNow ? -6 : 4;
  if (land.mdfcLand) score -= 3;
  score += game.landBias(land);
  return score;
}

/** The colour we most want the next land to make. */
function colourNeededFromNewLand(game: GameCore): string {
  if (
    game.colors.length === 2 &&
    game.colors[0] === 'U' &&
    game.colors[1] === 'B'
  )
    return colourNeededByBlueBlackDeck(game);
  return colourNeededByOtherDeck(game);
}

function colourNeededByBlueBlackDeck(game: GameCore): string {
  const sourcesOf = (kinds: string[]) =>
    game.battlefield.filter((permanent) =>
      kinds.includes(game.manaSourceKind(permanent, true) ?? ''),
    ).length;
  const blueSources = sourcesOf(['U', 'A', 'UB', 'F']);
  const blackSources = sourcesOf(['B', 'A', 'UB', 'F']);
  const blackNeeded = game.hand.some((card) => card.cost.black);
  return (blackSources === 0 && blackNeeded) ||
    (blueSources >= blackSources + 3 && blackNeeded)
    ? 'B'
    : 'U';
}

/** First, a colour that lets us cast a spell this turn with the new land (e.g. a turn-1 Llanowar Elves);
 *  otherwise the colour with the most pips in hand per source we already have. */
function colourNeededByOtherDeck(game: GameCore): string {
  const pipsOf: Record<string, (card: CardDef) => number> = {
    W: (card) => card.cost.white,
    U: (card) => card.cost.blue,
    B: (card) => card.cost.black,
    R: (card) => card.cost.red,
    G: (card) => card.cost.green,
  };
  const makesColour = (permanent: Permanent, colour: string) => {
    const kind = game.manaSourceKind(permanent, true) ?? '';
    return kind === colour || kind === 'A';
  };
  const manaWithNewLand =
    game.battlefield.filter(
      (permanent) => !permanent.tapped && game.manaSourceKind(permanent),
    ).length + 1;
  const castable = game.hand
    .filter(
      (card) =>
        card.land === null &&
        card.manaValue > 0 &&
        card.manaValue <= manaWithNewLand,
    )
    .sort(
      (first, second) =>
        second.manaValue - first.manaValue ||
        game.cardValue(second) - game.cardValue(first),
    );
  for (const spell of castable) {
    const coloursNeeded = game.colors.filter(
      (colour) => pipsOf[colour](spell) > 0,
    );
    const missing = coloursNeeded.filter(
      (colour) =>
        !game.battlefield.some((permanent) => makesColour(permanent, colour)),
    );
    if (missing.length === 1) return missing[0];
  }
  let bestColour = game.colors[0];
  let bestPipsPerSource = -1;
  for (const colour of game.colors) {
    const pips = game.hand.reduce((sum, card) => sum + pipsOf[colour](card), 0);
    const sources = game.battlefield.filter((permanent) => {
      const kind = game.manaSourceKind(permanent, true) ?? '';
      return (
        makesColour(permanent, colour) ||
        (kind.length === 2 && kind.includes(colour))
      );
    }).length;
    const pipsPerSource = pips / (sources + 1);
    if (pipsPerSource > bestPipsPerSource) {
      bestColour = colour;
      bestPipsPerSource = pipsPerSource;
    }
  }
  return bestColour;
}

/** Evolving Wilds: sacrifice it and put a basic land onto the battlefield tapped. */
function crackEvolvingWilds(
  game: GameCore,
  wilds: CardDef,
  wildsInfo: LandInfo,
): void {
  const colour = colourNeededFromNewLand(game);
  game.putCard(wilds, 'graveyard');
  if (game.avoidsSearchingLibrary()) {
    game.sayEvent('land', 'play Evolving Wilds -> no search (Ob Nixilis)');
    return;
  }
  const basic = game.searchLibrary(() => {
    const found =
      game.library.find(
        (card) => card.land?.basic && card.land[BASIC_TYPE_OF[colour]],
      ) ??
      game.library.find((card) => card.land && card.land.basic) ??
      null;
    if (found && game.opponentTakesFoundCard(found)) return null;
    if (found) {
      game.takeCard(found, 'library');
      game.shuffle();
    }
    return found;
  });
  if (basic) {
    const basicPermanent = new Permanent(
      basic,
      basic.land,
      wildsBasicEntersTapped(game, wilds),
    );
    game.putOntoBattlefield(basicPermanent);
    game.onLandEnter(new Permanent(wilds, wildsInfo), true);
    game.onLandEnter(basicPermanent, false);
  }
  game.sayEvent('land', 'play Evolving Wilds -> crack for', basic ?? 'None');
}

/** The land makes only the colour we need most (a Pathway's face, Multiversal Passage's basic land type). */
function chooseColourOfLand(game: GameCore, landInfo: LandInfo): void {
  const colours = landInfo.oneColourOf!;
  const colourNeeded = colourNeededFromNewLand(game);
  landInfo.mana = colours.includes(colourNeeded) ? colourNeeded : colours[0];
}

/** The lands in our library this fetch land may find. */
export function fetchableLands(game: GameCore, fetchInfo: LandInfo): CardDef[] {
  const landTypes = fetchInfo.fetches ?? [];
  return game.library.filter(
    (card) =>
      card.land !== null &&
      (card.land.basic || !fetchInfo.fetchesOnlyBasics) &&
      landTypes.some(
        (landType) =>
          (card.land as unknown as Record<string, boolean>)[landType] === true,
      ),
  );
}

/** A fetch land: pay 1 life, sacrifice it, and put a land card with one of its basic land types onto the
 *  battlefield untapped (the deck picks: chooseLandToFetch). Cracked as it is played. */
function crackFetchLand(
  game: GameCore,
  fetch: CardDef,
  fetchInfo: LandInfo,
): void {
  game.putCard(fetch, 'graveyard');
  game.loseLife(1);
  if (game.avoidsSearchingLibrary()) {
    game.sayEvent('land', 'play', fetch, '-> no search (Ob Nixilis)');
    return;
  }
  const found = game.searchLibrary(() => {
    const candidates = fetchableLands(game, fetchInfo);
    if (!candidates.length) return null;
    const land =
      game.landChoice?.fetched ?? game.chooseLandToFetch(candidates, false);
    if (game.opponentTakesFoundCard(land)) return null;
    game.takeCard(land, 'library');
    game.shuffle();
    return land;
  });
  game.onLandEnter(new Permanent(fetch, fetchInfo), true);
  if (found) {
    // (a fetched land still enters tapped, or asks for a shock land's 2 life)
    const permanent = new Permanent(
      found,
      found.land,
      landEntersTapped(game, found),
    );
    permanent.sick = isLandCreature(found);
    game.putOntoBattlefield(permanent);
    game.onLandEnter(permanent, false);
  }
  game.sayEvent('land', 'play', fetch, '-> crack for', found ?? 'None');
}

/** A land that returns another land to hand (a bounce land): returns the best one, preferring a nonbasic and a tapped
 *  one. An untapped one is tapped for mana first, so the mana isn't lost. */
function returnLandToHand(game: GameCore): void {
  const others = game.battlefield.filter(
    (permanent) => permanent.land !== null,
  );
  if (!others.length) return;
  others.sort(
    (first, second) =>
      +!first.land!.basic - +!second.land!.basic ||
      +!first.tapped - +!second.tapped,
  );
  const returned = others[0];
  if (!returned.tapped && game.manaSourceKind(returned))
    game.tap(returned, 'N');
  game.takeFromBattlefield(returned);
  game.putCard(returned.card, 'hand');
}

/** Does the basic a "wilds" land fetches enter tapped? Fabled Passage untaps it with four or more lands (the basic
 *  and three others); the others always tap it. */
export function wildsBasicEntersTapped(
  game: GameCore,
  wilds: CardDef,
): boolean {
  return !(
    wilds.name === 'Fabled Passage' && game.landsOnBattlefield().length >= 3
  );
}
