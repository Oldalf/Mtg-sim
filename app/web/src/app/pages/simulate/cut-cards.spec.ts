import type { DecklistAnswer } from '../../../../../api-types';
import { basicLands, cuttableCards } from './cut-cards';

const DECKLIST: DecklistAnswer = {
  deck: 'alpha',
  list: 'decklist.txt',
  commanders: [{ name: 'Alpha Commander', count: 1 }],
  sections: [
    {
      name: 'spells',
      cards: [
        { name: 'Sol Ring', count: 1, typeLine: 'Artifact' },
        {
          name: 'Spell With A Land Back',
          count: 1,
          typeLine: 'Sorcery // Land',
        },
      ],
    },
    {
      name: 'lands',
      cards: [
        { name: 'Island', count: 3, typeLine: 'Basic Land — Island' },
        { name: 'Swamp', count: 9, typeLine: 'Basic Land — Swamp' },
        { name: 'Command Tower', count: 1, typeLine: 'Land' },
      ],
    },
  ],
  cardCount: 16,
  missing: [],
  generic: [],
};

describe('cut cards', () => {
  it('offers the nonland cards, a spell with a land back among them', () => {
    expect(cuttableCards(DECKLIST)).toEqual([
      'Sol Ring',
      'Spell With A Land Back',
    ]);
  });

  it('puts the basic land with the most copies first', () => {
    expect(basicLands(DECKLIST)).toEqual(['Swamp', 'Island']);
  });
});
