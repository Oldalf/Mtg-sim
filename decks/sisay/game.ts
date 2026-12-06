/**
 * Sisay, Weatherlight Captain's deck (cEDH, Pontus's own): see PLAN.md.
 *
 * Files:
 *   cards.ts        card names, values, the cards held back
 *   fetch-order.ts  what Sisay fetches first (plain data; the setting fetch_order picks the list)
 *   game.ts         this file: SisayGame, its choices (which legend, which tutor target, which colours)
 *   candidates.ts   everything the AI may do now, with a score each
 *
 * The rules of the cards are the engine's: Sisay's ability and the tutors in engine/card-rules/tutors-onto-battlefield.ts,
 * the mana in engine/card-rules/mana-sources.ts. Sisay is activated at the end of the opponents' turns
 * (opponents_end_step), with the mana left from our turn: what she fetches is ready on our turn.
 */
import { SISAY, VALUE } from './cards';
import { FETCH_ORDERS, FetchStep } from './fetch-order';
import { buildCandidates, buildEndStepCandidates } from './candidates';
import { CardDef } from '../../engine/cards/cards';
import { Candidate, Permanent } from '../../engine/game/game-types';
import { CreatureDeckGame } from '../../engine/game/creature-deck';
import { abilityNamed } from '../../engine/game/activated-abilities';
import { firstMax } from '../../engine/util/lists';

/** Sisay's ability costs WUBRG. */
const SISAY_SEARCH_MANA = 5;

export class SisayGame extends CreatureDeckGame {
  override colors = ['W', 'U', 'B', 'R', 'G'];
  readonly values = VALUE;

  sisay(): Permanent | null {
    return this.findPermanent(SISAY) ?? null;
  }

  // ================================================================ what to fetch
  /** The fetch order the setting picks. */
  fetchOrder(): FetchStep[] {
    return FETCH_ORDERS[this.config.fetch_order as number] ?? FETCH_ORDERS[1];
  }

  /** The first card of the fetch order among these cards that we still want: not out, not in hand, its `after` card
   *  out. Null when none is. */
  nextWantedCard(cards: CardDef[]): CardDef | null {
    for (const step of this.fetchOrder()) {
      if (this.isOnBattlefield(step.card)) continue;
      if (this.hand.some((card) => card.name === step.card)) continue;
      if (step.after && !this.isOnBattlefield(step.after)) continue;
      const card = cards.find((candidate) => candidate.name === step.card);
      if (card) return card;
    }
    return null;
  }

  /** Sisay, Green Sun's Zenith, Chord of Calling: the next card of the fetch order, else the one we want most. */
  override cardToPutOntoBattlefieldFromLibrary(
    candidates: CardDef[],
    source: CardDef,
  ): CardDef {
    return (
      this.nextWantedCard(candidates) ??
      super.cardToPutOntoBattlefieldFromLibrary(candidates, source)
    );
  }

  /** A tutor to hand or top: the next card of the fetch order when Sisay can't fetch it now (she is not out, or it
   *  costs too much for her power); otherwise the card we want most on the battlefield (VALUE). */
  override tutorTarget(
    allowed: (card: CardDef) => boolean,
    toTop: boolean,
    spent: string | null = null,
    rampOk = false,
  ): CardDef | null {
    const candidates = this.library.filter(allowed);
    if (!candidates.length) return null;
    const sisay = this.sisay();
    const next = this.nextWantedCard(candidates);
    if (next && !(sisay && next.manaValue < this.power(sisay))) return next;
    const valuedCards = candidates.filter((card) => card.name in VALUE);
    return valuedCards.length
      ? firstMax(valuedCards, (card) => VALUE[card.name])
      : super.tutorTarget(allowed, toTop, spent, rampOk);
  }

  /** With Sisay out and a legend for her to find, keep her WUBRG untapped for the end step window. */
  override podReserve(): number {
    const sisay = this.sisay();
    const canSearch =
      !!sisay &&
      !!abilityNamed(sisay, 'search')?.canActivate?.(this, sisay, []);
    return Math.max(super.podReserve(), canSearch ? SISAY_SEARCH_MANA : 0);
  }

  // ================================================================ colours
  /** Sisay's ability needs every colour: a colour no source of ours makes yet is short by at least one. */
  override colourShortfall(colour: string): number {
    const makesColour = (permanent: Permanent) => {
      const kind = this.manaSourceKind(permanent, true) ?? '';
      return kind === 'A' || /^A\d+$/.test(kind) || kind.includes(colour);
    };
    const sources = this.battlefield.filter(makesColour).length;
    return Math.max(super.colourShortfall(colour), 1 - sources);
  }

  // ================================================================ candidates
  candidates(main2: boolean): Candidate[] {
    return buildCandidates(this, main2);
  }

  override opponentsEndStepCandidates(): Candidate[] {
    return buildEndStepCandidates(this);
  }
}
