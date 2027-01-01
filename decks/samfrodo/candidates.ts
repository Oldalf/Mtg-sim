import {
  CLUE,
  FOOD,
  GOLLUM,
  HOLD,
  IDOL_OF_OBLIVION,
  OWN_KILL,
  RAMP_EARLY,
  SAM,
} from './cards';
import { artifactToSacrifice, spareFoods, valueOfGainingLife } from './actions';
import type { SamFrodoGame } from './game';
import { CardDef, Cost } from '../../engine/cards/cards';
import { Candidate, Permanent } from '../../engine/game/game-types';
import { castSacrificeDrawSpell } from '../../engine/game/card-draw';
import { TREASURE } from '../../engine/cards/tokens';
import { firstMax } from '../../engine/util/lists';

/** Adds one thing the AI may do: its score, what it costs, whether it is an instant or sorcery, and how to do it. */
type AddCandidate = (
  score: number,
  cost: Cost,
  isInstantOrSorcery: boolean,
  action: () => boolean,
  rockCard?: CardDef,
) => void;

/** Everything the AI may do now, with a score each (higher first). */
export function buildCandidates(
  game: SamFrodoGame,
  main2: boolean,
): Candidate[] {
  const candidates: Candidate[] = [];
  const add: AddCandidate = (score, cost, isInstantOrSorcery, action, rock) =>
    candidates.push({
      score,
      cost,
      isInstantOrSorcery: isInstantOrSorcery,
      action: action,
      rock,
    });
  const isEarly = game.manaSources() < 6;
  const hasSanguineBond = game.isOnBattlefield('Sanguine Bond');
  for (const commander of game.command.slice())
    add(
      commander.name === SAM ? 90 : 86,
      game.commanderCost(commander, game.effectiveCost(commander)),
      false,
      () => game.castPermanent(commander, true),
    );
  addOwnRemovalOnRapaciousGuest(game, add, main2);
  const seenNames = new Set<string>();
  for (const card of game.hand.slice()) {
    if (seenNames.has(card.name) || card.land !== null || HOLD.has(card.name))
      continue;
    seenNames.add(card.name);
    addCardInHandCandidate(game, card, add, isEarly, hasSanguineBond);
  }
  addAbilityCandidates(game, add, main2, hasSanguineBond);
  return candidates;
}

/** Removal on our own Rapacious Guest: it drains its power when it leaves the battlefield. */
function addOwnRemovalOnRapaciousGuest(
  game: SamFrodoGame,
  add: AddCandidate,
  main2: boolean,
): void {
  const guest = game.findPermanent('Rapacious Guest');
  if (
    !guest ||
    !main2 ||
    !game.config.own_removal ||
    game.power(guest) < (game.config.own_removal_power as number)
  )
    return;
  const removal = OWN_KILL.map((name) =>
    game.hand.find((card) => card.name === name),
  ).find((card) => card !== undefined);
  if (removal)
    add(
      Math.min(97, 50 + 4 * game.power(guest)),
      game.effectiveCost(removal),
      true,
      () => game.castInstantOrSorcery(removal),
    );
}

/** Casting one card from hand. */
function addCardInHandCandidate(
  game: SamFrodoGame,
  card: CardDef,
  add: AddCandidate,
  isEarly: boolean,
  hasSanguineBond: boolean,
): void {
  const name = card.name;
  const cost = game.effectiveCost(card);
  let score = game.battlefieldValue(card);
  if (RAMP_EARLY.has(name)) score = isEarly ? 85 : 25;
  switch (name) {
    case 'Sol Ring':
      add(100, cost, false, () => game.castPermanent(card), card);
      return;
    case 'Arcane Signet':
      if (isEarly) {
        add(88, cost, false, () => game.castPermanent(card), card);
        return;
      }
      break;
    case 'Cultivate':
    case 'Farseek':
      if (game.library.some((candidate) => candidate.land?.basic))
        add(score, cost, false, () => game.castInstantOrSorcery(card));
      return;
    case "Night's Whisper":
      if (game.myLife > 8)
        add(52, cost, false, () => game.castInstantOrSorcery(card));
      return;
    case 'Harmonize':
      add(58, cost, false, () => game.castInstantOrSorcery(card));
      return;
  }
  if (addSpellForBoardCandidate(game, card, add, hasSanguineBond)) return;
  if (name === 'Sanguine Bond') score = 88;
  if (name === 'Cauldron Familiar' && game.isOnBattlefield("Witch's Oven"))
    score = 80;
  if (
    name === "Witch's Oven" &&
    (game.hand.some((candidate) => candidate.name === 'Cauldron Familiar') ||
      game.isOnBattlefield('Cauldron Familiar'))
  )
    score = Math.max(score, 75);
  add(score, cost, false, () => game.castPermanent(card));
}

