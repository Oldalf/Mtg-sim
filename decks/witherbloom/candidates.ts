/** Everything Witherbloom's AI may do now, with a score each (higher first). */
import { HOLD } from './cards';
import type { WitherbloomGame } from './game';
import { Cost, CardDef } from '../../engine/cards/cards';
import { Candidate } from '../../engine/game/game-types';

type AddCandidate = (
  score: number,
  cost: Cost,
  isInstantOrSorcery: boolean,
  action: () => boolean,
  rock?: CardDef,
) => void;

export function buildCandidates(
  game: WitherbloomGame,
  _main2: boolean,
): Candidate[] {
  const candidates: Candidate[] = [];
  const add: AddCandidate = (score, cost, isInstantOrSorcery, action, rock) =>
    candidates.push({ score, cost, isInstantOrSorcery, action, rock });

  for (const commander of game.command.slice())
    add(
      95,
      game.commanderCost(commander, game.effectiveCost(commander)),
      false,
      () => game.castPerm(commander, true),
    );
  const seenNames = new Set<string>();
  for (const card of game.hand.slice()) {
    if (seenNames.has(card.name) || card.land !== null || HOLD.has(card.name))
      continue;
    seenNames.add(card.name);
    const cost = game.effectiveCost(card);
    if (card.isInstantOrSorcery) {
      add(30, cost, true, () => game.castInstantOrSorcery(card));
      continue;
    }
    add(
      game.battlefieldValue(card),
      cost,
      false,
      () => game.castPerm(card),
      card.rock ? card : undefined,
    );
  }
  return candidates;
}
