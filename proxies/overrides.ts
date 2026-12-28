/** `overrides.json` of a theme: the player's own names, flavor text and other changes, by card name. */
import * as fs from 'node:fs';
import { FRAME_COLORS, type FrameColor } from './frame-colors';

export interface CardOverride {
  /** A new title; the real name moves to the line below it */
  name?: string;
  flavorText?: string;
  typeLine?: string;
  rulesText?: string;
  manaCost?: string;
  power?: string;
  toughness?: string;
  /** Without it, reminder text is hidden only when the rules text is too long */
  showReminderText?: boolean;
  /** False leaves out the rules and flavor text and their box, for basic lands */
  showTextBox?: boolean;
  frameColor?: FrameColor;
  /** 1 fills the card; 1.2 zooms in 20% */
  artZoom?: number;
  /** The part of the picture that stays in view, as in CSS: "50% 20%" */
  artPosition?: string;
  /** Set code and number of the printing to take the flavor text from: "sld 2488" */
  printing?: string;
}

export type Overrides = Record<string, CardOverride>;

const FIELD_TYPES: Record<keyof CardOverride, 'string' | 'number' | 'boolean'> =
  {
    name: 'string',
    flavorText: 'string',
    typeLine: 'string',
    rulesText: 'string',
    manaCost: 'string',
    power: 'string',
    toughness: 'string',
    showReminderText: 'boolean',
    showTextBox: 'boolean',
    frameColor: 'string',
    artZoom: 'number',
    artPosition: 'string',
    printing: 'string',
  };

/** What is wrong with the overrides, one line per problem. */
export function findOverrideProblems(overrides: Overrides): string[] {
  const problems: string[] = [];
  for (const [cardName, override] of Object.entries(overrides)) {
    for (const [field, value] of Object.entries(override)) {
      const expectedType = FIELD_TYPES[field as keyof CardOverride];
      if (!expectedType)
        problems.push(
          `${cardName}: unknown field "${field}" (known: ${Object.keys(FIELD_TYPES).join(', ')})`,
        );
      else if (typeof value !== expectedType)
        problems.push(`${cardName}: "${field}" must be a ${expectedType}`);
    }
    if (override.frameColor && !(override.frameColor in FRAME_COLORS))
      problems.push(
        `${cardName}: unknown frameColor "${override.frameColor}" (known: ${Object.keys(FRAME_COLORS).join(', ')})`,
      );
    if (override.printing && !/^\s*\w+\s+\S+\s*$/.test(override.printing))
      problems.push(
        `${cardName}: "printing" must be a set code and a number, such as "sld 2488"`,
      );
  }
  return problems;
}

export function readOverrides(filePath: string): Overrides {
  if (!fs.existsSync(filePath)) return {};
  let overrides: Overrides;
  try {
    overrides = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    throw new Error(`${filePath} is not valid JSON: ${error}`);
  }
  const problems = findOverrideProblems(overrides);
  if (problems.length > 0)
    throw new Error(`${filePath}:\n  ${problems.join('\n  ')}`);
  return overrides;
}
