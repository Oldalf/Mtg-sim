/**
 * What one player's card does to the others in a pod: Volatile Stormdrake's exchange, goad, weakening and hindering
 * creatures, edicts and discard, fight, the creature cards in the graveyards, bouncing every permanent of a colour, and
 * -X/-X to all creatures. Every function takes the PodTable it works on.
 */
import { Answer } from '../game/answers';
import { CardDef, coloursOf, makeToken } from '../cards/cards';
import { Game } from '../game/game';
import { Permanent, Target } from '../game/game-types';
import { itemsRemoved } from '../util/lists';
import { PodTable } from './pod-table';

/** What Volatile Stormdrake's ability may target, as a removal spell would: one creature. */
const TAKE_A_CREATURE: Answer = {
  kind: 'removal',
  instant: false,
  hits: ['creature'],
};

/** Volatile Stormdrake's energy: what it gives when the exchange happens. */
const STORMDRAKE_ENERGY = 4;

/**
 * Volatile Stormdrake entered: exchange control of it and the biggest threat's most valuable creature that the
 * ability may target (no hexproof or shroud: "hexproof from abilities" counts too). The ability must target one if
 * there is one, so a small token is taken when nothing else is there. A shield of the owner's (Kira, Stormtamer...)
 * counters it. If the exchange happens: 4 energy, then the creature is sacrificed (to its owner's graveyard) unless
 * we pay energy equal to its mana value. One log line, so that it carries both players' card moves.
 */
export function exchangeForStormdrake(
  table: PodTable,
  game: Game<unknown>,
  stormdrake: Permanent,
): void {
  const taker = table.playerOf(game);
  const choice = bestCreatureToTake(
    table,
    taker,
    game.energyCounters + STORMDRAKE_ENERGY,
  );
  if (!choice) return;
  const { owner, creature } = choice;
  const ownerGame = table.games[owner];
  const stormdrakeName = stormdrake.card.name;
  const creatureName = creature.card.name;
  const ownerName = table.playerName(owner);
  const shield = ownerGame.podShield(creature);
  if (shield) {
    table.stats.shields[owner]++;
    table.sayAs(
      taker,
      `${stormdrakeName}'s exchange with ${ownerName}'s ${creatureName} is countered by ${shield}`,
      'answer',
      [stormdrakeName, creatureName, shield],
    );
    return;
  }
  game.giveControlTo(stormdrake, ownerGame);
  ownerGame.giveControlTo(creature, game);
  game.gainEnergy(STORMDRAKE_ENERGY);
  const energyToKeep = creature.card.manaValue;
  const isKept = game.energyCounters >= energyToKeep;
  if (isKept) game.payEnergy(energyToKeep);
  else game.dies(creature);
  table.sayAs(
    taker,
    `${stormdrakeName} takes ${ownerName}'s ${creatureName} and gives ${STORMDRAKE_ENERGY} energy: ` +
      (isKept
        ? `pays ${energyToKeep} energy to keep it`
        : `can't pay ${energyToKeep} energy, sacrifices it`),
    'answer',
    [stormdrakeName, creatureName],
  );
}

/** The creature to take: the biggest threat's most valuable one that an ability may target. One we can keep (its
 *  mana value is at most the energy we will have) counts double: the owner loses it and we gain it, where one we
 *  must sacrifice is only removal. */
function bestCreatureToTake(
  table: PodTable,
  taker: number,
  energyAfterExchange: number,
): { owner: number; creature: Permanent } | null {
  const worthToTaker = (target: Target) =>
    target.permanent.card.manaValue <= energyAfterExchange
      ? 2 * target.value
      : target.value;
  const biggestThreatFirst = table
    .livingOpponents(taker)
    .sort((first, second) => table.threats[second] - table.threats[first]);
  for (const owner of biggestThreatFirst) {
    const targets = table.games[owner]
      .podTargets(TAKE_A_CREATURE)
      .filter(
        (target) => !hasHexproofOrShroud(table.games[owner], target.permanent),
      );
    if (targets.length)
      return {
        owner,
        creature: targets.reduce((best, target) =>
          worthToTaker(target) > worthToTaker(best) ? target : best,
        ).permanent,
      };
  }
  return null;
}

/** Has its controller's creature hexproof or shroud (printed, or given by an Equipment)? */
function hasHexproofOrShroud(controller: Game, permanent: Permanent): boolean {
  return (
    controller.hasOwnKeyword(permanent, 'hexproof') ||
    controller.hasOwnKeyword(permanent, 'shroud')
  );
}

