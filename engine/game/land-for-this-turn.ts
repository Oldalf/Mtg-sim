/**
 * Which land to play, by trying each one (`tries_each_land: true`, a deck's config): the land, what a fetch land finds
 * and whether a shock land costs us life are tried on copies of the game, and the choice that lets us cast the most this
 * turn wins (a mana creature on turn 1). When several cast as much, the best land for later: an untapped land is not
 * needed then, so a land that enters tapped comes first.
 * Off by default: land-play.ts scores the lands without trying them.
 */
import type { CardDef } from '../cards/cards';
import { landMakes } from '../cards/cards';
import type { GameCore } from './game-core';
import { fetchableLands, landsWeCouldPlay, playLandCard } from './land-play';
import { firstMax } from '../util/lists';

export interface LandChoice {
  land: CardDef;
  /** What a fetch land finds (null for another land). */
  fetched: CardDef | null;
  paysLife: boolean;
}

/** Spells worth less than this to the deck (GameCore.landWant) don't call for mana this turn. */
const LEAST_WANT = 50;
const COLOUR_SCORE = 2;
const ENTERS_TAPPED_SCORE = 1.5;
/** A land that makes two or more mana. */
const TWO_MANA_SCORE = 3;
/** City of Traitors goes when we play another land. */
const CITY_OF_TRAITORS_SCORE = -4;

/** Plays the land from hand that lets us cast the most this turn. False when there is none to play (or it comes from
 *  another zone: land-play.ts plays those). */
export function playLandForThisTurn(game: GameCore): boolean {
  if (game.landDropsUsed >= game.landDropsAllowed()) return false;
  const lands = landsWeCouldPlay(game);
  if (!lands.length || lands.some((land) => !game.hand.includes(land)))
    return false;
  const choices = [...new Set(lands)].flatMap((land) => choicesFor(game, land));
  const tried = choices.map((choice) => ({
    choice,
    castNow: valueCastAfter(game, choice),
    later: valueForLater(game, choice),
  }));
  const mostCast = Math.max(...tried.map(({ castNow }) => castNow));
  const best = firstMax(
    tried.filter(({ castNow }) => castNow === mostCast),
    ({ later }) => later,
  );
  playChoice(game, best.choice);
  return true;
}

function choicesFor(game: GameCore, land: CardDef): LandChoice[] {
  const fetchable =
    land.land?.special === 'fetch' ? fetchableLands(game, land.land) : [];
  const found: (CardDef | null)[] = fetchable.length
    ? [...new Set(fetchable)]
    : [null];
  return found.flatMap((fetched) => {
    const isShockLand = (fetched ?? land).land?.etb === 'shock';
    const mayPay = isShockLand && game.mayPayLifeForUntappedLand();
    return (mayPay ? [false, true] : [false]).map((paysLife) => ({
      land,
      fetched,
      paysLife,
    }));
  });
}

function playChoice(game: GameCore, choice: LandChoice): void {
  game.landChoice = choice;
  try {
    playLandCard(game, choice.land, 'hand');
  } finally {
    game.landChoice = null;
  }
}

/** The worth of the spells we could cast after this choice, the one we want most first. */
function valueCastAfter(game: GameCore, choice: LandChoice): number {
  const copy = game.copyForSearch();
  playChoice(copy, choice);
  const wanted = [...copy.hand, ...copy.command]
    .filter((card) => card.land === null)
    .map((card) => {
      const [want, cost] = copy.landWant(card);
      return {
        want,
        isInstantOrSorcery: card.isInstantOrSorcery,
        cost: copy.command.includes(card)
          ? copy.commanderCost(card, cost)
          : cost,
      };
    })
    .filter(({ want }) => want >= LEAST_WANT)
    .sort((first, second) => second.want - first.want);
  let value = 0;
  for (const { want, cost, isInstantOrSorcery } of wanted)
    if (copy.pay(cost, isInstantOrSorcery)) value += want;
  return value;
}

/** How good the land is on later turns: our colours it makes, two mana, and no tempo lost by entering tapped now. */
function valueForLater(game: GameCore, choice: LandChoice): number {
  const land = choice.fetched ?? choice.land;
  let value =
    COLOUR_SCORE *
    game.colors.filter((colour) => landMakes(land, colour)).length;
  if (/^C[2-9]$/.test(land.land?.mana ?? '')) value += TWO_MANA_SCORE;
  if (land.name === 'City of Traitors') value += CITY_OF_TRAITORS_SCORE;
  const isTapped =
    land.land?.etb === 'shock' ? !choice.paysLife : game.entersTapped(land);
  if (isTapped) value += ENTERS_TAPPED_SCORE;
  return value + game.landBias(choice.land);
}
