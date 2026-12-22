import {
  AESI,
  NATURAL_AFFINITY,
  BLUE_SUNS_ZENITH,
  BUDOKA_GARDENER,
  LOTUS_COBRA,
  ETERNAL_DOMINION,
  HARU_ONNA,
  HOLD,
  KHALNI_HEART_EXPEDITION,
  KIRI_ONNA,
  KODAMA_OF_THE_EAST_TREE,
  LOOP_CAST,
  MELOKU,
  SORATAMI_MINDSWEEPER,
  OMNISCIENCE,
  PUTTERS,
  RETURNERS,
  NATURES_REVOLT,
  ENDLESS_SWARM,
  TATYOVA,
  TOK,
  UYO,
} from './cards';
import type { AesiGame } from './game';
import { RETURN_LANDS } from '../../engine/card-rules/moonfolk';
import { CardDef, Cost } from '../../engine/cards/cards';
import { Permanent } from '../../engine/game/game-types';
import { firstMax } from '../../engine/util/lists';

/** What the loops on the battlefield give right now (see loops()). */
export interface Loops {
  landfall: boolean; // endless landfall triggers
  mana: boolean; // endless mana
  draw: boolean; // endless draws (Aesi, or the Onnas with Omniscience)
  tokens: boolean; // endless Meloku Illusions
  mill: boolean; // endless Mindsweeper activations
  copy: boolean; // endless Uyo copies
  lock: boolean; // every opponent's land bounced (lands are creatures: Kiri-Onna or Mirror-Mage over and over)
  replay: boolean;
  start: number; // mana needed to keep a loop going (kept in reserve while the solver casts things)
  putter: Permanent | null; // the "put a land" creature a Retreat loop uses (Retreat untaps it after every land) // a way to replay a land (Retreat + putter, or Kodama + Meloku)
  how: string[];
  round: string | null; // one round of the first loop found, for the log
}

// ================================================================ the loop solver
/** A creature that can put a land onto the battlefield over and over (Retreat untaps it). */
export function findLoopPutter(game: AesiGame): Permanent | null {
  const permanents = game.battlefield.filter(
    (permanent) =>
      PUTTERS.has(permanent.card.name) &&
      !permanent.sick &&
      !(
        permanent.card.name === BUDOKA_GARDENER &&
        (permanent.transformed || game.landsOnBattlefield().length >= 9)
      ),
  );
  const otherPermanent = permanents.find((permanent) => !permanent.tapped);
  if (otherPermanent) return otherPermanent;
  // a tapped one: a land drop (with a land in hand) starts the loop by untapping it
  if (permanents.length && game.canDrop() && game.landsInHand().length)
    return permanents[0];
  return null;
}

/** The best instant or sorcery for Uyo to copy that we can cast with this much mana. */
export function uyoTarget(game: AesiGame, budget: number): CardDef | null {
  const cards = game.hand.filter(
    (card) => card.isInstantOrSorcery && !HOLD.has(card.name),
  );
  const cost = (card: CardDef) =>
    card.name === BLUE_SUNS_ZENITH ? 4 : game.effectiveCost(card).manaValue;
  const otherCards = cards.filter((card) => cost(card) <= budget);
  if (!otherCards.length) return null;
  const priority = (card: CardDef) =>
    card.name === BLUE_SUNS_ZENITH
      ? 3
      : card.name === ENDLESS_SWARM
        ? 2
        : card.name === ETERNAL_DOMINION
          ? 1
          : 0;
  return firstMax(otherCards, priority);
}

/** What the board gives a loop: read once by findLoops and shared by its steps. */
interface LoopContext {
  cobraBonus: 0 | 1; // Lotus Cobra makes one more mana for every landfall
  manaPerReplayedLand: number; // 0 when lands are summoning-sick creatures (Nature's Revolt, Natural Affinity)
  untappedLands: number; // lands that come back untapped
  availableMana: number;
  putter: Permanent | null; // the "put a land" creature a Retreat loop uses
  hasKodamaAndMeloku: boolean;
}

/** Which loops are on the battlefield right now. Mana per loop = lands returned x (1 if they come back
 *  untapped + 1 with Lotus Cobra) + 1 for Oboro Breezecaller's untap - the ability's cost (after
 *  reducers, never below 1). 0 or more: endless; more than 0: endless mana as well. */
