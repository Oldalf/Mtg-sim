/**
 * Prepared (a creature with a spell on its back: Emeritus of Woe // Demonic Tutor). While the creature is prepared,
 * we may cast a copy of its spell; doing so unprepares it. The spell is a card of its own here, read from the back
 * face, so its engine rule resolves it. What prepares a creature again is its own rule (card-rules/prepared.ts).
 */
import { CardDef, cardDatabase } from '../cards/cards';
import type { GameCore } from './game-core';
import type { Permanent } from './game-types';

const PREPARED_SPELLS = new Map<string, CardDef | null>();

/** The spell on a prepared creature's back (Demonic Tutor for Emeritus of Woe), or null when it has none. */
export function preparedSpellOf(card: CardDef): CardDef | null {
  let spell = PREPARED_SPELLS.get(card.name);
  if (spell === undefined) {
    const cardData = cardDatabase()[card.name];
    const back = cardData?.layout === 'prepare' ? cardData.back : undefined;
    spell = back ? new CardDef(back.name, back) : null;
    PREPARED_SPELLS.set(card.name, spell);
  }
  return spell;
}

/** "This creature enters prepared." */
export function entersPrepared(card: CardDef): boolean {
  return /\benters prepared\b/i.test(card.oracle);
}

/** "This creature becomes prepared." */
export function becomePrepared(game: GameCore, permanent: Permanent): void {
  if (permanent.isPrepared) return;
  permanent.isPrepared = true;
  game.say(`  ${permanent.card.name} becomes prepared`);
}

/** Casts a copy of a prepared creature's spell, paying its cost; the creature is no longer prepared. False when it
 *  isn't prepared or the cost can't be paid. */
export function castPreparedSpell(
  game: GameCore,
  permanent: Permanent,
): boolean {
  const spell = preparedSpellOf(permanent.card);
  if (!spell || !permanent.isPrepared || !game.pay(spell.cost, true))
    return false;
  permanent.isPrepared = false;
  // (the creature's name as text: it is not the card cast)
  game.sayEvent(
    'cast',
    `cast ${spell.name} (a copy, from ${permanent.card.name})`,
  );
  game.spellsCast += 1;
  if (spell.isInstantOrSorcery) game.onCastInstantOrSorcery(false);
  game.weCastSpell(spell);
  if (!game.podCounters(spell)) game.resolve(spell);
  return true;
}
