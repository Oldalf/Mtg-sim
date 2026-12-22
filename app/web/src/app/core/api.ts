import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type {
  CardDataState,
  CardFactsAnswer,
  CardFactsRequest,
  CardPrintsAnswer,
  CurrentRunAnswer,
  DecklistAnswer,
  DeckPrintsAnswer,
  DecksAnswer,
  GameAnswer,
  GamesAnswer,
  HealthAnswer,
  ImageUpdateState,
  ListCheckAnswer,
  ListTextAnswer,
  LogsAnswer,
  PodRankReport,
  PodRankRunSummary,
  RealLogsAnswer,
  RecordBaselineAnswer,
  RecordBaselineRequest,
  RunReportAnswer,
  RunRequest,
  SaveListRequest,
  SetPrintRequest,
  StartRunAnswer,
} from '../../../../api-types';
import type { TokenFace } from '../../../../../shared/game-log-types';
import { HANDLES_OWN_ERRORS } from './show-http-errors';

/** Which games of a run to list (GET /api/logs/<run>/games). Left out = no filter. */
export interface GamesFilter {
  tag?: string;
  /** A deck's index in the pod, or 'none' for games nobody won. */
  winner?: number | 'none';
  from?: number;
  count?: number;
}

/**
 * The server's API (PLAN.md, "The API"): one typed method per call. An error answer becomes a message on the page
 * by itself (show-http-errors.ts); a caller only handles it when it wants to do more than show it.
 */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  health(): Observable<HealthAnswer> {
    return this.http.get<HealthAnswer>('/api/health');
  }

  /** Every deck. */
  decks(): Observable<DecksAnswer> {
    return this.http.get<DecksAnswer>('/api/decks');
  }

  /** A decklist; `list` is relative to the deck folder (e.g. "lists/proposed.txt"). */
  decklist(deck: string, list: string): Observable<DecklistAnswer> {
    return this.http.get<DecklistAnswer>(
      `/api/decks/${encodeURIComponent(deck)}/lists/${encodeURIComponent(list)}`,
    );
  }

  /** A list file as text, for the editor. */
  listText(deck: string, list: string): Observable<ListTextAnswer> {
    return this.http.get<ListTextAnswer>(
      `/api/decks/${encodeURIComponent(deck)}/list-text/${encodeURIComponent(list)}`,
    );
  }

  /** Reads text being edited as a list and compares it with the list the edit started from; saves nothing. */
  checkList(
    deck: string,
    text: string,
    baseList: string,
  ): Observable<ListCheckAnswer> {
    return this.http.post<ListCheckAnswer>(
      `/api/decks/${encodeURIComponent(deck)}/list-check`,
      { text, baseList },
    );
  }

  /** Saves a list (409 when it exists and `replaceExisting` is false, or a confirm is missing). */
  saveList(deck: string, request: SaveListRequest): Observable<DecklistAnswer> {
    return this.http.post<DecklistAnswer>(
      `/api/decks/${encodeURIComponent(deck)}/list-save`,
      request,
    );
  }

  /** Every print of a card, newest first (503 when Scryfall can't be reached). */
  cardPrints(name: string): Observable<CardPrintsAnswer> {
    return this.http.get<CardPrintsAnswer>('/api/cards/prints', {
      params: { name },
    });
  }

  /** The prints the deck's lists name: card name -> Scryfall id. */
  deckPrints(deck: string): Observable<DeckPrintsAnswer> {
    return this.http.get<DeckPrintsAnswer>(
      `/api/decks/${encodeURIComponent(deck)}/prints`,
    );
  }

  /**
   * Sets a card's print in every list of the deck. A 409 (decklist.txt or lists/proposed.txt need a confirm) is left
   * to the caller, which asks and sends again; the snack bar stays quiet for this call.
   */
  setDeckPrint(
    deck: string,
    request: SetPrintRequest,
  ): Observable<DeckPrintsAnswer> {
    return this.http.post<DeckPrintsAnswer>(
      `/api/decks/${encodeURIComponent(deck)}/prints`,
      request,
      { context: new HttpContext().set(HANDLES_OWN_ERRORS, true) },
    );
  }

  /** Starts a run (409 when one is going). */
  startRun(request: RunRequest): Observable<StartRunAnswer> {
    return this.http.post<StartRunAnswer>('/api/runs', request);
  }

  /** The run in progress, or the last one (null before the first). */
  currentRun(): Observable<CurrentRunAnswer> {
    return this.http.get<CurrentRunAnswer>('/api/runs/current');
  }

  stopCurrentRun(): Observable<CurrentRunAnswer> {
    return this.http.post<CurrentRunAnswer>('/api/runs/current/stop', {});
  }

  /** The run folders of this session. */
  logs(): Observable<LogsAnswer> {
    return this.http.get<LogsAnswer>('/api/logs');
  }

  /** A page of the games of a run, filtered. */
  games(runFolder: string, filter: GamesFilter = {}): Observable<GamesAnswer> {
    let params = new HttpParams();
    for (const [name, value] of Object.entries(filter))
      if (value !== undefined) params = params.set(name, String(value));
    return this.http.get<GamesAnswer>(
      `/api/logs/${encodeURIComponent(runFolder)}/games`,
      { params },
    );
  }

  /** The report a run printed (null when it has none). */
  runReport(runFolder: string): Observable<RunReportAnswer> {
    return this.http.get<RunReportAnswer>(
      `/api/logs/${encodeURIComponent(runFolder)}/report`,
    );
  }

  /** The Scryfall data and the last update or refresh. */
  cardData(): Observable<CardDataState> {
    return this.http.get<CardDataState>('/api/card-data');
  }

  /** Downloads Scryfall's bulk data in the background, then finds the cards that differ. */
  startCardDataUpdate(): Observable<CardDataState> {
    return this.http.post<CardDataState>('/api/card-data/update', {});
  }

  /** Writes data/cards.json from the downloaded data, in the background. */
  startCardDataRefresh(): Observable<CardDataState> {
    return this.http.post<CardDataState>('/api/card-data/refresh', {});
  }

  /** The deck's last regress check (a run of this server) becomes its baseline. */
  recordBaseline(deck: string): Observable<RecordBaselineAnswer> {
    return this.http.post<RecordBaselineAnswer>('/api/regress/record', {
      deck,
    } satisfies RecordBaselineRequest);
  }

  /** The pod runs in session-logs/ that ranked this deck's cards, newest first. */
  podRankRuns(deck: string): Observable<PodRankRunSummary[]> {
    return this.http.get<PodRankRunSummary[]>('/api/pod-rank/runs', {
      params: { deck },
    });
  }

  /** The rank counts of these pod runs added up. */
  mergedPodRank(runFolders: string[]): Observable<PodRankReport> {
    return this.http.get<PodRankReport>('/api/pod-rank', {
      params: { runs: runFolders.join(',') },
    });
  }

  /** One game of a run, with its whole log. */
  game(runFolder: string, seed: number): Observable<GameAnswer> {
    return this.http.get<GameAnswer>(
      `/api/logs/${encodeURIComponent(runFolder)}/games/${seed}`,
    );
  }

  /** The file names of a deck's real Archidekt logs. */
  realLogs(deck: string): Observable<RealLogsAnswer> {
    return this.http.get<RealLogsAnswer>(
      `/api/decks/${encodeURIComponent(deck)}/logs`,
    );
  }

  /** One real Archidekt log, read as a game log. */
  realLog(deck: string, file: string): Observable<GameAnswer> {
    return this.http.get<GameAnswer>(
      `/api/decks/${encodeURIComponent(deck)}/logs/${encodeURIComponent(file)}`,
    );
  }

  /**
   * Where a card's image is (an <img> loads it; 404 when there is none). `print` is the Scryfall id of a specific
   * print; without it the server uses the print it has for the card.
   */
  cardImageUrl(cardName: string, print?: string): string {
    const url = `/api/cards/${encodeURIComponent(cardName)}/image`;
    return print ? `${url}?print=${encodeURIComponent(print)}` : url;
  }

  /** A creature token's art (the artwork alone, for the page's own frame), picked by the server from its face. */
  tokenArtUrl(tokenName: string, face: TokenFace): string {
    const query = new HttpParams({
      fromObject: {
        power: face.power,
        toughness: face.toughness,
        colours: face.colours.join(','),
        keywords: face.keywords.join(','),
      },
    });
    return `/api/tokens/${encodeURIComponent(tokenName)}/art?${query.toString()}`;
  }

  /** The type line and mana cost of each named card that has card data (tokens and unknown names are left out). */
  cardFacts(names: string[]): Observable<CardFactsAnswer> {
    const request: CardFactsRequest = { names };
    return this.http.post<CardFactsAnswer>('/api/cards/facts', request);
  }

  /** How the download of all missing card images is going. */
  imageUpdate(): Observable<ImageUpdateState> {
    return this.http.get<ImageUpdateState>('/api/cards/images/update');
  }

  /** Starts downloading every missing card image (nothing happens when that is already going). */
  startImageUpdate(): Observable<ImageUpdateState> {
    return this.http.post<ImageUpdateState>('/api/cards/images/update', {});
  }
}
