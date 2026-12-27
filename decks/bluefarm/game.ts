/**
 * Blue Farm's deck (Tymna the Weaver + Kraum, Ludevic's Opus; cEDH, a friend's, pod-only): its choices. The win,
 * combat, values and the planner's score come from the engine's CreatureDeckGame; the combo's pieces, its win and the
 * pod's answer to it from OracleComboDeckGame (engine/game/oracle-combo-deck.ts, the Breach loop in
 * engine/game/breach-loop.ts). The rules of its cards are the engine's (Tymna: engine/card-rules/attack-triggers.ts,
 * Kraum: engine/card-rules/opponent-spell-triggers.ts).
 *
 * Files: cards.ts (names, values), game.ts (this file), candidates.ts (what the AI may do now).
 *
 * How the deck wins (primer.md): Underworld Breach + Lion's Eye Diamond + Brain Freeze, finished with Thassa's
 * Oracle or by milling the opponents (the centrepiece); Thassa's Oracle + Demonic Consultation / Tainted Pact. The
 * tutors go for the line with fewer pieces missing, the Breach line on a tie. PLAN.md task 10 says what is done.
 */
import { COUNTERSPELLS, FAST_MANA, TUTORS, VALUE } from './cards';
import {
  buildCandidates,
  buildOpponentsEndStepCandidates,
  isEndStepWinInReach,
  manaHeldForAdNauseam,
} from './candidates';
import { CardDef } from '../../engine/cards/cards';
import { Candidate, Permanent } from '../../engine/game/game-types';
import { firstMin } from '../../engine/util/lists';
import { firstMax } from '../../engine/util/lists';
import {
  LIBRARY_EXILERS,
  OracleComboDeckGame,
  THASSAS_ORACLE,
} from '../../engine/game/oracle-combo-deck';

/** Necropotence digs for a missing piece down to this much life (4,000 goldfish games: 26 and 15 win less). */
const LIFE_KEPT_FROM_NECROPOTENCE = 22;
/** Necropotence going for the end-step win keeps this much life. */
const LIFE_KEPT_FOR_THE_END_STEP_WIN = 10;

export class BlueFarmGame extends OracleComboDeckGame {
  // (blue first: the any-colour mana, Lion's Eye Diamond's in the Breach loop, is blue)
  override colors = ['U', 'B', 'R', 'W'];
  readonly values = VALUE;
  readonly counterspellNames = COUNTERSPELLS;
  override readonly necropotenceDig = {
    lifeKept: LIFE_KEPT_FROM_NECROPOTENCE,
    fastManaNames: FAST_MANA,
    isTutorForAPiece: (card: CardDef) => TUTORS.includes(card.name),
  };

  /** Cavern of Souls names Human, the type most of our creatures have (seven, Tymna among them; Pontus 2026-12-20). */
  override chosenCreatureType(_card: CardDef): string | null {
    return 'Human';
  }

  /** The pieces the Thassa's Oracle line misses: the Oracle, the exiler. */
  winPiecesMissing(): string[] {
    return [
      ...(this.hasOracle() ? [] : [THASSAS_ORACLE]),
      ...(this.libraryExilerInHand() ? [] : LIBRARY_EXILERS),
    ];
  }

  /** The primer: a missing piece of the line closer to done (the Breach line on a tie, it is the centrepiece);
   *  protection when both lines are done or out of reach and we hold no counterspell; else the card we want most. */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    const candidates = this.library.filter(allowed);
    const findable = (names: string[]) =>
      names
        .map((name) => candidates.find((card) => card.name === name))
        .find((card) => card !== undefined);
    const breachMissing = this.breachLoopPiecesMissing();
    const oracleMissing = this.winPiecesMissing();
    // (the exiler counts as one piece: either one does)
    const oracleMissingCount =
      (this.hasOracle() ? 0 : 1) + (this.libraryExilerInHand() ? 0 : 1);
    const isBreachLineCloser =
      breachMissing.length > 0 &&
      (oracleMissingCount === 0 || breachMissing.length <= oracleMissingCount);
    const missingPiece = isBreachLineCloser
      ? (findable(breachMissing) ?? findable(oracleMissing))
      : (findable(oracleMissing) ?? findable(breachMissing));
    if (missingPiece) return missingPiece;
    if (!this.hand.some((card) => COUNTERSPELLS.includes(card.name))) {
      const protection = findable(COUNTERSPELLS);
      if (protection) return protection;
    }
    return candidates.length
      ? firstMax(candidates, (card) => this.cardValue(card))
      : super.tutorTarget(allowed, toTop, spent, rampOk);
  }

  /** Intuition with Underworld Breach in hand or out (the only time candidates.ts casts it): the loop's missing pieces
   *  first, so the two the opponent bins are escaped from the graveyard; the opponent gives us the card we value
   *  least (not a loop piece when the pile holds another). */
  override intuitionPile(): { searched: CardDef[]; toHand: CardDef | null } {
    const searched: CardDef[] = [];
    const take = (card: CardDef) => {
      searched.push(card);
      this.takeCard(card, 'library');
    };
    for (const name of this.breachLoopPiecesMissing()) {
      const piece = this.library.find((card) => card.name === name);
      if (piece && searched.length < 3) take(piece);
    }
    while (searched.length < 3) {
      const target = this.tutorTarget(() => true, false);
      if (target === null) break;
      take(target);
    }
    const toHand = searched.length
      ? searched.reduce((least, card) =>
          this.discardValue(card) < this.discardValue(least) ? card : least,
        )
      : null;
    return { searched, toHand };
  }

  /** Culling the Weak and the like sacrifice the creature we want least, never a commander (they draw our cards). */
  override creatureToSacrificeForSpell(_spell: CardDef): Permanent | null {
    const creatures = this.creatures().filter(
      (creature) => !this.isCommander(creature),
    );
    return creatures.length
      ? firstMin(creatures, (creature) => this.battlefieldValue(creature.card))
      : null;
  }

  /** Necropotence and Necrodominance: with Borne Upon a Wind and the mana for the win open (the end-step win: the
   *  cards come in our end step), most of our life, down to 10, for the best chance at Thassa's Oracle and an
   *  exiler; else the engine's dig for a missing piece (necropotenceDig). */
  override lifeToPayForNecropotence(fullHand?: number): number {
    const lifeToDig = super.lifeToPayForNecropotence(fullHand);
    if (!this.config.our_end_step || !isEndStepWinInReach(this))
      return lifeToDig;
    return Math.max(
      lifeToDig,
      Math.min(
        this.myLife - LIFE_KEPT_FOR_THE_END_STEP_WIN,
        this.library.length,
      ),
    );
  }

  override opponentsEndStepCandidates(): Candidate[] {
    return buildOpponentsEndStepCandidates(this);
  }

  /** Mana kept untapped on our turn: the pod's hold for answers, plus Ad Nauseam's for the opponents' end step. */
  override podReserve(): number {
    return super.podReserve() + manaHeldForAdNauseam(this);
  }

  candidates(main2: boolean): Candidate[] {
    return buildCandidates(this, main2);
  }
}
