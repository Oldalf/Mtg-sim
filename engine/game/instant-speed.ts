/**
 * Instant speed on the opponents' turns. Off unless a deck's config sets `opponents_end_step: true`, so the other decks
 * play as before.
 *
 * One window per round: the end step of the player just before us (in a goldfish game after our own turn; in a pod the
 * pod calls it after that player's turn). We use the lands and rocks still untapped from our turn, which untap right
 * after. The deck says what it would cast there (`opponentsEndStepCandidates`): instants, and sorceries when something
 * gives them flash. This window looks for no win (the third one below does).
 *
 * Flash for sorceries (rule 702.8): the permanents whose card rule has `flashFor` (Wizards of Thay, Leyline of
 * Anticipation, Vedalken Orrery, High Fae Trickster, Valley Floodcaller: engine/card-rules/flash.ts) while on the
 * battlefield; for one turn Borne Upon a Wind, and the next sorcery after Quicken; Emergence Zone ({1}, {T}, sacrifice
 * it) for one turn. A deck with the window on also starts with Leyline of Anticipation from its opening hand on the
 * battlefield (its own text); Azula plays the Leyline without that for now, so her results stay as they were.
 *
 * A second window, in our own end step (`our_end_step: true`, playOurEndStep): after the end step's triggers, so the
 * cards Necropotence brings can be used, with a win looked for there (the turbo decks' end-step win: Borne Upon a
 * Wind, then Thassa's Oracle and the exiler).
 * A third window, a pod only (`wins_on_opponents_turns: true`, winOnOpponentsTurn): a win in the end step of any
 * opponent (cards may have come since our turn: Rhystic Study), or in response to a win attempt of an opponent
 * (pod-win-answers.ts), with the mana left from our turn.
 * `mayCastWithFlash` answers for one card (a deck casting in combat: Azula).
 */
import * as C from '../cards/cards';
import { CardDef, Cost } from '../cards/cards';
import { rulesOf } from '../card-rules/card-rules';
import { HORIZON_LANDS } from '../card-rules/abilities';
import type { GameCore } from './game-core';
import { firstMin } from '../util/lists';
import { Permanent, emptyPool } from './game-types';

export const QUICKEN = 'Quicken';
export const BORNE_UPON_A_WIND = 'Borne Upon a Wind';
export const EMERGENCE_ZONE = 'Emergence Zone';
const LEYLINE_OF_ANTICIPATION = 'Leyline of Anticipation';
/** Emergence Zone's cost: {1}, and the Zone itself taps for the ability instead of for mana. */
const EMERGENCE_ZONE_COST = new Cost(2);

/** Does this deck play the window on the opponents' turns? */
export function usesOpponentsEndStep(game: GameCore<unknown>): boolean {
  return game.config.opponents_end_step === true;
}

/** May we cast a sorcery now? In our main phases always; on the opponents' turns and in our end step only with
 *  flash. */
export function canCastSorceriesNow(game: GameCore<unknown>): boolean {
  return (
    !(game.isInOpponentsTurn || game.isInOurEndStep) ||
    game.sorceriesHaveFlashThisTurn ||
    game.nextSorceryHasFlash ||
    doPermanentsGiveSorceriesFlash(game)
  );
}

/** Does a permanent of ours let us cast sorceries as though they had flash? (Each kind of `flashFor` covers them.) */
export function doPermanentsGiveSorceriesFlash(
  game: GameCore<unknown>,
): boolean {
  return game.battlefield.some(
    (permanent) => rulesOf(permanent.card)?.flashFor !== undefined,
  );
}

/** May we cast this card as though it had flash: an instant, a card with flash, its own condition (Scarring
 *  Memories) or a permanent of ours that lets us (`flashFor`)? */
