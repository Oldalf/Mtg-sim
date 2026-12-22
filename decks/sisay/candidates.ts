/** Everything Sisay's AI may do now, with a score each (higher first). */
import {
  creatureForImposterMechToCopy,
  IMPOSTER_MECH,
} from '../../engine/card-rules/copies';
import {
  CHORD_OF_CALLING,
  CHROME_MOX,
  COMBO_PIECES,
  DEMONIC_TUTOR,
  ELADAMRIS_CALL,
  ELDRITCH_EVOLUTION,
  ENLIGHTENED_TUTOR,
  WORLDLY_TUTOR,
  GREEN_SUNS_ZENITH,
  HOLD,
  IMPERIAL_SEAL,
  MOX_DIAMOND,
  NATURES_RHYTHM,
  NEOFORM,
  SUMMONERS_PACT,
  VAMPIRIC_TUTOR,
  WARREN_SOULTRADER,
} from './cards';
import { FORMIDABLE_SPEAKER } from '../../engine/card-rules/untappers';
import type { SisayGame } from './game';
import { goForTheLoops, mayHaveLoop } from './loops';
import { CardDef, Cost, coloursOf } from '../../engine/cards/cards';
import { canActivateFromHand } from '../../engine/game/activated-abilities';
import { COLOSSAL_SKYTURTLE } from '../../engine/card-rules/tutor-and-value-creatures';
import { Candidate } from '../../engine/game/game-types';
import {
  abilityNamed,
  canActivateAbility,
} from '../../engine/game/activated-abilities';
import { firstMin } from '../../engine/util/lists';

type AddCandidate = (
  score: number,
  cost: Cost,
  isInstantOrSorcery: boolean,
  action: () => boolean,
  rock?: CardDef,
) => void;

/** Tutors to hand or to the top, cast in the main phase. */
const SORCERY_TUTOR_SCORES: Record<string, number> = {
  [DEMONIC_TUTOR]: 68,
  [IMPERIAL_SEAL]: 66,
};
/** Tutors cast in the end step window of the opponents' turns (instants), with the mana left from our turn. */
const INSTANT_TUTOR_SCORES: Record<string, number> = {
  [VAMPIRIC_TUTOR]: 70,
  [ENLIGHTENED_TUTOR]: 66,
  [WORLDLY_TUTOR]: 66,
  [ELADAMRIS_CALL]: 66,
};
/** Searches with X that put a creature onto the battlefield, and whether they find green ones only. */
const X_SEARCHES: Record<string, { isGreenOnly: boolean; score: number }> = {
  [GREEN_SUNS_ZENITH]: { isGreenOnly: true, score: 72 },
  [NATURES_RHYTHM]: { isGreenOnly: false, score: 72 },
  [CHORD_OF_CALLING]: { isGreenOnly: false, score: 72 },
};
const CROP_ROTATION = 'Crop Rotation';
const SKYTURTLE_BOUNCE = 'bounce a creature';
/** Bouncing an opponent's threat: below the tutors and the combo, above most permanents. */
const SKYTURTLE_BOUNCE_SCORE = 60;
/** Just below Sisay herself and the loops. */
const SPEAKER_FOR_SOULTRADER_SCORE = 93;
/** A legend that lets Sisay find more: above most creatures, below her search. */
const SISAY_REACH_SCORE = 85;
/** Wan Shi Tong's X: at least 2 (it draws half X), at most what the mana could ever want. */
const WAN_SHI_TONG = 'Wan Shi Tong, Librarian';
const WAN_SHI_TONG_MINIMUM_X = 2;
/** In a pod any X: each opponent's search draws a card, the one it is cast in response to too. */
const WAN_SHI_TONG_POD_MINIMUM_X = 0;
const WAN_SHI_TONG_MAXIMUM_X = 6;
/** Wan Shi Tong in a pod's end step, when no opponent searched: below Sisay's search and the tutors. */
const WAN_SHI_TONG_END_STEP_SCORE = 10;
/** The loops come before everything else. */
export const LOOP_SCORE = 99;
/** Sisay's own search, in the end step window: above every tutor. */
const SISAY_SEARCH_SCORE = 90;
/** Summoner's Pact is cast once we can pay its {2}{G}{G} at the next upkeep with mana to spare. */
const MANA_SOURCES_FOR_PACT = 5;