/** The creature a dungeon room aims at (Fungi Cavern, Twisted Caverns, Arena): the most powerful one that an ability
 *  may target, among the biggest threat's. A shield (Kira...) counters the room's ability. */
function creatureForRoomToHinder(
  table: PodTable,
  player: number,
  roomName: string,
): { owner: number; creature: Permanent } | null {
  const biggestThreatFirst = table
    .livingOpponents(player)
    .sort((first, second) => table.threats[second] - table.threats[first]);
  for (const owner of biggestThreatFirst) {
    const targets = table.games[owner]
      .podTargets(TAKE_A_CREATURE)
      .filter(
        (target) => !hasHexproofOrShroud(table.games[owner], target.permanent),
      );
    if (!targets.length) continue;
    const creature = targets.reduce((best, target) =>
      target.power > best.power ? target : best,
    ).permanent;
    const shield = table.games[owner].podShield(creature);
    if (shield) {
      table.stats.shields[owner]++;
      table.sayAs(
        player,
        `${roomName} on ${table.playerName(owner)}'s ${creature.card.name} is countered by ${shield}`,
        'answer',
        [roomName, creature.card.name, shield],
      );
      return null;
    }
    return { owner, creature };
  }
  return null;
}

/** Arena: goad the best creature of the biggest threat, until our next turn. */
export function goadBestCreature(table: PodTable, game: Game<unknown>): void {
  const goader = table.playerOf(game);
  const choice = creatureForRoomToHinder(table, goader, 'Arena');
  if (!choice) return;
  table.goad(goader, choice.creature);
  table.sayAs(
    goader,
    `Arena goads ${table.playerName(choice.owner)}'s ${choice.creature.card.name}`,
    'note',
    ['Arena', choice.creature.card.name],
  );
}

/** Fungi Cavern: the best creature of the biggest threat gets -4/-0 until our next turn. */
export function weakenBestCreature(
  table: PodTable,
  game: Game<unknown>,
  powerLoss: number,
): void {
  const player = table.playerOf(game);
  const choice = creatureForRoomToHinder(table, player, 'Fungi Cavern');
  if (!choice) return;
  const { owner, creature } = choice;
  creature.powerMod -= powerLoss;
  table.endAtNextTurnOf(player, () => (creature.powerMod += powerLoss));
  table.sayAs(
    player,
    `Fungi Cavern: ${table.playerName(owner)}'s ${creature.card.name} gets -${powerLoss}/-0`,
    'note',
    ['Fungi Cavern', creature.card.name],
  );
}

/** Twisted Caverns: the best creature of the biggest threat can't attack us until our next turn. */
export function stopBestCreatureAttackingUs(
  table: PodTable,
  game: Game<unknown>,
): void {
  const player = table.playerOf(game);
  const choice = creatureForRoomToHinder(table, player, 'Twisted Caverns');
  if (!choice) return;
  table.forbidAttackingUntilNextTurn(player, choice.creature);
  table.sayAs(
    player,
    `Twisted Caverns: ${table.playerName(choice.owner)}'s ${choice.creature.card.name} can't attack us`,
    'note',
    ['Twisted Caverns', choice.creature.card.name],
  );
}

/** Each opponent sacrifices its least valuable creature (only nontoken ones if `nontokenOnly`). */
export function makeOpponentsSacrifice(
  table: PodTable,
  game: Game<unknown>,
  nontokenOnly: boolean,
  greatestPower = false,
): void {
  for (const opponent of table.livingOpponents(table.playerOf(game))) {
    const opponentGame = table.games[opponent];
    let creatures = opponentGame
      .creatures()
      .filter((creature) => !nontokenOnly || !creature.token);
    if (!creatures.length) continue;
    if (greatestPower) {
      const biggest = Math.max(
        ...creatures.map((creature) => opponentGame.power(creature)),
      );
      creatures = creatures.filter(
        (creature) => opponentGame.power(creature) === biggest,
      );
    }
    const leastValuable = creatures.reduce((least, creature) =>
      opponentGame.blockValue(creature) < opponentGame.blockValue(least)
        ? creature
        : least,
    );
    table.sayAs(opponent, `sacrifices ${leastValuable.card.name}`, 'note', [
      leastValuable.card.name,
    ]);
    opponentGame.podRemove(leastValuable, 'sacrifice');
  }
}

