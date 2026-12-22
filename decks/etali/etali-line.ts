/**
 * Finding the mana line that casts Etali, by trying the plays on copies of the game (the primer: "trace the line").
 *
 * A line is a list of plays: the land drop (a shock land untapped for 2 life or tapped), a mana permanent cast from
 * hand (Chrome Mox's imprint and Mox Diamond's land are part of the play), a mana step (a ritual, a Spirit Guide,
 * Tinder Wall, Lion's Eye Diamond: candidates.ts manaStepsInHand) and a mana ability that costs no tap (Treasonous
 * Ogre's life, Orcish Lumberjack's Forest). A line found on a copy is played again on the real game, play by play.
 *
 * - lineThatCastsEtaliNow: the plays after which Etali can be paid for this turn.
 * - planTowardEtaliNextTurn: this turn's plays (no one-shot mana spent) after which next turn has such a line, with
 *   the next land drop but no draw (the cards we hold now). game.ts plays it and keeps it for the rest of the turn.
 * - etaliLineOfOpeningHand: the mulligan (game.ts keeps a hand by how soon it casts Etali).
 */
import * as C from '../../engine/cards/cards';
import { CardDef, coloursOf } from '../../engine/cards/cards';
import { MANA_CREATURES } from '../../engine/cards/card-facts';
import { rulesOf } from '../../engine/card-rules/card-rules';
import { ETALI } from '../../engine/card-rules/etali-and-food-chain';
import { canActivateAbility } from '../../engine/game/activated-abilities';
import { playLandCard } from '../../engine/game/land-play';
import type { EtaliGame } from './game';
import { lionsEyeDiamondStep, manaStepsInHand } from './candidates';

export type LinePlay =
  | { kind: 'land'; cardName: string; paysLife: boolean }
  | { kind: 'cast'; cardName: string; choice: string | null }
  | { kind: 'step'; cardName: string }
  | { kind: 'spell'; cardName: string }
  | { kind: 'ability'; cardName: string; abilityName: string };

/** The most game states one search looks at (a line usually shows up in a few dozen). */
const LINE_SEARCH_BUDGET = 400;
/** The most of this turn's states the next-turn plan looks at; each runs a line search on the next turn. */
const PLAN_SEARCH_BUDGET = 60;
/** A shock land's mana is wanted with at least this much life left after its 2 life. */
const LEAST_LIFE_FOR_SHOCK_LAND = 10;
/** The land a plan imagines drawn next turn (planTowardEtaliNextTurn's drawsALand). */
const IMAGINED_LAND_DRAW = 'Mountain';
const CHROME_MOX = 'Chrome Mox';
const MOX_DIAMOND = 'Mox Diamond';
/** Spells that add mana besides the rituals (Manamorphose: two mana of any colours, and a card we don't count on). */
const MANA_SPELLS = new Set(['Manamorphose']);
/** Creatures whose mana ability costs no tap: they make mana the turn they are cast. */
const UNTAPPED_MANA_CREATURES = new Set([
  'Treasonous Ogre',
  'Orcish Lumberjack',
]);

/** Etali in the command zone, and we may pay for it now? */
export function canPayForEtaliNow(game: EtaliGame): boolean {
  const etali = game.command.find((card) => card.name === ETALI);
  if (!etali || !game.mayCastFromOutsideHand()) return false;
  return game.canPay(game.commanderCost(etali, game.effectiveCost(etali)));
}

/** The plays that make Etali payable this turn (empty: it already is), or null if none within the budget. */
export function lineThatCastsEtaliNow(game: EtaliGame): LinePlay[] | null {
  if (!game.command.some((card) => card.name === ETALI)) return null;
  const visited = new Set<string>();
  let statesLeft = LINE_SEARCH_BUDGET;
  // (a card a play draws is not part of the line: the search must not peek at the library)
  const cardsHeld = new Set(game.hand.map((card) => card.name));
  const search = (state: EtaliGame, line: LinePlay[]): LinePlay[] | null => {
    if (canPayForEtaliNow(state)) return line;
    if (statesLeft-- <= 0) return null;
    const key = stateKey(state);
    if (visited.has(key)) return null;
    visited.add(key);
    for (const play of possiblePlays(state, 'now', cardsHeld)) {
      const copy = state.copyForSearch();
      if (!playOn(copy, play)) continue;
      const found = search(copy, [...line, play]);
      if (found) return found;
    }
    return null;
  };
  return search(game.copyForSearch(), []);
}

/** Does next turn have a line that casts Etali (the next land drop, no draw; `drawsALand`: as if its draw were a
 *  Mountain)? */
