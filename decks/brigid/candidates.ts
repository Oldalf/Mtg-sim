/** Everything Brigid's AI may do now, with a score each (higher first). */
import {
  BRIGID,
  CROP_ROTATION,
  FINALE_OF_DEVASTATION,
  GAEAS_CRADLE,
  HOLD,
  UMBRAL_MANTLE,
  WALKING_BALLISTA,
} from './cards';
import { COMBO_SCORE, nextComboStep, protectionSpellInHand } from './combo';
import {
  completesLoop,
  endlessManaLoop,
} from '../../engine/card-rules/brigid-combo';
import type { BrigidGame } from './game';
import { CardDef, Cost, coloursOf } from '../../engine/cards/cards';
import { Candidate } from '../../engine/game/game-types';
import { isAttachedTo } from '../../engine/game/attachments';
import {
  abilityNamed,
  canActivateAbility,
} from '../../engine/game/activated-abilities';
import { UNTAP_BY_RETURNING } from '../../engine/card-rules/untappers';
import {
  INVASION_OF_IKORIA,
  isNonHuman,
} from '../../engine/card-rules/library-digs';

/** Adds one thing the AI may do: its score, what it costs, whether it is an instant or sorcery, and how to do it. */
type AddCandidate = (
  score: number,
  cost: Cost,
  isInstantOrSorcery: boolean,
  action: () => boolean,
  rockCard?: CardDef,
) => void;

/** Searches with X that put a creature onto the battlefield, and whether they find green ones only. */
const X_SEARCHES: Record<
  string,
  { isGreenOnly: boolean; score: number; isPermanent?: boolean }
> = {
  "Green Sun's Zenith": { isGreenOnly: true, score: 72 },
  "Nature's Rhythm": { isGreenOnly: false, score: 72 },
  'Chord of Calling': { isGreenOnly: false, score: 72 },
  // a battle (a permanent spell) that finds a non-Human creature
  [INVASION_OF_IKORIA]: { isGreenOnly: false, score: 72, isPermanent: true },
};
const TUTOR_SCORE = 70;
/** Tutors for a card we want now; the others wait (a cast tutor with nothing to find is a wasted card). */
const TUTORS = new Set([
  "Eladamri's Call",
  'Worldly Tutor',
  'Enlightened Tutor',
  "Summoner's Pact",
  'Eldritch Evolution',
]);
/** Untapping Brigid for a card we could not pay for: just below the combo and the Mantle's equip. */
const UNTAP_BRIGID_SCORE = 97;
/** Summoner's Pact is cast once we can pay its {2}{G}{G} at the next upkeep with mana to spare. */
const MANA_SOURCES_FOR_PACT = 5;
/** Crop Rotation finds Gaea's Cradle once this many creatures are out. */
const CREATURES_FOR_CRADLE = 3;

export function buildCandidates(
  game: BrigidGame,
  _main2: boolean,
): Candidate[] {
  const candidates: Candidate[] = [];
  const add: AddCandidate = (score, cost, isInstantOrSorcery, action, rock) =>
    candidates.push({ score, cost, isInstantOrSorcery, action, rock });

  for (const commander of game.command.slice())
    add(
      95,
      game.commanderCost(commander, game.effectiveCost(commander)),
      false,
      () => game.castPermanent(commander, true),
    );
  addComboStep(game, add);
  addEquipMantle(game, add);
  const seenNames = new Set<string>();
  for (const card of game.hand.slice()) {
    if (seenNames.has(card.name) || card.land !== null || HOLD.has(card.name))
      continue;
    seenNames.add(card.name);
    addHandCardCandidate(game, card, add);
  }
  addUntapBrigid(game, candidates, add);
  return candidates;
}

/** The combo (combo.ts), first of all: a free action. The planner's look-ahead games skip it. */
function addComboStep(game: BrigidGame, add: AddCandidate): void {
  if (game.inRollout) return;
  const step = nextComboStep(game);
  if (step) add(COMBO_SCORE, new Cost(), false, step);
}

/** The once-a-turn untappers (Quirion Ranger, Scryb Ranger, Wirewood Symbiote): untap a tapped, flipped Brigid when
 *  her mana (a {G} or {W} for each other creature, one fewer if the untapper returns a creature) lets us cast a
 *  candidate we can't pay for now. Checked once the other candidates are in. */
function addUntapBrigid(
  game: BrigidGame,
  candidates: Candidate[],
  add: AddCandidate,
): void {
  const brigid = game.findPermanent(BRIGID);
  if (!brigid?.transformed || !brigid.tapped) return;
  const untapper = game.battlefield.find((permanent) => {
    const ability = abilityNamed(permanent, UNTAP_BY_RETURNING);
    return !!ability && canActivateAbility(game, permanent, ability, [brigid]);
  });
  if (!untapper) return;
  const returnsACreature = untapper.card.name === 'Wirewood Symbiote';
  const brigidMana = game.creatures().length - 1 - (returnsACreature ? 1 : 0);
  const unaffordable = candidates.filter(
    (candidate) =>
      candidate.score > 0 &&
      !game.canPay(candidate.cost, candidate.isInstantOrSorcery),
  );
  const isAffordableWithBrigid = (candidate: Candidate) => {
    // her mana is all {G} or all {W} per tap; try each split of it
    for (let white = 0; white <= brigidMana; white++) {
      const snapshot = game.takeSnapshot();
      game.pool.G += brigidMana - white;
      game.pool.W += white;
      const isAffordable = game.canPay(
        candidate.cost,
        candidate.isInstantOrSorcery,
      );
      game.restore(snapshot);
      if (isAffordable) return true;
    }
    return false;
  };
  if (brigidMana > 0 && unaffordable.some(isAffordableWithBrigid))
    add(UNTAP_BRIGID_SCORE, new Cost(), false, () =>
      game.activateAbility(untapper, UNTAP_BY_RETURNING, [brigid]),
    );
}

