/**
 * Witherbloom, the Balancer's deck (cEDH, Pontus's own list, Golgari): see PLAN.md.
 *
 * Files:
 *   cards.ts       card names, values, the cards held back
 *   game.ts        this file: WitherbloomGame and its choices (what to search for, what to entomb, the win attempt)
 *   candidates.ts  everything the AI may do now, with a score each
 *   loops.ts       the win: three infinite lines of Warren Soultrader and a drain
 *
 * The rules of the cards are the engine's (engine/card-rules/). The win, combat and values come from the engine's
 * CreatureDeckGame.
 */
import {
  CORPSE_DANCE,
  ETERNAL_WITNESS,
  HOARDING_BROODLORD,
  HOLD,
  RAZAKETH,
  SAW_IN_HALF,
  SEARCH_SPELLS,
  SPROUT_SWARM,
  VALUE,
  WITHERBLOOM,
} from './cards';
import { WIN_SCORE, buildCandidates } from './candidates';
import {
  LOOP_CREATURES,
  broodlordLoop,
  drainOnBattlefield,
  lostLoopPiece,
  missingLoopPieces,
} from './loops';
import { LoopLine } from './pieces';
import { MULLIGAN } from './mulligan';
import { MulliganRule } from '../../engine/game/mulligan';
import * as C from '../../engine/cards/cards';
import { CardDef } from '../../engine/cards/cards';
import { Candidate, Permanent, WinAttempt } from '../../engine/game/game-types';
import { PROTECTIONS } from '../../engine/game/answers';
import { CreatureDeckGame } from '../../engine/game/creature-deck';
import { firstMax, firstMin } from '../../engine/util/lists';

/** How much a search wants a card the best line still needs: the first one most. */
const MISSING_PIECE_BONUS = 100;
/** How much a search wants a tutor creature (Razaketh, Hoarding Broodlord) while the line lacks two cards or a spell a
 *  creature search can't find: below any missing creature piece. */
/** How much a search wants Hoarding Broodlord when it would win as it enters: above any missing piece. */
const BROODLORD_WINS_BONUS = 150;
/** How much more a search or a missing piece is worth keeping in hand than its value says. */
const KEEP_BONUS = 100;
const TUTOR_CREATURE_BONUS: Record<string, number> = {
  [RAZAKETH]: 50,
  [HOARDING_BROODLORD]: 45,
};

export class WitherbloomGame extends CreatureDeckGame {
  override colors = ['B', 'G'];
  readonly values = VALUE;
  override readonly podComboPieces: string[] = [];

  /** Praetor's Grasp takes a loop piece we still miss from an opponent's library (Pontus 2026-12-20). */
  override opponentsCardThatWorksWithUs(
    cards: readonly CardDef[],
  ): CardDef | null {
    const missing = missingLoopPieces(this);
    return cards.find((card) => missing.includes(card.name)) ?? null;
  }

  // ================================================================ what to find
  /** How much we want this card from a search, on top of its value: a piece the best line still needs. */
  searchBonus(card: CardDef): number {
    if (
      card.name === HOARDING_BROODLORD &&
      broodlordLoop(this, { broodlordMayEnter: true })
    )
      return BROODLORD_WINS_BONUS;
    const missing = missingLoopPieces(this);
    const index = missing.indexOf(card.name);
    if (index >= 0) return MISSING_PIECE_BONUS - index;
    const needsATutor =
      missing.length >= 2 || missing.some((name) => !C.get(name).isCreature);
    return needsATutor ? (TUTOR_CREATURE_BONUS[card.name] ?? 0) : 0;
  }

  /** Tainted Pact keeps the first piece the best line still needs. */
  override keepsCardFromTaintedPact(card: CardDef): boolean {
    return this.searchBonus(card) > 0;
  }

  // ================================================================ what to discard
  /** Chrome Mox's imprint and discards: the cards held in a goldfish game first, the searches and the loop's pieces
   *  last. */
  override discardValue(card: CardDef): number {
    const keepsTheLine =
      SEARCH_SPELLS.has(card.name) ||
      card.name === CORPSE_DANCE ||
      card.name === SPROUT_SWARM ||
      this.searchBonus(card) > 0;
    if (keepsTheLine) return super.discardValue(card) + KEEP_BONUS;
    return HOLD.has(card.name) ? 0 : super.discardValue(card);
  }

  // ================================================================ what to sacrifice
  /** Razaketh, Disciple of Freyalise, Culling the Weak...: never a loop piece; the creature worth least. */
  private fodderCreature(except: Permanent | null): Permanent | null {
    const fodder = this.creatures().filter(
      (creature) =>
        creature !== except &&
        creature.land === null &&
        !LOOP_CREATURES.has(creature.card.name),
    );
    return fodder.length
      ? firstMin(fodder, (creature) => this.battlefieldValue(creature.card))
      : null;
  }

  override creatureToSacrificeFor(source: Permanent): Permanent | null {
    return this.fodderCreature(source);
  }

  override creatureToSacrificeForSpell(_spell: CardDef): Permanent | null {
    return this.fodderCreature(null);
  }

  /** How many times Razaketh searched this game. */
  razakethTutors = 0;

  private searchValue(card: CardDef): number {
    return this.battlefieldValue(card) + this.searchBonus(card);
  }

  /** Chord of Calling, Green Sun's Zenith, Finale of Devastation, Nature's Rhythm: the missing piece, else the
   *  creature worth most. */
  override cardToPutOntoBattlefieldFromLibrary(
    candidates: CardDef[],
    _source: CardDef,
  ): CardDef {
    return firstMax(candidates, (card) => this.searchValue(card));
  }

