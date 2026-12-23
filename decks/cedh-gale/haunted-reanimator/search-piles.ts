/** Which cards Intuition and Gifts Ungiven find: piles where whatever the opponent leaves us gives the missing piece. */
import { CardDef } from '../../../engine/cards/cards';
import {
  LIBRARY_EXILERS,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import { SPELLS_THAT_BRING_ORACLE_BACK } from './card-names';
import type { GaleHauntedReanimatorGame } from './game';

/** Each finds a piece by itself, the cheapest first. */
const TUTORS_FOR_ANY_CARD = [
  'Demonic Tutor',
  'Vampiric Tutor',
  'Diabolic Intent',
  'Grim Tutor',
  'Imperial Seal',
  'Beseech the Mirror',
];
/** They back a win on our own turn (Force of Negation is free only on another player's). */
const PROTECTION = [
  'Force of Will',
  'Pact of Negation',
  'Fierce Guardianship',
  'Swan Song',
  'Flusterstorm',
];

/** The cards the pile should hold, best first; the ones not in the library are skipped. */
function wantedForPile(game: GaleHauntedReanimatorGame): string[] {
  const missing = game.oracleLinePiecesMissing();
  const isOracleMissing = missing.includes(THASSAS_ORACLE);
  const isExilerMissing = missing.some((name) =>
    LIBRARY_EXILERS.includes(name),
  );
  // (two tutors, or one with the others left in the graveyard for Gale)
  if (isOracleMissing && isExilerMissing) return TUTORS_FOR_ANY_CARD;
  // (Oracle to hand, or a spell that brings her back from the graveyard)
  if (isOracleMissing)
    return [
      THASSAS_ORACLE,
      ...SPELLS_THAT_BRING_ORACLE_BACK,
      ...TUTORS_FOR_ANY_CARD,
    ];
  // (one exiler stays in the library for the tutor we are given)
  if (isExilerMissing) return [LIBRARY_EXILERS[0], ...TUTORS_FOR_ANY_CARD];
  return PROTECTION;
}

/** Takes up to `count` cards with different names out of the library for the pile. */
export function takePileFromLibrary(
  game: GaleHauntedReanimatorGame,
  count: number,
): CardDef[] {
  const searched: CardDef[] = [];
  const add = (card: CardDef) => {
    searched.push(card);
    game.takeCard(card, 'library');
  };
  for (const name of wantedForPile(game)) {
    if (searched.length >= count) break;
    const card = game.library.find((other) => other.name === name);
    if (card) add(card);
  }
  while (searched.length < count) {
    const names = searched.map((card) => card.name);
    const target = game.tutorTarget(
      (card) => !names.includes(card.name),
      false,
    );
    if (!target) break;
    add(target);
  }
  return searched;
}
