/** Everything Witherbloom's AI may do now, with a score each (higher first). */
import {
  CHORD_OF_CALLING,
  CORPSE_DANCE,
  CROP_ROTATION,
  ENTOMB,
  FINALE_OF_DEVASTATION,
  GAEAS_CRADLE,
  GREEN_SUNS_ZENITH,
  HOLD,
  LAST_MARCH_OF_THE_ENTS,
  MOX_DIAMOND,
  NATURES_RHYTHM,
  OPPOSITION_AGENT,
  RAZAKETH,
  STINGING_STUDY,
  WITHERBLOOM,
} from './cards';
import type { WitherbloomGame } from './game';
import {
  goForTheWin,
  lostLoopPiece,
  missingLoopPieces,
  winningLine,
} from './loops';
import {
  Cost,
  CardDef,
  coloursOf,
  get as getCard,
} from '../../engine/cards/cards';
import { Candidate } from '../../engine/game/game-types';
import { addSaprolingAttack, needsEveryCreature } from './saproling-line';
import { RITUALS } from '../../engine/cards/card-facts';

import {
  AddCandidate,
  LIFE,
  YAWGMOTHS_WILL,
  addGraveyardCards,
  addLifeOrDeath,
  addYawgmothsWill,
} from './recursion';

const DAUTHI_VOIDWALKER = 'Dauthi Voidwalker';
const COLLECTOR_OUPHE = 'Collector Ouphe';
const PRAETORS_GRASP = "Praetor's Grasp";

/** The win comes before everything else. */
export const WIN_SCORE = 99;
/** Searches with X that put a creature onto the battlefield: whether they find green ones only, and the score. */
const X_SEARCHES: Record<string, { isGreenOnly: boolean; score: number }> = {
  [CHORD_OF_CALLING]: { isGreenOnly: false, score: 76 },
  [GREEN_SUNS_ZENITH]: { isGreenOnly: true, score: 72 },
  [NATURES_RHYTHM]: { isGreenOnly: false, score: 70 },
  [FINALE_OF_DEVASTATION]: { isGreenOnly: false, score: 68 },
};
/** Tutors to hand or top: cast when the best line still lacks a card. */
const TUTORS_TO_HAND = new Set([
  'Demonic Tutor',
  'Vampiric Tutor',
  'Beseech the Queen',
]);
const TUTOR_SCORE = 66;
/** Cast only while a missing piece is in the library: it exiles every card above the one it keeps. */
const TAINTED_PACT = 'Tainted Pact';
/** Razaketh's search costs no mana: before the casts, so the mana is left for the card it finds. */
const RAZAKETH_TUTOR_SCORE = 90;
/** Razaketh searches only while our life stays at least this after paying (Soultrader and Marionette need life). */
const LIFE_KEPT_AFTER_RAZAKETH = 8;
const RAZAKETH_LIFE_COST = 2;
const ENTOMB_SCORE = 64;
/** Noxious Revival puts a lost loop piece on top of the library (drawn next turn). */
const NOXIOUS_REVIVAL = 'Noxious Revival';
const NOXIOUS_REVIVAL_SCORE = 62;
/** Crop Rotation finds Gaea's Cradle once this many creatures are out. */
const CREATURES_FOR_CRADLE = 3;
const CROP_ROTATION_SCORE = 74;
/** Stinging Study draws a card and costs a life for each mana value of our commander (8). */
const STINGING_STUDY_SCORE = 75;
const LIFE_KEPT_AFTER_STINGING_STUDY = 10;
/** With more cards than this in hand, much of what it draws would be discarded at the end of the turn. */
const MOST_CARDS_FOR_STINGING_STUDY = 5;
/** Last March of the Ents draws for our greatest toughness, then puts the creatures in hand onto the battlefield. */
const LAST_MARCH_SCORE = 78;
const LEAST_CARDS_FROM_LAST_MARCH = 3;

