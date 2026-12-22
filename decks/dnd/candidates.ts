/** Everything the DnD deck's AI may do now, with a score each (higher first). */
import { preparedSpellOf } from '../../engine/game/prepared';
import { attachedCreatureOf } from '../../engine/game/attachments';
import {
  DAYDREAM,
  DELVERS_TORCH,
  DUNGEON_DESCENT,
  DUNGEON_MAP,
  EMERITUS_OF_IDEATION,
  GENKU,
  HOLD,
  NIKO,
  RASPUTIN,
  SKYCOACH_CONDUCTOR,
  SMALLEST_BLINK_WORTH_IT,
  WINDFALL,
} from './cards';
import type { DndGame } from './game';
import { CardDef, Cost, hasCreatureType } from '../../engine/cards/cards';
import { Candidate, Permanent } from '../../engine/game/game-types';
import {
  BLINK_SPELLS,
  BlinkSpell,
  blinkTargets,
  bestCreatureToBlink,
} from '../../engine/game/blink';
import { firstMax } from '../../engine/util/lists';

/** Adds one thing the AI may do: its score, what it costs, whether it is an instant or sorcery, and how to do it. */
type AddCandidate = (
  score: number,
  cost: Cost,
  isInstantOrSorcery: boolean,
  action: () => boolean,
  rockCard?: CardDef,
) => void;

export function buildCandidates(game: DndGame, main2: boolean): Candidate[] {
  const candidates: Candidate[] = [];
  const add: AddCandidate = (score, cost, isInstantOrSorcery, action, rock) =>
    candidates.push({ score, cost, isInstantOrSorcery, action, rock });

  for (const commander of game.command.slice())
    add(
      95,
      game.commanderCost(commander, game.effectiveCost(commander)),
      false,
      () => game.castPermanent(commander, true),
    );
  const seenNames = new Set<string>();
  for (const card of game.hand.slice()) {
    if (seenNames.has(card.name) || card.land !== null || HOLD.has(card.name))
      continue;
    seenNames.add(card.name);
    addHandCardCandidate(game, card, main2, add);
  }
  addDaydreamFlashbackCandidate(game, main2, add);
  addPreparedSpellCandidates(game, add);
  addDungeonCandidates(game, main2, add);
  if (main2) addMainPhaseTwoCandidates(game, add);
  else addTorchCandidate(game, add);
  return candidates;
}

function addHandCardCandidate(
  game: DndGame,
  card: CardDef,
  main2: boolean,
  add: AddCandidate,
): void {
  const cost = game.effectiveCost(card);
  const blinkSpell = BLINK_SPELLS[card.name];
  if (blinkSpell) {
    const score = blinkSpellScore(game, blinkSpell, main2);
    if (score > 0)
      add(score + (card.keywords.has('rebound') ? 5 : 0), cost, true, () =>
        game.castInstantOrSorcery(card),
      );
    return;
  }
  if (card.name === WINDFALL) {
    if (game.hand.length <= 3)
      add(50, cost, true, () => game.castInstantOrSorcery(card));
    return;
  }
  if (card.isInstantOrSorcery)
    add(30, cost, true, () => game.castInstantOrSorcery(card));
  else
    add(game.battlefieldValue(card), cost, false, () =>
      game.castPermanent(card),
    );
}

/** A blink spell's score from what it would bring back; 0 = not worth it. A spell that blinks everything until the
 *  end step waits for the second main phase (the creatures would miss combat). */
function blinkSpellScore(
  game: DndGame,
  spell: BlinkSpell,
  main2: boolean,
): number {
  if (spell.count === 'all') {
    if (!main2) return 0;
    const total = blinkTargets(game, spell).reduce(
      (sum, permanent) => sum + Math.max(0, game.blinkValue(permanent)),
      0,
    );
    return total >= 10 ? Math.min(90, 40 + 3 * total) : 0;
  }
  const targets = blinkTargets(game, spell);
  const best = targets.length ? game.blinkValue(targets[0]) : 0;
  if (best < SMALLEST_BLINK_WORTH_IT) return 0;
  const total = targets.reduce(
    (sum, permanent) => sum + game.blinkValue(permanent),
    0,
  );
  return Math.min(90, 40 + 5 * total);
}

/** Daydream's flashback ({2}{W}) from the graveyard. */
function addDaydreamFlashbackCandidate(
  game: DndGame,
  main2: boolean,
  add: AddCandidate,
): void {
  const daydream = game.graveyard.find((card) => card.name === DAYDREAM);
  if (!daydream) return;
  const score = blinkSpellScore(game, BLINK_SPELLS[DAYDREAM], main2);
  const flashbackCost = Cost.parse('{2}{W}');
  if (score > 0)
    add(score - 5, flashbackCost, true, () =>
      game.castInstantOrSorcery(daydream, true, flashbackCost),
    );
}

