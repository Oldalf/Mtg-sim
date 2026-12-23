/** What the Haunted One deck may do besides the shared candidates: the background, Entomb and the reanimation spells,
 *  Saw in Half on an undying Wizard, the Archaeomancer loop. */
import * as C from '../../../engine/cards/cards';
import { Candidate, Permanent } from '../../../engine/game/game-types';
import { THASSAS_ORACLE } from '../../../engine/game/oracle-combo-deck';
import { COMMANDER_SCORE } from '../shared/candidates';
import { GALE } from '../shared/cards';
import { beseechLineCandidates } from './beseech-line';
import {
  canStartArchaeomancerLoop,
  playArchaeomancerLoop,
} from './archaeomancer-loop';
import {
  BESEECH_THE_MIRROR,
  BRAIN_FREEZE,
  CULLING_THE_WEAK,
  ENTOMB,
  HAUNTED_ONE,
  REANIMATION_SPELLS,
  SAW_IN_HALF,
  SPARE_CREATURES,
  SPELLS_THAT_BRING_ORACLE_BACK,
  SPRINGLEAF_DRUM,
} from './card-names';
import type { GaleHauntedReanimatorGame } from './game';

/** Before any spell, a win included: the mana may pay for a counterspell behind it. */
const LAND_SCORE = 120;
const TUTOR_FOR_MISSING_PIECE_SCORE = 84;
const DIABOLIC_INTENT = 'Diabolic Intent';
const TUTORS_CAST_FOR_A_PIECE = [
  BESEECH_THE_MIRROR,
  'Personal Tutor',
  'Dark Petition',
  'Solve the Equation',
  "Lim-Dûl's Vault",
];
const LOOP_SCORE = 88;
const ENTOMB_FOR_REANIMATION_SCORE = 72;
const REANIMATION_SCORE = 66;
const SAW_ON_UNDYING_WIZARD_SCORE = 58;
const HAUNTED_ONE_SCORE = COMMANDER_SCORE - 5;
/** A reanimation target worth casting a spell for (reanimationValue). */
const WORTH_REANIMATING = 50;
/** Life we keep after Reanimate's payment. */
const LIFE_KEPT = 8;
/** The Wizards whose enter trigger Saw in Half on an undying one uses (best first). */
const UNDYING_SAW_TARGETS = [
  'Spellseeker',
  'Archaeomancer',
  'Scholar of the Ages',
  'Micromancer',
];

export function buildHauntedOneCandidates(
  game: GaleHauntedReanimatorGame,
): Candidate[] {
  return [
    ...landCandidates(game),
    ...tutorCandidates(game),
    ...hauntedOneCandidates(game),
    ...entombCandidates(game),
    ...reanimationCandidates(game),
    ...sawOnUndyingWizardCandidates(game),
    ...archaeomancerLoopCandidates(game),
    ...beseechLineCandidates(game),
  ];
}

// ================================================================ the land drop
/** A land drawn during the turn (the engine plays a land only as the main phase begins). */
function landCandidates(game: GaleHauntedReanimatorGame): Candidate[] {
  const holdsALand = game.hand.some((card) => card.land !== null);
  if (!holdsALand || game.landDropsUsed >= game.landDropsAllowed()) return [];
  return [
    {
      score: LAND_SCORE,
      cost: new C.Cost(),
      isInstantOrSorcery: false,
      action: () => {
        game.playLand();
        return true;
      },
    },
  ];
}

// ================================================================ tutors
/** The tutors the shared candidates do not treat as such, while a piece of the win is missing. Diabolic Intent takes a
 *  creature whose work is done, never Gale. */
function tutorCandidates(game: GaleHauntedReanimatorGame): Candidate[] {
  if (!game.oracleLinePiecesMissing().length) return [];
  const isCreatureToSpare = game
    .creatures()
    .some((creature) => SPARE_CREATURES.includes(creature.card.name));
  return game.hand
    .filter(
      (card) =>
        TUTORS_CAST_FOR_A_PIECE.includes(card.name) ||
        (card.name === DIABOLIC_INTENT && isCreatureToSpare),
    )
    .map((tutor) => ({
      score: TUTOR_FOR_MISSING_PIECE_SCORE,
      cost: game.effectiveCost(tutor),
      isInstantOrSorcery: true,
      action: () => game.castInstantOrSorcery(tutor),
    }));
}

// ================================================================ the background
/** Haunted One once Gale is out (the shared candidates cast Gale), when the turn or a counterspell allows it. */
function hauntedOneCandidates(game: GaleHauntedReanimatorGame): Candidate[] {
  if (!game.isGaleOut() || game.isOnBattlefield(HAUNTED_ONE)) return [];
  const isTime =
    game.turn >= (game.config.gale_earliest_turn as number) ||
    game.counterspellsWeCanCast().length > 0;
  const background = game.command.find((card) => card.name === HAUNTED_ONE);
  if (!isTime || !background) return [];
  return [
    {
      score: HAUNTED_ONE_SCORE,
      cost: game.commanderCost(background, game.effectiveCost(background)),
      isInstantOrSorcery: false,
      action: () => game.castPermanent(background, true),
    },
  ];
}

// ================================================================ Entomb and reanimation
const hasReanimationSpellInHand = (game: GaleHauntedReanimatorGame) =>
  game.hand.some((card) => SPELLS_THAT_BRING_ORACLE_BACK.includes(card.name));

