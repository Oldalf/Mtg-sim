/**
 * What the log analyzer (analyze.ts) adds to the board of a logged game (shared/game-log-board.ts) for a real
 * Archidekt playtest log: the stack, the draw order, summoning sickness and an estimate of the floating mana. It can
 * turn itself into a Game for the deck's kill finder.
 */
import * as fs from 'fs';
import {
  BoardPermanent,
  BoardZones,
  putIntoZone,
  setPermanentTapped,
  takeFirstPermanent,
  takeFromZone,
} from '../../shared/game-log-board';
import * as C from '../cards/cards';
import { Cost } from '../cards/cards';
import { Config, Permanent, emptyPool } from '../game/game-types';
import { Game } from '../game/game';
import { Rng } from '../util/rng';
import { Deck } from '../run/runner';

/** One line of the log: the turn, the card, and what happened to it ("moved hand => battlefield", "tapped", ...). */
export type LogEvent = [number, string, string];

/** Floating mana. A = either colour (Signet, Hollow...), S = only for instants and sorceries. */
type FloatingMana = { U: number; B: number; A: number; C: number; S: number };

/** A Game built from the board; floatA is the floating mana of either colour. */
export type BoardGame = Game<unknown> & { floatA?: number };

/** The front face of a double-faced card name ("Front // Back"). */
const frontFace = (name: string) => name.split(' // ')[0].trim();

/** Reads the log file: lines like "T3; Gale, Waterdeep Prodigy; moved commandZone => battlefield". */
export function parseLog(file: string): LogEvent[] {
  const events: LogEvent[] = [];
  for (const rawLine of fs.readFileSync(file, 'utf-8').split(/\r?\n/)) {
    const match = /^T(\d+);\s*(.+?);\s*(.+)$/.exec(rawLine.trim());
    if (!match) continue;
    // T0 (before the first "next turn") is turn 1
    events.push([
      Math.max(1, parseInt(match[1], 10)),
      frontFace(match[2]),
      match[3].trim(),
    ]);
  }
  return events;
}

/** Zones rebuilt from the log. */
export class Board implements BoardZones {
  hand: string[] = [];
  battlefield: BoardPermanent[] = [];
  graveyard: string[] = [];
  exile: string[] = [];
  commandZone: string[];
  librarySize: number;
  /** Instants and sorceries the log has on the battlefield. */
  stack: string[] = [];
  /** Trackers the player keeps in Archidekt's misc zone (e.g. Meren's experience as "Start Your Engines!"): value. */
  trackers: Record<string, number> = {};
  /** Cards in the order they left the library. */
  drawOrder: string[] = [];
  landPlayed = false;
  /** Lands put onto the battlefield from hand this turn (land drops and "put a land" abilities alike). */
  landsFromHand = 0;
  attacked = false;
  highTides = 0;
  mucks = 0;
  isEnergybendingActive = false;
  spellsCast = 0;
  /** Commander -> times cast (commander tax). */
  commanderCasts = new Map<string, number>();
  /** Dark Ritual +1/+1 counters: the player's own floating-B record. */
  ritualCounter: number | null = null;
  pool!: FloatingMana;
  /** The mana of a cast that the pool couldn't cover yet. */
  owed: Cost | null = null;

  constructor(
    commanders: string[],
    public deckCards: string[],
    private deck: Deck,
  ) {
    this.commandZone = commanders.slice();
    this.librarySize = deckCards.length;
    this.resetPool();
  }

  // ================================================================ floating mana estimate
  // The log has taps but no mana pool. Each tap adds what the permanent makes (with High Tide / Muck
  // bonuses at that moment); each spell cast pays its cost (after reducers). A cost the pool can't
  // cover yet is owed and paid by the next taps, because the log sometimes lists a spell before the
  // taps that paid for it. The pool empties at a new turn and at combat (a creature that isn't a
  // mana source taps = it attacks). Not in the log, so not subtracted: activated abilities
  // (Guildmage, Konrad, Monument), kicker and X. The estimate can be too high after those.
  resetPool(): void {
    this.pool = { U: 0, B: 0, A: 0, C: 0, S: 0 };
    this.owed = null;
  }

  /** Takes up to `amount` mana from the pool, kinds in the given order. Returns what could not be taken. */
  private takeFromPool(kinds: (keyof FloatingMana)[], amount: number): number {
    let missing = amount;
    for (const kind of kinds) {
      const taken = Math.min(this.pool[kind], missing);
      this.pool[kind] -= taken;
      missing -= taken;
    }
    return missing;
  }

