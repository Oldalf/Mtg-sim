/**
 * Big creatures and what they do when cast, enter, attack or connect: the Eldrazi (cast triggers, annihilator),
 * Terastodon, Koma. Which permanents the removal takes in a pod is the pod's choice (podSnipeUpTo); which card a free
 * cast picks is the deck's (battlefieldValue).
 */
import type { CardDef } from '../cards/cards';
import { ELDRAZI, FLYING_ANGEL, KOMAS_COIL } from '../cards/tokens';
import type { Answer } from '../game/answers';
import type { CardRules } from './card-rules';

const EXILE_ANY_PERMANENT: Answer = {
  kind: 'removal',
  instant: false,
  hits: ['creature', 'artifact', 'enchantment', 'planeswalker'],
  how: 'exile',
};
const EXILE_ARTIFACT_OR_ENCHANTMENT: Answer = {
  kind: 'removal',
  instant: false,
  hits: ['artifact', 'enchantment'],
  how: 'exile',
};
/** The owner gets a 3/3 for each (the engine's token3; Terastodon's is a green Elephant). */
const DESTROY_NONCREATURE_PERMANENT: Answer = {
  kind: 'removal',
  instant: false,
  hits: ['artifact', 'enchantment', 'planeswalker'],
  how: 'destroy',
  gives: 'token3',
};

/** Terastodon only blows up a permanent worth this much: the owner gets a 3/3 for it. */
const TERASTODON_MINIMUM_TARGET_VALUE = 45;

/** Ulamog, the Defiler enters with counters equal to the greatest mana value in exile, after an opponent exiles the
 *  top half of their library. We do not look at that library: with about 50 cards exiled it is nearly always a
 *  6-drop or bigger. */
const DEFILER_COUNTERS_IN_A_POD = 6;

