/** The tables printed after a simulation: kill turns of one list, a comparison of lists, --diag and --hands. */
import * as path from 'path';
import * as C from '../cards/cards';
import { Config } from '../game/game-types';
import { Deck, DiagRow, KillTurns } from '../run/runner';
import type { KillKind, Table } from '../../shared/run-types';
import type {
  DiagReport,
  HandFeatureRow,
  HandsByLandsRow,
  HandsReport,
  KillTurnReport,
  OpeningHandCard,
} from '../../shared/report-types';

export type { Table };

const KILL_KINDS: readonly KillKind[] = ['any', 'protected'];

/** What the two numbers a game returns mean, when the deck doesn't say: [long name, short column name] for each. */
const DEFAULT_METRICS: [[string, string], [string, string]] = [
  ['Win possible (any)', ''],
  ['Win with counter backup', 'backup'],
];

export function table(results: KillTurns[], maxTurn: number): Table {
  const gameCount = results.length;
  const table: Table = {
    percentOnTurn: { any: [], protected: [] },
    averageTurn: { any: NaN, protected: NaN },
    percentKilled: { any: 0, protected: 0 },
  };
  KILL_KINDS.forEach((kind, kindIndex) => {
    const killTurns = results.map((result) => result[kindIndex]);
    for (let turn = 0; turn <= maxTurn; turn++)
      table.percentOnTurn[kind][turn] =
        (killTurns.filter((killTurn) => killTurn === turn).length / gameCount) *
        100;
    const turnsOfKills = killTurns.filter(
      (killTurn): killTurn is number => killTurn !== null,
    );
    table.averageTurn[kind] = turnsOfKills.length
      ? turnsOfKills.reduce((sum, turn) => sum + turn, 0) / turnsOfKills.length
      : NaN;
    table.percentKilled[kind] = (turnsOfKills.length / gameCount) * 100;
  });
  return table;
}

/** % of games with a kill by this turn. */
const percentByTurn = (table: Table, kind: KillKind, turn: number) =>
  table.percentOnTurn[kind]
    .slice(1, turn + 1)
    .reduce((total, value) => total + value, 0);

/** How far apart two win rates must be, in percentage points, before it is more than luck. */
const noisePoints = (gameCount: number) =>
  2 * Math.sqrt(0.25 / gameCount) * 100 * 1.41;

const oneDecimal = (x: number) => x.toFixed(1);
const padLeft = (text: string, width: number) => text.padStart(width);

export function printSingle(
  name: string,
  table: Table,
  config: Config,
  gameCount: number,
  metrics = DEFAULT_METRICS,
): void {
  const maxTurn = config.max_turn as number;
  console.log(
    `\n${name}  (${gameCount} games, ${config.opponents} goldfish opponents at ${config.opp_life} life)`,
  );
  console.log(`            |   ${metrics[0][0].padEnd(22)}|  ${metrics[1][0]}`);
  console.log('  Turn      |   on turn   by turn     |   on turn   by turn');
  console.log(
    '  ----------+-------------------------+-------------------------',
  );
  let anyByTurn = 0;
  let protectedByTurn = 0;
  for (let turn = 1; turn <= maxTurn; turn++) {
    const anyOnTurn = table.percentOnTurn.any[turn];
    const protectedOnTurn = table.percentOnTurn.protected[turn];
    anyByTurn += anyOnTurn;
    protectedByTurn += protectedOnTurn;
    if (turn < 3 && anyOnTurn === 0 && protectedOnTurn === 0) continue;
    console.log(
      `  Turn ${String(turn).padEnd(4)} |   ${padLeft(oneDecimal(anyOnTurn), 6)}%   ${padLeft(oneDecimal(anyByTurn), 6)}%    |   ${padLeft(oneDecimal(protectedOnTurn), 6)}%   ${padLeft(oneDecimal(protectedByTurn), 6)}%`,
    );
  }
  console.log(
    '  ----------+-------------------------+-------------------------',
  );
  console.log(
    `  Avg turn  |   ${padLeft(table.averageTurn.any.toFixed(2), 6)}               |   ${padLeft(table.averageTurn.protected.toFixed(2), 6)}   (games that won by T${maxTurn})`,
  );
  console.log(
    `  No win T${maxTurn}|   ${padLeft(oneDecimal(100 - table.percentKilled.any), 6)}%              |   ${padLeft(oneDecimal(100 - table.percentKilled.protected), 6)}%`,
  );
}

