/**
 * A cEDH deck that wins with Thassa's Oracle: after Demonic Consultation or Tainted Pact exiled the library, after
 * Reanimate brought a binned Oracle back, or at the end of the Underworld Breach loop (breach-loop.ts), which can also
 * mill the opponents out. Kefka's and Blue Farm's decks extend it; each chooses its tutor targets and its other cards.
 *
 * The rules of the cards are the engine's (engine/card-rules/library-combo.ts); this class holds the choices every
 * such deck makes the same way: which pieces are held, what is never discarded or exiled, the win and the pod's
 * answer to it, and the combo's candidates (oracleComboCandidates).
 */
import { CardDef, Cost } from '../cards/cards';
import { Candidate, WinAttempt } from './game-types';
import { CreatureDeckGame } from './creature-deck';
import { Answer } from './answers';
import { UNDERWORLD_BREACH } from './alternative-casts';
import { devotionToBlue } from '../card-rules/library-combo';
import {
  cardsToDiscardForAComboHand,
  type ComboHandCards,
} from './combo-cleanup-hand';
import { MOCKINGBIRD } from '../card-rules/copies';
import {
  breachLoopThatWins,
  hasBreachLoopPieces,
  playBreachLoop,
} from './breach-loop';

export const THASSAS_ORACLE = "Thassa's Oracle";
export const DEMONIC_CONSULTATION = 'Demonic Consultation';
export const TAINTED_PACT = 'Tainted Pact';
export const LIONS_EYE_DIAMOND = "Lion's Eye Diamond";
export const BRAIN_FREEZE = 'Brain Freeze';
/** Reanimate brings Thassa's Oracle back when it was binned or discarded. */
export const REANIMATE = 'Reanimate';
/** The two spells that exile the library, the cheaper first: then Thassa's Oracle wins. */
export const LIBRARY_EXILERS = [DEMONIC_CONSULTATION, TAINTED_PACT];
export const ORACLE_COMBO_PIECES = [THASSAS_ORACLE, ...LIBRARY_EXILERS];
/** The Breach loop's pieces (breach-loop.ts): Thassa's Oracle finishes it, or Brain Freeze mills the opponents. */
export const BREACH_LOOP_PIECES = [
  UNDERWORLD_BREACH,
  LIONS_EYE_DIAMOND,
  BRAIN_FREEZE,
];

/** A combo piece's value when we choose a card to discard: kept over any other card. */
export const COMBO_PIECE_DISCARD_VALUE = 500;
/** A counterspell's value when we choose a card to discard: kept over most cards. */
const COUNTERSPELL_DISCARD_VALUE = 70;
/** The planner's score for each piece of the combo held: above a creature on the battlefield (6 a power). */
const COMBO_PIECE_HELD_VALUE = 60;
/** The combo and a win by Thassa's Oracle come before everything else. */
export const COMBO_SCORE = 100;

export abstract class OracleComboDeckGame extends CreatureDeckGame {
  /** The deck's counterspells: kept from discards, and the backup of a win attempt. */
  abstract readonly counterspellNames: readonly string[];
  override readonly podComboPieces = [
    ...ORACLE_COMBO_PIECES,
    ...BREACH_LOOP_PIECES,
  ];
  /** Necropotence digs for the missing pieces down to this much life; null: it only fills our hand. The cards the hand
   *  is then chosen by (combo-cleanup-hand.ts) come with it. */
  readonly necropotenceDig: (ComboHandCards & { lifeKept: number }) | null =
    null;
  /** How the winning Thassa's Oracle entered: cast from hand, Reanimate, or escaped with Underworld Breach. A pod
   *  counters that spell (winAttempt). */
  oracleCameBy: 'cast' | 'reanimate' | 'escape' | 'mockingbird' = 'cast';
  /** The Breach loop is being played and goes for Thassa's Oracle (breach-loop.ts): Brain Freeze mills us first. */
  breachLoopMillsUs = false;
  /** The Breach loop milled the opponents out (a pod counters Brain Freeze then). */
  hasMilledOpponentsOut = false;

