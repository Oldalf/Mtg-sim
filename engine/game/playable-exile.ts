/**
 * The playable exile: exiled cards a player may play (Harnfel, Jeska's Will, Etali, later The Madcap Jester and
 * Gonti). The cards themselves are in exile as any exiled card (our own in GameCore.exile, so other exile code keeps
 * working); an entry here is the permission to play one, with its terms: who may play it, what it costs, whether a
 * land may be played, and for how long.
 *
 * An entry ends when the card is played (removePlayableExileEntry), when the effect that exiled it ends ('now':
 * endPlayableExileGroup), when its counter of our turn ends runs out (expirePlayableExileAtEndOfOurTurn), or when its
 * owner or the player who may play it leaves the game. The card then stays exiled for good.
 *
 * The entries are never changed in place: every change makes a new list (and a new entry), so a copy of the game
 * (GameCore.clone copies lists shallowly) never shares a change with the game.
 */
import { CardDef } from '../cards/cards';
import type { GameCore } from './game-core';
import type {
  GameEvent,
  PlayableExileCard,
  PlayableExileCost,
  PlayableExileDuration,
} from '../../shared/game-log-types';

/** A player as one game sees it: ourselves, or an opponent by its slot. */
export type PlayerOfGame = 'us' | number;

/** One card on the playable exile and the terms it may be played on. */
export interface PlayableExileEntry {
  readonly card: CardDef;
  /** Whose card it is: an opponent's card returns to its owner's exile, not ours. */
  readonly owner: PlayerOfGame;
  readonly playableBy: PlayerOfGame | 'everyone';
  readonly cost: PlayableExileCost;
  /** May it be played as a land (with a land drop), or only cast? */
  readonly mayPlayLands: boolean;
  readonly duration: PlayableExileDuration;
  /** The card whose effect exiled it. */
  readonly source: string;
  /** The cards one effect exiled together share a group (GameCore.playableExileGroupsMade). */
  readonly group: number;
}

/** What an effect says about every card it exiles together. */
export type PlayableExileTerms = Omit<PlayableExileEntry, 'card' | 'group'>;

/**
 * Exiles a group of cards that may be played on these terms, and returns the group's number. Our own cards must
 * already be taken out of their zone (takeTopCardsOfLibrary and the like): they are put into our exile here, so the
 * log records the move. Another player's cards are in their owner's exile already: only the entries are added.
 */
export function exileAsPlayable(
  game: GameCore<unknown>,
  cards: CardDef[],
  terms: PlayableExileTerms,
): number {
  const group = ++game.playableExileGroupsMade;
  if (terms.owner === 'us') game.putCards(cards, 'exile');
  game.playableExile = [
    ...game.playableExile,
    ...cards.map((card) => ({ ...terms, card, group })),
  ];
  game.sayEvent(
    'note',
    `${terms.source} exiles`,
    cards,
    `(${describeTerms(game, terms)})`,
  );
  markPlayableExileChange(game, 'exiled', terms.source, group, cards);
  return group;
}

/** The entries we may play now: ours to play, and their owner and player still in the game. */
export function entriesPlayableFromExile(
  game: GameCore<unknown>,
): PlayableExileEntry[] {
  return game.playableExile.filter(
    (entry) =>
      (entry.playableBy === 'us' || entry.playableBy === 'everyone') &&
      isStillPlayable(game, entry),
  );
}

/** Takes an entry off the playable exile as its card is played (the card's move is the caster's). */
export function removePlayableExileEntry(
  game: GameCore<unknown>,
  entryToRemove: PlayableExileEntry,
): void {
  game.playableExile = game.playableExile.filter(
    (entry) => entry !== entryToRemove,
  );
}

/** The effect that exiled this group has finished resolving: its 'now' cards not played stay exiled for good. */
export function endPlayableExileGroup(
  game: GameCore<unknown>,
  group: number,
): void {
  dropEntries(
    game,
    (entry) => entry.group === group && entry.duration === 'now',
  );
}

/**
 * Our turn ends (its cleanup): each counter of our turn ends goes down by one, and the entries at 0 end. So do the
 * entries whose owner or player has left the game. Their cards stay exiled for good.
 */
