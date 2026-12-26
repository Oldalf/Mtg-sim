/**
 * The win without Thassa's Oracle: endless black mana with Scholar of the Ages, then Torment of Hailfire.
 *
 * Persist brings Scholar back and she returns Persist itself and a sacrifice spell to hand. Sacrifice makes seven black
 * mana of her, Persist brings her back again: four mana more each round. With four mana (Entomb, Persist and Sacrifice
 * in hand) the first Persist returns Entomb, which then puts Torment in the graveyard for her last trigger.
 *
 * Phyrexian Altar does it without a sacrifice spell: a ritual, then Scholar for a black mana, and she returns the ritual
 * with Persist.
 *
 * The loop is tried on a copy of the game and played for real only when the copy wins. In a pod the others may answer
 * it once, as the first spell that brings Scholar back is cast (as gale-floodcaller-mill does with its loop).
 */
import { CardDef, Cost } from '../../../engine/cards/cards';
import { Candidate } from '../../../engine/game/game-types';
import { COMBO_SCORE } from '../../../engine/game/oracle-combo-deck';
import { PHYREXIAN_ALTAR } from './cards';
import type { GaleHauntedUndyingGame } from './game';

export const SCHOLAR = 'Scholar of the Ages';
export const TORMENT = 'Torment of Hailfire';
const ENTOMB = 'Entomb';
/** The best of each first: Persist costs no life, Sacrifice makes seven mana where Culling the Weak makes four. */
export const REANIMATION_SPELLS_FOR_SCHOLAR = ['Persist', 'Reanimate'];
export const SACRIFICE_SPELLS = ['Sacrifice', 'Culling the Weak'];
/** They pay for the next round when Phyrexian Altar sacrifices Scholar. */
const RITUALS_WITH_THE_ALTAR = ['Dark Ritual', 'Cabal Ritual'];
/** Just below the Oracle win, which needs fewer spells to resolve; above it with scholar_loop_first. */
const SCHOLAR_LOOP_SCORE = COMBO_SCORE - 2;
const SCHOLAR_LOOP_FIRST_SCORE = COMBO_SCORE + 2;
const LIFE_LOST_PER_REPEAT = 3;
/** Repeats beyond what the opponents can pay for. */
const SPARE_REPEATS = 2;
/** Torment of Hailfire's {B}{B}. */
const TORMENT_COLOURED_MANA = 2;
const MOST_SPELLS_IN_THE_LOOP = 400;

const namedCard = (cards: CardDef[], name: string): CardDef | undefined =>
  cards.find((card) => card.name === name);

const firstNamed = (cards: CardDef[], names: string[]): CardDef | undefined =>
  names.map((name) => namedCard(cards, name)).find((card) => card);

export function scholarLoopCandidates(
  game: GaleHauntedUndyingGame,
): Candidate[] {
  if (!mayHaveTheLoop(game) || !game.isWinAllowedNow()) return [];
  return [
    {
      score: game.config.scholar_loop_first
        ? SCHOLAR_LOOP_FIRST_SCORE
        : SCHOLAR_LOOP_SCORE,
      cost: new Cost(0),
      isInstantOrSorcery: false,
      isPaidInItsAction: true,
      winsTheGame: true,
      action: () => {
        // (counted here: a copy of the game doesn't see the opponents' hands and permanents)
        game.tormentRepeatsNeeded = repeatsNeeded(game);
        const copy = game.clone();
        copy.verbose = false;
        copy.inRollout = true;
        return playScholarLoop(copy) && copy.hasWon() && playScholarLoop(game);
      },
    },
  ];
}

/** The spells that make mana of Scholar: with Phyrexian Altar out the rituals too. */
const spellsThatPayForARound = (game: GaleHauntedUndyingGame): string[] =>
  game.isOnBattlefield(PHYREXIAN_ALTAR)
    ? [...SACRIFICE_SPELLS, ...RITUALS_WITH_THE_ALTAR]
    : SACRIFICE_SPELLS;