/** How much a defender minds losing a permanent: a token least, then its nonland permanents by value, then a land (losing lands
 *  hurts most), a commander last. Annihilator makes it sacrifice the lowest first. */
function sacrificeWorth(defender: Game<unknown>, permanent: Permanent): number {
  if (permanent.token) return 0;
  if (permanent.land !== null) return 3000;
  return (
    1000 +
    defender.cardValue(permanent.card) +
    (defender.isCommander(permanent) ? 5000 : 0)
  );
}

/** Annihilator: the defending player in `slot` sacrifices `count` permanents, the ones it minds least first. */
export function makeDefenderSacrifice(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
  count: number,
  sourceName: string,
): void {
  const defenderPlayer = table.opponentsOf[table.playerOf(game)][slot];
  const defender = table.games[defenderPlayer];
  const sacrificed = defender.battlefield
    .slice()
    .sort(
      (first, second) =>
        sacrificeWorth(defender, first) - sacrificeWorth(defender, second),
    )
    .slice(0, count);
  if (!sacrificed.length) return;
  table.sayAs(
    defenderPlayer,
    `${sourceName}: sacrifices ${sacrificed.map((permanent) => permanent.card.name).join(', ')}`,
    'note',
    [sourceName, ...sacrificed.map((permanent) => permanent.card.name)],
  );
  for (const permanent of sacrificed)
    defender.podRemove(permanent, 'sacrifice');
}

/** Deals `damage` to up to `count` of the opponents' creatures and planeswalkers that it kills, the biggest threat's
 *  most valuable first (Crackle with Power). */
export function damagePermanents(
  table: PodTable,
  game: Game<unknown>,
  count: number,
  damage: number,
  sourceName: string,
): void {
  const targets = table
    .livingOpponents(table.playerOf(game))
    .flatMap((opponent) => {
      const opponentGame = table.games[opponent];
      return opponentGame.battlefield
        .filter(
          (permanent) =>
            (opponentGame.isCreatureNow(permanent) &&
              opponentGame.toughness(permanent) <= damage) ||
            (permanent.card.types.has('planeswalker') &&
              (permanent.loyalty ?? 0) <= damage),
        )
        .map((permanent) => ({
          opponent,
          permanent,
          value:
            opponentGame.cardValue(permanent.card) + table.threats[opponent],
        }));
    })
    .sort((first, second) => second.value - first.value)
    .slice(0, count);
  for (const { opponent, permanent } of targets) {
    table.sayAs(
      opponent,
      `${sourceName}: ${permanent.card.name} is destroyed`,
      'note',
      [sourceName, permanent.card.name],
    );
    table.games[opponent].podRemove(permanent, 'destroy');
  }
}

/** Every opponent's tapped creatures are destroyed (Ob Nixilis, the Ascended). Returns how many. */
export function destroyTappedCreatures(
  table: PodTable,
  game: Game<unknown>,
): number {
  let destroyed = 0;
  for (const opponent of table.livingOpponents(table.playerOf(game))) {
    const opponentGame = table.games[opponent];
    for (const creature of opponentGame
      .creatures()
      .filter((candidate) => candidate.tapped)) {
      opponentGame.podRemove(creature, 'destroy');
      destroyed += 1;
    }
  }
  return destroyed;
}

/** Every opponent's nonland permanent with at most this mana value is destroyed (Culling Ritual). Returns how many. */
export function destroySmallPermanents(
  table: PodTable,
  game: Game<unknown>,
  maximumManaValue: number,
): number {
  let destroyed = 0;
  for (const opponent of table.livingOpponents(table.playerOf(game))) {
    const opponentGame = table.games[opponent];
    for (const permanent of opponentGame.battlefield.filter(
      (candidate) =>
        candidate.card.land === null &&
        candidate.card.manaValue <= maximumManaValue,
    )) {
      opponentGame.podRemove(permanent, 'destroy');
      destroyed += 1;
    }
  }
  return destroyed;
}

/** Show and Tell: each living opponent may put an artifact, creature, enchantment or land card from its hand onto the
 *  battlefield. Its own deck chooses (permanentCardToPutFromHand: the card it values most on the battlefield). */
