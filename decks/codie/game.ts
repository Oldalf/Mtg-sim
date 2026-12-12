/**
 * The "Codie" deck's AI (Codie, Vociferous Codex: five-colour spells combo, bracket 4): the rules of its cards,
 * what it does each turn, and the kill / loop solver (see PLAN.md).
 *
 * Files:
 *   cards.ts           the card names and the facts about them (values, land fetchers, backup spells)
 *   game.ts            this file: CodieGame, its state, hooks and turn steps
 *   candidates.ts      what the AI may do while it develops its mana and finds pieces
 *   spells.ts          what the spells do when they resolve, land fetching and tutoring
 *   solver.ts          the kill search: tries moves on copies of the game until a finisher kills
 *   solver-actions.ts  the moves of the solver (rituals, tutors, Reiterate loops, Flashback, Vault, Ad Nauseam)
 *   finishers.ts       the kill itself: the cheapest X spell with copies, and whether a counterspell backs it up
 *
 * Win: all three opponents dead (40 life each) with an X spell: Exsanguinate, Crackle with Power or Torment of
 * Hailfire, possibly copied (Reiterate, Return the Favor). The AI develops its mana and finds pieces; the solver
 * (findKillLine()) looks for a line that kills this turn from the current hand, board and mana, and counts the win
 * with backup when a counterspell / protection spell is still castable afterwards.
 * Loops: Reiterate (buyback) on a spell that makes more than it costs to copy (Jeska's Will, Mana Geyser,
 * Brass's Bounty) is not played out: the solver recognises it and adds a big pile of that mana ("bottomless").
 * Codie cannot cast permanent spells; it taps for five mana for four, and its trigger casts the found card free
 * (the engine's search and free cast: spell-copies.ts).
 */
import { TREASURE } from '../../engine/cards/tokens';
import {
  castCardWithoutPaying,
  exileUntilInstantOrSorceryCheaperThan,
} from '../../engine/game/spell-copies';
import {
  AD_NAUSEAM,
  BACKUP,
  BRASS_BOUNTY,
  CODIE,
  DEMONIC_TUTOR,
  EXSANGUINATE,
  FINISHERS,
  MANA_GEYSER,
  HOLD,
  MANA_SPELLS,
  REITERATE,
  TEFERIS_PROTECTION,
  TORMENT_OF_HAILFIRE,
  VALUE,
  JESKAS_WILL,
  PROFANE_TUTOR,
} from './cards';
import { buildCandidates, buildPlayableExileCandidates } from './candidates';
import {
  chooseCodieLand,
  chooseTutorTarget,
  coloursWeAreShortOf,
} from './spells';
import { CodieKillStep, findKillLine } from './solver';
import { castFinisher } from './finishers';
import {
  beginReiterateLoop,
  chooseVaultWindow,
  manaPerLoopCopy,
  orderVaultWindow,
} from './solver-actions';
import * as C from '../../engine/cards/cards';
import { CardDef, Cost } from '../../engine/cards/cards';
import {
  Candidate,
  KillSearcher,
  KillStep,
  WinAttempt,
} from '../../engine/game/game-types';
import { Game } from '../../engine/game/game';
import { PROTECTIONS } from '../../engine/game/answers';
import { TurnStep } from '../../engine/game/game-core';
import { MulliganRule } from '../../engine/game/mulligan';
import { MULLIGAN } from './mulligan';

export class CodieGame extends Game<CodieGame> {
  override mulliganRule(): MulliganRule | null {
    return this.config.smart_mulligan ? MULLIGAN : null;
  }
  override colors = ['W', 'U', 'B', 'R', 'G'];
  commanderCasts = 0;
  loopUsed: string | null = null; // the loop the solver used on the way to the kill
  winLine: string[] = []; // the kill line (for the trace)
  lines = 0; // solver calls (for the stats)
  digAll = false; // a Jeska's Will loop with Codie out: every copy also exiles three cards we may play, so the whole library is within reach
  knownTop = 0; // cards on top of the library the player knows (a tutor to the top, Lim-Dul's Vault): a draw spell may then be used in the kill search
  libraryInHand = false; // Ad Nauseam + Teferi's Protection drew the library
  nextTurn = false; // this copy is the next turn of a solver line
  nextTurnKillFound = false; // the kill the solver found is on the next turn
  codieArmed = 0; // Codie activations whose free-spell trigger is waiting for the next spell this turn
  seenBy7 = new Set<string>(); // cards that were in hand at some point up to turn 7 (for --diag)
  mana7 = 0;
  lands7 = 0;