/** The data of a comparison (or of one list): what `printCompare` prints and the page shows. The first list is the base. */
export function buildKillTurnReport(
  listLabels: string[],
  tables: Table[],
  config: Config,
  gameCount: number,
  metrics = DEFAULT_METRICS,
  compareTurns?: number[],
): KillTurnReport {
  const maxTurn = config.max_turn as number;
  return {
    kind: 'kill-turns',
    gameCount,
    maxTurn,
    opponents: config.opponents as number,
    opponentLife: config.opp_life as number,
    resultNames: metrics,
    compareTurns: compareTurns ?? [6, 7, maxTurn],
    noisePoints: noisePoints(gameCount),
    rows: listLabels.map((label, index) => ({
      label: path.basename(label),
      table: tables[index],
    })),
  };
}

/** First list is the base; every other list is shown as a difference to it. */
export function printCompare(report: KillTurnReport): void {
  const { maxTurn, compareTurns, resultNames, rows } = report;
  const anyPrefix = resultNames[0][1] ? resultNames[0][1] + ' ' : '';
  const protectedPrefix = resultNames[1][1] + ' ';
  const secondLastTurn = compareTurns[compareTurns.length - 2];
  const columns = (
    [
      ...compareTurns.map((turn) => [`${anyPrefix}by T${turn}`, 'any', turn]),
      [`${protectedPrefix}T${secondLastTurn}`, 'protected', secondLastTurn],
      [`${protectedPrefix}T${maxTurn}`, 'protected', maxTurn],
    ] as [string, KillKind, number][]
  ).filter(([, , turn]) => turn <= maxTurn);
  const baseTable = rows[0].table;
  const nameWidth = Math.max(24, ...rows.map((row) => row.label.length + 1));
  console.log(
    `
${report.gameCount} games each, same seeds. Difference to ${rows[0].label} in brackets ` +
      `(about +/-${oneDecimal(report.noisePoints)} is noise).`,
  );
  console.log(
    `${'list'.padEnd(nameWidth)} ` +
      columns.map(([title]) => padLeft(title, 13)).join(' ') +
      ` ${padLeft('avg turn', 9)}`,
  );
  for (const { label, table: listTable } of rows) {
    const cells = columns.map(([, kind, turn]) => {
      const percent = percentByTurn(listTable, kind, turn);
      const difference = percent - percentByTurn(baseTable, kind, turn);
      return (
        padLeft(oneDecimal(percent), 5) +
        (listTable === baseTable
          ? ''
          : ` (${(difference >= 0 ? '+' : '') + oneDecimal(difference)})`.padStart(
              7,
            ))
      );
    });
    console.log(
      `${label.padEnd(nameWidth)} ` +
        cells.map((cell) => padLeft(cell, 13)).join(' ') +
        ` ${padLeft(listTable.averageTurn.any.toFixed(2), 9)}`,
    );
  }
}

/** Every deck's --diag ends with how its kill lines did when played for real (engine/game/kill-line.ts). */
const KILL_LINE_METRICS = [
  {
    label: 'Kill misses (lines the game could not play)',
    unit: 'n' as const,
    measure: (rows: DiagRow[]) => sumOf(rows, 'killMisses'),
  },
  {
    label: 'Kill chance fails (average lines fell short)',
    unit: 'n' as const,
    measure: (rows: DiagRow[]) => sumOf(rows, 'killChanceFails'),
  },
];

function sumOf(rows: DiagRow[], field: string): number {
  return rows.reduce((total, row) => total + (row[field] ?? 0), 0);
}

/** --diag as data: the deck's own measures for each list, on the same seeds. The first list is the base. */
export function buildDiagReport(
  deck: Deck,
  listNames: string[],
  rowsPerList: DiagRow[][],
  gameCount: number,
): DiagReport {
  const metrics = [...(deck.diagMetrics ?? []), ...KILL_LINE_METRICS];
  return {
    kind: 'diag',
    gameCount,
    measures: metrics.map(({ label, unit }) => ({ label, unit })),
    rows: listNames.map((label, listIndex) => ({
      label,
      values: metrics.map((metric) => metric.measure(rowsPerList[listIndex])),
    })),
  };
}

/** --diag: the deck's own measures for each list (differences to the first list in brackets). */
export function printDiag(report: DiagReport): void {
  const labelWidth =
    Math.max(...report.measures.map((measure) => measure.label.length)) + 2;
  console.log(`${report.gameCount} games each, same seeds. Noise: about +/-2 points for a %, +/-0.1 for a turn.
`);
  console.log(
    ''.padEnd(labelWidth) +
      report.rows.map((row) => row.label.slice(0, 18).padStart(18)).join(''),
  );
  report.measures.forEach((measure, measureIndex) => {
    const baseValue = report.rows[0].values[measureIndex];
    const decimals = measure.unit === '%' ? 1 : 2;
    const cells = report.rows.map((row, rowIndex) => {
      const value = row.values[measureIndex];
      const difference = value - baseValue;
      const differenceText =
        rowIndex === 0
          ? ''
          : ` (${difference >= 0 ? '+' : ''}${difference.toFixed(decimals)})`;
      return (value.toFixed(decimals) + differenceText).padStart(18);
    });
    console.log(measure.label.padEnd(labelWidth) + cells.join(''));
  });
}

