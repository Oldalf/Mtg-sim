/** Everything Etali's AI may do now, with a score each (higher first). */
import {
  BIRGI,
  ELDRITCH_EVOLUTION,
  ETALI,
  ETERNAL_WITNESS,
  FOOD_CHAIN,
  HARNFEL,
  HOLD,
  JAXIS,
  JESKAS_WILL,
  LOOP_PIECES,
  LIONS_EYE_DIAMOND,
  RITUALS,
  RITUAL_MANA,
  SPIRIT_GUIDE_COLOUR,
  SQUEE,
  THE_ONE_RING,
  TINDER_WALL,
  OPEN_THE_OMENPATHS,
  METAMORPHOSIS,
  TUTORS,
  WHEEL_OF_FORTUNE,
  MOX_DIAMOND,
} from './cards';
import type { EtaliGame } from './game';
import { isEvolutionWorthCasting, isWheelWorthCasting } from './worth-casting';
import { CardDef, Cost, backFaceOf } from '../../engine/cards/cards';
import {
  hasFoodChainSqueeLoop,
  squeeToCast,
} from '../../engine/card-rules/etali-and-food-chain';
import {
  DUALCASTER_MAGE,
  HASTY_CLONE_SPELLS,
  dualcasterLoop,
} from '../../engine/card-rules/dualcaster-and-clone-spells';
import { Candidate } from '../../engine/game/game-types';
import {
  abilityOfPermanent,
  canActivateAbility,
} from '../../engine/game/activated-abilities';
import { costToPlayFromExile } from '../../engine/game/playable-exile';
import { playOn } from './etali-line';
import {
  breachWheelLoopWins,
  hasBreachWheelPieces,
  playBreachWheelLoop,
} from './breach-wheel-loop';
import { UNDERWORLD_BREACH } from '../../engine/game/alternative-casts';

/** The loop wins the game: the top score. */
const LOOP_SCORE = 200;
/** Etali is the plan: cast it before anything else it can pay for. */
const COMMANDER_SCORE = 95;
/** The rest of this turn's plan toward Etali (game.ts orderedCandidates puts it first). */
export const ETALI_PLAN_SCORE = COMMANDER_SCORE + 2;
/** Food Chain exiles Etali and it is cast again: like casting Etali, before anything else it can pay for. */
const RECAST_ETALI_WITH_FOOD_CHAIN_SCORE = COMMANDER_SCORE;
/** The most mana cards of the hand used together to cast Etali (each subset is tried on the mana state). */
const MOST_MANA_CARDS_FOR_ETALI = 5;
/** Jeska's Will with Etali out: red mana for each card in an opponent's hand, and the top three cards to play. */
const JESKAS_WILL_WITH_ETALI_SCORE = 80;
/** A clone spell on Etali: a second Etali trigger, more free spells. */
const CLONE_ETALI_SCORE = 75;
/** The One Ring's draw costs no mana: early, so the cards drawn can still be played. */
const THE_ONE_RING_SCORE = 90;
/** The One Ring stops drawing at this many burden counters (1 + 2 + 3 + 4 cards drawn; then 4 life each upkeep). */
const MOST_BURDEN_COUNTERS = 4;
/** Jaxis copies Etali for {R} and a discard: another enter trigger, and a card back when the copy goes. */
const JAXIS_COPIES_ETALI_SCORE = 78;
/** A clone spell on Eternal Witness: its copy returns Food Chain or Dualcaster Mage from the graveyard. Above a clone
 *  spell on Etali: the loop piece wins the game. */
const CLONE_WITNESS_SCORE = 77;
/** Etali transforms before combat: an 11/11 trample whose hit gives that many poison counters (an opponent out).
 *  After the plays that make more Etali triggers. */
const TRANSFORM_ETALI_SCORE = 70;
/** Harnfel digs two cards for one discarded: the last thing done, with the mana left over. */
const HARNFEL_DIG_SCORE = 25;
/** Harnfel stops digging when the library is down to this many cards (Etali exiles ours too). */
const FEWEST_LIBRARY_CARDS_FOR_HARNFEL = 15;
/** Harnfel digs only with at least this much mana left to play what it exiles (or a land drop). */
const LEAST_MANA_FOR_HARNFEL = 2;