  // ================================================================ the pieces
  /** The spell of the combo that exiles the library, in hand (the cheaper first), or null. */
  libraryExilerInHand(): CardDef | null {
    for (const name of LIBRARY_EXILERS) {
      const card = this.hand.find((otherCard) => otherCard.name === name);
      if (card) return card;
    }
    return null;
  }

  oracleInHand(): CardDef | null {
    return this.hand.find((card) => card.name === THASSAS_ORACLE) ?? null;
  }

  /** Reanimate in hand while Thassa's Oracle is in our graveyard: Reanimate stands in for casting it. */
  reanimateForOracle(): CardDef | null {
    if (!this.graveyard.some((card) => card.name === THASSAS_ORACLE))
      return null;
    return this.hand.find((card) => card.name === REANIMATE) ?? null;
  }

  /** Underworld Breach in hand or out: a card in our graveyard can still be cast (escape). */
  hasBreach(): boolean {
    return (
      this.isOnBattlefield(UNDERWORLD_BREACH) ||
      this.hand.some((card) => card.name === UNDERWORLD_BREACH)
    );
  }

  /** Thassa's Oracle in hand or on the battlefield, or in the graveyard with Reanimate or Underworld Breach for it. */
  hasOracle(): boolean {
    const isOracleInGraveyard = this.graveyard.some(
      (card) => card.name === THASSAS_ORACLE,
    );
    return (
      !!this.oracleInHand() ||
      this.isOnBattlefield(THASSAS_ORACLE) ||
      !!this.reanimateForOracle() ||
      (isOracleInGraveyard && this.hasBreach())
    );
  }

  /** The pieces of the Breach loop we don't have where the loop can use them (hand, battlefield, graveyard). */
  breachLoopPiecesMissing(): string[] {
    return BREACH_LOOP_PIECES.filter(
      (name) =>
        !this.hand.some((card) => card.name === name) &&
        !this.isOnBattlefield(name) &&
        !(
          name !== UNDERWORLD_BREACH &&
          this.graveyard.some((card) => card.name === name)
        ),
    );
  }

  isComboPieceMissing(): boolean {
    return !this.hasOracle() || !this.libraryExilerInHand();
  }

  // ================================================================ choices
  /** The combo pieces (and Reanimate for a binned Oracle) are never discarded; counterspells are kept next. */
  override discardValue(card: CardDef): number {
    const isKeptForTheCombo =
      (card.name === REANIMATE && !!this.reanimateForOracle()) ||
      BREACH_LOOP_PIECES.includes(card.name);
    return ORACLE_COMBO_PIECES.includes(card.name) || isKeptForTheCombo
      ? COMBO_PIECE_DISCARD_VALUE
      : this.counterspellNames.includes(card.name)
        ? COUNTERSPELL_DISCARD_VALUE
        : this.cardValue(card);
  }

  /** Reanimate takes Thassa's Oracle back above any other creature (it is only cast for it with the library gone). */
  override reanimationValue(card: CardDef): number {
    return card.name === THASSAS_ORACLE ? 1000 : super.reanimationValue(card);
  }

  /** Brain Freeze mills us while the Breach loop goes for Thassa's Oracle (it is still in our library, hand or
   *  graveyard), else the opponents. */
  override brainFreezeTarget(): 'us' | number {
    const isOracleReachable = [this.library, this.hand, this.graveyard].some(
      (zone) => zone.some((card) => card.name === THASSAS_ORACLE),
    );
    return this.breachLoopMillsUs &&
      this.library.length > 0 &&
      isOracleReachable
      ? 'us'
      : super.brainFreezeTarget();
  }

  /** Escape never exiles the Breach loop's pieces or Thassa's Oracle; otherwise the cards we want least. */
  override cardsToExileForEscape(
    card: CardDef,
    count: number,
  ): CardDef[] | null {
    const isKept = (other: CardDef) =>
      other === card ||
      other.name === THASSAS_ORACLE ||
      BREACH_LOOP_PIECES.includes(other.name);
    const others = this.graveyard.filter((other) => !isKept(other));
    if (others.length < count) return null;
    return others
      .sort(
        (first, second) =>
          this.valueInGraveyard(first) - this.valueInGraveyard(second),
      )
      .slice(0, count);
  }

