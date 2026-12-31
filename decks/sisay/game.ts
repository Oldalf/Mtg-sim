/**
 * Sisay, Weatherlight Captain's deck (cEDH, Pontus's own): see PLAN.md.
 *
 * Files:
 *   cards.ts        card names, values, the cards held back
 *   fetch-order.ts  what Sisay fetches first (plain data; the setting fetch_order picks the list)
 *   game.ts         this file: SisayGame, its choices (which legend, which tutor target, which colours)
 *   candidates.ts   everything the AI may do now, with a score each
 *   loops.ts        the win: endless mana, then endless untaps of Mount Doom, or the Deadpool draw-out
 *   mulligan.ts     which hands to keep (plain data)
 *
 * The rules of the cards are the engine's: Sisay's ability and the tutors in engine/card-rules/tutors-onto-battlefield.ts,
 * the mana in engine/card-rules/mana-sources.ts, the untaps and Mount Doom in engine/card-rules/untappers.ts. Sisay is
 * activated at the end of the opponents' turns (opponents_end_step), with the mana left from our turn: what she fetches
 * is ready on our turn.
 *
 * The two numbers of a game: the turn it is won (the loops, or combat), and the turn it is won protected: Teferi,
 * Time Raveler out, or a counterspell we could cast at that moment (free, or paid with the mana left).
 */
import {
  CHATTERFANG,
  COMBO_PIECES,
  COUNTERSPELLS,
  FIERCE_GUARDIANSHIP,
  FORCE_OF_WILL,
  LILIANA,
  MENTAL_MISSTEP,
  PACT_OF_NEGATION,
  SISAY,
  VALUE,
  WARREN_SOULTRADER,
} from './cards';
import {
  ComboLine,
  lineSetupValue,
  nextPieceToFind,
} from '../../engine/game/combo-line';
import { MULLIGAN } from './mulligan';
import { MulliganRule } from '../../engine/game/mulligan';
import { coloursOf } from '../../engine/cards/cards';
import {
  FETCH_ORDERS,
  FetchStep,
  GAEAS_CRADLE,
  KINNAN,
  MOUNT_DOOM,
} from './fetch-order';

const SAMUT = "Samut, Hazoret's Champion";
import {
  LOOP_SCORE,
  buildCandidates,
  castWanShiTongInResponseToSearch,
  buildEndStepCandidates,
} from './candidates';
import { mayHaveLoop } from './loops';
import type { Round } from './loops/find-round';
import { doesChatterfangStartTheTreasures } from './loops/treasures';
import { CardDef, Cost } from '../../engine/cards/cards';
import { rulesOf } from '../../engine/card-rules/card-rules';
import { Candidate, Permanent, WinAttempt } from '../../engine/game/game-types';
import { CreatureDeckGame } from '../../engine/game/creature-deck';
import { abilityNamed } from '../../engine/game/activated-abilities';
import { firstMax, firstMin } from '../../engine/util/lists';
import { DEADPOOL } from '../../engine/card-rules/copies';
import { IORETH } from '../../engine/card-rules/untappers';

/** Pontus's Soultrader line (the new list): Warren Soultrader and a creature to spare, then one search by Sisay for
 *  Chatterfang. Each creature sacrificed is then a Treasure and a Squirrel, the Treasures pay the search for Liliana,
 *  and from there they are endless (loops.ts). Soultrader is not legendary, so Sisay can't fetch him: the tutors do,
 *  and he is wanted out early. The planner's score adds 80 for him out and 70 for a creature he can sacrifice too. */
const SOULTRADER_LINE: ComboLine = {
  name: 'Soultrader',
  pieces: [
    { name: WARREN_SOULTRADER, valueOut: 80 },
    {
      name: 'a creature to sacrifice',
      isPiece: (card) =>
        card.isCreature &&
        card.name !== WARREN_SOULTRADER &&
        card.name !== SISAY,
      valueOut: 70,
    },
    { name: CHATTERFANG, valueOut: 0 },
    { name: LILIANA, valueOut: 0 },
  ],
};
/** A tutor looks for Soultrader once we have this many mana sources: before that, mana comes first. */
const MANA_SOURCES_BEFORE_SOULTRADER = 3;