  /** Pay a cost from the pool; whatever can't be paid yet is owed. */
  payFromPool(cost: Cost, isInstantOrSorcery = false): void {
    const pool = this.pool;
    const missingBlue = this.takeFromPool(['U', 'A'], cost.blue);
    const missingBlack = this.takeFromPool(['B', 'A'], cost.black);
    // (this pool knows only blue, black and "any": what a Phyrexian symbol lacks was paid with life)
    const missingHybrid = cost.hybrid.filter((pip) => {
      const [first, second]: (keyof FloatingMana)[] =
        pool.U >= pool.B ? ['U', 'B'] : ['B', 'U'];
      const kinds = [first, second].filter((kind) => pip.includes(kind));
      return this.takeFromPool([...kinds, 'A'], 1) > 0 && !pip.includes('P');
    });
    const [moreOfColour, lessOfColour]: (keyof FloatingMana)[] =
      pool.U >= pool.B ? ['U', 'B'] : ['B', 'U'];
    const missingGeneric = this.takeFromPool(
      [
        ...(isInstantOrSorcery ? ['S' as const] : []),
        'C',
        moreOfColour,
        lessOfColour,
        'A',
      ],
      cost.generic,
    );
    if (missingBlue || missingBlack || missingHybrid.length || missingGeneric) {
      const alreadyOwed = this.owed ?? new Cost();
      this.owed = new Cost(
        alreadyOwed.generic + missingGeneric,
        alreadyOwed.blue + missingBlue,
        alreadyOwed.black + missingBlack,
        [...alreadyOwed.hybrid, ...missingHybrid],
      );
    }
  }

  /** A permanent was tapped: add the mana it makes. */
  private addManaFromTap(card: string, permanent: BoardPermanent): void {
    const cardDef = C.get(card);
    const landInfo =
      cardDef.land ??
      (cardDef.mdfcLand && !cardDef.isInstantOrSorcery
        ? cardDef.mdfcLand
        : null);
    let manaKind: string | null =
      landInfo !== null ? landInfo.mana : cardDef.rock;
    if (
      manaKind === null &&
      card === 'Curious Homunculus' &&
      !permanent.isFlipped
    )
      manaKind = 'S';
    const pool = this.pool;
    if (manaKind === null) {
      if (card === 'Wishclaw Talisman') this.payFromPool(new Cost(1));
      else if (cardDef.isCreature) this.resetPool(); // attacking: combat, mana from main phase 1 is gone
      return;
    }
    if (manaKind === 'F') {
      // filter (Dimir Signet, Darkwater Catacombs): pay 1, get UB
      this.payFromPool(new Cost(1));
      pool.U += 1;
      pool.B += 1;
    } else if (manaKind === 'UB') {
      pool.U += 1;
      pool.B += 1;
    } else if (manaKind === 'C2') pool.C += 2;
    else if (manaKind in pool) pool[manaKind as keyof FloatingMana] += 1;
    if (landInfo !== null) {
      if (landInfo.island || this.isEnergybendingActive)
        pool.U += this.highTides;
      if (landInfo.swamp || this.isEnergybendingActive) pool.B += this.mucks;
    }
    if (this.owed !== null) {
      const owedCost = this.owed;
      this.owed = null;
      this.payFromPool(owedCost);
    }
  }

  /** Estimated floating mana right now (nothing while a cost is still owed). */
  floating(): FloatingMana {
    if (this.owed !== null) return { U: 0, B: 0, A: 0, C: 0, S: 0 };
    const floating = { ...this.pool };
    if (this.ritualCounter !== null) floating.B = this.ritualCounter;
    return floating;
  }

  // ================================================================ events

  /** A card moves from one zone to another. */
  moveCard(card: string, from: string, destination: string): void {
    const cardDef = C.get(card);
    if (from === 'battlefield' && this.stack.includes(card)) {
      // an instant/sorcery leaving the "stack" has resolved (or was countered: rare for these)
      if (destination === 'graveyard' || destination === 'exile')
        this.resolveManaSpell(card);
      this.stack.splice(this.stack.indexOf(card), 1);
    } else if (from === 'battlefield') {
      // not takeFromZone: a real log doesn't untap a permanent before it leaves, so the first one goes
      const leaving = takeFirstPermanent(this, { card });
      if (leaving?.isToken) return; // a token that leaves the battlefield is gone
    } else {
      takeFromZone(this, { card }, from);
      if (from === 'library') this.drawOrder.push(card);
    }

    if (destination === 'battlefield' && cardDef.isInstantOrSorcery) {
      this.stack.push(card);
      return;
    }
    if (destination === 'library') {
      // put back on top: it will be "drawn" again, so forget the earlier draw
      const index = this.drawOrder.lastIndexOf(card);
      if (index >= 0) this.drawOrder.splice(index, 1);
    }
    const arrived = putIntoZone(this, { card }, destination, false);
    if (!arrived) return;
    arrived.isSick = cardDef.isCreature;
    if (from === 'hand' && (cardDef.land !== null || cardDef.mdfcLand)) {
      this.landPlayed = true;
      this.landsFromHand += 1;
    }
  }

  /** The spells whose effect the mana estimate counts. */
  private resolveManaSpell(card: string): void {
    if (card === 'High Tide') this.highTides += 1;
    else if (card === 'Bubbling Muck') this.mucks += 1;
    else if (card === 'Energybending') this.isEnergybendingActive = true;
    else if (card === 'Dark Ritual') this.pool.B += 3;
  }