export const BIG_CREATURES: CardRules[] = [
  {
    names: ["Garruk's Uprising"],
    onEnter(game) {
      if (game.creatures().some((creature) => game.power(creature) >= 4))
        game.draw(1);
    },
    onAnotherOfOursEnters(game, _permanent, entered) {
      if (entered.card.isCreature && game.power(entered) >= 4) game.draw(1);
    },
    givesOurCreaturesKeywords() {
      return ['trample'];
    },
  },
  {
    names: ['Helga, Skittish Seer'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: her mana is one colour (the one the spell needs most), and creature spells with
    // {X} in their cost don't get it.
    spellOnlyMana(game, helga, spell) {
      return spell.isCreature && spell.manaValue >= 4 ? game.power(helga) : 0;
    },
    onWeCast(game, permanent, spell) {
      if (!spell.isCreature || spell.manaValue < 4) return;
      game.draw(1);
      game.gainLife(1);
      game.addCounters(permanent, 1);
    },
  },
  {
    names: ['Kozilek, Butcher of Truth'],
    whenCast(game) {
      game.draw(4);
    },
    annihilator() {
      return 4;
    },
    // "When put into a graveyard from anywhere, its owner shuffles their graveyard into their library"
    onPutIntoOurGraveyard(game) {
      game.putCards(game.takeAllCards('graveyard'), 'library');
      game.shuffle();
    },
  },
  {
    names: ['Kozilek, the Broken Reality'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: "colourless" is a card without coloured pips, so every token counts (even a
    // blue Koma's Coil).
    // two players (the opponents with the most cards) manifest two cards each; we draw a card for each (a goldfish
    // opponent always has two)
    whenCast(game) {
      const targets = game.life
        .map((_life, slot) => slot)
        .filter((slot) => game.isOpponentAlive(slot))
        .sort(
          (first, second) =>
            game.cardsInOpponentHand(second) - game.cardsInOpponentHand(first),
        )
        .slice(0, 2);
      let manifested = 0;
      for (const slot of targets)
        manifested += game.podManifestFromHand(slot, 2);
      game.draw(manifested);
    },
    powerAndToughnessBonus(_game, permanent, creature) {
      return creature !== permanent && hasNoColouredPips(creature.card)
        ? { power: 3, toughness: 2 }
        : 0;
    },
  },
  {
    names: ['Desolation Twin'],
    whenCast(game) {
      game.createTokens(ELDRAZI);
    },
  },
  {
    names: ['Apex Devastator'],
    whenCast(game, spell) {
      for (let i = 0; i < 4; i++) game.cascade(spell.manaValue);
    },
  },
  {
    names: ['Ulamog, the Ceaseless Hunger'],
    whenCast(game, spell) {
      game.podSnipeUpTo(EXILE_ANY_PERMANENT, spell.name, 2, 0);
    },
    onAttacksDefender(game, _permanent, slot) {
      game.podExileTopCards(slot, 20);
    },
  },
  {
    names: ['Ulamog, the Defiler'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: no opponent ever pays its ward (sacrifice two permanents).
    // when cast: an opponent exiles half its library; it enters with counters equal to the greatest mana value in exile
    // (the cast trigger runs after it entered, so the counters are set again here)
    whenCast(game, spell) {
      const target = game.chooseTargetOpponent();
      if (target !== null)
        game.podExileTopCards(
          target,
          Math.ceil(game.opponentLibrarySize(target) / 2),
        );
      const defiler = game.findPermanent(spell.name);
      if (defiler)
        defiler.counters = Math.max(
          defiler.counters,
          game.greatestManaValueInExile(),
        );
    },
    onEnter(game, permanent) {
      game.addCounters(permanent, game.greatestManaValueInExile());
    },
    hasUnpayableWard: true,
    annihilator(_game, permanent) {
      return permanent.counters;
    },
  },
  {
    names: ["Ulamog's Crusher"],
    annihilator() {
      return 2;
    },
  },
  {
    names: ['It That Betrays'],
    annihilator() {
      return 2;
    },
    // "Whenever an opponent sacrifices a nontoken permanent, put that card onto the battlefield under your control"
    onOtherPlayerSacrifices(game, _permanent, sacrificed, ownerSlot) {
      if (sacrificed.token) return;
      if (!game.cardsOfOpponentGraveyard(ownerSlot).includes(sacrificed.card))
        return;
      game.stealCardFromGraveyard(ownerSlot, sacrificed.card);
    },
  },
  {
    names: ['Terastodon'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: it never destroys our own permanents (for the Elephants).
    onEnter(game, permanent) {
      game.podSnipeUpTo(
        DESTROY_NONCREATURE_PERMANENT,
        permanent.card.name,
        3,
        TERASTODON_MINIMUM_TARGET_VALUE,
      );
    },
  },
  {
    names: ['Angel of the Ruins'],
    onEnter(game, permanent) {
      game.podSnipeUpTo(
        EXILE_ARTIFACT_OR_ENCHANTMENT,
        permanent.card.name,
        2,
        0,
      );
    },
  },
  {
    names: ['Koma, World-Eater'],
    onCombatDamageToPlayer(game) {
      game.createTokens(KOMAS_COIL, 4);
    },
  },
  {
    names: ['Ohran Frostfang'],
    keywordsItGivesTo(_game, _permanent, creature) {
      return creature.isAttacking ? ['deathtouch'] : [];
    },
    onOurCreatureDealsCombatDamage(game) {
      game.draw(1);
    },
  },
  {
    names: ['Ob Nixilis, the Ascended'],
    onEnter(game) {
      game.gainLife(game.podDestroyTappedCreatures());
    },
    // "At the beginning of each end step, if you gained life this turn": ours and every other player's.
    onEndStep(game) {
      if (game.lifeGainedThisTurn > 0) game.createTokens(FLYING_ANGEL);
    },
    onOtherPlayersEndStep(game) {
      if (game.lifeGainedThisTurn > 0) game.createTokens(FLYING_ANGEL);
    },
  },
  {
    names: ['Stormsurge Kraken'],
    powerAndToughnessBonus(game, permanent, creature) {
      return creature === permanent && game.controlsACommander() ? 2 : 0;
    },
    // lieutenant: "whenever this creature becomes blocked, you may draw two cards"
    onOurCreaturesFightOrBecomeBlocked(game, permanent, creatures, isFight) {
      if (
        !isFight &&
        creatures.includes(permanent) &&
        game.controlsACommander()
      )
        game.draw(2);
    },
  },
  {
    names: ["Akroma's Memorial"],
    // CHECK WHEN ANOTHER DECK PLAYS IT: protection only stops blockers of those colours (not removal or damage).
    givesOurCreaturesKeywords() {
      return [
        'flying',
        'first strike',
        'vigilance',
        'trample',
        'haste',
        'protection from B',
        'protection from R',
      ];
    },
  },
  {
    names: ["Rishkar's Expertise"],
    resolve(game) {
      game.draw(game.greatestPower());
      game.castFreeSpellFromHand(5);
    },
  },
];

function hasNoColouredPips(card: CardDef): boolean {
  const cost = card.cost;
  return (
    cost.white +
      cost.blue +
      cost.black +
      cost.red +
      cost.green +
      cost.hybrid ===
    0
  );
}