export function eachOpponentPutsPermanentFromHand(
  table: PodTable,
  game: Game<unknown>,
  sourceName: string,
): number {
  let count = 0;
  for (const opponent of table.livingOpponents(table.playerOf(game))) {
    const opponentGame = table.games[opponent];
    const choices = opponentGame.hand.filter(
      (card) =>
        card.land !== null ||
        card.isCreature ||
        card.types.has('artifact') ||
        card.types.has('enchantment'),
    );
    const chosen = choices.length
      ? opponentGame.permanentCardToPutFromHand(choices)
      : null;
    if (!chosen) continue;
    opponentGame.takeCard(chosen, 'hand');
    opponentGame.enter(chosen, 'hand');
    table.sayAs(
      opponent,
      `puts ${chosen.name} onto the battlefield (${sourceName})`,
      'note',
      [chosen.name],
    );
    count++;
  }
  return count;
}

/** Exhume: each living opponent puts the creature card it wants most from its graveyard onto the battlefield. */
export function eachOpponentReanimates(
  table: PodTable,
  game: Game<unknown>,
  sourceName: string,
): number {
  let count = 0;
  for (const opponent of table.livingOpponents(table.playerOf(game))) {
    const opponentGame = table.games[opponent];
    const creature = opponentGame.bestCreatureInGraveyard();
    if (!creature) continue;
    opponentGame.reanimate(creature);
    table.sayAs(opponent, `returns ${creature.name} (${sourceName})`, 'note', [
      creature.name,
    ]);
    count++;
  }
  return count;
}

/** Opponent `slot` puts up to `count` cards from its hand onto the battlefield face down as 2/2 creatures (the ones
 *  it wants least). Returns how many. */
export function manifestFromHand(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
  count: number,
): number {
  const opponent = table.opponentsOf[table.playerOf(game)][slot];
  const opponentGame = table.games[opponent];
  const manifested = opponentGame.hand
    .slice()
    .sort(
      (first, second) =>
        opponentGame.discardValue(first) - opponentGame.discardValue(second),
    )
    .slice(0, count);
  for (const card of manifested) {
    opponentGame.takeCard(card, 'hand');
    opponentGame.putCard(card, 'exile'); // (the face-down card itself is a 2/2 token here)
  }
  if (manifested.length)
    opponentGame.createTokens(makeToken('Manifest', 2, 2), manifested.length);
  table.sayAs(opponent, `manifests ${manifested.length} card(s)`, 'note');
  return manifested.length;
}

/** Opponent `slot` exiles the top `count` cards of its library. */
export function exileTopCards(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
  count: number,
): void {
  const opponent = table.opponentsOf[table.playerOf(game)][slot];
  const opponentGame = table.games[opponent];
  const cards = opponentGame.takeTopCardsOfLibrary(count);
  opponentGame.putCards(cards, 'exile');
  table.sayAs(
    opponent,
    `exiles ${cards.length} card(s) from the library`,
    'note',
  );
}

/** Opponent `slot` exiles cards from the top of its library until it exiles a nonland card (Etali). Returns that card
 *  (in the opponent's exile), or null when the library ran out first. */
export function exileUntilNonland(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
): CardDef | null {
  const opponent = table.opponentsOf[table.playerOf(game)][slot];
  const opponentGame = table.games[opponent];
  let exiledCount = 0;
  let nonlandCard: CardDef | null = null;
  while (opponentGame.library.length && nonlandCard === null) {
    const [card] = opponentGame.takeTopCardsOfLibrary(1);
    opponentGame.putCard(card, 'exile');
    exiledCount++;
    if (card.land === null) nonlandCard = card;
  }
  table.sayAs(
    opponent,
    `exiles ${exiledCount} card(s) from the library`,
    'note',
  );
  return nonlandCard;
}

/** Is this card in opponent `slot`'s exile? */
export function isInExileOf(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
  card: CardDef,
): boolean {
  const opponent = table.opponentsOf[table.playerOf(game)][slot];
  return table.games[opponent].exile.includes(card);
}

/** Opponent `slot`'s exiled card leaves its exile for the player of `game`, to be cast (Etali). Returns the owner's
 *  game. */
export function takeCardFromExileOf(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
  card: CardDef,
): Game<unknown> {
  const opponentGame =
    table.games[table.opponentsOf[table.playerOf(game)][slot]];
  opponentGame.giveExiledCardToAnotherPlayer(card);
  return opponentGame;
}

/** The greatest mana value among every player's exiled cards. */
export function greatestManaValueInExile(table: PodTable): number {
  return Math.max(
    0,
    ...table.games.flatMap((game) => game.exile.map((card) => card.manaValue)),
  );
}

