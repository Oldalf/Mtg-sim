/**
 * Checks of the line search toward Etali (etali-line.ts): the lines the primer traces, found and played. Run with the
 * deck's tests: npm run sim -- etali --test
 */
import * as C from '../../../engine/cards/cards';
import { ETALI } from '../../../engine/card-rules/etali-and-food-chain';
import { Permanent } from '../../../engine/game/game-types';
import { Rng } from '../../../engine/util/rng';
import { CFG } from '../config';
import {
  LinePlay,
  OpeningHandLine,
  canPayForEtaliNow,
  etaliLineOfOpeningHand,
  lineThatCastsEtaliNow,
  planTowardEtaliNextTurn,
  playOn,
} from '../etali-line';
import { EtaliGame } from '../game';

/** Turn `turn` of a game with these permanents on the battlefield (lands untapped) and this hand. */
function earlyBoard(
  turn: number,
  battlefieldNames: string[],
  hand: string[],
): EtaliGame {
  const library = new Array(60).fill('Forest') as string[];
  const game = new EtaliGame([ETALI], library, new Rng(1), { ...CFG });
  game.startTurn();
  game.turn = turn;
  game.step = 'main1';
  for (const cardName of battlefieldNames) {
    const card = C.get(cardName);
    const permanent = new Permanent(card, card.land);
    permanent.sick = false;
    game.putOntoBattlefield(permanent);
  }
  game.hand = hand.map((cardName) => C.get(cardName));
  return game;
}

/** Plays the line on the game; true if Etali can then be paid for. */
function playsToEtali(game: EtaliGame, line: LinePlay[] | null): boolean {
  if (!line) return false;
  return line.every((play) => playOn(game, play)) && canPayForEtaliNow(game);
}

const kinds = (line: LinePlay[] | null) =>
  line?.map((play) => `${play.kind} ${play.cardName}`) ?? null;

export function runEtaliLineTests(): boolean {
  let allPassed = true;
  const check = (label: string, got: unknown, expect: unknown) => {
    const good = JSON.stringify(got) === JSON.stringify(expect);
    console.log(
      `${good ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expect)}`,
    );
    if (!good) allPassed = false;
  };

  {
    // the primer's turn-2 keep: Forest, Mountain, Sol Ring, Treasonous Ogre
    const game = earlyBoard(
      2,
      ['Forest', 'Sol Ring'],
      ['Mountain', 'Treasonous Ogre'],
    );
    const line = lineThatCastsEtaliNow(game);
    check(
      'Treasonous Ogre: the land, Ogre for four, then red mana for life, and Etali is paid for',
      [kinds(line)?.slice(0, 2), playsToEtali(game, line)],
      [['land Mountain', 'cast Treasonous Ogre'], true],
    );
  }
  {
    const game = earlyBoard(
      2,
      ['Taiga'],
      ['Crystal Vein', 'Seething Song', "Jeska's Will"],
    );
    const line = lineThatCastsEtaliNow(game);
    check(
      "Crystal Vein sacrificed for {C}{C}, Seething Song, Jeska's Will: Etali is paid for",
      [kinds(line)?.[0], playsToEtali(game, line)],
      ['land Crystal Vein', true],
    );
  }
  {
    const game = earlyBoard(2, ['Taiga'], ['Seething Song', 'Island']);
    check('Not enough mana: no line', lineThatCastsEtaliNow(game), null);
  }
  {
    // turn 1: Stomping Ground untapped (2 life) to cast Mana Vault, so that turn 2 has Jeska's Will
    const game = earlyBoard(
      1,
      [],
      ['Stomping Ground', 'Mana Vault', "Jeska's Will"],
    );
    const plan = planTowardEtaliNextTurn(game);
    check(
      "Turn 1 plan: Stomping Ground untapped and Mana Vault, for Jeska's Will into Etali next turn",
      plan,
      [
        { kind: 'land', cardName: 'Stomping Ground', paysLife: true },
        { kind: 'cast', cardName: 'Mana Vault', choice: null },
      ],
    );
  }
  {
    // Chrome Mox: the plan imprints the card the line doesn't need, not Treasonous Ogre
    const game = earlyBoard(
      1,
      [],
      [
        'Taiga',
        'Chrome Mox',
        'Treasonous Ogre',
        'Lightning Bolt',
        'City of Traitors',
      ],
    );
    const plan = planTowardEtaliNextTurn(game);
    const moxPlay = plan?.find((play) => play.cardName === 'Chrome Mox');
    check(
      "Turn 1 plan with Chrome Mox: it imprints Lightning Bolt, Treasonous Ogre stays for next turn's line",
      moxPlay && moxPlay.kind === 'cast' ? moxPlay.choice : null,
      'Lightning Bolt',
    );
  }

  {
    // a top-of-library tutor while Etali's flips are cast: Dualcaster Mage only if no other trigger is coming
    const game = earlyBoard(3, ['Mountain', ETALI], ['Twinflame']);
    game.library = ['Dualcaster Mage', 'Food Chain', 'Squee, the Immortal']
      .concat(new Array(20).fill('Forest'))
      .map((cardName) => C.get(cardName));
    const anyCard = () => true;
    check(
      'Top tutor, no flip left to cast: Dualcaster Mage (Twinflame in hand)',
      game.tutorTarget(anyCard, true)?.name,
      'Dualcaster Mage',
    );
    game.flipsStillToPlay = [[C.get('Heat Shimmer')]];
    check(
      'Top tutor, a copy of Etali still to come: not Dualcaster Mage (cast free it is a 2/2)',
      game.tutorTarget(anyCard, true)?.name,
      'Food Chain',
    );
  }

  // the primer's sample opening hands (filled to 7 with copy spells): how soon each casts Etali
  const copySpells = ['Twinflame', 'Heat Shimmer', 'Molten Duplication'];
  const sampleHands: [string, string[], OpeningHandLine][] = [
    [
      'Keep: Ancient Tomb, Mana Vault, Simian Spirit Guide, Seething Song',
      ['Ancient Tomb', 'Mana Vault', 'Simian Spirit Guide', 'Seething Song'],
      'turn 1',
    ],
    [
      'Keep: Taiga, Ancient Tomb, Mana Vault, Desperate Ritual',
      ['Taiga', 'Ancient Tomb', 'Mana Vault', 'Desperate Ritual'],
      'turn 2',
    ],
    [
      'Keep: Forest, Mountain, Sol Ring, Treasonous Ogre',
      ['Forest', 'Mountain', 'Sol Ring', 'Treasonous Ogre'],
      'turn 2',
    ],
    [
      'Mulligan: two lands, Arcane Signet, Talisman of Impulse, copy spells',
      ['Copperline Gorge', 'Karplusan Forest', 'Arcane Signet'].concat(
        'Talisman of Impulse',
        copySpells.slice(0, 2),
      ),
      'none',
    ],
    [
      'Mulligan: Rite of Flame, Seething Song, three lands, copy spells',
      ['Rite of Flame', 'Seething Song', 'Mountain', 'Taiga', 'Forest'].concat(
        copySpells.slice(0, 2),
      ),
      'none',
    ],
  ];
  for (const [label, hand, expected] of sampleHands) {
    const game = new EtaliGame(
      [ETALI],
      new Array(60).fill('Forest') as string[],
      new Rng(1),
      { ...CFG },
    );
    const fullHand = hand.concat(copySpells).slice(0, 7);
    check(
      `Opening hand, ${label}`,
      etaliLineOfOpeningHand(
        game,
        fullHand.map((cardName) => C.get(cardName)),
      ),
      expected,
    );
  }
  return allPassed;
}