  override clone(): this {
    const copy = super.clone();
    return copy;
  }
  /** Mana Drain (flat option, a goldfish game's stand-in for countering an opponent's spell) adds its mana at the
   *  start of the first main phase, where the real card does. In a pod the card counters for real (its engine rule). */
  override onEnterStep(step: TurnStep): void {
    if (
      step !== 'main1' ||
      !this.config.mana_drain_flat ||
      this.turn < 2 ||
      this.isPodGame()
    )
      return;
    const card = this.cardInHand('Mana Drain');
    if (!card) return;
    this.takeCardWePlay(card);
    this.putCard(card, 'graveyard');
    this.pool.C += 2 + Math.floor(this.rng.random() * 4);
  }
  override startTurn(): void {
    super.startTurn();
    const decayPerTurn = this.config.opp_decay as number;
    if (decayPerTurn > 0)
      for (let i = 0; i < this.life.length; i++)
        this.life[i] = Math.min(
          this.life[i],
          Math.max(
            10,
            (this.config.opp_life as number) - decayPerTurn * (this.turn - 1),
          ),
        );
  }
  /** Torment of Hailfire: how many times each opponent pays (sacrifice / discard) before losing life. */
  tormentPayments(): number {
    return this.config.opp_payments_decay
      ? Math.max(1, 7 - (this.turn - 1))
      : (this.config.opp_payments as number);
  }
  override diag(): Record<string, number | null> {
    const had = (names: string[]) =>
      names.some((name) => this.seenBy7.has(name)) ? 1 : 0;
    return {
      loop: this.loopUsed ? 1 : 0,
      died: this.died ? 1 : 0,
      reit7: had([REITERATE]),
      loopPiece7: had([JESKAS_WILL, MANA_GEYSER, BRASS_BOUNTY]),
      fin7: had(FINISHERS),
      tutor7: had([DEMONIC_TUTOR, 'Vampiric Tutor', 'Personal Tutor']),
      mana7: this.mana7,
      lands7: this.lands7,
      all3:
        had([REITERATE]) &&
        had([JESKAS_WILL, MANA_GEYSER, BRASS_BOUNTY]) &&
        had(FINISHERS)
          ? 1
          : 0,
    };
  }

  // ================================================================ rules of the cards
  /** The cards we may play: the hand, then the playable exile's cards in our exile (Jeska's Will's). */
  cardsWePlay(): CardDef[] {
    if (!this.playableExile.length) return this.hand;
    return [
      ...this.hand,
      ...this.entriesPlayableFromExile()
        .map((entry) => entry.card)
        .filter((card) => this.exile.includes(card)),
    ];
  }
  /** Do we hold a card of this name to play: in hand, or on the playable exile (Jeska's Will's cards)? */
  inHand(name: string): boolean {
    return this.cardInHand(name) !== undefined;
  }
  /** A card of this name we may play: from hand, else from the playable exile. The engine's casts take it from
   *  either; a spell the solver spends itself is taken with takeCardWePlay. */
  cardInHand(name: string): CardDef | undefined {
    return (
      this.hand.find((card) => card.name === name) ??
      this.entriesPlayableFromExile().find(
        (entry) => entry.card.name === name && this.exile.includes(entry.card),
      )?.card
    );
  }
  /** Takes a card found by cardInHand out of its zone: the hand, or our exile (its playable exile entry used). */
  takeCardWePlay(card: CardDef): void {
    if (this.takeCardIfThere(card, 'hand')) return;
    const entry = this.entriesPlayableFromExile().find(
      (playable) => playable.card === card,
    );
    if (!entry) return;
    this.removePlayableExileEntry(entry);
    this.takeCard(card, 'exile');
  }
  override commanderCost(_card: CardDef, cost: Cost): Cost {
    return cost.withGeneric(cost.generic + 2 * this.commanderCasts);
  }
  override onCommanderCast(_card: CardDef): void {
    this.commanderCasts += 1;
  }
  /** Generic costs: tap colourless, then green and white lands first; keep red (Reiterate), black (the finishers) and blue (counters). */
  override rankAdjust(short: string, kind: string, rank: number): number {
    if (short !== 'N') return rank;
    const order: Record<string, number> = {
      C: 2,
      G: 3,
      W: 3.2,
      U: 3.4,
      R: 4.2,
      B: 4.4,
    };
    const base = order[kind];
    if (base === undefined) return rank;
    if (!this.keepColours().has(kind)) return base;
    // a colour we still need: tap the one we have the most sources of first (keep the single Plains, spend the Mountains)
    const sourceCount = this.battlefield.filter(
      (permanent) =>
        !permanent.tapped &&
        permanent.land !== null &&
        this.manaSourceKind(permanent) === kind,
    ).length;
    return 6 + 1 / Math.max(1, sourceCount);
  }
  /** Colours the cards in hand still need (so generic costs are paid with the other colours). */
  keepColours(): Set<string> {
    const colours = new Set<string>(['R']);
    for (const card of this.hand) {
      const name = card.name;
      if (
        name === EXSANGUINATE ||
        name === TORMENT_OF_HAILFIRE ||
        name === DEMONIC_TUTOR ||
        name === 'Vampiric Tutor' ||
        name === 'Dark Ritual' ||
        name === AD_NAUSEAM
      )
        colours.add('B');
      if (name === AD_NAUSEAM) colours.add('W'); // Ad Nauseam comes with Teferi's Protection ({2}{W})
      const backup = BACKUP[name];
      if (backup)
        for (const colour of backup[0].match(/[WUBRG]/g) ?? [])
          colours.add(colour);
      if (name === TEFERIS_PROTECTION) colours.add('W');
    }
    return colours;
  }
  override ritualCandidates(_cands: Candidate[]): Candidate[] {
    return [];
  }