export function buildCandidates(
  game: WitherbloomGame,
  main2: boolean,
): Candidate[] {
  const candidates: Candidate[] = [];
  const add: AddCandidate = (score, cost, isInstantOrSorcery, action, rock) =>
    candidates.push({ score, cost, isInstantOrSorcery, action, rock });

  for (const commander of game.command.slice())
    add(
      95,
      game.commanderCost(commander, game.effectiveCost(commander)),
      false,
      () => game.castPermanent(commander, true),
    );
  if (!game.inRollout && winningLine(game))
    add(WIN_SCORE, new Cost(), false, () => goForTheWin(game));
  addSaprolingAttack(game, main2, add);
  addRazakethTutor(game, add);
  const seenNames = new Set<string>();
  for (const card of game.hand.slice()) {
    if (
      seenNames.has(card.name) ||
      card.land !== null ||
      (HOLD.has(card.name) && !isCastOnlyInAPod(game, card))
    )
      continue;
    seenNames.add(card.name);
    addHandCardCandidate(game, card, add);
  }
  addGraveyardCards(game, (card, cast) =>
    addHandCardCandidate(game, card, add, cast),
  );
  return candidates;
}

/** A held card cast in a pod only (a goldfish game has no one it stops and no library to take from): Dauthi
 *  Voidwalker and Opposition Agent always (they stop the opponents' graveyards and searches), Praetor's Grasp when it
 *  finds a card to take, Collector Ouphe when no mana source of ours is an artifact (it would stop ours too). */
function isCastOnlyInAPod(game: WitherbloomGame, card: CardDef): boolean {
  if (!game.isPodGame()) return false;
  if (card.name === DAUTHI_VOIDWALKER || card.name === OPPOSITION_AGENT)
    return true;
  if (card.name === PRAETORS_GRASP)
    return game.cardToTakeFromOpponentsLibrary() !== null;
  return (
    card.name === COLLECTOR_OUPHE &&
    !game.battlefield.some(
      (permanent) =>
        permanent.card.types.has('artifact') &&
        game.manaSourceKind(permanent, true) !== null,
    )
  );
}

/** Tutors. Returns false if the card is not one. */
function addTutorCandidate(
  game: WitherbloomGame,
  card: CardDef,
  add: AddCandidate,
  cost: Cost,
  cast: () => boolean,
): boolean {
  if (card.name in X_SEARCHES) {
    addXSearch(game, card, add);
    return true;
  }
  if (card.name === TAINTED_PACT) {
    if (missingLoopPieces(game).some((name) => isInLibrary(game, name)))
      add(TUTOR_SCORE, cost, true, cast);
    return true;
  }
  if (card.name === PRAETORS_GRASP) {
    add(TUTOR_SCORE, cost, true, cast);
    return true;
  }
  if (TUTORS_TO_HAND.has(card.name)) {
    add(TUTOR_SCORE, tutorCost(game, card), true, cast);
    return true;
  }
  return false;
}

/** A card in hand, or in the graveyard under Yawgmoth's Will (`castFromGraveyard`). */
function addHandCardCandidate(
  game: WitherbloomGame,
  card: CardDef,
  add: AddCandidate,
  castFromGraveyard?: () => boolean,
): void {
  const fromGraveyard = castFromGraveyard !== undefined;
  const cost = game.effectiveCost(card, null, fromGraveyard);
  const cast = castFromGraveyard ?? (() => game.castInstantOrSorcery(card));
  if (card.name === LIFE) {
    addLifeOrDeath(game, card, add);
    return;
  }
  if (card.name === YAWGMOTHS_WILL) {
    addYawgmothsWill(game, card, add);
    return;
  }
  if (addTutorCandidate(game, card, add, cost, cast)) return;
  if (card.name === NOXIOUS_REVIVAL) {
    if (lostLoopPiece(game)) add(NOXIOUS_REVIVAL_SCORE, cost, true, cast);
    return;
  }
  if (card.name === CROP_ROTATION) {
    const isCradleWorthIt =
      game.creatures().length >= CREATURES_FOR_CRADLE &&
      isInLibrary(game, GAEAS_CRADLE);
    if (isCradleWorthIt) add(CROP_ROTATION_SCORE, cost, true, cast);
    return;
  }
  if (card.name === STINGING_STUDY) {
    if (isStingingStudyWorthIt(game))
      add(STINGING_STUDY_SCORE, cost, true, cast);
    return;
  }
  if (card.name === LAST_MARCH_OF_THE_ENTS) {
    const cardsDrawn = Math.max(
      0,
      ...game.creatures().map((creature) => game.toughness(creature)),
    );
    if (cardsDrawn >= LEAST_CARDS_FROM_LAST_MARCH)
      add(LAST_MARCH_SCORE, cost, true, cast);
    return;
  }
  if (card.name === ENTOMB) {
    if (isEntombUseful(game)) add(ENTOMB_SCORE, cost, true, cast);
    return;
  }
  // the engine adds a ritual only when it pays for a play (GameCore.ritualCandidates)
  if (RITUALS.has(card.name)) return;
  // nothing to discard: it would go to the graveyard
  if (
    card.name === MOX_DIAMOND &&
    game.hand.every((handCard) => handCard.land === null)
  )
    return;
  if (card.isInstantOrSorcery) {
    add(30, cost, true, cast);
    return;
  }
  add(
    game.battlefieldValue(card),
    cost,
    false,
    castFromGraveyard ?? (() => game.castPermanent(card)),
    card.rock ? card : undefined,
  );
}