export function hasEtaliLineNextTurn(
  game: EtaliGame,
  drawsALand = false,
): boolean {
  const nextTurn = game.copyAtNextTurn();
  if (drawsALand) nextTurn.hand.push(C.get(IMAGINED_LAND_DRAW));
  return lineThatCastsEtaliNow(nextTurn) !== null;
}

/** This turn's plays after which next turn casts Etali: the plan with the most plays (the most mana developed), or
 *  null if no plan does it. `drawsALand`: next turn draws a land (the primer: a hand one card short is often there
 *  after the draw); the plan only keeps resources for it, it never counts on a card we lack this turn. */
export function planTowardEtaliNextTurn(
  game: EtaliGame,
  drawsALand = false,
): LinePlay[] | null {
  if (!game.command.some((card) => card.name === ETALI)) return null;
  const visited = new Set<string>();
  let statesLeft = PLAN_SEARCH_BUDGET;
  let best: LinePlay[] | null = null;
  const cardsHeld = new Set(game.hand.map((card) => card.name));
  const search = (state: EtaliGame, plays: LinePlay[]): void => {
    if (statesLeft-- <= 0) return;
    const key = stateKey(state);
    if (visited.has(key)) return;
    visited.add(key);
    if (
      (best === null || plays.length > best.length) &&
      hasEtaliLineNextTurn(state, drawsALand)
    )
      best = plays;
    for (const play of possiblePlays(state, 'setup', cardsHeld)) {
      const copy = state.copyForSearch();
      if (playOn(copy, play)) search(copy, [...plays, play]);
    }
  };
  search(game.copyForSearch(), []);
  return best;
}

/** How soon an opening hand casts Etali, best first: on turn 1, on turn 2 (turn 1 planned for it), or on turn 2 if
 *  the turn-2 draw is a land. No other draw is counted. */
export const OPENING_HAND_LINES = [
  'turn 1',
  'turn 2',
  'turn 2 drawing a land',
  'none',
] as const;
export type OpeningHandLine = (typeof OPENING_HAND_LINES)[number];

/** The line these cards would have as our opening hand (the mulligan, before turn 1). */
export function etaliLineOfOpeningHand(
  game: EtaliGame,
  hand: CardDef[],
): OpeningHandLine {
  const firstTurn = game.copyAtNextTurn();
  firstTurn.hand = [...hand];
  firstTurn.step = 'main1';
  if (lineThatCastsEtaliNow(firstTurn) !== null) return 'turn 1';
  if (planTowardEtaliNextTurn(firstTurn) !== null) return 'turn 2';
  if (planTowardEtaliNextTurn(firstTurn, true) !== null)
    return 'turn 2 drawing a land';
  return 'none';
}

/** Plays one play of a line on this game. False if it can't be played (the line is out of date). */
export function playOn(game: EtaliGame, play: LinePlay): boolean {
  if (play.kind === 'land') {
    const card = game.hand.find((other) => other.name === play.cardName);
    if (!card || game.landDropsUsed >= game.landDropsAllowed()) return false;
    game.shockLandPaysLife = play.paysLife;
    try {
      playLandCard(game, card, 'hand');
    } finally {
      game.shockLandPaysLife = null;
    }
    return true;
  }
  if (play.kind === 'cast') {
    const card = game.hand.find((other) => other.name === play.cardName);
    if (!card || !game.canPay(game.effectiveCost(card))) return false;
    game.cardToImprintOrDiscard = play.choice;
    try {
      return game.castPermanent(card);
    } finally {
      game.cardToImprintOrDiscard = null;
    }
  }
  if (play.kind === 'spell') {
    const card = game.hand.find((other) => other.name === play.cardName);
    if (!card || !game.canPay(game.effectiveCost(card), true)) return false;
    return game.castInstantOrSorcery(card);
  }
  if (play.kind === 'step') {
    const step = allManaSteps(game).find(
      (other) => other.card.name === play.cardName,
    );
    if (!step || !game.canPay(step.cost, step.isInstantOrSorcery)) return false;
    return step.use();
  }
  const permanent = game.battlefield.find(
    (other) => other.card.name === play.cardName,
  );
  return !!permanent && game.activateAbility(permanent, play.abilityName);
}

/** The plays worth trying now. 'now': toward Etali this turn (every kind of mana). 'setup': this turn's plays for
 *  next turn (the land drop and the mana permanents; no one-shot mana, which would be gone). Lands first, then the
 *  permanents, then the steps; the order matters, as the engine picks the sources each payment taps. */
