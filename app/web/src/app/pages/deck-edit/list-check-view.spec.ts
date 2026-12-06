import type { ListCheckAnswer } from '../../../../../api-types';
import { countText, hasProblem, newListPath } from './list-check-view';

function aCheck(cardCount: number, missing: string[] = []): ListCheckAnswer {
  return {
    decklist: {
      deck: 'alpha',
      list: 'decklist.txt',
      commanders: [],
      sections: [],
      cardCount,
      missing,
      generic: [],
    },
    cardsOut: [],
    cardsIn: [],
    isOrderChanged: false,
  };
}

describe('list check view', () => {
  it('says whether the count is a Commander deck', () => {
    expect(countText(aCheck(100))).toBe('100 cards');
    expect(countText(aCheck(99))).toBe('99 cards (a Commander deck has 100)');
  });

  it('flags a wrong count or a card without data', () => {
    expect(hasProblem(aCheck(100))).toBe(false);
    expect(hasProblem(aCheck(99))).toBe(true);
    expect(hasProblem(aCheck(100, ['Nope']))).toBe(true);
  });

  it('turns a typed name into the path of a new list', () => {
    expect(newListPath(' my-list ')).toBe('lists/my-list.txt');
    expect(newListPath('my-list.txt')).toBe('lists/my-list.txt');
    expect(newListPath('  ')).toBe('');
  });
});
