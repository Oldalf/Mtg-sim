/**
 * Our answers in a pod (the cards are listed in answers.ts): what an answer costs (with Force of Will's, Daze's and
 * Fierce Guardianship's other costs), casting one, answering a win attempt, the counter abilities of our permanents,
 * shielding our creature from removal (Kira, Soratami Rainshaper, Siren Stormtamer), and what happens to our cards when
 * an opponent's answer hits them. Game's methods of the same topic call these (game.ts); every step calls the game's own
 * methods, so a deck's overrides (answer, podCast, podCanTarget, podShield...) run as before.
 */
import * as C from '../cards/cards';
import { CardDef, Cost } from '../cards/cards';
import {
  Answer,
  ANSWERS,
  canAnswerAWin,
  BOARD_COUNTERS,
  BoardCounter,
  PROTECTIONS,
} from './answers';
import type { Game } from './game';
import type { GameCore } from './game-core';
import {
  hasSplitSecond,
  isOurSpellUncounterable,
  rulesOf,
} from '../card-rules/card-rules';
import { removePlayableExileEntry } from './playable-exile';
import { spellTaxOf } from './stax-effects';
import {
  CardListZone,
  emptyPool,
  Permanent,
  Target,
  WinAttempt,
} from './game-types';

const FORCE_OF_WILL = 'Force of Will';
const FIERCE_GUARDIANSHIP = 'Fierce Guardianship';
const DAZE = 'Daze';
const FORCE_OF_NEGATION = 'Force of Negation';
const SNUFF_OUT = 'Snuff Out';
const DEADLY_ROLLICK = 'Deadly Rollick';
/** "If you control a commander, you may cast this spell without paying its mana cost." */
const FREE_WITH_OUR_COMMANDER = [FIERCE_GUARDIANSHIP, DEADLY_ROLLICK];
/** Snuff Out's other cost: 4 life (with a Swamp). */
const SNUFF_OUT_LIFE = 4;
const GIVER_OF_RUNES = 'Giver of Runes';
const SKRELV = 'Skrelv, Defector Mite';
const LEGOLAS_QUICK_REFLEXES = "Legolas's Quick Reflexes";
const SYLVAN_SAFEKEEPER = 'Sylvan Safekeeper';
const IMPS_MISCHIEF = "Imp's Mischief";
const SNAPBACK = 'Snapback';
const DEFLECTING_SWAT = 'Deflecting Swat';
const REDIRECT_LIGHTNING = 'Redirect Lightning';
const MISDIRECTION = 'Misdirection';
const PACT_OF_NEGATION = 'Pact of Negation';
/** Due at our next upkeep after Pact of Negation: one we can't pay loses the game (GameCore.costsDueAtNextUpkeep). */
const PACT_OF_NEGATION_UPKEEP_COST = '{3}{U}{U}';
/** Redirect Lightning's additional cost: 5 life, or {2} when the life can't be spared. */
const REDIRECT_LIGHTNING_LIFE = 5;
/** Imp's Mischief costs life equal to the redirected spell's mana value: the removal's is not known here, most cost 2. */
const REDIRECTED_REMOVAL_MANA_VALUE = 2;

/** An answer we cast (or a counter ability we used) against a win attempt. */
export interface AnswerUsed {
  card: string;
  target: string;
  how: string;
  shield?: string;
  answer: Answer;
  isAbility?: boolean;
}

/** A permanent's counter ability seen as an answer (what spells it may counter). */
function boardCounterAnswer(ability: BoardCounter): Answer {
  return { kind: 'counter', instant: true, spells: ability.spells };
}

/** "If an opponent cast three or more spells this turn, you may pay {0}" (Mindbreak Trap). */
const MINDBREAK_TRAP = 'Mindbreak Trap';
const SPELLS_THAT_SET_THE_TRAP = 3;

const CARDS_WITH_OTHER_COST = [
  FIERCE_GUARDIANSHIP,
  FORCE_OF_WILL,
  SNAPBACK,
  DAZE,
  FORCE_OF_NEGATION,
  SNUFF_OUT,
  DEADLY_ROLLICK,
  MINDBREAK_TRAP,
];

/** What casting this answer costs now: its own cost, or its other cost (alternativeCostOfAnswer). */
export function costOfAnswer(game: Game<unknown>, card: CardDef): Cost {
  const ownCost = ownCostOfAnswer(game, card);
  return alternativeCostOfAnswer(game, card, ownCost) ?? ownCost;
}