type AddCandidate = (
  score: number,
  cost: Cost,
  isInstantOrSorcery: boolean,
  action: () => boolean,
  rock?: CardDef,
) => void;

export function buildCandidates(game: EtaliGame, main2: boolean): Candidate[] {
  const candidates: Candidate[] = [];
  const add: AddCandidate = (score, cost, isInstantOrSorcery, action, rock) =>
    candidates.push({ score, cost, isInstantOrSorcery, action, rock });

  if (hasFoodChainSqueeLoop(game))
    add(LOOP_SCORE, new Cost(), false, () => game.goForTheLoop());
  // the hasty copies attack: before combat only
  const loop = main2 ? null : dualcasterLoop(game);
  if (loop)
    add(LOOP_SCORE, loop.cost, true, () => game.goForTheDualcasterLoop());
  addBreachWheelLoop(game, main2, add);
  addRecastEtaliWithFoodChain(game, main2, add);
  addCloneSpellOnEternalWitness(game, add);
  addCloneSpellOnEtali(game, add);
  for (const commander of game.command.slice())
    add(
      COMMANDER_SCORE,
      game.commanderCost(commander, game.effectiveCost(commander)),
      false,
      () => game.castPermanent(commander, true),
    );
  addEtaliPlan(game, candidates);
  addRitualsThatLetUsCastEtali(game, candidates);
  addSqueeFromGraveyardOrExile(game, add);
  addJeskasWillWithEtaliOut(game, add);
  addTheOneRingDraw(game, add);
  addJaxisCopiesEtali(game, add);
  addTransformEtali(game, main2, add);
  addBirgiOrHarnfel(game, add);
  addHarnfelDig(game, add);
  const seenNames = new Set<string>();
  for (const card of game.hand.slice()) {
    if (
      seenNames.has(card.name) ||
      card.land !== null ||
      isLeftToItsOwnCandidate(game, card)
    )
      continue;
    seenNames.add(card.name);
    const cost = game.effectiveCost(card);
    const pay = payKeepingFastManaForEtali(game, card);
    if (!pay(() => game.canPay(cost, card.isInstantOrSorcery))) continue;
    if (card.isInstantOrSorcery)
      add(scoreOfSpell(card), cost, true, () =>
        pay(() => game.castInstantOrSorcery(card)),
      );
    else
      add(
        game.battlefieldValue(card),
        cost,
        false,
        () =>
          pay(() =>
            completesTheFoodChainLoop(game, card)
              ? game.castAsTheStartOfOurWin(() => game.castPermanent(card))
              : game.castPermanent(card),
          ),
        card.rock ? card : undefined,
      );
  }
  return candidates;
}

/** Is this Food Chain with Etali and Squee within reach? It completes the loop: the moment a table counters the
 *  win. */
function completesTheFoodChainLoop(game: EtaliGame, card: CardDef): boolean {
  if (card.name !== FOOD_CHAIN) return false;
  const isEtaliAvailable =
    game.isOnBattlefield(ETALI) ||
    game.command.some((commander) => commander.name === ETALI);
  const isSqueeInReach =
    game.isOnBattlefield(SQUEE) || squeeToCast(game) !== null;
  return isEtaliAvailable && isSqueeInReach;
}

/** The cards the loop over the hand leaves alone: Birgi (addBirgiOrHarnfel), the answers held, the rituals (cast
 *  for Etali), the clone spells (cast on a creature of ours), and Eldritch Evolution, Wheel of Fortune and Mox Diamond
 *  when not worth it. */
