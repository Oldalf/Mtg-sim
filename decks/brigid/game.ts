/**
 * Brigid, Clachan's Heart's deck (cEDH, a friend's, pod-only): its choices. The win, combat, values and the planner's
 * score come from the engine's CreatureDeckGame; the rules of its cards are the engine's (engine/card-rules/
 * brigid-combo.ts, untappers.ts, mana-sources.ts, tutors-onto-battlefield.ts).
 *
 * Files: cards.ts (names, values), combo.ts (endless mana and the Ballista win), candidates.ts (what the AI may do
 * now), game.ts (this file).
 *
 * How it wins: mana creatures and rocks, Brigid cast and flipped, then an untapper makes her mana endless (combo.ts)
 * and Walking Ballista pings everyone. The tutors aim at the piece we miss (piecesWanted).
 */
import {
  BLINKED_UNTAPPERS,
  BRIGID,
  DORK_MANA,
  EMIEL,
  FINALE_OF_DEVASTATION,
  STAFF_OF_DOMINATION,
  UMBRAL_MANTLE,
  VALUE,
  WALKING_BALLISTA,
} from './cards';
import { buildCandidates } from './candidates';
import {
  COMBO_SCORE,
  ENDLESS_MANA,
  FINALE_MINIMUM_X,
  endlessManaLoop,
  loopPieceNames,
} from './combo';
import { CardDef } from '../../engine/cards/cards';
import { CreatureDeckGame } from '../../engine/game/creature-deck';
import { Candidate, Permanent, WinAttempt } from '../../engine/game/game-types';
import { PROTECTIONS } from '../../engine/game/answers';

export class BrigidGame extends CreatureDeckGame {
  override colors = ['G', 'W'];
  readonly values = VALUE;
  override readonly podComboPieces = [
    STAFF_OF_DOMINATION,
    UMBRAL_MANTLE,
    EMIEL,
    ...BLINKED_UNTAPPERS,
    WALKING_BALLISTA,
  ];

  /** Did the Ballista win the game (set by combo.ts)? */
  wonWithCombo = false;
  /** The first turn the loop stood (endless mana), or null. */
  endlessManaTurn: number | null = null;
  /** Recruitment Officer's digs in the combo this turn (combo.ts caps them), and the turn they are of. */
  officerDigs = 0;
  officerDigsTurn = 0;
  /** The spells we cast this turn (their names), and the turn they are of. */
  spellNamesCastThisTurn: string[] = [];
  spellNamesTurn = 0;

  /** Brigid goes to the command zone instead of the graveyard (rule 903.9a: our choice, always taken). */
  override toGraveyard(card: CardDef, fromLibrary = false): void {
    if (card.name === BRIGID) {
      this.putCard(card, 'command');
      this.say(card, 'goes to the command zone');
      return;
    }
    super.toGraveyard(card, fromLibrary);
  }

  override manaSourceKind(
    permanent: Permanent,
    ignoreSick = false,
    ignoreEnergybending = false,
  ): string | null {
    const dorkKind = DORK_MANA[permanent.card.name];
    if (dorkKind && (ignoreSick || !permanent.sick)) return dorkKind;
    return super.manaSourceKind(permanent, ignoreSick, ignoreEnergybending);
  }

  // ================================================================ what to fetch
  /** Is this card in our hand or on the battlefield (no need to fetch it)? */
  hasInHandOrOut(name: string): boolean {
    return (
      this.isOnBattlefield(name) || this.hand.some((card) => card.name === name)
    );
  }

  /** The cards we want fetched, most wanted first (the primer's "get the first thing you're missing"): the Ballista
   *  once the loop stands; else the missing untapper; the Ballista once an untapper is in hand or out. */
  piecesWanted(): string[] {
    if (endlessManaLoop(this)) return [WALKING_BALLISTA];
    const blinkerNames = BLINKED_UNTAPPERS.filter((name) =>
      this.hasInHandOrOut(name),
    );
    const hasEmielLoop = this.hasInHandOrOut(EMIEL) && blinkerNames.length > 0;
    const hasUntapper =
      this.hasInHandOrOut(UMBRAL_MANTLE) ||
      this.hasInHandOrOut(STAFF_OF_DOMINATION) ||
      hasEmielLoop;
    if (!hasUntapper)
      return this.hasInHandOrOut(EMIEL)
        ? BLINKED_UNTAPPERS
        : blinkerNames.length
          ? [EMIEL]
          : [UMBRAL_MANTLE, STAFF_OF_DOMINATION, EMIEL, ...BLINKED_UNTAPPERS];
    return [WALKING_BALLISTA];
  }