function ownCostOfAnswer(game: Game<unknown>, card: CardDef): Cost {
  const answer = game.answer(card);
  return game.effectiveCost(
    card,
    answer?.cost ? Cost.parse(answer.cost) : null,
  );
}

/** The other cost the answer is cast with now, or null for its own: free with our commander out,
 *  Force of Will's or Snapback's pitch or Daze's Island when its own can't be paid. No mana, but a stax tax (Defense Grid); and not
 *  while a Vexing Bauble would counter a spell cast with no mana. */
function alternativeCostOfAnswer(
  game: Game<unknown>,
  card: CardDef,
  ownCost: Cost,
): Cost | null {
  if (!CARDS_WITH_OTHER_COST.includes(card.name)) return null;
  const taxOnly = new Cost(game.mayFaceStax ? spellTaxOf(game, card) : 0);
  if (!game.isSpellAllowedByStax(card, taxOnly, true)) return null;
  if (FREE_WITH_OUR_COMMANDER.includes(card.name) && game.controlsCommander())
    return taxOnly;
  if (
    card.name === MINDBREAK_TRAP &&
    !game.isOurTurn() &&
    game.spellsCastInThisTurn() >= SPELLS_THAT_SET_THE_TRAP
  )
    return taxOnly;
  if (game.canPay(ownCost, true)) return null;
  if (
    (card.name === FORCE_OF_WILL ||
      card.name === SNAPBACK ||
      (card.name === FORCE_OF_NEGATION && !game.isOurTurn())) &&
    game.blueCardToPitch(card)
  )
    return taxOnly;
  if (card.name === DAZE && game.islandToReturnForDaze()) return taxOnly;
  // Snuff Out: 4 life, if we control a Swamp
  if (
    card.name === SNUFF_OUT &&
    game.battlefield.some((permanent) => game.swampTyped(permanent)) &&
    game.myLife - SNUFF_OUT_LIFE >= game.lifeToKeepWhenPayingLifeForMana()
  )
    return taxOnly;
  return null;
}

/** Can we pay this at our next upkeep, on top of what is already due then, with what untaps by then? */
function canPayAtNextUpkeep(game: Game<unknown>, costText: string): boolean {
  const copy = game.copyForSearch();
  copy.pool = emptyPool();
  for (const permanent of copy.battlefield)
    if (!rulesOf(permanent.card)?.doesNotUntapInOurUntapStep)
      permanent.tapped = false;
  const costDue = [...game.costsDueAtNextUpkeep, costText]
    .map((cost) => Cost.parse(cost))
    .reduce((total, cost) => total.plus(cost));
  return copy.canPay(costDue);
}

/** Pact of Negation is cast on another player's turn only when we can pay for it at our upkeep (else we lose the
 *  game); on our own turn it protects a win, and the payment never comes. */
export function dareWeCastAnswer(game: Game<unknown>, card: CardDef): boolean {
  return (
    card.name !== PACT_OF_NEGATION ||
    game.isOurTurn() ||
    canPayAtNextUpkeep(game, PACT_OF_NEGATION_UPKEEP_COST)
  );
}

/** See Game.podCast. */
export function castAnswerFromHand(
  game: Game<unknown>,
  card: CardDef,
): boolean {
  const cost = game.answerCost(card);
  const usesAlternativeCost =
    alternativeCostOfAnswer(game, card, ownCostOfAnswer(game, card)) !== null;
  if (!game.hand.includes(card) || !game.isSpellAllowedByStax(card, cost, true))
    return false;
  if (!game.pay(cost, true)) return false;
  if (
    (card.name === FORCE_OF_WILL ||
      card.name === SNAPBACK ||
      card.name === FORCE_OF_NEGATION) &&
    usesAlternativeCost
  ) {
    // the alternative cost: exile a blue card (Force of Will: and pay 1 life)
    game.moveCard(game.blueCardToPitch(card)!, 'hand', 'exile');
    if (card.name === FORCE_OF_WILL) game.loseLife(1);
  }
  if (card.name === SNUFF_OUT && usesAlternativeCost)
    game.loseLife(SNUFF_OUT_LIFE);
  if (card.name === DAZE && usesAlternativeCost) {
    // the alternative cost: return an Island to hand
    const island = game.islandToReturnForDaze()!;
    game.takeFromBattlefield(island);
    game.putCard(island.card, 'hand');
  }
  if (card.name === PACT_OF_NEGATION)
    game.costsDueAtNextUpkeep.push(PACT_OF_NEGATION_UPKEEP_COST);
  game.moveCard(card, 'hand', 'graveyard');
  game.weCastSpellSpending(card, cost.manaValue);
  const life = game.answer(card)?.pay ?? 0;
  if (life) game.loseLife(life);
  return true;
}

