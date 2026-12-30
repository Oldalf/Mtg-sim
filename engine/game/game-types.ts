/** The plain data types and constants shared by the game engine, the pod and every deck. */
import { Cost, CardDef } from '../cards/cards';
import { LandInfo } from '../cards/card-facts';
import { Answer } from './answers';
import type { Game } from './game';
import type { GameCore } from './game-core';
import type {
  ActivatedAbility,
  PermanentOfAnotherPlayer,
} from '../card-rules/card-rules';
import type { Config } from '../../shared/run-types';

/** An opponent's library as a card that searches it sees it (Praetor's Grasp): opponent `slot`, its combo pieces
 *  (podComboPieces) and how dangerous it looks (Game.threat). */
export interface OpponentLibrary {
  slot: number;
  cards: readonly CardDef[];
  comboPieces: readonly string[];
  threat: number;
}

export type { Config };

/** What a permanent has until end of turn ("gets +2/+2 and gains menace until end of turn"). */
export interface UntilEndOfTurn {
  power: number;
  toughness: number;
  keywords: string[];
  /** Firebending N it gained (Sozin's Comet), on top of its printed firebending. */
  firebending: number;
  /** It is a creature until end of turn (Life's lands); unset otherwise. */
  isCreature?: boolean;
  /** Activated abilities it gained (Banishing Knack); unset otherwise. */
  abilities?: ActivatedAbility[];
}

/** A delayed trigger (rule 603.7: "at the beginning of the next end step"): the card whose rule made it, and the
 *  card it acts on (GameCore.atBeginningOfNextEndStep). */
export interface DelayedTrigger {
  source: CardDef;
  card: CardDef;
}

/** The key of a "this ability triggers only once each turn" trigger in Permanent.usesThisTurn. */
export const TRIGGER = 'trigger';
/** The key of a mana ability with a limit each turn (Vivi Ornitier) in Permanent.usesThisTurn. */
export const MANA_ABILITY = 'mana';