  // ================================================================ spells
  /** Free copies (Mizzix's Mastery): only the mana spells and Demonic Tutor; a free Windfall would throw the hand
   *  away, and a free X spell has X = 0. */
  override wantsToCastCopy(card: CardDef): boolean {
    return MANA_SPELLS.includes(card.name) || card.name === DEMONIC_TUTOR;
  }
  override tutorTarget(allowed: (card: CardDef) => boolean): CardDef | null {
    return chooseTutorTarget(this, allowed);
  }
  /** Manamorphose: the two colours we are short of (red and black when we have them all). */
  override manaColoursToAdd(_count: number): string[] {
    const colours = coloursWeAreShortOf(this);
    return [colours[0] ?? 'R', colours[1] ?? colours[0] ?? 'B'];
  }
  /** Valakut Awakening: lands and the cards we would not develop with go to the bottom; the held cards stay. */
  override handCardsToRedraw(spell: CardDef): CardDef[] {
    return this.hand.filter(
      (card) =>
        card !== spell &&
        (HOLD.has(card.name)
          ? false
          : card.land !== null || this.developmentValue(card) < 45),
    );
  }
  /** Ad Nauseam: reveal while life stays at the floor or above (with Teferi's Protection, the whole library). */
  override keepsRevealingForAdNauseam(card: CardDef): boolean {
    return this.myLife - card.manaValue >= (this.config.ad_floor as number);
  }
  override limDulsVaultWindow(): number {
    return chooseVaultWindow(this);
  }
  /** The best cards for a kill on top; the player then knows them (the kill search may use a draw spell). */
  override orderForTopOfLibrary(cards: CardDef[]): CardDef[] {
    this.knownTop = cards.length;
    return orderVaultWindow(this, cards);
  }
  override chooseLandToFetch(candidates: CardDef[], toHand: boolean): CardDef {
    return chooseCodieLand(this, candidates, toHand);
  }
  isStillAlive(): boolean {
    return !this.died;
  }
  override castPerm(card: CardDef, fromCommand = false): boolean {
    if (!fromCommand && card.name !== CODIE) return false; // Codie: no permanent spells (the Spirit Guides are only ever exiled)
    return super.castPerm(card, fromCommand);
  }
  override loseLife(amount: number): void {
    this.myLife -= amount;
    if (this.myLife <= 0 && !this.died) {
      this.died = true;
      this.say('we die');
    }
  }

