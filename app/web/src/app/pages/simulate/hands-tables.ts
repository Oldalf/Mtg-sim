/**
 * A hands report as the columns and rows of results tables: what the command line prints
 * (engine/tools/report.ts: printHandsReport), as data for the page.
 */
import type { HandsReport, OpeningHandCard } from '../../../../../api-types';
import type { ShownTable } from './report-tables';

/** The command line shows this many of the best and of the worst cards. */
const BEST_CARDS_SHOWN = 14;
const WORST_CARDS_SHOWN = 8;

/** By lands in the seven, then the mulligan to six and all sevens together. */
export function landCountTable(report: HandsReport): ShownTable {
  const { mulliganToSix } = report;
  return {
    columns: [
      { label: 'Share', unit: '%' },
      { label: 'Average turn', unit: 'turn' },
      { label: `Win by T${report.winByTurn}`, unit: '%' },
    ],
    rows: [
      ...report.byLandCount.map((row) => ({
        label:
          row.lands === '2-5'
            ? '2-5 lands (the keep rule)'
            : `${row.lands} ${row.lands === '1' ? 'land' : 'lands'}`,
        values: [row.sharePercent, row.averageTurn, row.winByPercent],
      })),
      {
        label: 'A mulligan to 6',
        values: [null, mulliganToSix.averageTurn, mulliganToSix.winByPercent],
      },
      {
        label: 'All raw sevens',
        values: [null, report.allSevensAverageTurn, null],
      },
    ],
  };
}

export function handFeatureTable(report: HandsReport): ShownTable {
  return {
    columns: [
      { label: 'Share', unit: '%' },
      { label: 'Turn with', unit: 'turn' },
      { label: 'Turn without', unit: 'turn' },
      { label: 'Turns sooner', unit: 'gain' },
    ],
    rows: report.features.map((feature) => ({
      label: feature.label,
      values: [
        feature.sharePercent,
        feature.averageTurnWith,
        feature.averageTurnWithout,
        feature.gain,
      ],
    })),
  };
}

export function bestCardsTable(report: HandsReport): ShownTable {
  return openingCardTable(report.cardsInOpeningHand.slice(0, BEST_CARDS_SHOWN));
}

export function worstCardsTable(report: HandsReport): ShownTable {
  return openingCardTable(report.cardsInOpeningHand.slice(-WORST_CARDS_SHOWN));
}

function openingCardTable(cards: OpeningHandCard[]): ShownTable {
  return {
    columns: [
      { label: 'In hands', unit: 'count' },
      { label: 'Turns sooner', unit: 'gain' },
    ],
    rows: cards.map((card) => ({
      label: card.card,
      values: [card.handCount, card.turnsSooner],
    })),
  };
}