/** May this answer counter this spell? */
export function answerHitsSpell(answer: Answer, card: CardDef): boolean {
  if (answer.kind !== 'counter') return false;
  if (answer.manaValue !== undefined && card.manaValue !== answer.manaValue)
    return false;
  if (answer.colour === 'blue' && !card.isBlue) return false;
  if (answer.spells === 'noncreature') return !card.isCreature;
  if (answer.spells === 'instant') return card.isInstant;
  if (answer.spells === 'instant-sorcery') return card.isInstantOrSorcery;
  return true;
}

/** May this removal hit a permanent of these types? (A land only if it says so: Boseiju, Who Endures.) */
export function answerHitsPermanentTypes(
  answer: Answer,
  types: Set<string>,
): boolean {
  const hits = answer.hits ?? [];
  if (types.has('land')) return hits.includes('land');
  return hits.some((hitType) => types.has(hitType));
}

/** The win attempt's spells that can be countered: not those with split second (hasSplitSecond) or made
 *  uncounterable by a permanent of ours (Hexing Squelcher, Rhythm of the Wild), none after Veil of Summer. */
export function counterableSpellsOf(
  owner: GameCore,
  winAttempt: WinAttempt,
): string[] {
  if (owner.turnOurSpellsCantBeCountered === owner.turn) return [];
  return winAttempt.spells.filter(
    (name) =>
      !hasSplitSecond(owner, C.get(name)) &&
      !isOurSpellUncounterable(owner, C.get(name)),
  );
}

/** See Game.podRespond. */
export function answerWinAttempt(
  game: Game<unknown>,
  winAttempt: WinAttempt,
  need: number,
  owner: Game<unknown>,
  isLastResort: boolean,
): AnswerUsed[] {
  const out: AnswerUsed[] = [];
  const counterableSpells = counterableSpellsOf(owner, winAttempt);
  for (const card of game.hand.slice()) {
    if (out.filter((x) => !x.shield).length >= need) break;
    const answer = game.answer(card);
    if (!answer || !canAnswerAWin(answer)) continue;
    if (!isLastResort && !dareWeCastAnswer(game, card)) continue;
    const isStoppedByVeil =
      (PROTECTIONS[winAttempt.protect ?? '']?.stops === 'blue-black-cards' ||
        owner.areBlueAndBlackAnswersStopped()) &&
      (card.isBlue || card.isBlack);
    if (isStoppedByVeil) continue;
    if (owner.areOpponentsLockedOutOfNoncreatureSpells() && !card.isCreature)
      continue;
    if (answer.kind === 'counter') {
      const target = counterableSpells.find((x) =>
        answerHitsSpell(answer, C.get(x)),
      );
      if (!target || !game.podCast(card)) continue;
      game.weCounteredSpell(card, C.get(target));
      out.push({ card: card.name, target, how: 'countered', answer: answer });
      continue;
    }
    let permanent: Permanent | undefined;
    for (const x of winAttempt.perms) {
      permanent = owner.battlefield.find(
        (otherPermanent) =>
          otherPermanent.card.name === x &&
          answerHitsPermanentTypes(answer, otherPermanent.card.types) &&
          owner.podCanTarget(otherPermanent, answer),
      );
      if (permanent) break;
    }
    if (!permanent || !game.podCast(card)) continue;
    const shield = owner.podShield(permanent) ?? undefined;
    out.push({
      card: card.name,
      target: permanent.card.name,
      how: answer.how ?? 'destroy',
      shield,
      answer: answer,
    });
  }
  // then the counter abilities of our permanents (Diversion Unit, Soratami Savant)
  for (const permanent of game.battlefield.slice()) {
    if (out.filter((x) => !x.shield).length >= need) break;
    const ability = BOARD_COUNTERS[permanent.card.name];
    if (!ability) continue;
    const answer = boardCounterAnswer(ability);
    const target = counterableSpells.find((x) =>
      answerHitsSpell(answer, C.get(x)),
    );
    if (!target || !game.useBoardCounter(permanent, C.get(target))) continue;
    out.push({
      card: permanent.card.name,
      target,
      how: 'countered',
      answer,
      isAbility: true,
    });
  }
  return out;
}

