/** Everything Sisay's AI may do now, with a score each (higher first). */
import { HOLD } from './cards';
import type { SisayGame } from './game';
import { CardDef, Cost } from '../../engine/cards/cards';
import { Candidate } from '../../engine/game/game-types';

export function buildCandidates(game: SisayGame, _main2: boolean): Candidate[] {
  const candidates: Candidate[] = [];
  const add = (
    score: number,
    cost: Cost,
    isInstantOrSorcery: boolean,
    action: () => boolean,
    rock?: CardDef,
  ) => candidates.push({ score, cost, isInstantOrSorcery, action, rock });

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
    if (card.isInstantOrSorcery)
      add(30, cost, true, () => game.castInstantOrSorcery(card));
    else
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
