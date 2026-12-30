/**
 * Etali, Primal Conqueror, Food Chain and Squee, the Immortal (the Etali deck's engine).
 *
 * Etali: when it enters, every player exiles cards from the top of their library until they exile a nonland card,
 * and we may cast any number of those spells without paying their mana costs. The nonland cards go onto our playable
 * exile as one group (cast now, free; playable-exile.ts) and are cast for real, in the deck's choice of order. Ours
 * is our own card; an opponent's is a real card of its library: in a pod the real one, in a goldfish game one of the
 * decks the deck names for its opponents (goldfish-opponent-libraries.ts). An opponent's card we cast goes back to it
 * when it leaves the stack or the battlefield, and the engine casts only the cards it can cast for us
 * (stolen-cards.ts).
 *
 * Food Chain: "Exile a creature you control: add X mana of any one colour, where X is 1 plus its mana value. Spend
 * this mana only to cast creature spells." With Squee, the Immortal (which may be cast from the graveyard or from
 * exile) it is endless creature mana: Squee is exiled for 4 mana and cast again for 3. The loop is not played step
 * by step: hasFoodChainSqueeLoop says it can be done, and a deck declares what it wins with it.
 */
import * as C from '../cards/cards';
import { CardDef } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import type {
  ExiledCardOfPlayer,
  PlayableExileTerms,
} from '../game/playable-exile';
import type { CardRules } from './card-rules';

export const ETALI = 'Etali, Primal Conqueror';
export const FOOD_CHAIN = 'Food Chain';
/** Etali, Primal Sickness (the back face) is an 11/11; the front face's 7/7 card stays the permanent's card. */
const PRIMAL_SICKNESS_POWER = 11;
export const SQUEE = 'Squee, the Immortal';

/** Etali's trigger: the exiled nonland cards may be cast now, without paying their mana costs. */
const ETALI_TERMS: Omit<PlayableExileTerms, 'owner'> = {
  playableBy: 'us',
  cost: 'free',
  mayPlayLands: false,
  duration: 'now',
  source: ETALI,
};

/** We exile cards from our library until a nonland one: the lands go to our exile, the nonland card is returned
 *  (taken, not in a zone yet), or null when the library ran out. */
function exileOurCardsUntilNonland(game: GameCore): CardDef | null {
  while (game.library.length) {
    const card = game.takeTopCardsOfLibrary(1)[0];
    if (card.land === null) return card;
    game.putCard(card, 'exile');
  }
  return null;
}

/** Etali's trigger: every player's nonland card, ours first, then each living opponent's. */
function exileEveryPlayersNonlandCard(game: GameCore): ExiledCardOfPlayer[] {
  const exiled: ExiledCardOfPlayer[] = [];
  const ourCard = exileOurCardsUntilNonland(game);
  if (ourCard) exiled.push({ card: ourCard, owner: 'us' });
  for (let slot = 0; slot < game.life.length; slot++) {
    if (!game.isOpponentAlive(slot)) continue;
    const card = game.exileFromOpponentLibraryUntilNonland(slot);
    if (card) exiled.push({ card, owner: slot });
  }
  return exiled;
}

/** Squee, the Immortal where he can be cast from: our hand, our graveyard or exile; or null. */
export function squeeToCast(
  game: GameCore,
): { card: CardDef; zone: 'hand' | 'graveyard' | 'exile' } | null {
  for (const zone of ['hand', 'graveyard', 'exile'] as const) {
    const card = game[zone].find((zoneCard) => zoneCard.name === SQUEE);
    if (card) return { card, zone };
  }
  return null;
}

/** Food Chain's creature mana for casting Squee: creatures of ours whose mana values plus one add up to Squee's cost,
 *  or null when they fall short. Our commander Etali only when the others don't pay for him: it goes to the command
 *  zone, and the loop's mana casts it again. */
