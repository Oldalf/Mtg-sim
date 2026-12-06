import type { ListCheckAnswer } from '../../../../../api-types';

/** What the check panel says about the count: a Commander deck has 100 cards. */
export function countText(check: ListCheckAnswer): string {
  const count = check.decklist.cardCount;
  return count === 100
    ? '100 cards'
    : `${count} cards (a Commander deck has 100)`;
}

/** Is there anything in the check the editor should flag? */
export function hasProblem(check: ListCheckAnswer): boolean {
  return check.decklist.cardCount !== 100 || check.decklist.missing.length > 0;
}

/** The path a new list is saved to for the name typed ("my-list" or "my-list.txt"); '' while it is empty. */
export function newListPath(name: string): string {
  const trimmed = name.trim().replace(/\.txt$/i, '');
  return trimmed ? `lists/${trimmed}.txt` : '';
}
