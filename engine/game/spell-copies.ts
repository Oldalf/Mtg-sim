/**
 * Casting and copying instant and sorcery spells: the triggers on them (magecraft: "whenever you cast or copy an
 * instant or sorcery spell") and the copies themselves.
 *
 * - Cast triggers: Archmage Emeritus and Archmage of Runes draw, Storm-Kiln Artist makes a Treasure.
 * - Copy triggers (magecraft only): Archmage Emeritus draws, Storm-Kiln Artist makes a Treasure.
 * - Veyran, Voice of Duality: each of these triggers triggers an additional time.
 * - copySpell: a copy of an instant or sorcery resolves (it is not cast: no cast triggers, rule 707.10); a copy of a
 *   permanent spell becomes a token (a legendary one is skipped: the legend rule would put one away at once).
 *   Twinning Staff adds one copy each time we copy a spell.
 * - Thunderclap Drake's sacrifice: the next instant or sorcery we cast this turn is copied once per commander cast
 *   (activateThunderclapDrake; the copies are made as the spell is cast, copyNextInstantOrSorcery).
 */
import { CardDef, Cost } from '../cards/cards';
import { TREASURE } from '../cards/tokens';
import type { GameCore } from './game-core';
import { Permanent } from './game-types';
import { firstMax } from '../util/lists';

export const ARCHMAGE_EMERITUS = 'Archmage Emeritus';
export const ARCHMAGE_OF_RUNES = 'Archmage of Runes';
export const STORM_KILN_ARTIST = 'Storm-Kiln Artist';
export const TWINNING_STAFF = 'Twinning Staff';
export const VEYRAN = 'Veyran, Voice of Duality';

/** How many times a trigger caused by casting or copying an instant or sorcery triggers (Veyran: once more each). */
export function spellTriggerCount(game: GameCore<unknown>): number {
  return 1 + game.countOnBattlefield(VEYRAN);
}

/** We cast an instant or sorcery: Archmage Emeritus and Archmage of Runes draw, Storm-Kiln Artist makes a Treasure. */
export function castInstantOrSorceryTriggers(game: GameCore<unknown>): void {
  const triggerCount = spellTriggerCount(game);
  for (const permanent of game.battlefield.slice()) {
    const name = permanent.card.name;
    for (let i = 0; i < triggerCount; i++) {
      if (name === ARCHMAGE_EMERITUS || name === ARCHMAGE_OF_RUNES)
        game.draw(1);
      else if (name === STORM_KILN_ARTIST) game.createTokens(TREASURE);
    }
  }
}

/** We copied an instant or sorcery (magecraft): Archmage Emeritus draws, Storm-Kiln Artist makes a Treasure. */
export function copyInstantOrSorceryTriggers(game: GameCore<unknown>): void {
  const triggerCount = spellTriggerCount(game);
  for (const permanent of game.battlefield.slice()) {
    const name = permanent.card.name;
    for (let i = 0; i < triggerCount; i++) {
      if (name === ARCHMAGE_EMERITUS) game.draw(1);
      else if (name === STORM_KILN_ARTIST) game.createTokens(TREASURE);
    }
  }
}

/** How many copies we make when an effect copies a spell `count` times (Twinning Staff: one more each). */
export function copiesMade(game: GameCore<unknown>, count: number): number {
  return count + game.countOnBattlefield(TWINNING_STAFF);
}

/** Copies a spell we control `count` times (plus Twinning Staff's). Each copy of an instant or sorcery triggers
 *  magecraft and resolves; each copy of a nonlegendary permanent spell enters as a token. */
export function copySpell(
  game: GameCore<unknown>,
  card: CardDef,
  count = 1,
  mode: string | null = null,
): void {
  // a copy keeps the spell's X (rule 707.10), also one a cast trigger makes without naming a mode (Fire Lord Azula)
  const modeCopied = mode ?? xModeOfSpellBeingCast(game, card);
  // counted once: a token copy of Twinning Staff doesn't add to the copies being made
  const copies = copiesMade(game, count);
  for (let i = 0; i < copies; i++) {
    if (card.isInstantOrSorcery) {
      game.say('  copy of', card);
      copyInstantOrSorceryTriggers(game);
      game.resolve(card, false, modeCopied);
    } else if (!card.types.has('legendary')) {
      game.say('  token copy of', card);
      game.enter(card, 'token', { token: true });
    }
  }
}

/** 'x=N' when the card is the X spell of ours being cast now, else null. */
function xModeOfSpellBeingCast(
  game: GameCore<unknown>,
  card: CardDef,
): string | null {
  const spell = game.instantOrSorceryBeingCast;
  return spell?.card === card && spell.mode?.startsWith('x=')
    ? spell.mode
    : null;
}

export const THUNDERCLAP_DRAKE = 'Thunderclap Drake';
const THUNDERCLAP_DRAKE_ABILITY_COST = Cost.parse('{2}{U}');

/** Thunderclap Drake's ability ({2}{U}, sacrifice it): when we next cast an instant or sorcery this turn, it is
 *  copied once for each time we cast our commander from the command zone this game. When to use it is the deck's
 *  choice. Returns false when the ability can't be paid. */
export function activateThunderclapDrake(
  game: GameCore<unknown>,
  drake: Permanent,
): boolean {
  if (!game.pay(THUNDERCLAP_DRAKE_ABILITY_COST)) return false;
  game.sacrifice(drake);
  game.copiesOfNextInstantOrSorcery += game.commandCasts.length;
  return true;
}