export function findLoops(game: AesiGame): Loops {
  const loops: Loops = {
    landfall: false,
    mana: false,
    draw: false,
    tokens: false,
    mill: false,
    copy: false,
    lock: false,
    replay: false,
    start: 99,
    putter: null,
    how: [],
    round: null,
  };
  const context: LoopContext = {
    cobraBonus: game.isOnBattlefield(LOTUS_COBRA) ? 1 : 0,
    manaPerReplayedLand: game.replayMana(),
    untappedLands: game
      .landsOnBattlefield()
      .filter((permanent) => game.untappedLand(permanent.card)).length,
    availableMana: game.availableMana(),
    putter: game.hasUntapper() ? findLoopPutter(game) : null,
    hasKodamaAndMeloku:
      game.isOnBattlefield(KODAMA_OF_THE_EAST_TREE) &&
      game.isOnBattlefield(MELOKU),
  };
  loops.replay = context.putter !== null || context.hasKodamaAndMeloku;
  findOmniscienceDrawLoop(game, loops);
  findRetreatLoops(game, loops, context);
  findKodamaMelokuLoop(game, loops, context);
  completeLoops(game, loops, context);
  return loops;
}

/** Records a landfall loop: its description, one round of it, the mana it nets, and the mana needed to start it. */
function recordLandfallLoop(
  loops: Loops,
  context: LoopContext,
  how: string,
  round: string,
  netMana: number,
  startMana = 0,
  viaPutter = false,
): void {
  loops.landfall = true;
  if (viaPutter) loops.putter = context.putter;
  loops.start = Math.min(loops.start, startMana);
  if (netMana > 0) loops.mana = true;
  loops.how.push(how);
  loops.round ??= round;
}

/** What each land entering gives on top of the loop: Lotus Cobra's mana, Aesi's and Tatyova's draw. */
function describeLandfall(game: AesiGame, context: LoopContext): string {
  const parts: string[] = [];
  if (context.cobraBonus) parts.push('Lotus Cobra adds a mana');
  if (game.isOnBattlefield(AESI)) parts.push('Aesi draws a card');
  if (game.isOnBattlefield(TATYOVA)) parts.push('Tatyova draws a card');
  return parts.length ? `, ${parts.join(', ')}` : '';
}

/** Omniscience with both Onnas: they are cast for free and returned over and over, drawing as many cards as needed. */
function findOmniscienceDrawLoop(game: AesiGame, loops: Loops): void {
  const inHand = (name: string) => game.hand.some((card) => card.name === name);
  if (
    game.isOnBattlefield(OMNISCIENCE) &&
    (inHand(KIRI_ONNA) || inHand(HARU_ONNA)) &&
    (inHand(KIRI_ONNA) || game.isOnBattlefield(KIRI_ONNA)) &&
    (inHand(HARU_ONNA) || game.isOnBattlefield(HARU_ONNA))
  ) {
    loops.draw = true;
    loops.start = 0;
    loops.how.push(
      'Omniscience + Kiri-Onna + Haru-Onna (draw as many as needed, bounce their creatures)',
    );
    loops.round ??=
      'cast Haru-Onna free (draw a card), it returns Kiri-Onna to hand; cast Kiri-Onna free, it returns Haru-Onna';
  }
}