function possiblePlays(
  game: EtaliGame,
  phase: 'now' | 'setup',
  cardsHeld: Set<string>,
): LinePlay[] {
  const plays: LinePlay[] = landPlays(game, phase, cardsHeld);
  const seenNames = new Set<string>();
  for (const card of game.hand) {
    if (
      card.land !== null ||
      seenNames.has(card.name) ||
      !cardsHeld.has(card.name)
    )
      continue;
    seenNames.add(card.name);
    if (!makesManaWhenCast(card, phase)) continue;
    if (!game.canPay(game.effectiveCost(card))) continue;
    for (const choice of castChoices(game, card))
      plays.push({ kind: 'cast', cardName: card.name, choice });
  }
  if (phase === 'setup') return plays;
  for (const step of allManaSteps(game))
    if (
      cardsHeld.has(step.card.name) &&
      game.canPay(step.cost, step.isInstantOrSorcery)
    )
      plays.push({ kind: 'step', cardName: step.card.name });
  for (const card of game.hand)
    if (
      MANA_SPELLS.has(card.name) &&
      cardsHeld.has(card.name) &&
      game.canPay(game.effectiveCost(card), true)
    )
      plays.push({ kind: 'spell', cardName: card.name });
  for (const permanent of game.battlefield)
    for (const ability of rulesOf(permanent.card)?.activatedAbilities ?? [])
      if (ability.manaMade && canActivateAbility(game, permanent, ability))
        plays.push({
          kind: 'ability',
          cardName: permanent.card.name,
          abilityName: ability.name,
        });
  return plays;
}

/** The land drop: each land card in hand once; a shock land (or a fetch land, which may find one) untapped for 2 life and,
 *  for next turn's sake, tapped. */
function landPlays(
  game: EtaliGame,
  phase: 'now' | 'setup',
  cardsHeld: Set<string>,
): LinePlay[] {
  if (game.landDropsUsed >= game.landDropsAllowed()) return [];
  const plays: LinePlay[] = [];
  const seenNames = new Set<string>();
  for (const card of game.hand) {
    // (a modal double-faced card's land side too: Inundated Archive)
    const land = card.land ?? card.mdfcLand;
    if (land === null || seenNames.has(card.name) || !cardsHeld.has(card.name))
      continue;
    seenNames.add(card.name);
    if (land.etb !== 'shock' && land.special !== 'fetch') {
      plays.push({ kind: 'land', cardName: card.name, paysLife: false });
      continue;
    }
    if (game.myLife - 2 >= LEAST_LIFE_FOR_SHOCK_LAND)
      plays.push({ kind: 'land', cardName: card.name, paysLife: true });
    if (phase === 'setup')
      plays.push({ kind: 'land', cardName: card.name, paysLife: false });
  }
  return plays;
}

/** A permanent that adds mana: a mana artifact (this turn), a mana creature (next turn: summoning sick now), or a
 *  creature whose mana ability costs no tap. */
function makesManaWhenCast(card: CardDef, phase: 'now' | 'setup'): boolean {
  if (isManaArtifact(card) || UNTAPPED_MANA_CREATURES.has(card.name))
    return true;
  return phase === 'setup' && MANA_CREATURES[card.name] !== undefined;
}

/** A rock, or an artifact whose text taps it for mana (the engine's rock kind is unset for the cards it has rules for:
 *  Mana Vault, Chrome Mox). */
function isManaArtifact(card: CardDef): boolean {
  return (
    card.rock !== null ||
    (card.types.has('artifact') && /\{T\}(?:, [^:]*)?: Add/.test(card.oracle))
  );
}

/** The choices a cast makes: Chrome Mox's imprint (each coloured nonartifact card), Mox Diamond's land (each land),
 *  or none. */
function castChoices(game: EtaliGame, card: CardDef): (string | null)[] {
  const names = (cards: CardDef[]) => [
    ...new Set(cards.map((other) => other.name)),
  ];
  if (card.name === CHROME_MOX) {
    const choices = names(
      game.hand.filter(
        (other) =>
          other !== card &&
          other.land === null &&
          !other.types.has('artifact') &&
          coloursOf(other).length > 0,
      ),
    );
    return choices.length ? choices : [null];
  }
  if (card.name === MOX_DIAMOND) {
    const choices = names(game.hand.filter((other) => other.land !== null));
    return choices.length ? choices : [null];
  }
  return [null];
}

function allManaSteps(game: EtaliGame) {
  const diamond = lionsEyeDiamondStep(game);
  return diamond ? [...manaStepsInHand(game), diamond] : manaStepsInHand(game);
}

/** What tells two states apart for the search: the hand, the battlefield (tapped or not), the pool, the land drop
 *  and our life (Treasonous Ogre). */
function stateKey(game: EtaliGame): string {
  const hand = game.hand.map((card) => card.name).sort();
  const battlefield = game.battlefield
    .map((permanent) => permanent.card.name + (permanent.tapped ? '*' : ''))
    .sort();
  return [
    hand.join(','),
    battlefield.join(','),
    JSON.stringify(game.pool),
    game.landDropsUsed,
    game.myLife,
  ].join('|');
}
