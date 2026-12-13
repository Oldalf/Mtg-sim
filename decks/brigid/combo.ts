/**
 * Brigid's combo: endless mana, then Walking Ballista pings every opponent out. Like Sisay's loops it is shortcut,
 * not played round by round: flipped Brigid (on the battlefield since the start of our turn) taps for one mana for
 * each other creature; an untapper that costs less than that makes endless mana. The untappers (the primer, Pontus's
 * friend, 2026-12-09), each with the mana it takes to untap Brigid once:
 *
 *   Staff of Domination   {1} untaps the Staff, {3} untaps Brigid: 4, so 5 other creatures
 *   Umbral Mantle         equipped to her, {3}: 3, so 4 other creatures
 *   Emiel + a blinkable   {3} blinks Village Bell-Ringer or Hyrax Tower Scout, which untaps her as it enters: 3, so 4
 *   Seedcradle Witch      {2}{G}{W} untaps her (no {T}): 4, so 5 other creatures
 *
 * With endless mana the deck finds Walking Ballista (the Staff draws the library, Duskwatch Recruiter digs for
 * creatures, Emiel blinks a creature whose enter trigger finds it, Recruitment Officer digs, Archdruid's Charm finds
 * it, Finale of Devastation with X of 10 fetches it and keeps it alive with +X/+X, the tutors in hand find it)
 * and the Ballista's endless counters end the game. The mana itself is a pool filled up whenever the loop stands
 * (BrigidGame.candidates).
 */
import { Cost, type CardDef } from '../../engine/cards/cards';
import { Permanent } from '../../engine/game/game-types';
import {
  ARCHDRUIDS_CHARM,
  BLINKED_TUTORS,
  BLINKED_UNTAPPERS,
  BRIGID,
  DUSKWATCH_RECRUITER,
  EMIEL,
  FINALE_OF_DEVASTATION,
  FORMIDABLE_SPEAKER,
  LOCK_CREATURES,
  ORIMS_CHANT,
  RANGER_CAPTAIN_OF_EOS,
  RECRUITMENT_OFFICER,
  SEEDCRADLE_WITCH,
  SILENCE,
  STAFF_OF_DOMINATION,
  UMBRAL_MANTLE,
  VEIL_OF_SUMMER,
  WALKING_BALLISTA,
} from './cards';
import { isAttachedTo } from '../../engine/game/attachments';
import type { BrigidGame } from './game';

/** Ways to untap Brigid more than once: the pieces that must be on the battlefield and what one untap costs. */
export interface UntapLoop {
  name: string;
  /** Every card of these groups must be out: one of each group (Emiel and a blinkable creature). */
  pieceGroups: string[][];
  untapCost: number;
}

export const UNTAP_LOOPS: UntapLoop[] = [
  {
    name: STAFF_OF_DOMINATION,
    pieceGroups: [[STAFF_OF_DOMINATION]],
    untapCost: 4,
  },
  { name: UMBRAL_MANTLE, pieceGroups: [[UMBRAL_MANTLE]], untapCost: 3 },
  {
    name: `${EMIEL} blinking a creature`,
    pieceGroups: [[EMIEL], BLINKED_UNTAPPERS],
    untapCost: 3,
  },
  {
    name: SEEDCRADLE_WITCH,
    pieceGroups: [[SEEDCRADLE_WITCH]],
    untapCost: 4,
  },
];

/** Recruitment Officer's digs in one turn at most (four cards each: more than the library). */
const MOST_OFFICER_DIGS = 30;

/** The combo's candidate comes before everything else. */
export const COMBO_SCORE = 99;

/** The mana to put in the pool while the loop stands (more than any spell costs). */
export const ENDLESS_MANA = 60;

/** Flipped Brigid, if she can tap now (she has been ours since the start of the turn). */
export function brigidReadyToTap(game: BrigidGame): Permanent | null {
  const brigid = game.findPermanent(BRIGID);
  return brigid && brigid.transformed && !brigid.sick ? brigid : null;
}