function isLeftToItsOwnCandidate(game: EtaliGame, card: CardDef): boolean {
  return (
    card.name === BIRGI ||
    HOLD.has(card.name) ||
    RITUALS.has(card.name) ||
    HASTY_CLONE_SPELLS.includes(card.name) ||
    (card.name === ELDRITCH_EVOLUTION &&
      !isEvolutionWorthCasting(game, card)) ||
    (card.name === WHEEL_OF_FORTUNE && !isWheelWorthCasting(game)) ||
    // (nothing to discard: it would go to the graveyard, and use up our one spell under Deafening Silence)
    (card.name === MOX_DIAMOND &&
      game.hand.every((handCard) => handCard.land === null))
  );
}

/** How to pay for a card: a minor play leaves the one-shot mana for Etali. */
function payKeepingFastManaForEtali(
  game: EtaliGame,
  card: CardDef,
): (cast: () => boolean) => boolean {
  return (cast) =>
    isWorthFastMana(card) ? cast() : game.withFastManaKeptForEtali(cast);
}

/** The playable exile's cards (Harnfel's and Jeska's Will's, this turn only), played as the hand's: a land with the
 *  land drop, the same cards left out, the same scores, the one-shot mana kept for Etali on a minor play. */
export function buildPlayableExileCandidates(game: EtaliGame): Candidate[] {
  const candidates: Candidate[] = [];
  const entries = game.chooseEntriesToPlayFromExile(
    game.entriesPlayableFromExile().filter((entry) => entry.duration !== 'now'),
  );
  for (const entry of entries) {
    const card = entry.card;
    const play = () => game.playFromPlayableExile(entry);
    if (card.land !== null) {
      candidates.push({
        score: game.cardValue(card),
        cost: new Cost(),
        isInstantOrSorcery: false,
        action: play,
      });
      continue;
    }
    if (isLeftToItsOwnCandidate(game, card)) continue;
    const cost = costToPlayFromExile(game, entry);
    const pay = payKeepingFastManaForEtali(game, card);
    if (!pay(() => game.canPay(cost, card.isInstantOrSorcery))) continue;
    candidates.push({
      score: card.isInstantOrSorcery
        ? scoreOfSpell(card)
        : game.battlefieldValue(card),
      cost,
      isInstantOrSorcery: card.isInstantOrSorcery,
      action: () => pay(play),
    });
  }
  return candidates;
}

/** The cards worth the one-shot mana (Mana Vault, Lotus Petal, Tinder Wall...) before Etali is cast: the combo
 *  pieces and the tutors that find them. */
function isWorthFastMana(card: CardDef): boolean {
  return [FOOD_CHAIN, SQUEE, ...TUTORS].includes(card.name);
}

/** The One Ring: tap it to draw (one more card each time), until the burden's life loss at each upkeep would grow
 *  past MOST_BURDEN_COUNTERS. */
/** Food Chain exiles Etali and Etali is cast again: another trigger. Etali attacks first: only once it can't attack
 *  this turn (just cast) or after combat. */
function addRecastEtaliWithFoodChain(
  game: EtaliGame,
  main2: boolean,
  add: AddCandidate,
): void {
  const etali = game.etaliToRecastWithFoodChain();
  if (!etali || (!main2 && !etali.sick)) return;
  add(
    RECAST_ETALI_WITH_FOOD_CHAIN_SCORE,
    game.manaToRecastEtaliBeyondFoodChain(etali.card),
    false,
    () => game.recastEtaliWithFoodChain(),
  );
}

function addTheOneRingDraw(game: EtaliGame, add: AddCandidate): void {
  const ring = game.findPermanent(THE_ONE_RING);
  if (ring && !ring.tapped && (ring.otherCounters ?? 0) < MOST_BURDEN_COUNTERS)
    add(THE_ONE_RING_SCORE, new Cost(), false, () =>
      game.activateAbility(ring, 'draw'),
    );
}

/** Jaxis copies Etali: only when the card it discards is not a loop piece (game.discardValue keeps those). */
function addJaxisCopiesEtali(game: EtaliGame, add: AddCandidate): void {
  const jaxis = game.findPermanent(JAXIS);
  const etali = game.etaliToCopy();
  if (!jaxis || !etali) return;
  const ability = abilityOfPermanent(game, jaxis, 'copy');
  if (!ability || !canActivateAbility(game, jaxis, ability, [etali])) return;
  if (game.hand.every((card) => LOOP_PIECES.includes(card.name))) return;
  add(JAXIS_COPIES_ETALI_SCORE, Cost.parse('{R}'), false, () =>
    game.activateAbility(jaxis, 'copy', [etali]),
  );
}