/** Every card the loop needs is where it can be used (the mana is tried on a copy). */
function mayHaveTheLoop(game: GaleHauntedUndyingGame): boolean {
  const hasEntomb = !!namedCard(game.hand, ENTOMB);
  const isWithinReach = (names: string[]) =>
    !!firstNamed(game.graveyard, names) ||
    (hasEntomb && !!firstNamed(game.library, names));
  return (
    !!firstNamed(game.hand, REANIMATION_SPELLS_FOR_SCHOLAR) &&
    (game.isOnBattlefield(SCHOLAR) || isWithinReach([SCHOLAR])) &&
    (!!firstNamed(game.hand, spellsThatPayForARound(game)) ||
      isWithinReach(spellsThatPayForARound(game))) &&
    (!!namedCard(game.hand, TORMENT) || isWithinReach([TORMENT]))
  );
}

/** True when the loop was started (it may have been answered), false when it could not go on. */
function playScholarLoop(game: GaleHauntedUndyingGame): boolean {
  game.scholarLoop = 'playing';
  game.winCommittedOnTurn = game.turn;
  try {
    for (let i = 0; i < MOST_SPELLS_IN_THE_LOOP; i++) {
      if (canCastFinalTorment(game)) return castFinalTorment(game);
      if (sacrificesScholarToTheAltar(game)) continue;
      const spell = nextSpell(game);
      if (!spell) return false;
      if (isAnswered(game, spell)) return true;
      if (!game.castInstantOrSorcery(spell)) return false;
      // (Reanimate costs seven life a round)
      if (game.died || game.myLife <= 0) return !game.inRollout;
    }
    return false;
  } finally {
    game.scholarLoop = 'none';
  }
}

/** The others may answer the first spell that brings Scholar back. When it stands, so does the loop. */
function isAnswered(game: GaleHauntedUndyingGame, spell: CardDef): boolean {
  if (
    game.scholarLoop !== 'playing' ||
    !REANIMATION_SPELLS_FOR_SCHOLAR.includes(spell.name)
  )
    return false;
  if (!game.inRollout) {
    game.scholarLoop = 'declared';
    game.scholarLoopStarter = spell;
    if (game.podAnswersWin()) return true;
  }
  game.scholarLoop = 'stands';
  return false;
}

/** With no spell left that makes mana, the Altar takes Scholar for a black one. */
function sacrificesScholarToTheAltar(game: GaleHauntedUndyingGame): boolean {
  const scholar = game.findPermanent(SCHOLAR);
  const altar = game.findPermanent(PHYREXIAN_ALTAR);
  if (!scholar || !altar) return false;
  if (firstNamed(game.hand, spellsThatPayForARound(game))) return false;
  return game.activateAbility(altar, 'mana', [scholar]);
}

function nextSpell(game: GaleHauntedUndyingGame): CardDef | null {
  if (game.isOnBattlefield(SCHOLAR))
    return firstNamed(game.hand, spellsThatPayForARound(game)) ?? null;
  const entomb = namedCard(game.hand, ENTOMB);
  const reanimation = firstNamed(game.hand, REANIMATION_SPELLS_FOR_SCHOLAR);
  if (!namedCard(game.graveyard, SCHOLAR)) return entomb ?? null;
  if (!reanimation) return null;
  const canEntombFirst =
    entomb &&
    namedCard(game.library, TORMENT) &&
    game.canPay(
      game.effectiveCost(entomb).plus(game.effectiveCost(reanimation)),
      true,
    );
  return canEntombFirst ? entomb : reanimation;
}

/** What Entomb puts in the graveyard: Scholar, then Torment, then a better spell for the loop. */
export function cardToEntombForTheLoop(
  game: GaleHauntedUndyingGame,
  candidates: CardDef[],
): CardDef | undefined {
  const isScholarMissing =
    !namedCard(game.graveyard, SCHOLAR) && !game.isOnBattlefield(SCHOLAR);
  return firstNamed(candidates, [
    ...(isScholarMissing ? [SCHOLAR] : []),
    TORMENT,
    ...REANIMATION_SPELLS_FOR_SCHOLAR.slice(0, 1),
    ...spellsThatPayForARound(game),
  ]);
}

