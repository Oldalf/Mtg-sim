/** Everything that is printed on one side of a proxy: the Scryfall data with the player's overrides on top. */
import {
  chooseFrameColors,
  colorLettersIn,
  type FrameColor,
} from './frame-colors';
import type { CardOverride } from './overrides';
import type { ScryfallCard, ScryfallSide } from './scryfall';

export interface CardSide {
  /** The name of the front, the same for both sides */
  frontName: string;
  /** 1 is the front, 2 the back; null for a one-sided card */
  sideNumber: number | null;
  /** What the other side is, such as "Land {T}: Add {U}."; null for a one-sided card */
  otherSideHint: string | null;
  /** The name on the real card */
  realName: string;
  title: string;
  /** The real name again, when the title is the player's own */
  subtitle: string | null;
  manaCost: string;
  typeLine: string;
  rulesText: string;
  flavorText: string;
  powerToughness: string | null;
  frameColors: FrameColor[];
  /** Null: hidden only when the text is too long */
  showReminderText: boolean | null;
  showTextBox: boolean;
  artFile: string;
  artZoom: number;
  artPosition: string;
}

const TWO_SIDED_LAYOUTS = ['modal_dfc', 'transform'];

/** The sides of a card. Throws for cards with a frame the tool can't draw. */
export function sidesOf(card: ScryfallCard): ScryfallSide[] {
  const isTwoSided = TWO_SIDED_LAYOUTS.includes(card.layout);
  const sides = isTwoSided ? card.card_faces! : [card];
  const isPlaneswalker = sides.some((side) =>
    side.type_line?.includes('Planeswalker'),
  );
  if ((!isTwoSided && card.layout !== 'normal') || isPlaneswalker)
    throw new Error(
      `${card.name}: ${isPlaneswalker ? 'planeswalker' : card.layout} cards are not supported yet`,
    );
  return sides;
}

/** The colours of a one-sided card are its colour identity. That covers both sides of a two-sided card, so there the
 *  mana symbols on the side itself decide. */
function frameColorsOf(card: ScryfallCard, side: ScryfallSide) {
  if (!card.card_faces) return chooseFrameColors(card.color_identity);
  return chooseFrameColors(
    colorLettersIn(`${side.mana_cost ?? ''} ${side.oracle_text ?? ''}`),
  );
}

/** The type of the other side with its mana cost, or for a land with the mana it makes. */
function describeOtherSide(card: ScryfallCard, side: ScryfallSide) {
  const otherSide = card.card_faces?.find((face) => face !== side);
  if (!otherSide) return null;
  const cardType = (otherSide.type_line ?? '')
    .split(' — ')[0]
    .replace('Legendary ', '');
  const manaAbility = otherSide.oracle_text
    ?.split('\n')
    .find((line) => line.startsWith('{T}: Add'));
  return `${cardType} ${otherSide.mana_cost || manaAbility || ''}`.trim();
}

export function buildCardSide(
  card: ScryfallCard,
  side: ScryfallSide,
  override: CardOverride,
  artFile: string,
): CardSide {
  const power = override.power ?? side.power;
  const toughness = override.toughness ?? side.toughness;
  const hasOwnTitle = !!override.name && override.name !== side.name;
  return {
    frontName: card.card_faces?.[0].name ?? card.name,
    sideNumber: card.card_faces ? card.card_faces.indexOf(side) + 1 : null,
    otherSideHint: describeOtherSide(card, side),
    realName: side.name,
    title: override.name || side.name,
    subtitle: hasOwnTitle ? side.name : null,
    manaCost: override.manaCost ?? side.mana_cost ?? '',
    typeLine: override.typeLine ?? side.type_line ?? '',
    rulesText: override.rulesText ?? side.oracle_text ?? '',
    flavorText: override.flavorText ?? side.flavor_text ?? '',
    powerToughness:
      power !== undefined && toughness !== undefined
        ? `${power}/${toughness}`
        : null,
    frameColors: override.frameColor
      ? [override.frameColor]
      : frameColorsOf(card, side),
    showReminderText: override.showReminderText ?? null,
    showTextBox: override.showTextBox ?? true,
    artFile,
    artZoom: override.artZoom ?? 1,
    artPosition: override.artPosition ?? '50% 50%',
  };
}