// ================================================================ effects on one opponent (step 11, T4)

/** Opponent `slot` of a player sacrifices its least valuable creature (Vindictive Lich). Returns its name, or null. */
export function makeOneOpponentSacrifice(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
  sourceName: string,
): string | null {
  const opponent = table.opponentsOf[table.playerOf(game)][slot];
  const opponentGame = table.games[opponent];
  const creatures = opponentGame.creatures();
  if (!creatures.length) return null;
  const leastValuable = creatures.reduce((least, creature) =>
    opponentGame.blockValue(creature) < opponentGame.blockValue(least)
      ? creature
      : least,
  );
  table.sayAs(
    opponent,
    `${sourceName}: sacrifices ${leastValuable.card.name}`,
    'note',
    [sourceName, leastValuable.card.name],
  );
  opponentGame.podRemove(leastValuable, 'sacrifice');
  return leastValuable.card.name;
}

/** Opponent `slot` discards `count` cards, the ones it wants least (Vindictive Lich). Returns how many. */
export function makeOneOpponentDiscard(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
  count: number,
  sourceName: string,
): CardDef[] {
  const opponent = table.opponentsOf[table.playerOf(game)][slot];
  const opponentGame = table.games[opponent];
  const handBefore = opponentGame.hand.slice();
  const discardedCount = Math.min(count, handBefore.length);
  table.sayAs(opponent, `${sourceName}: discards ${discardedCount}`, 'note', [
    sourceName,
  ]);
  opponentGame.discard(discardedCount);
  return itemsRemoved(handBefore, opponentGame.hand);
}

/** Opponent `slot` reveals its hand and discards the card we take among those `isAllowed` accepts (Thoughtseize,
 *  Duress): our game chooses (cardToTakeFromOpponentHand). Returns it, or null when none is allowed. */
export function makeOneOpponentDiscardOurChoice(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
  isAllowed: (card: CardDef) => boolean,
  sourceName: string,
): CardDef | null {
  const opponent = table.opponentsOf[table.playerOf(game)][slot];
  const opponentGame = table.games[opponent];
  const options = opponentGame.hand.filter(isAllowed);
  if (!options.length) return null;
  const chosen = game.cardToTakeFromOpponentHand(options);
  table.sayAs(opponent, `${sourceName}: discards ${chosen.name}`, 'note', [
    sourceName,
    chosen.name,
  ]);
  opponentGame.discardCard(chosen);
  return chosen;
}

/** Every living opponent shuffles its hand and graveyard into its library and draws `count` cards (Timetwister). */
export function everyOpponentShufflesHandAndGraveyardAndDraws(
  table: PodTable,
  game: Game<unknown>,
  count: number,
): void {
  for (const opponent of table.livingOpponents(table.playerOf(game))) {
    const opponentGame = table.games[opponent];
    opponentGame.shuffleHandAndGraveyardIntoLibrary();
    opponentGame.draw(count);
  }
  table.sayAs(
    table.playerOf(game),
    `every other player shuffles hand and graveyard into the library and draws ${count}`,
  );
}

/** What a fight may target: one creature an opponent controls (Bushwhack). */
const FIGHT_TARGET: Answer = {
  kind: 'removal',
  instant: false,
  hits: ['creature'],
};

/** Our creature fights the best creature an opponent controls that it kills (each deals damage equal to its power to
 *  the other): the biggest threat's first, one that can't kill ours back preferred, then the most valuable. A shield
 *  (Kira...) may counter it. Returns the name of the creature it fought, or null when no fight kills one. */