/** Sisay's ability costs WUBRG. */
const SISAY_SEARCH_MANA = 5;
/** With 5 power she finds every legend that matters (mana value 4 or less): more power adds nothing. */
const MOST_USEFUL_SISAY_POWER = 5;
/** What the planner's score adds for each point of Sisay's power above her own 2. */
const SISAY_POWER_VALUE = 40;

export class SisayGame extends CreatureDeckGame {
  override colors = ['W', 'U', 'B', 'R', 'G'];
  readonly values = VALUE;
  override readonly podComboPieces = [...COMBO_PIECES];

  /** A discard (The Queen of Dale's recruit, Gran-Gran's loot) keeps the pieces of the win, and the counterspells:
   *  worthless to a goldfish, but the second number is the win while holding one. */
  override discardValue(card: CardDef): number {
    if (COMBO_PIECES.has(card.name)) return 90;
    return COUNTERSPELLS.includes(card.name) ? 70 : this.cardValue(card);
  }

  sisay(): Permanent | null {
    return this.findPermanent(SISAY) ?? null;
  }

  /** Can Sisay's search find a legend now (her power is high enough), mana aside? */
  sisayCanSearch(): boolean {
    const sisay = this.sisay();
    return (
      !!sisay && !!abilityNamed(sisay, 'search')?.canActivate?.(this, sisay, [])
    );
  }

  /** Would casting this card raise Sisay's power far enough to find a legend she can't find now (a legend of a new
   *  colour: The Cabbage Merchant and Teferi in Pontus's game 3)? */
  doesRaiseSisaysReach(card: CardDef): boolean {
    const sisay = this.sisay();
    if (!sisay || !card.types.has('legendary') || card.isInstantOrSorcery)
      return false;
    const coloursOut = new Set(
      this.battlefield
        .filter(
          (permanent) =>
            permanent !== sisay && permanent.card.types.has('legendary'),
        )
        .flatMap((permanent) => coloursOf(permanent.card)),
    );
    const powerNow = this.power(sisay);
    const powerAfter =
      powerNow +
      coloursOf(card).filter((colour) => !coloursOut.has(colour)).length;
    return this.library.some(
      (wanted) =>
        wanted.types.has('legendary') &&
        wanted.name in VALUE &&
        wanted.manaValue >= powerNow &&
        wanted.manaValue < powerAfter,
    );
  }

  // ================================================================ the two numbers
  /** Did a loop win the game (Mount Doom or the Deadpool draw-out, not combat)? */
  wonWithLoop = false;
  /** Did the Deadpool draw-out win it (loops.ts)? */
  wonWithDrawOut = false;

  /** An opponent with no library left (the Deadpool draw-out) is out as well as a dead one. */
  override hasWon(): boolean {
    if (super.hasWon()) return true;
    const opponentsOut = this.life.filter(
      (lifeLeft, i) => lifeLeft <= 0 || this.opponentLibrarySizes[i] <= 0,
    ).length;
    return opponentsOut >= (this.config.win_dead as number);
  }

  override checkKill(): number {
    const wasWon = this.unprotectedKillTurn !== null;
    const result = super.checkKill();
    if (!wasWon && this.unprotectedKillTurn !== null && this.isWinProtected())
      this.protectedKillTurn = this.turn;
    return result;
  }

  override play(): [number | null, number | null] {
    super.play();
    return [
      this.died ? null : this.unprotectedKillTurn,
      this.died ? null : this.protectedKillTurn,
    ];
  }

  /** The turn of the last combo, and whether the opponents were locked out as it started (the first time that turn:
   *  the loops are gone for again whenever the board changes). */
  comboTurn = 0;
  wereOpponentsLockedOutAsTheComboStarted = false;

