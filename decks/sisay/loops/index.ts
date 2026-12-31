/**
 * Sisay's endless loops: endless mana, then endless untaps of Mount Doom. The check asks what the board can do, not
 * which named combo is out. It tries short rounds of the loop pieces' abilities (an untap, Emiel's blink, Mount Doom's
 * damage: their rules are the engine's, engine/card-rules/untappers.ts) on copies of the game:
 *
 * - a mana round comes back to the same pieces tapped and untapped with more mana than before (Derevi blinked by
 *   Emiel untapping a big Selvala; Ioreth and Marvin untapping each other and a legend that makes mana);
 * - a damage round comes back to the same pieces with the opponents lower.
 *
 * Then it plays them for real: mana rounds until a damage round can be paid, then the damage round, three times. If
 * each real round did what the copy said, the rest is shortcut: the opponents lose the life they have left to Mount
 * Doom. With endless mana and no damage round yet, Sisay fetches legends first (her search costs WUBRG).
 *
 * With endless mana and still no damage round, the Deadpool draw-out (Pontus, 2026-12-06), only under a Silence
 * effect: Emiel blinks Deadpool, who exchanges text boxes with Sisay as he enters; Sisay sacrifices herself with his
 * text ({3}: each opponent draws a card) and goes to the command zone; we cast her again. Three rounds for real, then
 * the opponents draw their libraries out. Goldfish games only for now (a pod's table would deal every card).
 *
 * A piece's mana is never spent on a cost while a round is played (SisayGame.loopPieceNames): an untapper tapped for
 * mana would break the round. Shang-Chi's mana (only for creatures' abilities) counts in a round: Ioreth and Marvin
 * untapping him and each other make endless mana for Sisay's search, Emiel's blink and Selvala. What he taps for
 * before an untap goes into the pool and may pay anything (an overstatement: Sisay fetches Selvala first).
 */
import { rulesOf } from '../../../engine/card-rules/card-rules';
import { MOUNT_DOOM } from '../../../engine/card-rules/untappers';
import { ORCISH_BOWMASTERS } from '../../../engine/card-rules/permanents';
import { DEATHRITE } from '../cards';
import type { SisayGame } from '../game';
import {
  hasSquirrelTreasures,
  canTreasuresPayForLiliana,
  fetchLilianaWithTreasures,
} from './treasures';
import { loopAbilitiesOf, loopPieces, withPiecesKept } from './pieces';
import { findRound } from './find-round';
import { playMoves, describeMoves } from './moves';
import {
  playManaRound,
  searchWithSisay,
  type ManaSupply,
  worksFromHere,
} from './mana-rounds';
import { playDamageRounds, playBowmastersBlinks } from './damage-rounds';
import { addUntappers } from './more-untappers';
import { playCounterRounds } from './counter-rounds';
import { playDrawOut } from './draw-out';

/** Could a round repeat at all: two untappers (they untap each other), a blink and a creature with an enter
 *  trigger (Emiel and Derevi), or the Squirrel Treasures (Soultrader, Chatterfang and Liliana); and Mount Doom,
 *  Deathrite or Sisay to use the mana? A cheap check before the search. */
export function mayHaveLoop(game: SisayGame): boolean {
  if (
    !game.isOnBattlefield(MOUNT_DOOM) &&
    !game.isOnBattlefield(DEATHRITE) &&
    !game.isOnBattlefield(ORCISH_BOWMASTERS) &&
    !game.sisay()
  )
    return false;
  if (hasSquirrelTreasures(game) || canTreasuresPayForLiliana(game))
    return true;
  let untappers = 0;
  let hasBlink = false;
  for (const permanent of game.battlefield) {
    const abilities = loopAbilitiesOf(game, permanent);
    if (abilities.some((abilityName) => abilityName.startsWith('untap')))
      untappers++;
    if (abilities.includes('blink')) hasBlink = true;
  }
  const hasCreatureWithEnterTrigger = () =>
    game.creatures().some((creature) => !!rulesOf(creature.card)?.onEnter);
  return untappers >= 2 || (hasBlink && hasCreatureWithEnterTrigger());
}

/** Looks for the loops and plays them (the win is then the engine's check). False when there was no endless mana. */
export function goForTheLoops(game: SisayGame): boolean {
  // the planner's look-ahead games skip the loops: the real game always tries them first (the top score), and a
  // search in every look-ahead made games nine times slower
  if (game.inRollout) return false;
  // once per board: without a damage round, playing the mana again changes nothing (and floods the log); the
  // tokens are left out (the Squirrel Treasures make more each round)
  const board = `${game.turn}|${game.battlefield
    .filter((permanent) => !permanent.token)
    .map((permanent) => permanent.card.name)
    .sort()
    .join(',')}`;
  if (game.boardLoopsWerePlayedOn === board) return false;
  fetchLilianaWithTreasures(game);
  const manaRound = findRound(game, 'mana');
  if (!manaRound) return false;
  game.boardLoopsWerePlayedOn = board;
  game.noteIfTheOpponentsAreLockedOut();
  // the interactive goldfish: what the opponents may answer, and their life to put back if they stop the win
  const pieces = loopPieces(game);
  game.declareWin({
    spells: [],
    perms: pieces
      .filter((piece) => piece.isCreature)
      .map((piece) => piece.card.name),
    abilities: pieces.map((piece) => piece.card.name),
  });
  withPiecesKept(game, () => {
    if (!playMoves(game, manaRound.setup)) return;
    if (!playManaRound(game, manaRound.repeat)) return;
    game.say('endless mana:', describeMoves(manaRound.repeat));
    searchWithSisay(game, manaRound.repeat);
    if (playDamageRounds(game, manaRound.repeat)) return;
    const supply: ManaSupply = { round: manaRound.repeat };
    if (playBowmastersBlinks(game, supply)) return;
    const hasNewUntappers = addUntappers(game, supply);
    if (hasNewUntappers) {
      // (the new untappers are pieces too, kept out of payments; a mana round that lost a piece is looked for again)
      const isWon = withPiecesKept(game, () => {
        if (!worksFromHere(game, supply.round)) {
          const found = findRound(game, 'mana');
          if (!found || !playMoves(game, found.setup)) return false;
          supply.round = found.repeat;
        }
        return playDamageRounds(game, supply.round);
      });
      if (isWon) return;
    }
    // no damage round: Katilda's endless counters, then the attack
    if (withPiecesKept(game, () => playCounterRounds(game, supply))) return;
    playDrawOut(game, manaRound.repeat);
  });
  return true;
}