/** Retreat untaps a "put a land" creature, and a moonfolk returns the land to hand to play it again. */
function findRetreatLoops(
  game: AesiGame,
  loops: Loops,
  context: LoopContext,
): void {
  const { putter } = context;
  if (!putter) return;
  const putterName = putter.card.name.split(',')[0];
  const landfall = `landfall: Retreat untaps ${putterName}${describeLandfall(game, context)}`;
  const chamber = game.hand.find((card) => card.land?.special === 'chamber');
  if (chamber)
    recordLandfallLoop(
      loops,
      context,
      `Retreat + ${putterName} + ${chamber.name}`,
      `${putterName} puts ${chamber.name} onto the battlefield and it returns itself to hand; ${landfall}`,
      context.cobraBonus,
      0,
      true,
    );
  for (const permanent of game.battlefield) {
    const returner = RETURNERS[permanent.card.name];
    if (!returner || returner[1] === 'counter') continue;
    const [landsReturned, effect] = returner;
    // the ability's mana after Biomancer's Familiar, Training Grounds and Heartstone (never below one)
    const cost = game.abilityManaCost(permanent, RETURN_LANDS)!.manaValue;
    if (context.untappedLands < landsReturned || context.availableMana < cost)
      continue;
    if (effect === 'copy' && !uyoTarget(game, context.availableMana - cost))
      continue;
    const netMana =
      landsReturned * (context.manaPerReplayedLand + context.cobraBonus) +
      (effect === 'untap' ? 1 : 0) -
      cost;
    if (netMana < 0 && !game.infMana) continue;
    const returnerName = permanent.card.name.split(',')[0];
    recordLandfallLoop(
      loops,
      context,
      `Retreat + ${putterName} + ${returnerName}`,
      `${returnerName} ({${cost}}) returns ${landsReturned === 1 ? 'a land' : `${landsReturned} lands`} to hand; ` +
        `${putterName} puts a land onto the battlefield, ${landfall}`,
      netMana,
      cost,
      true,
    );
    if (effect === 'token') loops.tokens = true;
    else if (effect === 'mill') loops.mill = true;
    else if (effect === 'copy') loops.copy = true;
    else if (
      permanent.card.name === 'Soratami Mirror-Mage' &&
      game.areOurLandsCreatures()
    )
      loops.lock = true;
  }
}

/** Kodama + Meloku: with lands as creatures Retreat (free in this loop) untaps an older land each time. */
function findKodamaMelokuLoop(
  game: AesiGame,
  loops: Loops,
  context: LoopContext,
): void {
  const netMana =
    context.manaPerReplayedLand +
    context.cobraBonus +
    (game.hasUntapper() && game.areOurLandsCreatures() ? 1 : 0) -
    1;
  if (
    context.hasKodamaAndMeloku &&
    context.untappedLands >= 1 &&
    context.availableMana >= 1 &&
    (netMana >= 0 || game.infMana)
  ) {
    recordLandfallLoop(
      loops,
      context,
      'Kodama + Meloku',
      `Meloku ({1}) returns a land to hand and makes an Illusion; the land comes back onto the battlefield${describeLandfall(game, context)}`,
      netMana,
      1,
    );
    loops.tokens = true;
  }
}

/** What follows from the loops found: endless mana lets every moonfolk be the land returner; draws and the land lock. */
function completeLoops(
  game: AesiGame,
  loops: Loops,
  context: LoopContext,
): void {
  if (loops.landfall && context.cobraBonus) loops.mana = true;
  if (game.infMana) loops.mana = true;
  if (loops.mana && loops.replay) {
    // endless mana: every moonfolk can be the land returner
    loops.landfall = true;
    if (context.putter && !loops.putter) loops.putter = context.putter;
    if (game.isOnBattlefield(SORATAMI_MINDSWEEPER)) loops.mill = true;
    if (game.isOnBattlefield(MELOKU)) loops.tokens = true;
    if (game.isOnBattlefield(UYO) && uyoTarget(game, 99)) loops.copy = true;
    if (
      game.isOnBattlefield('Soratami Mirror-Mage') &&
      game.areOurLandsCreatures()
    )
      loops.lock = true;
  }
  // Omniscience + Onnas with lands as creatures: Kiri-Onna bounces a land every time
  if (
    loops.draw &&
    loops.how[0]?.startsWith('Omniscience') &&
    (game.areAllLandsCreatures() ||
      game.hand.some(
        (card) =>
          card.name === NATURAL_AFFINITY || card.name === NATURES_REVOLT,
      ))
  )
    loops.lock = true;
  if (
    loops.landfall &&
    (game.isOnBattlefield(AESI) || game.isOnBattlefield(TATYOVA))
  )
    loops.draw = true;
}

/** Cheap test before the solver: is any loop conceivable? */
export function isLoopConceivable(game: AesiGame): boolean {
  return (
    game.infMana ||
    game.hasUntapper() ||
    game.isOnBattlefield(OMNISCIENCE) ||
    (game.isOnBattlefield(KODAMA_OF_THE_EAST_TREE) &&
      game.isOnBattlefield(MELOKU))
  );
}