  // ================================================================ what to do
  developmentValue(card: CardDef): number {
    return VALUE[card.name] ?? 20;
  }
  override cardValue(card: CardDef): number {
    if (card.land !== null) {
      const manaAndLands = this.manaSources() + this.countLandsHand();
      return manaAndLands <= 4
        ? 90
        : manaAndLands <= 7
          ? 70
          : manaAndLands <= 10
            ? 45
            : 20;
    }
    if (card.name === REITERATE) return 95;
    if (FINISHERS.includes(card.name)) return 80;
    if ([JESKAS_WILL, MANA_GEYSER, BRASS_BOUNTY].includes(card.name)) return 75;
    if (
      MANA_SPELLS.includes(card.name) ||
      card.name === 'Silence' ||
      card.name === "Orim's Chant"
    )
      return 60;
    if (HOLD.has(card.name)) return 50;
    return this.developmentValue(card);
  }
  /** Ad Nauseam is an instant: the AI casts it at the end of the turn (really the opponents' end step) with the mana it did not use,
   *  while life is high and the library big. No hand-size discard follows, so the whole pile is ours next turn. */
  override endTurn(): void {
    super.endTurn();
    const card = this.cardInHand(AD_NAUSEAM);
    if (
      card &&
      this.config.ad_end_step &&
      this.myLife >= 33 &&
      this.library.length > 30 &&
      this.canPay(this.effectiveCost(card), true)
    )
      this.castInstantOrSorcery(card);
  }
  override playLand(): void {
    // Glacial Chasm and Maze of Ith are never played (no mana, and Chasm sacrifices a land)
    const parked = this.hand.filter(
      (card) => card.name === 'Glacial Chasm' || card.name === 'Maze of Ith',
    );
    for (const parkedLand of parked) this.takeCardIfThere(parkedLand, 'hand');
    super.playLand();
    this.putCards(parked, 'hand');
  }
  override landBias(card: CardDef): number {
    if (card.name === 'Vesuva') return -2;
    if (card.name === 'Volatile Fault') return -3;
    return 0;
  }
  candidates(_main2: boolean): Candidate[] {
    return buildCandidates(this, _main2);
  }
  /** The cards Jeska's Will exiles, played as the hand's cards are. */
  override playableExileCandidates(): Candidate[] {
    return buildPlayableExileCandidates(this);
  }

  // ================================================================ the planner's score
  override positionValue(): number {
    if (this.died) return -5000;
    let value = 0;
    value += 22 * Math.min(14, this.manaSources());
    value +=
      0.5 *
      this.cardsWePlay().reduce(
        (total, card) => total + this.cardValue(card),
        0,
      );
    if (this.isOnBattlefield(CODIE)) value += 40;
    if (this.inHand(REITERATE)) value += 30;
    for (const name of [JESKAS_WILL, MANA_GEYSER, BRASS_BOUNTY])
      if (this.inHand(name)) value += 15;
    if (FINISHERS.some((name) => this.inHand(name))) value += 20;
    value +=
      3 *
      this.landsOnBattlefield().filter((permanent) => !permanent.tapped).length;
    return value;
  }