export function fightBestCreature(
  table: PodTable,
  game: Game<unknown>,
  fighter: Permanent,
  sourceName: string,
): string | null {
  const caster = table.playerOf(game);
  const ourPower = game.power(fighter);
  const ourToughness = game.toughness(fighter);
  let best: { owner: number; creature: Permanent; score: number } | null = null;
  for (const owner of table.livingOpponents(caster)) {
    const ownerGame = table.games[owner];
    for (const creature of ownerGame.creatures()) {
      if (
        ownerGame.toughness(creature) > ourPower ||
        !ownerGame.podCanTarget(creature, FIGHT_TARGET)
      )
        continue;
      const fighterSurvives = ownerGame.power(creature) < ourToughness;
      const score =
        (fighterSurvives ? 1000 : 0) +
        ownerGame.cardValue(creature.card) +
        table.threats[owner];
      if (best === null || score > best.score)
        best = { owner, creature, score };
    }
  }
  if (best === null) return null;
  const ownerGame = table.games[best.owner];
  const ownerName = table.playerName(best.owner);
  const shield = ownerGame.podShield(best.creature, FIGHT_TARGET);
  if (shield) {
    table.stats.shields[best.owner]++;
    table.sayAs(
      caster,
      `${sourceName} on ${ownerName}'s ${best.creature.card.name} is countered by ${shield}`,
      'answer',
      [sourceName, best.creature.card.name, shield],
    );
    return null;
  }
  const theirPower = ownerGame.power(best.creature);
  table.sayAs(
    caster,
    `${sourceName}: ${fighter.card.name} fights ${ownerName}'s ${best.creature.card.name}`,
    'answer',
    [sourceName, fighter.card.name, best.creature.card.name],
  );
  table.stats.removed[best.owner]++;
  game.onOurCreaturesFightOrBecomeBlocked([fighter], true);
  ownerGame.podRemove(best.creature, 'destroy');
  if (theirPower >= ourToughness) game.dies(fighter);
  return best.creature.card.name;
}

/** How many creature cards are in opponent `slot`'s graveyard (Crypt Incursion's choice of target). */
export function creatureCardsInGraveyard(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
): number {
  const opponent = table.opponentsOf[table.playerOrCopyOf(game)][slot];
  return table.games[opponent].graveyard.filter((card) => card.isCreature)
    .length;
}

/** The cards in opponent `slot`'s graveyard. */
export function cardsOfGraveyard(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
): CardDef[] {
  const opponent = table.opponentsOf[table.playerOrCopyOf(game)][slot];
  return table.games[opponent].graveyard.slice();
}

/** Opponent `slot` mills cards (its own mill triggers run). */
export function millOpponent(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
  count: number,
): void {
  const opponent = table.opponentsOf[table.playerOf(game)][slot];
  table.games[opponent].millOurselves(count);
  table.sayAs(
    table.playerOf(game),
    `${table.playerName(opponent)} mills ${count}`,
    'note',
    [],
  );
}

/** The creature cards in opponent `slot`'s graveyard. */
export function creatureCardsOfGraveyard(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
): CardDef[] {
  const opponent = table.opponentsOf[table.playerOrCopyOf(game)][slot];
  return table.games[opponent].graveyard.filter((card) => card.isCreature);
}

/** A creature card leaves opponent `slot`'s graveyard: another player puts it onto the battlefield. */
export function takeCreatureCardFromGraveyard(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
  card: CardDef,
): boolean {
  const opponent = table.opponentsOf[table.playerOf(game)][slot];
  if (!table.games[opponent].graveyard.includes(card)) return false;
  table.games[opponent].moveCard(card, 'graveyard', 'exile');
  table.sayAs(
    table.playerOf(game),
    `takes ${card.name} from ${table.playerName(opponent)}'s graveyard`,
    'note',
    [card.name],
  );
  return true;
}

/** Every creature card in opponent `slot`'s graveyard is exiled (Crypt Incursion). Returns how many. */
export function exileCreaturesFromGraveyard(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
  sourceName: string,
): number {
  const opponent = table.opponentsOf[table.playerOf(game)][slot];
  const opponentGame = table.games[opponent];
  const creatureCards = opponentGame.graveyard.filter(
    (card) => card.isCreature,
  );
  for (const card of creatureCards)
    opponentGame.moveCard(card, 'graveyard', 'exile');
  table.sayAs(
    table.playerOf(game),
    `${sourceName}: exiles ${creatureCards.length} creature card(s) from ${table.playerName(opponent)}'s graveyard`,
    'answer',
    [sourceName],
  );
  return creatureCards.length;
}

/** Opponent `slot` of a player exiles its whole graveyard (Mnemonic Betrayal). Returns the cards, now in its exile. */
export function exileGraveyard(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
  sourceName: string,
): CardDef[] {
  const opponent = table.opponentsOf[table.playerOf(game)][slot];
  const opponentGame = table.games[opponent];
  const cards = opponentGame.graveyard.slice();
  for (const card of cards) opponentGame.moveCard(card, 'graveyard', 'exile');
  table.sayAs(
    table.playerOf(game),
    `${sourceName}: exiles ${table.playerName(opponent)}'s graveyard (${cards.length} cards)`,
    'note',
    [sourceName],
  );
  return cards;
}