/** Etali transforms into Etali, Primal Sickness (as a sorcery): before combat, when it can attack this turn. */
function addTransformEtali(
  game: EtaliGame,
  main2: boolean,
  add: AddCandidate,
): void {
  const etali = game.findPermanent(ETALI);
  if (main2 || !etali || !game.canAttack(etali)) return;
  const ability = abilityOfPermanent(game, etali, 'transform');
  if (!ability || !canActivateAbility(game, etali, ability, [])) return;
  add(TRANSFORM_ETALI_SCORE, Cost.parse(ability.manaCost!), false, () =>
    game.activateAbility(etali, 'transform'),
  );
}

/** Tutors and cantrips are worth casting at once (they find the combo or cost nothing); the rest of the instants and
 *  sorceries only when nothing better is left. */
function scoreOfSpell(card: CardDef): number {
  return TUTORS.includes(card.name)
    ? 85
    : card.name === 'Manamorphose'
      ? 60
      : 30;
}

/** Jeska's Will is a ritual for Etali (addRitualsThatLetUsCastEtali); once Etali is out, its second mode digs too. */
function addJeskasWillWithEtaliOut(game: EtaliGame, add: AddCandidate): void {
  const will = game.hand.find((card) => card.name === JESKAS_WILL);
  if (will && game.isOnBattlefield(ETALI))
    add(JESKAS_WILL_WITH_ETALI_SCORE, game.effectiveCost(will), true, () =>
      game.castInstantOrSorcery(will),
    );
}

/** With Etali out, a clone spell copies it: the hasty copy's enter trigger casts more free spells, and it attacks.
 *  With Dualcaster Mage in hand one clone spell is kept for the loop. */
function addCloneSpellOnEtali(game: EtaliGame, add: AddCandidate): void {
  const etali = game.etaliToCopy();
  if (!etali) return;
  const isLoopInHand = game.hand.some((card) => card.name === DUALCASTER_MAGE);
  const cloneSpellsInHand = game.hand.filter((card) =>
    HASTY_CLONE_SPELLS.includes(card.name),
  );
  if (isLoopInHand && cloneSpellsInHand.length < 2) return;
  const cloneSpell = cloneSpellToCast(game);
  if (cloneSpell)
    add(CLONE_ETALI_SCORE, game.effectiveCost(cloneSpell), true, () =>
      game.castInstantOrSorceryChoosing(cloneSpell, etali),
    );
}

/** The cheapest clone spell in hand we may cast on a creature of ours, or null. With keep_clone_for_dualcaster on,
 *  the last one waits for Dualcaster Mage while a tutor or a draw can still find it. */
function cloneSpellToCast(game: EtaliGame): CardDef | null {
  const cloneSpells = game.hand
    .filter((card) => HASTY_CLONE_SPELLS.includes(card.name))
    .sort((first, second) => first.manaValue - second.manaValue);
  const canStillFindDualcaster = game.library.some(
    (card) => card.name === DUALCASTER_MAGE,
  );
  if (
    cloneSpells.length === 1 &&
    game.config.keep_clone_for_dualcaster &&
    canStillFindDualcaster
  )
    return null;
  return cloneSpells[0] ?? null;
}

/** Eternal Witness is out and Food Chain or Dualcaster Mage is in the graveyard (not in hand or on the battlefield):
 *  a clone spell copies Eternal Witness, and the copy returns it (game.returnToHandValue). Not while Dualcaster Mage
 *  is in hand: the clone spell is kept for the loop. */