/** The cards of the loop that are on the battlefield (one of each group), or null when a group has none out. */
function piecesOut(game: BrigidGame, loop: UntapLoop): string[] | null {
  const names: string[] = [];
  for (const group of loop.pieceGroups) {
    const name = group.find((candidate) => game.isOnBattlefield(candidate));
    if (!name) return null;
    names.push(name);
  }
  return names;
}

/** The loop that makes endless mana now, or null: Brigid is ready, the loop's pieces are out, her mana beats the cost of
 *  one untap, and a tapped Brigid can be untapped once to start it. */
export function endlessManaLoop(game: BrigidGame): UntapLoop | null {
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
export function loopPieceNames(game: BrigidGame): string[] {
  const loop = endlessManaLoop(game);
  return loop ? [BRIGID, ...(piecesOut(game, loop) ?? [])] : [];
}

/** The next thing the endless mana lets us do towards the win, or null when only the tutors in hand can help. Before
 *  any step, the protection is cast (the endless mana pays for it). */
export function nextComboStep(game: BrigidGame): (() => boolean) | null {
  const step = nextStepTowardsBallista(game);
  if (!step) return null;
  return castProtection(game) ?? step;
}

/** Would the loop stand once this card from hand is out (Brigid ready, its pieces out with this one, enough other
 *  creatures)? Umbral Mantle's equip is {0}. */
export function completesLoop(game: BrigidGame, card: CardDef): boolean {
  const brigid = brigidReadyToTap(game);
  if (!brigid) return false;
  const otherCreatures =
    game.creatures().length - 1 + (card.isCreature ? 1 : 0);
  const isOut = (name: string) =>
    name === card.name || game.isOnBattlefield(name);
  return UNTAP_LOOPS.some(
    (loop) =>
      loop.pieceGroups.some((group) => group.includes(card.name)) &&
      loop.pieceGroups.every((group) => group.some(isOut)) &&
      otherCreatures > loop.untapCost,
  );
}

/** The protection spell in hand to cast before the card that completes the loop (Silence, else Veil of Summer, else
 *  Orim's Chant), or undefined: the protection of a creature is cast for its own value. */
export function protectionSpellInHand(game: BrigidGame): CardDef | undefined {
  if (game.areOpponentsLockedOutOfSpells()) return undefined;
  for (const name of [SILENCE, VEIL_OF_SUMMER, ORIMS_CHANT]) {
    const spell = game.hand.find((card) => card.name === name);
    if (spell) return spell;
  }
  return undefined;
}

/** Would the loop still make endless mana with one other creature fewer (Ranger-Captain of Eos sacrificed)? */
function loopStandsWithOneCreatureFewer(game: BrigidGame): boolean {
  const loop = endlessManaLoop(game);
  return !!loop && game.creatures().length - 2 > loop.untapCost;
}

/** The protection still worth casting this turn (each is offered only while it adds something), or null. */
function castProtection(game: BrigidGame): (() => boolean) | null {
  if (game.areOpponentsLockedOutOfSpells()) return null;
  const inHand = (name: string) => game.hand.find((card) => card.name === name);
  for (const name of LOCK_CREATURES) {
    const creature = inHand(name);
    if (creature) return () => game.castPerm(creature);
  }
  const silence = inHand(SILENCE);
  if (silence) return () => game.castInstantOrSorcery(silence);
  if (game.areOpponentsLockedOutOfNoncreatureSpells()) return null;
  const captain = game.findPermanent(RANGER_CAPTAIN_OF_EOS);
  if (captain && loopStandsWithOneCreatureFewer(game))
    return () => game.activateAbility(captain, 'lock noncreature spells');
  const veil = inHand(VEIL_OF_SUMMER);
  if (veil && !game.areBlueAndBlackAnswersStopped())
    return () => game.castInstantOrSorcery(veil);
  const chant = inHand(ORIMS_CHANT);
  if (chant && !game.isOneOpponentLockedOutOfSpells())
    return () => game.castInstantOrSorcery(chant);
  return null;
}

/** The next step towards Walking Ballista's win, or null. */
function nextStepTowardsBallista(game: BrigidGame): (() => boolean) | null {
  const loop = endlessManaLoop(game);
  if (!loop) return null;
  const ballistaInHand = game.hand.find(
    (card) => card.name === WALKING_BALLISTA,
  );
  if (game.isOnBattlefield(WALKING_BALLISTA))
    return () => pingTheOpponentsOut(game, loop);
  if (ballistaInHand) return () => castBallista(game, ballistaInHand);
  const ballistaInLibrary = game.library.find(
    (card) => card.name === WALKING_BALLISTA,
  );
  if (!ballistaInLibrary) return null;
  if (loop.name === STAFF_OF_DOMINATION)
    return () =>
      findBallista(
        game,
        ballistaInLibrary,
        'Staff of Domination draws the library',
      );
  const duskwatch = game.findPermanent(DUSKWATCH_RECRUITER);
  if (duskwatch && !duskwatch.transformed)
    return () =>
      findBallista(game, ballistaInLibrary, 'Duskwatch Recruiter digs');
  const emiel = game.findPermanent(EMIEL);
  const tutorToBlink = emiel && blinkedTutorOut(game);
  if (emiel && tutorToBlink)
    return () => game.activateAbility(emiel, 'blink', [tutorToBlink]);
  const officer = game.findPermanent(RECRUITMENT_OFFICER);
  if (officer && game.officerDigsThisTurn() < MOST_OFFICER_DIGS)
    return () => {
      game.countOfficerDig();
      return game.activateAbility(officer, 'dig');
    };
  const charm = game.hand.find((card) => card.name === ARCHDRUIDS_CHARM);
  if (charm) return () => game.castInstantOrSorcery(charm);
  const finale = game.hand.find((card) => card.name === FINALE_OF_DEVASTATION);
  if (finale)
    return () => game.castInstantOrSorceryWithX(finale, FINALE_MINIMUM_X);
  return null;
}

/** A creature of ours whose enter trigger finds Walking Ballista (Formidable Speaker only with a card to discard). */
function blinkedTutorOut(game: BrigidGame): Permanent | null {
  for (const name of BLINKED_TUTORS) {
    if (name === FORMIDABLE_SPEAKER && !game.hand.length) continue;
    const tutor = game.findPermanent(name);
    if (tutor) return tutor;
  }
  return null;
}

/** Finale of Devastation's +X/+X (which keeps a Ballista with no counters alive) needs this X. */
export const FINALE_MINIMUM_X = 10;

/** The endless mana puts counters on Walking Ballista for {4} each and removes them all: every opponent loses the life
 *  it has left. */
function pingTheOpponentsOut(game: BrigidGame, loop: UntapLoop): boolean {
  game.sayHighlight(
    `endless mana (${loop.name} untaps Brigid): Walking Ballista pings everyone`,
  );
  game.podPre = [
    game.life.slice(),
    game.opponentLibrarySizes.slice(),
    game.poison.slice(),
  ];
  game.withCardDealingDamage(WALKING_BALLISTA, () => {
    for (let i = 0; i < game.life.length; i++)
      if (game.isOpponentAlive(i)) game.damageOpponent(i, game.life[i]);
  });
  game.wonWithCombo = true;
  return true;
}

/** Cast with one counter (the endless mana adds the rest). */
function castBallista(game: BrigidGame, ballista: CardDef): boolean {
  return game.castPermWithX(ballista, 2);
}

/** Walking Ballista from the library to hand, the library shuffled. */
function findBallista(
  game: BrigidGame,
  ballista: CardDef,
  how: string,
): boolean {
  game.say(`endless mana: ${how} and finds Walking Ballista`);
  game.takeCard(ballista, 'library');
  game.putCard(ballista, 'hand');
  game.shuffle();
  return true;
}

/** Umbral Mantle untaps only the creature it is equipped to. */
function isMantleOnBrigid(
  game: BrigidGame,
  loop: UntapLoop,
  brigid: Permanent,
): boolean {
  const mantle = game.findPermanent(UMBRAL_MANTLE);
  return (
    loop.name !== UMBRAL_MANTLE || (!!mantle && isAttachedTo(brigid, mantle))
  );
}
