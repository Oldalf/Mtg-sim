/**
 * Griselbrand for two mana: Entomb puts him in our graveyard, Reanimate brings him back for 8 life, and each 7 life
 * more draws seven cards, until the win is in hand. (Persist can't: he is legendary.)
 *
 * Best in the end step before our turn, with a flash enabler for Reanimate: we untap with every card he drew, and no
 * opponent attacks us at low life. So with all of it ready we keep the mana for that window.
 */
import { CardDef, Cost } from '../../../engine/cards/cards';
import {
  drawWithGriselbrandAsOftenAsChosen,
  GRISELBRAND_CARDS_DRAWN,
  GRISELBRAND_LIFE_COST,
} from '../../../engine/card-rules/black-creatures';
import { Candidate } from '../../../engine/game/game-types';
import { REANIMATE } from '../../../engine/game/oracle-combo-deck';
import { ENTOMB } from '../shared/mill-loops/cards';
import { cardInHand } from '../shared/mill-loops/gale-casts';
import { GRISELBRAND, RAIN_OF_FILTH } from './cards';
import {
  gainSorceryFlash,
  sorceryFlashCost,
  sorceryFlashCostOnOpponentsTurn,
  usesOpponentsEndStep,
} from '../../../engine/game/instant-speed';
import type { GaleHauntedUndyingGame } from './game';

/** Above the tutors: he finds more than one card. */
export const GRISELBRAND_REANIMATION_SCORE = 88;
const DRAW_SCORE = 95;
/** Before the tutors, which his mana pays for. */
const SACRIFICE_SCORE = 94;
const LIFE_FOR_REANIMATE = 8;
/** Oracle and Demonic Consultation, or Tainted Pact with a land to spare. */
const MANA_SOURCES_FOR_THE_WIN = 4;
/** He must draw at least twice to be worth the two cards. */
const LEAST_LIFE_TO_BRING_HIM_BACK =
  LIFE_FOR_REANIMATE + 2 * GRISELBRAND_LIFE_COST + 1;
/** Cards kept in the library: Oracle's exiler and our next draws need some. */
const LEAST_LIBRARY_AFTER_DRAWING = 7;

const isIn = (cards: CardDef[], name: string): boolean =>
  cards.some((card) => card.name === name);

/** Do we want him back now: a piece of the win is missing, and the life is there? */
export const isGriselbrandWanted = (game: GaleHauntedUndyingGame): boolean =>
  !game.isOnBattlefield(GRISELBRAND) &&
  game.winPiecesMissing().length > 0 &&
  game.myLife >= LEAST_LIFE_TO_BRING_HIM_BACK;

export function griselbrandCandidates(
  game: GaleHauntedUndyingGame,
): Candidate[] {
  if (game.timesToPayLifeForGriselbrand() > 0) return [drawSeven(game)];
  if (game.isOnBattlefield(GRISELBRAND) && !game.isInOpponentsTurn)
    return payForHisCards(game);
  const spells = spellsThatBringHimBack(game);
  if (!spells) return [];
  const flashCost = sorceryFlashCost(game); // (none in our own main phase)
  if (!flashCost) return [];
  return [
    {
      score: GRISELBRAND_REANIMATION_SCORE,
      cost: spells.cost.plus(flashCost),
      isInstantOrSorcery: true,
      isPaidInItsAction: true,
      action: () =>
        gainSorceryFlash(game, spells.cost) &&
        bringGriselbrandBack(game, spells.reanimate, spells.entomb),
    },
  ];
}

/** Each makes at least four black mana from him, once he has drawn what he can. */
const SPELLS_THAT_SACRIFICE_HIM = ['Sacrifice', 'Culling the Weak'];
/** Rain of Filth makes as much with this many lands, and he stays. */
const LANDS_FOR_RAIN_OF_FILTH = 4;

const spellThatPaysForHisCards = (
  game: GaleHauntedUndyingGame,
): CardDef | undefined =>
  (game.landsOnBattlefield().length >= LANDS_FOR_RAIN_OF_FILTH
    ? cardInHand(game, RAIN_OF_FILTH)
    : undefined) ??
  SPELLS_THAT_SACRIFICE_HIM.map((name) => cardInHand(game, name)).find(
    (card) => card !== undefined,
  );

/** The cards he drew need mana this turn: he pays for them, unless the win is paid for already. */
function payForHisCards(game: GaleHauntedUndyingGame): Candidate[] {
  const spell = spellThatPaysForHisCards(game);
  if (!spell || game.canPayForTheOracleWin()) return [];
  return [
    {
      score: SACRIFICE_SCORE,
      cost: game.effectiveCost(spell),
      isInstantOrSorcery: true,
      action: () => {
        game.isSacrificingGriselbrand = true;
        try {
          return game.castInstantOrSorcery(spell);
        } finally {
          game.isSacrificingGriselbrand = false;
        }
      },
    },
  ];
}

