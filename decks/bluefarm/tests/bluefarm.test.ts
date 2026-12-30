/** Blue Farm's tests: one check per rule the deck writes or the engine wrote for it (npm run sim -- bluefarm --test). */
import * as C from '../../../engine/cards/cards';
import { creaturesDealtCombatDamageTriggers } from '../../../engine/card-rules/card-rules';
import { playGoldfishCombat } from '../../../engine/game/goldfish-combat';
import {
  playOpponentsEndStep,
  playOurEndStep,
} from '../../../engine/game/instant-speed';
import { Permanent } from '../../../engine/game/game-types';
import { stubTable } from '../../../engine/pod/stub-table';
import { Rng } from '../../../engine/util/rng';
import { CFG } from '../config';
import { KRAUM, TUTORS, TYMNA } from '../cards';
import { BlueFarmGame } from '../game';
import { playIntuitionLineMove } from '../intuition-line';
import { castIntuitionFor } from '../intuition-piles';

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

/** A stub pod table: this game is the real game of a pod, the win is allowed, and every other call of the table does
 *  nothing (calls are given by name to override). */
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

  {
    // goldfish combat with Tymna out: each attacker hits another opponent, so Tymna draws 2
    const game = board([TYMNA, "Kraum, Ludevic's Opus"]);
    const handBefore = game.hand.length;
    playGoldfishCombat(game);
    check(
      'Tymna: goldfish attackers are spread over the opponents (Kraum 4, Tymna 2), Tymna draws 2',
      [game.life, game.hand.length - handBefore],
      [[36, 38, 40], 2],
    );
  }

  {
    // a pod with Tymna out: the second attacker goes at another opponent where it connects, so Tymna draws 2
    const game = board([TYMNA, "Kraum, Ludevic's Opus"]);
    const slotsAttacked: number[] = [];
    game.arena = stubTable({
      board: () => [],
      prefer: () => 0,
      forbiddenAttackSlots: () => [],
      goaderSlots: () => [],
      fight: (
        _game: unknown,
        slot: number,
        fighters: { power: number }[],
        isReal: boolean,
      ) => {
        if (isReal) slotsAttacked.push(slot);
        return {
          rows: fighters.map((fighter) => ({
            attacker: fighter,
            blocker: null,
            attackerDies: false,
          })),
          damage: fighters.reduce((total, fighter) => total + fighter.power, 0),
          kills: false,
        };
      },
    });
    const handBefore = game.hand.length;
    playGoldfishCombat(game);
    check(
      'Tymna in a pod: the attackers go at two opponents, Tymna draws 2',
      [new Set(slotsAttacked).size, game.hand.length - handBefore],
      [2, 2],
    );
  }

  {
    // Ad Nauseam with 5 mana (7 needed in the main phase): held, then cast at the end of the opponents' turns
    const sixLands = [
      'Underground Sea',
      'Underground Sea',
      'Island',
      'Island',
      'Island',
      'Island',
    ];
    const game = board([], ['Ad Nauseam', 'Arcane Signet'], sixLands);
    game.develop();
    const heldInHand = game.hand.map((card) => card.name).sort();
    playOpponentsEndStep(game);
    check(
      "Ad Nauseam with 6 mana: Arcane Signet is not cast (it would leave 4), Ad Nauseam is cast at the end of the opponents' turns",
      [heldInHand, game.hand.some((card) => card.name === 'Ad Nauseam')],
      [['Ad Nauseam', 'Arcane Signet'], false],
    );
  }

  {
    // three lands and Dark Ritual pay for Ad Nauseam at the end of the opponents' turns: the lands stay untapped
    const threeLands = ['Underground Sea', 'Underground Sea', 'Island'];
    const hand = ['Ad Nauseam', 'Dark Ritual', 'Arcane Signet'];
    const game = board([], hand, threeLands);
    game.develop();
    const cardsHeld = game.hand.length;
    playOpponentsEndStep(game);
    check(
      "Ad Nauseam with 3 lands and Dark Ritual: held on our turn, cast at the end of the opponents' turns",
      [cardsHeld, game.graveyard.map((card) => card.name).sort()],
      [3, ['Ad Nauseam', 'Dark Ritual']],
    );
  }

  {
    // Kefka makes us discard: a counterspell goes before Ad Nauseam, Ad Nauseam before a combo piece
    const game = board();
    const valueOf = (name: string) => game.discardValue(C.get(name));
    check(
      'Discards: a counterspell before Ad Nauseam, Ad Nauseam before a combo piece',
      [
        valueOf('Red Elemental Blast') < valueOf('Ad Nauseam'),
        valueOf('Ad Nauseam') < valueOf("Thassa's Oracle"),
      ],
      [true, true],
    );
  }

  {
    // Vampiric Tutor in the upkeep finds the card that wins this turn; without the mana for the win it waits
    const playUpkeep = (lands: string[]) => {
      const game = board(
        [],
        ['Vampiric Tutor', 'Demonic Consultation'],
        lands,
        [...repeatName('Forest', 40), "Thassa's Oracle"],
      );
      game.upkeep();
      return game.library[0].name;
    };
    const fourLands = [
      'Underground Sea',
      'Underground Sea',
      'Underground Sea',
      'Underground Sea',
    ];
    check(
      "Upkeep: Vampiric Tutor puts Thassa's Oracle on top when the win can be paid for this turn, else it is held",
      [playUpkeep(fourLands), playUpkeep(fourLands.slice(1))],
      ["Thassa's Oracle", 'Forest'],
    );
  }

  {
    // Necropotence's end-step win: its cards come in our end step, then Borne Upon a Wind, Thassa's Oracle and
    // Demonic Consultation in that end step
    const game = board(
      ['Necropotence'],
      ['Borne Upon a Wind'],
      ['Underground Sea', 'Underground Sea', 'Island', 'Island', 'Island'],
      [
        'Forest',
        "Thassa's Oracle",
        'Demonic Consultation',
        ...repeatName('Forest', 37),
      ],
    );
    game.enterStep('end');
    game.endTurn();
    check(
      "Necropotence's cards, then Borne Upon a Wind, Thassa's Oracle and Demonic Consultation win in our end step",
      [game.hasWonInOurEndStep, game.wonTheGameBy],
      [true, 'Oracle'],
    );
  }

  {
    // the same end-step win in a pod: answered as a main-phase win is (here the exiler is countered)
    const game = board(
      ['Necropotence'],
      ['Borne Upon a Wind'],
      ['Underground Sea', 'Underground Sea', 'Island', 'Island', 'Island'],
      [
        'Forest',
        "Thassa's Oracle",
        'Demonic Consultation',
        ...repeatName('Forest', 37),
      ],
    );
    const spellsAnswered: string[] = [];
    game.arena = stubTable({
      answerWin: (winner: BlueFarmGame) => {
        const spell = winner.winAttempt()!.spells[0];
        spellsAnswered.push(spell);
        winner.podLose(spell, 'countered');
        winner.podWinStopped();
        return true;
      },
    });
    game.enterStep('end');
    game.endTurn();
    check(
      'A pod: the end-step win is answered (Demonic Consultation countered): no win, Oracle stays, a hand of 7',
      [
        spellsAnswered,
        game.hasWonInOurEndStep,
        game.isOnBattlefield("Thassa's Oracle"),
        game.hand.length,
      ],
      [['Demonic Consultation'], false, true, 7],
    );
  }

  {
    const game = board(['Swamp'], ["Thassa's Oracle"], undefined);
    check(
      'An Intuition line whose Intuition was discarded (Gamble) stops',
      playIntuitionLineMove(game, {
        kind: 'own move',
        card: 'Intuition',
        target: 'Demonic Tutor',
        pile: ['Demonic Consultation', 'Tainted Pact', 'Demonic Tutor'],
      }),
      false,
    );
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
  {
    // seed 2, turn 7: Rite of Flame's red pays Breach, Sea and Confluence pay Brain Freeze, then the loop
    const game = board(
      [],
      [
        'Underworld Breach',
        'Brain Freeze',
        'Rite of Flame',
        'Demonic Consultation',
        'Force of Will',
      ],
      ['Underground Sea', 'Mana Confluence', 'Mox Diamond'],
      repeatName('Forest', 50),
    );
    game.graveyard = [
      "Lion's Eye Diamond",
      "Thassa's Oracle",
      'Intuition',
      'Enlightened Tutor',
    ].map((cardName) => C.get(cardName));
    game.develop();
    check(
      'The Breach loop casts Rite of Flame first and wins with an escaped Oracle',
      [game.wonTheGameBy, game.oracleCameBy],
      ['Oracle', 'escape'],
    );
  }
  // ---- winning lines of several steps (win-line.ts, beseech.ts)
  const comboLibrary = [
    "Thassa's Oracle",
    'Demonic Consultation',
    'Underworld Breach',
    "Lion's Eye Diamond",
    'Brain Freeze',
    ...repeatName('Forest', 40),
  ];
  {
    const game = board(
      [],
      ['Demonic Tutor', "Thassa's Oracle", 'Lotus Petal'],
      ['Underground Sea', 'Underground Sea', 'Volcanic Island', 'Swamp'],
      comboLibrary,
    );
    game.develop();
    check(
      "A line: Lotus Petal and four lands pay for Demonic Tutor, which finds Demonic Consultation for Thassa's Oracle",
      game.wonTheGameBy,
      'Oracle',
    );
  }
  {
    // (five mana, no blue)
    const game = board(
      ['Mox Amber'],
      ['Beseech the Mirror', 'Demonic Consultation'],
      repeatName('Swamp', 5),
      comboLibrary,
    );
    game.develop();
    check(
      "Beseech the Mirror, bargained with a mana rock, casts Thassa's Oracle for free",
      [game.wonTheGameBy, game.isOnBattlefield('Mox Amber')],
      ['Oracle', false],
    );
  }
  // ---- Intuition without Underworld Breach (win-line.ts, intuition-piles.ts, intuition.ts)
  const intuitionLibrary = [
    ...comboLibrary,
    "Sevinne's Reclamation",
    'Chain of Vapor',
    'Snapback',
  ];
  const primerPile = [
    'Underworld Breach',
    "Lion's Eye Diamond",
    "Sevinne's Reclamation",
  ];
  const smallGraveyard = ['Dark Ritual', 'Lotus Petal', 'Gamble'];
  const intuitionBoard = (landCount: number, graveyard: string[]) => {
    const game = board(
      [],
      ['Intuition', 'Force of Will', 'Mental Misstep', 'Pact of Negation'],
      [
        'Volcanic Island',
        'Tundra',
        'Plateau',
        'Island',
        'Island',
        'Island',
      ].slice(0, landCount),
      intuitionLibrary,
    );
    for (const cardName of graveyard)
      game.putCard(C.get(cardName), 'graveyard');
    return game;
  };
  for (const gift of primerPile) {
    const game = intuitionBoard(6, smallGraveyard);
    castIntuitionFor(game, { pile: primerPile, gift });
    game.beginNewTurn();
    game.develop();
    check(
      `Intuition's pile wins when the opponent gives us ${gift}`,
      game.hasWon(),
      true,
    );
  }
  {
    const game = intuitionBoard(6, [...smallGraveyard, 'Ponder', 'Preordain']);
    game.develop();
    check('Intuition with six mana wins this turn', game.hasWon(), true);
  }
  {
    const findsIntuition = (otherCardsInHand: string[]) => {
      const game = board(
        [],
        ['Demonic Tutor', ...otherCardsInHand],
        ['Swamp', 'Swamp'],
        ['Intuition', ...intuitionLibrary],
      );
      game.castInstantOrSorcery(game.hand[0]);
      return game.hand.some((card) => card.name === 'Intuition');
    };
    check(
      "A tutor finds Intuition when both win lines miss two pieces, not with Thassa's Oracle or a second tutor in hand",
      [
        findsIntuition([]),
        findsIntuition(["Thassa's Oracle"]),
        findsIntuition(['Vampiric Tutor']),
      ],
      [true, false, false],
    );
  }
  {
    const game = board(
      ['Mox Amber'],
      ['Beseech the Mirror', 'Force of Will', 'Mental Misstep'],
      [...repeatName('Swamp', 4), 'Plateau', 'Volcanic Island', 'Tundra'],
      ['Intuition', ...intuitionLibrary],
    );
    for (const cardName of [
      ...smallGraveyard,
      'Ponder',
      'Preordain',
      'Gitaxian Probe',
    ])
      game.putCard(C.get(cardName), 'graveyard');
    game.develop();
    check(
      'Beseech the Mirror, bargained, casts Intuition for free and wins this turn',
      game.hasWon(),
      true,
    );
  }
  {
    const game = intuitionBoard(5, smallGraveyard);
    game.develop();
    game.takeCard(C.get('Brain Freeze'), 'library');
    playOpponentsEndStep(game);
    check(
      "Intuition isn't cast at the end of the opponents' turns once Brain Freeze has been exiled from our library",
      game.hand.some((card) => card.name === 'Intuition'),
      true,
    );
  }
  {
    const game = intuitionBoard(5, smallGraveyard);
    game.develop();
    const isHeldOnOurTurn = game.hand.some((card) => card.name === 'Intuition');
    playOpponentsEndStep(game);
    const isCastInTheirs = !game.hand.some((card) => card.name === 'Intuition');
    game.beginNewTurn();
    game.develop();
    check(
      "Intuition with five mana waits for the end of the opponents' turns, and wins on our next turn",
      [isHeldOnOurTurn, isCastInTheirs, game.hasWon()],
      [true, true, true],
    );
  }
  {
    const game = board(
      [],
      ['Demonic Tutor', "Thassa's Oracle"],
      ['Underground Sea', 'Swamp', 'Swamp'],
      comboLibrary,
    );
    game.develop();
    check(
      'No line without the mana for it: the tutor is still cast, no win',
      [
        game.wonTheGameBy,
        game.hand.some((card) => card.name === 'Demonic Consultation'),
      ],
      [null, true],
    );
  }
  {
    const game = board(
      [],
      [
        "Thassa's Oracle",
        'Demonic Consultation',
        'Underworld Breach',
        "Lion's Eye Diamond",
        'Island',
        'Dark Ritual',
        'Sol Ring',
        'Force of Will',
        'Rhystic Study',
        'Smothering Tithe',
      ],
    );
    game.discardToMaximumHandSize();
    const handKept = game.hand.map((card) => card.name);
    check(
      'The hand kept after a big draw: the Oracle line with a land, mana and a counterspell, not the Breach pieces',
      [
        handKept.length,
        ["Thassa's Oracle", 'Demonic Consultation', 'Island'].every((name) =>
          handKept.includes(name),
        ),
        ['Dark Ritual', 'Sol Ring', 'Force of Will'].every((name) =>
          handKept.includes(name),
        ),
        handKept.includes('Underworld Breach'),
      ],
      [7, true, true, false],
    );
  }

  // ---- mana and cards kept for the win (game.ts)
  {
    const game = board([], ["Thassa's Oracle", 'Rhystic Study']);
    const paysWithoutTheWin = [
      game.wantsToPayForRemora(),
      game.wantsToPayOpponentsTax(1),
      game.wantsToPayOpponentsTax(4),
    ];
    const pitched = game.blueCardToPitch(C.get('Force of Will'))?.name;
    game.hand.push(C.get('Demonic Consultation'));
    check(
      "Mystic Remora and taxes aren't paid with a win in hand, never {4}; Force of Will exiles Rhystic Study, not Thassa's Oracle",
      [
        paysWithoutTheWin,
        [game.wantsToPayForRemora(), game.wantsToPayOpponentsTax(1)],
        pitched,
      ],
      [[true, true, false], [false, false], 'Rhystic Study'],
    );
  }
  // ---- Culling the Weak (engine: mana-spells-and-tutors.ts)
  {
    const game = board(
      [TYMNA, 'Rograkh, Son of Rohgahh'],
      ['Culling the Weak'],
    );
    game.pool.B = 1;
    game.castInstantOrSorcery(game.hand[0]);
    check(
      'Culling the Weak sacrifices the least wanted creature, not a commander, for {B}{B}{B}{B}',
      [
        game.isOnBattlefield('Rograkh, Son of Rohgahh'),
        game.isOnBattlefield(TYMNA),
        game.pool.B,
      ],
      [false, true, 4],
    );
  }
  // ---- Necrodominance and Intuition (engine rules: life-loss.ts, mana-spells-and-tutors.ts)
  {
    // (tapped out: a small draw)
    const game = board(
      ['Necrodominance'],
      ['Island', 'Island', "Thassa's Oracle", 'Demonic Consultation'],
      ['Swamp'],
    );
    game.battlefield[0].tapped = true;
    const lifeBefore = game.myLife;
    game.toGraveyard(C.get('Dark Ritual'));
    game.endStep();
    check(
      'Necrodominance: a card bound for our graveyard is exiled; tapped out it pays down to 28 life; hand size five',
      [
        game.graveyard.length,
        game.exile.map((card) => card.name),
        game.hand.length,
        game.myLife,
        game.maximumHandSize(),
      ],
      [0, ['Dark Ritual'], 4 + lifeBefore - 28, 28, 5],
    );
  }
  {
    const game = board(['Underworld Breach'], ['Brain Freeze'], undefined, [
      "Lion's Eye Diamond",
      "Thassa's Oracle",
      'Force of Will',
      'Forest',
    ]);
    game.hand.push(C.get('Intuition'));
    game.pool.U = 3;
    game.castInstantOrSorcery(game.hand[1]);
    check(
      "Intuition with Breach out: Lion's Eye Diamond to the graveyard (escaped later), the opponent gives us the least wanted card",
      [
        game.graveyard.some((card) => card.name === "Lion's Eye Diamond"),
        game.hand.map((card) => card.name),
      ],
      [true, ['Brain Freeze', 'Force of Will']],
    );
  }
  // ---- protection in a pod (candidates.ts: withProtectionFirst; engine: Hexing Squelcher)
  {
    // a stub arena makes this the real game of a pod
    const game = board(
      [],
      ['Grand Abolisher', 'Demonic Consultation', "Thassa's Oracle"],
      ['Scrubland', 'Tundra', 'Underground Sea', 'Volcanic Island', 'Island'],
    );
    game.arena = stubTable({ counter: () => false });
    game.develop();
    check(
      "A pod: Grand Abolisher is cast before Demonic Consultation and Thassa's Oracle",
      [game.isOnBattlefield('Grand Abolisher'), game.wonTheGameBy],
      [true, 'Oracle'],
    );
  }
  {
    // the Breach loop of the test above, in a pod: Breach is countered as the win itself would be
    const game = board(
      [],
      ['Underworld Breach', 'Brain Freeze', 'Rite of Flame'],
      ['Underground Sea', 'Mana Confluence', 'Mox Diamond'],
      repeatName('Forest', 50),
    );
    game.graveyard = ["Lion's Eye Diamond", "Thassa's Oracle"].map((cardName) =>
      C.get(cardName),
    );
    const weightsSeen: Record<string, number> = {};
    game.arena = stubTable({
      counter: (_caster: unknown, spell: C.CardDef) => {
        weightsSeen[spell.name] ??= game.podWeight(spell);
        return false;
      },
    });
    const breachWeightOutsideTheLoop = game.podWeight(
      C.get('Underworld Breach'),
    );
    game.develop();
    check(
      'A pod: Breach cast for its loop weighs as the start of the win (above counter_any 85), not as a piece (70)',
      [weightsSeen['Underworld Breach'], breachWeightOutsideTheLoop],
      [170, 70],
    );
  }
  {
    const game = board(['Hexing Squelcher']);
    check(
      "Hexing Squelcher: our spells can't be countered",
      game.podCounters(C.get('Demonic Consultation')),
      false,
    );
  }
  {
    // (no land drop used yet: a land drawn in combat or by a spell is still played)
    const game = board([], ['Swamp']);
    const landsBefore = game.landsOnBattlefield().length;
    game.develop(true);
    const landsAfterOne = game.landsOnBattlefield().length;
    game.hand.push(C.get('Swamp'));
    game.develop(true);
    check(
      'A land drawn after the land drop was offered is played in the second main phase, but only one a turn',
      [landsAfterOne, game.landsOnBattlefield().length],
      [landsBefore + 1, landsBefore + 1],
    );
  }
  {
    const withManaForBorne = board(['Necropotence']);
    const tappedOut = board(['Necropotence'], [], ['Swamp']);
    const afterTheBigDraw = board(['Necropotence'], ['Island']);
    afterTheBigDraw.myLife = 20;
    check(
      'Necropotence pays most of our life with mana left for Borne Upon a Wind, about ten tapped out, later it only fills the hand',
      [
        withManaForBorne.lifeToPayForNecropotence(),
        tappedOut.lifeToPayForNecropotence(),
        afterTheBigDraw.lifeToPayForNecropotence(),
      ],
      [32, 12, 6],
    );
  }
  {
    const drawEngineAfterMain = (lands: string[], hand: string[]) => {
      const game = board([], hand, lands);
      game.develop();
      return game.battlefield
        .map((permanent) => permanent.card.name)
        .filter((name) => name.startsWith('Necro'));
    };
    check(
      'Dark Ritual, or Simian Spirit Guide and Cabal Ritual, pay for Necrodominance and Necropotence from one land',
      [
        drawEngineAfterMain(['Badlands'], ['Necrodominance', 'Dark Ritual']),
        drawEngineAfterMain(
          ['Badlands'],
          ['Necropotence', 'Cabal Ritual', 'Simian Spirit Guide'],
        ),
      ],
      [['Necrodominance'], ['Necropotence']],
    );
    const goodHand = [
      'Necropotence',
      'Dark Ritual',
      'Intuition',
      'Rhystic Study',
      'Force of Will',
    ];
    check(
      'Necropotence stays in hand while Intuition is a slower win and the hand is good',
      drawEngineAfterMain(['Badlands', 'Tundra', 'Scrubland'], goodHand),
      [],
    );
  }
  {
    const game = board(
      ['Necropotence'],
      [
        'Borne Upon a Wind',
        'Dark Ritual',
        'Lotus Petal',
        'Chrome Mox',
        'Force of Will',
        "Thassa's Oracle",
        'Demonic Consultation',
      ],
      ['Underground Sea', 'Island', 'Island', 'Badlands'],
    );
    game.landDropsUsed = 0;
    game.hand.push(C.get('Island'));
    game.turn = 3;
    check(
      'The win in our end step: Borne Upon a Wind, then the line with the cards just drawn; no land is played there',
      [
        playOurEndStep(game),
        game.wonTheGameBy,
        game.landsOnBattlefield().length,
      ],
      [true, 'Oracle', 4],
    );
  }
  {
    const game = board(
      ['Sol Ring', 'Arcane Signet', KRAUM, 'Necrodominance'],
      [
        'Imperial Seal',
        'Bloodstained Mire',
        'Mox Diamond',
        "Thassa's Oracle",
        'Chrome Mox',
        'Cabal Ritual',
        'Rite of Flame',
        'City of Brass',
        'Diabolic Intent',
        'Underworld Breach',
      ],
      ['Underground Sea', 'Cavern of Souls', 'Ancient Tomb'],
      ['Demonic Consultation', ...repeatName('Forest', 40)],
    );
    const breachPiecesMissing = game.breachLoopPiecesMissing().length;
    game.discardToMaximumHandSize();
    const handKept = game.hand.map((card) => card.name);
    check(
      'The hand kept wins next turn: the Oracle and Diabolic Intent; under Necrodominance the Breach line is dead',
      [
        handKept.length,
        handKept.includes("Thassa's Oracle"),
        handKept.includes('Diabolic Intent'),
        breachPiecesMissing,
      ],
      [5, true, true, 3],
    );
  }
  {
    const game = board(
      ['Necropotence'],
      [
        ...["Thassa's Oracle", 'Demonic Tutor', 'Vampiric Tutor'],
        ...['Imperial Seal', 'Mystical Tutor', 'Enlightened Tutor'],
        ...['Gamble', 'Smothering Tithe', 'Island', 'Sol Ring'],
        ...['Force of Will', 'Rhystic Study', 'Flusterstorm'],
      ],
    );
    game.discardToMaximumHandSize();
    const kept = game.hand.map((card) => card.name);
    check(
      'The hand kept after a big draw can win: the piece, a tutor, a land and fast mana',
      [
        kept.length,
        kept.includes("Thassa's Oracle"),
        kept.some((name) => TUTORS.includes(name)),
        kept.includes('Island'),
        kept.includes('Sol Ring'),
      ],
      [7, true, true, true, true],
    );
  }
  return allPassed;
}