/** See Game.boardCountersAgainst. */
export function counterAbilitiesAgainst(
  game: Game<unknown>,
  spell: CardDef,
): Permanent[] {
  return game.battlefield.filter((permanent) => {
    const ability = BOARD_COUNTERS[permanent.card.name];
    return (
      ability !== undefined &&
      answerHitsSpell(boardCounterAnswer(ability), spell) &&
      (!ability.returnLand || game.landsOnBattlefield().length > 0) &&
      game.canPay(Cost.parse(ability.cost), false)
    );
  });
}

/** See Game.useBoardCounter. */
export function useCounterAbility(
  game: Game<unknown>,
  permanent: Permanent,
): boolean {
  const ability = BOARD_COUNTERS[permanent.card.name];
  if (!ability || !game.pay(Cost.parse(ability.cost), false)) return false;
  if (ability.sacrifice) game.sacrifice(permanent);
  if (ability.returnLand) {
    const lands = game.landsOnBattlefield();
    const land = lands.find((candidate) => candidate.tapped) ?? lands[0];
    if (land) {
      game.takeFromBattlefield(land);
      game.putCard(land.card, 'hand');
    }
  }
  return true;
}

/** See Game.podShield. */
export function shieldFromRemoval(
  game: Game<unknown>,
  permanent: Permanent,
  removal: Answer | null,
): string | null {
  if (game.config.pod_legal === false) return null;
  // the shields below protect creatures only; a changed target protects any permanent
  if (!permanent.card.isCreature) return castTargetChanger(game, removal);
  if (
    game.isOnBattlefield('Kira, Great Glass-Spinner') &&
    !game.podShielded.has(permanent)
  ) {
    game.podShielded.add(permanent);
    return 'Kira, Great Glass-Spinner';
  }
  const rain = game.findPermanent('Soratami Rainshaper');
  if (rain && game.openMana() >= 4) {
    game.tapMana(3);
    const land =
      game
        .landsOnBattlefield()
        .find((otherPermanent) => otherPermanent.tapped) ??
      game.landsOnBattlefield()[0];
    if (land) {
      game.takeFromBattlefield(land);
      game.putCard(land.card, 'hand');
    }
    return 'Soratami Rainshaper';
  }
  return (
    useProtectionGiver(game, permanent) ??
    castLegolasQuickReflexes(game, permanent) ??
    useSylvanSafekeeper(game) ??
    castImpsMischief(game) ??
    castTargetChanger(game, removal) ??
    useStormtamer(game, permanent)
  );
}

/** Giver of Runes ({T}: protection from the removal's colour) or Skrelv, Defector Mite ({W/P}, {T}: hexproof from
 *  it; paid with 2 life when {W} is short), untapped and not summoning sick, on another creature of ours. Returns
 *  its name if one was used. */
function useProtectionGiver(
  game: Game<unknown>,
  permanent: Permanent,
): string | null {
  const isReady = (giver: Permanent) =>
    giver !== permanent && !giver.tapped && !giver.sick;
  const giver = game.battlefield.find(
    (candidate) => candidate.card.name === GIVER_OF_RUNES && isReady(candidate),
  );
  if (giver) {
    giver.tapped = true;
    return GIVER_OF_RUNES;
  }
  const skrelv = game.battlefield.find(
    (candidate) => candidate.card.name === SKRELV && isReady(candidate),
  );
  if (!skrelv) return null;
  if (!game.pay(Cost.parse('{W}'), true)) game.loseLife(2);
  skrelv.tapped = true;
  return SKRELV;
}

/** Legolas's Quick Reflexes ({G}, split second: it can't be countered back) gives the creature hexproof. */
function castLegolasQuickReflexes(
  game: Game<unknown>,
  permanent: Permanent,
): string | null {
  const reflexes = game.hand.find(
    (card) => card.name === LEGOLAS_QUICK_REFLEXES,
  );
  if (!reflexes || !game.canPay(game.effectiveCost(reflexes), true))
    return null;
  game.pay(game.effectiveCost(reflexes), true);
  game.moveCard(reflexes, 'hand', 'graveyard');
  game.weCastSpellSpending(reflexes, reflexes.manaValue);
  permanent.tapped = false;
  return LEGOLAS_QUICK_REFLEXES;
}

