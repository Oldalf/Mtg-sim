/**
 * What Sisay fetches first: plain data, one list per order, picked with the setting `fetch_order` (1 or 2). The first
 * card of the list that is in the library, not already on the battlefield or in hand, and whose `after` card is on
 * the battlefield, is the one wanted next. A card a list doesn't name is taken only when nothing in the list can be.
 * Cards the list names but the decklist lacks are skipped (lists/swaney_new.txt has no Derevi, Emiel or Esika; the classic list has no Pike).
 */
export interface FetchStep {
  card: string;
  /** Wanted only once this card is on the battlefield (Emiel after Derevi, Marvin after Ioreth). */
  after?: string;
}

export const SELVALA = 'Selvala, Heart of the Wilds';
export const KINNAN = 'Kinnan, Bonder Prodigy';
export const ESIKA = 'Esika, God of the Tree';
export const DEREVI = 'Derevi, Empyrial Tactician';
export const EMIEL = 'Emiel the Blessed';
export const IORETH = 'Ioreth of the Healing House';
export const MARVIN = 'Marvin, Murderous Mimic';
export const PIKE = 'Fleet Captain Christopher Pike';
export const TYVAR = 'Tyvar, Jubilant Brawler';
export const SHANG_CHI = 'Shang-Chi, Master of Kung Fu';
export const MOUNT_DOOM = 'Mount Doom';
export const GAEAS_CRADLE = "Gaea's Cradle";

/** 1: the primer's order. A mana maker first (Selvala, Esika, Kinnan), then Derevi and Emiel (line A), then Ioreth,
 *  Marvin, Pike and haste for their abilities (line B), then Mount Doom. */
const PRIMER_ORDER: FetchStep[] = [
  { card: SELVALA },
  { card: ESIKA },
  { card: KINNAN },
  { card: DEREVI },
  { card: EMIEL, after: DEREVI },
  { card: IORETH },
  { card: MARVIN, after: IORETH },
  { card: PIKE, after: IORETH },
  { card: TYVAR, after: IORETH },
  { card: SHANG_CHI, after: IORETH },
  { card: MOUNT_DOOM },
  { card: GAEAS_CRADLE },
];

/** 2: the Ioreth line first (Ioreth, Marvin and Tyvar before Derevi and Emiel). */
const IORETH_FIRST_ORDER: FetchStep[] = [
  { card: SELVALA },
  { card: ESIKA },
  { card: IORETH },
  { card: MARVIN, after: IORETH },
  { card: PIKE, after: IORETH },
  { card: TYVAR, after: IORETH },
  { card: SHANG_CHI, after: IORETH },
  { card: KINNAN },
  { card: DEREVI },
  { card: EMIEL, after: DEREVI },
  { card: MOUNT_DOOM },
  { card: GAEAS_CRADLE },
];

export const FETCH_ORDERS: Record<number, FetchStep[]> = {
  1: PRIMER_ORDER,
  2: IORETH_FIRST_ORDER,
};
