import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  applyEach,
  form,
  FormField,
  FormRoot,
  max,
  min,
  required,
  schema,
  validate,
} from '@angular/forms/signals';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckbox } from '@angular/material/checkbox';
import {
  MatError,
  MatFormField,
  MatHint,
  MatLabel,
  MatSuffix,
} from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatOption, MatSelect } from '@angular/material/select';
import { Router } from '@angular/router';
import type {
  DeckSummary,
  PowerMode,
  RunRequest,
} from '../../../../../api-types';
import { ApiService } from '../../core/api';
import { CurrentRunService } from '../../core/current-run';
import { HelpIcon } from '../../shared/help-icon/help-icon';
import { PowerModePicker } from '../../shared/power-mode-picker/power-mode-picker';
import { RunProgress } from '../../shared/run-progress/run-progress';
import { goldfishSettingHelp } from '../../shared/setting-help/setting-help';
import type { RunState } from '../../../../../api-types';
import { CutPicker } from './cut-picker';
import { GoldfishResult, goldfishRunFolders } from './goldfish-result';
import { HandsResult } from './hands-result';
import { RankResult } from './rank-result';

/** The most games the server plays in one run (app/server/run-requests.ts). */
const MOST_GAMES = 50_000;
const MOST_TURNS = 50;
const DEFAULT_GAMES = 5_000;
/** The deck setting that --turns changes: the form shows it as "Turns", not among the other settings. */
const TURNS_SETTING = 'max_turn';

/** What the form runs: kill turns (compare lists, --diag), --rank, --cut or --hands. */
type SimulateMode = 'kills' | 'rank' | 'cut' | 'hands';

const MODE_DESCRIPTIONS: Record<SimulateMode, string> = {
  kills: 'On which turn the deck wins; compare lists or changed settings.',
  rank: 'Which cards help most when seen early (--rank).',
  cut: 'Each card you pick replaced by a basic land, against the list as it is (--cut).',
  hands:
    'How opening hands do (--hands): each game plays a seven and a mulligan to six.',
};

function modeOf(modeText: string | undefined): SimulateMode {
  return modeText === 'rank' || modeText === 'cut' || modeText === 'hands'
    ? modeText
    : 'kills';
}

/** The form's model. Settings are split by type, so a number field and a checkbox each get a plain value. */
interface SimulateFormModel {
  mode: SimulateMode;
  deck: string;
  /** List files, relative to the deck folder; the first is the base. */
  lists: string[];
  games: number;
  turns: number;
  numberSettings: { name: string; value: number }[];
  switchSettings: { name: string; isOn: boolean }[];
  diag: boolean;
  /** --cut: the cards to cut and the basic land that replaces them. */
  cutCards: string[];
  replacement: string;
  powerMode: PowerMode;
}

/** What the server accepts (app/server/run-requests.ts checks the same). */
const SIMULATE_FORM_RULES = schema<SimulateFormModel>((path) => {
  required(path.deck, { message: 'Choose a deck' });
  applyEach(path.lists, (listPath) =>
    required(listPath, { message: 'Choose a list' }),
  );
  validate(path.lists, ({ value, valueOf }) => {
    const lists = value();
    // only a kill-turn run takes several lists; the others play the first
    return valueOf(path.mode) === 'kills' && new Set(lists).size < lists.length
      ? { kind: 'repeated', message: 'A list is chosen twice' }
      : undefined;
  });
  validate(path.cutCards, ({ value, valueOf }) =>
    valueOf(path.mode) === 'cut' &&
    (value().length === 0 || valueOf(path.replacement) === '')
      ? { kind: 'nothing-to-cut', message: 'Pick a card to cut' }
      : undefined,
  );
  required(path.games, { message: 'How many games?' });
  min(path.games, 1, { message: 'At least 1 game' });
  max(path.games, MOST_GAMES, {
    message: `At most ${MOST_GAMES.toLocaleString('en')} games`,
  });
  required(path.turns, { message: 'How many turns?' });
  min(path.turns, 1, { message: 'At least 1 turn' });
  max(path.turns, MOST_TURNS, { message: `At most ${MOST_TURNS} turns` });
  applyEach(path.numberSettings, (settingPath) =>
    validate(settingPath.value, ({ value }) =>
      Number.isFinite(value())
        ? undefined
        : { kind: 'not-a-number', message: 'A number' },
    ),
  );
});

