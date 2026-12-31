/**
 * Interaction between the decks of a pod (the cards are listed in engine/game/answers.ts):
 *  - removal and board wipes cast after a player's own turn, aimed at the biggest threat;
 *  - the pod's rules for which opponent an attack goes at.
 * Answering a win and countering a spell are in pod-win-answers.ts, what one card does to the others in
 * pod-card-effects.ts. Every function takes the PodTable it works on.
 */
import { Answer, canAnswerAWin } from '../game/answers';
import { CardDef, hasCreatureType } from '../cards/cards';
import { SHAPESHIFTER } from '../cards/tokens';
import { Game } from '../game/game';
import { Permanent, Target } from '../game/game-types';
import { PodTable } from './pod-table';

/** Targeted removal on one's own turn only goes for permanents worth at least this much (unless set in the deck's config). */
const DEFAULT_REMOVAL_MIN_VALUE = 45;
/** A board wipe is cast when the strongest opponent's creatures have this much power in all (unless set in the
 *  deck's config), and ours have at most half of that. */
const DEFAULT_WIPE_AT_POWER = 10;
/** Toxic Deluge is not cast if paying for it would leave us at this much life or less. */
const TOXIC_DELUGE_SAFE_LIFE = 10;

// ================================================================ removal

/** The best legal target among the opponents of a player: the biggest threat's most valuable permanent. */
export function bestRemovalTarget(
  table: PodTable,
  player: number,
  answer: Answer,
  minimumValue = 0,
): { owner: number; target: Target } | null {
  const biggestThreatFirst = table
    .livingOpponents(player)
    .sort((first, second) => table.threats[second] - table.threats[first]);
  for (const owner of biggestThreatFirst) {
    const targets = table.games[owner]
      .podTargets(answer)
      .filter(
        (target) =>
          (!target.token || target.power >= 4) &&
          (target.commander || target.value >= minimumValue),
      );
    if (targets.length)
      return {
        owner,
        target: targets.reduce((best, target) =>
          target.value > best.value ? target : best,
        ),
      };
  }
  return null;
}

/** A player's removal card hits another player's permanent, unless that player's Kira / Rainshaper / Stormtamer
 *  counters it. Returns whether it hit. */
export function hitWithRemoval(
  table: PodTable,
  caster: number,
  cardName: string,
  owner: number,
  permanent: Permanent,
  answer: Answer,
): boolean {
  const shield = table.games[owner].podShield(permanent, answer);
  const ownerName = table.playerName(owner);
  if (shield) {
    table.stats.shields[owner]++;
    table.sayAs(
      caster,
      `${cardName} on ${ownerName}'s ${permanent.card.name} is countered by ${shield}`,
      'answer',
      [cardName, permanent.card.name, shield],
    );
    return false;
  }
  table.sayAs(
    caster,
    `${cardName} on ${ownerName}'s ${permanent.card.name} (${answer.how ?? 'destroy'})`,
    'answer',
    [cardName, permanent.card.name],
  );
  table.stats.removed[owner]++;
  if (answer.how === 'steal')
    table.games[owner].giveControlTo(permanent, table.games[caster]);
  else table.games[owner].podSuffer(permanent, answer);
  return true;
}

/** A player's spell or ability targets opponent `slot` of its game: does that player counter it (Siren Stormtamer)?
 *  Returns whether it was countered. */
export function counterTargetingPlayer(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
  sourceName: string,
  lifeLoss: number,
): boolean {
  const caster = table.playerOf(game);
  const target = table.opponentsOf[caster][slot];
  const shield = table.games[target].podShieldPlayer(sourceName, lifeLoss);
  if (!shield) return false;
  table.stats.shields[target]++;
  table.sayAs(
    caster,
    `${sourceName} on ${table.playerName(target)} is countered by ${shield}`,
    'answer',
    [sourceName, shield],
  );
  return true;
}

/** An enters-the-battlefield removal effect (Shriekmaw): hits the best target worth at least `minimumValue`.
 *  Returns the name of what it hit. */
export function snipeBestTarget(
  table: PodTable,
  game: Game<unknown>,
  answer: Answer,
  sourceName: string,
  minimumValue: number,
): string | null {
  const caster = table.playerOf(game);
  const hit = bestRemovalTarget(table, caster, answer, minimumValue);
  if (!hit) return null;
  hitWithRemoval(
    table,
    caster,
    sourceName,
    hit.owner,
    hit.target.permanent,
    answer,
  );
  return hit.target.name;
}

