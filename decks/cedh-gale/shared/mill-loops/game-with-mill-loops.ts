/** What a Gale deck keeps to play the loops of this folder (gale-floodcaller-mill, gale-haunted-undying). */
import { CardDef } from '../../../../engine/cards/cards';
import type { CedhGaleGame } from '../game';
import type { RockLoop } from './rock-rounds';

export interface GameWithMillLoops extends CedhGaleGame {
  /** The loop this turn: declared (the others may answer it), or it stands (they could not stop it). */
  loopThisTurn: 'none' | 'declared' | 'stands';
  /** The loop while its rounds are played. */
  loopBeingPlayed: RockLoop | null;
  /** The tutor the loop pays for takes Brain Freeze. */
  isLookingForBrainFreeze: boolean;
  /** The instant in our graveyard we cast a sorcery for (gale-casts.ts). */
  instantGaleMustCast: string | null;
  /** The reanimation spell is cast for Hullbreaker Horror, not for another creature. */
  isReanimatingHullbreaker: boolean;
  /** A piece of a win in our hand: not spent as the spell that starts Hullbreaker Horror's loop. */
  isHeldPieceOfOurWin(card: CardDef): boolean;
  /** Does a mill loop miss at most one card? */
  isLoopClose(): boolean;
}
