/**
 * Etali, Primal Conqueror, Food Chain and Squee, the Immortal (the Etali deck's engine).
 *
 * Etali: when it enters, every player exiles cards from the top of their library until they exile a nonland card,
 * and we may cast any number of those spells without paying their mana costs. Our own card is cast for real. The
 * opponents' libraries are not known to a goldfish game (and a pod does not hand over the cards): each opponent
 * loses its exiled cards, and what we cast of theirs is drawn from OPPONENT_CARDS, a small table of what a typical
 * cEDH nonland card does for us.
 *
 * Food Chain: "Exile a creature you control: add X mana of any one colour, where X is 1 plus its mana value. Spend
 * this mana only to cast creature spells." With Squee, the Immortal (which may be cast from the graveyard or from
 * exile) it is endless creature mana: Squee is exiled for 4 mana and cast again for 3. The loop is not played step
 * by step: hasFoodChainSqueeLoop says it can be done, and a deck declares what it wins with it.
 */
import * as C from '../cards/cards';
import { CardDef, makeToken } from '../cards/cards';
import { castFromExileForFree } from '../game/casting';
import { TREASURE } from '../cards/tokens';
import { firstMin } from '../util/lists';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import { ANSWERS } from '../game/answers';
import type { CardRules } from './card-rules';
import { permanentSpellCastTriggers } from './card-rules';

export const ETALI = 'Etali, Primal Conqueror';
export const FOOD_CHAIN = 'Food Chain';
export const SQUEE = 'Squee, the Immortal';
const HELLKITE_COURSER = 'Hellkite Courser';

/** How many of an opponent's exiled cards are lands: a cEDH library is about 30 lands in 99 cards. */
const LAND_SHARE_OF_LIBRARY = 0.3;

/** What a nonland card exiled from an opponent's library does for us when we cast it free. */
type OpponentCardEffect =
  | { kind: 'nothing' }
  | { kind: 'creature'; power: number }
  | { kind: 'mana rock' }
  | { kind: 'mana'; amount: number }
  | {
      kind: 'tutor';
      creatureOnly: boolean;
      toTop: boolean;
      /** Ranger-Captain of Eos: a creature with mana value 1 or less. */
      maxManaValue?: number;
    }
  | { kind: 'treasures'; count: number }
  | { kind: 'eldritch evolution' }
  | { kind: 'draw'; cards: number };

/** A stolen mana rock or dork: one mana of any colour each turn (a dork's summoning sickness is not modelled). */
export const STOLEN_MANA_ROCK = new CardDef('Stolen mana rock', {
  name: 'Stolen mana rock',
  type_line: 'Token Artifact — Stolen mana rock',
  oracle: '{T}: Add one mana of any color.',
  token: true,
} as never);

/** The weights are the nonland cards of the four cEDH decks of Pontus's pod (Brigid, Kefka, Kinnan, Sisay; 298
 *  cards, counted 2026-12-11), by what they do for us cast free. The primer's notes on single cards (C6b-8) have
 *  their own entries: An Offer You Can't Refuse (2 Treasures), Ranger-Captain of Eos (a creature with mana value 1
 *  or less), Eldritch Evolution (sacrifice a creature, a bigger one enters). */
