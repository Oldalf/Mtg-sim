import {
  AD_NAUSEAM,
  BRASS_BOUNTY,
  CODIE,
  DEMONIC_TUTOR,
  FINISHERS,
  FLASHBACK,
  MANA_GEYSER,
  PROFANE_TUTOR,
  REITERATE,
  RETURN_THE_FAVOR,
  TEFERIS_PROTECTION,
  LIM_DUL_VAULT,
  JESKAS_WILL,
} from './cards';
import { manamorphoseCost } from './candidates';
import { lookAtTopAndKeep, putCardsBackOnLibrary } from './spells';
import type { CodieGame } from './game';
import * as C from '../../engine/cards/cards';
import { CardDef, Cost } from '../../engine/cards/cards';
import { firstMin } from '../../engine/util/lists';

export function exileFromHand(game: CodieGame, name: string): void {
  const card = game.cardInHand(name)!;
  game.takeCardIfThere(card, 'hand');
  game.putCard(card, 'exile');
}

/** Cast a mana spell (and maybe copy it with a Reiterate that does not buy back). */
export function castManaSpell(
  game: CodieGame,
  name: string,
  copy: 0 | 1 | 2,
): boolean {
  const card = game.cardInHand(name)!;
  const cost = Cost.parse('{1}{R}{R}').plus(new Cost(copy === 2 ? 3 : 0));
  const total = copy ? card.cost.plus(cost) : card.cost;
  if (!game.canPay(total, true)) return false;
  if (!game.castInstantOrSorcery(card)) return false;
  if (copy) {
    const reiterateCard = game.cardInHand(REITERATE);
    if (!reiterateCard || !game.pay(cost, true)) return false;
    if (copy === 1) {
      game.takeCardIfThere(reiterateCard, 'hand');
      game.putCard(reiterateCard, 'graveyard');
    } // (with buyback it stays in hand)
    game.spellsCast += 1;
    game.weCastSpell(reiterateCard);
    game.resolve(card);
  }
  return true;
}

/** What a Reiterate loop on this spell makes per copy: [yield, colour] (the copy costs 6: {1}{R}{R}{3} with buyback). */
export function manaPerLoopCopy(
  game: CodieGame,
  spell: string,
): [number, 'R' | 'any'] {
  if (spell === JESKAS_WILL) return [game.mostCardsInAnOpponentsHand(), 'R'];
  if (spell === MANA_GEYSER) return [game.opponentsTappedLands(), 'R'];
  return [game.landsOnBattlefield().length, 'any']; // Brass's Bounty: a Treasure for each land
}

/** The loop: cast s, then Reiterate (with buyback) copies it again and again. It grows when a copy makes more than the 6 it costs. */
export function tryReiterateLoop(
  game: CodieGame,
  spell: string,
  viaFlashback = false,
): boolean {
  const spellCard = viaFlashback
    ? game.graveyard.find((card) => card.name === spell)
    : game.cardInHand(spell);
  if (!spellCard) return false;
  const [yieldPerCopy] = manaPerLoopCopy(game, spell);
  if (yieldPerCopy < 7) return false;
  // both must be paid before the first copy resolves: s (with Flashback: {R} more), then Reiterate with buyback
  let first = spellCard.cost.plus(Cost.parse('{1}{R}{R}').plus(new Cost(3)));
  if (viaFlashback) first = first.plus(Cost.parse('{R}'));
  if (!game.canPay(first, true)) return false;
  game.say(
    `LOOP: ${spell}${viaFlashback ? ' (Flashback)' : ''} + Reiterate (buyback): each copy makes ${yieldPerCopy}, costs 6 -> bottomless`,
  );
  game.loopUsed = spell;
  beginReiterateLoop(game, spell, spellCard, viaFlashback, first);
  return true;
}

