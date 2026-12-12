/**
 * Checks of the playable exile (playable-exile.ts): a group of cards enters with its entries and the log shows it,
 * the counters go down at the end of our turns and the entries end at 0 (the cards stay exiled), 'now' entries end
 * with their effect, an entry of a player who left stops being playable, and a copy of the game shares no change.
 * Playing from it: a permanent and an instant are real casts from exile at the entry's cost ('normal', 'any type of
 * mana', 'free'), a land takes our land drop, a 'now' group plays the deck's choice and skips the rest (a
 * counterspell), and the other entries are candidates of our turn.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Rng } from '../util/rng';
import { Deck } from '../run/runner';
import { boardAt } from '../../shared/game-log-board';
import { goldfishGameLog } from '../game-log/game-log';
import { MoveRecorder } from '../game-log/game-log-moves';
import { PlayableExileTerms } from './playable-exile';
import { Permanent } from './game-types';

const LIBRARY = ['Island', 'Counterspell', 'Brainstorm', 'Ponder', 'Swamp'];

function newGame(allDecks: Record<string, Deck>, isVerbose = false) {
  const deck = allDecks.goldfish;
  const game = new deck.Game(
    [],
    new Array(40).fill('Island'),
    new Rng(1),
    { ...deck.config },
    isVerbose,
  );
  game.library = [...LIBRARY.map((name) => C.get(name)), ...game.library];
  // the log reads the table from here on, with the known library top in it
  if (isVerbose) game.moveRecorder = new MoveRecorder(game);
  return game;
}

/** Harnfel's terms: our own cards, play them this turn. */
const UNTIL_END_OF_TURN: PlayableExileTerms = {
  owner: 'us',
  playableBy: 'us',
  cost: 'normal',
  mayPlayLands: true,
  duration: 1,
  source: 'Harnfel, Horn of Bounty',
};

/** Puts untapped lands onto our battlefield, to pay with. */
function putLands(game: ReturnType<typeof newGame>, names: string[]): void {
  for (const name of names) {
    const card = C.get(name);
    game.putOntoBattlefield(new Permanent(card, card.land));
  }
}

/** Exiles these cards (taken from nowhere: test cards) on the given terms, with Harnfel's by default. */
function exileCards(
  game: ReturnType<typeof newGame>,
  names: string[],
  terms: Partial<PlayableExileTerms> = {},
): number {
  return game.exileAsPlayable(
    names.map((name) => C.get(name)),
    { ...UNTIL_END_OF_TURN, ...terms },
  );
}

const namesOf = (cards: C.CardDef[]) => cards.map((card) => card.name);
const playableNames = (game: ReturnType<typeof newGame>) =>
  game.entriesPlayableFromExile().map((entry) => entry.card.name);

