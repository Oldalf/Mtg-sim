/** The pieces of Sisay's loops: our permanents whose abilities a round is made of, and what may be sacrificed. */
import { rulesOfPermanent } from '../../../engine/card-rules/card-rules';
import { DEADPOOL } from '../../../engine/card-rules/copies';
import { activatedAbilitiesOf } from '../../../engine/game/activated-abilities';
import { Permanent } from '../../../engine/game/game-types';
import { CHATTERFANG, LILIANA, SISAY, WARREN_SOULTRADER } from '../cards';
import { KINNAN, SELVALA, SHANG_CHI } from '../fetch-order';
import { firstMin } from '../../../engine/util/lists';
import type { SisayGame } from '../game';

/** The abilities a round is made of (by the engine's names): untaps, Emiel's blink, Warren Soultrader's Treasure
 *  (a Squirrel sacrificed: Chatterfang makes another), and the damage of Mount Doom and Deathrite Shaman's drain. */
const isLoopAbility = (abilityName: string) =>
  abilityName.startsWith('untap') ||
  abilityName === 'blink' ||
  abilityName === 'treasure' ||
  isDamageAbility(abilityName);

/** Katilda's {4}{G}{W},{T}: a +1/+1 counter on each of our creatures (a loop ability only while game.isLookingForCounters). */
export const COUNTERS = 'counters';

export const isDamageAbility = (abilityName: string) =>
  abilityName === 'damage' || abilityName === 'drain';

/** The most untappers the search tries (more make it too wide to find a round). */
const MOST_UNTAPPERS_SEARCHED = 4;

/** The loop abilities a permanent has now: its own (after a text box exchange: Deadpool's), those Agatha's Soul
 *  Cauldron gives it, and for Marvin those of our other creatures. */
export function loopAbilitiesOf(
  game: SisayGame,
  permanent: Permanent,
): string[] {
  const names = new Set<string>();
  for (const ability of activatedAbilitiesOf(game, permanent))
    if (
      ability.loyalty === undefined &&
      (isLoopAbility(ability.name) ||
        (game.isLookingForCounters && ability.name === COUNTERS))
    )
      names.add(ability.name);
  return [...names];
}

/** Our permanents with a loop ability (Ioreth, Marvin, Emiel, Formidable Speaker, Warren Soultrader, Deathrite,
 *  Mount Doom). */
export function loopPieces(game: SisayGame): Permanent[] {
  const pieces = game.battlefield.filter(
    (permanent) =>
      !permanent.token && loopAbilitiesOf(game, permanent).length > 0,
  );
  const isUntapper = (permanent: Permanent) =>
    loopAbilitiesOf(game, permanent).some((name) => name.startsWith('untap'));
  const untappers = pieces.filter(isUntapper);
  if (untappers.length <= MOST_UNTAPPERS_SEARCHED) return pieces;
  // many untappers (Katilda's counters with Ioreth in the Cauldron): the search tries a few, those with untaps of
  // their own first (Deadpool with Ioreth's text box), then legends (Ioreth's second untap reaches them); never by
  // tapped state (the pieces must stay the same through a round)
  const rank = (permanent: Permanent) =>
    (rulesOfPermanent(permanent)?.activatedAbilities?.some((ability) =>
      ability.name.startsWith('untap'),
    )
      ? 2
      : 0) + (permanent.card.types.has('legendary') ? 1 : 0);
  const kept = new Set(
    untappers
      .map((permanent, index) => ({ permanent, index }))
      .sort(
        (first, second) =>
          rank(second.permanent) - rank(first.permanent) ||
          first.index - second.index,
      )
      .slice(0, MOST_UNTAPPERS_SEARCHED)
      .map((entry) => entry.permanent),
  );
  return pieces.filter((piece) => !isUntapper(piece) || kept.has(piece));
}

/** Creatures Soultrader never sacrifices: they make the mana or the combo go (Pontus, 2026-12-07). */
const KEPT_FROM_SACRIFICE = new Set([
  SISAY,
  CHATTERFANG,
  LILIANA,
  WARREN_SOULTRADER,
  SHANG_CHI,
  KINNAN,
  SELVALA,
  'Katilda, Dawnhart Prime',
  DEADPOOL,
]);

/** The creature Soultrader sacrifices: a token that is no piece (a Squirrel); without one, to start the Squirrels,
 *  the creature we want least that no line needs (Gran-Gran in Pontus's game 2). Never a piece. */
export function creatureToSacrificeForTreasure(
  game: SisayGame,
  pieces: Permanent[],
): Permanent | null {
  const others = game
    .creatures()
    .filter((creature) => !pieces.includes(creature));
  const token = others.find((creature) => creature.token);
  if (token) return token;
  // a creature that is no token only to start the Squirrels
  if (!game.isOnBattlefield(CHATTERFANG)) return null;
  const spare = others.filter(
    (creature) =>
      !KEPT_FROM_SACRIFICE.has(creature.card.name) && !creature.isEarthbent,
  );
  return spare.length
    ? firstMin(spare, (creature) => game.battlefieldValue(creature.card))
    : null;
}

/** Runs `play` with the loop pieces kept out of payments. */
export function withPiecesKept<T>(game: SisayGame, play: () => T): T {
  const before = game.loopPieceNames;
  game.loopPieceNames = [...loopPieces(game).map((piece) => piece.card.name)];
  try {
    return play();
  } finally {
    game.loopPieceNames = before;
  }
}

/** Deadpool's sacrifice ability, on whichever creature has his text box. */
export const DEADPOOL_TEXT_SACRIFICE = 'each other player draws';