/** The last spell that can bring a binned Thassa's Oracle back waits for the win. */
function isReanimationKeptForOracle(game: GaleHauntedReanimatorGame): boolean {
  const spellsHeld = game.hand.filter((card) =>
    SPELLS_THAT_BRING_ORACLE_BACK.includes(card.name),
  );
  const isOracleInGraveyard = game.graveyard.some(
    (card) => card.name === THASSAS_ORACLE,
  );
  return isOracleInGraveyard && !game.oracleInHand() && spellsHeld.length < 2;
}

/** Entomb while a reanimation spell waits in hand and nothing worth bringing back is in the graveyard yet. */
function entombCandidates(game: GaleHauntedReanimatorGame): Candidate[] {
  const entomb = game.hand.find((card) => card.name === ENTOMB);
  if (!entomb || !hasReanimationSpellInHand(game)) return [];
  const hasTarget = game.bestCreatureInGraveyard(
    (card) => game.reanimationValue(card) >= WORTH_REANIMATING,
  );
  const hasOracleReady = !!game.reanimateForOracle();
  if (hasTarget || hasOracleReady) return [];
  return [
    {
      score: ENTOMB_FOR_REANIMATION_SCORE,
      cost: game.effectiveCost(entomb),
      isInstantOrSorcery: true,
      action: () => game.castInstantOrSorcery(entomb),
    },
  ];
}

/** Reanimate, Animate Dead, Persist on the best creature in the graveyard when it is worth it (the Oracle win with
 *  Reanimate is the engine's combo line). */
function reanimationCandidates(game: GaleHauntedReanimatorGame): Candidate[] {
  const target = game.bestCreatureInGraveyard(
    (card) => game.reanimationValue(card) >= WORTH_REANIMATING,
  );
  if (!target || isReanimationKeptForOracle(game)) return [];
  const candidates: Candidate[] = [];
  for (const name of REANIMATION_SPELLS) {
    const spell = game.hand.find((card) => card.name === name);
    if (!spell || game.myLife <= target.manaValue + LIFE_KEPT) continue;
    candidates.push({
      score: REANIMATION_SCORE,
      cost: game.effectiveCost(spell),
      isInstantOrSorcery: spell.isInstantOrSorcery,
      action: () =>
        spell.isInstantOrSorcery
          ? game.castInstantOrSorcery(spell)
          : game.castPermanent(spell),
    });
  }
  return candidates;
}

// ================================================================ Haunted One's undying
/** Saw in Half on an undying Wizard: it returns once (+1/+1 counter) and each of the two token copies enters too.
 *  Gale is tapped first with Springleaf Drum when she is not tapped yet (Haunted One's trigger gives the undying). */
function sawOnUndyingWizardCandidates(
  game: GaleHauntedReanimatorGame,
): Candidate[] {
  const saw = game.hand.find((card) => card.name === SAW_IN_HALF);
  const gale = game.isOnBattlefieldAsCreature(GALE);
  const drum = game.battlefield.find(
    (permanent) => permanent.card.name === SPRINGLEAF_DRUM && !permanent.tapped,
  );
  if (!saw || !game.isOnBattlefield(HAUNTED_ONE)) return [];
  const wizard = UNDYING_SAW_TARGETS.map((name) =>
    game.isOnBattlefieldAsCreature(name),
  ).find((creature) => creature && creature.counters <= 0);
  if (!wizard) return [];
  const canTapGaleNow = !!gale && !gale.tapped && !!drum;
  if (!game.isUndyingNow(wizard) && !canTapGaleNow) return [];
  return [
    {
      score: SAW_ON_UNDYING_WIZARD_SCORE,
      cost: game.effectiveCost(saw),
      isInstantOrSorcery: true,
      isPaidInItsAction: true,
      action: () => {
        if (!game.isUndyingNow(wizard) && !tapGaleWithDrum(game, gale!, drum!))
          return false;
        return game.castInstantOrSorceryChoosing(saw, wizard);
      },
    },
  ];
}

/** Springleaf Drum's cost taps Gale (the trigger of Haunted One runs), and the Drum's mana waits in the pool. */
function tapGaleWithDrum(
  game: GaleHauntedReanimatorGame,
  gale: Permanent,
  drum: Permanent,
): boolean {
  drum.tapped = true;
  game.tapAsCost(gale);
  game.pool.B += 1;
  game.runBecameTappedTriggers();
  return true;
}

// ================================================================ the Archaeomancer loop
/** The loop and Brain Freeze, held in a pod like the Oracle win (shared/candidates.ts): from go_unprotected_turn on, or
 *  with a counterspell to back it. */
function archaeomancerLoopCandidates(
  game: GaleHauntedReanimatorGame,
): Candidate[] {
  if (!canStartArchaeomancerLoop(game)) return [];
  const saw = game.hand.find((card) => card.name === SAW_IN_HALF)!;
  const culling =
    game.hand.find((card) => card.name === CULLING_THE_WEAK) ??
    game.graveyard.find((card) => card.name === CULLING_THE_WEAK)!;
  const cost = game
    .effectiveCost(saw)
    .plus(game.effectiveCost(culling))
    .plus(C.get(BRAIN_FREEZE).cost);
  if (!game.canPay(cost, true)) return [];
  if (!game.isWinAllowedNow()) return [];
  return [
    {
      score: LOOP_SCORE,
      cost: game.effectiveCost(saw),
      isInstantOrSorcery: true,
      isPaidInItsAction: true,
      action: () => playArchaeomancerLoop(game),
    },
  ];
}