export function runPlayableExileTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const game = newGame(allDecks, true);
    game.turn = 1;
    game.say('start');
    const group = game.exileAsPlayable(
      game.takeTopCardsOfLibrary(2),
      UNTIL_END_OF_TURN,
    );
    check('a group enters: its number', group, 1);
    check('a group enters: the cards are in our exile', namesOf(game.exile), [
      'Island',
      'Counterspell',
    ]);
    check('a group enters: an entry each, playable now', playableNames(game), [
      'Island',
      'Counterspell',
    ]);
    const exiledLine = game.log[game.log.length - 1];
    check(
      'the log: one line for the group',
      exiledLine.text,
      "Harnfel, Horn of Bounty exiles ['Island', 'Counterspell'] (may play them this turn)",
    );
    check('the log: the change on that line', exiledLine.playableExileChange, {
      change: 'exiled',
      source: 'Harnfel, Horn of Bounty',
      group: 1,
      cards: ['Island', 'Counterspell'],
    });
    check(
      'the log: the moves on that line',
      exiledLine.moves.map((move) => `${move.card}; ${move.action}`),
      [
        'Island; moved library => exile',
        'Counterspell; moved library => exile',
      ],
    );
    check(
      'the log: the zone after the line',
      exiledLine.playableExile?.map((entry) => [
        entry.card,
        entry.duration,
        entry.cost,
      ]),
      [
        ['Island', 1, 'normal'],
        ['Counterspell', 1, 'normal'],
      ],
    );
    check(
      'the moves were recorded as they happened',
      game.unrecordedCardMoves,
      [],
    );
    const removed = game.entriesPlayableFromExile()[1];
    game.removePlayableExileEntry(removed);
    check('a played entry is removed', playableNames(game), ['Island']);
    game.expirePlayableExileAtEndOfOurTurn();
    check(
      'this turn only: gone at the end of our turn',
      playableNames(game),
      [],
    );
    check('the card stays exiled for good', namesOf(game.exile), [
      'Island',
      'Counterspell',
    ]);
    const expiredLine = game.log[game.log.length - 1];
    check(
      'the log: the expiry line',
      expiredLine.text,
      "no longer playable, exiled by Harnfel, Horn of Bounty: ['Island']",
    );
    check(
      'the log: the expiry change, and no zone after it',
      [expiredLine.playableExileChange?.change, expiredLine.playableExile],
      ['expired', undefined],
    );
    const gameLog = goldfishGameLog(1, 'goldfish', [], 45, game.log);
    check(
      "the replay's board: the zone after the group's line, and none after the expiry",
      [
        boardAt(gameLog, game.log.indexOf(exiledLine)).at(0)?.playableExile
          ?.length,
        boardAt(gameLog, game.log.length - 1).at(0)?.playableExile,
      ],
      [2, undefined],
    );
  }

  {
    const game = newGame(allDecks);
    game.exileAsPlayable(game.takeTopCardsOfLibrary(1), {
      ...UNTIL_END_OF_TURN,
      duration: 2,
      source: 'The Madcap Jester',
    });
    game.expirePlayableExileAtEndOfOurTurn();
    check(
      'until the end of our next turn: one turn end left after the first',
      game.playableExile.map((entry) => entry.duration),
      [1],
    );
    game.expirePlayableExileAtEndOfOurTurn();
    check(
      'until the end of our next turn: gone after the second',
      playableNames(game),
      [],
    );
  }

  {
    const game = newGame(allDecks);
    const stolenGroup = game.exileAsPlayable(game.takeTopCardsOfLibrary(2), {
      ...UNTIL_END_OF_TURN,
      duration: 'now',
      cost: 'free',
      source: 'Etali, Primal Conqueror',
    });
    game.exileAsPlayable(game.takeTopCardsOfLibrary(1), UNTIL_END_OF_TURN);
    game.endPlayableExileGroup(stolenGroup);
    check(
      "'now': its entries end with the effect, the other group's stay",
      playableNames(game),
      ['Brainstorm'],
    );
  }

  {
    const game = newGame(allDecks);
    const opponentsCard = C.get('Ponder');
    game.exileAsPlayable([opponentsCard], {
      ...UNTIL_END_OF_TURN,
      owner: 1,
      duration: 'while it stays exiled',
      cost: 'any type of mana',
      source: 'Gonti, Lord of Luxury',
    });
    check(
      "an opponent's card is in its owner's exile, not ours",
      game.exile.length,
      0,
    );
    check("an opponent's card is playable", playableNames(game), ['Ponder']);
    game.life[1] = 0;
    check(
      'its owner left the game: no longer playable',
      playableNames(game),
      [],
    );
    game.expirePlayableExileAtEndOfOurTurn();
    check(
      'its owner left the game: the entry ends at our turn end',
      game.playableExile.length,
      0,
    );
  }

  {
    const game = newGame(allDecks);
    game.exileAsPlayable(game.takeTopCardsOfLibrary(2), {
      ...UNTIL_END_OF_TURN,
      duration: 2,
    });
    const copy = game.clone();
    copy.expirePlayableExileAtEndOfOurTurn();
    copy.removePlayableExileEntry(copy.playableExile[0]);
    const copiesGroup = copy.exileAsPlayable(
      copy.takeTopCardsOfLibrary(1),
      UNTIL_END_OF_TURN,
    );
    check(
      "a copy's changes stay in the copy: the game's entries",
      game.playableExile.map((entry) => [entry.card.name, entry.duration]),
      [
        ['Island', 2],
        ['Counterspell', 2],
      ],
    );
    check(
      "a copy's changes stay in the copy: the copy's entries",
      copy.playableExile.map((entry) => [entry.card.name, entry.duration]),
      [
        ['Counterspell', 1],
        ['Brainstorm', 1],
      ],
    );
    check(
      "a copy's changes stay in the copy: group numbers",
      [game.playableExileGroupsMade, copiesGroup],
      [1, 2],
    );
  }

  {
    const game = newGame(allDecks, true);
    game.turn = 1;
    game.step = 'main1';
    putLands(game, ['Island', 'Island']);
    exileCards(game, ['Sol Ring', 'Ponder']);
    const spellsCastBefore = game.spellsCast;
    const ponder = game.playableExile[1];
    check(
      'an instant or sorcery: cast from exile',
      game.playFromPlayableExile(ponder),
      true,
    );
    const castLine = game.log.find((event) =>
      event.text.startsWith('cast Ponder'),
    );
    check(
      'the cast line says from exile and that it was played from the playable exile',
      [castLine?.text.trim(), castLine?.playableExileChange?.change],
      ['cast Ponder (from exile)', 'played'],
    );
    check(
      'a real cast: counted, and the card goes to the graveyard',
      [
        game.spellsCast - spellsCastBefore,
        game.instantsAndSorceriesCastThisTurn,
        namesOf(game.graveyard),
        playableNames(game),
      ],
      [1, 1, ['Ponder'], ['Sol Ring']],
    );
    check(
      'a permanent: cast from exile',
      game.playFromPlayableExile(game.playableExile[0]),
      true,
    );
    check(
      'the permanent is on the battlefield, the exile and the zone are empty',
      [
        game.isOnBattlefield('Sol Ring'),
        game.exile.length,
        game.playableExile.length,
      ],
      [true, 0, 0],
    );
    check(
      'the moves were recorded as they happened (casts)',
      game.unrecordedCardMoves,
      [],
    );
  }

  {
    const castsWith = (
      cost: PlayableExileTerms['cost'],
      lands: string[],
    ): boolean => {
      const game = newGame(allDecks);
      game.step = 'main1';
      putLands(game, lands);
      exileCards(game, ['Counterspell'], { cost });
      // a counterspell is never cast from here: Brainstorm stands in for a blue card
      exileCards(game, ['Brainstorm'], { cost });
      return game.playFromPlayableExile(game.playableExile[1]);
    };
    check(
      "the cost kinds: 'normal' needs blue; 'any type of mana' takes red; 'free' needs no land",
      [
        castsWith('normal', ['Mountain']),
        castsWith('normal', ['Island']),
        castsWith('any type of mana', ['Mountain']),
        castsWith('free', []),
      ],
      [false, true, true, true],
    );
  }

  {
    const game = newGame(allDecks, true);
    game.turn = 1;
    game.step = 'main1';
    exileCards(game, ['Forest', 'Swamp']);
    game.playLand();
    check(
      'a land: our land drop plays it (playLand), from exile',
      game.landsOnBattlefield().length,
      1,
    );
    check(
      'no land drop left: the other land is not playable',
      game.playFromPlayableExile(game.playableExile[0]),
      false,
    );
    const castOnly = newGame(allDecks);
    exileCards(castOnly, ['Forest'], { mayPlayLands: false });
    check(
      'cast only: a land is not played',
      castOnly.playFromPlayableExile(castOnly.playableExile[0]),
      false,
    );
    check(
      'the land line says from exile',
      game.log.some((event) => event.text.startsWith('play land from exile')),
      true,
    );
  }

  {
    const game = newGame(allDecks, true);
    game.turn = 1;
    game.step = 'main1';
    const group = exileCards(game, ['Counterspell', 'Ponder', 'Brainstorm'], {
      duration: 'now',
      cost: 'free',
      source: 'Etali, Primal Conqueror',
    });
    game.playPlayableExileGroupNow(group);
    check(
      "'now': the choice is cast, the counterspell is skipped and stays exiled",
      [
        namesOf(game.graveyard).sort(),
        namesOf(game.exile),
        game.playableExile.length,
      ],
      [['Brainstorm', 'Ponder'], ['Counterspell'], 0],
    );
    const skippedLine = game.log[game.log.length - 1];
    check(
      'the log: the skipped cards',
      [skippedLine.text, skippedLine.playableExileChange?.change],
      [
        "skipped, exiled by Etali, Primal Conqueror: ['Counterspell']",
        'skipped',
      ],
    );
  }

  {
    const game = newGame(allDecks);
    game.step = 'main1';
    putLands(game, ['Island']);
    exileCards(game, ['Ponder', 'Sol Ring']);
    exileCards(game, ['Brainstorm'], { duration: 'now' });
    const candidates = game.playableExileCandidates();
    check(
      "candidates of our turn: what we can pay for, not the 'now' entries",
      candidates.map((candidate) => [
        candidate.score,
        candidate.isInstantOrSorcery,
      ]),
      [
        [30, true],
        [30, false],
      ],
    );
    check(
      'every deck sees them (orderedCandidates)',
      game.orderedCandidates(false).length >= 2,
      true,
    );
    candidates[0].action();
    check('a candidate plays its card', namesOf(game.graveyard), ['Ponder']);
  }

  const wrong = checks
    .map(([label, actual, expected]) => [
      label,
      JSON.stringify(actual),
      JSON.stringify(expected),
    ])
    .filter(([, actual, expected]) => actual !== expected)
    .map(
      ([label, actual, expected]) =>
        `${label}: ${actual}, expected ${expected}`,
    );
  const isGood = wrong.length === 0;
  console.log(
    `${isGood ? 'OK ' : 'BAD'} playable exile: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