export function creaturesToExileForSquee(game: GameCore): Permanent[] | null {
  const squeeCost = C.get(SQUEE).manaValue;
  const fodder = game
    .creatures()
    .filter(
      (creature) =>
        creature.card.name !== ETALI && creature.card.name !== SQUEE,
    )
    .sort((first, second) => second.card.manaValue - first.card.manaValue);
  const chosen: Permanent[] = [];
  let mana = 0;
  for (const creature of fodder) {
    if (mana >= squeeCost) break;
    chosen.push(creature);
    mana += creature.card.manaValue + 1;
  }
  if (mana >= squeeCost) return chosen;
  const etali = game
    .creatures()
    .find(
      (creature) => creature.card.name === ETALI && game.isCommander(creature),
    );
  return etali ? [etali] : null;
}

/** Squee, the Immortal can be cast from our graveyard or from exile; is the loop with Food Chain there? Food Chain
 *  is on the battlefield, Etali is on the battlefield or in the command zone, and Squee is on the battlefield, or in
 *  the graveyard, hand or exile and castable (real mana for {1}{R}{R}, or Food Chain's mana from our creatures). Then each
 *  time Squee goes to Food Chain (4 mana) he is cast again (3): endless creature mana, which pays Etali's cost and
 *  its commander tax again and again, so Etali enters again and again. */
export function hasFoodChainSqueeLoop(game: GameCore): boolean {
  if (!game.isOnBattlefield(FOOD_CHAIN)) return false;
  const isEtaliAvailable =
    game.isOnBattlefield(ETALI) ||
    game.command.some((card) => card.name === ETALI);
  if (!isEtaliAvailable) return false;
  // the loop casts Etali from the command zone and Squee from exile (not under Drannith Magistrate)
  const etaliCard = C.get(ETALI);
  const etaliCost = game.effectiveCost(etaliCard);
  if (
    !game.canCastSpells() ||
    !game.isSpellAllowedByStax(etaliCard, etaliCost, false)
  )
    return false;
  if (game.isOnBattlefield(SQUEE)) return true;
  const squee = squeeToCast(game);
  return (
    !!squee &&
    (game.canPay(game.effectiveCost(squee.card), false) ||
      creaturesToExileForSquee(game) !== null)
  );
}

export const ETALI_AND_FOOD_CHAIN: CardRules[] = [
  {
    names: [ETALI],
    // CHECK WHEN ANOTHER DECK PLAYS IT: a goldfish game needs the deck to name its opponents' decklists
    // (goldfishOpponentDecklistFiles), else the opponents lose a card each and give nothing. Transformed (Etali,
    // Primal Sickness: an 11/11 with trample and indestructible), its combat damage to a player is that many poison
    // counters too: in a goldfish game (pooled damage) they go to the opponent we hit first, and in both its power
    // counts, not what got past a blocker. "Activate only as a sorcery" is left to the deck. Indestructible is a
    // keyword only: the pod's removal doesn't read it yet.
    activatedAbilities: [
      {
        name: 'transform',
        manaCost: '{9}{G/P}',
        canActivate: (_game, etali) => !etali.transformed,
        resolve(game, etali) {
          etali.transformed = true;
          game.say(etali.card, 'transforms into Etali, Primal Sickness');
        },
      },
    ],
    powerAndToughnessBonus: (_game, etali, creature) =>
      creature === etali && etali.transformed
        ? PRIMAL_SICKNESS_POWER - etali.card.power
        : 0,
    keywordsItGivesTo: (_game, etali, creature) =>
      creature === etali && etali.transformed ? ['indestructible'] : [],
    onCombatDamageToPlayer(game, etali) {
      if (!etali.transformed) return;
      const slot = game.opponentDealtCombatDamageBy(etali);
      if (slot === null) return;
      const poison = game.power(etali);
      game.giveOpponentPoison(slot, poison);
      game.say(
        `  Etali, Primal Sickness: ${game.opponentName(slot)} gets ${poison} poison counters (${game.poison[slot]})`,
      );
    },
    onEnter(game) {
      const exiled = exileEveryPlayersNonlandCard(game);
      if (!exiled.length) return;
      game.playPlayableExileGroupNow(
        game.exileGroupAsPlayable(exiled, ETALI_TERMS),
      );
    },
  },
];
