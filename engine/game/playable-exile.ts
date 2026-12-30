/**
 * The playable exile: exiled cards a player may play (Harnfel, Jeska's Will, Etali, later The Madcap Jester and
 * Gonti). The cards themselves are in exile as any exiled card (our own in GameCore.exile, so other exile code keeps
 * working); an entry here is the permission to play one, with its terms: who may play it, what it costs, whether a
 * land may be played, and for how long.
 *
 * Playing a card from it is a real play: a land with our land drop (land-play.ts playLandCard), a spell through the
 * same cast paths as from hand (casting.ts), so the cast triggers, storm counts and a pod's counterspells see it. What
 * to play and in what order is the deck's choice (GameCore.chooseEntriesToPlayFromExile; the default plays what we can
 * pay for, best cardValue first). An effect that lets us cast "now" plays its group at once
 * (playPlayableExileGroupNow); the other entries are candidates of the deck's turn (playableExileCandidates, added to
 * every deck's candidates by GameCore.orderedCandidates).
 *
 * An entry ends when the card is played (playFromPlayableExile), when the effect that exiled it ends ('now':
 * endPlayableExileGroup, the cards left are skipped), when its counter of our turn ends runs out
 * (expirePlayableExileAtEndOfOurTurn), or when its owner or the player who may play it leaves the game. The card then
 * stays exiled for good.
 *
 * The entries are never changed in place: every change makes a new list (and a new entry), so a copy of the game
 * (GameCore.clone copies lists shallowly) never shares a change with the game.
 */
import { CardDef, Cost } from '../cards/cards';
import { COUNTERS } from '../cards/card-facts';
import type { GameCore } from './game-core';
import type { Candidate, CardOfAnotherPlayer } from './game-types';
import { ANSWERS } from './answers';
import { EXTRA_TURN_SPELLS } from '../card-rules/extra-turn-spells';
import { playLandCard } from './land-play';
import {
  canCastAnotherPlayersCard,
  STOLEN_ANSWERS_CAST_FOR_ANOTHER_MODE,
  STOLEN_REMOVAL_CAST_IN_A_POD,
} from './stolen-cards';
import { sortDesc } from '../util/lists';
import type {
  GameEvent,
  PlayableExileCard,
  PlayableExileChange,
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

/** "Exile the top cards of your library. You may play them this turn" (Harnfel, Jeska's Will): our own cards, lands
 *  too, at their mana cost, until the end of this turn. */
export function playThisTurnTerms(source: string): PlayableExileTerms {
  return {
    owner: 'us',
    playableBy: 'us',
    cost: 'normal',
    mayPlayLands: true,
    duration: 1,
    source,
  };
}

/** A card one effect exiled, and whose it is. */
export interface ExiledCardOfPlayer {
  card: CardDef;
  owner: PlayerOfGame;
}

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
  const { owner, ...sharedTerms } = terms;
  return exileGroupAsPlayable(
    game,
    cards.map((card) => ({ card, owner })),
    sharedTerms,
  );
}

/** exileAsPlayable for a group whose cards have several owners (Etali: ours and each opponent's). */
export function exileGroupAsPlayable(
  game: GameCore<unknown>,
  exiled: ExiledCardOfPlayer[],
  terms: Omit<PlayableExileTerms, 'owner'>,
): number {
  const group = ++game.playableExileGroupsMade;
  const cards = exiled.map(({ card }) => card);
  game.putCards(
    exiled.filter(({ owner }) => owner === 'us').map(({ card }) => card),
    'exile',
  );
  game.playableExile = [
    ...game.playableExile,
    ...exiled.map(({ card, owner }) => ({ ...terms, owner, card, group })),
  ];
  countAnotherPlayersCards(game, exiled);
  markNextLogLine(game, 'exiled', terms.source, group, cards);
  game.sayEvent(
    'note',
    `${terms.source} exiles`,
    cards,
    `(${describeTerms(game, terms)})`,
  );
  return group;
}

