/**
 * The ways this deck gets Griselbrand onto the battlefield, as candidates (score above every tutor, below the Oracle
 * win): Reanimate / Animate Dead / Necromancy on a binned Griselbrand (Entomb first when it is still in the library),
 * Polymorph and Proteus Staff when Griselbrand is the next creature card of the library, Show and Tell with it in
 * hand. Griselbrand then draws (drawLine) once the tutors in hand have been cast.
 */
import { CardDef, Cost } from '../../../engine/cards/cards';
import { drawWithGriselbrandAsOftenAsChosen } from '../../../engine/card-rules/black-creatures';
import { Candidate } from '../../../engine/game/game-types';
import type { GaleGriselbrandPolymorphGame } from './game';
import {
  ENTOMB,
  GRISELBRAND,
  POLYMORPH,
  PROTEUS_STAFF,
  REANIMATION_SPELLS_OF_DECK,
  SHOW_AND_TELL,
} from './cards';

const LINE_SCORE = 96;
/** Below a tutor for a missing piece (85): the tutors in hand are cast before life is paid for cards. */
export const DRAW_SCORE = 80;
const ENTOMB_ALONE_SCORE = 40;

/** Pays 7 life for seven cards as often as timesToPayLifeForGriselbrand allows (it says one, while a piece of the
 *  win is missing). */
export function drawWithGriselbrand(
  game: GaleGriselbrandPolymorphGame,
): number {
  const griselbrand = game.findPermanent(GRISELBRAND);
  if (!griselbrand) return 0;
  let timesDrawn = 0;
  for (let times = 1; times > 0;) {
    times = drawWithGriselbrandAsOftenAsChosen(game, griselbrand);
    timesDrawn += times;
  }
  return timesDrawn;
}

function castSpell(game: GaleGriselbrandPolymorphGame, card: CardDef): boolean {
  return card.isInstantOrSorcery
    ? game.castInstantOrSorcery(card)
    : game.castPermanent(card);
}

function inHand(game: GaleGriselbrandPolymorphGame, name: string) {
  return game.hand.find((card) => card.name === name);
}

/** A line that ends with Griselbrand in play (the draw is its own candidate: drawLine). */
function line(
  cost: Cost,
  isInstantOrSorcery: boolean,
  putGriselbrandIn: () => boolean,
): Candidate {
  return {
    score: LINE_SCORE,
    cost,
    isInstantOrSorcery,
    isPaidInItsAction: true,
    action: putGriselbrandIn,
  };
}

/** The cheapest reanimation spell in hand, or null. */
function reanimationSpellInHand(
  game: GaleGriselbrandPolymorphGame,
): CardDef | null {
  const spells = REANIMATION_SPELLS_OF_DECK.map((name) =>
    inHand(game, name),
  ).filter((card): card is CardDef => card !== undefined);
  if (!spells.length) return null;
  return spells.reduce((cheapest, spell) =>
    game.effectiveCost(spell).manaValue < game.effectiveCost(cheapest).manaValue
      ? spell
      : cheapest,
  );
}

function reanimationLines(game: GaleGriselbrandPolymorphGame): Candidate[] {
  const spell = reanimationSpellInHand(game);
  if (!spell) return [];
  const spellCost = game.effectiveCost(spell);
  if (game.isInGraveyard(GRISELBRAND))
    return [
      line(spellCost, spell.isInstantOrSorcery, () => castSpell(game, spell)),
    ];
  const entomb = inHand(game, ENTOMB);
  if (!entomb || !game.isInLibrary(GRISELBRAND)) return [];
  return [
    line(spellCost.plus(game.effectiveCost(entomb)), true, () => {
      if (!game.castInstantOrSorcery(entomb)) return false;
      // (Gale's recast of Entomb may have wheeled the hand away: the spell is looked up again)
      const spellLeft = game.hand.find((card) => card === spell);
      return (
        game.isInGraveyard(GRISELBRAND) &&
        !!spellLeft &&
        castSpell(game, spellLeft)
      );
    }),
  ];
}

/** In a rollout the library is shuffled: the reveal is then a guess, so the line is tried anyway. */
const isGriselbrandNext = (game: GaleGriselbrandPolymorphGame) =>
  game.inRollout || game.isGriselbrandNextCreatureInLibrary();

/** Offered whenever a target is there (the planner's copies shuffle the library, so the candidate list must not depend
 *  on its order); the action only goes ahead when Griselbrand is the next creature card, else it does nothing. */
function polymorphLines(game: GaleGriselbrandPolymorphGame): Candidate[] {
  const target = game.creatureToPolymorph();
  if (!target) return [];
  const lines: Candidate[] = [];
  const polymorph = inHand(game, POLYMORPH);
  if (polymorph)
    lines.push(
      line(
        game.effectiveCost(polymorph),
        true,
        () =>
          isGriselbrandNext(game) &&
          game.castInstantOrSorceryChoosing(polymorph, target),
      ),
    );
  const staff = game.findPermanent(PROTEUS_STAFF);
  const staffCost = staff && game.abilityManaCost(staff, 'proteus');
  if (staff && staffCost && !staff.tapped)
    lines.push(
      line(
        staffCost,
        false,
        () =>
          isGriselbrandNext(game) &&
          game.activateAbility(staff, 'proteus', [target]),
      ),
    );
  return lines;
}

function showAndTellLines(game: GaleGriselbrandPolymorphGame): Candidate[] {
  const showAndTell = inHand(game, SHOW_AND_TELL);
  if (!showAndTell || !inHand(game, GRISELBRAND)) return [];
  return [
    line(game.effectiveCost(showAndTell), true, () =>
      game.castInstantOrSorcery(showAndTell),
    ),
  ];
}

/** Entomb with nothing to reanimate yet: Griselbrand waits in the graveyard (cheap, and Scion or a later draw finds the
 *  spell). */
function entombAlone(game: GaleGriselbrandPolymorphGame): Candidate[] {
  const entomb = inHand(game, ENTOMB);
  if (!entomb || !game.isInLibrary(GRISELBRAND)) return [];
  return [
    {
      score: ENTOMB_ALONE_SCORE,
      cost: game.effectiveCost(entomb),
      isInstantOrSorcery: true,
      action: () => game.castInstantOrSorcery(entomb),
    },
  ];
}

/** Griselbrand is out and a piece of the win is missing: draw. */
function drawLine(game: GaleGriselbrandPolymorphGame): Candidate[] {
  if (
    !game.isOnBattlefield(GRISELBRAND) ||
    game.timesToPayLifeForGriselbrand() === 0
  )
    return [];
  return [
    {
      score: DRAW_SCORE,
      cost: new Cost(),
      isInstantOrSorcery: false,
      action: () => drawWithGriselbrand(game) > 0,
    },
  ];
}

export function griselbrandCandidates(
  game: GaleGriselbrandPolymorphGame,
): Candidate[] {
  if (game.isOnBattlefield(GRISELBRAND)) return drawLine(game);
  return [
    ...reanimationLines(game),
    ...polymorphLines(game),
    ...showAndTellLines(game),
    ...entombAlone(game),
  ];
}