function addCloneSpellOnEternalWitness(
  game: EtaliGame,
  add: AddCandidate,
): void {
  const witness = game.findPermanent(ETERNAL_WITNESS);
  if (!witness || game.hand.some((card) => card.name === DUALCASTER_MAGE))
    return;
  if (!game.loopPieceToReturnFromGraveyard()) return;
  const cloneSpell = cloneSpellToCast(game);
  if (cloneSpell)
    add(CLONE_WITNESS_SCORE, game.effectiveCost(cloneSpell), true, () => {
      if (!game.castInstantOrSorceryChoosing(cloneSpell, witness)) return false;
      game.witnessCopiedForLoopPiece = true;
      return true;
    });
}

/** Birgi // Harnfel in hand: the face birgi_face names (2: Harnfel when we can pay for it, else Birgi). */
function addBirgiOrHarnfel(game: EtaliGame, add: AddCandidate): void {
  const card = game.hand.find((handCard) => handCard.name === BIRGI);
  const harnfel = card && backFaceOf(card);
  if (!card || !harnfel) return;
  const face = game.config.birgi_face;
  const harnfelCost = game.effectiveCost(harnfel);
  const isHarnfel =
    face === 1 || (face === 2 && game.canPay(harnfelCost, false));
  if (isHarnfel)
    add(game.battlefieldValue(harnfel), harnfelCost, false, () =>
      game.castBackFace(card),
    );
  else
    add(game.battlefieldValue(card), game.effectiveCost(card), false, () =>
      game.castPermanent(card),
    );
}

/** Harnfel digs (discard a card: exile the top two, play them this turn) while the card it discards is not a loop
 *  piece, the library is not running low, and mana or a land drop is left to play what it finds. */
function addHarnfelDig(game: EtaliGame, add: AddCandidate): void {
  const harnfel = game.findPermanent(HARNFEL);
  if (!harnfel) return;
  const ability = abilityOfPermanent(game, harnfel, 'dig');
  if (!ability || !canActivateAbility(game, harnfel, ability, [])) return;
  const discarded = game.cardToDiscardForCost();
  if (!discarded || LOOP_PIECES.includes(discarded.name)) return;
  if (game.library.length <= FEWEST_LIBRARY_CARDS_FOR_HARNFEL) return;
  const hasManaLeft = game.canPay(new Cost(LEAST_MANA_FOR_HARNFEL), true);
  if (!hasManaLeft && game.landPlayed) return;
  add(HARNFEL_DIG_SCORE, new Cost(), false, () =>
    game.activateAbility(harnfel, 'dig'),
  );
}

/** Squee in the graveyard or in exile may be cast from there. */
function addSqueeFromGraveyardOrExile(
  game: EtaliGame,
  add: AddCandidate,
): void {
  const squee = squeeToCast(game);
  if (squee && squee.zone !== 'hand')
    add(
      game.battlefieldValue(squee.card),
      game.effectiveCost(squee.card),
      false,
      () => game.castSquee(),
    );
}

/** A card of ours that adds mana toward Etali this turn: what using it costs (none for a Spirit Guide), the mana it
 *  adds, and how to use it for real. */
export interface ManaStep {
  card: CardDef;
  cost: Cost;
  isInstantOrSorcery: boolean;
  mana: number;
  colour: 'R' | 'G';
  use: () => boolean;
}

/** The rest of this turn's plan toward Etali (game.ts playLand, etali-line.ts): its plays, then Etali if the plan
 *  casts it now. Before everything else but the loop: the plan was traced for this turn. */
function addEtaliPlan(game: EtaliGame, candidates: Candidate[]): void {
  const plan = game.etaliPlan;
  if (!plan || (!plan.plays.length && !plan.castsEtaliNow)) return;
  if (plan.castsEtaliNow && !game.command.some((card) => card.name === ETALI))
    return;
  candidates.push({
    score: ETALI_PLAN_SCORE,
    cost: new Cost(),
    isInstantOrSorcery: false,
    isPaidInItsAction: true,
    action: () => {
      // (a new plan object: the game's copies share the old one)
      game.etaliPlan = plan.castsEtaliNow ? null : { ...plan, plays: [] };
      for (const play of plan.plays) if (!playOn(game, play)) return false;
      if (!plan.castsEtaliNow) return true;
      game.playLandDropAfterPlan();
      return game.castPermanent(
        game.command.find((card) => card.name === ETALI)!,
        true,
      );
    },
  });
}