  /** How much we want to keep this card in our graveyard when escape exiles others. */
  valueInGraveyard(card: CardDef): number {
    return this.cardValue(card);
  }

  // ================================================================ Necropotence's dig
  /** More cards than the hand holds: the worst are discarded again. */
  override lifeToPayForNecropotence(fullHand?: number): number {
    const lifeToFillTheHand = super.lifeToPayForNecropotence(fullHand);
    if (!this.necropotenceDig || !this.isComboPieceMissing())
      return lifeToFillTheHand;
    const lifeToSpare = Math.min(
      this.myLife - this.necropotenceDig.lifeKept,
      this.library.length,
    );
    return Math.max(lifeToFillTheHand, lifeToSpare);
  }

  /** One hand that can win, not the seven cards worth most one by one. */
  override discardToMaximumHandSize(): void {
    if (!this.necropotenceDig) return super.discardToMaximumHandSize();
    const maximumHandSize = this.maximumHandSize();
    if (this.hand.length <= maximumHandSize) return;
    const cardsToDiscard = cardsToDiscardForAComboHand(
      this,
      maximumHandSize,
      this.necropotenceDig,
    );
    for (const card of cardsToDiscard) this.discardCard(card);
  }

  // ================================================================ the win
  /** Thassa's Oracle wins the game outright (a pod: every other player is beaten with it); so does milling every
   *  opponent out (the Breach loop's Brain Freeze). */
  override hasWon(): boolean {
    return (
      this.wonTheGameBy !== null || this.hasMilledOpponentsOut || super.hasWon()
    );
  }

  /** The library exiler to cast in response to Thassa's Oracle's enter trigger (set by the combo as it brings Oracle
   *  in): Oracle comes first with the library still there, so a counter on Oracle (or Reanimate) costs no library. */
  exilerForOracleTrigger: CardDef | null = null;
  /** The exiler cast in response to the trigger and the library it exiled: a counter on it puts the library back. */
  libraryExiledForOracle: { exiler: string; cards: CardDef[] } | null = null;

  override respondToOracleTrigger(): void {
    const exiler = this.exilerForOracleTrigger;
    this.exilerForOracleTrigger = null;
    this.libraryExiledForOracle = null;
    if (!exiler || !this.hand.includes(exiler)) return;
    const libraryBefore = this.library.slice();
    // (its mana was paid as Oracle was brought in: bringOracleInThenExile)
    this.spellPaidForInAdvance = exiler;
    this.castInstantOrSorcery(exiler, false, new Cost());
    this.spellPaidForInAdvance = null;
    // (countered as it was cast: the library stays and the trigger finds it)
    if (this.library.length < libraryBefore.length)
      this.libraryExiledForOracle = {
        exiler: exiler.name,
        cards: libraryBefore,
      };
  }

  /** A pod: the others answer the win by countering the library exiler cast in response to Thassa's Oracle's trigger
   *  (Oracle has resolved: removing it does nothing, the trigger is on the stack), else the spell that brought Oracle
   *  in, or the last Brain Freeze of a mill. Our backup: the counterspells we can still cast (none after Lion's Eye
   *  Diamond discarded our hand). */
  override winAttempt(): WinAttempt | null {
    if (this.hasMilledOpponentsOut)
      return {
        spells: [BRAIN_FREEZE],
        perms: [],
        backup: this.counterspellsWeCanCast().length,
      };
    if (this.wonTheGameBy !== 'Oracle') return null;
    const spellThatWins =
      this.libraryExiledForOracle?.exiler ??
      (this.oracleCameBy === 'reanimate'
        ? REANIMATE
        : this.oracleCameBy === 'mockingbird'
          ? MOCKINGBIRD
          : THASSAS_ORACLE);
    return {
      spells: [spellThatWins],
      perms: [],
      backup: this.counterspellsWeCanCast().length,
    };
  }