// ================================================================ --hands

/** One game's opening hand and the turn the game was won (null = not won). */
export type HandResult = [number | null, string[]];

interface OpeningHand {
  turn: number; // the turn the game was won (or the "no win" turn)
  cardNames: string[];
  lands: number;
}

/** A card needs this many hands before it says anything. */
const MIN_HANDS_WITH_CARD = 150;

const mean = (numbers: number[]): number | null =>
  numbers.length
    ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length
    : null;
const percentWinningBy = (turns: number[], turn: number): number | null =>
  turns.length
    ? (100 * turns.filter((x) => x <= turn).length) / turns.length
    : null;
const fixed1 = (x: number | null, width = 5) =>
  (x === null ? '-' : x.toFixed(1)).padStart(width);
const fixed2 = (x: number | null, width = 5) =>
  (x === null ? '-' : x.toFixed(2)).padStart(width);

/**
 * --hands as data: how opening hands do, by land count and by what is in them (no mulligans; the sim's keep rule is
 * 2-5 lands). `handsOfSeven` are raw opening sevens, `handsOfSix` are a mulligan to six.
 */
export function buildHandsReport(
  deck: Deck,
  handsOfSeven: HandResult[],
  handsOfSix: HandResult[],
  config: Config,
): HandsReport {
  const noWinTurn = (config.max_turn as number) + 1; // a game with no win counts as this turn
  const winByTurn = deck.rankTurn ?? 7;
  const turnOf = (winTurn: number | null) =>
    winTurn === null ? noWinTurn : winTurn;
  const landCount = (cardNames: string[]) =>
    cardNames
      .map((name) => C.get(name))
      .filter((card) => card.land !== null || card.mdfcLand !== null).length;
  const hands = handsOfSeven.map(([winTurn, cardNames]) => ({
    turn: turnOf(winTurn),
    cardNames,
    lands: landCount(cardNames),
  }));
  const keptHands = hands.filter((hand) => hand.lands >= 2 && hand.lands <= 5);
  const turnsOfSix = handsOfSix.map(([winTurn]) => turnOf(winTurn));
  return {
    kind: 'hands',
    gameCount: hands.length,
    noWinTurn,
    winByTurn,
    byLandCount: handsByLandCount(hands, keptHands, winByTurn),
    mulliganToSix: {
      averageTurn: mean(turnsOfSix),
      winByPercent: percentWinningBy(turnsOfSix, winByTurn),
    },
    allSevensAverageTurn: mean(hands.map((hand) => hand.turn)),
    features: handFeatureRows(deck, keptHands),
    cardsInOpeningHand: cardsInOpeningHand(keptHands),
  };
}

function handsByLandCount(
  hands: OpeningHand[],
  keptHands: OpeningHand[],
  winByTurn: number,
): HandsByLandsRow[] {
  const rowOf = (lands: string, group: OpeningHand[]): HandsByLandsRow => {
    const turns = group.map((hand) => hand.turn);
    return {
      lands,
      sharePercent: (100 * group.length) / hands.length,
      averageTurn: mean(turns),
      winByPercent: percentWinningBy(turns, winByTurn),
    };
  };
  const rows = [0, 1, 2, 3, 4, 5, 6, 7].map((lands) =>
    rowOf(
      String(lands),
      hands.filter((hand) => hand.lands === lands),
    ),
  );
  return [...rows, rowOf('2-5', keptHands)];
}

/** Yes/no questions about the hand (the deck's own, and a few that fit every deck): how much sooner it wins with them. */
function handFeatureRows(
  deck: Deck,
  keptHands: OpeningHand[],
): HandFeatureRow[] {
  const isSpell = (card: C.CardDef) =>
    card.land === null && card.mdfcLand === null;
  const genericFeatures: {
    label: string;
    matches: (hand: C.CardDef[]) => boolean;
  }[] = [
    {
      label: 'a spell costing 1-2',
      matches: (hand) =>
        hand.some(
          (card) => isSpell(card) && card.manaValue >= 1 && card.manaValue <= 2,
        ),
    },
    {
      label: 'two or more spells costing 1-3',
      matches: (hand) =>
        hand.filter(
          (card) => isSpell(card) && card.manaValue >= 1 && card.manaValue <= 3,
        ).length >= 2,
    },
    {
      label: 'no spell costing 3 or less',
      matches: (hand) =>
        !hand.some((card) => isSpell(card) && card.manaValue <= 3),
    },
  ];
  const cardsOf = (hand: OpeningHand) =>
    hand.cardNames.map((name) => C.get(name));
  return [...genericFeatures, ...(deck.handFeatures ?? [])].map((feature) => {
    const withFeature = keptHands.filter((openingHand) =>
      feature.matches(cardsOf(openingHand)),
    );
    const withoutFeature = keptHands.filter(
      (openingHand) => !feature.matches(cardsOf(openingHand)),
    );
    const turnsWith = mean(withFeature.map((openingHand) => openingHand.turn));
    const turnsWithout = mean(
      withoutFeature.map((openingHand) => openingHand.turn),
    );
    return {
      label: feature.label,
      sharePercent: keptHands.length
        ? (100 * withFeature.length) / keptHands.length
        : null,
      averageTurnWith: turnsWith,
      averageTurnWithout: turnsWithout,
      gain:
        turnsWith === null || turnsWithout === null
          ? null
          : turnsWithout - turnsWith,
    };
  });
}