  noteIfTheOpponentsAreLockedOut(): void {
    if (this.comboTurn === this.turn) return;
    this.comboTurn = this.turn;
    this.wereOpponentsLockedOutAsTheComboStarted =
      super.areOpponentsLockedOutOfSpells();
  }

  /** In a combo only a Teferi that was out as it started counts: one Sisay fetches in the middle of it comes too late,
   *  the opponents respond before. */
  override areOpponentsLockedOutOfSpells(): boolean {
    return this.comboTurn === this.turn
      ? this.wereOpponentsLockedOutAsTheComboStarted
      : super.areOpponentsLockedOutOfSpells();
  }

  /** Teferi, Time Raveler stops the opponents responding; else a counterspell answers their response. */
  isWinProtected(): boolean {
    return (
      this.areOpponentsLockedOutOfSpells() ||
      this.counterspellWeCouldCast() !== null
    );
  }

  /** A counterspell in hand we could cast now, or null: Force of Will (exiling another blue card), Pact of Negation,
   *  Fierce Guardianship (Sisay out), Mental Misstep (2 life) for free; the others with the mana we have left. */
  counterspellWeCouldCast(): CardDef | null {
    const isFreeNow = (card: CardDef): boolean => {
      if (card.name === PACT_OF_NEGATION) return true;
      if (card.name === FIERCE_GUARDIANSHIP) return this.sisay() !== null;
      if (card.name === MENTAL_MISSTEP) return this.myLife > 2;
      if (card.name === FORCE_OF_WILL)
        return this.hand.some(
          (other) => other !== card && coloursOf(other).includes('U'),
        );
      return false;
    };
    return (
      this.hand.find(
        (card) =>
          COUNTERSPELLS.includes(card.name) &&
          (isFreeNow(card) || this.canPay(this.effectiveCost(card), true)),
      ) ?? null
    );
  }

  override diag(): Record<string, number | null> {
    return {
      loop: this.wonWithLoop ? 1 : 0,
      drawOut: this.wonWithDrawOut ? 1 : 0,
      counters: this.madeEndlessCounters ? 1 : 0,
    };
  }

  override mulliganRule(): MulliganRule | null {
    return this.config.smart_mulligan ? MULLIGAN : null;
  }

  // ================================================================ the loops (loops.ts)
  /** While a loop round is played: the pieces whose mana no cost may use (an untapper tapped for mana breaks it). */
  loopPieceNames: string[] = [];
  /** A loop move taps a source for its own mana (loops.ts): in a loop Selvala taps only then. */
  isTappingForLoopMove = false;
  /** While a blink of the loop is played: what the creature that enters untaps (Derevi), or null. */
  plannedUntap: string | null = null;
  /** The rounds found by position (loops.ts), so each position is searched once. The planner's copies share it on
   *  purpose (clone copies arrays, not a Map): they look at the same positions. */
  roundsFound = new Map<string, Round | null>();
  /** The turn and battlefield the loops were last played on (loops.ts plays them once per board). */
  boardLoopsWerePlayedOn: string | null = null;

  /** The interactive goldfish (C4, engine/game/goldfish-answers.ts): the win needs the loop's creatures (instant
   *  removal answers them; Mount Doom is a land, out of reach), those of them cast this turn (a counterspell could
   *  have met them; one fetched by Sisay was never a spell), and the activations of every piece (Stifle, Tishana's
   *  Tidebinder). Our backup: the counterspells in hand we could cast against an answer. */
  override winAttempt(): WinAttempt | null {
    return this.declaredWinWithPiecesCastThisTurn();
  }
  /** While Katilda's counter rounds are looked for: her 'counters' is a loop ability (loops.ts). */
  isLookingForCounters = false;
  /** Did the loops make endless +1/+1 counters this game (Katilda: the combat win)? */
  madeEndlessCounters = false;
  /** While the Deadpool draw-out is played: Deadpool exchanges text boxes with Sisay as he enters. */
  isDeadpoolExchangingWithSisay = false;
  /** While the draw-out fetches its pieces: the legend Sisay fetches, or null for the fetch order. */
  legendToFetch: string | null = null;

