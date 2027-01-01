import {
  AD_NAUSEAM,
  BRASS_BOUNTY,
  CODIE,
  DEMONIC_TUTOR,
  FINISHERS,
  MANA_GEYSER,
  HOLD,
  PROFANE_TUTOR,
  REITERATE,
  TEFERIS_PROTECTION,
  TRIGGER_SPELLS,
  LIM_DUL_VAULT,
  JESKAS_WILL,
} from './cards';
import { LAND_SEARCH } from '../../engine/cards/card-facts';
import { activateCodie } from './solver-actions';
import type { CodieGame } from './game';
import { CardDef, Cost } from '../../engine/cards/cards';
import { Candidate } from '../../engine/game/game-types';

/** Adds one thing the AI may do: its score, what it costs, whether it is an instant or sorcery, and how to do it. */
type AddCandidate = (
  score: number,
  cost: Cost,
  isInstantOrSorcery: boolean,
  action: () => boolean,
) => void;

/** Everything the AI may do now while it develops its mana and finds pieces, with a score each. */
export function buildCandidates(game: CodieGame, _main2: boolean): Candidate[] {
  const candidates: Candidate[] = [];
  const add: AddCandidate = (score, cost, isInstantOrSorcery, action) =>
    candidates.push({
      score,
      cost,
      isInstantOrSorcery: isInstantOrSorcery,
      action: action,
    });
  addCodieCandidates(game, add);
  addSpiritGuideCandidates(game, add);
  addVaultCandidate(game, add);
  for (const commander of game.command.slice())
    add(
      game.config.codie_early ? 95 : 45,
      game.commanderCost(commander, game.effectiveCost(commander)),
      false,
      () => game.castPermanent(commander, true),
    );
  const seenNames = new Set<string>();
  for (const card of game.hand.slice()) {
    if (seenNames.has(card.name) || card.land !== null) continue;
    seenNames.add(card.name);
    if (!HOLD.has(card.name)) addCardInHandCandidate(game, card, add);
  }
  return candidates;
}

/** The playable exile's cards (Jeska's Will's, this turn only) are played as the hand's cards are (their casts take
 *  them from the exile: GameCore.castInstantOrSorcery, castPermanent). Not its lands: lands are played at the start of the
 *  turn. */
export function buildPlayableExileCandidates(game: CodieGame): Candidate[] {
  const candidates: Candidate[] = [];
  const add: AddCandidate = (score, cost, isInstantOrSorcery, action) =>
    candidates.push({ score, cost, isInstantOrSorcery, action });
  const seenNames = new Set(game.hand.map((card) => card.name));
  for (const entry of game.entriesPlayableFromExile()) {
    const card = entry.card;
    if (seenNames.has(card.name) || card.land !== null) continue;
    seenNames.add(card.name);
    if (!HOLD.has(card.name) && game.exile.includes(card))
      addCardInHandCandidate(game, card, add);
  }
  return candidates;
}

/** Codie: {4}, T: WUBRG (net +1 mana, all five colours) and the next spell makes a free cheaper instant or sorcery. */
function addCodieCandidates(game: CodieGame, add: AddCandidate): void {
  const codie = game.findPermanent(CODIE);
  const triggerSpell = TRIGGER_SPELLS.map((name) => game.cardInHand(name)).find(
    (card) => card !== undefined,
  );
  const profaneTutorInLibrary = game.library.some(
    (card) => card.name === PROFANE_TUTOR,
  );
  if (codie && !codie.tapped && !codie.sick && game.config.codie_dev)
    add(
      triggerSpell && profaneTutorInLibrary && game.availableMana() >= 5
        ? 82
        : 58,
      new Cost(4),
      false,
      () => activateCodie(game),
    );
  // with Codie armed, a spell of mana value 1 makes the free Profane Tutor: any card
  if (game.codieArmed > 0 && profaneTutorInLibrary)
    for (const name of TRIGGER_SPELLS) {
      const card = game.cardInHand(name);
      if (card)
        add(92, game.effectiveCost(card), true, () =>
          game.castInstantOrSorcery(card),
        );
    }
}

/** Spirit Guides: exile one for mana when that lets us cast a spell we could not cast otherwise this turn. */
function addSpiritGuideCandidates(game: CodieGame, add: AddCandidate): void {
  if (!game.config.guides_dev) return;
  for (const guideName of ['Elvish Spirit Guide', 'Simian Spirit Guide']) {
    const guide = game.cardInHand(guideName);
    if (!guide) continue;
    const manaAvailable = game.availableMana();
    const unlocksSpell = game.hand.some(
      (card) =>
        card.land === null &&
        !HOLD.has(card.name) &&
        card !== guide &&
        (isLandRamp(card.name) ||
          card.name === 'Manamorphose' ||
          card.name === DEMONIC_TUTOR) &&
        card.manaValue === manaAvailable + 1,
    );
    if (unlocksSpell)
      add(72, new Cost(), false, () => game.activateFromHand(guide, 'mana'));
  }
}