/** Cards whose worth depends on the board or the graveyards. Returns false if the card is not one of them. */
function addSpellForBoardCandidate(
  game: SamFrodoGame,
  card: CardDef,
  add: AddCandidate,
  hasSanguineBond: boolean,
): boolean {
  const cost = game.effectiveCost(card);
  switch (card.name) {
    case 'Farmer Cotton': {
      let xValue = 0;
      while (xValue < 12 && game.canPay(card.cost.withGeneric(xValue + 1)))
        xValue++;
      if (xValue >= (game.config.cotton_min_x as number))
        add(
          Math.min(95, 35 + 9 * xValue),
          card.cost.withGeneric(xValue),
          false,
          () => game.castPermanentWithX(card, xValue),
        );
      return true;
    }
    case 'Deadly Dispute': {
      // sacrifice the spare token whose death drains most (the worst one on a tie); not a Treasure that may pay for it
      const spare = game
        .spareSacrifices()
        .filter((permanent) => permanent.card !== TREASURE);
      if (spare.length) {
        const toSacrifice = firstMax(spare, (permanent) =>
          game.sacrificeValue(permanent),
        );
        add(54, cost, true, () =>
          castSacrificeDrawSpell(game, card, [toSacrifice]),
        );
      }
      return true;
    }
    case 'Second Harvest': {
      const tokenCount = game.battlefield.filter(
        (permanent) => permanent.token,
      ).length;
      if (tokenCount >= 4)
        add(Math.min(96, 30 + 6 * tokenCount), cost, true, () =>
          game.castInstantOrSorcery(card),
        );
      return true;
    }
    case 'Crypt Incursion': {
      const creaturesInGraveyard =
        game.graveyardWithMostCreatureCards().creatureCards;
      const familiarLoop =
        game.graveyard.some(
          (candidate) => candidate.name === 'Cauldron Familiar',
        ) && game.isOnBattlefield("Witch's Oven");
      if (creaturesInGraveyard >= 2 && !familiarLoop)
        add(
          hasSanguineBond
            ? 30 + 8 * creaturesInGraveyard
            : 10 + 3 * creaturesInGraveyard,
          cost,
          true,
          () => game.castInstantOrSorcery(card),
        );
      return true;
    }
    default:
      return false;
  }
}

/** The abilities of permanents on the battlefield, cracking a Clue, and eating a Food. */
function addAbilityCandidates(
  game: SamFrodoGame,
  add: AddCandidate,
  main2: boolean,
  hasSanguineBond: boolean,
): void {
  const spareFodder = game.spareSacrifices();
  // (counted once: a board can hold hundreds of tokens)
  const spareFoodCount = spareFodder.filter(
    (candidate) => candidate.card === FOOD,
  ).length;
  const foodCost = new Cost(game.isOnBattlefield(SAM) ? 1 : 2);
  const familiar = game.graveyard.find(
    (card) => card.name === 'Cauldron Familiar',
  );
  if (familiar && game.foodsOnBattlefield().length)
    add(74, new Cost(), false, () =>
      game.activateFromGraveyard(familiar, 'return'),
    );
  for (const permanent of game.battlefield)
    addPermanentAbilityCandidate(
      game,
      permanent,
      add,
      main2,
      hasSanguineBond,
      spareFodder,
      spareFoodCount,
    );
  // crack a Clue (one candidate, whichever Clue)
  const clue = game.battlefield.find((permanent) => permanent.card === CLUE);
  if (clue && main2)
    add(38, new Cost(2), false, () => game.activateAbility(clue, 'draw'));
  // eat a Food: 3 life (drains with Sanguine Bond, feeds Gollum / Frodo / The Gaffer / Gwaihir)
  const food = spareFodder.find((permanent) => permanent.card === FOOD);
  if (food && main2) {
    const value = valueOfGainingLife(game, 3);
    if (value > 0)
      add(Math.min(70, 20 + value), foodCost, false, () =>
        game.activateAbility(food, 'eat'),
      );
  }
}