export const OPPONENT_CARDS: { weight: number; effect: OpponentCardEffect }[] =
  [
    // counterspells, removal, stax, protection, X spells (X is 0), Pacts, Chrome Mox and Mox Diamond
    { weight: 104, effect: { kind: 'nothing' } },
    // mana dorks and rocks (Sol Ring, Birds of Paradise, the Talismans...)
    { weight: 51, effect: { kind: 'mana rock' } },
    // rituals, Lotus Petal, Lion's Eye Diamond
    { weight: 8, effect: { kind: 'mana', amount: 3 } },
    // Demonic Tutor, Gamble, Beseech the Mirror, Diabolic Intent...
    { weight: 6, effect: { kind: 'tutor', creatureOnly: false, toTop: false } },
    // Vampiric Tutor, Imperial Seal, Enlightened Tutor, Mystical Tutor, Lim-Dûl's Vault
    { weight: 7, effect: { kind: 'tutor', creatureOnly: false, toTop: true } },
    // Eladamri's Call, Recruiter of the Guard, Formidable Speaker, Green Sun's Zenith, Chord of Calling
    { weight: 7, effect: { kind: 'tutor', creatureOnly: true, toTop: false } },
    // Worldly Tutor
    { weight: 2, effect: { kind: 'tutor', creatureOnly: true, toTop: true } },
    // Ranger-Captain of Eos: Tinder Wall, Wild Cantor or Birds of Paradise
    {
      weight: 2,
      effect: {
        kind: 'tutor',
        creatureOnly: true,
        toTop: false,
        maxManaValue: 1,
      },
    },
    // An Offer You Can't Refuse (the primer stacks it to counter something we don't care about)
    { weight: 2, effect: { kind: 'treasures', count: 2 } },
    // Eldritch Evolution
    { weight: 1, effect: { kind: 'eldritch evolution' } },
    // Necropotence, The One Ring, Gitaxian Probe, Borne Upon a Wind
    { weight: 4, effect: { kind: 'draw', cards: 2 } },
    // utility creatures, mostly power 1 or 2
    { weight: 92, effect: { kind: 'creature', power: 2 } },
    // Void Winnower, Apex Altisaur, Terastodon, Koma, Sphinx of the Second Sun...
    { weight: 12, effect: { kind: 'creature', power: 7 } },
  ];

/** The next card an opponent exiles: how many cards leave its library (lands first, then a nonland) and what the
 *  nonland card gives us. */
export function pickOpponentCard(game: GameCore): {
  cardsExiled: number;
  effect: OpponentCardEffect;
} {
  let cardsExiled = 1;
  while (game.rng.random() < LAND_SHARE_OF_LIBRARY) cardsExiled++;
  const totalWeight = OPPONENT_CARDS.reduce(
    (total, entry) => total + entry.weight,
    0,
  );
  let roll = game.rng.random() * totalWeight;
  for (const entry of OPPONENT_CARDS) {
    roll -= entry.weight;
    if (roll < 0) return { cardsExiled, effect: entry.effect };
  }
  return { cardsExiled, effect: OPPONENT_CARDS[0].effect };
}

/** We cast an opponent's exiled card free: what it does for us. */
export function applyOpponentCardEffect(
  game: GameCore,
  effect: OpponentCardEffect,
): void {
  if (effect.kind === 'creature')
    game.createTokens(makeToken('Stolen creature', effect.power, effect.power));
  else if (effect.kind === 'mana rock') game.createTokens(STOLEN_MANA_ROCK);
  else if (effect.kind === 'mana') game.pool.C += effect.amount;
  else if (effect.kind === 'tutor')
    game.doTutor(
      (card) =>
        (!effect.creatureOnly || card.isCreature) &&
        card.manaValue <= (effect.maxManaValue ?? Infinity),
      effect.toTop,
    );
  else if (effect.kind === 'treasures')
    game.createTokens(TREASURE, effect.count);
  else if (effect.kind === 'eldritch evolution')
    castStolenEldritchEvolution(game);
  else if (effect.kind === 'draw') game.draw(effect.cards);
}

/** A stolen Eldritch Evolution, as ours: sacrifice a creature, and a creature card with mana value up to 2 more
 *  enters from the library. Etali is sacrificed only for Hellkite Courser (it brings Etali back at once); with no other
 *  creature to sacrifice we don't cast it. */
function castStolenEldritchEvolution(game: GameCore): void {
  const etali = game.findPermanent(ETALI);
  const hellkiteCourser = game.library.find(
    (card) => card.name === HELLKITE_COURSER,
  );
  const otherCreatures = game
    .creatures()
    .filter((creature) => creature !== etali);
  const sacrificed =
    etali && hellkiteCourser
      ? etali
      : otherCreatures.length
        ? firstMin(otherCreatures, (creature) =>
            game.battlefieldValue(creature.card),
          )
        : null;
  if (!sacrificed) return;
  const maximumManaValue = sacrificed.card.manaValue + 2;
  game.sacrifice(sacrificed);
  game.say(`  search: mana value ${maximumManaValue} or less`);
  game.searchLibrary(() => {
    const cards = game.library.filter(
      (card) => card.isCreature && card.manaValue <= maximumManaValue,
    );
    if (!cards.length) return;
    const chosen =
      sacrificed === etali
        ? hellkiteCourser!
        : (game.tutorTarget((card) => cards.includes(card), false) ?? cards[0]);
    game.takeCardIfThere(chosen, 'library');
    game.shuffle();
    game.enter(chosen, 'library');
  });
}