export class Permanent {
  tapped: boolean;
  sick: boolean;
  transformed = false;
  /** A token (or a token copy of a card): it doesn't go to the graveyard when it dies. */
  token = false;
  /** +1/+1 counters minus -1/-1 counters. */
  counters = 0;
  /** Its abilities with a limit each turn used this turn, one entry for each use ("this ability triggers only once
   *  each turn": TRIGGER; a mode's name; Vivi Ornitier's mana: MANA_ABILITY). Cleared as each turn begins
   *  (GameCore.clearUsesThisTurn), right after the last turn's cleanup. */
  usesThisTurn: string[] = [];
  /** How many times this turn it used this ability. */
  timesUsedThisTurn(ability: string): number {
    return this.usesThisTurn.filter((used) => used === ability).length;
  }
  /** Uses an ability that is limited to `timesEachTurn` uses a turn: true if it was still free (it is used now), false
   *  when the limit was reached. */
  useLimitedAbility(ability: string, timesEachTurn = 1): boolean {
    if (this.timesUsedThisTurn(ability) >= timesEachTurn) return false;
    this.usesThisTurn.push(ability);
    return true;
  }
  /** Counters of another kind (quest counters: Airbender Ascension); unset until it gets one. */
  otherCounters?: number;
  /** Our turn on which Tax Collector's Tax mode was chosen: the opponents' spells cost {1} more until our next turn. */
  taxesOpponentsOnTurn?: number;
  /** Loyalty counters of a planeswalker (GameCore.putOntoBattlefield gives it its starting loyalty); unset for
   *  other permanents, so a printed permanent stays the same. */
  loyalty?: number;
  /** The turn it last activated a loyalty ability (one a turn); unset until it does. */
  loyaltyAbilityTurn?: number;
  /** It used its exhaust ability (once for this permanent; a card has at most one so far); unset until it does. */
  hasUsedExhaustAbility?: boolean;
  /** Power changes that aren't counters (e.g. Saw in Half copies at half power). */
  powerMod = 0;
  /** Toughness changes that aren't counters (-X/-X until end of turn: Massacre Wurm, D'Ghor Bloodletter). */
  toughnessMod = 0;
  /** What effects gave it until end of turn (GameCore.giveUntilEndOfTurn); null when nothing did. Cleanup clears it. */
  untilEndOfTurn: UntilEndOfTurn | null = null;
  /** The cards of the Auras and Equipment attached to this creature (engine/game/attachments.ts). Replaced, never
   *  changed in place, so a copy of the game keeps its own. */
  attached: CardDef[] = [];
  /** The card it became a copy of (Aurora Shifter: GameCore.becomeCopy), or null. GameCore.effectiveCard reads it. */
  copyOf: CardDef | null = null;
  /** The card whose text box it has (Deadpool, Trading Card's exchange: copies.ts), or null for its own. Its
   *  activated abilities and upkeep trigger are that card's (rulesOfPermanent); a blink or zone change ends it. Unset
   *  until an exchange, so a printed permanent stays the same. */
  textBoxOf?: CardDef;
  /** Earthbent (Badgermole Cub): a land that is also a 0/0 creature with haste; unset otherwise. */
  isEarthbent?: boolean;
  /** The permanent types it let us play from our graveyard in a turn (graveyard-casting.ts:
   *  Muldrotha); unset until it does. */
  graveyardPlays?: { turn: number; types: string[] };
  /** It attacks this combat (declareAttacking; moveToStep ends it as combat ends). Unset until it attacks. */
  isAttacking?: boolean;
  /** A pod: the opponent (by slot) it dealt combat damage to in its last combat (pod-attacks.ts). Unset in a goldfish
   *  game, whose combat pools the damage. */
  opponentHitInCombat?: number;
  /** The cards exiled with it that it casts copies of (Arcane Bombardment); unset until it exiles one. */
  cardsExiledWithIt?: CardDef[];
  /** We may cast a copy of the spell on its back (prepared.ts: Emeritus of Woe // Demonic Tutor). */
  isPrepared = false;
  /** Free bit flags a deck may use for attachments and the like (copied with the permanent). */
  marks = 0;
  /** In a pod, the game of the player who owns it while another player controls it (Volatile Stormdrake's
   *  exchange); null when its controller owns it. When it leaves the battlefield the card goes to its owner. */
  owner: GameCore<unknown> | null = null;
  /** A goldfish opponent owns it (a card of theirs we cast: Etali's trigger). A goldfish opponent has no game to be
   *  `owner`: when it leaves the battlefield the card leaves our game. Unset for ours. */
  isOwnedByGoldfishOpponent?: boolean;

  constructor(
    public card: CardDef,
    public land: LandInfo | null = null,
    tapped = false,
  ) {
    this.tapped = tapped;
    this.sick = card.isCreature;
  }

  get name(): string {
    return this.card.name;
  }

  get isCreature(): boolean {
    return (
      this.card.isCreature ||
      this.isEarthbent === true ||
      this.untilEndOfTurn?.isCreature === true
    );
  }

  /** Does another player own it (it goes to them when it leaves the battlefield)? */
  get isAnotherPlayersCard(): boolean {
    return this.owner !== null || this.isOwnedByGoldfishOpponent === true;
  }

