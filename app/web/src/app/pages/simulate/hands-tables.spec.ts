import type { HandsReport } from '../../../../../api-types';
import {
  bestCardsTable,
  handFeatureTable,
  landCountTable,
  worstCardsTable,
} from './hands-tables';

const cards = Array.from({ length: 30 }, (_unused, index) => ({
  card: `Card ${index}`,
  handCount: 200,
  turnsSooner: 1 - index / 10,
}));

const REPORT: HandsReport = {
  kind: 'hands',
  gameCount: 1000,
  noWinTurn: 9,
  winByTurn: 7,
  byLandCount: [
    {
      lands: '0',
      sharePercent: 2,
      averageTurn: null,
      winByPercent: null,
    },
    { lands: '2-5', sharePercent: 83, averageTurn: 7.7, winByPercent: 42 },
  ],
  mulliganToSix: { averageTurn: 8.1, winByPercent: 28 },
  allSevensAverageTurn: 7.8,
  features: [
    {
      label: 'a tutor',
      sharePercent: 39,
      averageTurnWith: 7.6,
      averageTurnWithout: 7.8,
      gain: 0.2,
    },
  ],
  cardsInOpeningHand: cards,
};

describe('hands tables', () => {
  it('ends the land table with the mulligan to six and all sevens', () => {
    expect(landCountTable(REPORT).rows.map((row) => row.label)).toEqual([
      '0 lands',
      '2-5 lands (the keep rule)',
      'A mulligan to 6',
      'All raw sevens',
    ]);
    expect(landCountTable(REPORT).rows[2].values).toEqual([null, 8.1, 28]);
  });

  it('lists each feature with its numbers', () => {
    expect(handFeatureTable(REPORT).rows[0].values).toEqual([
      39, 7.6, 7.8, 0.2,
    ]);
  });

  it('shows the 14 best and the 8 worst cards', () => {
    expect(bestCardsTable(REPORT).rows).toHaveLength(14);
    expect(worstCardsTable(REPORT).rows.map((row) => row.label)).toEqual(
      cards.slice(-8).map((card) => card.card),
    );
  });
});