/**
 * Simulate: run one deck with one or more lists (the first is the base the others are compared to), follow the run
 * and read its result. The deck and lists can come from the query string (`?deck=gale&lists=decklist.txt`, from the
 * deck page); with `compare=1` a second list is added to compare with. `mode` picks what to run (--rank, --cut and
 * --hands play only the first list).
 */
@Component({
  selector: 'app-simulate',
  imports: [
    CutPicker,
    FormField,
    FormRoot,
    GoldfishResult,
    HandsResult,
    HelpIcon,
    MatButton,
    MatButtonToggleModule,
    MatCheckbox,
    MatError,
    MatFormField,
    MatHint,
    MatSuffix,
    MatIcon,
    MatIconButton,
    MatInput,
    MatLabel,
    MatOption,
    MatProgressBar,
    MatSelect,
    RankResult,
    PowerModePicker,
    RunProgress,
  ],
  templateUrl: './simulate.html',
  styleUrl: './simulate.scss',
})
export class Simulate {
  /** From the query string. */
  readonly mode = input<string>();
  readonly deck = input<string>();
  /** One list or several (`lists=a.txt&lists=b.txt`). */
  readonly lists = input<string | string[]>();
  readonly compare = input<string>();

  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  protected readonly currentRun = inject(CurrentRunService);
  protected readonly decks = rxResource({ stream: () => this.api.decks() });

  protected readonly formModel = signal<SimulateFormModel>({
    mode: 'kills',
    deck: '',
    lists: [],
    games: DEFAULT_GAMES,
    turns: 1,
    numberSettings: [],
    switchSettings: [],
    diag: false,
    cutCards: [],
    replacement: '',
    powerMode: 'regular',
  });

  /** `[formRoot]` in the template runs the submission action when the form is sent and valid. */
  protected readonly simulateForm = form(this.formModel, SIMULATE_FORM_RULES, {
    submission: { action: async () => this.startRun() },
  });
  /** The chosen deck; the same object until another deck is chosen, so the effect below runs once per choice. */
  protected readonly chosenDeck = computed(() =>
    this.decks.value()?.find((deck) => deck.name === this.formModel().deck),
  );

  /** The deck's lists that are not chosen yet: what "Add a list" can add. */
  protected readonly unchosenLists = computed(() => {
    const chosen = this.formModel().lists;
    return (this.chosenDeck()?.lists ?? []).filter(
      (listFile) => !chosen.includes(listFile),
    );
  });

  /** What each setting of the chosen deck means and which decks have it (tooltip and hint), by setting name. */
  protected readonly settingHelp = computed(() => {
    const deck = this.chosenDeck();
    if (!deck) return new Map();
    return new Map(
      deck.settings.map((setting) => [
        setting.name,
        goldfishSettingHelp(deck, setting.name),
      ]),
    );
  });
  protected readonly turnsSetting = TURNS_SETTING;
  protected readonly isKillTurns = computed(
    () => this.formModel().mode === 'kills',
  );
  protected readonly modeDescription = computed(
    () => MODE_DESCRIPTIONS[this.formModel().mode],
  );

  protected readonly goldfishRunFolders = goldfishRunFolders;

  protected deckOf(run: RunState): string {
    return run.request.mode === 'pod' ? '' : run.request.deck;
  }

  protected runTitle({ request }: RunState): string {
    if (request.mode === 'pod') return 'A pod run';
    if (request.mode === 'analyze') return `Analysis of ${request.logFile}`;
    if (request.mode === 'regress')
      return `${request.deck}: regress check (on the deck page)`;
    if (request.mode === 'goldfish')
      return `${request.deck}: ${request.lists.map((list) => this.listLabel(list)).join(', ')}`;
    const what = {
      rank: 'rank cards',
      cut: 'cut test',
      hands: 'opening hands',
    }[request.mode];
    return `${request.deck}: ${this.listLabel(request.list)} (${what})`;
  }

  /** The page shows the last run of one deck; a pod run shows on the Pod page, an analysis and a regress check on
   *  their own pages. */
  protected readonly deckRun = computed(() => {
    const run = this.currentRun.run();
    return run &&
      run.request.mode !== 'pod' &&
      run.request.mode !== 'analyze' &&
      run.request.mode !== 'regress'
      ? run
      : undefined;
  });

  constructor() {
    this.currentRun.refresh();
    effect(() => {
      const mode = modeOf(this.mode());
      untracked(() => this.formModel.update((model) => ({ ...model, mode })));
    });
    effect(() => {
      const decks = this.decks.value();
      if (decks && untracked(() => this.formModel().deck) === '')
        untracked(() => this.fillFromQueryString(decks));
    });
    effect(() => {
      const deck = this.chosenDeck();
      if (deck) untracked(() => this.fitFormToDeck(deck));
    });
  }