/** A candidate that uses the fewest mana cards of the hand that make Etali payable (rituals, Tinder Wall, the Spirit
 *  Guides), then Etali. Lion's Eye Diamond only when nothing else does it: it throws the rest of the hand away. */
function addRitualsThatLetUsCastEtali(
  game: EtaliGame,
  candidates: Candidate[],
): void {
  const etali = game.command[0];
  // (not under an opponent's Drannith Magistrate: the mana would be spent for nothing)
  if (!etali || !game.mayCastFromOutsideHand()) return;
  const etaliCost = game.commanderCost(etali, game.effectiveCost(etali));
  if (game.canPay(etaliCost)) return;
  const steps = manaStepsInHand(game).slice(0, MOST_MANA_CARDS_FOR_ETALI);
  const diamond = lionsEyeDiamondStep(game);
  const subsets = stepSubsetsFewestFirst(steps);
  if (diamond)
    subsets.push([diamond], ...subsets.map((subset) => [...subset, diamond]));
  for (const subset of subsets) {
    if (!makeEtaliPayable(game, subset, etaliCost)) continue;
    candidates.push({
      score: COMMANDER_SCORE + 1,
      cost: new Cost(),
      isInstantOrSorcery: false,
      isPaidInItsAction: true,
      action: () => {
        for (const step of subset) if (!step.use()) return false;
        // (a ritual may bring Etali in by itself: Displacer Kitten blinks Hellkite Courser)
        if (!game.command.includes(etali)) return true;
        return game.castPermanent(etali, true);
      },
    });
    return;
  }
}

/** The hand's cards that add mana toward Etali, as steps: the rituals, Tinder Wall (cast for {G}, sacrificed for
 *  {R}{R} at once) and the Spirit Guides (exiled from the hand). */
export function manaStepsInHand(game: EtaliGame): ManaStep[] {
  const steps: ManaStep[] = [];
  for (const card of game.hand) {
    if (RITUALS.has(card.name))
      steps.push({
        card,
        cost: game.effectiveCost(card),
        isInstantOrSorcery: true,
        mana: manaOfRitual(game, card),
        colour: 'R',
        use: () => game.castInstantOrSorcery(card),
      });
    else if (card.name === TINDER_WALL)
      steps.push({
        card,
        cost: game.effectiveCost(card),
        isInstantOrSorcery: false,
        mana: 2,
        colour: 'R',
        use: () => game.castPermanent(card),
      });
    else if (card.name === OPEN_THE_OMENPATHS)
      steps.push({
        card,
        cost: game.effectiveCost(card),
        isInstantOrSorcery: true,
        mana: 4,
        colour: 'R',
        use: () => game.castInstantOrSorcery(card),
      });
    else if (card.name === METAMORPHOSIS) {
      const step = metamorphosisStep(game, card);
      if (step) steps.push(step);
    } else if (SPIRIT_GUIDE_COLOUR[card.name])
      steps.push({
        card,
        cost: new Cost(),
        isInstantOrSorcery: true,
        mana: 1,
        colour: SPIRIT_GUIDE_COLOUR[card.name],
        use: () => game.activateFromHand(card, 'mana'),
      });
  }
  return steps;
}

/** Metamorphosis: the creature the engine sacrifices for it gives 1 plus its mana value, less the mana it would have
 *  made itself (a dork). Null with no creature to sacrifice. */
function metamorphosisStep(game: EtaliGame, card: CardDef): ManaStep | null {
  const creature = game.creatureToSacrificeForSpell(card);
  if (!creature) return null;
  const manaItWouldMake =
    !creature.tapped && game.manaSourceKind(creature) ? 1 : 0;
  return {
    card,
    cost: game.effectiveCost(card),
    isInstantOrSorcery: true,
    mana: 1 + creature.card.manaValue - manaItWouldMake,
    colour: 'R',
    use: () => game.castInstantOrSorcery(card),
  };
}