  /** The win was stopped. A countered exiler never exiled the library: it comes back (in order) and Oracle stays, its
   *  trigger spent. A countered Oracle (or Reanimate) never entered; without the exiler cast in response our library is
   *  gone: we lose at our next draw. */
  override podLose(name: string, how: string, answer?: Answer): void {
    const exiled = this.libraryExiledForOracle;
    if (exiled && name === exiled.exiler) {
      // (only the cards still in exile: one may have gone to the hand, or been played from exile since; copies of a
      // card are one object, so each match uses up one card of the exile)
      const exileLeft = this.exile.slice();
      const stillExiled = exiled.cards.filter((card) => {
        const index = exileLeft.indexOf(card);
        if (index < 0) return false;
        exileLeft.splice(index, 1);
        return true;
      });
      for (const card of stillExiled) this.takeCard(card, 'exile');
      this.putCards(stillExiled, 'library');
      this.libraryExiledForOracle = null;
      return;
    }
    const oracle = this.findPermanent(THASSAS_ORACLE);
    if ((name === THASSAS_ORACLE || name === REANIMATE) && oracle) {
      this.podRemove(oracle, 'destroy');
      return;
    }
    super.podLose(name, how, answer);
  }

  override podWinStopped(): void {
    super.podWinStopped();
    this.hasMilledOpponentsOut = false;
    this.libraryExiledForOracle = null;
  }

  /** How close the others think we are: both pieces in hand is a win next, one piece is a threat. */
  override podClose(): number {
    const pieces =
      (this.oracleInHand() ? 1 : 0) + (this.libraryExilerInHand() ? 1 : 0);
    return Math.min(1, Math.max(super.podClose(), 0.4 * pieces));
  }

  /** The board's score, plus the combo pieces held: one is worth a tutor spent, both are a win next turn. */
  override positionValue(): number {
    let value = super.positionValue();
    if (this.hasOracle()) value += COMBO_PIECE_HELD_VALUE;
    if (this.libraryExilerInHand()) value += COMBO_PIECE_HELD_VALUE;
    return value;
  }
}

// ================================================================ the combo's candidates
/** The combo's candidates, in this order: the exiler then Reanimate for a binned Oracle, the Breach loop, Thassa's
 *  Oracle alone when our devotion to blue covers the library, the exiler then Thassa's Oracle. */
export function oracleComboCandidates(game: OracleComboDeckGame): Candidate[] {
  const candidates: Candidate[] = [];
  const add = (
    cost: Cost,
    isInstantOrSorcery: boolean,
    action: () => boolean,
  ) =>
    candidates.push({
      score: COMBO_SCORE,
      cost,
      isInstantOrSorcery,
      action,
      isPaidInItsAction: true,
      winsTheGame: true,
    });
  addReanimatedOracleCombo(game, add);
  addMockingbirdOracleCombo(game, add);
  addBreachLoop(game, add);
  const oracle = game.oracleInHand();
  if (!oracle) return candidates;
  const oracleCost = game.effectiveCost(oracle);
  const devotionWithOracle = devotionToBlue(game) + oracle.cost.blue;
  if (devotionWithOracle >= game.library.length)
    candidates.push({
      score: COMBO_SCORE,
      cost: oracleCost,
      isInstantOrSorcery: false,
      winsTheGame: true,
      action: () => {
        game.oracleCameBy = 'cast';
        return game.castPermanent(oracle);
      },
    });
  const exiler = game.libraryExilerInHand();
  // (always as soon as it can, also in a pod: waiting for the opponents' hands to shrink won less, Kefka's PLAN.md)
  if (!exiler) return candidates;
  // (two spells: Oracle first, the exiler in response to its trigger; tried on a copy first)
  add(game.effectiveCost(exiler).plus(oracleCost), true, () =>
    bringOracleInThenExile(game, exiler, 'cast', oracleCost, () =>
      game.castPermanent(oracle),
    ),
  );
  return candidates;
}

type AddComboCandidate = (
  cost: Cost,
  isInstantOrSorcery: boolean,
  action: () => boolean,
) => void;