  copy(): Permanent {
    const permanent = new Permanent(this.card, this.land, this.tapped);
    permanent.sick = this.sick;
    permanent.transformed = this.transformed;
    permanent.token = this.token;
    permanent.counters = this.counters;
    permanent.usesThisTurn = this.usesThisTurn.slice();
    if (this.otherCounters !== undefined)
      permanent.otherCounters = this.otherCounters;
    if (this.taxesOpponentsOnTurn !== undefined)
      permanent.taxesOpponentsOnTurn = this.taxesOpponentsOnTurn;
    if (this.loyalty !== undefined) permanent.loyalty = this.loyalty;
    if (this.loyaltyAbilityTurn !== undefined)
      permanent.loyaltyAbilityTurn = this.loyaltyAbilityTurn;
    if (this.hasUsedExhaustAbility) permanent.hasUsedExhaustAbility = true;
    permanent.powerMod = this.powerMod;
    permanent.toughnessMod = this.toughnessMod;
    if (this.untilEndOfTurn)
      permanent.untilEndOfTurn = {
        ...this.untilEndOfTurn,
        keywords: this.untilEndOfTurn.keywords.slice(),
        abilities: this.untilEndOfTurn.abilities?.slice(),
      };
    permanent.marks = this.marks;
    permanent.isPrepared = this.isPrepared;
    permanent.copyOf = this.copyOf;
    if (this.textBoxOf) permanent.textBoxOf = this.textBoxOf;
    if (this.isEarthbent) permanent.isEarthbent = true;
    if (this.isAttacking) permanent.isAttacking = true;
    if (this.cardsExiledWithIt)
      permanent.cardsExiledWithIt = this.cardsExiledWithIt.slice();
    if (this.graveyardPlays)
      permanent.graveyardPlays = {
        turn: this.graveyardPlays.turn,
        types: this.graveyardPlays.types.slice(),
      };
    permanent.attached = this.attached;
    permanent.owner = this.owner;
    if (this.isOwnedByGoldfishOpponent)
      permanent.isOwnedByGoldfishOpponent = true;
    return permanent;
  }
}

/** A card another player owns, with its owner's game (null: a goldfish opponent, who has none). */
export interface CardOfAnotherPlayer {
  card: CardDef;
  owner: GameCore<unknown> | null;
}

/** These creatures attack this combat (Fire Lord Azula copies spells while she attacks). */
export function declareAttacking(attackers: Permanent[]): void {
  for (const attacker of attackers) attacker.isAttacking = true;
}

/** Combat is over: no creature of ours attacks any more. */
export function endCombatForOurCreatures(game: {
  battlefield: Permanent[];
}): void {
  for (const permanent of game.battlefield)
    if (permanent.isAttacking) permanent.isAttacking = false;
}

/** Settings every deck starts from. A deck's config.ts spreads this and overrides what differs. */
export const BASE_CONFIG: Config = {
  opponents: 3,
  opp_life: 40,
  opp_library: 92, // 99 - opening 7
  on_play_chance: 0.25, // 4-player pod: 1 in 4 to skip the first draw
  search_budget: 0, // 0 = no kill search
  busy_opponents: 0,
  goldfish_answers_start: 0, // the interactive goldfish (goldfish-answers.ts): answers in the opponents' opening hands
  goldfish_answers_per_cycle: 0, // and drawn per cycle of their turns // goldfish opponents who cast two spells, one noncreature, each turn from our turn 3
  smart_mulligan: true, // the deck's mulligan rule (mulligan.ts); off = keep 2 to 5 lands
  planner: true, // AI tries its best few plays on copies of the game and keeps the best
  planner_width: 4, // how many plays it compares at each decision
  planner_rollouts: 2, // random futures per play (library re-shuffled: no peeking)
  planner_budget: 0, // kill-search effort when scoring a position
  planner_close: 0, // 0 = always plan; else only compare plays within this score of the best
};

/** A zone that is a list of cards (the battlefield holds permanents and has its own functions). */
export type CardListZone =
  'library' | 'hand' | 'graveyard' | 'exile' | 'command';

/** Where a permanent came from when it entered the battlefield. */
export type Zone =
  'hand' | 'graveyard' | 'library' | 'command' | 'exile' | 'token' | 'stack';

/** What a deck may read of the board that the log analyzer rebuilt from an Archidekt log (see Game.syncFromLog). */
export interface LogBoardView {
  landsFromHand: number; // lands put onto the battlefield from hand this turn
  trackers: Record<string, number>; // the counters the player keeps in Archidekt's misc zone
  battlefield: { name: string }[];
}