/** Lion's Eye Diamond in hand (cast for {0}) or on the battlefield: three red mana, the hand discarded. Not while
 *  the hand holds Food Chain, the card that wins. */
export function lionsEyeDiamondStep(game: EtaliGame): ManaStep | null {
  if (game.hand.some((card) => card.name === FOOD_CHAIN)) return null;
  const inHand = game.hand.find((card) => card.name === LIONS_EYE_DIAMOND);
  const onBattlefield = game.findPermanent(LIONS_EYE_DIAMOND);
  const card = inHand ?? onBattlefield?.card;
  if (!card) return null;
  return {
    card,
    cost: new Cost(),
    isInstantOrSorcery: true,
    mana: 3,
    colour: game.colourOfAnyColourMana() === 'G' ? 'G' : 'R',
    use: () => {
      if (inHand && !game.castPermanent(inHand)) return false;
      const diamond = game.findPermanent(LIONS_EYE_DIAMOND);
      return !!diamond && game.activateAbility(diamond, 'mana');
    },
  };
}

function manaOfRitual(game: EtaliGame, ritual: CardDef): number {
  const mana = RITUAL_MANA[ritual.name];
  return mana === 'cards in an opponent hand'
    ? game.mostCardsInAnOpponentsHand()
    : mana;
}

function stepSubsetsFewestFirst(steps: ManaStep[]): ManaStep[][] {
  const subsets: ManaStep[][] = [];
  for (let mask = 1; mask < 1 << steps.length; mask++)
    subsets.push(steps.filter((_step, i) => mask & (1 << i)));
  return subsets.sort((first, second) => first.length - second.length);
}

/** Do these steps, paid for in order, leave enough mana for Etali? Tried by paying and adding their mana, then
 *  restoring the mana state (no card is used to find out). */
function makeEtaliPayable(
  game: EtaliGame,
  steps: ManaStep[],
  etaliCost: Cost,
): boolean {
  const snapshot = game.takeSnapshot();
  // Lion's Eye Diamond is sacrificed for its mana: off the battlefield while we try, so it no longer counts as
  // an artifact for Mox Opal
  const diamond = steps.some((step) => step.card.name === LIONS_EYE_DIAMOND)
    ? game.findPermanent(LIONS_EYE_DIAMOND)
    : undefined;
  const diamondIndex = diamond ? game.battlefield.indexOf(diamond) : -1;
  if (diamondIndex >= 0) game.battlefield.splice(diamondIndex, 1);
  // (a Lotus Petal or a Treasure sacrificed paying for a step could not be brought back; Etali's own payment is
  // only tested, so they count for it)
  const arePaid = game.withoutExpendableMana(() =>
    steps.every((step) => {
      if (!game.pay(step.cost, step.isInstantOrSorcery)) return false;
      game.pool[step.colour] += step.mana;
      return true;
    }),
  );
  const isPayable = arePaid && game.canPay(etaliCost);
  // back in its place first: the snapshot knows the permanents by position
  if (diamond && diamondIndex >= 0)
    game.battlefield.splice(diamondIndex, 0, diamond);
  game.restore(snapshot);
  return isPayable;
}

/** The primer's Win 4 (breach-wheel-loop.ts): Underworld Breach, Wheel of Fortune and Jeska's Will dig to another
 *  loop. Offered when the pieces are there; the action plays it only when a copy of the game wins with it. */
function addBreachWheelLoop(
  game: EtaliGame,
  main2: boolean,
  add: AddCandidate,
): void {
  if (!hasBreachWheelPieces(game)) return;
  const breachInHand = game.hand.find(
    (card) => card.name === UNDERWORLD_BREACH,
  );
  const cost = breachInHand ? game.effectiveCost(breachInHand) : new Cost();
  add(LOOP_SCORE, cost, false, () => {
    if (!breachWheelLoopWins(game, !main2)) return false;
    game.hasPlayedBreachWheelLoop = playBreachWheelLoop(game, !main2);
    return game.hasPlayedBreachWheelLoop;
  });
}