/** How much Scholar wants to return this card: Torment when we can pay for it, else what the next round needs. */
export function scholarReturnValue(
  game: GaleHauntedUndyingGame,
  card: CardDef,
): number {
  const holdsOneOf = (names: string[]) => !!firstNamed(game.hand, names);
  if (card.name === TORMENT) return isManaEnough(game) ? 100 : 0;
  if (REANIMATION_SPELLS_FOR_SCHOLAR.includes(card.name))
    return holdsOneOf(REANIMATION_SPELLS_FOR_SCHOLAR)
      ? 10
      : 90 - REANIMATION_SPELLS_FOR_SCHOLAR.indexOf(card.name);
  const payingSpells = spellsThatPayForARound(game);
  if (payingSpells.includes(card.name))
    return holdsOneOf(payingSpells) ? 20 : 80 - payingSpells.indexOf(card.name);
  if (card.name === ENTOMB)
    return namedCard(game.library, TORMENT) && !holdsOneOf([ENTOMB]) ? 70 : 5;
  return 1;
}

// ================================================================ finding and keeping the pieces
/** Entomb (or Scholar in the graveyard), a spell that brings her back, a spell that sacrifices her: the names that
 *  fill each place we still miss. (Entomb finds Torment.) */
function missingPieces(game: GaleHauntedUndyingGame): string[][] {
  return [
    [ENTOMB],
    REANIMATION_SPELLS_FOR_SCHOLAR,
    spellsThatPayForARound(game),
  ].filter((names) => !firstNamed(game.hand, names));
}

/** Is the loop in this list, with Scholar where Entomb or a reanimation spell reaches her? */
function isLoopInTheDeck(game: GaleHauntedUndyingGame): boolean {
  const cards = [...game.library, ...game.graveyard];
  return (
    !!namedCard(cards, SCHOLAR) &&
    !!namedCard([...cards, ...game.hand], TORMENT)
  );
}

/** The piece of the loop a tutor should take: the last one, or with scholar_loop_first any, as long as the loop misses
 *  no more pieces than the Oracle win does. */
export function scholarPieceToFind(
  game: GaleHauntedUndyingGame,
  allowed: (card: CardDef) => boolean,
): CardDef | null {
  if (!isLoopInTheDeck(game)) return null;
  const missing = missingPieces(game);
  const oraclePiecesMissing =
    (game.hasOracle() ? 0 : 1) + (game.libraryExilerInHand() ? 0 : 1);
  const mostMissing = game.config.scholar_loop_first ? oraclePiecesMissing : 1;
  if (!missing.length || missing.length > mostMissing) return null;
  const findable = game.library.filter(allowed);
  return (
    missing.map((names) => firstNamed(findable, names)).find((card) => card) ??
    null
  );
}

const LAST_PIECES_VALUE = 96;
const FIRST_PIECE_VALUE = 62;

/** What a piece of the loop in hand is worth with the others we hold, or null for any other card. */
export function scholarPieceValue(
  game: GaleHauntedUndyingGame,
  card: CardDef,
): number | null {
  const isPiece = [
    ENTOMB,
    ...REANIMATION_SPELLS_FOR_SCHOLAR,
    ...SACRIFICE_SPELLS,
  ].includes(card.name);
  if (!isPiece || !isLoopInTheDeck(game)) return null;
  return missingPieces(game).length <= 1
    ? LAST_PIECES_VALUE
    : FIRST_PIECE_VALUE;
}

// ================================================================ Torment of Hailfire
/** An opponent gives up a card or a permanent for each repeat, and loses life for the others. */
function repeatsNeeded(game: GaleHauntedUndyingGame): number {
  const repeatsToKill = game.life.map((life, slot) =>
    game.isOpponentAlive(slot)
      ? game.cardsAndPermanentsOfOpponent(slot) +
        Math.ceil(life / LIFE_LOST_PER_REPEAT)
      : 0,
  );
  return Math.max(...repeatsToKill) + SPARE_REPEATS;
}

function isManaEnough(game: GaleHauntedUndyingGame): boolean {
  return game.canPay(
    new Cost(game.tormentRepeatsNeeded, 0, TORMENT_COLOURED_MANA),
    true,
  );
}

const canCastFinalTorment = (game: GaleHauntedUndyingGame): boolean =>
  !!namedCard(game.hand, TORMENT) && isManaEnough(game);

function castFinalTorment(game: GaleHauntedUndyingGame): boolean {
  return game.castInstantOrSorceryWithX(
    namedCard(game.hand, TORMENT)!,
    game.tormentRepeatsNeeded,
  );
}