/** The prepared creatures' spells: All Aboard (a blink) and Ancestral Recall (draw three), each {U}. */
function addPreparedSpellCandidates(game: DndGame, add: AddCandidate): void {
  for (const creature of game.battlefield) {
    const spell = preparedSpellOf(creature.card);
    if (!creature.isPrepared || !spell) continue;
    if (creature.card.name === EMERITUS_OF_IDEATION)
      add(75, spell.cost, true, () => game.castPreparedSpell(creature));
    if (creature.card.name === SKYCOACH_CONDUCTOR) {
      // All Aboard blinks a non-Pilot creature (its rule: card-rules/prepared.ts)
      const target = bestCreatureToBlink(
        game,
        (other) => !hasCreatureType(other.card, 'Pilot'),
      );
      const value = target ? game.blinkValue(target) : 0;
      if (value >= SMALLEST_BLINK_WORTH_IT)
        add(40 + 5 * value, spell.cost, true, () =>
          game.castPreparedSpell(creature),
        );
    }
  }
}

/** Dungeon Map ({3}, {T}) and Dungeon Descent ({4}, {T}, tap an untapped legendary creature): venture. */
function addDungeonCandidates(
  game: DndGame,
  main2: boolean,
  add: AddCandidate,
): void {
  const map = game.battlefield.find(
    (permanent) => permanent.card.name === DUNGEON_MAP && !permanent.tapped,
  );
  if (map)
    add(50, new Cost(3), false, () => game.activateAbility(map, 'venture'));
  const descent = game.battlefield.find(
    (permanent) => permanent.card.name === DUNGEON_DESCENT && !permanent.tapped,
  );
  // (the legendary creature it taps can't attack: after combat only)
  const legendary = game
    .creatures()
    .find(
      (creature) => !creature.tapped && creature.card.types.has('legendary'),
    );
  if (main2 && descent && legendary)
    add(48, new Cost(4), false, () =>
      game.activateAbility(descent, 'venture', [legendary]),
    );
}

/** After combat: Niko's blink, Niko's Shards, Rasputin's Knights, Genku's counters. */
function addMainPhaseTwoCandidates(game: DndGame, add: AddCandidate): void {
  addNikoCandidates(game, add);
  const rasputin = game.findPermanent(RASPUTIN);
  if (
    rasputin &&
    !rasputin.tapped &&
    !rasputin.sick &&
    (rasputin.otherCounters ?? 0) > 0
  )
    add(45, new Cost(), false, () => game.activateAbility(rasputin, 'knight'));
  const creatureCount = game.creatures().length;
  const genku = game.findPermanent(GENKU);
  if (genku && creatureCount >= 3)
    add(10 + 6 * creatureCount, Cost.parse('{3}{W}{U}'), false, () =>
      game.activateAbility(genku, 'counters'),
    );
}

/** Niko ({2}, {T}): a nonlegendary creature of ours is exiled until the next end step (its enter trigger again then).
 *  A Shard ({2}, sacrifice it): scry 1, draw a card. (The Shards becoming copies is not modelled.) */
function addNikoCandidates(game: DndGame, add: AddCandidate): void {
  const niko = game.findPermanent(NIKO);
  if (niko && !niko.sick) {
    const target = bestCreatureToBlink(
      game,
      (creature) => !creature.card.types.has('legendary'),
    );
    const value = target ? game.blinkValue(target) : 0;
    const cost = new Cost(2);
    if (target && value >= SMALLEST_BLINK_WORTH_IT)
      add(35 + 5 * value, cost, false, () =>
        game.activateAbility(niko, 'blink', [target]),
      );
  }
  const shard = game.battlefield.find(
    (permanent) => permanent.card.name === 'Shard',
  );
  if (shard)
    add(35, new Cost(2), false, () => game.activateAbility(shard, 'draw'));
}

/** Before combat: Delver's Torch ({3}) on the creature that attacks best. */
function addTorchCandidate(game: DndGame, add: AddCandidate): void {
  const torch = game.findPermanent(DELVERS_TORCH);
  if (!torch || attachedCreatureOf(game, torch)) return;
  const attackers = game
    .creatures()
    .filter((creature) => game.canAttack(creature));
  if (!attackers.length) return;
  const holder = firstMax(attackers, (creature) =>
    game.evasive(creature) ? 10 + game.power(creature) : game.power(creature),
  );
  const cost = new Cost(3);
  add(45, cost, false, () => game.activateAbility(torch, 'equip', [holder]));
}