/** Pay for the loop's first spell and add the bottomless mana. */
export function beginReiterateLoop(
  game: CodieGame,
  spell: string,
  card: CardDef,
  viaFlashback: boolean,
  first: Cost,
): void {
  if (viaFlashback) {
    game.takeCardIfThere(card, 'graveyard');
    game.putCard(card, 'exile');
    const flashbackCard = game.cardInHand(FLASHBACK);
    if (flashbackCard) {
      game.takeCardIfThere(flashbackCard, 'hand');
      game.putCard(flashbackCard, 'graveyard');
    }
  } else {
    game.takeCardIfThere(card, 'hand');
    game.putCard(card, 'graveyard');
  }
  game.pay(first, true);
  if (game.inRollout) addLoopManaAtOnce(game, spell);
  else playLoopRounds(game, spell);
  // Jeska's Will with a commander out: each copy also exiles the top three cards, which may be played this turn: the whole library
  if (spell === JESKAS_WILL && game.isOnBattlefield(CODIE)) game.digAll = true;
}

/** What the loop is played up to: this much of its colour (of each colour for Brass's Bounty's Treasures). */
const LOOP_MANA = 99;
const LOOP_ROUNDS_SHOWN = 3;
const REITERATE_WITH_BUYBACK = Cost.parse('{1}{R}{R}').plus(new Cost(3));
const TREASURE_COLOURS = ['W', 'U', 'B', 'R', 'G'] as const;

/** The solver and the planner take the loop's mana at once: it is bottomless. */
function addLoopManaAtOnce(game: CodieGame, spell: string): void {
  if (manaPerLoopCopy(game, spell)[1] === 'R') game.pool.R += LOOP_MANA;
  else for (const colour of TREASURE_COLOURS) game.pool[colour] += LOOP_MANA;
}

/** The real game plays the loop: the spell and the first copy resolve, then each round Reiterate (buyback) is cast
 *  again for 6 and copies the spell, until the pool holds what the solver counted on. The first rounds are logged,
 *  the rest summed up. */
function playLoopRounds(game: CodieGame, spell: string): void {
  const [manaPerCopy, colour] = manaPerLoopCopy(game, spell);
  const colours = colour === 'R' ? (['R'] as const) : TREASURE_COLOURS;
  const poolBefore = { ...game.pool };
  const isDone = () =>
    colours.every(
      (loopColour) =>
        game.pool[loopColour] >= poolBefore[loopColour] + LOOP_MANA,
    );
  // a Treasure makes the colour that has gained least so far (so Reiterate's {R}{R} is always there)
  const gainOf = (loopColour: (typeof colours)[number]) =>
    game.pool[loopColour] - poolBefore[loopColour];
  const addCopyMana = () => {
    for (let mana = 0; mana < manaPerCopy; mana++)
      game.pool[firstMin([...colours], gainOf)] += 1;
  };
  addCopyMana(); // the spell itself
  let rounds = 0;
  for (;;) {
    addCopyMana(); // a Reiterate copy
    rounds++;
    if (rounds <= LOOP_ROUNDS_SHOWN)
      game.say(
        `  Reiterate (buyback) copies ${spell}: +${manaPerCopy}${colour === 'R' ? ' R' : ' (Treasures)'}`,
      );
    if (isDone() || rounds >= 1000) break;
    if (!game.pay(REITERATE_WITH_BUYBACK, true)) break;
  }
  if (rounds > LOOP_ROUNDS_SHOWN)
    game.say(
      `  ... Reiterate (buyback, {1}{R}{R} + {3}) copies ${spell}: repeats ${rounds - LOOP_ROUNDS_SHOWN} more times`,
    );
}

/** Flashback (R) on a spell in the graveyard: it may be cast again for its mana cost. */
export function flashbackCast(game: CodieGame, name: string): boolean {
  const card = game.graveyard.find((candidate) => candidate.name === name);
  if (!card || !spendSpell(game, FLASHBACK)) return false;
  return game.castInstantOrSorcery(card, true);
}

export function flashbackTutor(
  game: CodieGame,
  name: string,
  target: string,
): boolean {
  const card = game.graveyard.find((candidate) => candidate.name === name);
  const targetCard = game.library.find(
    (candidate) => candidate.name === target,
  );
  if (!card || !targetCard || !spendSpell(game, FLASHBACK)) return false;
  if (!game.pay(game.effectiveCost(card, null, true), true)) return false;
  game.takeCardIfThere(card, 'graveyard');
  game.putCard(card, 'exile');
  game.searchLibrary(() => {
    game.takeCardIfThere(targetCard, 'library');
    game.putCard(targetCard, 'hand');
  });
  return true;
}