/** Something the AI may do now. act() returns false if it couldn't be done after all. */
export interface Candidate {
  score: number;
  cost: Cost;
  isInstantOrSorcery: boolean;
  action: () => boolean;
  rock?: CardDef; // the mana rock this casts from hand (see moveRockFirst in planner.ts)
  /** Its `cost` is empty because the action pays as it goes (rituals, then the spell they pay for): moveRockFirst
   *  can't tell whether a rock first still leaves enough, so it never puts one before it. */
  isPaidInItsAction?: boolean;
  /** It wins the game now: the mana held for an answer (GameCore.podReserve) may pay for it. */
  winsTheGame?: boolean;
}

/** One step of a kill line a search found. The game plays it for real (GameCore.playKillStep); a deck's steps may carry
 *  more fields. `text` says what the step does; `forecast` what the search expects after it (e.g. the opponents' life). */
export interface KillStep {
  kind: string;
  text: string;
  forecast?: string;
  card?: string;
  variant?: string;
}

/** A kill step as the log and the analyzer print it. */
export const describeKillStep = (step: KillStep): string =>
  step.text + (step.forecast ?? '');

/** A step kind that ends a played kill line early: the rest of the line wins next turn, so it is not played now. */
export const KILL_STEP_NEXT_TURN = 'nextTurn';

/** The kill search a deck provides. */
export interface KillSearcher<S> {
  search(state: S, budget: number): number;
  lastLine: KillStep[] | null;
  lastLineProbability: number | null;
  bestMiss: number | null;
  readonly minChance: number;
}

export type ManaPool = {
  U: number;
  B: number;
  C: number;
  S: number;
  W: number;
  R: number;
  G: number;
};
export const emptyPool = (): ManaPool => ({
  U: 0,
  B: 0,
  C: 0,
  S: 0,
  W: 0,
  R: 0,
  G: 0,
});

/** How an attacker gets past blockers. "skulk": creatures with greater power can't block it. "legendary": only
 *  legendary creatures can block it (Midnight Pathlighter). */
export type Evasion = 'none' | 'flying' | 'skulk' | 'legendary' | 'unblockable';
/** A creature in a pod combat, as both sides see it. */
export interface Fighter {
  permanent: Permanent;
  name: string;
  power: number;
  toughness: number;
  evasion: Evasion;
  /** Can block flyers (flying or reach). */
  air: boolean;
  deathtouch: boolean;
  trample?: boolean;
  /** First strike or double strike: it deals its damage first. */
  first?: boolean;
  /** Menace: it takes two blockers. */
  menace?: boolean;
  /** A legendary creature (it can block an attacker with 'legendary' evasion). */
  legendary?: boolean;
  /** "Must be blocked if able" (Neyith of the Dire Hunt). */
  mustBeBlocked?: boolean;
  /** Protection from these colours: creatures of them can't block it (Akroma's Memorial). */
  protectionFrom?: string[];
  colours?: string[];
  /** What its owner would pay to keep it (tokens are cheap, the commander is dear). */
  value: number;
  commander: boolean;
}
export interface FightRow {
  attacker: Fighter;
  blocker: Fighter | null;
  attackerDies: boolean;
  blockerDies: boolean;
}
/** A deck going for the win in a pod: what the others can answer. Countering one of `spells`, or removing one of
 *  `perms` (the most important first), stops it. `backup`: answers of ours that we can answer back (a counterspell with mana). */
/** A loop win a deck declared (a shortcut, not played round by round): the pieces the others may answer. */
export type DeclaredWin = Pick<WinAttempt, 'spells' | 'perms' | 'abilities'>;