  protected listLabel(listFile: string): string {
    return listFile.replace(/\.txt$/, '');
  }

  /** Changes what to run and keeps it in the URL, so a refresh or a link opens the same form. */
  protected chooseMode(mode: SimulateMode): void {
    this.formModel.update((model) => ({ ...model, mode }));
    void this.router.navigate([], {
      queryParams: { mode: mode === 'kills' ? null : mode },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected setCutCards(cutCards: string[]): void {
    this.formModel.update((model) => ({ ...model, cutCards }));
  }

  protected setReplacement(replacement: string): void {
    this.formModel.update((model) => ({ ...model, replacement }));
  }

  protected addList(): void {
    const [nextList] = this.unchosenLists();
    this.formModel.update((model) => ({
      ...model,
      lists: [...model.lists, nextList ?? ''],
    }));
  }

  protected removeList(listIndex: number): void {
    this.formModel.update((model) => ({
      ...model,
      lists: model.lists.filter((_list, index) => index !== listIndex),
    }));
  }

  private async startRun(): Promise<void> {
    const deck = this.chosenDeck();
    if (deck) await this.currentRun.start(this.buildRequest(deck));
  }

  /** The deck and lists the deck page sent; the first deck and its default list otherwise. */
  private fillFromQueryString(decks: DeckSummary[]): void {
    const deck =
      decks.find((summary) => summary.name === this.deck()) ?? decks[0];
    if (!deck) return;
    const askedLists = [this.lists() ?? []]
      .flat()
      .filter((listFile) => deck.lists.includes(listFile));
    const lists = askedLists.length > 0 ? askedLists : [deck.defaultList];
    if (this.compare()) {
      const otherList = deck.lists.find(
        (listFile) => !lists.includes(listFile),
      );
      if (otherList) lists.push(otherList);
    }
    this.formModel.update((model) => ({ ...model, deck: deck.name, lists }));
  }

  /** A new deck: its lists (keeping those it has), its turns and its settings at their defaults. */
  private fitFormToDeck(deck: DeckSummary): void {
    this.formModel.update((model) => {
      const keptLists = model.lists.filter((listFile) =>
        deck.lists.includes(listFile),
      );
      const settings = deck.settings.filter(
        (setting) => setting.name !== TURNS_SETTING,
      );
      return {
        ...model,
        lists: keptLists.length > 0 ? keptLists : [deck.defaultList],
        turns: Number(defaultOf(deck, TURNS_SETTING) ?? 1),
        numberSettings: settings.flatMap((setting) =>
          typeof setting.defaultValue === 'number'
            ? [{ name: setting.name, value: setting.defaultValue }]
            : [],
        ),
        switchSettings: settings.flatMap((setting) =>
          typeof setting.defaultValue === 'boolean'
            ? [{ name: setting.name, isOn: setting.defaultValue }]
            : [],
        ),
        diag: model.diag && deck.hasDiag,
      };
    });
  }

  /** The run request: only the settings and turns that differ from the deck's defaults (as --set and --turns). */
  private buildRequest(deck: DeckSummary): RunRequest {
    const model = this.formModel();
    const settings: Record<string, number | boolean> = {};
    for (const { name, value } of model.numberSettings)
      if (value !== defaultOf(deck, name)) settings[name] = value;
    for (const { name, isOn } of model.switchSettings)
      if (isOn !== defaultOf(deck, name)) settings[name] = isOn;
    const isDefaultTurns = model.turns === defaultOf(deck, TURNS_SETTING);
    const shared = {
      deck: deck.name,
      games: model.games,
      ...(isDefaultTurns ? {} : { turns: model.turns }),
      settings,
      powerMode: model.powerMode,
    };
    if (model.mode === 'cut')
      return {
        ...shared,
        mode: 'cut',
        list: model.lists[0],
        cards: model.cutCards,
        replacement: model.replacement,
      };
    if (model.mode !== 'kills')
      return { ...shared, mode: model.mode, list: model.lists[0] };
    return {
      ...shared,
      mode: 'goldfish',
      lists: model.lists,
      diag: model.diag && deck.hasDiag,
    };
  }
}

function defaultOf(
  deck: DeckSummary,
  settingName: string,
): number | boolean | undefined {
  return deck.settings.find((setting) => setting.name === settingName)
    ?.defaultValue;
}