export function suspendProfaneTutor(game: CodieGame, card: CardDef): boolean {
  if (!game.pay(Cost.parse('{1}{B}'), true)) return false;
  game.takeCardIfThere(card, 'hand');
  game.putCard(card, 'exile');
  game.suspended.push(2);
  game.say('suspend Profane Tutor');
  return true;
}

/** Cast a spell for its cost without resolving it (the solver applies the effect itself). */
export function spendSpell(
  game: CodieGame,
  name: string,
  base: Cost | null = null,
): CardDef | null {
  const card = game.cardInHand(name);
  if (!card) return null;
  const cost = game.effectiveCost(card, base);
  if (!game.pay(cost, true)) return null;
  game.takeCardIfThere(card, 'hand');
  game.putCard(card, 'graveyard');
  game.spellsCast += 1;
  game.weCastSpell(card);
  return card;
}

export function castUntapSpell(game: CodieGame, name: string): boolean {
  if (!spendSpell(game, name)) return false;
  game.untapLands(3);
  return true;
}

export function activateCodie(game: CodieGame): boolean {
  const permanent = game.findPermanent(CODIE);
  if (
    !permanent ||
    permanent.tapped ||
    permanent.sick ||
    !game.pay(new Cost(4))
  )
    return false;
  permanent.tapped = true;
  for (const colour of ['W', 'U', 'B', 'R', 'G'] as const)
    game.pool[colour] += 1;
  game.codieArmed += 1;
  return true;
}

export function castTutor(
  game: CodieGame,
  spell: string,
  target: string,
  top: boolean,
): boolean {
  const card = game.library.find((candidate) => candidate.name === target);
  if (!card || !spendSpell(game, spell)) return false;
  game.searchLibrary(() => {
    game.takeCardIfThere(card, 'library');
    if (top) {
      game.putCardsOnTopOfLibrary([card]);
      game.knownTop = 1;
    } else game.putCard(card, 'hand');
  });
  return true;
}

/** A draw spell on a stacked top: the cards it draws are known. */
export function castDrawSpellOnKnownTop(
  game: CodieGame,
  name: string,
): boolean {
  const card = spendSpell(
    game,
    name,
    name === 'Manamorphose' ? manamorphoseCost(game) : null,
  );
  if (!card) return false;
  if (name === 'Manamorphose') {
    game.draw(1);
    game.pool.R += 1;
    game.pool.B += 1;
    game.knownTop -= 1;
  } else if (name === 'Brainstorm') {
    game.draw(3);
    putCardsBackOnLibrary(game, 2);
    game.knownTop = Math.max(0, game.knownTop - 1);
  } else if (name === 'Frantic Search') {
    game.draw(2);
    game.discard(2);
    game.untapLands(3);
    game.knownTop -= 2;
  } else if (name === 'Stock Up') {
    lookAtTopAndKeep(game, 5, 2);
    game.knownTop = 0;
  } else if (name === 'Flow State') {
    const hasInstantAndSorcery =
      game.graveyard.some((card) => card.isInstant) &&
      game.graveyard.some((card) => card.isSorcery);
    lookAtTopAndKeep(game, 3, hasInstantAndSorcery ? 2 : 1);
    game.knownTop = Math.max(0, game.knownTop - 3);
  }
  return true;
}

/** A cantrip that draws the card on top of the library (the solver puts a tutored card there first). */
export function castCantripDrawingTop(game: CodieGame, name: string): boolean {
  const card = spendSpell(
    game,
    name,
    name === 'Manamorphose' ? manamorphoseCost(game) : null,
  );
  if (!card) return false;
  const [top] = game.takeTopCardsOfLibrary(1);
  if (top) game.putCard(top, 'hand');
  if (name === 'Manamorphose') {
    game.pool.R += 1;
    game.pool.B += 1;
  } // two mana of the colours we need
  return true;
}

