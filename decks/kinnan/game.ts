/**
 * Kinnan, Bonder Prodigy's deck (cEDH, a friend's list, pod-only): see PLAN.md.
 *
 * Files:
 *   cards.ts       card names, values, the cards held back
 *   game.ts        this file: KinnanGame, its choices (which creature to find, the win attempt)
 *   candidates.ts  everything the AI may do now, with a score each
 *   loops.ts       the win: the Deadeye Navigator and Great Oak Guardian loop (endless mana)
 *
 * The rules of the cards are the engine's: Kinnan and his flip in engine/card-rules/mana-sources.ts, the dorks, Gene
 * Pollinator and Pili-Pala in engine/card-rules/mana-creatures.ts, Biomancer's Familiar in cost-and-mana.ts. The win,
 * combat and values come from the engine's CreatureDeckGame.
 */
import {
  COUNTERSPELLS,
  BIOMANCERS_FAMILIAR,
  DEADEYE_NAVIGATOR,
  GREAT_OAK_GUARDIAN,
  KINNAN,
  VALUE,
} from './cards';
import { WIN_SCORE, buildCandidates } from './candidates';
import { LOOP_PIECES, areLoopPiecesOut } from './loops';
import { CardDef } from '../../engine/cards/cards';
import { Candidate, Permanent, WinAttempt } from '../../engine/game/game-types';
import { CreatureDeckGame } from '../../engine/game/creature-deck';
import { firstMax } from '../../engine/util/lists';

const GAEAS_CRADLE = "Gaea's Cradle";
/** Creatures out that make Gaea's Cradle worth a Crop Rotation. */
const CREATURES_FOR_CRADLE = 3;

export class KinnanGame extends CreatureDeckGame {
  override colors = ['G', 'U'];
  readonly values = VALUE;
  override readonly podComboPieces = [
    DEADEYE_NAVIGATOR,
    GREAT_OAK_GUARDIAN,
    BIOMANCERS_FAMILIAR,
  ];

  kinnan(): Permanent | null {
    return this.findPermanent(KINNAN);
  }

  // ================================================================ what to find
  /** How much we want this creature from a search, on top of its value: a piece of the loop that is neither out nor
   *  in hand, and Biomancer's Familiar (it makes the loop cheaper). */
  searchBonus(card: CardDef): number {
    const isMissing = (name: string) =>
      !this.isOnBattlefield(name) &&
      !this.hand.some((handCard) => handCard.name === name);
    if (LOOP_PIECES.includes(card.name) && isMissing(card.name)) return 100;
    if (card.name === BIOMANCERS_FAMILIAR && isMissing(card.name)) return 20;
    return 0;
  }

  private searchValue(card: CardDef): number {
    return this.battlefieldValue(card) + this.searchBonus(card);
  }

  /** Green Sun's Zenith, Nature's Rhythm, Kinnan's flip: the missing loop piece, else the creature worth most. */
  override cardToPutOntoBattlefieldFromLibrary(
    candidates: CardDef[],
    _source: CardDef,
  ): CardDef {
    return firstMax(candidates, (card) => this.searchValue(card));
  }

  /** Worldly Tutor, Summoner's Pact, Formidable Speaker: the same wish. */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    const candidates = this.library.filter(
      (card) => allowed(card) && card.isCreature,
    );
    return candidates.length
      ? firstMax(candidates, (card) => this.searchValue(card))
      : super.tutorTarget(allowed, toTop, spent, rampOk);
  }

  /** Crop Rotation: Gaea's Cradle once three creatures are out, else nothing (null). */
  landWorthCropRotation(): CardDef | null {
    if (this.creatures().length < CREATURES_FOR_CRADLE) return null;
    return this.library.find((card) => card.name === GAEAS_CRADLE) ?? null;
  }

  override chooseAnyLandToFetch(
    candidates: CardDef[],
    toHand: boolean,
  ): CardDef {
    const wanted = this.landWorthCropRotation();
    if (wanted && candidates.includes(wanted)) return wanted;
    const notFetches = candidates.filter(
      (card) => card.land?.special !== 'fetch',
    );
    return super.chooseAnyLandToFetch(
      notFetches.length ? notFetches : candidates,
      toHand,
    );
  }

  // ================================================================ the win and the pod
  /** Did the loop win the game (not combat)? */
  wonWithLoop = false;
  /** The loop's creatures at the last win attempt: what the opponents may answer (winAttempt). */
  loopWinPieceNames: string[] = [];
  /** The spells we cast this turn (their names), and the turn they are of. */
  spellNamesCastThisTurn: string[] = [];
  spellNamesTurn = 0;

  override weCastSpell(card: CardDef): void {
    if (this.spellNamesTurn !== this.turn) {
      this.spellNamesTurn = this.turn;
      this.spellNamesCastThisTurn = [];
    }
    this.spellNamesCastThisTurn.push(card.name);
    super.weCastSpell(card);
  }

  /** The win needs Kinnan and the loop's creatures (removal answers them; a counterspell met those cast this turn) and
   *  their activated abilities (an ability counter). Our backup: the counterspells in hand we could pay for. */
  override winAttempt(): WinAttempt | null {
    if (!this.loopWinPieceNames.length) return null;
    const backup = this.hand.filter((card) => {
      const answer = this.answer(card);
      return (
        answer?.kind === 'counter' && this.canPay(this.answerCost(card), true)
      );
    }).length;
    const castThisTurn =
      this.spellNamesTurn === this.turn ? this.spellNamesCastThisTurn : [];
    return {
      spells: this.loopWinPieceNames.filter((name) =>
        castThisTurn.includes(name),
      ),
      perms: this.loopWinPieceNames,
      abilities: [DEADEYE_NAVIGATOR, GREAT_OAK_GUARDIAN],
      backup,
    };
  }

  /** The others' view of how close we are: the creatures on the board, and the loop's pieces (a lot when both are
   *  out, a little each), Kinnan, and Familiar. */
  override podClose(): number {
    let close = super.podClose();
    if (areLoopPiecesOut(this)) close += 0.4;
    else
      for (const name of LOOP_PIECES)
        if (this.isOnBattlefield(name)) close += 0.15;
    if (this.isOnBattlefield(KINNAN)) close += 0.1;
    return Math.min(1, close);
  }

  /** The win is tried before the planner compares plays: its look-ahead games skip it, so it would drop it whenever
   *  another play could be made. */
  override plan(options: number[], main2: boolean): number {
    const candidates = this.orderedCandidates(main2);
    const win = options.find((i) => candidates[i].score === WIN_SCORE);
    return win ?? super.plan(options, main2);
  }

  override diag(): Record<string, number | null> {
    return { loop: this.wonWithLoop ? 1 : 0 };
  }

  candidates(main2: boolean): Candidate[] {
    return buildCandidates(this, main2);
  }
}