/** Lim-Dul's Vault, when a cantrip in hand can use the stacked top and life and library allow it. */
function addVaultCandidate(game: CodieGame, add: AddCandidate): void {
  const vault = game.cardInHand(LIM_DUL_VAULT);
  const hasCantrip = game.hand.some((card) =>
    [
      'Brainstorm',
      'Stock Up',
      'Manamorphose',
      'Flow State',
      'Frantic Search',
    ].includes(card.name),
  );
  if (vault && hasCantrip && game.myLife >= 25 && game.library.length >= 30)
    add(64, game.effectiveCost(vault), true, () =>
      game.castInstantOrSorcery(vault),
    );
}

/** A spell that puts lands onto the battlefield (Sylvan Scrying, which finds one for the hand, is a card draw here). */
function isLandRamp(name: string): boolean {
  const search = LAND_SEARCH[name];
  return !!search && !search.toHand;
}

/** A hand with one of these is not thrown away for a new one. */
const COMBO_PIECES_AND_TUTORS = [
  REITERATE,
  JESKAS_WILL,
  MANA_GEYSER,
  BRASS_BOUNTY,
  DEMONIC_TUTOR,
  PROFANE_TUTOR,
  AD_NAUSEAM,
  TEFERIS_PROTECTION,
  LIM_DUL_VAULT,
  ...FINISHERS,
];

function addLandRampCandidate(
  game: CodieGame,
  card: CardDef,
  add: AddCandidate,
): void {
  const landsOnBattlefield = game.landsOnBattlefield().length;
  if (!game.library.some((candidate) => candidate.land !== null)) return;
  if (LAND_SEARCH[card.name].landsToSacrifice && landsOnBattlefield < 3) return;
  if (card.name === 'Hour of Promise' && landsOnBattlefield < 5) return;
  const score = game.developmentValue(card);
  add(
    landsOnBattlefield >= 9 ? score - 40 : score,
    game.effectiveCost(card),
    true,
    () => game.castInstantOrSorcery(card),
  );
}

/** One card in hand: land fetchers, cantrips, tutors and Windfall; the cards only the solver uses are skipped. */
function addCardInHandCandidate(
  game: CodieGame,
  card: CardDef,
  add: AddCandidate,
): void {
  const name = card.name;
  const cost = game.effectiveCost(card);
  const score = game.developmentValue(card);
  const cast = () => game.castInstantOrSorcery(card);
  if (isLandRamp(name)) {
    addLandRampCandidate(game, card, add);
    return;
  }
  switch (name) {
    case 'Splendid Reclamation':
      if (game.graveyard.filter((card) => card.land !== null).length >= 2)
        add(score, cost, true, cast);
      return;
    case 'Frantic Search':
      if (
        game.landsOnBattlefield().filter((permanent) => permanent.tapped)
          .length >= 3
      )
        add(score + 20, cost, true, cast);
      return;
    case 'Windfall': {
      // a mid-game mulligan: only when no combo piece or tutor is in hand (discarding a good hand is a loss)
      const hasComboPiece = game.hand.some((candidate) =>
        COMBO_PIECES_AND_TUTORS.includes(candidate.name),
      );
      if (!hasComboPiece || game.hand.length <= 2)
        add(score + 20, cost, true, cast);
      return;
    }
    case PROFANE_TUTOR:
      // suspend 2: a free tutor two turns later
      add(60, Cost.parse('{1}{B}'), false, () => game.suspend(card));
      return;
    case 'Valakut Awakening': {
      const unwanted = game.hand.filter(
        (candidate) =>
          candidate !== card &&
          !HOLD.has(candidate.name) &&
          (candidate.land !== null
            ? game.countLandsHand() > 2
            : game.developmentValue(candidate) < 45),
      );
      if (unwanted.length >= 2) add(score, cost, true, cast);
      return;
    }
    case AD_NAUSEAM:
      return; // cast at the end of the turn (endTurn)
    case 'Demonic Tutor':
    case 'Merchant Scroll':
      add(score, cost, false, cast);
      return;
    case 'Vampiric Tutor':
    case 'Personal Tutor':
      return; // the top of the library: needs a draw; only the solver uses them
    case 'Manamorphose':
    case 'Brainstorm':
    case 'Flow State':
    case 'Stock Up':
    case 'Growth Spiral':
    case 'Sylvan Scrying':
      add(score, cost, true, () =>
        game.castInstantOrSorcery(
          card,
          false,
          name === 'Manamorphose' ? manamorphoseCost(game) : null,
        ),
      );
      return;
  }
}

export function manamorphoseCost(game: CodieGame): Cost {
  return Cost.parse(game.canPay(Cost.parse('{1}{R}')) ? '{1}{R}' : '{1}{G}');
}