  /** One of our tokens enters (the log moves it from miscCards). */
  addToken(name: string): void {
    const token = putIntoZone(this, { card: name }, 'battlefield', true)!;
    token.isSick = true;
  }

  setTapped(card: string, isTapped: boolean): void {
    const permanent = setPermanentTapped(this, { card }, isTapped);
    if (!permanent || !isTapped) return;
    this.addManaFromTap(card, permanent);
    if (card === 'The Mindskinner' && !permanent.isSick) this.attacked = true;
    // tokens whose only tap ability sacrifices them (Food, Treasure): Archidekt doesn't log them leaving
    if (permanent.isToken && (this.deck.logSacOnTap ?? []).includes(card))
      this.battlefield.splice(this.battlefield.indexOf(permanent), 1);
  }

  newTurn(): void {
    for (const permanent of this.battlefield) permanent.isSick = false;
    this.landPlayed = false;
    this.landsFromHand = 0;
    this.attacked = false;
    this.highTides = this.mucks = 0;
    this.isEnergybendingActive = false;
    this.spellsCast = 0;
    this.ritualCounter = null;
    this.resetPool();
  }

  /** A spell cast (costs mana): onto the battlefield/stack from hand, graveyard (Gale), command zone
   *  or exile. Lands and cards put onto the battlefield from the library aren't casts. */
  isCast(card: string, from: string, destination: string): boolean {
    if (
      destination !== 'battlefield' ||
      !['hand', 'graveyard', 'commandZone', 'exile'].includes(from)
    )
      return false;
    const cardDef = C.get(card);
    return (
      cardDef.isInstantOrSorcery ||
      !(cardDef.land !== null || (cardDef.mdfcLand && from === 'hand'))
    );
  }

  /** Pays for a cast from the floating mana estimate. */
  payCast(card: string, from: string, turn: number, config: Config): void {
    const cardDef = C.get(card);
    const gameBeforeCast = this.toGame(turn, config); // cost reducers in play
    gameBeforeCast.spellsCast = this.spellsCast;
    let cost = gameBeforeCast.effectiveCost(
      cardDef,
      null,
      from === 'graveyard',
    );
    if (from === 'commandZone') {
      const earlierCasts = this.commanderCasts.get(card) ?? 0;
      cost = cost.withGeneric(cost.generic + 2 * earlierCasts);
      this.commanderCasts.set(card, earlierCasts + 1);
    }
    this.payFromPool(cost, cardDef.isInstantOrSorcery);
    this.spellsCast += 1;
  }

  /** The board as a Game, for the deck's kill finder. */
  toGame(turn: number, config: Config): BoardGame {
    const game = new this.deck.Game(
      this.commandZone.slice(),
      this.deckCards,
      new Rng(0),
      config,
    ) as BoardGame;
    game.turn = turn;
    game.command = this.commandZone.map((name) => C.get(name));
    game.hand = this.hand.map((name) => C.get(name));
    game.graveyard = this.graveyard.map((name) => C.get(name));
    game.exile = this.exile.map((name) => C.get(name));
    game.battlefield = [];
    for (const permanent of this.battlefield) {
      // tokens: the deck says what they are (e.g. Meren's "Demon" = a stolen 5/5); unknown ones are left out
      const cardDef = permanent.isToken
        ? game.logToken(permanent.name)
        : C.get(permanent.name);
      if (!cardDef) continue;
      const landInfo =
        cardDef.land ??
        (cardDef.mdfcLand && !cardDef.isInstantOrSorcery
          ? cardDef.mdfcLand
          : null);
      const gamePermanent = new Permanent(cardDef, landInfo, permanent.tapped);
      gamePermanent.sick = !!permanent.isSick;
      gamePermanent.transformed = !!permanent.isFlipped;
      gamePermanent.token = permanent.isToken;
      gamePermanent.counters = permanent.counters;
      game.battlefield.push(gamePermanent);
    }
    const knownCards = [
      ...this.hand,
      ...this.graveyard,
      ...this.exile,
      ...this.commandZone,
      ...this.stack,
      ...this.battlefield
        .filter((boardCard) => !boardCard.isToken)
        .map((boardCard) => boardCard.name),
    ];
    const libraryNames = this.deckCards.slice();
    for (const name of knownCards) {
      const index = libraryNames.indexOf(name);
      if (index >= 0) libraryNames.splice(index, 1);
    }
    game.library = libraryNames.map((name) => C.get(name));
    game.opponentLibrarySizes = new Array(config.opponents as number).fill(
      (config.opp_library as number) - (turn - 1),
    );
    game.landPlayed = this.landPlayed;
    game.highTidesThisTurn = this.highTides;
    game.muck = this.mucks;
    game.isEnergybendingActive = this.isEnergybendingActive;
    game.attacked = this.attacked;
    const floating = this.floating();
    game.pool = {
      ...emptyPool(),
      U: floating.U,
      B: floating.B,
      C: floating.C,
      S: floating.S,
    };
    game.floatA = floating.A;
    game.syncFromLog(this);
    return game;
  }
}
