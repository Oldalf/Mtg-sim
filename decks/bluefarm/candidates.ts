/** Everything Blue Farm's AI may do now, with a score each (higher first). */
import {
  HOLD,
  INTUITION,
  NECRODOMINANCE,
  PROTECTION_FIRST,
  TUTORS,
  WISHCLAW_TALISMAN,
} from './cards';
import { bargainedBeseechCandidates } from './beseech';
import type { BlueFarmGame } from './game';
import { winLineCandidates } from './win-line';
import { CardDef, Cost } from '../../engine/cards/cards';
import { RITUALS } from '../../engine/cards/card-facts';
import { BORNE_UPON_A_WIND } from '../../engine/game/instant-speed';
import { Candidate } from '../../engine/game/game-types';
import { firstMin } from '../../engine/util/lists';
import {
  ORACLE_COMBO_PIECES,
  oracleComboCandidates,
} from '../../engine/game/oracle-combo-deck';

const COMMANDER_SCORE = 95;
/** A tutor while a piece of a win line is missing, and otherwise. */
const TUTOR_FOR_MISSING_PIECE_SCORE = 85;
const TUTOR_SCORE = 35;
const INSTANT_OR_SORCERY_SCORE = 30;
/** Gamble discards a random card after it finds one: only from a hand this big (Gamble counted), so the card found
 *  is lost one time in five at most. */
const HAND_SIZE_FOR_GAMBLE = 5;
/** Ad Nauseam with this much mana spare after its own cost (the primer: on 5 mana alone it rarely wins). */
const MANA_SPARE_FOR_AD_NAUSEAM = 2;
/** Wheel of Fortune refills a hand this small or smaller (Wheel counted): the primer casts it late, as a payoff. */
const HAND_SIZE_FOR_WHEEL = 2;
const AD_NAUSEAM = 'Ad Nauseam';
const AD_NAUSEAM_IN_END_STEP_SCORE = 90;
const BORNE_FOR_THE_WIN_SCORE = 100;
/** Thassa's Oracle and the cheapest exiler (Demonic Consultation): {U}{U} and {B}. */
const END_STEP_WIN_MANA = 3;

type AddCandidate = (
  score: number,
  cost: Cost,
  isInstantOrSorcery: boolean,
  action: () => boolean,
  rockCard?: CardDef,
) => void;

export function buildCandidates(
  game: BlueFarmGame,
  _main2: boolean,
): Candidate[] {
  if (game.isInOurEndStep) return buildOurEndStepCandidates(game);
  const candidates: Candidate[] = [];
  const add: AddCandidate = (score, cost, isInstantOrSorcery, action, rock) =>
    candidates.push({ score, cost, isInstantOrSorcery, action, rock });

  for (const commander of game.command.slice())
    add(
      COMMANDER_SCORE,
      game.commanderCost(commander, game.effectiveCost(commander)),
      false,
      () => game.castPermanent(commander, true),
    );
  const comboCandidates = oracleComboCandidates(game);
  candidates.push(
    ...comboCandidates,
    ...withProtectionFirst(game, comboCandidates),
  );
  candidates.push(
    ...winLineCandidates(game),
    ...bargainedBeseechCandidates(game),
  );
  const seenNames = new Set<string>();
  for (const card of game.hand.slice()) {
    // (the rituals are the engine's: cast only when they pay for a play)
    if (
      seenNames.has(card.name) ||
      card.land !== null ||
      HOLD.has(card.name) ||
      RITUALS.has(card.name) ||
      ORACLE_COMBO_PIECES.includes(card.name)
    )
      continue;
    seenNames.add(card.name);
    addHandCardCandidate(game, card, add);
  }
  return candidates;
}

/** A pod: each combo candidate again, with protection cast first, when we can pay for both (the primer protects its
 *  win). Scored one higher, so it is taken over the bare combo whenever it can be paid for. */
function withProtectionFirst(
  game: BlueFarmGame,
  comboCandidates: Candidate[],
): Candidate[] {
  if (!game.isPodGame() || game.areOpponentsLockedOutOfSpells()) return [];
  const protection = PROTECTION_FIRST.map((name) =>
    game.hand.find((card) => card.name === name),
  ).find((card) => card !== undefined);
  if (!protection) return [];
  const protectionCost = game.effectiveCost(protection);
  const castProtection = () =>
    protection.isInstantOrSorcery
      ? game.castInstantOrSorcery(protection)
      : game.castPermanent(protection);
  return comboCandidates
    .filter((combo) => game.canPay(combo.cost.plus(protectionCost)))
    .map((combo) => ({
      ...combo,
      score: combo.score + 1,
      cost: combo.cost.plus(protectionCost),
      isPaidInItsAction: true,
      action: () => castProtection() && combo.action(),
    }));
}