/** A card of opponent `slot` goes back from its exile to its graveyard, if it is still exiled (Mnemonic Betrayal's
 *  end step). */
export function returnExiledCardToGraveyard(
  table: PodTable,
  game: Game<unknown>,
  slot: number,
  card: CardDef,
): void {
  const opponentGame =
    table.games[table.opponentsOf[table.playerOf(game)][slot]];
  if (opponentGame.exile.includes(card))
    opponentGame.moveCard(card, 'exile', 'graveyard');
}

/** Every permanent of this colour returns to its owner's hand, ours too (Wash Out). Returns how many each player
 *  lost: [us, then the opponents in slot order]. */
export function bounceEveryPermanentOfColour(
  table: PodTable,
  game: Game<unknown>,
  colour: 'W' | 'U' | 'B' | 'R' | 'G',
  sourceName: string,
): number[] {
  const caster = table.playerOf(game);
  const players = [caster, ...table.opponentsOf[caster]];
  const lost = players.map((player) => {
    if (!table.isAlive[player]) return 0;
    const playerGame = table.games[player];
    const permanents = playerGame.battlefield.filter((permanent) =>
      coloursOf(permanent.card).includes(colour),
    );
    for (const permanent of permanents)
      playerGame.podRemove(permanent, 'bounce');
    if (player !== caster) table.stats.removed[player] += permanents.length;
    return permanents.length;
  });
  table.sayAs(
    caster,
    `${sourceName} (${colour}): ${players.map((player, index) => `${table.playerName(player)} ${lost[index]}`).join(', ')} permanent(s) back to hand`,
    'answer',
    [sourceName],
  );
  return lost;
}

// ================================================================ -X/-X until end of turn

/** The opponents' creatures that a -`amount`/-`amount` would kill now. */
export function creaturesShrinkWouldKill(
  table: PodTable,
  game: Game<unknown>,
  amount: number,
): number {
  return table
    .livingOpponents(table.playerOf(game))
    .reduce(
      (killed, opponent) =>
        killed +
        table.games[opponent]
          .creatures()
          .filter(
            (creature) =>
              table.games[opponent].toughness(creature) - amount <= 0,
          ).length,
      0,
    );
}

/**
 * Massacre Wurm, D'Ghor Bloodletter: creatures get -`amount`/-`amount` until end of turn (the opponents', ours too if
 * `includeOwn`, never `except`). Those left with toughness 0 or less die; indestructible does not help. The change
 * ends when the next player's turn starts.
 */
export function shrinkCreatures(
  table: PodTable,
  game: Game<unknown>,
  amount: number,
  includeOwn: boolean,
  except: Permanent | null,
  sourceName: string,
): void {
  const player = table.playerOf(game);
  const owners = includeOwn
    ? [player, ...table.livingOpponents(player)]
    : table.livingOpponents(player);
  const activePlayer = table.currentPlayer >= 0 ? table.currentPlayer : player;
  const nextPlayer =
    table.opponentsOf[activePlayer].find((other) => table.isAlive[other]) ??
    activePlayer;
  const dyingByOwner = owners.map((owner) => {
    const ownerGame = table.games[owner];
    const shrunk = ownerGame
      .creatures()
      .filter((creature) => creature !== except);
    for (const creature of shrunk) {
      creature.powerMod -= amount;
      creature.toughnessMod -= amount;
    }
    table.endAtNextTurnOf(nextPlayer, () => {
      for (const creature of shrunk) {
        creature.powerMod += amount;
        creature.toughnessMod += amount;
      }
    });
    return {
      owner,
      dying: shrunk.filter((creature) => ownerGame.toughness(creature) <= 0),
    };
  });
  const dyingCount = dyingByOwner.reduce(
    (total, { dying }) => total + dying.length,
    0,
  );
  table.sayAs(
    player,
    `${sourceName}: -${amount}/-${amount}, ${dyingCount} creature(s) die`,
    'answer',
    [sourceName],
  );
  for (const { owner, dying } of dyingByOwner) {
    const ownerGame = table.games[owner];
    const survivors = new Set(ownerGame.podAnswerWipe(dying, false));
    for (const creature of dying)
      if (!survivors.has(creature)) ownerGame.podRemove(creature, 'destroy');
  }
}
