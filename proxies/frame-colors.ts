/** The colours of the frame and which of them a card gets. */

export type FrameColor =
  'white' | 'blue' | 'black' | 'red' | 'green' | 'gold' | 'colorless';

interface FramePaint {
  /** The bright line around the boxes */
  edge: string;
  /** The crown around the title bar of a legendary card */
  crown: string;
  /** The title bar, dark enough for white text */
  bar: string;
}

export const FRAME_COLORS: Record<FrameColor, FramePaint> = {
  white: { edge: '#f6f1df', crown: '#ece6cf', bar: '#8b8573' },
  blue: { edge: '#1583c6', crown: '#1280c2', bar: '#0b66a3' },
  black: { edge: '#8d8596', crown: '#55515a', bar: '#2f2c34' },
  red: { edge: '#e2553a', crown: '#d2482f', bar: '#a12a1b' },
  green: { edge: '#2f9c5a', crown: '#23804a', bar: '#14663a' },
  gold: { edge: '#e6d27c', crown: '#e3d07c', bar: '#a5834f' },
  colorless: { edge: '#c9d1d8', crown: '#b4bec7', bar: '#5f6a74' },
};

const COLOR_OF_LETTER: Record<string, FrameColor> = {
  W: 'white',
  U: 'blue',
  B: 'black',
  R: 'red',
  G: 'green',
};

/** One colour, two for a split frame, or gold for three and more. No colours at all is colorless. */
export function chooseFrameColors(colorLetters: string[]): FrameColor[] {
  const colors = Object.keys(COLOR_OF_LETTER)
    .filter((letter) => colorLetters.includes(letter))
    .map((letter) => COLOR_OF_LETTER[letter]);
  if (colors.length === 0) return ['colorless'];
  return colors.length > 2 ? ['gold'] : colors;
}

/** The colour letters of the mana symbols in a text: "{1}{U}: Add {B}" has U and B. */
export function colorLettersIn(text: string): string[] {
  const symbols = text.match(/\{[^}]+\}/g) ?? [];
  return [...new Set(symbols.join('').match(/[WUBRG]/g) ?? [])];
}
