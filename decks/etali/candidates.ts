/** Everything Etali's AI may do now, with a score each (higher first). */
import {
  ELDRITCH_EVOLUTION,
  ETALI,
  HELLKITE_COURSER,
  HOLD,
  RITUALS,
  RITUAL_MANA,
  SQUEE,
} from './cards';
import type { EtaliGame } from './game';
import { CardDef, Cost } from '../../engine/cards/cards';
import { hasFoodChainSqueeLoop } from '../../engine/card-rules/etali-and-food-chain';
import { Candidate } from '../../engine/game/game-types';

/** The loop wins the game: the top score. */
const LOOP_SCORE = 200;
/** Etali is the plan: cast it before anything else it can pay for. */
const COMMANDER_SCORE = 95;
/** The most rituals paid for together to cast Etali (each subset is tried on a copy of the game). */
const MOST_RITUALS_FOR_ETALI = 4;

export function buildCandidates(game: EtaliGame, _main2: boolean): Candidate[] {
  const candidates: Candidate[] = [];
  const add = (
    score: number,
    cost: Cost,
    isInstantOrSorcery: boolean,
    action: () => boolean,
    rock?: CardDef,
  ) => candidates.push({ score, cost, isInstantOrSorcery, action, rock });

  if (hasFoodChainSqueeLoop(game))
    add(LOOP_SCORE, new Cost(), false, () => game.goForTheLoop());
  for (const commander of game.command.slice())
    add(
      COMMANDER_SCORE,
      game.commanderCost(commander, game.effectiveCost(commander)),
      false,
      () => game.castPerm(commander, true),
    );
  addRitualsThatLetUsCastEtali(game, add);
  addSqueeFromGraveyard(game, add);
  const seenNames = new Set<string>();
  for (const card of game.hand.slice()) {
    if (
      seenNames.has(card.name) ||
      card.land !== null ||
      HOLD.has(card.name) ||
      RITUALS.has(card.name) ||
      (card.name === ELDRITCH_EVOLUTION && !isEvolutionWorthCasting(game))
    )
      continue;
    seenNames.add(card.name);
    const cost = game.effectiveCost(card);
    if (card.isInstantOrSorcery)
      add(scoreOfSpell(card), cost, true, () =>
        game.castInstantOrSorcery(card),
      );
    else
      add(
        game.battlefieldValue(card),
        cost,
        false,
        () => game.castPerm(card),
        card.rock ? card : undefined,
      );
  }
  return candidates;
}

/** Eldritch Evolution sacrifices a creature: not Etali, unless Hellkite Courser can bring it back at once. */
function isEvolutionWorthCasting(game: EtaliGame): boolean {
  const hasOtherCreature = game
    .creatures()
    .some((permanent) => permanent.card.name !== ETALI);
  const canFetchCourser =
    game.isOnBattlefield(ETALI) &&
    game.library.some((card) => card.name === HELLKITE_COURSER);
  return hasOtherCreature || canFetchCourser;
}

/** Tutors and cantrips are worth casting at once (they find the combo or cost nothing); the rest of the instants and
 *  sorceries only when nothing better is left. */
function scoreOfSpell(card: CardDef): number {
  return ['Worldly Tutor', 'Gamble', ELDRITCH_EVOLUTION].includes(card.name)
    ? 85
    : card.name === 'Manamorphose'
      ? 60
      : 30;
}

/** Squee in the graveyard (discarded or milled) may be cast from there. */
function addSqueeFromGraveyard(
  game: EtaliGame,
  add: (
    score: number,
    cost: Cost,
    isInstantOrSorcery: boolean,
    action: () => boolean,
  ) => void,
): void {
  const squee = game.graveyard.find((card) => card.name === SQUEE);
  if (squee)
    add(game.battlefieldValue(squee), game.effectiveCost(squee), false, () =>
      game.castPermFromGraveyard(squee),
    );
}

/** A candidate that casts the fewest rituals in the hand that make Etali payable, then Etali. */
function addRitualsThatLetUsCastEtali(
  game: EtaliGame,
  add: (
    score: number,
    cost: Cost,
    isInstantOrSorcery: boolean,
    action: () => boolean,
  ) => void,
): void {
  const etali = game.command[0];
  if (!etali) return;
  const etaliCost = game.commanderCost(etali, game.effectiveCost(etali));
  if (game.canPay(etaliCost)) return;
  const rituals = game.hand
    .filter(
      (card, i) => RITUALS.has(card.name) && game.hand.indexOf(card) === i,
    )
    .slice(0, MOST_RITUALS_FOR_ETALI);
  if (!rituals.length) return;
  const subsets = ritualSubsetsFewestFirst(rituals);
  for (const subset of subsets) {
    if (!makeEtaliPayable(game, subset, etaliCost)) continue;
    add(COMMANDER_SCORE + 1, new Cost(), false, () => {
      for (const ritual of subset) game.castInstantOrSorcery(ritual);
      return game.castPerm(etali, true);
    });
    return;
  }
}

function manaOfRitual(game: EtaliGame, ritual: CardDef): number {
  const mana = RITUAL_MANA[ritual.name];
  return mana === 'cards in an opponent hand'
    ? game.mostCardsInAnOpponentsHand()
    : mana;
}

function ritualSubsetsFewestFirst(rituals: CardDef[]): CardDef[][] {
  const subsets: CardDef[][] = [];
  for (let mask = 1; mask < 1 << rituals.length; mask++)
    subsets.push(rituals.filter((_ritual, i) => mask & (1 << i)));
  return subsets.sort((first, second) => first.length - second.length);
}

/** Do these rituals, paid for in order, leave enough mana for Etali? Tried by paying and adding their mana, then
 *  restoring the mana state (a ritual is not cast to find out). */
function makeEtaliPayable(
  game: EtaliGame,
  rituals: CardDef[],
  etaliCost: Cost,
): boolean {
  const snapshot = game.takeSnapshot();
  let isPayable = true;
  // (a Lotus Petal or a Treasure sacrificed in the test could not be brought back)
  game.withoutExpendableMana(() => {
    for (const ritual of rituals) {
      if (!game.pay(game.effectiveCost(ritual), true)) {
        isPayable = false;
        return;
      }
      game.pool.R += manaOfRitual(game, ritual);
    }
    isPayable = game.canPay(etaliCost);
  });
  game.restore(snapshot);
  return isPayable;
}