export function buildCandidates(game: SisayGame, _main2: boolean): Candidate[] {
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
  addLoopCandidate(game, add);
  addSisaySearch(game, add);
  addImposterMechCandidate(game, add);
  const seenNames = new Set<string>();
  for (const card of game.hand.slice()) {
    if (seenNames.has(card.name) || card.land !== null || HOLD.has(card.name))
      continue;
    seenNames.add(card.name);
    if (card.name in INSTANT_TUTOR_SCORES || card.name === CHORD_OF_CALLING)
      continue; // cast in the end step window
    if (addTutorCandidate(game, card, add)) continue;
    if (card.name === CROP_ROTATION) {
      if (game.landWorthCropRotation())
        add(74, game.effectiveCost(card), true, () =>
          game.castInstantOrSorcery(card),
        );
      continue;
    }
    if (card.isInstantOrSorcery) {
      add(30, game.effectiveCost(card), true, () =>
        game.castInstantOrSorcery(card),
      );
      continue;
    }
    if (card.name === COLOSSAL_SKYTURTLE) addSkyturtleChannel(game, card, add);
    if (!mayCastPermanent(game, card)) continue;
    if (card.name === WAN_SHI_TONG) {
      // In a pod it is held for an opponent's search (castWanShiTongInResponseToSearch) or the end step.
      if (!game.isPodGame())
        addWanShiTongCandidate(
          game,
          card,
          add,
          permanentScore(game, card),
          WAN_SHI_TONG_MINIMUM_X,
        );
      continue;
    }
    add(
      permanentScore(game, card),
      game.effectiveCost(card),
      false,
      () => game.castPermanent(card),
      card.rock ? card : undefined,
    );
  }
  return candidates;
}

/** Colossal Skyturtle's channel (discard it): in a pod, {1}{U} bounces an opponent's threat (the engine's rule only
 *  allows one); else {2}{G} returns our best graveyard card to hand, when that card is worth more than casting the
 *  Turtle. */
function addSkyturtleChannel(
  game: SisayGame,
  card: CardDef,
  add: AddCandidate,
): void {
  if (canActivateFromHand(game, card, SKYTURTLE_BOUNCE))
    add(SKYTURTLE_BOUNCE_SCORE, Cost.parse('{1}{U}'), false, () =>
      game.activateFromHand(card, SKYTURTLE_BOUNCE),
    );
  const best = game.cardToReturnToHand(game.graveyard);
  if (!best) return;
  const returnValue = game.returnToHandValue(best);
  if (returnValue <= permanentScore(game, card)) return;
  add(returnValue, Cost.parse('{2}{G}'), false, () =>
    game.activateFromHand(card, 'return from graveyard'),
  );
}

/** Wan Shi Tong is cast with the largest X we can pay, at least the X that draws a card. */
/** A pod: Imposter Mech copies an opponent's creature for its enter trigger, scored as we value that creature. */
function addImposterMechCandidate(game: SisayGame, add: AddCandidate): void {
  const mech = game.hand.find((card) => card.name === IMPOSTER_MECH);
  const original = mech && creatureForImposterMechToCopy(game);
  if (!original) return;
  add(game.battlefieldValue(original), game.effectiveCost(mech), false, () =>
    game.castPermanent(mech),
  );
}

function addWanShiTongCandidate(
  game: SisayGame,
  card: CardDef,
  add: AddCandidate,
  score: number,
  minimumX: number,
): void {
  if (!game.canPay(card.cost.withGeneric(minimumX))) return;
  const xValue = largestWanShiTongX(game, card);
  if (xValue < minimumX) return;
  add(score, card.cost.withGeneric(xValue), false, () =>
    game.castPermanentWithX(card, xValue),
  );
}

function largestWanShiTongX(game: SisayGame, card: CardDef): number {
  let xValue = 0;
  while (
    xValue < WAN_SHI_TONG_MAXIMUM_X &&
    game.canPay(card.cost.withGeneric(xValue + 1))
  )
    xValue++;
  return xValue;
}

/** A pod: an opponent is searching its library, so Wan Shi Tong (flash) comes in now, in response, and its trigger
 *  draws for that search. */
