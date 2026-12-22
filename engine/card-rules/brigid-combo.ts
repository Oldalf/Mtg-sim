/**
 * Brigid, Clachan's Heart and the cards of her combo (cEDH, step 13 C6, Brigid's deck): Brigid flips and taps for one
 * mana for each other creature; Staff of Domination, Umbral Mantle, Emiel's blink with Village Bell-Ringer or Hyrax
 * Tower Scout untap her; Walking Ballista pings the opponents out; Finale of Devastation fetches it.
 *
 * Emiel's blink is in untappers.ts. The rules here are what each card does once, and below them the loops: when the
 * untaps make endless mana (an untapper that costs less than Brigid's mana), and what piece would complete one. The
 * deck (decks/brigid/combo.ts) plays the loop: the Ballista, its tutors and the protection.
 */
import { Cost, makeToken, type CardDef } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import {
  attachedCreatureOf,
  equipAbility,
  isAttachedTo,
} from '../game/attachments';
import type { CardRules } from './card-rules';
import {
  ComboLine,
  ComboPiece,
  isThePiece,
  pieceOut,
} from '../game/combo-line';
import { putCardFromLibraryOntoBattlefield } from './tutors-onto-battlefield';
import { untapPermanents } from './untappers';

export const BRIGID = "Brigid, Clachan's Heart";
export const WALKING_BALLISTA = 'Walking Ballista';
export const BALLISTA_COUNTER_COST = '{4}';
export const KITHKIN = makeToken('Kithkin', 1, 1, 'green white');
export const STAFF_OF_DOMINATION = 'Staff of Domination';
export const UMBRAL_MANTLE = 'Umbral Mantle';
export const EMIEL = 'Emiel the Blessed';
export const VILLAGE_BELL_RINGER = 'Village Bell-Ringer';
export const HYRAX_TOWER_SCOUT = 'Hyrax Tower Scout';
export const SEEDCRADLE_WITCH = 'Seedcradle Witch';
/** The two cards that untap Brigid with a blink: Emiel blinks one of these. */
export const BLINKED_UNTAPPERS = [VILLAGE_BELL_RINGER, HYRAX_TOWER_SCOUT];

/** Finale of Devastation gives its +X/+X and haste only when X is at least this. */
const FINALE_BONUS_MINIMUM_X = 10;

/** Flipped Brigid's mana: one for each other creature we control (any of her two colours: counted as any colour). */
function manaOfFlippedBrigid(game: GameCore, brigid: Permanent): string | null {
  if (!brigid.transformed) return null;
  const otherCreatures = game.creatures().length - 1;
  return otherCreatures > 0 ? `A${otherCreatures}` : null;
}

/** The opponent a Walking Ballista counter is pinged at: the one with the least life left. */
function opponentToPing(game: GameCore): number | null {
  let weakest: number | null = null;
  for (let i = 0; i < game.life.length; i++)
    if (
      game.isOpponentAlive(i) &&
      (weakest === null || game.life[i] < game.life[weakest])
    )
      weakest = i;
  return weakest;
}

