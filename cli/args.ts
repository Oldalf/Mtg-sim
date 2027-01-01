/** The command line: every option `npm run sim` understands (see the top of sim.ts and README.md for what they do). */
import { defaultWorkers } from '../engine/run/runner';

export interface Args {
  deck: string; // a deck name, "pod", "cards" or "logs"
  lists: string[]; // decklist files (for the pod: the decks, each as "deck" or "deck:list")
  games: number; // -n
  gamesGiven: boolean; // was -n on the command line? (the pod has its own default)
  workers: number; // -w: worker threads
  workersGiven: boolean;
  eco: boolean; // power-save mode
  superEco: boolean; // power-save mode with a single worker
  dutyPercent: number | null; // --duty: how much of the time the workers are busy (eco mode)
  turns: number | null; // --turns: turns to play
  settings: string[]; // --set key=value, as typed
  trace: number; // --trace: how many games to print play by play
  seed: number; // --seed: the first seed
  seedGiven: boolean;
  tag: string | null; // --tag: the logs viewer shows every game with this tag
  highlights: boolean; // --highlights: the logs viewer shows only the highlights of a game
  showBoard: boolean; // --board: the logs viewer shows the board at the end of each turn
  archidekt: boolean; // --archidekt: the logs viewer prints the game as an Archidekt log
  replay: boolean; // --replay: the logs viewer plays the game again instead of reading the stored log
  showMoves: boolean; // --moves: show the card moves under each line of a traced game
  noLog: boolean; // --no-log: don't write the games to session-logs/
  mode: 'any' | 'protected';
  rank: boolean; // --rank
  rankSave: string | null; // --rank-save: a pod --rank also writes its counts to this file
  rankMerge: boolean; // --rank-merge: the lists are saved pod rankings to put together
  cutCards: string[] | null; // --cut: the cards to cut
  cutReplacement: string; // --replace: what a cut card is replaced with
  analyzeLog: string | null; // --analyze: a game log to check for missed kills
  analyzeList: string | null; // -d: the decklist the logged game was played with
  analyzeRuns: number; // --ai: how many games the analyzer plays from each point
  analyzeBudget: number; // --budget: kill-search effort of the analyzer
  test: boolean; // --test
  testKillMisses: boolean; // off with --no-kill-misses: --test skips its kill-miss check (regress covers it)
  diag: boolean; // --diag
  hands: boolean; // --hands
  regress: string | null; // --regress record | check
}

function defaultArgs(): Args {
  return {
    deck: '',
    lists: [],
    games: 5000,
    gamesGiven: false,
    workers: defaultWorkers(),
    workersGiven: false,
    eco: false,
    superEco: false,
    dutyPercent: null,
    turns: null,
    settings: [],
    trace: 0,
    seed: 1,
    seedGiven: false,
    tag: null,
    highlights: false,
    showBoard: false,
    archidekt: false,
    replay: false,
    showMoves: false,
    noLog: false,
    mode: 'any',
    rank: false,
    rankSave: null,
    rankMerge: false,
    cutCards: null,
    cutReplacement: 'Island',
    analyzeLog: null,
    analyzeList: null,
    analyzeRuns: 200,
    analyzeBudget: 20000,
    test: false,
    testKillMisses: true,
    diag: false,
    hands: false,
    regress: null,
  };
}

export function parseArgs(argv: string[], deckNames: string[]): Args {
  const args = defaultArgs();
  const positional: string[] = [];
  for (let index = 0; index < argv.length; index++) {
    const option = argv[index];
    const nextValue = () => {
      if (index + 1 >= argv.length) throw new Error(`${option} needs a value`);
      return argv[++index];
    };
    const nextNumber = () => parseInt(nextValue(), 10);
    if (option === '-n' || option === '--games') {
      args.games = nextNumber();
      args.gamesGiven = true;
    } else if (option === '-w' || option === '--workers') {
      args.workers = nextNumber();
      args.workersGiven = true;
    } else if (option === '--eco') args.eco = true;
    else if (option === '--super-eco') args.superEco = true;
    else if (option === '--duty') args.dutyPercent = nextNumber();
    else if (option === '--turns') args.turns = nextNumber();
    else if (option === '--set') args.settings.push(nextValue());
    else if (option === '--trace') args.trace = nextNumber();
    else if (option === '--seed') {
      args.seed = nextNumber();
      args.seedGiven = true;
    } else if (option === '--tag') args.tag = nextValue();
    else if (option === '--highlights') args.highlights = true;
    else if (option === '--board') args.showBoard = true;
    else if (option === '--archidekt') args.archidekt = true;
    else if (option === '--replay') args.replay = true;
    else if (option === '--moves') args.showMoves = true;
    else if (option === '--no-log') args.noLog = true;
    else if (option === '--mode')
      args.mode = nextValue() as 'any' | 'protected';
    else if (option === '--rank') args.rank = true;
    else if (option === '--rank-save') args.rankSave = nextValue();
    else if (option === '--rank-merge') args.rankMerge = true;
    else if (option === '--cut') {
      args.cutCards = [];
      while (index + 1 < argv.length && !argv[index + 1].startsWith('-'))
        args.cutCards.push(argv[++index]);
    } else if (option === '--replace') args.cutReplacement = nextValue();
    else if (option === '--analyze') args.analyzeLog = nextValue();
    else if (option === '-d' || option === '--list')
      args.analyzeList = nextValue();
    else if (option === '--ai') args.analyzeRuns = nextNumber();
    else if (option === '--budget') args.analyzeBudget = nextNumber();
    else if (option === '--test') args.test = true;
    else if (option === '--no-kill-misses') args.testKillMisses = false;
    else if (option === '--diag') args.diag = true;
    else if (option === '--hands') args.hands = true;
    else if (option === '--regress') args.regress = nextValue();
    else if (option === '-h' || option === '--help') {
      console.log(
        'usage: npm run sim -- <deck> [lists...] [options]   (see the top of sim.ts / README.md)',
      );
      process.exit(0);
    } else if (option.startsWith('-'))
      throw new Error(`unknown option ${option}`);
    else positional.push(option);
  }
  if (!positional.length)
    throw new Error(`which deck? one of: ${deckNames.join(', ')}`);
  args.deck = positional[0];
  args.lists = positional.slice(1);
  return args;
}

/** Is power-save mode asked for (--eco, --super-eco, or --duty on its own)? */
export function wantsEcoMode(args: Args): boolean {
  return args.eco || args.superEco || args.dutyPercent !== null;
}