/** Cards in the opening hand (2-5 lands, nonlands): how much sooner you win with the card in your first 7. */
function cardsInOpeningHand(keptHands: OpeningHand[]): OpeningHandCard[] {
  const cardNames = new Set<string>();
  for (const hand of keptHands)
    for (const name of hand.cardNames)
      if (C.get(name).land === null) cardNames.add(name);
  const rows: OpeningHandCard[] = [];
  for (const name of cardNames) {
    const turnsWith = keptHands
      .filter((openingHand) => openingHand.cardNames.includes(name))
      .map((openingHand) => openingHand.turn);
    const turnsWithout = keptHands
      .filter((openingHand) => !openingHand.cardNames.includes(name))
      .map((openingHand) => openingHand.turn);
    if (turnsWith.length >= MIN_HANDS_WITH_CARD)
      rows.push({
        card: name,
        handCount: turnsWith.length,
        turnsSooner: mean(turnsWithout)! - mean(turnsWith)!,
      });
  }
  return rows.sort((first, second) => second.turnsSooner - first.turnsSooner);
}

export function printHandsReport(report: HandsReport): void {
  const { noWinTurn, winByTurn, byLandCount, mulliganToSix } = report;
  console.log(
    `${report.gameCount} raw opening hands of 7 (no mulligans). "avg turn" = the turn you win (no win by turn ${noWinTurn - 1} counts as ${noWinTurn}); "win by T${winByTurn}" in %. Lower avg turn is better.\n`,
  );
  console.log('lands in the 7   share    avg turn   win by T' + winByTurn);
  for (const row of byLandCount) {
    const numbers = `${fixed1(row.sharePercent)}%   ${fixed2(row.averageTurn, 6)}     ${fixed1(row.winByPercent)}`;
    console.log(
      row.lands === '2-5'
        ? `  2-5 lands (the sim's keep rule)  ${numbers}`
        : `  ${row.lands} lands      ${numbers}`,
    );
  }
  console.log(
    `  a mulligan to 6 (draw 7, bottom the worst, kept whatever it is): avg turn ${fixed2(mulliganToSix.averageTurn)}, win by T${winByTurn} ${fixed1(mulliganToSix.winByPercent)}%`,
  );
  console.log(
    `  all raw 7s (what the free mulligan gives, before any further mulligan): avg turn ${fixed2(report.allSevensAverageTurn)}`,
  );
  printHandFeatures(report.features);
  printCardsInOpeningHand(report.cardsInOpeningHand);
}

function printHandFeatures(features: HandFeatureRow[]): void {
  console.log(
    `\nAmong hands with 2-5 lands (avg turn; a difference under about 0.1 is noise):`,
  );
  console.log('feature'.padEnd(64) + 'share   with     without  gain');
  for (const feature of features) {
    const { gain } = feature;
    const gainText =
      gain === null ? 'NaN' : (gain >= 0 ? '+' : '') + gain.toFixed(2);
    console.log(
      feature.label.padEnd(64) +
        `${fixed1(feature.sharePercent)}%  ${fixed2(feature.averageTurnWith, 6)}  ${fixed2(feature.averageTurnWithout, 6)}  ${gainText}`,
    );
  }
}

function printCardsInOpeningHand(cards: OpeningHandCard[]): void {
  const show = ({ card, handCount, turnsSooner }: OpeningHandCard) =>
    console.log(
      `  ${card.padEnd(40)} in ${String(handCount).padStart(5)} hands  ${(turnsSooner >= 0 ? '+' : '') + turnsSooner.toFixed(2)} turns sooner`,
    );
  console.log('\nCards that help most in the opening 7 (2-5 land hands):');
  cards.slice(0, 14).forEach(show);
  console.log('Cards that help least (or are a drag) in the opening 7:');
  cards.slice(-8).forEach(show);
}