function isStingingStudyWorthIt(game: WitherbloomGame): boolean {
  const cardsDrawn = getCard(WITHERBLOOM).manaValue;
  return (
    game.myLife - cardsDrawn >= LIFE_KEPT_AFTER_STINGING_STUDY &&
    game.hand.length <= MOST_CARDS_FOR_STINGING_STUDY
  );
}

function isInLibrary(game: WitherbloomGame, name: string): boolean {
  return game.library.some((card) => card.name === name);
}

/** Razaketh: pay 2 life and sacrifice a creature that is no loop piece for a piece of the best line still in the
 *  library. */
function addRazakethTutor(game: WitherbloomGame, add: AddCandidate): void {
  const razaketh = game.findPermanent(RAZAKETH);
  if (!razaketh || winningLine(game) || needsEveryCreature(game)) return;
  if (game.myLife - RAZAKETH_LIFE_COST < LIFE_KEPT_AFTER_RAZAKETH) return;
  if (!missingLoopPieces(game).some((name) => isInLibrary(game, name))) return;
  const fodder = game.creatureToSacrificeFor(razaketh);
  if (!fodder) return;
  add(RAZAKETH_TUTOR_SCORE, new Cost(), false, () => {
    if (!game.activateAbility(razaketh, 'tutor', [fodder])) return false;
    game.razakethTutors++;
    return true;
  });
}

/** Beseech the Queen's {2/B} three times: three black, or the generic mana affinity makes cheaper, if that costs less. */
function tutorCost(game: WitherbloomGame, card: CardDef): Cost {
  const cost = game.effectiveCost(card);
  if (card.name !== 'Beseech the Queen') return cost;
  const blackOnly = game.effectiveCost(card, new Cost(0, 0, 3));
  return blackOnly.manaValue < cost.manaValue ? blackOnly : cost;
}

/** Entomb finds a creature for Corpse Dance: only with Corpse Dance in hand and no creature in the graveyard (and not
 *  under Yawgmoth's Will, which exiles it). */
function isEntombUseful(game: WitherbloomGame): boolean {
  return (
    !game.isGraveyardReplacedByExile() &&
    game.hand.some((card) => card.name === CORPSE_DANCE) &&
    !game.graveyard.some((card) => card.isCreature)
  );
}

/** The cost of an X spell with this X: affinity and convoke apply to the whole of it. */
function costWithX(game: WitherbloomGame, card: CardDef, x: number): Cost {
  return game.effectiveCost(card, card.cost.plus(new Cost(x)));
}

/** Chord of Calling, Green Sun's Zenith, Nature's Rhythm, Finale: X is the mana value of the creature we want (a piece
 *  of the best line), among those we can pay for. */
function addXSearch(
  game: WitherbloomGame,
  card: CardDef,
  add: AddCandidate,
): void {
  const { isGreenOnly, score } = X_SEARCHES[card.name];
  let largestX = 0;
  while (
    largestX < 20 &&
    game.canPay(costWithX(game, card, largestX + 1), true)
  )
    largestX++;
  const findable = game.library.filter(
    (candidate) =>
      candidate.isCreature &&
      candidate.manaValue <= largestX &&
      game.searchBonus(candidate) > 0 &&
      (!isGreenOnly || coloursOf(candidate).includes('G')),
  );
  if (!findable.length) return;
  const target = game.cardToPutOntoBattlefieldFromLibrary(findable, card);
  const x = target.manaValue;
  add(score, costWithX(game, card, x), true, () =>
    game.castInstantOrSorceryWithX(card, x),
  );
}