/** The ability of one permanent: Witch's Oven, Lobelia, Trading Post, the Food makers and so on. */
function addPermanentAbilityCandidate(
  game: SamFrodoGame,
  permanent: Permanent,
  add: AddCandidate,
  main2: boolean,
  hasSanguineBond: boolean,
  spareFodder: Permanent[],
  spareFoodCount: number,
): void {
  // (the common tokens have no ability here; skipping them is quick on a board of hundreds)
  const card = permanent.card;
  if (card === FOOD || card === CLUE || card === TREASURE) return;
  const name = permanent.card.name;
  const isReady =
    !permanent.tapped && !(permanent.isCreature && permanent.sick);
  if (name === "Witch's Oven" && !permanent.tapped) {
    const familiar = game.findPermanent('Cauldron Familiar');
    const victim =
      familiar ?? spareFodder.find((candidate) => candidate.isCreature) ?? null;
    if (victim)
      add(
        familiar ? 76 : 40 + 4 * game.sacrificeValue(victim),
        new Cost(),
        false,
        () => game.activateAbility(permanent, 'sacrifice a creature', [victim]),
      );
  } else if (name === 'Umbral Collar Zealot' && main2) {
    const toSacrifice = spareFodder.find(
      (candidate) =>
        candidate !== permanent && game.sacrificeValue(candidate) >= 3,
    );
    if (toSacrifice)
      add(45 + 3 * game.sacrificeValue(toSacrifice), new Cost(), false, () =>
        game.activateAbility(permanent, 'surveil', [toSacrifice]),
      );
  } else if (name === 'Lobelia, Defender of Bag End' && isReady) {
    const artifact = artifactToSacrifice(game);
    if (artifact)
      add(82, new Cost(), false, () =>
        game.activateAbility(permanent, 'drain 2', [artifact]),
      );
  } else if (name === 'Trading Post' && isReady) {
    addTradingPostCandidate(game, permanent, add, main2, hasSanguineBond);
  } else if (name === 'Savvy Hunter' && main2 && spareFoodCount >= 2)
    add(36, new Cost(), false, () =>
      game.activateAbility(permanent, 'draw', spareFoods(game, 2)),
    );
  else if (name === 'Peregrin Took' && main2 && spareFoodCount >= 3)
    add(32, new Cost(), false, () =>
      game.activateAbility(permanent, 'draw', spareFoods(game, 3)),
    );
  else if (name === 'Pippin, Warden of Isengard' && isReady && main2)
    add(30, new Cost(1), false, () => game.activateAbility(permanent, 'food'));
  else if (
    name === IDOL_OF_OBLIVION &&
    !permanent.tapped &&
    game.hasCreatedTokenThisTurn
  )
    add(50, new Cost(), false, () => game.activateAbility(permanent, 'draw'));
  else if (name === 'Nuka-Cola Vending Machine' && !permanent.tapped && main2)
    add(33, new Cost(1), false, () => game.activateAbility(permanent, 'food'));
  else if (name === 'Gilded Goose' && isReady && main2)
    add(20, Cost.parse('{1}{G}'), false, () =>
      game.activateAbility(permanent, 'food'),
    );
  else if (name === 'Dawn of Hope' && main2)
    add(28, Cost.parse('{3}{W}'), false, () =>
      game.activateAbility(permanent, 'soldier'),
    );
  else if (
    name === 'Shire Terrace' &&
    !permanent.tapped &&
    game.library.some((card) => card.land?.basic)
  )
    add(40, new Cost(1), false, () =>
      game.activateAbility(permanent, 'basic land'),
    );
}

/** Trading Post: sacrifice an artifact to draw, discard a dead card for life, or lose 1 life for a Goat. */
function addTradingPostCandidate(
  game: SamFrodoGame,
  tradingPost: Permanent,
  add: AddCandidate,
  main2: boolean,
  hasSanguineBond: boolean,
): void {
  const artifact = artifactToSacrifice(game);
  const deadCard = game.hand.find((card) => HOLD.has(card.name));
  if (artifact && main2)
    add(48, new Cost(1), false, () =>
      game.activateAbility(tradingPost, 'draw', [artifact]),
    );
  else if (deadCard && (hasSanguineBond || game.isOnBattlefield(GOLLUM)))
    // (the card it discards is the dead card: SamFrodoGame.cardToDiscardFor)
    add(46, new Cost(1), false, () =>
      game.activateAbility(tradingPost, 'gain 4'),
    );
  else if (main2 && game.myLife > 15)
    add(26, new Cost(1), false, () =>
      game.activateAbility(tradingPost, 'goat'),
    );
}