export const BRIGID_COMBO: CardRules[] = [
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: she never flips back ({W} at the first main phase), and her mana counts as
    // any colour. The {G} to flip is paid at the beginning of the first main phase, before anything is cast.
    names: [BRIGID],
    onEnter(game) {
      game.createTokens(KITHKIN);
    },
    onOurFirstMainPhase(game, brigid) {
      if (brigid.transformed || !game.pay(Cost.parse('{G}'))) return;
      brigid.transformed = true;
      game.say(brigid.card, "transforms: Brigid, Doun's Mind");
    },
    manaSourceKind: manaOfFlippedBrigid,
  },
  {
    // {X}{X}: the engine pays xOfSpellBeingCast generic, so a deck casts it with castPermanentWithX(card, 2 * X).
    names: [WALKING_BALLISTA],
    onEnter(game, ballista) {
      game.addCounters(ballista, Math.floor(game.xOfSpellBeingCast / 2));
    },
    activatedAbilities: [
      {
        name: 'add counter',
        manaCost: BALLISTA_COUNTER_COST,
        resolve(game, ballista) {
          game.addCounters(ballista, 1);
        },
      },
      {
        // remove a counter: 1 damage to the opponent with the least life (a 0/0 Ballista dies)
        name: 'ping',
        canActivate: (game, ballista) =>
          ballista.counters > 0 && opponentToPing(game) !== null,
        resolve(game, ballista) {
          const target = opponentToPing(game);
          if (target === null) return;
          ballista.counters -= 1;
          game.withCardDealingDamage(WALKING_BALLISTA, () => {
            game.damageOpponent(target, 1);
          });
          if (game.toughness(ballista) <= 0) game.dies(ballista);
        },
      },
    ],
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: {2},{T} gain 1 life and {4},{T} tap target creature are not modelled.
    names: [STAFF_OF_DOMINATION],
    activatedAbilities: [
      {
        name: 'untap itself',
        manaCost: '{1}',
        canActivate: (_game, staff) => staff.tapped,
        resolve(_game, staff) {
          staff.tapped = false;
        },
      },
      {
        name: 'untap creature',
        manaCost: '{3}',
        tapsIt: true,
        resolve(game, staff, chosen) {
          untapPermanents(
            game,
            staff,
            chosen,
            1,
            (permanent) => permanent.isCreature,
          );
        },
      },
      {
        name: 'draw',
        manaCost: '{5}',
        tapsIt: true,
        resolve(game) {
          game.draw(1);
        },
      },
    ],
  },
  {
    // Equip {0}; the equipped creature has "{3}, {Q}: +2/+2 until end of turn", which only a tapped creature can pay:
    // it is the Mantle's ability here, untapping the creature it is attached to.
    names: [UMBRAL_MANTLE],
    attachment: 'equipment',
    activatedAbilities: [
      equipAbility('{0}'),
      {
        name: 'untap equipped creature',
        manaCost: '{3}',
        canActivate(game, mantle) {
          return attachedCreatureOf(game, mantle)?.tapped === true;
        },
        resolve(game, mantle) {
          const creature = attachedCreatureOf(game, mantle);
          if (!creature) return;
          creature.tapped = false;
          game.giveUntilEndOfTurn(creature, { power: 2, toughness: 2 });
          game.say(mantle.card, `untaps ${creature.card.name}`);
        },
      },
    ],
  },
  {
    names: ['Village Bell-Ringer'],
    onEnter(game) {
      for (const permanent of game.battlefield)
        if (permanent.isCreature) permanent.tapped = false;
      game.say('Village Bell-Ringer untaps our creatures');
    },
  },
  {
    names: ['Hyrax Tower Scout'],
    onEnter(game, scout) {
      untapPermanents(game, scout, [], 1, (permanent) => permanent.isCreature);
    },
  },
  {
    // a creature card with mana value X or less from the library onto the battlefield (the graveyard half is not
    // modelled: a deck's Finale looks for Walking Ballista); X of 10 or more: our creatures get +X/+X and haste
    names: ['Finale of Devastation'],
    resolve(game, spell, { mode }) {
      const x = mode?.startsWith('x=') ? Number(mode.slice(2)) : 0;
      const fetched = putCardFromLibraryOntoBattlefield(
        game,
        (card) => card.isCreature && card.manaValue <= x,
        spell,
      );
      // (a Ballista enters with counters for the X it was cast with, not for Finale's)
      const ballista =
        fetched?.name === WALKING_BALLISTA &&
        game.findPermanent(WALKING_BALLISTA);
      if (ballista) ballista.counters = 0;
      if (x < FINALE_BONUS_MINIMUM_X) return;
      for (const creature of game.creatures())
        game.giveUntilEndOfTurn(creature, {
          power: x,
          toughness: x,
          keywords: ['haste'],
        });
      game.say(spell, `creatures get +${x}/+${x} and haste`);
    },
  },
];