/** Shortcut the loops on the battlefield: draw (keeping some cards), put every land from hand onto the
 *  battlefield, cast what makes the loops bigger, and look for a win. Returns true if we won now. */
export function solveLoops(game: AesiGame): boolean {
  if (!isLoopConceivable(game)) return false;
  const key =
    game.battlefield
      .map((permanent) => permanent.card.name + (permanent.tapped ? 't' : ''))
      .join('|') +
    '#' +
    game.hand.map((card) => card.name).join('|') +
    '#' +
    game.availableMana() +
    game.dropsUsed;
  if (key === game.comboKey) return false;
  game.comboKey = key;
  let loops = findLoops(game);
  if (!loops.landfall && !loops.draw) return false;
  const how = 'LOOP: ' + loops.how.join('; ');
  if (how !== game.lastLoopSay) game.say(how);
  game.lastLoopSay = how;
  // what the loops gave at any point (casting can use up the mana a loop needs, but its tokens were made first)
  let tokens = false,
    copy = false;
  for (let iteration = 0; iteration < 120; iteration++) {
    if (loops.putter) loops.putter.tapped = false; // Retreat untapped it after the loop's last land
    if (loops.mana && !game.infMana) {
      game.infMana = true;
      game.say('LOOP: endless mana');
    }
    tokens ||= loops.tokens;
    copy ||= loops.copy;
    if (winFromLoops(game, loops)) return true;
    // draw everything first (keeping some cards), then put the lands down, then cast
    if (loops.draw && game.library.length > game.libraryCardsToKeep()) {
      const cardsToDraw = game.library.length - game.libraryCardsToKeep();
      logLoopRounds(
        game,
        loops.round,
        cardsToDraw,
        `${cardsToDraw} cards drawn`,
      );
      game.draw(cardsToDraw);
      if (loops.landfall && loops.replay) dumpLandsFromHand(game);
      loops = findLoops(game);
      continue;
    }
    let progress = false;
    if (loops.landfall && loops.replay && dumpLandsFromHand(game))
      progress = true;
    game.loopReserve = game.infMana ? 0 : loops.start === 99 ? 0 : loops.start;
    if (castForLoops(game)) progress = true;
    game.loopReserve = 0;
    if (!progress) break;
    loops = findLoops(game);
  }
  setUpNextTurnWin(game, {
    ...loops,
    tokens: tokens || loops.tokens,
    copy: copy || loops.copy,
  });
  game.comboKey =
    game.battlefield
      .map((permanent) => permanent.card.name + (permanent.tapped ? 't' : ''))
      .join('|') +
    '#' +
    game.hand.map((card) => card.name).join('|') +
    '#' +
    game.availableMana() +
    game.dropsUsed;
  return game.areOpponentsBeaten();
}

/** A win this turn from the loops: Mindsweeper, Uyo copying Blue Sun's Zenith, or endless mana +
 *  Blue Sun's Zenith (drawn again each time with endless draws). */