/** The Breach loop (breach-loop.ts). Offered whenever the pieces are there (the planner's copies, with a shuffled
 *  library, must see the same list); the action plays it only when a copy of the game wins with it, else it does
 *  nothing and returns false. */
function addBreachLoop(
  game: OracleComboDeckGame,
  add: AddComboCandidate,
): void {
  if (!hasBreachLoopPieces(game)) return;
  const breachInHand = game.hand.find(
    (card) => card.name === UNDERWORLD_BREACH,
  );
  const cost = breachInHand ? game.effectiveCost(breachInHand) : new Cost();
  add(cost, false, () => {
    const loop = breachLoopThatWins(game);
    return !!loop && playBreachLoop(game, loop.millsUsFirst);
  });
}

/** Thassa's Oracle binned or discarded: the exiler, then Reanimate brings it back (its enter trigger wins). */
function addReanimatedOracleCombo(
  game: OracleComboDeckGame,
  add: AddComboCandidate,
): void {
  const reanimate = game.reanimateForOracle();
  const exiler = game.libraryExilerInHand();
  if (!reanimate || !exiler) return;
  const reanimateCost = game.effectiveCost(reanimate);
  const cost = game.effectiveCost(exiler).plus(reanimateCost);
  add(cost, true, () =>
    bringOracleInThenExile(game, exiler, 'reanimate', reanimateCost, () =>
      game.castInstantOrSorcery(reanimate),
    ),
  );
}

/** Thassa's Oracle on the battlefield (its trigger spent): Mockingbird with X = 1 enters as a copy of it, and the
 *  copy's enter trigger wins with the exiler cast in response. */
function addMockingbirdOracleCombo(
  game: OracleComboDeckGame,
  add: AddComboCandidate,
): void {
  const oracle = game.findPermanent(THASSAS_ORACLE);
  const mockingbird = game.hand.find((card) => card.name === MOCKINGBIRD);
  const exiler = game.libraryExilerInHand();
  if (!oracle || !mockingbird || !exiler) return;
  const x = oracle.card.manaValue - 1;
  const costWithoutX = game.effectiveCost(mockingbird);
  const mockingbirdCost = costWithoutX.withGeneric(costWithoutX.generic + x);
  const cost = game.effectiveCost(exiler).plus(mockingbirdCost);
  add(cost, true, () =>
    bringOracleInThenExile(game, exiler, 'mockingbird', mockingbirdCost, () => {
      game.mockingbirdCopyTarget = oracle;
      return game.castPermanentWithX(mockingbird, x);
    }),
  );
}

/** Pays for the exiler, leaving the mana for Oracle: when paying for one after the other gets stuck (a Signet's two
 *  colours), both are paid at once and Oracle's mana waits in the pool. */
function payForExilerInAdvance(
  game: OracleComboDeckGame,
  exiler: CardDef,
  costToBringOracleIn: Cost,
): boolean {
  const exilerCost = game.effectiveCost(exiler);
  const copy = game.copyForSearch();
  if (copy.pay(exilerCost, true) && copy.canPay(costToBringOracleIn, true))
    return game.pay(exilerCost, true);
  if (!game.pay(exilerCost.plus(costToBringOracleIn), true)) return false;
  game.pool.U += costToBringOracleIn.blue;
  game.pool.B += costToBringOracleIn.black;
  game.pool.C += costToBringOracleIn.generic;
  return true;
}

/** Brings Thassa's Oracle in (cast or Reanimate) with the exiler waiting to be cast in response to its trigger. The
 *  exiler's mana is paid first, so paying for Oracle can't take the colour it needs. */
function bringOracleInThenExile(
  game: OracleComboDeckGame,
  exiler: CardDef,
  cameBy: 'cast' | 'reanimate' | 'mockingbird',
  costToBringOracleIn: Cost,
  bringOracleIn: () => boolean,
): boolean {
  if (!payForExilerInAdvance(game, exiler, costToBringOracleIn)) return false;
  game.oracleCameBy = cameBy;
  game.exilerForOracleTrigger = exiler;
  try {
    return bringOracleIn();
  } finally {
    game.exilerForOracleTrigger = null;
  }
}
