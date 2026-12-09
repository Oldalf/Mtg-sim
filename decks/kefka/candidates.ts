/** Everything Kefka's AI may do now, with a score each (higher first). */
import { COMBO_PIECES, HOLD, KEFKA, THASSAS_ORACLE, TUTORS } from './cards';
import type { KefkaGame } from './game';
import { CardDef, Cost } from '../../engine/cards/cards';
import { REANIMATION_SPELLS } from '../../engine/cards/card-facts';
import { Candidate } from '../../engine/game/game-types';
import { devotionToBlue } from '../../engine/card-rules/library-combo';
import { firstMin } from '../../engine/util/lists';

/** The combo and a win by Thassa's Oracle come before everything else. */
const COMBO_SCORE = 100;
/** A tutor while a piece of the combo is missing, and otherwise. */
const TUTOR_FOR_MISSING_PIECE_SCORE = 85;
const TUTOR_SCORE = 35;
const KEFKA_TRANSFORM_SCORE = 45;
/** Kefka, Ruler of Ruin draws a card for each life an opponent loses on our turn, and the draw is not optional: the
 *  transform waits for this many cards in the library. */
const LIBRARY_NEEDED_TO_TRANSFORM = 50;
/** Gamble discards a random card: with a piece of the combo in hand, only when the hand is this big. */
const HAND_SIZE_FOR_GAMBLE_WITH_A_PIECE = 5;

type AddCandidate = (
  score: number,
  cost: Cost,
  isInstantOrSorcery: boolean,
  action: () => boolean,
  rockCard?: CardDef,
) => void;

export function buildCandidates(game: KefkaGame, main2: boolean): Candidate[] {
  const candidates: Candidate[] = [];
  const add: AddCandidate = (score, cost, isInstantOrSorcery, action, rock) =>
    candidates.push({ score, cost, isInstantOrSorcery, action, rock });

  for (const commander of game.command.slice())
    add(
      95,
      game.commanderCost(commander, game.effectiveCost(commander)),
      false,
      () => game.castPerm(commander, true),
    );
  addComboCandidates(game, add);
  const seenNames = new Set<string>();
  for (const card of game.hand.slice()) {
    if (seenNames.has(card.name) || card.land !== null || HOLD.has(card.name))
      continue;
    seenNames.add(card.name);
    if (COMBO_PIECES.includes(card.name)) continue;
    addHandCardCandidate(game, card, add);
  }
  if (main2) addKefkaTransform(game, add);
  return candidates;
}

/** The combo: the spell that exiles the library, then Thassa's Oracle, with the mana for both. Thassa's Oracle alone
 *  when our devotion to blue (its own {U}{U} too) covers the library. */
function addComboCandidates(game: KefkaGame, add: AddCandidate): void {
  const oracle = game.oracleInHand();
  if (!oracle) return;
  const oracleCost = game.effectiveCost(oracle);
  const devotionWithOracle = devotionToBlue(game) + oracle.cost.blue;
  if (devotionWithOracle >= game.library.length)
    add(COMBO_SCORE, oracleCost, false, () => game.castPerm(oracle));
  const exiler = game.libraryExilerInHand();
  if (!exiler || !game.isSafeToGoForTheCombo()) return;
  add(COMBO_SCORE, game.effectiveCost(exiler).plus(oracleCost), true, () => {
    if (!game.castInstantOrSorcery(exiler)) return false;
    return game.castPerm(oracle);
  });
}

function addHandCardCandidate(
  game: KefkaGame,
  card: CardDef,
  add: AddCandidate,
): void {
  const cost = game.effectiveCost(card);
  const cast = () =>
    card.isInstantOrSorcery
      ? game.castInstantOrSorcery(card)
      : game.castPerm(card);
  if (TUTORS.includes(card.name)) {
    if (card.name === 'Diabolic Intent' && !hasCreatureToSacrifice(game))
      return;
    if (card.name === 'Gamble' && !isGambleSafe(game)) return;
    const isPieceMissing = !game.oracleInHand() || !game.libraryExilerInHand();
    add(
      isPieceMissing ? TUTOR_FOR_MISSING_PIECE_SCORE : TUTOR_SCORE,
      cost,
      true,
      cast,
    );
    return;
  }
  // reanimation: only with a creature card in the graveyard worth it
  if (REANIMATION_SPELLS[card.name]) {
    const best = game.bestCreatureInGraveyard();
    if (best)
      add(
        Math.min(90, game.battlefieldValue(best)),
        cost,
        card.isInstantOrSorcery,
        cast,
      );
    return;
  }
  if (card.isInstantOrSorcery) {
    add(30, cost, true, cast);
    return;
  }
  add(
    game.battlefieldValue(card),
    cost,
    false,
    cast,
    card.rock ? card : undefined,
  );
}

function isGambleSafe(game: KefkaGame): boolean {
  const hasPiece = game.oracleInHand() || game.libraryExilerInHand();
  return !hasPiece || game.hand.length >= HAND_SIZE_FOR_GAMBLE_WITH_A_PIECE;
}

/** Diabolic Intent sacrifices the creature we want least: not Kefka, and not a creature worth more than a tutor. */
function hasCreatureToSacrifice(game: KefkaGame): boolean {
  const creatures = game.creatures();
  if (!creatures.length) return false;
  const leastWanted = firstMin(creatures, (creature) =>
    game.battlefieldValue(creature.card),
  );
  return leastWanted.card.name !== KEFKA;
}

/** Second main phase, with eight mana spare: Kefka becomes Kefka, Ruler of Ruin. */
function addKefkaTransform(game: KefkaGame, add: AddCandidate): void {
  const kefka = game.findPermanent(KEFKA);
  if (!kefka || kefka.transformed) return;
  if (game.library.length < LIBRARY_NEEDED_TO_TRANSFORM) return;
  add(KEFKA_TRANSFORM_SCORE, Cost.parse('{8}'), false, () =>
    game.activateAbility(kefka, 'transform'),
  );
}