export function winFromLoops(game: AesiGame, loops: Loops): boolean {
  if (loops.lock && game.config.land_lock_win) {
    const otherCard = !game.areAllLandsCreatures()
      ? game.hand.find(
          (card) =>
            card.name === NATURAL_AFFINITY || card.name === NATURES_REVOLT,
        )
      : undefined;
    if (otherCard) {
      if (
        otherCard.name === NATURAL_AFFINITY
          ? game.castInstantOrSorcery(otherCard)
          : game.castPermanent(otherCard)
      )
        game.say(`(${otherCard.name}: lands are creatures)`);
    }
    if (game.areAllLandsCreatures()) {
      game.locked = true;
      for (let i = 0; i < game.opponentLibrarySizes.length; i++)
        if (game.firstOpponentDeadTurn === null)
          game.firstOpponentDeadTurn = game.turn;
      game.loopWinHow = "land lock: every opponent's land bounced";
      game.say(
        "LOOP WIN: lands are creatures, every opponent's land is bounced over and over (land lock)",
      );
      return true;
    }
  }
  if (loops.mill) {
    logMindsweeperRounds(game);
    game.millAll('endless Soratami Mindsweeper activations');
    return true;
  }
  const blueSunsZenithInHand = game.hand.find(
    (card) => card.name === BLUE_SUNS_ZENITH,
  );
  if (
    loops.copy &&
    blueSunsZenithInHand &&
    uyoTarget(game, game.availableMana() - 1)?.name === BLUE_SUNS_ZENITH &&
    castZenithWithX(game, blueSunsZenithInHand, 1)
  ) {
    game.millAll("Uyo copies Blue Sun's Zenith for every opponent");
    return true;
  }
  if (
    game.infMana &&
    (blueSunsZenithInHand ||
      (loops.draw &&
        game.library.some((card) => card.name === BLUE_SUNS_ZENITH)))
  ) {
    if (loops.draw) {
      game.millAll(
        "endless mana: Blue Sun's Zenith on each opponent (shuffled back and drawn again)",
      );
      return true;
    }
    // one huge Zenith: one opponent
    let target: number | null = null;
    for (let i = 0; i < game.opponentLibrarySizes.length; i++)
      if (
        game.isOpponentAlive(i) &&
        (target === null ||
          game.opponentLibrarySizes[i] > game.opponentLibrarySizes[target])
      )
        target = i;
    if (target !== null && blueSunsZenithInHand) {
      game.takeCardIfThere(blueSunsZenithInHand, 'hand');
      game.putCard(blueSunsZenithInHand, 'library');
      game.shuffle();
      game.millOut(target);
      game.say(
        `endless mana: Blue Sun's Zenith mills ${game.opponentName(target)}`,
      );
    }
    return game.areOpponentsBeaten();
  }
  return false;
}

const LOOP_ROUNDS_SHOWN = 3;

/** A loop in the log: its first rounds, then one line for the rest (the loop is shortcut, as rule 732 allows). */
function logLoopRounds(
  game: AesiGame,
  round: string | null,
  roundCount: number,
  outcome: string,
): void {
  if (!game.verbose || round === null) return;
  for (
    let roundNumber = 1;
    roundNumber <= Math.min(LOOP_ROUNDS_SHOWN, roundCount);
    roundNumber++
  )
    game.say(`  round ${roundNumber}: ${round}`);
  if (roundCount > LOOP_ROUNDS_SHOWN)
    game.say(
      `  ... repeats ${roundCount - LOOP_ROUNDS_SHOWN} more times (${outcome})`,
    );
}

/** Soratami Mindsweeper's loop: each activation mills an opponent 2, until every library is empty. */
function logMindsweeperRounds(game: AesiGame): void {
  let activations = 0;
  for (let i = 0; i < game.opponentLibrarySizes.length; i++)
    if (game.isOpponentAlive(i))
      activations += Math.ceil(game.opponentLibrarySizes[i] / 2);
  logLoopRounds(
    game,
    'Soratami Mindsweeper returns a land to hand: an opponent mills 2; the land comes back onto the battlefield',
    activations,
    'every library is empty',
  );
}

/** Cast Blue Sun's Zenith with this X (at an opponent: they draw / mill X). */
export function castZenithWithX(
  game: AesiGame,
  card: CardDef,
  xValue: number,
): boolean {
  if (!game.canCastSpells() || !game.pay(card.cost.withGeneric(xValue), true))
    return false;
  game.takeCardIfThere(card, 'hand');
  game.spellsCast += 1;
  game.putCard(card, 'library');
  game.shuffle();
  game.say(`cast Blue Sun's Zenith (X=${xValue})`);
  return true;
}

/** Loops with a way to replay lands: every land in hand goes onto the battlefield (untapped). */
export function dumpLandsFromHand(game: AesiGame): boolean {
  const lands = game
    .landsInHand()
    .filter((card) => card.land!.special !== 'chamber');
  if (!lands.length) return false;
  let landCount = 0;
  for (const otherCard of lands) {
    game.takeCardIfThere(otherCard, 'hand');
    if (otherCard.land!.special === 'wilds') {
      game.putCard(otherCard, 'graveyard');
      game.searchLibrary(() => {
        const anotherCard = game.library.find((card) => card.land?.basic);
        if (anotherCard && game.library.length > game.libraryCardsToKeep()) {
          game.takeCardIfThere(anotherCard, 'library');
          const permanent = new Permanent(anotherCard, anotherCard.land, true);
          permanent.sick = false;
          game.putOntoBattlefield(permanent);
        }
      });
    } else {
      const otherPermanent = new Permanent(
        otherCard,
        otherCard.land,
        otherCard.land!.etb === 'tapped',
      );
      otherPermanent.sick = false;
      game.putOntoBattlefield(otherPermanent);
    }
    landCount++;
  }
  for (const anotherPermanent of game.battlefield)
    if (anotherPermanent.card.name === KHALNI_HEART_EXPEDITION)
      game.addCounters(anotherPermanent, landCount);
  game.say(`LOOP: ${landCount} land(s) from hand onto the battlefield`);
  return true;
}