// ================================================================ the endless mana loops
/** Ways to untap Brigid more than once: the pieces that must be on the battlefield and what one untap costs. The
 *  cheapest untap first (the one tried first, and wanted first by the tutors). */
export interface UntapLoop extends ComboLine {
  untapCost: number;
}

/** The creature Emiel blinks to untap Brigid as it enters. */
export const CREATURE_EMIEL_BLINKS: ComboPiece = {
  name: 'a creature Emiel blinks',
  isPiece: (card) => BLINKED_UNTAPPERS.includes(card.name),
};

export const UNTAP_LOOPS: UntapLoop[] = [
  { name: UMBRAL_MANTLE, pieces: [{ name: UMBRAL_MANTLE }], untapCost: 3 },
  {
    name: STAFF_OF_DOMINATION,
    pieces: [{ name: STAFF_OF_DOMINATION }],
    untapCost: 4,
  },
  {
    name: `${EMIEL} blinking a creature`,
    pieces: [{ name: EMIEL }, CREATURE_EMIEL_BLINKS],
    untapCost: 3,
  },
  {
    name: SEEDCRADLE_WITCH,
    pieces: [{ name: SEEDCRADLE_WITCH }],
    untapCost: 4,
  },
];

/** Flipped Brigid, if she can tap now (she has been ours since the start of the turn). */
export function brigidReadyToTap(game: GameCore): Permanent | null {
  const brigid = game.findPermanent(BRIGID);
  return brigid && brigid.transformed && !brigid.sick ? brigid : null;
}

/** The cards of the loop that are on the battlefield (one for each piece), or null when a piece is not out. */
function piecesOut(game: GameCore, loop: UntapLoop): string[] | null {
  const names: string[] = [];
  for (const piece of loop.pieces) {
    const permanent = pieceOut(game, piece);
    if (!permanent) return null;
    names.push(permanent.card.name);
  }
  return names;
}

/** The loop that makes endless mana now, or null: Brigid is ready, the loop's pieces are out, her mana beats the cost of
 *  one untap, and a tapped Brigid can be untapped once to start it. */
export function endlessManaLoop(game: GameCore): UntapLoop | null {
  const brigid = brigidReadyToTap(game);
  if (!brigid) return null;
  const otherCreatures = game.creatures().length - 1;
  return (
    UNTAP_LOOPS.find(
      (loop) =>
        otherCreatures > loop.untapCost &&
        piecesOut(game, loop) !== null &&
        isMantleOnBrigid(game, loop, brigid) &&
        (!brigid.tapped || game.canPay(new Cost(loop.untapCost), true)),
    ) ?? null
  );
}

/** The permanents the opponents may answer to stop the loop: Brigid and its pieces. */
export function loopPieceNames(game: GameCore): string[] {
  const loop = endlessManaLoop(game);
  return loop ? [BRIGID, ...(piecesOut(game, loop) ?? [])] : [];
}

/** Would the loop stand once this card from hand is out (Brigid ready, its pieces out with this one, enough other
 *  creatures)? Umbral Mantle's equip is {0}. */
export function completesLoop(game: GameCore, card: CardDef): boolean {
  const brigid = brigidReadyToTap(game);
  if (!brigid) return false;
  const otherCreatures =
    game.creatures().length - 1 + (card.isCreature ? 1 : 0);
  const isOut = (piece: ComboPiece) =>
    isThePiece(piece, card) || pieceOut(game, piece) !== undefined;
  return UNTAP_LOOPS.some(
    (loop) =>
      loop.pieces.some((piece) => isThePiece(piece, card)) &&
      loop.pieces.every(isOut) &&
      otherCreatures > loop.untapCost,
  );
}

/** Umbral Mantle untaps only the creature it is equipped to. */
function isMantleOnBrigid(
  game: GameCore,
  loop: UntapLoop,
  brigid: Permanent,
): boolean {
  const mantle = game.findPermanent(UMBRAL_MANTLE);
  return (
    loop.name !== UMBRAL_MANTLE || (!!mantle && isAttachedTo(brigid, mantle))
  );
}
