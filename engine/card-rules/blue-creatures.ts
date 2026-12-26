/**
 * Blue creatures of the cEDH Wizard decks: the tutors and recursion on enter (Spellseeker, Micromancer, Archaeomancer
 * is with Mnemonic Wall in permanents.ts, Scholar of the Ages), Snapcaster Mage's flashback, Ledger Shredder's connive
 * and Windrider Wizard's loot. Glen Elendra Archmage's counter ability is a board counter (answers.ts).
 */
import { hasCreatureType } from '../cards/cards';
import { itemsRemoved } from '../util/lists';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import type { CardRules } from './card-rules';
import { returnBestCardToHand } from './permanents';

/** Spellseeker finds an instant or sorcery with at most this mana value. */
const SPELLSEEKER_MOST_MANA_VALUE = 2;
/** Micromancer finds an instant or sorcery with exactly this mana value. */
const MICROMANCER_MANA_VALUE = 1;
/** Scholar of the Ages returns up to this many instant and sorcery cards. */
const SCHOLAR_CARDS_RETURNED = 2;

/** Connive (rule 701.50): draw a card, then discard a card; a nonland card discarded puts a +1/+1 counter on it. */
function connive(game: GameCore, conniver: Permanent): void {
  game.draw(1, conniver.card.name);
  const handBefore = game.hand.slice();
  game.discard(1, conniver.card.name);
  const [discarded] = itemsRemoved(handBefore, game.hand);
  if (discarded?.land === null && game.battlefield.includes(conniver))
    game.addCounters(conniver, 1);
}

/** "You may draw a card. If you do, discard a card." (Windrider Wizard, Baral). */
function loot(game: GameCore, sourceName: string): void {
  if (!game.library.length || !game.wantsToLootFor(sourceName)) return;
  game.draw(1, sourceName);
  game.discard(1, sourceName);
}

export const BLUE_CREATURES: CardRules[] = [
  {
    names: ['Spellseeker'],
    onEnter(game) {
      game.doTutor(
        (card) =>
          card.isInstantOrSorcery &&
          card.manaValue <= SPELLSEEKER_MOST_MANA_VALUE,
        false,
      );
    },
  },
  {
    names: ['Micromancer'],
    onEnter(game) {
      game.doTutor(
        (card) =>
          card.isInstantOrSorcery && card.manaValue === MICROMANCER_MANA_VALUE,
        false,
      );
    },
  },
  {
    names: ['Scholar of the Ages'],
    onEnter(game) {
      const returnCards = () => {
        for (let i = 0; i < SCHOLAR_CARDS_RETURNED; i++)
          returnBestCardToHand(game, (card) => card.isInstantOrSorcery);
      };
      // (the spell that brought her is in the graveyard before her trigger picks its targets: Persist returns itself)
      if (game.instantOrSorceryBeingCast)
        game.afterSpellResolves.push(returnCards);
      else returnCards();
    },
  },
  {
    // The card gains flashback until end of turn (cast with castWithGrantedFlashback, alternative-casts.ts).
    names: ['Snapcaster Mage'],
    onEnter(game) {
      const card = game.cardToGiveFlashback(
        game.graveyard.filter((inGraveyard) => inGraveyard.isInstantOrSorcery),
      );
      if (!card) return;
      game.cardsWithGrantedFlashback.push(card);
      game.say('Snapcaster Mage gives flashback to', card);
    },
  },
  {
    names: ['Ledger Shredder'],
    // "a player casts their second spell each turn": ours (the spells we cast this turn), each opponent's in a pod
    // (counted on the Shredder from when it entered) and a busy goldfish opponent's.
    onWeCastSpell(game, shredder) {
      if (game.spellNamesCastThisTurn().length === 2) connive(game, shredder);
    },
    onOpponentCasts(game, shredder, _spell, _caster, casterSlot) {
      const spellOfOpponent = `spell of opponent ${casterSlot}`;
      if (!shredder.useLimitedAbility(spellOfOpponent, 2)) return;
      if (shredder.timesUsedThisTurn(spellOfOpponent) === 2)
        connive(game, shredder);
    },
    onGoldfishOpponentCastsTwoSpells(game, shredder) {
      connive(game, shredder);
    },
  },
  {
    // Its cost reduction: card-facts.ts REDUCE_INSTANT_SORCERY_COST.
    names: ['Baral, Chief of Compliance'],
    onWeCounterSpell(game) {
      loot(game, 'Baral, Chief of Compliance');
    },
  },
  {
    names: ['Windrider Wizard'],
    onWeCastSpell(game, _wizard, spell) {
      if (!spell.isInstantOrSorcery && !hasCreatureType(spell, 'Wizard'))
        return;
      loot(game, 'Windrider Wizard');
    },
  },
];