export function castWanShiTongInResponseToSearch(game: SisayGame): void {
  if (game.inRollout) return;
  const card = game.hand.find((handCard) => handCard.name === WAN_SHI_TONG);
  if (!card) return;
  if (!game.canPay(card.cost.withGeneric(WAN_SHI_TONG_POD_MINIMUM_X))) return;
  game.castPermanentWithX(card, largestWanShiTongX(game, card));
}

/** How much we want to cast this permanent now: its value on the battlefield; Formidable Speaker comes early when it
 *  fetches Soultrader (it discards a card for him, and is a creature for him to sacrifice later), and so does a legend
 *  that lets Sisay find more. */
function permanentScore(game: SisayGame, card: CardDef): number {
  if (
    card.name === FORMIDABLE_SPEAKER &&
    game.hand.length > 1 &&
    game.isSoultraderWanted() &&
    !game.hand.some((other) => other.name === WARREN_SOULTRADER)
  )
    return SPEAKER_FOR_SOULTRADER_SCORE;
  const value = game.battlefieldValue(card);
  return game.doesRaiseSisaysReach(card)
    ? Math.max(value, SISAY_REACH_SCORE)
    : value;
}

/** The loops (loops.ts), first of all: a free action that looks for them and plays them (false when there are
 *  none; a position is searched once). */
function addLoopCandidate(game: SisayGame, add: AddCandidate): void {
  if (mayHaveLoop(game))
    add(LOOP_SCORE, new Cost(), false, () => goForTheLoops(game));
}

/** Sisay's search. On our own turn too: the reserve (SisayGame.podReserve) keeps WUBRG for the end step unless
 *  there is mana for both, or Tyvar or Shang-Chi lets what she fetches tap at once. */
function addSisaySearch(game: SisayGame, add: AddCandidate): void {
  const sisay = game.sisay();
  const search = sisay && abilityNamed(sisay, 'search');
  if (!sisay || !search || !canActivateAbility(game, sisay, search)) return;
  // payable only with mana for creatures' abilities (Shang-Chi): the planner's check of the cost can't see that mana
  const cost = game.abilityManaCost(sisay, 'search')!;
  const costForPlanner = game.canPay(cost, true) ? cost : new Cost();
  add(SISAY_SEARCH_SCORE, costForPlanner, true, () =>
    game.activateAbility(sisay, 'search'),
  );
}

/** The end step window of the opponents' turns: Sisay's search, then the instant tutors. */
export function buildEndStepCandidates(game: SisayGame): Candidate[] {
  const candidates: Candidate[] = [];
  const add: AddCandidate = (score, cost, isInstantOrSorcery, action) =>
    candidates.push({ score, cost, isInstantOrSorcery, action });
  addSisaySearch(game, add);
  const seenNames = new Set<string>();
  for (const card of game.hand.slice()) {
    if (seenNames.has(card.name)) continue;
    seenNames.add(card.name);
    if (card.name in INSTANT_TUTOR_SCORES)
      add(INSTANT_TUTOR_SCORES[card.name], game.effectiveCost(card), true, () =>
        game.castInstantOrSorcery(card),
      );
    else if (card.name === CHORD_OF_CALLING) addXSearch(game, card, add);
    else if (card.name === WAN_SHI_TONG && game.isPodGame())
      addWanShiTongCandidate(
        game,
        card,
        add,
        WAN_SHI_TONG_END_STEP_SCORE,
        WAN_SHI_TONG_POD_MINIMUM_X,
      );
  }
  return candidates;
}

/** A tutor of the main phase (true when the card is one, whether it is cast now or not). */
function addTutorCandidate(
  game: SisayGame,
  card: CardDef,
  add: AddCandidate,
): boolean {
  const cost = game.effectiveCost(card);
  const cast = () => game.castInstantOrSorcery(card);
  if (card.name in SORCERY_TUTOR_SCORES) {
    add(SORCERY_TUTOR_SCORES[card.name], cost, true, cast);
    return true;
  }
  if (card.name in X_SEARCHES) {
    addXSearch(game, card, add);
    return true;
  }
  if (card.name === NEOFORM) {
    addNeoform(game, card, add);
    return true;
  }
  if (card.name === ELDRITCH_EVOLUTION) {
    addEldritchEvolution(game, card, add);
    return true;
  }
  if (card.name === SUMMONERS_PACT) {
    if (game.manaSources() >= MANA_SOURCES_FOR_PACT) add(64, cost, true, cast);
    return true;
  }
  return false;
}