  /** While loops.ts adds untappers: the creature Deadpool exchanges text boxes with (Badgermole Cub, Ioreth), or
   *  null. */
  textBoxForDeadpool: string | null = null;

  override creatureToExchangeTextBoxWith(
    deadpool: Permanent,
  ): Permanent | null {
    if (this.textBoxForDeadpool) {
      const other = this.findPermanent(this.textBoxForDeadpool);
      return other && other !== deadpool ? other : null;
    }
    if (!this.isDeadpoolExchangingWithSisay) return null;
    const sisay = this.sisay();
    return sisay && sisay !== deadpool ? sisay : null;
  }

  /** Earthbend makes Mount Doom a creature when it can (a legendary creature: Ioreth's second untap reaches it). */
  override landToEarthbend(): Permanent | null {
    const mountDoom = this.findPermanent(MOUNT_DOOM);
    if (mountDoom && !mountDoom.isCreature) return mountDoom;
    return super.landToEarthbend();
  }

  /** The Cauldron exiles Ioreth first (her untaps for every creature with a +1/+1 counter). */
  override creatureCardToExileWithCauldron(): CardDef | null {
    return (
      this.graveyard.find((card) => card.name === IORETH) ??
      super.creatureCardToExileWithCauldron()
    );
  }

  /** A goldfish game counts the cards the opponents draw (Deadpool's sacrifice) in their library sizes: one with
   *  none left is out. In a pod the table deals the cards. */
  override eachOpponentDraws(count: number): void {
    if (this.inArena()) return super.eachOpponentDraws(count);
    for (let i = 0; i < this.opponentLibrarySizes.length; i++)
      if (this.isOpponentAlive(i))
        this.opponentLibrarySizes[i] = Math.max(
          0,
          this.opponentLibrarySizes[i] - count,
        );
  }