/** Sylvan Safekeeper (sacrifice a land: our creature gains shroud) sacrifices the land we miss least. */
function useSylvanSafekeeper(game: Game<unknown>): string | null {
  if (!game.isOnBattlefield(SYLVAN_SAFEKEEPER)) return null;
  const land = game.chooseLandToSacrifice();
  if (!land) return null;
  game.sacrifice(land);
  return SYLVAN_SAFEKEEPER;
}

/** Imp's Mischief changes the removal's target to one of the removal's owner's creatures (the spell is wasted on us);
 *  we lose life equal to its mana value. */
function castImpsMischief(game: Game<unknown>): string | null {
  const mischief = game.hand.find((card) => card.name === IMPS_MISCHIEF);
  if (
    !mischief ||
    game.myLife <= REDIRECTED_REMOVAL_MANA_VALUE ||
    !game.canPay(game.effectiveCost(mischief), true)
  )
    return null;
  game.pay(game.effectiveCost(mischief), true);
  game.moveCard(mischief, 'hand', 'graveyard');
  game.weCastSpellSpending(mischief, mischief.manaValue);
  game.loseLife(REDIRECTED_REMOVAL_MANA_VALUE);
  return IMPS_MISCHIEF;
}

/** Could Deflecting Swat and Redirect Lightning in hand turn every one of these answers to our win? Only if all are
 *  counterspells, one target changer each: otherwise one still stops the win and they would be spent for nothing. */
export function canTurnEveryCounterspell(
  game: Game<unknown>,
  answers: Answer[],
): boolean {
  const targetChangers = game.hand.filter((card) =>
    [DEFLECTING_SWAT, REDIRECT_LIGHTNING, MISDIRECTION].includes(card.name),
  ).length;
  return (
    answers.length <= targetChangers &&
    answers.every((answer) => answer.kind === 'counter')
  );
}

/** See Game.podTurnCounterspell: the counterspell's new target is the Swat or Redirect Lightning itself, which is
 *  gone when the counterspell resolves, so it does nothing. */
export function turnCounterspellAimedAtOurWin(
  game: Game<unknown>,
  counterspell: Answer,
): string | null {
  return castTargetChanger(game, counterspell);
}

/** Deflecting Swat (free with our commander out, else {2}{R}), Redirect Lightning ({R} and 5 life, or {2}{R};
 *  only for a spell with a single target) or Misdirection (exile a blue card, else {3}{U}{U}) changes the target of a removal or a counterspell aimed at us: it is
 *  wasted.
 *  CHECK WHEN ANOTHER DECK PLAYS IT: the new target is never one of the answerer's permanents. */
function castTargetChanger(
  game: Game<unknown>,
  removal: Answer | null,
): string | null {
  const swat = game.hand.find((card) => card.name === DEFLECTING_SWAT);
  if (swat) {
    const cost = game.controlsCommander()
      ? new Cost(0)
      : game.effectiveCost(swat);
    if (castTargetChangerFor(game, swat, cost)) return DEFLECTING_SWAT;
  }
  if ((removal?.count ?? 1) > 1) return null;
  const misdirection = game.hand.find((card) => card.name === MISDIRECTION);
  if (misdirection && castMisdirection(game, misdirection)) return MISDIRECTION;
  const redirect = game.hand.find((card) => card.name === REDIRECT_LIGHTNING);
  if (!redirect) return null;
  const canPayLife =
    game.myLife - REDIRECT_LIGHTNING_LIFE >=
    game.lifeToKeepWhenPayingLifeForMana();
  const ownCost = game.effectiveCost(redirect);
  if (canPayLife && castTargetChangerFor(game, redirect, ownCost)) {
    game.loseLife(REDIRECT_LIGHTNING_LIFE);
    return REDIRECT_LIGHTNING;
  }
  const costWithMana = Cost.parse('{2}{R}');
  return castTargetChangerFor(game, redirect, costWithMana)
    ? REDIRECT_LIGHTNING
    : null;
}