  /** Demonic Tutor, Vampiric Tutor, Beseech the Queen, Razaketh: the missing piece, if the search may find it. */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    // Broodlord's search (or any) finds Saw in Half when that starts the Broodlord loop
    const sawInHalf = this.library.find(
      (card) => card.name === SAW_IN_HALF && allowed(card),
    );
    if (
      sawInHalf &&
      !toTop &&
      !broodlordLoop(this) &&
      broodlordLoop(this, { sawMayBeFound: true })
    )
      return sawInHalf;
    const wanted = this.library.filter(
      (card) => allowed(card) && this.searchBonus(card) > 0,
    );
    return wanted.length
      ? firstMax(wanted, (card) => this.searchBonus(card))
      : super.tutorTarget(allowed, toTop, spent, rampOk);
  }

  /** Entomb and Lively Dirge: a creature for Corpse Dance to bring back and Soultrader to sacrifice (Eternal Witness
   *  gets Entomb back), else a piece of the win. */
  override cardToPutInGraveyard(candidates: CardDef[]): CardDef {
    const witness = candidates.find((card) => card.name === ETERNAL_WITNESS);
    if (witness) return witness;
    const creatures = candidates.filter((card) => card.isCreature);
    return creatures.length
      ? firstMax(creatures, (card) => -card.manaValue)
      : super.cardToPutInGraveyard(candidates);
  }

  /** Noxious Revival: the first card of the best line still missing that is in our graveyard. */
  override cardToPutOnTopFromGraveyard(): CardDef | null {
    return lostLoopPiece(this);
  }

  // ================================================================ the win and the pod
  /** Did a loop win the game (not combat)? */
  wonWithLoop = false;
  loopLine: LoopLine | null = null;
  /** The loop's pieces at the last win attempt: what the opponents may answer (winAttempt). */
  loopWinPieceNames: string[] = [];
  /** The cards the last win attempt cast during the loop (a drain or Soultrader not out before). */
  loopSpellsCastDuringWin: string[] = [];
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

  /** The win needs its pieces (removal answers them; a counterspell meets those cast this turn and the spells cast
   *  during the loop) and the first piece's ability (an ability counter). Our backup: the counterspells in hand;
   *  Veil of Summer protects it. */
  override winAttempt(): WinAttempt | null {
    if (!this.loopWinPieceNames.length) return null;
    const backup = this.hand.filter((card) => {
      const answer = this.answer(card);
      return answer?.kind === 'counter' && this.canCastAnswer(card);
    }).length;
    const castThisTurn =
      this.spellNamesTurn === this.turn ? this.spellNamesCastThisTurn : [];
    return {
      spells: this.loopWinPieceNames.filter(
        (name) =>
          castThisTurn.includes(name) ||
          this.loopSpellsCastDuringWin.includes(name),
      ),
      perms: this.loopWinPieceNames,
      abilities: this.loopWinPieceNames.slice(0, 1),
      backup,
      protect: this.protectionSpellWeCanCast(),
    };
  }

  /** Veil of Summer in hand and paid for: cast before the win, blue and black answers can't stop it. (Legolas's Quick
   *  Reflexes, Imp's Mischief and Sylvan Safekeeper shield a piece from removal: the engine's podShield.) */
  private protectionSpellWeCanCast(): string | undefined {
    return Object.keys(PROTECTIONS).find((name) =>
      this.hand.some(
        (card) =>
          card.name === name && this.canPay(this.effectiveCost(card), true),
      ),
    );
  }

  /** The others' view of how close we are: the creatures on the board, a drain out, Soultrader out, the commander. */
  override podClose(): number {
    let close = super.podClose();
    if (this.isOnBattlefield('Warren Soultrader')) close += 0.2;
    if (drainOnBattlefield(this)) close += 0.2;
    if (this.isOnBattlefield(WITHERBLOOM)) close += 0.1;
    return Math.min(1, close);
  }

  /** The win is tried before the planner compares plays: its look-ahead games skip it. */
  override plan(options: number[], main2: boolean): number {
    const candidates = this.orderedCandidates(main2);
    const win = options.find((i) => candidates[i].score === WIN_SCORE);
    return win ?? super.plan(options, main2);
  }

  override mulliganRule(): MulliganRule | null {
    return this.config.smart_mulligan ? MULLIGAN : null;
  }

  override diag(): Record<string, number | null> {
    return {
      loop: this.wonWithLoop ? 1 : 0,
      squirrels: this.loopLine === 'squirrels' ? 1 : 0,
      dance: this.loopLine === 'dance' ? 1 : 0,
      swarm: this.loopLine === 'swarm' ? 1 : 0,
      razaketh: this.loopLine === 'razaketh' ? 1 : 0,
      broodlord: this.loopLine === 'broodlord' ? 1 : 0,
      entomb: this.loopLine === 'entomb' ? 1 : 0,
      dirge: this.loopLine === 'dirge' ? 1 : 0,
      tutor: this.loopLine === 'tutor' ? 1 : 0,
      razakethTutors: this.razakethTutors,
    };
  }

  candidates(main2: boolean): Candidate[] {
    return buildCandidates(this, main2);
  }

  /** The commander on the battlefield, if it is out. */
  commanderPermanent(): Permanent | null {
    return this.findPermanent(WITHERBLOOM);
  }
}
