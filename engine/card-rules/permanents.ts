/**
 * Permanents: what they do when they enter, die or at our upkeep. Which card to take (a land, a card from the
 * graveyard) is the deck's choice (chooseLandToFetch, returnToHandValue).
 */
import * as C from '../cards/cards';
import type { CardDef } from '../cards/cards';
import {
  GOAT,
  HUMAN_SOLDIER,
  LIFELINK_VAMPIRE,
  ORC_ARMY,
  REACH_SPIDER,
  ZOMBIE,
} from '../cards/tokens';
import { SHRIEKMAW } from '../game/answers';
import type { Answer } from '../game/answers';
import type { GameCore } from '../game/game-core';
import { Cost } from '../cards/cards';
import type { Permanent } from '../game/game-types';
import { TRIGGER } from '../game/game-types';
import { corpseAugurDies, CORPSE_AUGUR } from '../game/card-draw';
import { fetchLand } from '../game/land-search';
import { firstMax, firstMin } from '../util/lists';
import type { CardRules } from './card-rules';
import { isFirstNoncreatureSpellThisTurn } from './opponent-spell-triggers';
import {
  creatureOrArtifactToSacrifice,
  creatureToSacrifice,
} from './abilities';
import { returnBestCreatureCardToHand } from './self-mill';

/** The Queen of Dale's recruit: draw a card, then discard a card; a nonland card discarded makes a 1/1 Human Soldier. */
function recruitForTheQueen(game: GameCore, queen: Permanent): void {
  game.say("an opponent's first noncreature spell: recruit, from", queen.card);
  game.draw(1);
  const handBefore = game.hand.slice();
  game.discard(1, 'The Queen of Dale');
  const discarded = handBefore.find((card) => !game.hand.includes(card));
  if (discarded && discarded.land === null) game.createTokens(HUMAN_SOLDIER);
}

export const MASSACRE_WURM = 'Massacre Wurm';
export const ORCISH_BOWMASTERS = 'Orcish Bowmasters';

/** "Amass Orcs 1": a +1/+1 counter on our Army, a 0/0 Orc Army token made first if we have none. */
function amassOrcs(game: GameCore): void {
  const army =
    game.creatures().find((creature) => creature.card === ORC_ARMY) ??
    game.createTokens(ORC_ARMY)[0];
  if (army) game.addCounters(army, 1);
}

/** Haru-Onna and Kiri-Onna: "Whenever you cast a Spirit or Arcane spell, you may return this creature to its owner's
 *  hand" (the deck's choice: wantsToReturnToHand). Arcane is a spell subtype, on the type line like a creature type. */
function returnToHandOnSpiritOrArcaneCast(
  game: GameCore,
  permanent: Permanent,
  spell: CardDef,
): void {
  const isSpiritOrArcane =
    C.hasCreatureType(spell, 'Spirit') || C.hasCreatureType(spell, 'Arcane');
  if (!isSpiritOrArcane || !game.wantsToReturnToHand(permanent, spell)) return;
  if (!game.takeFromBattlefieldIfThere(permanent)) return;
  game.putCard(permanent.card, 'hand');
  game.say(permanent.card, `returns to hand (${spell.name} was cast)`);
}

/** Necron Deathmark's "destroy target creature", as the pod's removal. */
const DESTROY_CREATURE: Answer = {
  kind: 'removal',
  instant: false,
  hits: ['creature'],
  how: 'destroy',
};

