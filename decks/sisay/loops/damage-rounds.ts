/** Winning with endless mana by damage: Mount Doom's or Deathrite's rounds, or blinks of Orcish Bowmasters. */
import { MOUNT_DOOM } from '../../../engine/card-rules/untappers';
import { ORCISH_BOWMASTERS } from '../../../engine/card-rules/permanents';
import { EMIEL } from '../fetch-order';
import type { SisayGame } from '../game';
import {
  type LoopMove,
  quietCopy,
  playMoves,
  describeMoves,
  canActivateNow,
} from './moves';
import {
  MANA_ROUNDS_BEFORE_DAMAGE_SEARCH,
  worksFromHere,
  makeManaUntil,
  type ManaSupply,
  makeManaFrom,
  fetchWithSisay,
} from './mana-rounds';
import { findRound } from './find-round';
import { piecesState, positionOf, totalLife } from './position';

const DAMAGE_ROUNDS_PLAYED_FOR_REAL = 3;

/** Deathrite's drain: 2 a round from each opponent, so 20 rounds beat 40 life. */
const MOST_DRAIN_ROUNDS = 25;

/** The damage rounds: three for real, then the rest shortcut. */
export function playDamageRounds(
  game: SisayGame,
  manaRound: LoopMove[],
): boolean {
  // the damage round is looked for with mana to spare (some mana rounds first, on a copy)
  const withMana = quietCopy(game);
  for (let rounds = 0; rounds < MANA_ROUNDS_BEFORE_DAMAGE_SEARCH; rounds++)
    playMoves(withMana, manaRound);
  const damageRound = findRound(withMana, 'damage');
  if (!damageRound) return false;
  if (damageRound.setup.length) {
    const piecesBeforeSetup = piecesState(withMana);
    const canPlaySetup = () =>
      piecesState(game) === piecesBeforeSetup &&
      worksFromHere(game, [
        ...damageRound.setup,
        ...damageRound.repeat,
        ...manaRound,
      ]);
    if (!makeManaUntil(game, manaRound, canPlaySetup)) return false;
    if (!playMoves(game, damageRound.setup)) return false;
    playMoves(withMana, damageRound.setup);
  }
  // the pieces as the damage round starts (where the mana rounds and the setup leave them)
  const damageRoundStart = piecesState(withMana);
  // Mount Doom's rounds repeat for ever; Deathrite's drain needs an instant or sorcery card each time, so its
  // rounds are all played for real
  const isEndless = damageRound.repeat.some(
    (move) => move.ability === 'damage',
  );
  const roundsForReal = isEndless
    ? DAMAGE_ROUNDS_PLAYED_FOR_REAL
    : MOST_DRAIN_ROUNDS;
  for (let round = 0; round < roundsForReal; round++) {
    if (game.hasWon()) break;
    const before = positionOf(game);
    // with mana to start the next mana round after it (Selvala's {G}: a round that spends it all stops the loop)
    const canPlayRound = () =>
      piecesState(game) === damageRoundStart &&
      worksFromHere(game, [...damageRound.repeat, ...manaRound]);
    if (!makeManaUntil(game, manaRound, canPlayRound)) return false;
    if (!playMoves(game, damageRound.repeat)) return false;
    const after = positionOf(game);
    if (after.pieces !== damageRoundStart || after.life >= before.life)
      return game.hasWon();
  }
  if (game.hasWon() || !isEndless) {
    if (game.hasWon() && !isEndless)
      game.sayHighlight(
        `Deathrite drains: ${describeMoves(damageRound.repeat)}`,
      );
    game.wonWithLoop = game.hasWon();
    return game.wonWithLoop;
  }
  game.sayHighlight(
    `endless Mount Doom: ${describeMoves(damageRound.repeat)}, repeated`,
  );
  game.wonWithLoop = true;
  game.withCardDealingDamage(MOUNT_DOOM, () => {
    for (let i = 0; i < game.life.length; i++)
      if (game.isOpponentAlive(i)) game.damageOpponent(i, game.life[i]);
  });
  return game.hasWon();
}

const BOWMASTERS_BLINKS_PLAYED_FOR_REAL = 3;

/** With endless mana: Emiel blinks Orcish Bowmasters for ever, 1 damage each time it enters (Pontus, 2026-12-11).
 *  Emiel is fetched or cast if needed, Bowmasters cast from hand. Three blinks for real, then the rest shortcut. */
export function playBowmastersBlinks(
  game: SisayGame,
  supply: ManaSupply,
): boolean {
  const inHand = (name: string) => game.hand.find((card) => card.name === name);
  if (!game.isOnBattlefield(ORCISH_BOWMASTERS) && !inHand(ORCISH_BOWMASTERS))
    return false;
  const cast = (name: string) => {
    const card = inHand(name);
    if (!card) return false;
    const cost = game.effectiveCost(card);
    return (
      makeManaFrom(game, supply, () => game.canPay(cost)) &&
      game.castPermanent(card)
    );
  };
  if (!game.isOnBattlefield(EMIEL) && !cast(EMIEL))
    fetchWithSisay(game, EMIEL, supply);
  if (!game.isOnBattlefield(EMIEL)) return false;
  if (!game.isOnBattlefield(ORCISH_BOWMASTERS) && !cast(ORCISH_BOWMASTERS))
    return false;
  for (let blinks = 0; blinks < BOWMASTERS_BLINKS_PLAYED_FOR_REAL; blinks++) {
    if (game.hasWon()) break;
    const lifeBefore = totalLife(game);
    const canBlink = () => {
      const bowmasters = game.findPermanent(ORCISH_BOWMASTERS);
      return (
        !!bowmasters &&
        canActivateNow(game, game.findPermanent(EMIEL), 'blink', [bowmasters])
      );
    };
    if (!makeManaFrom(game, supply, canBlink)) return false;
    game.activateAbility(game.findPermanent(EMIEL)!, 'blink', [
      game.findPermanent(ORCISH_BOWMASTERS)!,
    ]);
    if (totalLife(game) >= lifeBefore) return false;
  }
  if (!game.hasWon()) {
    game.sayHighlight(
      'endless Orcish Bowmasters: Emiel blinks it, 1 damage each time, repeated',
    );
    game.withCardDealingDamage(ORCISH_BOWMASTERS, () => {
      for (let i = 0; i < game.life.length; i++)
        if (game.isOpponentAlive(i)) game.damageOpponent(i, game.life[i]);
    });
  }
  game.wonWithLoop = game.hasWon();
  return game.wonWithLoop;
}