export function mayCastWithFlash(
  game: GameCore<unknown>,
  card: CardDef,
): boolean {
  if (card.isInstant || card.keywords.has('flash')) return true;
  if (rulesOf(card)?.hasFlashWhen?.(game)) return true;
  return game.battlefield.some((permanent) => {
    if (rulesOf(permanent.card)?.givesFlashTo?.(game, permanent, card))
      return true;
    switch (rulesOf(permanent.card)?.flashFor) {
      case 'all':
        return true;
      case 'noncreature':
        return !card.isCreature;
      case 'sorceries':
        return card.isSorcery;
      default:
        return false;
    }
  });
}

/** What it costs to be allowed to cast a sorcery now: nothing when we may already, otherwise the cheapest flash
 *  enabler we have. Null when there is none. */
export function sorceryFlashCost(game: GameCore<unknown>): Cost | null {
  if (canCastSorceriesNow(game)) return new Cost();
  return sorceryFlashCostOnOpponentsTurn(game);
}

/** The same for the coming window on the opponents' turns, asked in our main phase (what to keep mana for). */
export function sorceryFlashCostOnOpponentsTurn(
  game: GameCore<unknown>,
): Cost | null {
  if (doPermanentsGiveSorceriesFlash(game)) return new Cost();
  const options = flashEnablers(game).map((enabler) => enabler.cost);
  if (!options.length) return null;
  return options.reduce((cheapest, cost) =>
    cost.manaValue < cheapest.manaValue ? cost : cheapest,
  );
}

/** Use the cheapest flash enabler we can pay for, keeping the sources the sorcery needs for its coloured mana out of
 *  that payment (the greedy payment would otherwise spend a Swamp on Borne Upon a Wind's {1}). False if none was used. */
export function gainSorceryFlash(
  game: GameCore<unknown>,
  sorceryCost: Cost,
): boolean {
  if (canCastSorceriesNow(game)) return true;
  return useCheapestEnabler(game, flashEnablers(game), sorceryCost);
}

function useCheapestEnabler(
  game: GameCore<unknown>,
  enablers: FlashEnabler[],
  sorceryCost: Cost,
): boolean {
  enablers.sort(
    (first, second) => first.cost.manaValue - second.cost.manaValue,
  );
  const keptSources = sourcesForColouredMana(game, sorceryCost);
  for (const source of keptSources) source.tapped = true;
  let isGained = false;
  for (const enabler of enablers)
    if (enabler.use()) {
      isGained = true;
      break;
    }
  for (const source of keptSources) source.tapped = false;
  return isGained;
}

/** One untapped source for each coloured pip of a cost: a source of only that colour first, then one of two colours. */
function sourcesForColouredMana(
  game: GameCore<unknown>,
  cost: Cost,
): Permanent[] {
  const kept: Permanent[] = [];
  const pips: [string, number][] = [
    ['W', cost.white],
    ['U', cost.blue],
    ['B', cost.black],
    ['R', cost.red],
    ['G', cost.green],
  ];
  const kindOf = (permanent: Permanent) => game.manaSourceKind(permanent) ?? '';
  for (const [colour, count] of pips)
    for (let i = 0; i < count; i++) {
      const free = game.battlefield.filter(
        (permanent) => !permanent.tapped && !kept.includes(permanent),
      );
      const source =
        free.find((permanent) => kindOf(permanent) === colour) ??
        free.find((permanent) => {
          const kind = kindOf(permanent);
          return (
            kind === 'A' || (/^[WUBRG]{2}$/.test(kind) && kind.includes(colour))
          );
        });
      if (source) kept.push(source);
    }
  return kept;
}

/** What it costs to give every spell flash, creatures too: Borne Upon a Wind or Emergence Zone (not Quicken, nor the
 *  permanents that cover only some spells). Null when we have neither. */
export function costOfFlashForEverySpell(game: GameCore<unknown>): Cost | null {
  const costs = flashForEverySpellEnablers(game).map(({ cost }) => cost);
  return costs.length ? firstMin(costs, (cost) => cost.manaValue) : null;
}