function addHandCardCandidate(
  game: BlueFarmGame,
  card: CardDef,
  add: AddCandidate,
): void {
  const cost = game.effectiveCost(card);
  const cast = () =>
    card.isInstantOrSorcery
      ? game.castInstantOrSorcery(card)
      : game.castPermanent(card);
  if (!isWorthCastingNow(game, card)) return;
  if (card.name === WISHCLAW_TALISMAN) {
    // cast and activated at once ({1} more): a tutor, then an opponent has it
    add(tutorScore(game), cost.plus(new Cost(1)), false, () =>
      game.wishclaw(card),
    );
    return;
  }
  if (TUTORS.includes(card.name)) {
    if (card.name === 'Diabolic Intent' && !hasCreatureToSacrifice(game))
      return;
    if (card.name === 'Gamble' && game.hand.length < HAND_SIZE_FOR_GAMBLE)
      return;
    add(tutorScore(game), cost, true, cast);
    return;
  }
  if (card.isInstantOrSorcery) {
    add(INSTANT_OR_SORCERY_SCORE, cost, true, cast);
    return;
  }
  add(
    game.battlefieldValue(card),
    cost,
    false,
    cast,
    card.rock ? card : undefined,
  );
}

/** The primer's timing for the cards that waste themselves when cast early. */
function isWorthCastingNow(game: BlueFarmGame, card: CardDef): boolean {
  switch (card.name) {
    case AD_NAUSEAM:
      return game.canPay(
        game.effectiveCost(card).plus(new Cost(MANA_SPARE_FOR_AD_NAUSEAM)),
      );
    case 'Wheel of Fortune':
      return game.hand.length <= HAND_SIZE_FOR_WHEEL;
    case INTUITION:
      // (only with Breach to escape the two cards binned: game.ts intuitionPile)
      return game.hasBreach() && game.breachLoopPiecesMissing().length > 0;
    case NECRODOMINANCE:
      // (it exiles what would go to our graveyard: the Breach loop can't escape anything)
      return !game.hasBreach();
    case 'Mox Diamond':
      // (it discards a land as it enters, or goes to the graveyard)
      return game.hand.some((other) => other.land !== null);
    default:
      return true;
  }
}

/** What we cast at the end of the opponents' turns (the window before our untap: engine/game/instant-speed.ts):
 *  Ad Nauseam, which there needs only its own cost, as we untap right after (the primer's turbo line). */
export function buildOpponentsEndStepCandidates(
  game: BlueFarmGame,
): Candidate[] {
  const adNauseam = game.hand.find((card) => card.name === AD_NAUSEAM);
  if (!adNauseam) return [];
  return [
    {
      score: AD_NAUSEAM_IN_END_STEP_SCORE,
      cost: game.effectiveCost(adNauseam),
      isInstantOrSorcery: true,
      action: () => game.castInstantOrSorcery(adNauseam),
    },
  ];
}

/** Our own end step (engine/game/instant-speed.ts: playOurEndStep), after Necropotence's cards came: with
 *  sorceries at flash speed (Borne Upon a Wind resolved), the win lines; else Borne Upon a Wind, when it and a win
 *  line can both be paid for. */
function buildOurEndStepCandidates(game: BlueFarmGame): Candidate[] {
  const comboCandidates = oracleComboCandidates(game);
  if (game.sorceriesHaveFlashThisTurn)
    return [...comboCandidates, ...withProtectionFirst(game, comboCandidates)];
  const borne = game.hand.find((card) => card.name === BORNE_UPON_A_WIND);
  if (!borne) return [];
  const borneCost = game.effectiveCost(borne);
  const canPayBorneAndAWin = comboCandidates.some((combo) =>
    game.canPay(combo.cost.plus(borneCost), true),
  );
  if (!canPayBorneAndAWin) return [];
  return [
    {
      score: BORNE_FOR_THE_WIN_SCORE,
      cost: borneCost,
      isInstantOrSorcery: true,
      action: () => game.castInstantOrSorcery(borne),
    },
  ];
}

/** Can Borne Upon a Wind and a win line both be paid for with what we have open (the end-step win after
 *  Necropotence)? */
export function isEndStepWinInReach(game: BlueFarmGame): boolean {
  const borne = game.hand.find((card) => card.name === BORNE_UPON_A_WIND);
  if (!borne) return false;
  const borneCost = game.effectiveCost(borne);
  return game.canPay(borneCost.plus(new Cost(END_STEP_WIN_MANA)), true);
}

/** The mana kept untapped on our turn for Ad Nauseam at the end of the opponents' turns: its cost, when it can't be
 *  cast now with mana to spare, we have that much open and no win line can be paid for this turn. */
export function manaHeldForAdNauseam(game: BlueFarmGame): number {
  if (game.config.opponents_end_step !== true) return 0;
  const adNauseam = game.hand.find((card) => card.name === AD_NAUSEAM);
  if (!adNauseam || isWorthCastingNow(game, adNauseam)) return 0;
  const manaValue = game.effectiveCost(adNauseam).manaValue;
  if (game.openMana() < manaValue) return 0;
  const canWinNow = oracleComboCandidates(game).some((combo) =>
    game.canPay(combo.cost, combo.isInstantOrSorcery),
  );
  return canWinNow ? 0 : manaValue;
}

function tutorScore(game: BlueFarmGame): number {
  const isPieceMissing =
    game.breachLoopPiecesMissing().length > 0 ||
    game.winPiecesMissing().length > 0;
  return isPieceMissing ? TUTOR_FOR_MISSING_PIECE_SCORE : TUTOR_SCORE;
}

/** Diabolic Intent sacrifices the creature we want least: not a commander (they draw our cards). */
function hasCreatureToSacrifice(game: BlueFarmGame): boolean {
  const creatures = game.creatures();
  if (!creatures.length) return false;
  const leastWanted = firstMin(creatures, (creature) =>
    game.battlefieldValue(creature.card),
  );
  return !game.isCommander(leastWanted);
}