export const PERMANENTS: CardRules[] = [
  {
    // as it enters: 1 damage to any target (here the opponent closest to dead), then amass Orcs 1
    // CHECK WHEN ANOTHER DECK PLAYS IT: the ping when an opponent draws an extra card is not modelled, and it never
    // targets a creature (a pod casts it as removal instead: answers.ts).
    names: [ORCISH_BOWMASTERS],
    onEnter(game) {
      const living = game.life
        .map((_life, i) => i)
        .filter((i) => game.isOpponentAlive(i));
      if (living.length) {
        const weakest = firstMin(living, (i) => game.life[i]);
        game.withCardDealingDamage(ORCISH_BOWMASTERS, () =>
          game.damageOpponent(weakest, 1),
        );
        game.say(ORCISH_BOWMASTERS, 'deals 1 damage to an opponent');
      }
      amassOrcs(game);
    },
  },
  {
    // whenever it becomes tapped, draw a card, then discard a card
    // CHECK WHEN ANOTHER DECK PLAYS IT: with an empty library it draws nothing (we would lose the game instead).
    names: ['Gran-Gran'],
    onBecomesTapped(game) {
      if (!game.library.length) return;
      game.draw(1);
      game.discard(1, 'Gran-Gran');
    },
  },
  {
    // another creature enters with more power than each other creature (every player's): its controller draws a
    // card. Its power is read after riot's counter and the other replacements (it enters with them).
    // Its mana: {G}, {T}: X mana in any combination of colours, X the greatest power among our creatures. The kind
    // names what it nets (X - 1); the {G} is paid for real (manaAbilityCostsGreen).
    names: ['Selvala, Heart of the Wilds'],
    manaAbilityCostsGreen: true,
    manaSourceKind(game) {
      const greatestPower = Math.max(
        0,
        ...game.creatures().map((creature) => game.power(creature)),
      );
      if (greatestPower < 2) return null;
      return greatestPower === 2 ? 'A' : `A${greatestPower - 1}`;
    },
    onAnotherOfOursEnters(game, _selvala, entered) {
      if (entered.card.isCreature && hasGreatestPower(game, entered))
        game.draw(1);
    },
    onOtherPlayersCreatureEnters(_game, _selvala, entered, controller) {
      if (hasGreatestPower(controller, entered)) controller.draw(1);
    },
  },
  {
    // Increment: a spell with more mana spent than its power or toughness gives it a +1/+1 counter, and the counter
    // draws a card. The mana spent: what an instant or sorcery was paid (none for a free copy), a permanent spell's
    // mana value.
    names: ['Pensive Professor'],
    onWeCastSpell(game, professor, spell) {
      const smaller = Math.min(
        game.power(professor),
        game.toughness(professor),
      );
      const manaSpent = game.manaSpentOnSpellBeingCast ?? spell.manaValue;
      if (manaSpent <= smaller) return;
      game.addCounters(professor, 1);
    },
    // "whenever one or more +1/+1 counters are put on this creature, draw a card" (its own counters and others')
    onCountersPutOnIt(game) {
      game.draw(1);
    },
  },
  {
    names: ['Whip of Erebos'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its activated ability (a creature back for a turn) is not modelled.
    givesOurCreaturesKeywords() {
      return ['lifelink'];
    },
  },
  {
    names: ['Rune-Scarred Demon'],
    onEnter(game) {
      game.doTutor(() => true, false);
    },
  },
  {
    names: ['Disciple of Bolas'],
    // which creature is the deck's choice (creatureToSacrificeFor)
    onEnter(game, permanent) {
      const sacrificed = game.creatureToSacrificeFor(permanent);
      if (!sacrificed) return;
      const power = game.power(sacrificed);
      game.sacrifice(sacrificed);
      game.gainLife(power);
      game.draw(power, permanent.card.name);
    },
  },
  {
    names: ['Sheoldred, Whispering One'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: each opponent's sacrifice at its upkeep is not modelled.
    onUpkeep(game) {
      const creature = game.bestCreatureInGraveyard();
      if (creature) game.reanimate(creature);
    },
  },
  {
    // whenever we draw a card, we gain 2 life; whenever an opponent draws a card, they lose 2 life
    names: ['Sheoldred, the Apocalypse'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: only each opponent's draw step is counted (at its upkeep), like Smothering
    // Tithe.
    onWeDrawCard(game) {
      game.gainLife(2);
    },
    onOpponentUpkeep(game, _permanent, slot) {
      game.opponentLosesLife(slot, 2);
    },
  },
  {
    names: ['Indulgent Tormentor'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the opponent always pays 3 life (the card: or sacrifices a creature, else we
    // draw a card).
    onUpkeep(game, permanent) {
      game.targetOpponentLosesLife(3, permanent.card.name);
    },
  },
  {
    names: ['Necron Deathmark'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the mill is not modelled.
    onEnter(game, permanent) {
      game.podSnipe(DESTROY_CREATURE, permanent.card.name);
    },
  },
  {
    names: ['Solemn Simulacrum'],
    onEnter(game) {
      fetchLand(game, 'basic', true);
    },
    onDies(game, permanent) {
      game.draw(1, permanent.card.name);
    },
  },
  {
    names: ['Simulacrum Shaper'],
    onEnter(game) {
      fetchLand(game, 'basic', true);
    },
    onDies(game, permanent) {
      game.draw(1, permanent.card.name);
    },
  },
  {
    names: ['Scion of Halaster'],
    // Our commander creatures have: the first draw each turn looks at the top two cards, one goes to the graveyard and
    // the other stays on top (then we draw it). Which one goes is the deck's choice (cardToPutInGraveyardWithScion:
    // a Doomsday pile keeps its order). With one card left it goes to the graveyard (and the draw finds nothing).
    beforeFirstDrawEachTurn(game) {
      if (
        !game.library.length ||
        !game.battlefield.some((permanent) =>
          game.isCommanderCreature(permanent),
        )
      )
        return;
      const [topCard, secondCard] = game.library;
      const binned =
        secondCard === undefined
          ? topCard
          : game.cardToPutInGraveyardWithScion([topCard, secondCard]);
      const kept = binned === topCard ? secondCard : topCard;
      game.takeTopCardsOfLibrary(2);
      if (kept) game.putCardsOnTopOfLibrary([kept]);
      game.toGraveyard(binned, true);
      game.say(`Scion: ${binned.name} -> graveyard`);
    },
  },
  {
    // Commander creatures we own: "whenever this creature becomes tapped, it and other creatures we control that share
    // a creature type with it each get +2/+0 and gain undying until end of turn". GameCore.becameTapped runs it for an
    // attack, a {T} cost, Springleaf Drum's cost (call game.becameTapped(creature) when a cost taps one) and mana.
    names: ['Haunted One'],
    onOurCommanderBecomesTapped(game, _background, commander) {
      for (const creature of game.creatures())
        if (
          creature === commander ||
          C.sharesCreatureType(creature.card, commander.card)
        ) {
          game.giveUntilEndOfTurn(creature, {
            power: 2,
            keywords: ['undying'],
          });
        }
      game.say(
        `Haunted One: ${commander.card.name}'s types get +2/+0 and undying`,
      );
    },
  },
  {
    names: ['Wood Elves'],
    onEnter(game) {
      fetchLand(game, 'forest', false);
    },
  },
  {
    names: ['Eternal Witness', 'Timeless Witness'],
    onEnter(game) {
      returnBestCardToHand(game);
    },
  },
  {
    // a sorcery (its back face is a land): "Return target card from your graveyard to your hand", as Eternal Witness
    names: ['Bala Ged Recovery'],
    resolve(game) {
      returnBestCardToHand(game);
    },
  },
  {
    names: ['Field of the Dead'],
    // whenever it or another land of ours enters (landfall runs for its own entry too): a 2/2 Zombie with seven or
    // more lands of different names
    onLandfall(game) {
      const landNames = new Set(
        game.landsOnBattlefield().map((land) => land.card.name),
      );
      if (landNames.size >= 7) game.createTokens(ZOMBIE);
    },
  },
  {
    names: [MASSACRE_WURM],
    onEnter(game) {
      // creatures your opponents control get -2/-2 until end of turn
      game.podShrinkCreatures(2, false, null, MASSACRE_WURM);
    },
    onOtherPlayersCreatureDies(game, _wurm, _dead, ownerSlot) {
      // a creature an opponent controls dies: that player loses 2 life
      game.opponentLosesLife(ownerSlot, 2);
      game.say(`${MASSACRE_WURM}: opponent ${ownerSlot + 1} loses 2`);
    },
  },
  {
    names: ['Mnemonic Wall', 'Archaeomancer'],
    onEnter(game) {
      returnBestCardToHand(game, (card) => card.isInstantOrSorcery);
    },
  },
  {
    // "When this creature enters, draw a card." (Baleful Strix draws in GameCore.enter)
    names: [
      'Wall of Omens',
      'Spirited Companion',
      'Helpful Hunter',
      'Elvish Visionary',
    ],
    onEnter(game, permanent) {
      game.draw(1, permanent.card.name);
    },
  },
  {
    names: [CORPSE_AUGUR],
    onDies(game, permanent) {
      corpseAugurDies(game, permanent);
    },
  },
  {
    names: ['Welcoming Vampire'],
    onAnotherOfOursEnters(game, vampire, entered) {
      // another creature with power 2 or less enters: draw a card (once each turn)
      if (!entered.card.isCreature || game.power(entered) > 2) return;
      if (vampire.useLimitedAbility(TRIGGER)) game.draw(1);
    },
  },
  {
    names: ['Baron Bertram Graywater'],
    activatedAbilities: [
      {
        name: 'draw',
        manaCost: '{1}{B}',
        canActivate: (game, baron, chosen) =>
          creatureOrArtifactToSacrifice(game, baron, chosen) !== null,
        resolve(game, baron, chosen) {
          game.sacrifice(creatureOrArtifactToSacrifice(game, baron, chosen)!);
          game.draw(1);
        },
      },
    ],
    onAnotherOfOursEnters(game, baron, entered) {
      // tokens enter: create a 1/1 lifelink Vampire (once each turn)
      if (!entered.token) return;
      if (baron.useLimitedAbility(TRIGGER)) game.createTokens(LIFELINK_VAMPIRE);
    },
  },
  {
    names: ['Haru-Onna'],
    onEnter(game) {
      game.draw(1);
    },
    onWeCastSpell: returnToHandOnSpiritOrArcaneCast,
  },
  {
    names: ['Kiri-Onna'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its "return target creature to its owner's hand" on entering isn't modelled
    // (a goldfish opponent has no creature; Aesi's Omniscience loop counts the bounces itself).
    onWeCastSpell: returnToHandOnSpiritOrArcaneCast,
  },
  {
    names: ['Gas Guzzler'],
    onEnter(_game, permanent) {
      permanent.tapped = true;
    },
  },
  {
    names: ['Forerunner of the Legion'],
    onEnter(game) {
      game.doTutor(
        (card) => C.hasCreatureType(card, 'Vampire') && card.land === null,
        true,
      );
    },
  },
  {
    names: ["Garruk's Packleader"],
    onAnotherOfOursEnters(game, _permanent, entered) {
      if (entered.card.isCreature && game.power(entered) >= 3)
        game.draw(1, "Garruk's Packleader");
    },
  },
  {
    names: ['Grim Servant'],
    onEnter(game) {
      // a card with mana value up to our devotion to black to hand; we lose 3 life
      const devotion = game.devotion('B');
      game.doTutor((card) => card.manaValue <= devotion, false);
      game.loseLife(3);
    },
  },
  {
    names: ['Fated Firepower'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the engine's "each opponent loses N" (drainEach) goes through damageOpponent,
    // so a life-loss drain gets the bonus too; damage to the opponents' permanents isn't counted.
    onEnter(game, permanent) {
      // enters with X fire counters
      if (game.xOfSpellBeingCast > 0)
        game.addOtherCounters(permanent, game.xOfSpellBeingCast);
    },
    // damage from our sources to an opponent: plus its fire counters
    extraDamageToAnOpponent(_game, permanent) {
      return permanent.otherCounters ?? 0;
    },
  },
  {
    names: ['Loyal Drake'],
    // lieutenant
    onBeginningOfCombat(game) {
      if (game.controlsCommander()) game.draw(1);
    },
  },
  {
    names: ['Woe Strider'],
    escape: { manaCost: '{3}{B}{B}', cardsToExile: 4, counters: 2 },
    onEnter(game) {
      game.createTokens(GOAT);
    },
    activatedAbilities: [
      {
        name: 'scry',
        canActivate: (game, strider, chosen) =>
          creatureToSacrifice(game, strider, chosen) !== null,
        resolve(game, strider, chosen) {
          game.sacrifice(creatureToSacrifice(game, strider, chosen)!);
          game.scry(1);
        },
      },
    ],
  },
  {
    names: ['Grave Titan'],
    onEnter(game) {
      game.createTokens(ZOMBIE, 2);
    },
    onAttacks(game) {
      game.createTokens(ZOMBIE, 2);
    },
  },
  {
    names: ['Shriekmaw'],
    evokeCost: '{1}{B}',
    onEnter(game) {
      game.podSnipe(SHRIEKMAW, 'Shriekmaw');
    },
  },
  {
    names: ['Burning-Rune Demon'],
    // up to two cards with different names: an opponent picks one for our hand (the one we value less), the other
    // goes to our graveyard
    onEnter(game, permanent) {
      game.searchLibrary(() => {
        const [kept, binned] = game.twoCardsForOpponentToChoose(permanent.card);
        for (const card of [kept, binned])
          if (card) game.takeCard(card, 'library');
        game.shuffle();
        if (kept) game.putCard(kept, 'hand');
        if (binned) game.toGraveyard(binned);
      });
    },
  },
  {
    names: ['Demonlord Belzenlok'],
    onEnter(game) {
      // the next nonland card goes to our hand, again while it costs 4 or more; 1 damage to us each
      for (let i = 0; i < 10 && game.library.length; i++) {
        const nonland = game.library.find((card) => card.land === null);
        if (!nonland) return;
        const exiled = game.takeTopCardsOfLibrary(
          game.library.indexOf(nonland),
        );
        game.putCards(exiled, 'exile');
        game.takeCard(nonland, 'library');
        game.putCard(nonland, 'hand');
        game.loseLife(1);
        if (nonland.manaValue < 4) return;
      }
    },
  },
  {
    names: ['Bloodgift Demon'],
    onUpkeep(game) {
      game.draw(1);
      game.loseLife(1);
    },
  },
  {
    names: ['Phyrexian Reclamation'],
    activatedAbilities: [
      {
        // {1}{B}, pay 2 life: a creature card from our graveyard to hand (bestCreatureInGraveyard)
        name: 'return a creature',
        manaCost: '{1}{B}',
        canActivate: (game) =>
          game.myLife >= 2 && game.bestCreatureInGraveyard() !== null,
        resolve(game) {
          returnBestCreatureCardToHand(game, 2);
        },
      },
    ],
  },
  {
    names: ['Graveshifter'],
    onEnter(game) {
      returnBestCreatureCardToHand(game);
    },
  },
  {
    names: ['Kardur, Doomscourge'],
    onEnter(game) {
      game.podGoadEachOpponentsCreatures();
    },
  },
  {
    names: ['Neyith of the Dire Hunt'],
    onOurCreaturesFightOrBecomeBlocked(game) {
      game.draw(1);
    },
    // at the beginning of our combat: {2}{R/G} to double a creature's power until end of turn; it must be blocked
    onBeginningOfCombat(game) {
      const creature = game.creatureToDoublePower();
      const isPaid =
        creature !== null && game.pay(Cost.parse('{2}{R/G}'), true);
      if (!creature || !isPaid) return;
      game.say(`  Neyith doubles ${creature.card.name}'s power`);
      game.giveUntilEndOfTurn(creature, {
        power: game.power(creature),
        keywords: ['must be blocked'],
      });
    },
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: its own "can't be countered" and the wards (pay 2 life) are not modelled
    names: ['Hexing Squelcher'],
    makesOurSpellsUncounterable: true,
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: its {5}{G}{G} ability (Elves become 5/5 Dinosaurs) is not modelled
    names: ['Allosaurus Shepherd'],
    makesOurGreenSpellsUncounterable: true,
  },
  {
    names: ['Samut, Tyrant of Naktamun'],
    givesOurInstantsAndSorceriesSplitSecond: true,
  },
  {
    names: ['Rhythm of the Wild'],
    makesOurCreatureSpellsUncounterable: true,
    asAnotherOfOursEnters(game, _permanent, entering) {
      // riot for our nontoken creatures: haste or a +1/+1 counter (the deck's choice)
      if (!entering.card.isCreature || entering.token) return;
      if (game.riotTakesHaste(entering)) entering.sick = false;
      else game.addCounters(entering, 1);
    },
  },
  {
    // whenever an opponent casts their first noncreature spell each turn: recruit (draw a card, then discard a card; a
    // nonland card discarded makes a 1/1 white Human Soldier)
    names: ['The Queen of Dale'],
    // (a goldfish opponent's spell only with the busy_opponents setting)
    onGoldfishOpponentCastsTwoSpells: recruitForTheQueen,
    onOpponentCasts(game, queen, spell, _caster, casterSlot) {
      if (isFirstNoncreatureSpellThisTurn(queen, spell, casterSlot))
        recruitForTheQueen(game, queen);
    },
  },
  {
    // whenever an opponent casts an instant or sorcery spell, a 1/2 green Spider with reach
    names: ['Arasta of the Endless Web'],
    onOpponentCasts(game, _permanent, spell) {
      if (spell.isInstantOrSorcery) game.createTokens(REACH_SPIDER);
    },
  },
  {
    names: ['Lurking Predators'],
    onOpponentCasts(game, _permanent, spell) {
      // reveal the top card: a creature enters, anything else may go to the bottom
      if (!game.library.length) return;
      const top = game.library[0];
      game.say(`${spell.name} was cast: Lurking Predators reveals`, top);
      if (top.isCreature) {
        game.takeCard(top, 'library');
        game.enter(top, 'library');
      } else if (game.putsRevealedCardOnBottom(top)) {
        game.takeCard(top, 'library');
        game.putCard(top, 'library'); // to the bottom
      }
    },
  },
  {
    names: ['Elemental Bond'],
    onAnotherOfOursEnters(game, _permanent, entered) {
      if (entered.card.isCreature && game.power(entered) >= 3) game.draw(1);
    },
  },
  {
    names: ['Guardian Project'],
    onAnotherOfOursEnters(game, _permanent, entered) {
      // a nontoken creature whose name no other creature of ours, nor a creature card in our graveyard, has
      if (!entered.card.isCreature || entered.token) return;
      const name = entered.card.name;
      const sameNameOut = game.battlefield.filter(
        (other) => other.card.name === name,
      ).length;
      if (
        sameNameOut === 1 &&
        !game.graveyard.some((card) => card.name === name)
      )
        game.draw(1);
    },
  },
  {
    names: ["Verdant Sun's Avatar"],
    onEnter(game, permanent) {
      game.gainLife(game.toughness(permanent));
    },
    onAnotherOfOursEnters(game, _permanent, entered) {
      if (entered.card.isCreature) game.gainLife(game.toughness(entered));
    },
  },
  {
    names: ['Colossal Majesty'],
    onUpkeep(game) {
      if (game.creatures().some((creature) => game.power(creature) >= 4))
        game.draw(1);
    },
  },
  {
    names: ['Land Tax'],
    onUpkeep(game) {
      if (game.opponentHasMoreLands())
        game.searchLibrary(() => {
          for (let i = 0; i < 3; i++) fetchLand(game, 'basic', false, true);
        });
    },
  },
  {
    names: ['Knight of the White Orchid'],
    onEnter(game) {
      if (game.opponentHasMoreLands()) fetchLand(game, 'plains', false);
    },
  },
  {
    names: ["Archaeomancer's Map"],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its land drop when an opponent's land enters is not modelled.
    onEnter(game) {
      game.searchLibrary(() => {
        fetchLand(game, 'plains', false, true);
        fetchLand(game, 'plains', false, true);
      });
    },
  },
  {
    names: ['Starfield Shepherd'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the choice is fixed (the deck does not make it): a basic Plains while we have
    // fewer than five lands, else a creature card with mana value 1 or less. Warp is not modelled.
    onEnter(game) {
      const isShortOfLands =
        game.landsOnBattlefield().length + game.countLandsHand() < 5;
      const creature = game.library.find(
        (card) => card.isCreature && card.manaValue <= 1,
      );
      if (!creature || isShortOfLands) {
        fetchLand(game, 'plains', false, true);
        return;
      }
      game.searchLibrary(() => {
        if (game.opponentTakesFoundCard(creature)) return;
        game.takeCard(creature, 'library');
        game.shuffle();
        game.putCard(creature, 'hand');
      });
      game.say('  search ->', creature);
    },
  },
  {
    names: ['Phyrexian Arena'],
    onUpkeep(game) {
      game.draw(1, 'Phyrexian Arena');
      game.loseLife(1);
    },
  },
  {
    names: ['The One Ring'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the protection from everything until our next turn (when cast) is not
    // modelled. Burden counters are otherCounters.
    onUpkeep(game, ring) {
      game.loseLife(ring.otherCounters ?? 0);
    },
    activatedAbilities: [
      {
        name: 'draw',
        tapsIt: true,
        resolve(game, ring) {
          ring.otherCounters = (ring.otherCounters ?? 0) + 1;
          game.draw(ring.otherCounters, 'The One Ring');
        },
      },
    ],
  },
];

/** Eternal Witness: the card in our graveyard we want most goes to our hand. */
export function returnBestCardToHand(
  game: GameCore,
  isAllowed: (card: CardDef) => boolean = () => true,
): void {
  const allowed = game.graveyard.filter(isAllowed);
  if (!allowed.length) return;
  const best = firstMax(allowed, (card) => game.returnToHandValue(card));
  game.takeCardIfThere(best, 'graveyard');
  game.putCard(best, 'hand');
}

/** Selvala: has this creature that just entered more power than each other creature, every player's? */
function hasGreatestPower(game: GameCore, entered: Permanent): boolean {
  const power = game.power(entered);
  return (
    power > game.greatestPowerAmongOtherPlayersCreatures() &&
    game
      .creatures()
      .every((other) => other === entered || game.power(other) < power)
  );
}