export interface WinAttempt {
  spells: string[];
  perms: string[];
  backup: number;
  /** The permanents whose activated abilities the win uses (a loop): what an ability counter answers (the interactive
   *  goldfish, goldfish-answers.ts; a pod doesn't read it). */
  abilities?: string[];
  /** A protection spell (answers.ts PROTECTIONS) we can still cast before the others answer. */
  protect?: string;
}
/** An opposing permanent, as a removal spell sees it. */
export interface Target {
  permanent: Permanent;
  name: string;
  value: number;
  power: number;
  types: Set<string>;
  token: boolean;
  commander: boolean;
}
export interface FightResult {
  /** The defender returned the attackers to their owner's hand (Aetherize). */
  bounced?: boolean;
  rows: FightRow[];
  /** Combat damage that reaches the defending player. */
  damage: number;
  /** The defender is dead from this attack (life or 21 commander damage). */
  kills: boolean;
}
/** The pod, as a game sees it (engine/pod/pod.ts supplies it; null in a goldfish game). */
export interface Arena {
  /** Is this the real game of a player (not a planner copy)? */
  real(game: Game<unknown>): boolean;
  /** Attack opponent `slot` with these creatures: the defender blocks by the shared rule. apply = false only forecasts. */
  fight(
    game: Game<unknown>,
    slot: number,
    attackers: Fighter[],
    apply: boolean,
  ): FightResult;
  /** The power of each creature opponent `slot` controls (what could attack us on their turn). */
  board(game: Game<unknown>, slot: number): number[];
  /** How many cards opponent `slot` holds (Jeska's Will). */
  handSize(game: Game<unknown>, slot: number): number;
  /** How many lands opponent `slot` controls (Weathered Wayfarer). */
  landCount(game: Game<unknown>, slot: number): number;
  /** How many tapped lands opponent `slot` controls (Mana Geyser). */
  tappedLands(game: Game<unknown>, slot: number): number;
  /** Each opponent sacrifices its least valuable creature (nontoken only: Accursed Marauder; of those with the
   *  greatest power: Will of the Abzan). */
  edict(game: Game<unknown>, nontoken: boolean, greatestPower?: boolean): void;
  /** Opponent `slot` sacrifices `count` permanents of its choice (annihilator): tokens first, then the cheapest
   *  nonland permanents, then lands. `sourceName` names it in the log. */
  annihilate(
    game: Game<unknown>,
    slot: number,
    count: number,
    sourceName: string,
  ): void;
  /** Take the best legal target of the biggest threat off the battlefield (an enters-the-battlefield removal effect,
   *  named `sourceName` in the log). Only a target worth at least `minimumValue` (default 0). Returns its name, or
   *  null if there was none. */
  snipe(
    game: Game<unknown>,
    answer: Answer,
    sourceName: string,
    minimumValue?: number,
  ): string | null;
  /** Is there a legal target worth at least `minimumValue` among the opponents' permanents for this removal? */
  hasRemovalTarget(
    game: Game<unknown>,
    answer: Answer,
    minimumValue?: number,
  ): boolean;
  /** Every creature each opponent controls goes back to its owner's hand (a commander to the command zone, a token is
   *  gone). Not targeted: no shield stops it. `sourceName` names it in the log. */
  bounceAllCreatures(game: Game<unknown>, sourceName: string): void;
  /** Our spell or ability `sourceName` targets opponent `slot` and would take `lifeLoss` life: does that player
   *  counter it (Siren Stormtamer)? */
  counterTargetingPlayer(
    game: Game<unknown>,
    slot: number,
    sourceName: string,
    lifeLoss: number,
  ): boolean;
  /** We declared a win in the middle of our turn: the others may answer it now. True = it was stopped (the turn goes on). */
  answerWin(game: Game<unknown>): boolean;
  /** We cast this spell (paid, on the stack): does an opponent counter it? */
  counter(game: Game<unknown>, card: CardDef): boolean;
  /** We take the initiative: every other player loses it. */
  takeInitiative(game: Game<unknown>): void;
  /** We become the monarch: every other player stops being it. */
  becomeMonarch(game: Game<unknown>): void;
  /** Is it this player's turn (or the turn of the player a planner copy was made from)? */
  isTurnOf(game: Game<unknown>): boolean;
  /** We cast this spell: each living opponent's "whenever an opponent casts a spell" cards trigger. */
  announceCast(game: Game<unknown>, card: CardDef): void;
  /** A permanent of ours died: for a creature, each other living player's `onOtherPlayersCreatureDies` runs. */
  announceDeath(game: Game<unknown>, permanent: Permanent): void;
  /** We sacrificed a permanent: each other living player's `onOtherPlayerSacrifices` runs. */
  announceSacrifice(game: Game<unknown>, permanent: Permanent): void;
  /** We discarded `count` cards: each other living player's `onOpponentDiscards` runs. */
  announceDiscards(game: Game<unknown>, count: number): void;
  /** A creature of ours entered: each other living player's `onOtherPlayersCreatureEnters` runs. */
  announceCreatureEnters(game: Game<unknown>, permanent: Permanent): void;
  /** Deals `damage` to up to `count` of the opponents' creatures and planeswalkers that it kills. */
  damagePermanents(
    game: Game<unknown>,
    count: number,
    damage: number,
    sourceName: string,
  ): void;
  /** Does a living opponent control a permanent with this name? */
  opponentControls(game: Game<unknown>, cardName: string): boolean;
  /** Destroys the opponents' tapped creatures (Ob Nixilis, the Ascended). Returns how many. */
  destroyTappedCreatures(game: Game<unknown>): number;
  /** Destroys every opponent's nonland permanent with at most this mana value (Culling Ritual). Returns how many. */
  destroySmallPermanents(game: Game<unknown>, maximumManaValue: number): number;
  /** Each living opponent may put a permanent card (artifact, creature, enchantment or land) from its hand onto the
   *  battlefield (Show and Tell); its own deck chooses which. Returns how many did. */
  eachOpponentPutsPermanentFromHand(
    game: Game<unknown>,
    sourceName: string,
  ): number;
  /** Each living opponent puts a creature card from its graveyard onto the battlefield (Exhume). Returns how many. */
  eachOpponentReanimates(game: Game<unknown>, sourceName: string): number;
  /** Opponent `slot` manifests up to `count` cards from its hand. Returns how many. */
  manifestFromHand(game: Game<unknown>, slot: number, count: number): number;
  /** Opponent `slot` exiles the top `count` cards of its library. */
  exileTopCards(game: Game<unknown>, slot: number, count: number): void;
  /** Opponent `slot` exiles cards from the top of its library until it exiles a nonland card (Etali). Returns that
   *  card, which stays in its owner's exile, or null when the library ran out first. */
  exileUntilNonland(game: Game<unknown>, slot: number): CardDef | null;
  /** Is this card in opponent `slot`'s exile? */
  isInExile(game: Game<unknown>, slot: number, card: CardDef): boolean;
  /** Opponent `slot`'s exiled card leaves its exile for us, to be cast (Etali). Returns the owner's game. */
  takeFromExile(
    game: Game<unknown>,
    slot: number,
    card: CardDef,
  ): GameCore<unknown>;
  /** The greatest mana value among every player's exiled cards. */
  greatestManaValueInExile(game: Game<unknown>): number;
  /** We searched our library: each other living player's `onOpponentSearchesLibrary` runs. */
  announceLibrarySearch(game: Game<unknown>): void;
  /** The other living players' permanents that do something to our creatures or lands (Gauntlet of Power,
   *  Lavaleaper), with their controllers' games. */
  permanentsAffectingOtherPlayers(
    game: Game<unknown>,
  ): PermanentOfAnotherPlayer[];
  /** The other living players' creatures, with their controllers' games (a planner copy sees the real table). */
  creaturesOfOtherPlayers(game: Game<unknown>): PermanentOfAnotherPlayer[];
  /** The colours the other living players' lands could make (Exotic Orchard, Fellwar Stone). */
  coloursOfOpponentsLands(game: Game<unknown>): Set<string>;
  /** The spells the player whose turn it is has cast this turn (Mindbreak Trap). */
  spellsCastInThisTurn(): number;
  /** The other living players' stax pieces (engine/card-rules/stax.ts), with their controllers' games. */
  staxPermanentsOfOtherPlayers(game: Game<unknown>): PermanentOfAnotherPlayer[];
  /** The other living players' libraries, with their combo pieces and threat (Praetor's Grasp's choice). */
  opponentLibraries(game: Game<unknown>): OpponentLibrary[];
  /** We take this card from opponent `slot`'s library into its exile, and may play it while it stays there; that
   *  player shuffles (Praetor's Grasp). */
  takeFromLibrary(
    game: Game<unknown>,
    slot: number,
    card: CardDef,
    source: string,
  ): void;
  /** `taker` may play this card of ours, in our exile, for the rest of the game (Opposition Agent). */
  giveExiledCard(
    game: Game<unknown>,
    taker: Game<unknown>,
    card: CardDef,
    source: string,
  ): void;
  /** How much we'd rather attack opponent `slot` (the pod's threat rule, step 4). */
  prefer(game: Game<unknown>, slot: number): number;
  /** Must this creature of ours attack this combat if able ("attacks each combat if able", Thantis, goad)? */
  mustAttack(game: Game<unknown>, creature: Permanent): boolean;
  /** The opponents (slots) that goaded this creature of ours. */
  goaderSlots(game: Game<unknown>, creature: Permanent): number[];
  /** Goad each creature opponent `slot` controls, until our next turn (Geode Rager). */
  goadCreatures(game: Game<unknown>, slot: number): void;
  /** Arena: goad the best creature of the biggest threat, until our next turn. */
  goadBestCreature(game: Game<unknown>): void;
  /** Fungi Cavern: the best creature of the biggest threat gets -`powerLoss`/-0 until our next turn. */
  weakenBestCreature(game: Game<unknown>, powerLoss: number): void;
  /** Creatures get -`amount`/-`amount` until end of turn: every opponent's, ours too if `includeOwn`, never
   *  `except` (the source: "all other creatures"). Those left with toughness 0 or less die. */
  shrinkCreatures(
    game: Game<unknown>,
    amount: number,
    includeOwn: boolean,
    except: Permanent | null,
    sourceName: string,
  ): void;
  /** How many of the opponents' creatures a -`amount`/-`amount` would kill now. */
  creaturesShrinkWouldKill(game: Game<unknown>, amount: number): number;
  /** Twisted Caverns: the best creature of the biggest threat can't attack us until our next turn. */
  stopBestCreatureAttackingUs(game: Game<unknown>): void;
  /** The opponents (slots) this creature of ours can't attack (Twisted Caverns). */
  forbiddenAttackSlots(game: Game<unknown>, creature: Permanent): number[];
  /** We found a kill without counter backup: go for it now (the deck's pod policy)? */
  go(game: Game<unknown>): boolean;
  /** Windfall: each opponent discards its hand and draws as many as the biggest hand discarded (at least `mine`). Returns that number. */
  wheel(game: Game<unknown>, mine: number): number;
  /** Each player draws n (Folio of Fancies): the opponents' part. */
  eachDraws(game: Game<unknown>, count: number): void;
  /** Opponent `slot` sacrifices its least valuable creature (Vindictive Lich). Returns its name, or null. */
  sacrificeOneOpponentsCreature(
    game: Game<unknown>,
    slot: number,
    sourceName: string,
  ): string | null;
  /** Opponent `slot` discards `count` cards of its choice (Vindictive Lich). Returns the cards it discarded. */
  discardOneOpponentsCards(
    game: Game<unknown>,
    slot: number,
    count: number,
    sourceName: string,
  ): CardDef[];
  /** Opponent `slot` reveals its hand and discards the card we choose among those `isAllowed` accepts (Thoughtseize).
   *  Returns it, or null. */
  discardOneOpponentsCardWeChoose(
    game: Game<unknown>,
    slot: number,
    isAllowed: (card: CardDef) => boolean,
    sourceName: string,
  ): CardDef | null;
  /** Every living opponent shuffles its hand and graveyard into its library and draws `count` cards (Timetwister). */
  shuffleOpponentsHandsAndGraveyardsAndDraw(
    game: Game<unknown>,
    count: number,
  ): void;
  /** This creature of ours fights the best opposing creature it kills (Bushwhack). Returns that creature's name, or
   *  null when there is none worth it (or a shield countered it). */
  fightBestCreature(
    game: Game<unknown>,
    fighter: Permanent,
    sourceName: string,
  ): string | null;
  /** How many creature cards opponent `slot` has in its graveyard. */
  creatureCardsInGraveyard(game: Game<unknown>, slot: number): number;
  /** The cards in opponent `slot`'s graveyard. */
  cardsOfGraveyard(game: Game<unknown>, slot: number): CardDef[];
  /** Opponent `slot` mills cards (Breach the Multiverse). */
  millOpponent(game: Game<unknown>, slot: number, count: number): void;
  /** The creature cards in opponent `slot`'s graveyard. */
  creatureCardsOfGraveyard(game: Game<unknown>, slot: number): CardDef[];
  /** A creature card leaves opponent `slot`'s graveyard for our battlefield (Sepulchral Primordial, Rise of the Dark
   *  Realms): the caller puts it onto the battlefield as a token. False if the card is no longer there (the
   *  changes applied as the pod's off-turn window opens can move it: a mill that shuffles the graveyard away). */
  takeCreatureCardFromGraveyard(
    game: Game<unknown>,
    slot: number,
    card: CardDef,
  ): boolean;
  /** Exile every creature card in opponent `slot`'s graveyard (Crypt Incursion). Returns how many. */
  exileCreaturesFromGraveyard(
    game: Game<unknown>,
    slot: number,
    sourceName: string,
  ): number;
  /** The player of `game` drew a card: count it for this turn and tell the others (Smothering Tithe, Faerie
   *  Mastermind). */
  announceCardDrawn(game: Game<unknown>): void;
  /** How many cards opponent `slot` has drawn in the current turn. */
  cardsDrawnThisTurnBy(game: Game<unknown>, slot: number): number;
  /** Opponent `slot` draws cards (Gleaming Splendor's target). */
  opponentDraws(game: Game<unknown>, slot: number, count: number): void;
  /** The opponent whose next turn comes last searches for a card and puts it on top (Scheming Symmetry). */
  lastOpponentTutorsToTop(game: Game<unknown>): void;
  /** Opponent `slot` exiles its whole graveyard (Mnemonic Betrayal). Returns the cards, now in its exile. */
  exileGraveyard(
    game: Game<unknown>,
    slot: number,
    sourceName: string,
  ): CardDef[];
  /** A card of opponent `slot` goes back from its exile to its graveyard, if it is still there. */
  returnExiledCardToGraveyard(
    game: Game<unknown>,
    slot: number,
    card: CardDef,
  ): void;
  /** How many permanents of this colour opponent `slot` controls (Wash Out's choice of colour). */
  countPermanentsOfColour(
    game: Game<unknown>,
    slot: number,
    colour: 'W' | 'U' | 'B' | 'R' | 'G',
  ): number;
  /** Every permanent of this colour returns to its owner's hand, ours too (Wash Out). Returns how many each player
   *  lost: ours first, then the opponents' in slot order. */
  bounceColour(
    game: Game<unknown>,
    colour: 'W' | 'U' | 'B' | 'R' | 'G',
    sourceName: string,
  ): number[];
  /** Volatile Stormdrake entered: exchange control of it and the best creature an opponent controls that the
   *  ability may target, get 4 energy, and keep the creature only by paying its mana value in energy. */
  stormdrakeExchange(game: Game<unknown>, stormdrake: Permanent): void;
}
