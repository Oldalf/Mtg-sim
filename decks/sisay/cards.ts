/** Sisay, Weatherlight Captain's deck (cEDH): card names and values. */
export const SISAY = 'Sisay, Weatherlight Captain';

/** How much the AI wants each card on the battlefield (the rest: 40 for a creature, 30 otherwise). */
export const VALUE: Record<string, number> = {
  [SISAY]: 95,
};

/** Cards never cast in a goldfish game: counterspells, removal and protection (the pod uses them as answers). */
export const HOLD = new Set<string>([]);