// (the trace names a loop once a turn)
export function canPayKeepingReserve(game: AesiGame, cost: Cost): boolean {
  if (game.infMana || game.loopReserve === 0) return game.canPay(cost);
  return (
    game.availableMana() - cost.manaValue >= game.loopReserve &&
    game.canPay(cost)
  );
}

export function castForLoops(game: AesiGame): boolean {
  if (!game.canCastSpells()) return false;
  if (game.command.length) {
    const card = game.command[0];
    if (
      canPayKeepingReserve(
        game,
        game.commanderCost(card, game.effectiveCost(card)),
      ) &&
      game.castPermanent(card, true)
    )
      return true;
  }
  for (const name of LOOP_CAST) {
    const otherCard = game.hand.find((card) => card.name === name);
    if (!otherCard) continue;
    if (name === 'Graceful Adept' && game.hand.length <= 8) continue;
    if (name === OMNISCIENCE && !game.canPay(game.effectiveCost(otherCard)))
      continue;
    if (game.isOnBattlefield(name) && otherCard.types.has('legendary'))
      continue;
    if (
      canPayKeepingReserve(game, game.effectiveCost(otherCard)) &&
      game.castPermanent(otherCard)
    )
      return true;
  }
  // with Omniscience everything else is free too (permanents only; spells could end the loops' value)
  if (game.isOnBattlefield(OMNISCIENCE)) {
    // (not the Onnas: they are the draw loop, cast and returned over and over)
    const anotherCard = game.hand.find(
      (card) =>
        card.land === null &&
        !card.isInstantOrSorcery &&
        !HOLD.has(card.name) &&
        card.name !== KIRI_ONNA &&
        card.name !== HARU_ONNA &&
        !(card.types.has('legendary') && game.isOnBattlefield(card.name)),
    );
    if (anotherCard && game.castPermanent(anotherCard)) return true;
  }
  return false;
}

/** Wins that land on the next turn: endless Illusions (summoning sick now), Uyo copying an epic spell. */
export function setUpNextTurnWin(game: AesiGame, loops: Loops): void {
  if (game.areOpponentsBeaten()) return;
  const hasArmy = game.battlefield.some(
    (permanent) =>
      permanent.card === TOK.illusionArmy || permanent.card === TOK.snakeArmy,
  );
  if (
    hasArmy ||
    game.eternalDominionCopies() >= (game.config.dominion_win as number)
  )
    return;
  if (loops.tokens) {
    game.enter(TOK.illusionArmy, 'token', { token: true });
    game.loopWinHow = 'endless Illusions (attack next turn)';
    game.say('LOOP: endless Meloku Illusions (they attack next turn)');
    return;
  }
  if (loops.copy) {
    const card = uyoTarget(game, game.availableMana() - 1);
    if (
      card &&
      (card.name === ENDLESS_SWARM || card.name === ETERNAL_DOMINION) &&
      game.castInstantOrSorcery(card)
    ) {
      if (card.name === ENDLESS_SWARM) {
        game.enter(TOK.snakeArmy, 'token', { token: true });
        game.epicSpells = [...game.epicSpells, ...new Array(98).fill(card)]; // 99 copies each upkeep
        game.loopWinHow = 'Uyo copies Endless Swarm (attack next turn)';
      } else {
        game.epicSpells = [...game.epicSpells, ...new Array(98).fill(card)]; // 99 copies: a win next upkeep
        game.loopWinHow = 'Uyo copies Eternal Dominion (win next upkeep)';
      }
      game.say(`LOOP: Uyo copies ${card.name} over and over`);
    }
  }
}