/** We cast an instant or sorcery: the copies waiting for it (Thunderclap Drake) are made now and resolve before
 *  it, as their trigger goes on the stack above it. `mode` is the spell's mode or X, which the copies keep. */
export function copyNextInstantOrSorcery(
  game: GameCore<unknown>,
  card: CardDef,
  mode: string | null,
): void {
  const count = game.copiesOfNextInstantOrSorcery;
  if (count === 0) return;
  game.copiesOfNextInstantOrSorcery = 0;
  game.say(
    `${THUNDERCLAP_DRAKE}: ${count} cop${count > 1 ? 'ies' : 'y'} of`,
    card,
  );
  copySpell(game, card, count, mode);
}

export const MIZZIXS_MASTERY = "Mizzix's Mastery";
/** Mizzix's Mastery cast for its overload cost (as the spell's mode): every instant and sorcery in our graveyard. */
export const OVERLOAD = 'overload';
export const MIZZIXS_MASTERY_OVERLOAD_COST = Cost.parse('{5}{R}{R}{R}');
/** Spells that exile themselves as they resolve (instead of going to the graveyard). */
export const EXILES_ITSELF = new Set([
  MIZZIXS_MASTERY,
  'Eldritch Evolution',
  'Mnemonic Betrayal',
]);

/** Mizzix's Mastery resolves: it exiles its target, an instant or sorcery card in our graveyard (`mode` names it; the
 *  best by cardValue when it doesn't), or with overload every one of them, then casts a copy of each for free. Each
 *  copy is optional (the deck's wantsToCastCopy). Returns false for any other spell. */
export function resolveGraveyardCopySpell(
  game: GameCore<unknown>,
  card: CardDef,
  mode: string | null,
): boolean {
  if (card.name !== MIZZIXS_MASTERY) return false;
  const inGraveyard = game.graveyard.filter(
    (graveyardCard) => graveyardCard.isInstantOrSorcery,
  );
  let targets: CardDef[];
  if (mode === OVERLOAD) targets = inGraveyard;
  else if (!inGraveyard.length) targets = [];
  else
    targets = [
      inGraveyard.find((graveyardCard) => graveyardCard.name === mode) ??
        firstMax(inGraveyard, (graveyardCard) => game.cardValue(graveyardCard)),
    ];
  for (const target of targets) game.moveCard(target, 'graveyard', 'exile');
  for (const target of targets)
    if (game.wantsToCastCopy(target)) game.castCopyWithoutPaying(target);
  return true;
}

/** Casts a copy of a card without paying its mana cost (Mizzix's Mastery, Arcane Bombardment, Mysterious Stranger,
 *  Torrential Gearhulk, Harmonized Trio): it is cast, so the cast triggers fire (rule 707.12), with no mana spent
 *  on it (Ancient Cellarspawn, Pensive Professor). An instant or sorcery resolves with X = 0; a permanent spell's
 *  copy becomes a token (a legendary one is skipped: the legend rule would put one away at once). `source` names
 *  the card that casts it, for the log. GameCore.castCopyWithoutPaying calls it. */
export function castCopyWithoutPaying(
  game: GameCore<unknown>,
  card: CardDef,
  source: string | null,
): void {
  castWithoutPaying(game, card, 'cast a copy of', source);
}

/** Casts an instant or sorcery card itself without paying its mana cost (Codie's found card), then it goes to the
 *  graveyard. */
export function castCardWithoutPaying(
  game: GameCore<unknown>,
  card: CardDef,
  source: string | null,
): void {
  castWithoutPaying(game, card, 'cast', source);
  game.putCard(card, 'graveyard');
}

function castWithoutPaying(
  game: GameCore<unknown>,
  card: CardDef,
  logText: string,
  source: string | null,
): void {
  // under stax (Drannith Magistrate, Vexing Bauble) the copy is not cast
  if (!game.isSpellAllowedByStax(card, new Cost(), false)) return;
  game.sayEvent(
    'cast',
    logText,
    card,
    source ? `(free, from ${source})` : '(free)',
  );
  game.spellsCast += 1;
  if (card.isInstantOrSorcery) {
    game.onCastInstantOrSorcery(false);
    game.castTriggers(card, false, {});
    copyNextInstantOrSorcery(game, card, null);
  }
  game.weCastSpellSpending(card, 0);
  if (game.podCounters(card)) return;
  if (card.isInstantOrSorcery) game.resolve(card, false, null);
  else if (!card.types.has('legendary'))
    game.enter(card, 'token', { token: true });
}

/** Exiles cards from the top of our library until an instant or sorcery with mana value less than `manaValue`
 *  (Codie, Vociferous Codex); the others go to the bottom in a random order. Returns the card found (out of the
 *  library, for the caller to cast), or null. */
export function exileUntilInstantOrSorceryCheaperThan(
  game: GameCore<unknown>,
  manaValue: number,
): CardDef | null {
  const skipped: CardDef[] = [];
  let found: CardDef | null = null;
  while (game.library.length) {
    const exiledCard = game.takeTopCardsOfLibrary(1)[0];
    if (exiledCard.isInstantOrSorcery && exiledCard.manaValue < manaValue) {
      found = exiledCard;
      break;
    }
    skipped.push(exiledCard);
  }
  game.rng.shuffle(skipped);
  game.putCards(skipped, 'library');
  return found;
}