/** Every creature of every living opponent goes back to its owner's hand (Avatar's Wrath). */
export function bounceEveryOpponentsCreatures(
  table: PodTable,
  game: Game<unknown>,
  sourceName: string,
): void {
  const caster = table.playerOf(game);
  table.stats.removals[caster]++;
  for (const opponent of table.livingOpponents(caster)) {
    const opponentGame = table.games[opponent];
    const creatures = opponentGame.creatures();
    if (!creatures.length) continue;
    table.sayAs(
      caster,
      `${sourceName}: ${table.playerName(opponent)}'s ${creatures.length} creature(s) return to hand`,
      'answer',
      [sourceName],
    );
    table.stats.removed[opponent] += creatures.length;
    for (const creature of creatures)
      opponentGame.podRemove(creature, 'bounce');
  }
}

/**
 * After its own turn, a player uses removal on the biggest threat and a board wipe when it is far behind on board.
 * An instant that could stop a win stays in hand unless there is a second answer.
 */
export function useRemovalAfterTurn(table: PodTable, player: number): void {
  const game = table.games[player];
  const isInstantKeptForDefence = (card: CardDef) => {
    const answer = game.answer(card);
    return !!answer && canAnswerAWin(answer);
  };
  for (const card of game.hand.slice()) {
    const answer = game.answer(card);
    if (!answer || !game.hand.includes(card)) continue;
    if (answer.kind === 'removal') {
      const keepsItForDefence =
        canAnswerAWin(answer) &&
        game.hand.filter(isInstantKeptForDefence).length < 2 &&
        !(
          table.settings.fireChance > 0 &&
          table.random.random() < table.settings.fireChance
        );
      if (!keepsItForDefence) castTargetedRemoval(table, player, card, answer);
    } else if (
      answer.kind === 'wipe' &&
      answer.wipe !== 'attackers' &&
      answer.wipe !== 'entered'
    ) {
      castBoardWipe(table, player, card, answer);
    }
  }
}

function castTargetedRemoval(
  table: PodTable,
  player: number,
  card: CardDef,
  answer: Answer,
): void {
  const game = table.games[player];
  const minimumValue =
    (game.config.removal_min as number) ?? DEFAULT_REMOVAL_MIN_VALUE;
  if (!bestRemovalTarget(table, player, answer, minimumValue)) return;
  const vampireToTap = answer.tapsOurVampire
    ? game
        .creatures()
        .find(
          (creature) =>
            !creature.tapped && hasCreatureType(creature.card, 'Vampire'),
        )
    : null;
  if (vampireToTap === undefined) return; // (New Blood: no untapped Vampire)
  if (!game.podCast(card)) return;
  if (vampireToTap) vampireToTap.tapped = true;
  table.stats.removals[player]++;
  for (let hitNumber = 0; hitNumber < (answer.count ?? 1); hitNumber++) {
    // only the first target has to be worth the card
    const hit = bestRemovalTarget(
      table,
      player,
      answer,
      hitNumber === 0 ? minimumValue : 0,
    );
    if (!hit) break;
    const wasHit = hitWithRemoval(
      table,
      player,
      card.name,
      hit.owner,
      hit.target.permanent,
      answer,
    );
    if (wasHit && answer.losesLifeEqualToManaValue)
      game.loseLife(hit.target.token ? 0 : hit.target.permanent.card.manaValue);
  }
}

/** Is the creature of this type? A changeling is of every type (Black Market Connections' Shapeshifter token). */
function isOfCreatureType(card: CardDef, creatureType: string): boolean {
  return (
    hasCreatureType(card, creatureType) ||
    card.keywords.has('changeling') ||
    card === SHAPESHIFTER
  );
}

/** Casts the wipe if an opponent's board is big enough and ours loses little by it. */
function castBoardWipe(
  table: PodTable,
  player: number,
  card: CardDef,
  answer: Answer,
): void {
  const game = table.games[player];
  // Kindred Dominance: the creatures of the type we name live
  const typeSpared =
    answer.wipe === 'other-types' ? game.chosenCreatureType(card) : null;
  const isSpared: IsSpared = (creatureCard) =>
    typeSpared !== null && isOfCreatureType(creatureCard, typeSpared);
  if (!isWipeWorthIt(table, player, isSpared)) return;

  const everyCreature = creaturesOnTheTable(table, player);
  const lifeToPay =
    card.name === 'Toxic Deluge'
      ? lifeForToxicDeluge(player, everyCreature)
      : 0;
  if (
    card.name === 'Toxic Deluge' &&
    game.myLife - lifeToPay <= TOXIC_DELUGE_SAFE_LIFE
  )
    return;
  const dying = creaturesHitByWipe(player, answer, everyCreature, isSpared);
  if (
    !dying.some((creature) => creature.owner !== player) ||
    !game.podCast(card)
  )
    return;

  if (lifeToPay) game.loseLife(lifeToPay);
  table.stats.removals[player]++;
  const bounces = answer.wipe === 'bounce';
  table.sayAs(
    player,
    `${card.name}: ${dying.length} creature(s) ${bounces ? 'return to hand' : 'die'}`,
    'answer',
    [card.name],
  );
  // (Toxic Deluge shrinks: indestructible does not help)
  const destroys = !bounces && card.name !== 'Toxic Deluge';
  removeWipedCreatures(table, dying, bounces, destroys);
}