  /** Sisay goes to the command zone instead of the graveyard (rule 903.9a: our choice, always taken). */
  override toGraveyard(card: CardDef, fromLibrary = false): void {
    if (card.name === SISAY) {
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
    if (
      this.loopPieceNames.length &&
      this.loopPieceNames.includes(permanent.card.name)
    )
      return null;
    // in a loop Selvala's mana is the mana rounds' (her {G} kept for her next activation), not a payment's
    if (
      this.loopPieceNames.length &&
      !this.isTappingForLoopMove &&
      rulesOf(permanent.card)?.manaAbilityCostsGreen
    )
      return null;
    return super.manaSourceKind(permanent, ignoreSick, ignoreEnergybending);
  }

  /** In a loop one {G} of the pool stays for Selvala's next activation (her mana ability costs {G}): payments are
   *  made around it. */
  override short(
    cost: Cost,
    isInstantOrSorcery: boolean,
    mutate = false,
  ): string | null {
    const keepsGreen =
      this.loopPieceNames.length > 0 &&
      this.pool.G > 0 &&
      this.battlefield.some(
        (permanent) => rulesOf(permanent.card)?.manaAbilityCostsGreen,
      );
    if (!keepsGreen) return super.short(cost, isInstantOrSorcery, mutate);
    this.pool.G -= 1;
    try {
      return super.short(cost, isInstantOrSorcery, mutate);
    } finally {
      this.pool.G += 1;
    }
  }

  /** In a loop the mana is for anything (Sisay's WUBRG, Mount Doom's {B}{R}): the colours the pool has least of. */
  override manaColoursToAdd(count: number): string[] {
    if (!this.loopPieceNames.length) return super.manaColoursToAdd(count);
    const inPool: Record<string, number> = { ...this.pool };
    const colours: string[] = [];
    for (let i = 0; i < count; i++) {
      const colour = firstMin(this.colors, (option) => inPool[option]);
      inPool[colour] += 1;
      colours.push(colour);
    }
    return colours;
  }

  override permanentsToUntap(
    source: Permanent,
    count: number,
    allowed: (permanent: Permanent) => boolean,
  ): Permanent[] {
    const planned = this.plannedUntap && this.findPermanent(this.plannedUntap);
    if (planned && allowed(planned)) {
      this.plannedUntap = null; // used (loops.ts checks it was)
      return [planned];
    }
    return super.permanentsToUntap(source, count, allowed);
  }

  // ================================================================ what to fetch
  /** The fetch order the setting picks. */
  fetchOrder(): FetchStep[] {
    return FETCH_ORDERS[this.config.fetch_order as number] ?? FETCH_ORDERS[1];
  }

  /** The first card of the fetch order among these cards that we still want: not out, not in hand, its `after` card
   *  out. Null when none is. */
  nextWantedCard(cards: CardDef[]): CardDef | null {
    for (const step of this.fetchOrder()) {
      if (this.isOnBattlefield(step.card)) continue;
      if (this.hand.some((card) => card.name === step.card)) continue;
      if (step.after && !this.isOnBattlefield(step.after)) continue;
      const card = cards.find((candidate) => candidate.name === step.card);
      if (card) return card;
    }
    return null;
  }

  /** Sisay, Green Sun's Zenith, Chord of Calling: the next card of the fetch order, else the one we want most. */
  override cardToPutOntoBattlefieldFromLibrary(
    candidates: CardDef[],
    source: CardDef,
  ): CardDef {
    const wanted = candidates.find((card) => card.name === this.legendToFetch);
    if (wanted) return wanted;
    // Deadpool only when a line asks for him (his text box exchange: loops.ts)
    const withoutDeadpool = candidates.filter((card) => card.name !== DEADPOOL);
    const choices = withoutDeadpool.length ? withoutDeadpool : candidates;
    const soultrader = choices.find((card) => card.name === WARREN_SOULTRADER);
    if (soultrader && this.isSoultraderWanted()) return soultrader;
    const chatterfang = choices.find((card) => card.name === CHATTERFANG);
    if (
      source.name === SISAY &&
      chatterfang &&
      doesChatterfangStartTheTreasures(this, chatterfang)
    )
      return chatterfang;
    const pick =
      this.nextWantedCard(choices) ??
      super.cardToPutOntoBattlefieldFromLibrary(choices, source);
    if (
      source.name !== SISAY ||
      this.isLookingAheadAtSearches ||
      this.canSearchAgainWith(pick)
    )
      return pick;
    return this.legendForMostSearches(choices) ?? pick;
  }

  /** Set on a copy of the game that plays out a chain of Sisay's searches (legendForMostSearches). */
  isLookingAheadAtSearches = false;

  /** The 9-mana line (Pontus, 2026-12-07): with WUBRG + WUBR, Sisay fetches Shang-Chi first, his two mana finish the
   *  next WUBRG (Selvala), and the spare {G} taps Selvala for the third. So when the fetch order's pick leaves no
   *  second search, each legend of the order is tried on a copy of the game, searching again while it can, and the
   *  one that gives the most searches is taken (the first in the order on a tie). Null when none gives one. */
  legendForMostSearches(choices: CardDef[]): CardDef | null {
    let best: CardDef | null = null;
    let mostSearches = 0;
    for (const step of this.fetchOrder()) {
      const card = choices.find((choice) => choice.name === step.card);
      if (!card) continue;
      const searches = this.searchesAfter(card);
      if (searches > mostSearches) {
        best = card;
        mostSearches = searches;
      }
    }
    return best;
  }

  /** On a copy of the game with this card on the battlefield (no enter triggers): how many more times Sisay searches,
   *  taking the fetch order's pick each time (at most five). */
  searchesAfter(card: CardDef): number {
    const copy = this.copyWith(card);
    copy.isLookingAheadAtSearches = true;
    let searches = 0;
    while (searches < 5 && copy.canSisaySearchNow()) {
      copy.isPayingForCreatureAbility = false;
      if (!copy.activateAbility(copy.sisay()!, 'search')) break;
      searches += 1;
    }
    return searches;
  }

  /** With this card on the battlefield (no enter triggers), could Sisay search again? */
  canSearchAgainWith(card: CardDef): boolean {
    return this.copyWith(card).canSisaySearchNow();
  }

  /** A copy of the game with this card put onto the battlefield, no enter triggers. */
  copyWith(card: CardDef): this {
    const copy = this.clone();
    copy.putOntoBattlefield(new Permanent(card, card.land, false));
    return copy;
  }

  /** A legend to find and WUBRG we can pay, mana for creatures' abilities included (Shang-Chi). Leaves the payment flag
   *  set: for copies of the game only. */
  canSisaySearchNow(): boolean {
    const sisay = this.sisay();
    if (!sisay || !this.sisayCanSearch()) return false;
    this.isPayingForCreatureAbility = true;
    return this.canPay(this.abilityManaCost(sisay, 'search')!, true);
  }

  /** A tutor to hand or top: Soultrader when his line wants him (isSoultraderWanted); else the next card of the fetch
   *  order when Sisay can't fetch it now (she is not out, or it costs too much for her power); otherwise the card we
   *  want most on the battlefield (VALUE). */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    const candidates = this.library.filter(allowed);
    if (!candidates.length) return null;
    const soultrader = candidates.find(
      (card) => card.name === WARREN_SOULTRADER,
    );
    if (soultrader && this.isSoultraderWanted()) return soultrader;
    const sisay = this.sisay();
    const next = this.nextWantedCard(candidates);
    if (next && !(sisay && next.manaValue < this.power(sisay))) return next;
    const valuedCards = candidates.filter((card) => card.name in VALUE);
    return valuedCards.length
      ? firstMax(valuedCards, (card) => VALUE[card.name])
      : super.tutorTarget(allowed, toTop, spent, rampOk);
  }