/** Misdirection: free by exiling a blue card from hand (the least wanted), else its mana. False when neither works. */
function castMisdirection(game: Game<unknown>, misdirection: CardDef): boolean {
  const pitched = game.blueCardToPitch(misdirection);
  const noMana = new Cost(
    game.mayFaceStax ? spellTaxOf(game, misdirection) : 0,
  );
  if (pitched && castTargetChangerFor(game, misdirection, noMana)) {
    game.moveCard(pitched, 'hand', 'exile');
    return true;
  }
  return castTargetChangerFor(
    game,
    misdirection,
    game.effectiveCost(misdirection),
  );
}

/** Pays this cost for the target changer and casts it. False if the cost or a stax piece stops it. */
function castTargetChangerFor(
  game: Game<unknown>,
  card: CardDef,
  cost: Cost,
): boolean {
  if (!game.isSpellAllowedByStax(card, cost, true) || !game.canPay(cost, true))
    return false;
  game.pay(cost, true);
  game.moveCard(card, 'hand', 'graveyard');
  game.weCastSpellSpending(card, cost.manaValue);
  return true;
}

/** See Game.podShieldPlayer: Siren Stormtamer counters an opponent's spell or ability that targets us, if we want to
 *  (GameCore.wantsToCounterTargetingUs). */
export function shieldPlayerFromTargeting(
  game: Game<unknown>,
  sourceName: string,
  lifeLoss: number,
): string | null {
  if (
    !game.podCanShieldPlayer() ||
    !game.wantsToCounterTargetingUs(sourceName, lifeLoss)
  )
    return null;
  return useStormtamer(game, null);
}

/** Siren Stormtamer: {U}, sacrifice it: counter a spell or ability that targets us or a creature we control (not
 *  the Stormtamer itself: it is gone before the counter). Returns its name if it was used. */
function useStormtamer(
  game: Game<unknown>,
  targetedCreature: Permanent | null,
): string | null {
  const siren = game.findPermanent('Siren Stormtamer');
  if (
    siren &&
    siren !== targetedCreature &&
    game.openMana() >= 1 &&
    game.canPay(Cost.parse('{U}'), true)
  ) {
    game.pay(Cost.parse('{U}'), true);
    game.sacrifice(siren);
    return 'Siren Stormtamer';
  }
  return null;
}

/** See Game.podGet. */
export function getWhatRemovalGives(
  game: Game<unknown>,
  permanent: Permanent,
  answer: Answer,
): void {
  if (answer.gives === 'token3')
    game.createTokens(C.makeToken('Beast', 3, 3, 'Green'));
  else if (answer.gives === 'manifest')
    game.createTokens(C.makeToken('Manifest', 2, 2));
  else if (answer.gives === 'life') game.gainLife(game.power(permanent));
  else if (answer.gives === 'half-copies') {
    // Saw in Half: a creature that dies makes two copies (a commander goes to the command zone instead)
    if (game.isCommander(permanent)) return;
    const copy = C.makeTokenCopy(permanent.card, {
      power: Math.ceil(game.power(permanent) / 2),
      toughness: Math.ceil(game.toughness(permanent) / 2),
    });
    game.createTokens(copy, 2);
  } else if (answer.gives === 'land')
    game.searchLibrary(() => {
      const basic = game.library.find(
        (card) =>
          card.land !== null &&
          /^(Snow-Covered )?(Plains|Island|Swamp|Mountain|Forest|Wastes)$/.test(
            card.name,
          ),
      );
      if (basic) {
        game.takeCard(basic, 'library');
        game.enter(basic, 'library', { tapped: true });
        game.shuffle();
      }
    });
}

/** We cast this removal spell (an `ANSWERS` card) on our own permanent (Sam & Frodo's Rapacious Guest): it is
 *  destroyed or exiled, we get what the spell gives its controller, and we pay what it costs the caster. */
export function removeOwnPermanentWithSpell(
  game: Game<unknown>,
  spell: CardDef,
  permanent: Permanent,
): void {
  const answer = ANSWERS[spell.name];
  if (!answer) return;
  const power = game.power(permanent);
  removeOurPermanent(game, permanent, answer.how ?? 'destroy');
  if (answer.gives === 'life') game.gainLife(power);
  else getWhatRemovalGives(game, permanent, answer);
  if (answer.pay) game.loseLife(answer.pay);
}