/** Equip {0}: Umbral Mantle goes onto Brigid. */
function addEquipMantle(game: BrigidGame, add: AddCandidate): void {
  const mantle = game.findPermanent(UMBRAL_MANTLE);
  const brigid = game.creatureToEquip();
  if (!mantle || !brigid || isAttachedTo(brigid, mantle)) return;
  add(98, new Cost(), false, () => game.activateAbility(mantle, 'equip'));
}

function addHandCardCandidate(
  game: BrigidGame,
  card: CardDef,
  add: AddCandidate,
): void {
  // the turn we go off: the protection first, if we can pay for both (the pieces cast now can't be countered)
  const isCompletingTheLoop = completesLoop(game, card);
  const protectionInHand = isCompletingTheLoop
    ? protectionSpellInHand(game)
    : undefined;
  const protection =
    protectionInHand &&
    game.canPay(
      game.effectiveCost(card).plus(game.effectiveCost(protectionInHand)),
      card.isInstantOrSorcery,
    )
      ? protectionInHand
      : undefined;
  const cast = () => {
    if (protection) game.castInstantOrSorcery(protection);
    const castCard = () =>
      card.isInstantOrSorcery
        ? game.castInstantOrSorcery(card)
        : game.castPermanent(card);
    // the piece that completes the loop is the moment a table counters the win
    return isCompletingTheLoop
      ? game.castAsTheStartOfOurWin(castCard)
      : castCard();
  };
  const cost = protection
    ? game.effectiveCost(card).plus(game.effectiveCost(protection))
    : game.effectiveCost(card);
  if (card.name === FINALE_OF_DEVASTATION) {
    addFinaleForMissingPiece(game, card, add);
    return;
  }
  if (card.name in X_SEARCHES) {
    addXSearch(game, card, add);
    return;
  }
  if (card.name === CROP_ROTATION) {
    const isCradleWorthIt =
      game.creatures().length >= CREATURES_FOR_CRADLE &&
      game.library.some((candidate) => candidate.name === GAEAS_CRADLE);
    if (isCradleWorthIt) add(74, cost, true, cast);
    return;
  }
  if (card.name === "Summoner's Pact") {
    if (game.manaSources() >= MANA_SOURCES_FOR_PACT)
      add(TUTOR_SCORE - 6, cost, true, cast);
    return;
  }
  if (TUTORS.has(card.name)) {
    add(TUTOR_SCORE, cost, true, cast);
    return;
  }
  if (card.isInstantOrSorcery) add(30, cost, true, cast);
  else
    add(
      game.battlefieldValue(card),
      cost,
      false,
      cast,
      card.rock ? card : undefined,
    );
}

/** Green Sun's Zenith, Nature's Rhythm, Chord of Calling: X is the mana value of the creature we want, among those
 *  we can pay for. */
function addXSearch(game: BrigidGame, card: CardDef, add: AddCandidate): void {
  const { isGreenOnly, score, isPermanent } = X_SEARCHES[card.name];
  const cost = game.effectiveCost(card);
  const largestX = largestPayableX(game, cost);
  const canFind = (candidate: CardDef) =>
    candidate.isCreature &&
    (!isPermanent || isNonHuman(candidate)) &&
    candidate.manaValue > 0 &&
    (!isGreenOnly || coloursOf(candidate).includes('G'));
  // a missing piece it could find for more mana: wait for that mana rather than fetch something smaller now
  const missingPiece = endlessManaLoop(game)
    ? null
    : game.wantedPiece(
        game.library.filter(
          (candidate) =>
            canFind(candidate) && candidate.name !== WALKING_BALLISTA,
        ),
      );
  if (missingPiece && missingPiece.manaValue > largestX) return;
  const findable = game.library.filter(
    (candidate) => canFind(candidate) && candidate.manaValue <= largestX,
  );
  if (!findable.length) return;
  const target = game.cardToPutOntoBattlefieldFromLibrary(findable, card);
  const x = target.manaValue;
  add(score, cost.withGeneric(cost.generic + x), !isPermanent, () =>
    isPermanent
      ? game.castPermanentWithX(card, x)
      : game.castInstantOrSorceryWithX(card, x),
  );
}

/** Finale of Devastation before the loop stands: X is the mana value of a missing creature piece (Emiel, Village
 *  Bell-Ringer, Hyrax Tower Scout), only when one is findable (else it waits for the combo: the Ballista at X of 10,
 *  combo.ts). */
function addFinaleForMissingPiece(
  game: BrigidGame,
  card: CardDef,
  add: AddCandidate,
): void {
  if (endlessManaLoop(game)) return;
  const cost = game.effectiveCost(card);
  const largestX = largestPayableX(game, cost);
  const piece = game.wantedPiece(
    game.library.filter(
      (candidate) =>
        candidate.isCreature &&
        candidate.name !== WALKING_BALLISTA &&
        candidate.manaValue <= largestX,
    ),
  );
  if (!piece) return;
  const x = piece.manaValue;
  add(TUTOR_SCORE, cost.withGeneric(cost.generic + x), true, () =>
    game.castInstantOrSorceryWithX(card, x),
  );
}

/** The largest X we can pay on top of this cost. */
function largestPayableX(game: BrigidGame, cost: Cost): number {
  let x = 0;
  while (x < 20 && game.canPay(cost.withGeneric(cost.generic + x + 1), true))
    x++;
  return x;
}