  /** With Sisay out, a legend for her to find and WUBRG we can pay, keep it untapped for the end step window. Not
   *  when we can't pay it (a colour missing): then the mana goes into the cards that make more. */
  override podReserve(): number {
    const sisay = this.sisay();
    const canSearchAtEndStep =
      !!sisay &&
      this.sisayCanSearch() &&
      this.canPay(this.abilityManaCost(sisay, 'search')!, true);
    const holdRule = this.config.hold_wubrg as number;
    if (canSearchAtEndStep && holdRule === 0) return 0;
    if (
      canSearchAtEndStep &&
      holdRule === 1 &&
      this.doFetchedCreaturesTapAtOnce()
    )
      return 0;
    if (canSearchAtEndStep && holdRule === 2 && this.doesNextFetchPayBackNow())
      return 0;
    return Math.max(
      super.podReserve(),
      canSearchAtEndStep ? SISAY_SEARCH_MANA : 0,
    );
  }

  /** Can a creature that enters now tap at once (Samut's haste, or Tyvar or Shang-Chi)? */
  doFetchedCreaturesTapAtOnce(): boolean {
    return this.isOnBattlefield(SAMUT) || this.mayActivateAsThoughHaste();
  }

  /** The legend Sisay would fetch now, or null. */
  legendSisayWouldFetch(): CardDef | null {
    const sisay = this.sisay();
    if (!sisay) return null;
    const findable = this.library.filter(
      (card) =>
        card.types.has('legendary') &&
        !card.isInstantOrSorcery &&
        card.manaValue < this.power(sisay),
    );
    return findable.length
      ? this.cardToPutOntoBattlefieldFromLibrary(findable, sisay.card)
      : null;
  }

  /** Does what Sisay would fetch now help this turn: a land or an artifact (they tap at once), Kinnan (his extra
   *  mana is at once), or a creature that taps at once? */
  doesNextFetchPayBackNow(): boolean {
    const card = this.legendSisayWouldFetch();
    if (!card) return false;
    return (
      card.types.has('land') ||
      card.types.has('artifact') ||
      card.name === KINNAN ||
      (card.isCreature && this.doFetchedCreaturesTapAtOnce())
    );
  }

