/** Everything Kinnan's AI may do now, with a score each (higher first). */
import {
  CHROME_MOX,
  CROP_ROTATION,
  GREEN_SUNS_ZENITH,
  HOLD,
  MOX_DIAMOND,
  NATURES_RHYTHM,
  SUMMONERS_PACT,
  WORLDLY_TUTOR,
} from './cards';
import type { KinnanGame } from './game';
import { goForTheWin, hasWinningLoop } from './loops';
import { CardDef, Cost, coloursOf } from '../../engine/cards/cards';
import { Candidate } from '../../engine/game/game-types';
import {
  abilityNamed,
  canActivateAbility,
} from '../../engine/game/activated-abilities';

type AddCandidate = (
  score: number,
  cost: Cost,
  isInstantOrSorcery: boolean,
  action: () => boolean,
  rock?: CardDef,
) => void;

/** The win comes before everything else. */
export const WIN_SCORE = 99;
/** Searches with X that put a creature onto the battlefield, and whether they find green ones only. */
const X_SEARCHES: Record<string, { isGreenOnly: boolean; score: number }> = {
  [GREEN_SUNS_ZENITH]: { isGreenOnly: true, score: 72 },
  [NATURES_RHYTHM]: { isGreenOnly: false, score: 72 },
};
const FLIP_ABILITY = 'look at the top five';
/** Kinnan's flip: after the spells (a spell is worth more than a look at five cards). */
const FLIP_SCORE = 28;
/** Summoner's Pact is cast once we can pay its {2}{G}{G} at the next upkeep with mana to spare. */
const MANA_SOURCES_FOR_PACT = 5;

export function buildCandidates(
  game: KinnanGame,
  _main2: boolean,
): Candidate[] {
  const candidates: Candidate[] = [];
  const add: AddCandidate = (score, cost, isInstantOrSorcery, action, rock) =>
    candidates.push({ score, cost, isInstantOrSorcery, action, rock });

  // Kinnan before the dorks: each one then taps for two at once
  for (const commander of game.command.slice())
    add(
      95,
      game.commanderCost(commander, game.effectiveCost(commander)),
      false,
      () => game.castPermanent(commander, true),
    );
  if (!game.inRollout && hasWinningLoop(game))
    add(WIN_SCORE, new Cost(), false, () => goForTheWin(game));
  addKinnanFlip(game, add);
  const seenNames = new Set<string>();
  for (const card of game.hand.slice()) {
    if (seenNames.has(card.name) || card.land !== null || HOLD.has(card.name))
      continue;
    seenNames.add(card.name);
    addHandCardCandidate(game, card, add);
  }
  return candidates;
}

function addHandCardCandidate(
  game: KinnanGame,
  card: CardDef,
  add: AddCandidate,
): void {
  const cost = game.effectiveCost(card);
  const cast = () => game.castInstantOrSorcery(card);
  if (card.name in X_SEARCHES) {
    addXSearch(game, card, add);
    return;
  }
  switch (card.name) {
    case WORLDLY_TUTOR:
      add(62, cost, true, cast);
      return;
    case SUMMONERS_PACT:
      if (game.manaSources() >= MANA_SOURCES_FOR_PACT)
        add(64, cost, true, cast);
      return;
    case CROP_ROTATION:
      if (game.landWorthCropRotation()) add(74, cost, true, cast);
      return;
  }
  if (card.isInstantOrSorcery) {
    add(30, cost, true, cast);
    return;
  }
  if (!mayCastPermanent(game, card)) return;
  add(
    game.battlefieldValue(card),
    cost,
    false,
    () => game.castPermanent(card),
    card.rock ? card : undefined,
  );
}

/** Kinnan's flip ({5}{G}{U}, {3}{G}{U} with Biomancer's Familiar) whenever we can pay it and the library has cards. */
function addKinnanFlip(game: KinnanGame, add: AddCandidate): void {
  const kinnan = game.kinnan();
  const flip = kinnan && abilityNamed(kinnan, FLIP_ABILITY);
  if (!kinnan || !flip || game.library.length < 5) return;
  // creatures' abilities may be paid with Shang-Chi's mana: the planner's check of the cost can't see that mana
  const cost = game.abilityManaCost(kinnan, FLIP_ABILITY)!;
  if (!canActivateAbility(game, kinnan, flip)) return;
  add(FLIP_SCORE, cost, false, () =>
    game.activateAbility(kinnan, FLIP_ABILITY),
  );
}

/** Green Sun's Zenith, Nature's Rhythm: X is the mana value of the creature we want, among those we can pay for. */
function addXSearch(game: KinnanGame, card: CardDef, add: AddCandidate): void {
  const { isGreenOnly, score } = X_SEARCHES[card.name];
  const cost = game.effectiveCost(card);
  let largestX = 0;
  while (
    largestX < 20 &&
    game.canPay(cost.withGeneric(cost.generic + largestX + 1), true)
  )
    largestX++;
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

/** Chrome Mox needs a coloured nonland, nonartifact card to imprint, Mox Diamond a land card besides the one we
 *  play this turn. */
function mayCastPermanent(game: KinnanGame, card: CardDef): boolean {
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