interface ReanimationSpells {
  reanimate: CardDef;
  /** Undefined when he is in our graveyard already. */
  entomb: CardDef | undefined;
  cost: Cost;
}

function spellsThatBringHimBack(
  game: GaleHauntedUndyingGame,
): ReanimationSpells | null {
  const reanimate = cardInHand(game, REANIMATE);
  if (!reanimate || !isGriselbrandWanted(game)) return null;
  const reanimateCost = game.effectiveCost(reanimate);
  if (isIn(game.graveyard, GRISELBRAND))
    return { reanimate, entomb: undefined, cost: reanimateCost };
  const entomb = cardInHand(game, ENTOMB);
  if (!entomb || !isIn(game.library, GRISELBRAND)) return null;
  const cost = reanimateCost.plus(game.effectiveCost(entomb));
  return { reanimate, entomb, cost };
}

/** The mana to keep in our own turn for Griselbrand in the end step before the next one, or null. */
export function manaKeptForGriselbrand(
  game: GaleHauntedUndyingGame,
): Cost | null {
  if (!usesOpponentsEndStep(game) || game.isInOpponentsTurn) return null;
  const spells = spellsThatBringHimBack(game);
  const flashCost = sorceryFlashCostOnOpponentsTurn(game);
  if (!spells || !flashCost) return null;
  const cost = spells.cost.plus(flashCost);
  return game.canPay(cost, true) ? cost : null;
}

function bringGriselbrandBack(
  game: GaleHauntedUndyingGame,
  reanimate: CardDef,
  entomb: CardDef | undefined,
): boolean {
  game.isReanimatingGriselbrand = true;
  try {
    if (entomb && !game.castInstantOrSorcery(entomb)) return false;
    return (
      isIn(game.graveyard, GRISELBRAND) &&
      game.hand.includes(reanimate) &&
      game.castInstantOrSorcery(reanimate)
    );
  } finally {
    game.isReanimatingGriselbrand = false;
  }
}

const drawSeven = (game: GaleHauntedUndyingGame): Candidate => ({
  score: DRAW_SCORE,
  cost: new Cost(0),
  isInstantOrSorcery: false,
  action: () => {
    const griselbrand = game.findPermanent(GRISELBRAND);
    return (
      !!griselbrand && drawWithGriselbrandAsOftenAsChosen(game, griselbrand) > 0
    );
  },
});

/** One payment at a time, while a piece of the win or the mana for it is missing. */
export function timesToDrawWithGriselbrand(
  game: GaleHauntedUndyingGame,
): number {
  const isWinReady =
    !game.winPiecesMissing().length &&
    (game.isInOpponentsTurn
      ? canPayAfterUntapping(game)
      : game.canPayForTheOracleWin());
  // (in the window our turn comes next: no opponent can attack us in between)
  // (nor when he pays for the win this turn)
  const lifeKept =
    game.isInOpponentsTurn || spellThatPaysForHisCards(game)
      ? 1
      : Number(game.config.griselbrand_life_kept);
  const canDraw =
    game.isOnBattlefield(GRISELBRAND) &&
    game.myLife - GRISELBRAND_LIFE_COST >= lifeKept &&
    game.library.length >=
      GRISELBRAND_CARDS_DRAWN + LEAST_LIBRARY_AFTER_DRAWING;
  return canDraw && !isWinReady ? 1 : 0;
}

const canPayAfterUntapping = (game: GaleHauntedUndyingGame): boolean =>
  game.battlefield.filter(
    (permanent) => game.manaSourceKind(permanent) !== null,
  ).length >= MANA_SOURCES_FOR_THE_WIN;

/** The other half of Entomb and Reanimate, for a tutor while both pieces of the Oracle win are missing. */
export function griselbrandPieceToFind(
  game: GaleHauntedUndyingGame,
  allowed: (card: CardDef) => boolean,
): CardDef | null {
  const canComeBack =
    isIn([...game.library, ...game.graveyard], GRISELBRAND) &&
    isGriselbrandWanted(game) &&
    !game.hasOracle() &&
    !game.libraryExilerInHand();
  if (!canComeBack) return null;
  const isBinned = isIn(game.graveyard, GRISELBRAND);
  const wanted =
    isBinned || cardInHand(game, ENTOMB)
      ? REANIMATE
      : cardInHand(game, REANIMATE)
        ? ENTOMB
        : null;
  if (!wanted || cardInHand(game, wanted)) return null;
  return (
    game.library.find((card) => card.name === wanted && allowed(card)) ?? null
  );
}