  // ================================================================ colours and lands
  /** Sisay's ability needs every colour: a colour no source of ours makes yet is short by at least one. While Sisay
   *  waits in the command zone, white comes first (she is the first spell). */
  override colourShortfall(colour: string): number {
    const makesColour = (permanent: Permanent) => {
      const kind = this.manaSourceKind(permanent, true) ?? '';
      return kind === 'A' || /^A\d+$/.test(kind) || kind.includes(colour);
    };
    const sources = this.battlefield.filter(makesColour).length;
    const shortfall = Math.max(super.colourShortfall(colour), 1 - sources);
    const isSisayWaiting = this.command.some((card) => card.name === SISAY);
    return colour === 'W' && isSisayWaiting && sources === 0
      ? shortfall + 1
      : shortfall;
  }

  /** While Sisay waits in the command zone, a source that can make white is tapped last for generic mana: Sol Ring
   *  paid with Tundra left no white for her (Pontus's game 1, turn 2). */
  override rankAdjust(short: string, kind: string, rank: number): number {
    const isSisayWaiting = this.command.some((card) => card.name === SISAY);
    const makesWhite = kind === 'W' || kind === 'A' || kind.includes('W');
    return short === 'N' && isSisayWaiting && makesWhite ? rank + 1 : rank;
  }

  /** The land Crop Rotation should find now, or null when it isn't worth a card: Gaea's Cradle with three creatures
   *  out, or Mount Doom when a loop may be on the board. */
  landWorthCropRotation(): CardDef | null {
    const inLibrary = (name: string) =>
      this.library.find((card) => card.name === name) ?? null;
    if (this.creatures().length >= 3 && inLibrary(GAEAS_CRADLE))
      return inLibrary(GAEAS_CRADLE);
    if (!this.isOnBattlefield(MOUNT_DOOM) && mayHaveLoop(this))
      return inLibrary(MOUNT_DOOM);
    return null;
  }

  /** A search for any land (Crop Rotation): the land it is cast for, else not a fetch land (it would stay uncracked:
   *  the engine cracks a fetch land only as it is played). */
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

  // ================================================================ candidates
  /** The planner's score also counts how far Sisay's search reaches, and the Soultrader line as far as it is set
   *  up. */
  override positionValue(): number {
    const sisay = this.sisay();
    const reach = sisay
      ? SISAY_POWER_VALUE *
        (Math.min(MOST_USEFUL_SISAY_POWER, this.power(sisay)) - 2)
      : 0;
    return (
      super.positionValue() + reach + lineSetupValue(this, SOULTRADER_LINE)
    );
  }

  /** Is Soultrader the card to search for now: the next piece of his line, and the mana is there? */
  isSoultraderWanted(): boolean {
    return (
      nextPieceToFind(this, SOULTRADER_LINE)?.name === WARREN_SOULTRADER &&
      this.manaSources() >= MANA_SOURCES_BEFORE_SOULTRADER
    );
  }

  candidates(main2: boolean): Candidate[] {
    return buildCandidates(this, main2);
  }

  /** The loops are tried before the planner compares plays: its look-ahead games skip them (they return false
   *  there), so it would drop them whenever another play could be made. When they find nothing, the next play goes. */
  override plan(options: number[], main2: boolean): number {
    const candidates = this.orderedCandidates(main2);
    const loops = options.find((i) => candidates[i].score === LOOP_SCORE);
    return loops ?? super.plan(options, main2);
  }

  override opponentsEndStepCandidates(): Candidate[] {
    return buildEndStepCandidates(this);
  }

  override onOpponentSearchesLibrary(searcherSlot: number): void {
    castWanShiTongInResponseToSearch(this);
    super.onOpponentSearchesLibrary(searcherSlot);
  }
}