type IsSpared = (creatureCard: CardDef) => boolean;

/** A creature a wipe may hit, with its size before the wipe. */
interface WipeTarget {
  owner: number;
  creature: Permanent;
  power: number;
  toughness: number;
}

/** Is the biggest opposing board big enough, and ours at most half of it? */
function isWipeWorthIt(
  table: PodTable,
  player: number,
  isSpared: IsSpared,
): boolean {
  // the power on a player's board that the wipe would take (all of it, unless a type is spared)
  const powerHit = (owner: number) => {
    const ownerGame = table.games[owner];
    return ownerGame
      .creatures()
      .filter((creature) => !isSpared(creature.card))
      .reduce((total, creature) => total + ownerGame.power(creature), 0);
  };
  const ownPower = powerHit(player);
  const topOpponentPower = Math.max(
    0,
    ...table.livingOpponents(player).map(powerHit),
  );
  const wipeAtPower =
    (table.games[player].config.wipe_at as number) ?? DEFAULT_WIPE_AT_POWER;
  return topOpponentPower >= wipeAtPower && ownPower * 2 <= topOpponentPower;
}

const creaturesOnTheTable = (table: PodTable, player: number): WipeTarget[] =>
  [player, ...table.livingOpponents(player)].flatMap((owner) =>
    table.games[owner].creatures().map((creature) => ({
      owner,
      creature,
      power: table.games[owner].power(creature),
      toughness: table.games[owner].toughness(creature),
    })),
  );

/** Enough to kill every creature of the opponents. */
const lifeForToxicDeluge = (
  player: number,
  everyCreature: WipeTarget[],
): number =>
  Math.max(
    0,
    ...everyCreature
      .filter((creature) => creature.owner !== player)
      .map((creature) => creature.toughness),
  );

function creaturesHitByWipe(
  player: number,
  answer: Answer,
  everyCreature: WipeTarget[],
  isSpared: IsSpared,
): WipeTarget[] {
  if (answer.wipe === 'power3')
    return everyCreature.filter((creature) => creature.power >= 3);
  if (answer.wipe !== 'bigger')
    return everyCreature.filter(({ creature }) => !isSpared(creature.card));
  // a "bigger" wipe kills everything bigger than our smallest creature (or than anything, if we have none)
  const ownCreatures = everyCreature.filter(({ owner }) => owner === player);
  const powerFloor = Math.min(
    ...(ownCreatures.length ? ownCreatures : everyCreature).map(
      (creature) => creature.power,
    ),
  );
  return everyCreature.filter((creature) => creature.power > powerFloor);
}

/** Each owner may save some of its creatures first; the others leave the battlefield. */
function removeWipedCreatures(
  table: PodTable,
  dying: WipeTarget[],
  bounces: boolean,
  destroys: boolean,
): void {
  const survivors = new Set<Permanent>();
  for (const [owner, ownerGame] of table.games.entries()) {
    const ownDying = dying
      .filter((target) => target.owner === owner)
      .map((target) => target.creature);
    for (const survivor of ownerGame.podAnswerWipe(ownDying, destroys))
      survivors.add(survivor);
  }
  for (const { owner, creature } of dying)
    if (!survivors.has(creature))
      table.games[owner].podRemove(creature, bounces ? 'bounce' : 'destroy');
}

// ================================================================ whom to attack

/** How much a player would rather attack the opponent in `slot` (the pod's threat rule). */
export function attackPreference(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
): number {
  const player = table.playerOf(game);
  const target = table.opponentsOf[player][slot];
  const jitter = table.random.random() * 2; // breaks ties between equal targets
  // the initiative's holder and the monarch are worth attacking: combat damage to them takes it
  const initiativeBonus = table.games[target].hasInitiative ? 6 : 0;
  const monarchBonus = table.games[target].isMonarch ? 6 : 0;
  return (
    threatPreference(table, player, target, jitter) +
    initiativeBonus +
    monarchBonus
  );
}

function threatPreference(
  table: PodTable,
  player: number,
  target: number,
  jitter: number,
): number {
  switch (table.settings.threatMode) {
    case 'leader': {
      const biggestThreat = Math.max(
        1,
        ...table.livingOpponents(player).map((other) => table.threats[other]),
      );
      return (12 * table.threats[target]) / biggestThreat + jitter;
    }
    case 'spread': // the player we have hurt least
      return -table.damageDealt[player][target] / 3 + jitter;
    case 'weakest': // the lowest life
      return 12 * (1 - table.games[target].myLife / 40) + jitter;
    default:
      return 0;
  }
}
