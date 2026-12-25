/**
 * Which cards the cleanup keeps when Necropotence has filled the hand: the ones that win next turn. In order: the two
 * pieces, a tutor for each piece we don't hold, a land and fast mana until all of that can be paid, then counterspells.
 */
import { CardDef } from '../../../engine/cards/cards';
import {
  LIBRARY_EXILERS,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import { sortDesc } from '../../../engine/util/lists';
import type { GaleOracleAlgorithmGame } from './game';

const TAINTED_PACT = 'Tainted Pact';
/** Tutors that put the card into our hand, the cheapest first, with what they cost. */
const TUTORS_TO_HAND: Record<string, number> = {
  'Demonic Tutor': 2,
  'Grim Tutor': 3,
  Spellseeker: 3,
  'Muddle the Mixture': 3,
  Intuition: 3,
};
/** The mana a card adds the turn it is cast, its own cost taken off. */
const NET_MANA: Record<string, number> = {
  'Dark Ritual': 2,
  'Mana Vault': 2,
  'Lotus Petal': 1,
  'Mox Diamond': 1,
  'Chrome Mox': 1,
  'Sol Ring': 1,
  'Cabal Ritual': 1,
};
/** Thassa's Oracle and Demonic Consultation; Tainted Pact costs one more. */
const MANA_OF_THE_WIN = 3;
/** The counterspells that cost nothing on the turn we win come first. */
const COUNTERSPELLS_TO_KEEP = [
  'Pact of Negation',
  'Force of Will',
  'Mental Misstep',
  'Fierce Guardianship',
  'Swan Song',
  "An Offer You Can't Refuse",
];

export function cardsToKeep(
  game: GaleOracleAlgorithmGame,
  count: number,
): CardDef[] {
  const kept: CardDef[] = [];
  const isLeft = (card: CardDef) => !kept.includes(card);
  const keep = (card: CardDef | undefined): boolean => {
    if (card && kept.length < count) kept.push(card);
    return card !== undefined;
  };
  const keepFirstOf = (names: string[]): boolean =>
    keep(
      names
        .map((name) =>
          game.hand.find((card) => isLeft(card) && card.name === name),
        )
        .find((card) => card !== undefined),
    );

  for (const name of game.piecesToKeepFirst()) keepFirstOf([name]);
  const isOracleHeld = keepFirstOf([THASSAS_ORACLE]);
  const isExilerHeld = keepFirstOf(LIBRARY_EXILERS);
  const isPactTheExiler = kept.some((card) => card.name === TAINTED_PACT);
  let manaNeeded = MANA_OF_THE_WIN + (isPactTheExiler ? 1 : 0);
  for (const isHeld of [isOracleHeld, isExilerHeld])
    if (!isHeld && keepFirstOf(Object.keys(TUTORS_TO_HAND)))
      manaNeeded += TUTORS_TO_HAND[kept[kept.length - 1].name];

  const landsLeft = game.hand.filter((card) => card.land !== null);
  const untappedLandFirst = sortDesc(landsLeft, (land) =>
    game.entersTapped(land) ? 0 : 1,
  );
  let mana = game.manaSources() + (keep(untappedLandFirst[0]) ? 1 : 0);
  while (mana < manaNeeded && keepFirstOf(Object.keys(NET_MANA)))
    mana += NET_MANA[kept[kept.length - 1].name];

  while (keepFirstOf(COUNTERSPELLS_TO_KEEP) && kept.length < count);
  for (const card of sortDesc(game.hand.filter(isLeft), (other) =>
    game.discardValue(other),
  ))
    keep(card);
  return kept;
}
