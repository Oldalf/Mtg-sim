/**
 * The cEDH measures (step 13 C3): what a game holds at its win and at the end of each of our turns. They only read
 * the game (payments are tested, never made), and are recorded only when the runner turns them on: a --diag run of a
 * deck with `cedhMeasures` (Deck in engine/run/runner.ts). The --diag rows they give: see cedhMetrics in
 * engine/tools/diag-metrics.ts.
 *
 * Protection = an answer we could cast at that moment: a counterspell or instant removal of the pod's table
 * (answers.ts, with its free costs: Force of Will, Fierce Guardianship, Daze), or a card below. The table below is
 * only for these measures: the pod doesn't cast these cards yet (that is C4).
 */
import { Cost, CardDef } from '../cards/cards';
import { LAND_SEARCH } from '../cards/card-facts';
import { canAnswerAWin } from './answers';
import type { Game } from './game';

const FORCE_OF_WILL = 'Force of Will';

/** Protection the pod's table doesn't have, and when it is free on our own turn (null: it costs its mana). Force of
 *  Negation and Mindbreak Trap are free only on another player's turn, so here they cost their mana. */
const PROTECTION: Record<string, ((game: Game) => boolean) | null> = {
  'Pact of Negation': () => true,
  'Mental Misstep': (game) => game.myLife > 2,
  'Deflecting Swat': (game) => game.controlsCommander(),
  Flusterstorm: null,
  'Swan Song': null,
  'Force of Negation': null,
  'Mindbreak Trap': null,
  'Veil of Summer': null,
  Silence: null,
  "An Offer You Can't Refuse": null,
};

/** Is this card protection (a counterspell, instant removal, or a card of the table above)? */
export function isProtection(game: Game, card: CardDef): boolean {
  if (card.name in PROTECTION) return true;
  const answer = game.answer(card);
  return !!answer && canAnswerAWin(answer);
}

/** What casting it costs now. */
function costNow(game: Game, card: CardDef): Cost {
  const isFree = PROTECTION[card.name];
  if (isFree) return isFree(game) ? new Cost() : game.effectiveCost(card);
  if (card.name in PROTECTION) return game.effectiveCost(card);
  return game.answerCost(card);
}

/** The protection in hand we could cast now, together (their mana paid at once), up to `most` cards: free ones
 *  first. Force of Will cast for free needs another blue card to exile, not one already counted. */
export function protectionWeCouldCast(game: Game, most = 2): CardDef[] {
  const candidates = game.hand
    .filter((card) => isProtection(game, card))
    .map((card) => ({ card, cost: costNow(game, card) }))
    .sort((first, second) => first.cost.manaValue - second.cost.manaValue);
  const held: CardDef[] = [];
  const exiled: CardDef[] = [];
  let manaNeeded = new Cost();
  for (const { card, cost } of candidates) {
    if (held.length >= most) break;
    if (exiled.includes(card)) continue;
    if (card.name === FORCE_OF_WILL && cost.manaValue === 0) {
      const pitches = game.hand.filter(
        (other) =>
          other !== card &&
          other.isBlue &&
          !held.includes(other) &&
          !exiled.includes(other),
      );
      // exile a card that isn't protection itself, if there is one
      const pitch =
        pitches.find((other) => !isProtection(game, other)) ?? pitches[0];
      if (!pitch) continue;
      exiled.push(pitch);
    } else if (cost.manaValue > 0) {
      const together = manaNeeded.plus(cost);
      if (!game.canPay(together, true)) continue;
      manaNeeded = together;
    }
    held.push(card);
  }
  return held;
}

/** Is this spell a tutor: a nonland spell that searches the library for a card, not for lands (Cultivate)? */
export function isTutor(card: CardDef): boolean {
  return (
    !card.types.has('land') &&
    !(card.name in LAND_SEARCH) &&
    /search your library for/i.test(card.oracle) &&
    !/search your library for (a|an|up to \w+|two) basic land/i.test(
      card.oracle,
    )
  );
}