/** How much a card is worth in a stacked window (what completes a kill, tutors, Ad Nauseam + Teferi's Protection). */
export function windowWeight(game: CodieGame, card: CardDef): number {
  const name = card.name;
  if (game.inHand(name)) return 0;
  if (name === TEFERIS_PROTECTION || name === AD_NAUSEAM) return 10;
  if (name === REITERATE) return 9;
  if (name === PROFANE_TUTOR) return game.isOnBattlefield(CODIE) ? 8 : 3;
  if (
    name === JESKAS_WILL ||
    name === MANA_GEYSER ||
    name === BRASS_BOUNTY ||
    FINISHERS.includes(name)
  )
    return 7;
  if (name === DEMONIC_TUTOR || name === 'Vampiric Tutor') return 6;
  if (
    name === 'Seething Song' ||
    name === 'Dark Ritual' ||
    name === 'Pyretic Ritual'
  )
    return 3;
  if (name === RETURN_THE_FAVOR || name === 'Manamorphose') return 2;
  return 0;
}

/** Lim-Dul's Vault: look at the top five, pay 1 life to put them on the bottom and look at the next five, as often as we like; the
 *  last five go on top in the order we want. We take the best of the first twelve windows (1 life each, never below 15 life). Under
 *  Teferi's Protection no life can be paid, so this must be cast before it. */
/** Lim-Dûl's Vault: the five-card window best for a kill (each window passed costs 1 life; never below 15 life). */
export function chooseVaultWindow(game: CodieGame): number {
  const maxLooks = Math.min(
    12,
    Math.floor(game.library.length / 5),
    Math.max(1, game.myLife - 15),
  );
  let best = 0,
    bestScore = -1;
  for (let windowIndex = 0; windowIndex < maxLooks; windowIndex++) {
    const score =
      game.library
        .slice(5 * windowIndex, 5 * windowIndex + 5)
        .reduce((total, card) => total + windowWeight(game, card), 0) -
      0.4 * windowIndex;
    if (score > bestScore) {
      best = windowIndex;
      bestScore = score;
    }
  }
  game.say(
    "Lim-Dul's Vault: window",
    best + 1,
    'on top, life',
    game.myLife - best,
  );
  return best;
}

/** The window's cards in the order to put them on top: the most useful for a kill first. */
export function orderVaultWindow(game: CodieGame, cards: CardDef[]): CardDef[] {
  return cards.sort(
    (first, second) => windowWeight(game, second) - windowWeight(game, first),
  );
}

export function castVault(game: CodieGame): boolean {
  if (!spendSpell(game, LIM_DUL_VAULT)) return false;
  game.resolve(C.get(LIM_DUL_VAULT));
  return true;
}

/** Codie activates (WUBRG for 4), the spell of mana value 1 is cast: the free Profane Tutor fetches the target. */
export function activateCodieForTutor(
  game: CodieGame,
  spell: string,
  target: string,
): boolean {
  const card = game.library.find((candidate) => candidate.name === target);
  const profaneTutor = game.library.find(
    (candidate) => candidate.name === PROFANE_TUTOR,
  );
  if (!card || !profaneTutor || !activateCodie(game)) return false;
  game.codieArmed -= 1; // used right away
  if (!spendSpell(game, spell)) return false;
  if (spell === 'Dark Ritual') game.pool.B += 3;
  // Codie's free spell is Profane Tutor, cast from the library: it searches for the target
  game.takeCardIfThere(profaneTutor, 'library');
  game.searchLibrary(() => {
    game.takeCardIfThere(card, 'library');
    game.putCard(card, 'hand');
  });
  game.putCard(profaneTutor, 'graveyard');
  return true;
}

export function castAdNauseamWithTeferi(game: CodieGame): boolean {
  const total = Cost.parse('{3}{B}{B}').plus(Cost.parse('{2}{W}'));
  if (
    !game.canPay(total, true) ||
    !game.cardInHand(TEFERIS_PROTECTION) ||
    !game.cardInHand(AD_NAUSEAM)
  )
    return false;
  spendSpell(game, TEFERIS_PROTECTION);
  spendSpell(game, AD_NAUSEAM);
  const keep = Math.min(game.library.length, game.config.ad_keep as number); // the bottom cards stay in the library (Pontus: all but the last 5)
  game.putCards(game.takeTopCardsOfLibrary(game.library.length - keep), 'hand');
  game.libraryInHand = true;
  return true;
}
