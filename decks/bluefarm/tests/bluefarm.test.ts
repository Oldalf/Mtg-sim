/** Blue Farm's tests: one check per rule the deck writes or the engine wrote for it (npm run sim -- bluefarm --test). */
import * as C from '../../../engine/cards/cards';
import { creaturesDealtCombatDamageTriggers } from '../../../engine/card-rules/card-rules';
import { Permanent } from '../../../engine/game/game-types';
import { Rng } from '../../../engine/util/rng';
import { CFG } from '../config';
import { TYMNA } from '../cards';
import { BlueFarmGame } from '../game';

const repeatName = (cardName: string, count: number) =>
  new Array(count).fill(cardName) as string[];

function board(
  battlefieldNames: string[] = [],
  hand: string[] = [],
  lands = ['Volcanic Island', 'Underground Sea', 'Island', 'Island'],
  library = repeatName('Forest', 40),
): BlueFarmGame {
  const game = new BlueFarmGame([], library, new Rng(1), { ...CFG });
  game.startTurn();
  game.turn = 6;
  game.mayHaveStaticEffects = true;
  for (const cardName of [...lands, ...battlefieldNames]) {
    const card = C.get(cardName);
    const permanent = new Permanent(card, card.land);
    permanent.sick = false;
    game.putOntoBattlefield(permanent);
  }
  game.hand = hand.map((cardName) => C.get(cardName));
  return game;
}

export function runBlueFarmTests(): boolean {
  let allPassed = true;
  const check = (label: string, got: unknown, expect: unknown) => {
    const good = JSON.stringify(got) === JSON.stringify(expect);
    console.log(
      `${good ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expect)}`,
    );
    if (!good) allPassed = false;
  };

  // ---- Tymna the Weaver (engine/card-rules/attack-triggers.ts)
  {
    const game = board([TYMNA]);
    const tymna = game.findPermanent(TYMNA)!;
    game.dealCombatDamageToOpponent(0, 2);
    game.dealCombatDamageToOpponent(2, 1);
    game.dealCombatDamageToOpponent(2, 1);
    const handBefore = game.hand.length;
    creaturesDealtCombatDamageTriggers(game, [tymna]);
    creaturesDealtCombatDamageTriggers(game, [tymna]);
    check(
      'Tymna: two opponents dealt combat damage, pay 2 life and draw 2, once a turn',
      [game.hand.length - handBefore, game.myLife],
      [2, 38],
    );
  }
  {
    const game = board([TYMNA]);
    game.myLife = 10;
    game.dealCombatDamageToOpponent(0, 2);
    creaturesDealtCombatDamageTriggers(game, [game.findPermanent(TYMNA)!]);
    check('Tymna: no draw that would take our life below 10', game.myLife, 10);
  }

  // ---- the tutors (game.ts: tutorTarget)
  {
    // Breach line misses one piece, the Oracle line two: Brain Freeze
    const game = board(
      ['Underworld Breach'],
      ["Lion's Eye Diamond"],
      undefined,
      ["Thassa's Oracle", 'Demonic Consultation', 'Brain Freeze', 'Forest'],
    );
    check(
      'The tutor finds the closer line: Brain Freeze for the Breach loop',
      game.tutorTarget(() => true, false)?.name,
      'Brain Freeze',
    );
  }
  {
    // the Oracle line misses one piece, the Breach line three: Demonic Consultation
    const game = board([], ["Thassa's Oracle"], undefined, [
      'Demonic Consultation',
      'Underworld Breach',
      "Lion's Eye Diamond",
      'Brain Freeze',
    ]);
    check(
      "The tutor finds the closer line: Demonic Consultation for Thassa's Oracle",
      game.tutorTarget(() => true, false)?.name,
      'Demonic Consultation',
    );
  }
  {
    // a tie (two missing each): the Breach line, the primer's centrepiece
    const game = board([], ['Underworld Breach'], undefined, [
      "Thassa's Oracle",
      'Demonic Consultation',
      "Lion's Eye Diamond",
      'Brain Freeze',
    ]);
    check(
      'On a tie the tutor goes for the Breach line',
      game.tutorTarget(() => true, false)?.name,
      "Lion's Eye Diamond",
    );
  }

  // ---- the win (engine/game/oracle-combo-deck.ts)
  {
    const game = board([], ['Demonic Consultation', "Thassa's Oracle"]);
    game.develop();
    check(
      "The AI wins with Demonic Consultation and Thassa's Oracle",
      game.wonTheGameBy,
      'Oracle',
    );
  }
  return allPassed;
}