  /** The card we want most among these, from piecesWanted, or null. */
  wantedPiece(cards: CardDef[]): CardDef | null {
    for (const name of this.piecesWanted()) {
      if (this.hasInHandOrOut(name)) continue;
      const card = cards.find((candidate) => candidate.name === name);
      if (card) return card;
    }
    return null;
  }

  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    return (
      this.wantedPiece(this.library.filter(allowed)) ??
      super.tutorTarget(allowed, toTop, spent, rampOk)
    );
  }

  override cardToPutOntoBattlefieldFromLibrary(
    candidates: CardDef[],
    source: CardDef,
  ): CardDef {
    // only Finale of Devastation at X of 10 keeps a Ballista with no counters alive
    const canKeepBallista =
      source.name === FINALE_OF_DEVASTATION &&
      this.xOfSpellBeingCast >= FINALE_MINIMUM_X;
    const choices = canKeepBallista
      ? candidates
      : candidates.filter((card) => card.name !== WALKING_BALLISTA);
    return (
      this.wantedPiece(choices) ??
      super.cardToPutOntoBattlefieldFromLibrary(
        choices.length ? choices : candidates,
        source,
      )
    );
  }

  officerDigsThisTurn(): number {
    return this.officerDigsTurn === this.turn ? this.officerDigs : 0;
  }

  countOfficerDig(): void {
    this.officerDigs = this.officerDigsThisTurn() + 1;
    this.officerDigsTurn = this.turn;
  }

  // ================================================================ the combo's choices
  override creatureToEquip(): Permanent | null {
    return this.findPermanent(BRIGID) ?? null;
  }

  /** Untaps: Brigid first. */
  override permanentsToUntap(
    source: Permanent,
    count: number,
    allowed: (permanent: Permanent) => boolean,
  ): Permanent[] {
    const brigid = this.findPermanent(BRIGID);
    if (brigid && brigid.tapped && allowed(brigid)) return [brigid];
    return super.permanentsToUntap(source, count, allowed);
  }

  // ================================================================ the planner and the pod
  override positionValue(): number {
    let value = super.positionValue();
    const brigid = this.findPermanent(BRIGID);
    if (brigid?.transformed) value += 40;
    for (const piece of [UMBRAL_MANTLE, STAFF_OF_DOMINATION, EMIEL])
      if (this.isOnBattlefield(piece)) value += 25;
    return value;
  }

  /** How close the others think we are: a standing loop is the win; else flipped Brigid, an untapper and a board. */
  override podClose(): number {
    if (endlessManaLoop(this)) return 1;
    const brigid = this.findPermanent(BRIGID);
    let close = 0.04 * this.creatures().length;
    if (brigid?.transformed) close += 0.2;
    if (
      this.hasInHandOrOut(UMBRAL_MANTLE) ||
      this.hasInHandOrOut(STAFF_OF_DOMINATION)
    )
      close += 0.1;
    return Math.min(0.9, close);
  }

  override weCastSpell(card: CardDef): void {
    if (this.spellNamesTurn !== this.turn) {
      this.spellNamesTurn = this.turn;
      this.spellNamesCastThisTurn = [];
    }
    this.spellNamesCastThisTurn.push(card.name);
    super.weCastSpell(card);
  }

  /** The win names Brigid and the untapper's pieces (removal answers them) and Walking Ballista (a counterspell
   *  answers it when it is cast this turn); Silence or Orim's Chant in hand protects it. Our backup: the
   *  counterspells in hand we could cast against an answer. */
  override winAttempt(): WinAttempt | null {
    const pieces = loopPieceNames(this);
    if (!pieces.length) return null;
    const castThisTurn =
      this.spellNamesTurn === this.turn ? this.spellNamesCastThisTurn : [];
    const backup = this.hand.filter((card) => {
      const answer = this.answer(card);
      return (
        answer?.kind === 'counter' && this.canPay(this.answerCost(card), true)
      );
    }).length;
    const protect = Object.keys(PROTECTIONS).find((name) =>
      this.hand.some(
        (card) =>
          card.name === name && this.canPay(this.effectiveCost(card), true),
      ),
    );
    return {
      spells: [WALKING_BALLISTA, ...pieces].filter((name) =>
        castThisTurn.includes(name),
      ),
      perms: [...pieces, WALKING_BALLISTA],
      abilities: pieces,
      backup,
      protect,
    };
  }

  override podWinStopped(): void {
    this.wonWithCombo = false;
    super.podWinStopped();
  }

  override diag(): Record<string, number | null> {
    return {
      combo: this.wonWithCombo ? 1 : 0,
      endlessMana: this.endlessManaTurn,
    };
  }

  candidates(main2: boolean): Candidate[] {
    // with the loop standing the mana is endless: the pool is filled before anything is chosen
    if (!this.inRollout && endlessManaLoop(this)) {
      this.endlessManaTurn ??= this.turn;
      this.pool.G = Math.max(this.pool.G, ENDLESS_MANA);
      this.pool.W = Math.max(this.pool.W, ENDLESS_MANA);
    }
    return buildCandidates(this, main2);
  }

  /** The combo is tried before the planner compares plays: its look-ahead games skip it (it returns false there). */
  override plan(options: number[], main2: boolean): number {
    const candidates = this.orderedCandidates(main2);
    const combo = options.find((i) => candidates[i].score === COMBO_SCORE);
    return combo ?? super.plan(options, main2);
  }
}