export function expirePlayableExileAtEndOfOurTurn(
  game: GameCore<unknown>,
): void {
  if (!game.playableExile.length) return;
  game.playableExile = game.playableExile.map((entry) =>
    typeof entry.duration === 'number'
      ? { ...entry, duration: entry.duration - 1 }
      : entry,
  );
  dropEntries(
    game,
    (entry) => entry.duration === 0 || !isStillPlayable(game, entry),
  );
}

/** Puts the playable exile on a log line about this game's player, when it isn't empty. */
export function addPlayableExileToEvent(
  game: GameCore<unknown>,
  event: GameEvent,
): void {
  if (!game.playableExile.length) return;
  event.playableExile = game.playableExile.map((entry) =>
    describeEntryForLog(game, entry),
  );
}

/** Is the card's owner, and the player who may play it, still in the game? */
function isStillPlayable(
  game: GameCore<unknown>,
  entry: PlayableExileEntry,
): boolean {
  const isInGame = (player: PlayerOfGame | 'everyone') =>
    player === 'us' || player === 'everyone'
      ? !game.died
      : game.isOpponentAlive(player);
  return isInGame(entry.owner) && isInGame(entry.playableBy);
}

/** Drops the entries that match, and logs each group's cards that may no longer be played. */
function dropEntries(
  game: GameCore<unknown>,
  shouldDrop: (entry: PlayableExileEntry) => boolean,
): void {
  const dropped = game.playableExile.filter(shouldDrop);
  if (!dropped.length) return;
  game.playableExile = game.playableExile.filter((entry) => !shouldDrop(entry));
  const groups = [...new Set(dropped.map((entry) => entry.group))];
  for (const group of groups) {
    const entriesOfGroup = dropped.filter((entry) => entry.group === group);
    const cards = entriesOfGroup.map((entry) => entry.card);
    const source = entriesOfGroup[0].source;
    game.sayEvent('note', `no longer playable, exiled by ${source}:`, cards);
    markPlayableExileChange(game, 'expired', source, group, cards);
  }
}

/** Marks the log line just written as the one where a group entered or left the playable exile. */
function markPlayableExileChange(
  game: GameCore<unknown>,
  change: 'exiled' | 'expired',
  source: string,
  group: number,
  cards: CardDef[],
): void {
  if (!game.verbose) return;
  game.log[game.log.length - 1].playableExileChange = {
    change,
    source,
    group,
    cards: cards.map((card) => card.logName),
  };
}

/** "may cast them now, free", "may play them until the end of our next turn" */
function describeTerms(
  game: GameCore<unknown>,
  terms: PlayableExileTerms,
): string {
  const play = terms.mayPlayLands ? 'play' : 'cast';
  const duration = terms.duration;
  const when =
    duration === 'now'
      ? 'now'
      : duration === 'while it stays exiled'
        ? 'while they stay exiled'
        : duration === 1
          ? 'this turn'
          : duration === 2
            ? 'until the end of our next turn'
            : `for ${duration} of our turns`;
  const cost =
    terms.cost === 'free'
      ? ', free'
      : terms.cost === 'any type of mana'
        ? ', with mana of any type'
        : '';
  const whoMay =
    terms.playableBy === 'us'
      ? 'may'
      : terms.playableBy === 'everyone'
        ? 'anyone may'
        : `${game.opponentName(terms.playableBy)} may`;
  return `${whoMay} ${play} them ${when}${cost}`;
}

/** An entry as the log writes it: players by the names the log gives them. */
function describeEntryForLog(
  game: GameCore<unknown>,
  entry: PlayableExileEntry,
): PlayableExileCard {
  const logged: PlayableExileCard = {
    card: entry.card.logName,
    cost: entry.cost,
    mayPlayLands: entry.mayPlayLands,
    duration: entry.duration,
    source: entry.source,
    group: entry.group,
  };
  if (entry.owner !== 'us') logged.owner = game.opponentName(entry.owner);
  if (entry.playableBy === 'everyone') logged.playableBy = 'everyone';
  else if (entry.playableBy !== 'us')
    logged.playableBy = game.opponentName(entry.playableBy);
  return logged;
}