  // ================================================================ the kill solver
  override checkKill(): number {
    if (this.turn <= 7) {
      for (const card of this.hand) this.seenBy7.add(card.name);
      if (this.turn === 7) {
        this.mana7 = this.manaSources();
        this.lands7 = this.landsOnBattlefield().length;
      }
    }
    if (this.died) return 2;
    const was = this.unprotectedKillTurn;
    const result = super.checkKill();
    if (
      was === null &&
      this.unprotectedKillTurn !== null &&
      this.nextTurnKillFound
    ) {
      this.unprotectedKillTurn = this.turn + 1;
      if (this.protectedKillTurn !== null)
        this.protectedKillTurn = this.turn + 1;
    }
    return result;
  }
  override play(): [number | null, number | null] {
    const [anyKillTurn, protectedKillTurn] = super.play();
    return [
      this.died ? null : anyKillTurn,
      this.died ? null : protectedKillTurn,
    ];
  }
  buildKillSearchState(nextTurn = false): CodieGame {
    return nextTurn ? this.copyAtNextTurn() : this.copyForSearch();
  }
  killSearchStateKey(): string {
    const hand = this.cardsWePlay()
      .map((card) => card.name)
      .sort()
      .join(',');
    const open = this.battlefield.filter(
      (permanent) => !permanent.tapped && this.manaSourceKind(permanent),
    ).length;
    return `${hand}|${open}|${this.landsOnBattlefield().length}|${JSON.stringify(this.pool)}|${this.battlefield.filter((permanent) => permanent.card === TREASURE).length}`;
  }
  /** A kill is conceivable at all: a finisher, a tutor or Ad Nauseam is in hand. */
  override killReachable(_state: CodieGame): boolean {
    const hasCard = (name: string) => this.inHand(name);
    return (
      FINISHERS.some(hasCard) ||
      hasCard(DEMONIC_TUTOR) ||
      hasCard(AD_NAUSEAM) ||
      hasCard('Vampiric Tutor') ||
      hasCard('Personal Tutor') ||
      hasCard('Bring to Light')
    );
  }
  killSearch(): KillSearcher<CodieGame> {
    const killSearcher: KillSearcher<CodieGame> = {
      lastLine: null,
      lastLineProbability: null,
      bestMiss: null,
      minChance: 1,
      search: (game: CodieGame) => {
        this.lines += 1;
        const line = findKillLine(game);
        if (!line) return 0;
        killSearcher.lastLine = line.steps;
        this.winLine = line.steps.map((step) => step.text);
        this.nextTurnKillFound = !!line.nextTurn;
        if (line.steps.some((step) => step.text.startsWith('loop')))
          this.loopUsed = 'loop';
        return line.backup ? 2 : 1;
      },
    };
    return killSearcher;
  }
  // ---------------------------------------------------------------- kill lines played for real
  /** The solver's moves are done again in the real game (each one was done on a copy of it); the finisher is cast. */
  override playsKillLines(): boolean {
    return true;
  }
  override playKillStep(step: KillStep): string | null {
    const codieStep = step as CodieKillStep;
    if (codieStep.kind === 'finisher') return castFinisher(this, codieStep);
    this.say(`> ${step.text}`);
    return codieStep.play!(this) ? null : `could not ${step.text}`;
  }
  /** A pod: the finisher the kill line casts can be countered. The backup is what we can still cast after the line
   *  (a counterspell, or a protection spell that stops the answers: Silence, Orim's Chant, Autumn's Veil). */
  override winAttempt(): WinAttempt | null {
    const finisher = FINISHERS.find((name) =>
      this.lastKillLine.some((step) => step.startsWith(`cast ${name} `)),
    );
    if (!finisher) return null;
    const afterTheLine = this.killLineCopy ?? this;
    const hasCounterBackup = afterTheLine
      .cardsWePlay()
      .some(
        (card) =>
          afterTheLine.answer(card)?.kind === 'counter' &&
          afterTheLine.canPay(afterTheLine.answerCost(card), true),
      );
    const protect = Object.keys(PROTECTIONS).find(
      (name) =>
        afterTheLine.inHand(name) &&
        afterTheLine.canPay(Cost.parse(PROTECTIONS[name].cost), true),
    );
    return {
      spells: [finisher],
      perms: [],
      backup: hasCounterBackup ? 1 : 0,
      protect,
    };
  }
  searchedStates = new Set<string>();
  searchedNodeCount = 0;
  searchNodeLimit = 0;
  /** Mana we could pay right now (the pool and every untapped source). */
  availMana(): number {
    let mana =
      this.pool.U +
      this.pool.B +
      this.pool.C +
      this.pool.W +
      this.pool.R +
      this.pool.G;
    for (const permanent of this.battlefield) {
      if (permanent.tapped) continue;
      if (this.manaSourceKind(permanent)) mana += 1;
    }
    return mana;
  }
  /** Codie's trigger: when we next cast a spell, the engine exiles cards from the top until an instant or sorcery
   *  with lesser mana value, cast free (each waiting trigger finds its own). A mana spell found with Reiterate in hand
   *  starts the loop (the deck's planning). */
  override castTriggers(
    card: CardDef,
    _fromGraveyard: boolean,
    _trig: Record<string, unknown>,
  ): void {
    // every trigger waiting is for this spell, not for the free spells they cast
    const waitingTriggers = this.codieArmed;
    this.codieArmed = 0;
    for (let i = 0; i < waitingTriggers; i++) {
      const found = exileUntilInstantOrSorceryCheaperThan(this, card.manaValue);
      if (found) {
        const first = Cost.parse('{1}{R}{R}').plus(new Cost(3));
        if (
          [JESKAS_WILL, MANA_GEYSER, BRASS_BOUNTY].includes(found.name) &&
          this.inHand(REITERATE) &&
          manaPerLoopCopy(this, found.name)[0] >= 7 &&
          this.canPay(first, true)
        ) {
          this.say('Codie: free', found);
          this.say(
            `LOOP: free ${found.name} + Reiterate (buyback) -> bottomless`,
          );
          this.loopUsed = found.name;
          beginReiterateLoop(this, found.name, found, false, first);
          // every copy of it leaves the graveyard, one comes back at the end
          while (this.takeCardIfThere(found, 'graveyard')) continue;
          this.putCard(found, 'graveyard');
          continue;
        }
        castCardWithoutPaying(this, found, CODIE);
      }
    }
  }
}