/** Uses the cheaper of the two, keeping the sources the next spells need for their coloured mana. */
export function gainFlashForEverySpell(
  game: GameCore<unknown>,
  costOfNextSpells: Cost,
): boolean {
  return useCheapestEnabler(
    game,
    flashForEverySpellEnablers(game),
    costOfNextSpells,
  );
}

const flashForEverySpellEnablers = (game: GameCore<unknown>): FlashEnabler[] =>
  flashEnablers(game).filter(({ coversEverySpell }) => coversEverySpell);

interface FlashEnabler {
  coversEverySpell: boolean;
  cost: Cost;
  use: () => boolean;
}

/** The flash enablers we could use now: Quicken or Borne Upon a Wind in hand, an untapped Emergence Zone. */
function flashEnablers(game: GameCore<unknown>): FlashEnabler[] {
  const enablers: FlashEnabler[] = [];
  for (const name of [QUICKEN, BORNE_UPON_A_WIND]) {
    const card = game.hand.find((handCard) => handCard.name === name);
    if (card)
      enablers.push({
        coversEverySpell: name === BORNE_UPON_A_WIND,
        cost: game.effectiveCost(card),
        use: () => game.castInstantOrSorcery(card),
      });
  }
  const zone = game.battlefield.find(
    (permanent) => permanent.card.name === EMERGENCE_ZONE && !permanent.tapped,
  );
  if (zone)
    enablers.push({
      coversEverySpell: true,
      cost: EMERGENCE_ZONE_COST,
      use: () => {
        zone.tapped = true; // {T} is part of the cost, so the Zone can't pay the {1}
        if (!game.pay(new Cost(1))) {
          zone.tapped = false;
          return false;
        }
        game.say('activate', zone.card, ': spells have flash this turn');
        game.sacrifice(zone);
        game.sorceriesHaveFlashThisTurn = true;
        return true;
      },
    });
  return enablers;
}

/** Quicken and Borne Upon a Wind resolve. Returns false for any other card. */
export function resolveFlashSpell(
  game: GameCore<unknown>,
  card: CardDef,
): boolean {
  if (card.name === QUICKEN) {
    game.nextSorceryHasFlash = true;
    game.draw(1);
    return true;
  }
  if (card.name === BORNE_UPON_A_WIND) {
    game.sorceriesHaveFlashThisTurn = true;
    game.draw(1);
    return true;
  }
  return false;
}

/** The abilities activated with the mana the window leaves (it would be gone at our untap), cheapest first:
 *  Gleaming Splendor's Treasures can pay for Faerie Mastermind (symmetric-draws.ts); then the horizon lands, with lands
 *  to spare. */
const DRAW_ABILITIES_FOR_MANA_LEFT: [string, string][] = [
  ['Gleaming Splendor', 'two players draw'],
  ['Faerie Mastermind', 'each player draws'],
];

/** A horizon land is cracked for a card only while we keep this many lands besides it. */
const LANDS_KEPT_BESIDES_A_HORIZON_LAND = 6;

function hasDrawAbilityForManaLeft(game: GameCore<unknown>): boolean {
  return game.battlefield.some(
    (permanent) =>
      DRAW_ABILITIES_FOR_MANA_LEFT.some(
        ([cardName]) => permanent.card.name === cardName,
      ) || HORIZON_LANDS.includes(permanent.card.name),
  );
}

/** Does anything of this deck happen in the window (its own candidates, or the draw abilities)? */
export function playsInOpponentsEndStep(game: GameCore<unknown>): boolean {
  return usesOpponentsEndStep(game) || hasDrawAbilityForManaLeft(game);
}

function activateDrawAbilitiesWithManaLeft(game: GameCore<unknown>): void {
  for (const [cardName, abilityName] of DRAW_ABILITIES_FOR_MANA_LEFT)
    for (const permanent of game.battlefield.slice())
      if (permanent.card.name === cardName)
        game.activateAbility(permanent, abilityName);
  for (const permanent of game.battlefield.slice()) {
    const landCount = game.battlefield.filter(
      (other) => other.land !== null,
    ).length;
    if (
      HORIZON_LANDS.includes(permanent.card.name) &&
      landCount - 1 >= LANDS_KEPT_BESIDES_A_HORIZON_LAND
    )
      game.activateAbility(permanent, 'draw');
  }
}

