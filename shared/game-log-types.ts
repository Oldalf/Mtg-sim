/**
 * The shapes of a game's log (see game-log.ts), as plain types. No Node code and no engine code here, so the app's page
 * can import them too (app/api-types.ts).
 */

export type EventKind =
  | 'turn-start'
  | 'land'
  | 'cast'
  | 'attack'
  | 'answer'
  | 'out'
  | 'win'
  | 'turn-end'
  | 'note';

/** One line of Archidekt's simple format, plus whose card it is. */
export interface CardMove {
  player: number;
  card: string;
  /** "moved hand => battlefield" | "tapped" | "untapped" | "counter:+1 / +1=3" */
  action: string;
  /** A creature token's face, on every line about it: tokens are known by their name and face together, so a
   *  1/1 Vampire and a 2/2 flying Vampire stay apart. Left out for cards, other tokens (Treasure) and lines of a
   *  real Archidekt log or an older log: those are known by name only. */
  token?: TokenFace;
}

/** What a creature token looks like in the game (the game owns its stats, Scryfall only gives it a picture). */
export interface TokenFace {
  power: number;
  toughness: number;
  /** Colour words, lower case: ["black"], [] for colourless. */
  colours: string[];
  /** Lower case: ["flying", "lifelink"]. */
  keywords: string[];
  /** A marker for many identical tokens (Aesi's armies): how many it stands for. */
  copies?: number;
}

export interface GameEvent {
  /** The turn; in a pod, the round. 0 = before the first turn (the opening hand). */
  turn: number;
  /** Who does it (index into GameLog.players). In a pod this can differ from whose turn it is. */
  player: number;
  /** Whose turn it is. */
  activePlayer: number;
  kind: EventKind;
  /** The readable line, e.g. "cast Gray Merchant of Asphodel". Empty for a turn start. */
  text: string;
  /** The card names in the line. */
  cards: string[];
  /** Worth jumping to: a win attempt, a counterspell, removal, a wipe, a player out, the win. */
  isHighlight: boolean;
  /** What changed on the table with this event: the changes found when it was logged, and the ones up to the
   *  next action of the turn. */
  moves: CardMove[];
  /** Every player's life after the event (goldfish: ours, then the opponents'). */
  life: number[];
  /** The counters on the players after the event, in the same order as `life`. Left out when every count is 0, so
   *  a game without them (and a log from before them) has none. */
  playerCounters?: PlayerCounters[];
  /** The mana sources the acting player tapped since its line before, in the order tapped. Left out when none. */
  paidWith?: ManaPaid[];
  /** The acting player's floating mana after the event, as mana symbols ("UUB"; S = mana only for instants and
   *  sorceries). Left out when the pool is empty. */
  pool?: string;
  /** The acting player's playable exile after the event (the exiled cards it may play), in the order exiled. Left
   *  out when it is empty. */
  playableExile?: PlayableExileCard[];
  /** Set on the line where cards entered the playable exile, were played from it (the play's own line: the cast or
   *  the land), or stopped being playable (one line per group). */
  playableExileChange?: PlayableExileChange;
}

/** What playing a card from the playable exile costs: its mana cost, its mana cost paid with mana of any type, or
 *  nothing. */
export type PlayableExileCost = 'normal' | 'any type of mana' | 'free';

/** How long a card on the playable exile may be played. 'now': only while the effect that exiled it resolves. A
 *  number: how many ends of its player's turns are left (1: this turn; 2: until the end of its next turn). 'while
 *  it stays exiled': for the rest of the game. */
export type PlayableExileDuration = 'now' | 'while it stays exiled' | number;

/** A card on a player's playable exile, as the log writes it. */
export interface PlayableExileCard {
  card: string;
  /** How the log names the card's owner when it is another player's (a pod player's name, "opponent 2" in a
   *  goldfish game). Left out for the player's own card. */
  owner?: string;
  /** Who may play it when that is not only this player: 'everyone', or how the log names another player. */
  playableBy?: string;
  cost: PlayableExileCost;
  /** May a land among them be played (with a land drop), or are they cast only? */
  mayPlayLands: boolean;
  duration: PlayableExileDuration;
  /** The card whose effect exiled it ("Etali, Primal Conqueror"). */
  source: string;
  /** The cards one effect exiled together share a group number (counted per player, from 1). */
  group: number;
}

/** Cards that entered a player's playable exile, left it or were played from it, one group at a time. 'exiled': the
 *  group entered; 'played': this card was played (its cast or land line); 'skipped': the cards of a 'now' group not
 *  played when its effect ended; 'expired': its time ran out, or its owner or player left the game. */
export interface PlayableExileChange {
  change: 'exiled' | 'played' | 'skipped' | 'expired';
  source: string;
  group: number;
  cards: string[];
}

/** A mana source tapped for a payment, and what it added to the pool ("U", "UUU" with High Tide). */
export interface ManaPaid {
  card: string;
  made: string;
}

/** Counters a player has (not a permanent). Only the kinds above 0 are written. */
export interface PlayerCounters {
  energy?: number;
  experience?: number;
  poison?: number;
}

export const PLAYER_COUNTER_KINDS = ['energy', 'experience', 'poison'] as const;

export interface LogPlayer {
  /** The deck name, "gale#2" when a deck is in the pod twice. */
  name: string;
  deckName: string;
  commanders: string[];
  /** 0 = first to play. */
  seat: number;
  /** The cards in the library before the opening hand is drawn. */
  librarySize: number;
}

export interface GameLog {
  seed: number;
  /** A goldfish game has one player. */
  players: LogPlayer[];
  events: GameEvent[];
}