/** Green Sun's Zenith, Nature's Rhythm, Chord of Calling: X is the mana value of the creature we want, among those
 *  we can pay for. */
function addXSearch(game: SisayGame, card: CardDef, add: AddCandidate): void {
  const { isGreenOnly, score } = X_SEARCHES[card.name];
  const cost = game.effectiveCost(card);
  const largestX = largestPayableX(game, cost);
  const findable = game.library.filter(
    (candidate) =>
      candidate.isCreature &&
      candidate.manaValue <= largestX &&
      (!isGreenOnly || coloursOf(candidate).includes('G')),
  );
  if (!findable.length) return;
  const target = game.cardToPutOntoBattlefieldFromLibrary(findable, card);
  const x = target.manaValue;
  add(score, cost.withGeneric(cost.generic + x), true, () =>
    game.castInstantOrSorceryWithX(card, x),
  );
}

/** The largest X we can pay on top of this cost. */
function largestPayableX(game: SisayGame, cost: Cost): number {
  let x = 0;
  while (x < 20 && game.canPay(cost.withGeneric(cost.generic + x + 1), true))
    x++;
  return x;
}

/** Neoform: only when the creature it sacrifices (the one we want least) has a creature one mana value up to find. */
function addNeoform(game: SisayGame, card: CardDef, add: AddCandidate): void {
  const fodder = leastWantedCreatureBesidesSisay(game);
  if (!fodder) return;
  const manaValue = fodder.card.manaValue + 1;
  if (
    !game.library.some(
      (candidate) => candidate.isCreature && candidate.manaValue === manaValue,
    )
  )
    return;
  add(70, game.effectiveCost(card), true, () =>
    game.castInstantOrSorceryChoosing(card, fodder),
  );
}

/** Eldritch Evolution (a creature of up to two mana value more than the one it sacrifices): when it finds a combo
 *  piece, even for a mana creature, or else a creature we want more than the one we give up. A combo piece is never
 *  given up. */
function addEldritchEvolution(
  game: SisayGame,
  card: CardDef,
  add: AddCandidate,
): void {
  const fodder = leastWantedCreatureBesidesSisay(game, COMBO_PIECES);
  if (!fodder) return;
  const target = game.tutorTarget(
    (candidate) =>
      candidate.isCreature && candidate.manaValue <= fodder.card.manaValue + 2,
    false,
  );
  if (!target) return;
  const isUpgrade =
    COMBO_PIECES.has(target.name) ||
    game.battlefieldValue(target) > game.battlefieldValue(fodder.card);
  if (!isUpgrade) return;
  add(70, game.effectiveCost(card), true, () =>
    game.castInstantOrSorceryChoosing(card, fodder),
  );
}

/** The creature to give up for Neoform or Eldritch Evolution, never one of those to keep. */
function leastWantedCreatureBesidesSisay(
  game: SisayGame,
  namesToKeep = new Set<string>(),
) {
  const sisay = game.sisay();
  const others = game
    .creatures()
    .filter(
      (creature) => creature !== sisay && !namesToKeep.has(creature.card.name),
    );
  return others.length
    ? firstMin(others, (creature) => game.battlefieldValue(creature.card))
    : null;
}

/** Chrome Mox needs a coloured nonland, nonartifact card to imprint, Mox Diamond a land card besides the one we
 *  play this turn. */
function mayCastPermanent(game: SisayGame, card: CardDef): boolean {
  if (card.name === CHROME_MOX)
    return game.hand.some(
      (other) =>
        other !== card &&
        other.land === null &&
        !other.types.has('artifact') &&
        coloursOf(other).length > 0,
    );
  if (card.name === MOX_DIAMOND) {
    const landsInHand = game.hand.filter((other) => other.land !== null);
    return landsInHand.length >= (game.landPlayed ? 1 : 2);
  }
  return true;
}