/** The window: cast what the deck wants at instant speed with the mana left from our turn, best first. */
export function playOpponentsEndStep(game: GameCore<unknown>): void {
  if (!playsInOpponentsEndStep(game) || game.turn === 0) return;
  game.isInOpponentsTurn = true;
  // a goldfish game: the window is the last opponent's end step, after its draw step
  const living = game.life
    .map((_life, slot) => slot)
    .filter((slot) => game.isOpponentAlive(slot));
  game.goldfishOpponentCardsDrawnThisTurn = game.life.map((_life, slot) =>
    slot === living[living.length - 1] ? 1 : 0,
  );
  game.say("end of the opponents' turns: instant speed");
  // (a deck without the window of its own only uses the draw abilities)
  for (let step = 0; step < 20 && usesOpponentsEndStep(game); step++) {
    const affordable = game
      .opponentsEndStepCandidates()
      .filter(
        (candidate) =>
          candidate.score > 0 &&
          game.canPay(candidate.cost, candidate.isInstantOrSorcery),
      );
    if (!affordable.length) break;
    const best = affordable.reduce((top, candidate) =>
      candidate.score > top.score ? candidate : top,
    );
    if (best.action() === false) break;
    game.opponentsEndStepCasts += 1;
  }
  activateDrawAbilitiesWithManaLeft(game);
  game.isInOpponentsTurn = false;
  game.pool = emptyPool(); // mana made in the window is gone before our untap
}

/** Does this deck play the window in its own end step? */
export function usesOurEndStep(game: GameCore<unknown>): boolean {
  return game.config.our_end_step === true;
}

/** The window in our own end step, after its triggers (Necropotence's cards come then) and before the cleanup
 *  discard: the deck's candidates at instant speed (it checks isInOurEndStep), and a win there, answered in a pod
 *  as a main-phase win is (developWin). Not in the planner's rollouts. Returns true when the game is won. */
export function playOurEndStep(game: GameCore<unknown>): boolean {
  if (!usesOurEndStep(game) || game.inRollout || game.turn === 0) return false;
  game.isInOurEndStep = true;
  try {
    return game.developWin(true);
  } finally {
    game.isInOurEndStep = false;
  }
}

/** A win on another player's turn: the deck's candidates at instant speed (it checks isInWinWindowOnOpponentsTurn),
 *  answered as a main-phase win is. Returns true when the game is won. */
export function winOnOpponentsTurn(game: GameCore<unknown>): boolean {
  if (game.config.wins_on_opponents_turns !== true || game.turn === 0)
    return false;
  const wasInOpponentsTurn = game.isInOpponentsTurn;
  game.isInOpponentsTurn = game.isInWinWindowOnOpponentsTurn = true;
  try {
    return game.developWin(true) && !game.died;
  } finally {
    game.isInOpponentsTurn = wasInOpponentsTurn;
    game.isInWinWindowOnOpponentsTurn = false;
    game.pool = emptyPool();
  }
}

/** Leyline of Anticipation in the opening hand starts on the battlefield (with the window on). */
export function putOpeningHandLeylineOntoBattlefield(
  game: GameCore<unknown>,
): void {
  if (!usesOpponentsEndStep(game)) return;
  const leyline = game.hand.find(
    (card) => card.name === LEYLINE_OF_ANTICIPATION,
  );
  if (!leyline) return;
  game.takeCard(leyline, 'hand');
  game.enter(leyline, 'hand');
  game.say('Leyline of Anticipation starts on the battlefield');
}

C.registerKnown([QUICKEN, BORNE_UPON_A_WIND]);