/** Each living opponent exiles cards until a nonland one; we cast it free. In a pod the real libraries lose the
 *  cards (exiled, not milled); in a goldfish game the library sizes shrink. */
function exileFromOpponentsLibraries(game: GameCore): void {
  for (let slot = 0; slot < game.life.length; slot++) {
    if (!game.isOpponentAlive(slot)) continue;
    const { cardsExiled, effect } = pickOpponentCard(game);
    if (game.inArena()) game.podExileTopCards(slot, cardsExiled);
    else game.millOpponent(slot, cardsExiled);
    applyOpponentCardEffect(game, effect);
  }
}

/** We exile cards from our library until a nonland one. Returns it (in exile), or null when the library ran out. */
function exileOurNonlandCard(game: GameCore): CardDef | null {
  while (game.library.length) {
    const card = game.takeTopCardsOfLibrary(1)[0];
    game.putCard(card, 'exile');
    if (card.land === null) return card;
  }
  return null;
}

/** Casts our own exiled permanent card without paying its mana cost: it enters as itself (a copy would be a token). */
export function castPermanentFromExileForFree(
  game: GameCore,
  card: CardDef,
  source: string,
): void {
  game.takeCard(card, 'exile');
  game.sayEvent('cast', 'cast', card, `(free, from ${source})`);
  game.spellsCast += 1;
  if (card.isCreature) game.creatureSpellsCastThisTurn += 1;
  game.weCastSpellSpending(card, 0);
  if (game.podCounters(card)) {
    game.putCard(card, 'graveyard');
    return;
  }
  game.enter(card, 'exile');
  permanentSpellCastTriggers(game, card, 0);
}

/** Etali's trigger for our own exiled card. A counterspell or removal spell has nothing to answer, so it stays in
 *  exile. */
function castOurExiledCardForFree(game: GameCore, card: CardDef): void {
  if (ANSWERS[card.name]) return;
  if (card.isInstantOrSorcery) castFromExileForFree(game, card, 'Etali');
  else castPermanentFromExileForFree(game, card, ETALI);
}

/** Food Chain's creature mana for casting Squee: the cheapest creatures of ours (Etali and Squee kept) whose mana
 *  values plus one add up to Squee's cost, or null when they fall short. */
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
  return mana >= squeeCost ? chosen : null;
}

/** Squee, the Immortal can be cast from our graveyard or from exile; is the loop with Food Chain there? Food Chain
 *  is on the battlefield, Etali is on the battlefield or in the command zone, and Squee is on the battlefield, or in
 *  the graveyard or hand and castable (real mana for {1}{R}{R}, or Food Chain's mana from other creatures). Then each
 *  time Squee goes to Food Chain (4 mana) he is cast again (3): endless creature mana, which pays Etali's cost and
 *  its commander tax again and again, so Etali enters again and again. */
export function hasFoodChainSqueeLoop(game: GameCore): boolean {
  if (!game.isOnBattlefield(FOOD_CHAIN)) return false;
  const isEtaliAvailable =
    game.isOnBattlefield(ETALI) ||
    game.command.some((card) => card.name === ETALI);
  if (!isEtaliAvailable) return false;
  if (game.isOnBattlefield(SQUEE)) return true;
  const squee = [...game.graveyard, ...game.hand].find(
    (card) => card.name === SQUEE,
  );
  return (
    !!squee &&
    (game.canPay(game.effectiveCost(squee), false) ||
      creaturesToExileForSquee(game) !== null)
  );
}

export const ETALI_AND_FOOD_CHAIN: CardRules[] = [
  {
    names: [ETALI],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the opponents' exiled cards are a table (OPPONENT_CARDS), not their real
    // cards. The flipped face (Etali, Primal Sickness) is not modelled.
    onEnter(game) {
      const ourCard = exileOurNonlandCard(game);
      exileFromOpponentsLibraries(game);
      if (ourCard) castOurExiledCardForFree(game, ourCard);
    },
  },
];