/** For --diag: the other players' cards put on our playable exile, and those the engine can't cast for us yet. */
function countAnotherPlayersCards(
  game: GameCore<unknown>,
  exiled: ExiledCardOfPlayer[],
): void {
  for (const { card, owner } of exiled) {
    if (owner === 'us') continue;
    game.anotherPlayersCardsExiledForUs++;
    if (!canCastAnotherPlayersCard(card.name))
      game.anotherPlayersCardsWeCantCastYet++;
  }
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

/** The effect that exiled this group has finished resolving: its 'now' cards not played are skipped and stay exiled
 *  for good. */
export function endPlayableExileGroup(
  game: GameCore<unknown>,
  group: number,
): void {
  dropEntries(
    game,
    (entry) => entry.group === group && entry.duration === 'now',
    'skipped',
  );
}

/** The mana cost an entry is cast with before cost changes: its own (null) for 'normal', the same amount of generic
 *  mana for 'any type of mana', nothing for 'free'. */
export function baseCostOf(entry: PlayableExileEntry): Cost | null {
  if (entry.cost === 'normal') return null;
  if (entry.cost === 'free') return new Cost();
  return new Cost(entry.card.cost.manaValue);
}

/** What playing the entry costs now (a land: nothing, it takes a land drop). */
export function costToPlayFromExile(
  game: GameCore<unknown>,
  entry: PlayableExileEntry,
): Cost {
  if (entry.card.land !== null) return new Cost();
  return game.effectiveCost(entry.card, baseCostOf(entry));
}

/**
 * Can we play this entry now? Its card must still be in its owner's exile. A land needs a land drop left; a spell must
 * be castable and paid for. A counterspell or an answer of the answer table (ANSWERS) is never cast from here: nothing
 * of the opponents' is on the stack in our turn, and the engine has no target for it outside a pod's answer windows.
 * Another player's card is cast only when the engine can cast it for us (stolen-cards.ts); its removal only in a pod,
 * with a target among the other opponents' permanents.
 */
export function canPlayFromExileNow(
  game: GameCore<unknown>,
  entry: PlayableExileEntry,
): boolean {
  const card = entry.card;
  if (!entriesPlayableFromExile(game).includes(entry)) return false;
  if (!isInItsOwnersExile(game, entry)) return false;
  if (card.land !== null)
    return entry.mayPlayLands && game.landDropsUsed < game.landDropsAllowed();
  const isAnotherPlayersCard = entry.owner !== 'us';
  const isAnswerWeCast =
    isAnotherPlayersCard && STOLEN_ANSWERS_CAST_FOR_ANOTHER_MODE.has(card.name);
  if (!game.canCastSpells()) return false;
  if (isAnotherPlayersCard && STOLEN_REMOVAL_CAST_IN_A_POD.has(card.name)) {
    if (!game.podHasRemovalTarget(ANSWERS[card.name])) return false;
  } else if (COUNTERS.has(card.name) || (ANSWERS[card.name] && !isAnswerWeCast))
    return false;
  if (
    isAnotherPlayersCard &&
    !canCastAnotherPlayersCard(card.name) &&
    !game.canUseSkippedStolenCard(card)
  )
    return false;
  const cost = costToPlayFromExile(game, entry);
  return (
    game.isSpellAllowedByStax(card, cost, false) &&
    game.canPay(cost, card.isInstantOrSorcery)
  );
}

/** The default choice of what to play from the playable exile and in what order: what we can play now, the card
 *  cardValue likes most first. */
export function entriesWorthPlayingNow(
  game: GameCore<unknown>,
  entries: readonly PlayableExileEntry[],
): PlayableExileEntry[] {
  return sortDesc(
    entries.filter((entry) => canPlayFromExileNow(game, entry)),
    (entry) => game.cardValue(entry.card),
  );
}

/** Plays an entry's card: a land with our land drop, a spell cast from exile at the entry's cost. False (and the entry
 *  kept) when it can't be played now. */
export function playFromPlayableExile(
  game: GameCore<unknown>,
  entry: PlayableExileEntry,
): boolean {
  if (!canPlayFromExileNow(game, entry)) return false;
  if (entry.owner !== 'us') return castAnotherPlayersCard(game, entry);
  const card = entry.card;
  return useEntry(game, entry, () => {
    if (card.land === null) return castSpellOfEntry(game, entry);
    playLandCard(game, card, 'exile');
    return true;
  });
}

/** Casts the entry's spell from our exile at the entry's cost. */
function castSpellOfEntry(
  game: GameCore<unknown>,
  entry: PlayableExileEntry,
): boolean {
  const base = baseCostOf(entry);
  return entry.card.isInstantOrSorcery
    ? game.castInstantOrSorceryFromExile(entry.card, base)
    : game.castPermanentFromExile(entry.card, base);
}

/** Another player's card: it comes from its owner's exile to ours and is cast from there. It goes back to its owner as
 *  it leaves the stack, and a permanent stays theirs (GameCore.anotherPlayersCardBeingCast). A cast that fails sends
 *  it back to its owner's exile. */
function castAnotherPlayersCard(
  game: GameCore<unknown>,
  entry: PlayableExileEntry,
): boolean {
  const card = entry.card;
  game.anotherPlayersCardBeingCast = game.takeCardFromOpponentsExile(
    entry.owner as number,
    card,
  );
  const isCast = useEntry(game, entry, () => castSpellOfEntry(game, entry));
  if (isCast) game.anotherPlayersCardsCast++;
  // (with the card still marked as being cast, putCard sends it to its owner)
  else game.moveCard(card, 'exile', 'exile');
  game.anotherPlayersCardBeingCast = null;
  return isCast;
}

/** Another player's removal we cast (STOLEN_REMOVAL_CAST_IN_A_POD) resolves: it has no rule of its own, so it takes
 *  the other opponents' best permanent the answer table lets it hit. False for any other card. */
export function resolveStolenRemoval(
  game: GameCore<unknown>,
  card: CardDef,
): boolean {
  if (
    game.anotherPlayersCardBeingCast?.card !== card ||
    !STOLEN_REMOVAL_CAST_IN_A_POD.has(card.name)
  )
    return false;
  const removal = ANSWERS[card.name];
  game.podSnipeUpTo(removal, card.name, removal.count ?? 1, 0);
  return true;
}

/** Casts the target entry's spell, then the counterspell entry's on it, both free from the playable exile (real
 *  casts: Birgi, Rionya and storm see both), for what countering our own spell gives us (An Offer You Can't Refuse's
 *  Treasures, Swan Song's Bird). Neither resolves; each goes to its owner's graveyard. The deck picks the pair. */
export function castAndCounterOurOwnSpell(
  game: GameCore<unknown>,
  target: PlayableExileEntry,
  counterspell: PlayableExileEntry,
): void {
  const targetOfAnotherPlayer = castWithoutResolving(game, target);
  const counterspellOfAnotherPlayer = castWithoutResolving(game, counterspell);
  game.say(' ', counterspell.card, 'counters our own', target.card);
  putIntoItsOwnersGraveyard(game, target.card, targetOfAnotherPlayer);
  putIntoItsOwnersGraveyard(
    game,
    counterspell.card,
    counterspellOfAnotherPlayer,
  );
  game.weCounteredOurOwnSpell(counterspell.card, target.card, 0);
}

/** The entry's spell is cast for free and stays on the stack (castAndCounterOurOwnSpell). Returns the card and its
 *  owner when another player owns it. */
function castWithoutResolving(
  game: GameCore<unknown>,
  entry: PlayableExileEntry,
): CardOfAnotherPlayer | null {
  const card = entry.card;
  const ofAnotherPlayer =
    entry.owner === 'us'
      ? null
      : game.takeCardFromOpponentsExile(entry.owner, card);
  removePlayableExileEntry(game, entry);
  markNextLogLine(game, 'played', entry.source, entry.group, [card]);
  game.takeCard(card, 'exile');
  game.sayEvent('cast', 'cast from exile', card);
  game.spellsCast += 1;
  if (card.isInstantOrSorcery) game.onCastInstantOrSorcery(false);
  game.weCastSpellSpending(card, 0);
  if (ofAnotherPlayer) game.anotherPlayersCardsCast++;
  return ofAnotherPlayer;
}

/** A spell leaves the stack for its owner's graveyard (ours, or another player's). */
function putIntoItsOwnersGraveyard(
  game: GameCore<unknown>,
  card: CardDef,
  ofAnotherPlayer: CardOfAnotherPlayer | null,
): void {
  game.anotherPlayersCardBeingCast = ofAnotherPlayer;
  game.putCard(card, 'graveyard');
  game.anotherPlayersCardBeingCast = null;
}

/** Is the entry's card still in its owner's exile (ours, or an opponent's)? */
export function isInItsOwnersExile(
  game: GameCore<unknown>,
  entry: PlayableExileEntry,
): boolean {
  return entry.owner === 'us'
    ? game.exile.includes(entry.card)
    : game.isCardInOpponentsExile(entry.owner, entry.card);
}

/** The entry of the playable exile that lets us cast this card now (ours to play, in our exile), or null. A deck that
 *  casts a card itself (GameCore.castInstantOrSorcery, castPermanent) casts it from there when it isn't in hand. */
export function entryToCastCard(
  game: GameCore<unknown>,
  card: CardDef,
): PlayableExileEntry | null {
  if (!game.playableExile.length || !game.exile.includes(card)) return null;
  return (
    entriesPlayableFromExile(game).find(
      (entry) => entry.card === card && entry.owner === 'us',
    ) ?? null
  );
}

/** Casts an instant or sorcery a deck picked from the playable exile, with the deck's cost, mode and trigger options
 *  (the cost by default the entry's). False (and the entry kept) when it can't be paid. */
export function castInstantOrSorceryOfEntry(
  game: GameCore<unknown>,
  entry: PlayableExileEntry,
  base: Cost | null,
  mode: string | null,
  triggerOptions: Record<string, unknown>,
): boolean {
  return useEntry(game, entry, () =>
    game.castInstantOrSorceryFromExile(
      entry.card,
      base ?? baseCostOf(entry),
      mode,
      triggerOptions,
    ),
  );
}

/** Takes the entry off the playable exile and marks the play's log line, then plays; when the play fails, the entry
 *  is put back. */
function useEntry(
  game: GameCore<unknown>,
  entry: PlayableExileEntry,
  play: () => boolean,
): boolean {
  const entriesBefore = game.playableExile;
  removePlayableExileEntry(game, entry);
  markNextLogLine(game, 'played', entry.source, entry.group, [entry.card]);
  const isPlayed = play();
  if (!isPlayed) {
    game.playableExile = entriesBefore;
    game.playableExileChangeForNextLogLine = null;
  }
  return isPlayed;
}

/** An effect lets us cast its group's cards now: the deck's choice of them is played in its order (each only if it
 *  can still be paid for), then the group ends and the rest is skipped. */
export function playPlayableExileGroupNow(
  game: GameCore<unknown>,
  group: number,
): void {
  const entriesOfGroup = game.playableExile.filter(
    (entry) => entry.group === group,
  );
  for (const entry of game.chooseEntriesToPlayFromExile(entriesOfGroup))
    game.playFromPlayableExile(entry);
  game.endPlayableExileGroup(group);
}

/** The deck's candidates for the entries it may play during its turn (not the 'now' ones: their effect plays them),
 *  scored by GameCore.scoreToPlayFromExile; a score of 0 or less leaves the card out. */
export function playableExileCandidates(game: GameCore<unknown>): Candidate[] {
  if (!game.playableExile.length) return [];
  const entries = game.chooseEntriesToPlayFromExile(
    entriesPlayableFromExile(game).filter((entry) => entry.duration !== 'now'),
  );
  const candidates: Candidate[] = [];
  for (const entry of entries) {
    // cast only when the extra turn wins (extra-turns.ts)
    if (EXTRA_TURN_SPELLS.has(entry.card.name)) continue;
    const score = game.scoreToPlayFromExile(entry);
    if (score <= 0) continue;
    candidates.push({
      score,
      cost: costToPlayFromExile(game, entry),
      isInstantOrSorcery: entry.card.isInstantOrSorcery,
      action: () => game.playFromPlayableExile(entry),
    });
  }
  return candidates;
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
    'expired',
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
  change: 'expired' | 'skipped',
): void {
  const dropped = game.playableExile.filter(shouldDrop);
  if (!dropped.length) return;
  game.playableExile = game.playableExile.filter((entry) => !shouldDrop(entry));
  const groups = [...new Set(dropped.map((entry) => entry.group))];
  for (const group of groups) {
    const entriesOfGroup = dropped.filter((entry) => entry.group === group);
    const cards = entriesOfGroup.map((entry) => entry.card);
    const source = entriesOfGroup[0].source;
    markNextLogLine(game, change, source, group, cards);
    game.sayEvent(
      'note',
      change === 'skipped'
        ? `skipped, exiled by ${source}:`
        : `no longer playable, exiled by ${source}:`,
      cards,
    );
  }
}

/** Marks the next log line as the one where cards entered, left or were played from the playable exile
 *  (GameCore.sayEvent puts it on that line). */
function markNextLogLine(
  game: GameCore<unknown>,
  change: PlayableExileChange['change'],
  source: string,
  group: number,
  cards: CardDef[],
): void {
  if (!game.verbose) return;
  game.playableExileChangeForNextLogLine = {
    change,
    source,
    group,
    cards: cards.map((card) => card.logName),
  };
}

/** "may cast them now, free", "may play them until the end of our next turn" */
function describeTerms(
  game: GameCore<unknown>,
  terms: Omit<PlayableExileTerms, 'owner'>,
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