/** See Game.podRemove (also airbend: card-rules/airbend.ts). */
export function removeOurPermanent(
  game: GameCore<unknown>,
  permanent: Permanent,
  how: string,
): void {
  if (!game.battlefield.includes(permanent)) return;
  if (game.isCommander(permanent)) {
    game.takeFromBattlefield(permanent);
    game.putCard(permanent.card, 'command');
    game.onLeave(permanent);
  } else if (how === 'sacrifice') {
    // an edict makes us sacrifice: "whenever you (or a player) sacrifice" triggers count it
    game.sacrifice(permanent);
  } else if (how === 'destroy') {
    if (permanent.card.isCreature) game.dies(permanent);
    else {
      game.takeFromBattlefield(permanent);
      if (!permanent.token) game.putCard(permanent.card, 'graveyard');
      game.onLeave(permanent);
    }
  } else {
    game.takeFromBattlefield(permanent);
    if (!permanent.token)
      game.putCard(permanent.card, how === 'bounce' ? 'hand' : 'exile');
    game.onLeave(permanent);
  }
}

/** See Game.podLose. */
export function loseCardOurWinStoppedAt(
  game: Game<unknown>,
  name: string,
  how: string,
  answer?: Answer,
): void {
  const permanent = game.battlefield.find(
    (otherPermanent) =>
      otherPermanent.card.name === name && !otherPermanent.token,
  );
  if (permanent && how !== 'countered') {
    if (answer) game.podSuffer(permanent, answer);
    else game.podRemove(permanent, how);
    return;
  }
  // a win attempt names the spells it cast this turn: one that is countered never resolved, so its permanent (in play
  // since the deck played the win out before the others answered) goes to the graveyard, a commander to the command
  // zone; its mana was spent as it was cast
  if (permanent && game.isCommander(permanent)) {
    removeOurPermanent(game, permanent, how);
    return;
  }
  if (permanent) {
    game.takeFromBattlefield(permanent);
    game.putCard(permanent.card, 'graveyard');
    game.onLeave(permanent);
    return;
  }
  const card = C.get(name);
  if (how === 'countered') game.tapMana(game.effectiveCost(card).manaValue);
  /** Takes the card with that name out of a zone. False if it is not there. */
  const take = (fromZone: CardListZone) => {
    const found = game[fromZone].find((otherCard) => otherCard.name === name);
    if (!found) return false;
    game.takeCard(found, fromZone);
    return true;
  };
  // cast from exile (Saw in Half, found by Hoarding Broodlord): countered, it is no longer there to cast
  const entryInExile = game
    .entriesPlayableFromExile()
    .find((entry) => entry.card.name === name);
  if (how === 'countered' && entryInExile) {
    game.takeCard(entryInExile.card, 'exile');
    game.putCard(entryInExile.card, 'graveyard');
    removePlayableExileEntry(game, entryInExile);
    return;
  }
  if (take('command')) game.putCard(card, 'command');
  else if (take('hand'))
    game.putCard(
      card,
      how === 'exile' ? 'exile' : how === 'bounce' ? 'hand' : 'graveyard',
    );
  else if (how === 'countered' && take('graveyard'))
    game.putCard(card, 'exile');
  // a shortcut line (a loop that draws its finisher) still had it in the library
  else if (take('library'))
    game.putCard(card, how === 'exile' ? 'exile' : 'graveyard');
}

/** See Game.podBurnCounters. */
export function spendCountersAgainst(
  game: Game<unknown>,
  against: string[],
): string[] {
  const used: string[] = [];
  for (const name of against) {
    const target = C.get(name);
    const card = game.hand.find((otherCard) => {
      const answer = game.answer(otherCard);
      return (
        answer?.kind === 'counter' &&
        answerHitsSpell(answer, target) &&
        game.canCastAnswer(otherCard)
      );
    });
    if (card && game.podCast(card)) used.push(card.name);
  }
  return used;
}

/** See Game.podTargets. */
export function removalTargets(game: Game<unknown>, answer: Answer): Target[] {
  return game.battlefield
    .filter(
      (permanent) =>
        permanent.land === null &&
        answerHitsPermanentTypes(answer, permanent.card.types) &&
        game.podCanTarget(permanent, answer),
    )
    .map((permanent) => ({
      permanent,
      name: permanent.card.name,
      power: permanent.card.isCreature ? game.power(permanent) : 0,
      types: permanent.card.types,
      token: permanent.token,
      commander: game.isCommander(permanent),
      value:
        (permanent.token ? 0 : game.cardValue(permanent.card)) +
        (game.isCommander(permanent) ? 30 : 0) +
        (permanent.card.isCreature ? 2 * game.power(permanent) : 0),
    }));
}
