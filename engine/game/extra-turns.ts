/**
 * Extra turns that lose the game at their end step: Final Fortune ({R}{R}, instant) and Last Chance ({R}{R},
 * sorcery). The card rule (engine/card-rules/extra-turn-spells.ts) queues the turn (GameCore.pendingExtraTurns); the
 * turn loop (turn.ts, pod.ts) takes it right after this one, with no opponent's turn in between, and we lose at its
 * end step unless we won first.
 *
 * The AI casts one only when the extra turn wins: in main 2 and in our end step (Final Fortune only: an instant;
 * after Necropotence's cards), the turn is played out on copies of the game with the library shuffled (the draw is
 * not known), and every copy must win. A win in an extra turn counts for the turn it follows (turnForResults).
 */
import type { CardDef } from '../cards/cards';
import { Rng } from '../util/rng';
import { EXTRA_TURN_SPELLS } from '../card-rules/extra-turn-spells';
import type { GameCore } from './game-core';
import { canCastSorceriesNow } from './instant-speed';
import {
  PlayableExileEntry,
  costToPlayFromExile,
  entriesPlayableFromExile,
} from './playable-exile';
import { playTurn } from './turn';

/** Copies of the extra turn played before we cast one (each with its own draw): every one must win, since a miss
 *  loses the game. Two let a line that wins half the time through a quarter of the time. */
const EXTRA_TURN_ROLLOUTS = 8;

/** Main 2 or our end step: cast an extra-turn spell (from hand or the playable exile) when the extra turn wins on
 *  every copy. Returns true when one was cast. `isEndStep`: called in our end step, before the cleanup discard. */
export function castExtraTurnSpellIfItWins(
  game: GameCore,
  isEndStep: boolean,
): boolean {
  if (game.inRollout) return false;
  const wasInOurEndStep = game.isInOurEndStep;
  game.isInOurEndStep = isEndStep; // a sorcery (Last Chance) only in main 2
  try {
    for (const spellName of extraTurnSpellsWeCanCast(game)) {
      if (!doesExtraTurnWin(game, spellName, isEndStep)) continue;
      return castExtraTurnSpell(game, spellName);
    }
    return false;
  } finally {
    game.isInOurEndStep = wasInOurEndStep;
  }
}

/** The extra-turn spells we could cast now, by name. */
function extraTurnSpellsWeCanCast(game: GameCore): string[] {
  const names = new Set<string>();
  for (const card of game.hand)
    if (EXTRA_TURN_SPELLS.has(card.name) && canCastFromHand(game, card))
      names.add(card.name);
  for (const entry of extraTurnEntries(game))
    if (game.canPay(costToPlayFromExile(game, entry), true))
      names.add(entry.card.name);
  return [...names];
}

function canCastFromHand(game: GameCore, card: CardDef): boolean {
  return (
    game.canCastSpells() &&
    (card.isInstant || canCastSorceriesNow(game)) &&
    game.canPay(game.effectiveCost(card), true)
  );
}

function extraTurnEntries(game: GameCore): PlayableExileEntry[] {
  return entriesPlayableFromExile(game).filter(
    (entry) =>
      EXTRA_TURN_SPELLS.has(entry.card.name) &&
      (entry.card.isInstant || canCastSorceriesNow(game)),
  );
}

/** Casts the spell from hand, or else from the playable exile. */
function castExtraTurnSpell(game: GameCore, spellName: string): boolean {
  const card = game.hand.find((handCard) => handCard.name === spellName);
  if (card) return game.castInstantOrSorcery(card) !== false;
  const entry = extraTurnEntries(game).find(
    (exiled) => exiled.card.name === spellName,
  );
  return entry !== undefined && game.playFromPlayableExile(entry);
}

/** Does the extra turn win on every copy? Each copy casts the spell, ends this turn and plays the extra one. */
function doesExtraTurnWin(
  game: GameCore,
  spellName: string,
  isEndStep: boolean,
): boolean {
  for (let rollout = 0; rollout < EXTRA_TURN_ROLLOUTS; rollout++) {
    const copy = game.copyForSearch();
    copy.rng = new Rng(Math.floor(game.rng.random() * 4294967296));
    copy.rng.shuffle(copy.library);
    if (!castExtraTurnSpell(copy, spellName)) return false;
    copy.isInOurEndStep = false;
    if (isEndStep) copy.discardToMaximumHandSize();
    else {
      copy.enterStep('end');
      copy.endTurn();
    }
    copy.endUntilEndOfTurnEffects();
    copy.expirePlayableExileAtEndOfOurTurn();
    if (!playTurn(copy) || copy.died) return false;
  }
  return true;
}
