/** Checks of the answers in a pod (which card stops which win, legal targets, shields, what the stopped player loses),
 *  on boards of Mike's deck. Run: npm run pod -- --test */
import * as C from '../../engine/cards/cards';
import { ANSWERS } from '../../engine/game/answers';
import { Permanent } from '../../engine/game/game-types';
import { printEachCheck } from '../../engine/testing/checks';
import { Rng } from '../../engine/util/rng';
import { VNWXT, LABORATORY_MANIAC, JACE } from '../mike/cards';
import { CFG as MIKE_CFG } from '../mike/config';
import { MikeGame } from '../mike/game';

const repeatName = (cardName: string, count: number) =>
  new Array(count).fill(cardName) as string[];
/** A Mike board: untapped Islands, permanents, a hand; Vnwxt is the commander (in the command zone unless on the battlefield). */
function mike(
  islands: number,
  battlefieldNames: string[],
  hand: string[],
): MikeGame {
  const game = new MikeGame([VNWXT], repeatName('Island', 40), new Rng(1), {
    ...MIKE_CFG,
  });
  game.startTurn();
  game.turn = 6;
  for (const cardName of [
    ...repeatName('Island', islands),
    ...battlefieldNames,
  ]) {
    const card = C.get(cardName);
    const permanent = new Permanent(card, card.land);
    permanent.sick = false;
    game.battlefield.push(permanent);
    if (cardName === VNWXT) game.command = [];
  }
  game.hand = hand.map((cardName) => C.get(cardName));
  return game;
}

export function runPodAnswerTests(): boolean {
  const { check, haveAllPassed } = printEachCheck();
  // ---- answers
  const cards = (answers: { card: string; target: string }[]) =>
    answers.map((x) => `${x.card} > ${x.target}`);
  let game = mike(2, [], ['Negate']);
  check(
    'Negate counters a noncreature key spell',
    cards(
      game.podRespond(
        { spells: ['Traumatize'], perms: [], backup: 0 },
        1,
        mike(0, [], []),
      ),
    ),
    ['Negate > Traumatize'],
  );
  check(
    'the answer is cast: card to the graveyard, lands tapped',
    [
      game.hand.length,
      game.graveyard.map((card) => card.name),
      game.openMana(),
    ],
    [0, ['Negate'], 0],
  );
  game = mike(2, [], ['Negate']);
  check(
    "Negate can't counter a creature spell",
    cards(
      game.podRespond(
        { spells: [LABORATORY_MANIAC], perms: [], backup: 0 },
        1,
        mike(0, [], []),
      ),
    ),
    [],
  );
  game = mike(1, [], ['Negate']);
  check(
    'no answer without the mana open',
    cards(
      game.podRespond(
        { spells: ['Traumatize'], perms: [], backup: 0 },
        1,
        mike(0, [], []),
      ),
    ),
    [],
  );
  game = mike(2, [], ['Refute', 'Negate']);
  check(
    'a counterspell needs a spell on the stack: none against a permanent-only win',
    cards(
      game.podRespond(
        { spells: [], perms: [LABORATORY_MANIAC], backup: 0 },
        1,
        mike(0, [LABORATORY_MANIAC], []),
      ),
    ),
    [],
  );
  game = mike(1, [], ['Pongify']);
  check(
    'creature removal takes the creature, not the planeswalker',
    cards(
      game.podRespond(
        { spells: [], perms: [JACE, LABORATORY_MANIAC], backup: 0 },
        1,
        mike(0, [JACE, LABORATORY_MANIAC], []),
      ),
    ),
    ['Pongify > ' + LABORATORY_MANIAC],
  );
  game = mike(1, [], ['Pongify']);
  check(
    'creature removal has no target in a planeswalker-only win',
    cards(
      game.podRespond(
        { spells: [], perms: [JACE], backup: 0 },
        1,
        mike(0, [JACE], []),
      ),
    ),
    [],
  );
  game = mike(5, [], ['Pongify', 'Negate', 'Rapid Hybridization']);
  check(
    'two answers when the winner has backup',
    cards(
      game.podRespond(
        { spells: [], perms: [LABORATORY_MANIAC], backup: 1 },
        2,
        mike(0, [LABORATORY_MANIAC], []),
      ),
    ),
    [
      'Pongify > ' + LABORATORY_MANIAC,
      'Rapid Hybridization > ' + LABORATORY_MANIAC,
    ],
  );
  game = mike(4, [LABORATORY_MANIAC], ['Negate', 'Pongify']);
  game.turn = 6;
  check(
    'mana is held up for the cheapest instant answer (from round 5)',
    [
      game.answerCost(C.get('Pongify')).manaValue,
      game.answerCost(C.get('Negate')).manaValue,
    ],
    [1, 2],
  );
  // ---- Daze and Bilbo's Gambit (Codie's counterspells)
  game = mike(1, [], ['Daze']);
  game.battlefield[0].tapped = true;
  check(
    'Daze is free when we can return an Island',
    game.answerCost(C.get('Daze')).manaValue,
    0,
  );
  game.podCast(game.hand[0]);
  check(
    'casting Daze for free returns the Island to hand',
    [game.battlefield.length, game.hand.map((card) => card.name)],
    [0, ['Island']],
  );
  game = mike(2, [], ["Bilbo's Gambit"]);
  check(
    "Bilbo's Gambit counters any spell for {1}{W}'s printed cost",
    [
      ANSWERS["Bilbo's Gambit"].kind,
      game.answerCost(C.get("Bilbo's Gambit")).manaValue,
    ],
    ['counter', 2],
  );
  // ---- legal targets and shields
  game = mike(2, [], ['Go for the Throat']);
  check(
    "Go for the Throat can't target an artifact creature",
    cards(
      game.podRespond(
        { spells: [], perms: ['Diversion Unit'], backup: 0 },
        1,
        mike(0, ['Diversion Unit'], []),
      ),
    ),
    [],
  );
  game = mike(2, [], ['Heartless Act']);
  let mikeGame = mike(0, [LABORATORY_MANIAC], []);
  mikeGame.findPermanent(LABORATORY_MANIAC)!.counters = 1;
  check(
    "Heartless Act can't destroy a creature with counters",
    cards(
      game.podRespond(
        { spells: [], perms: [LABORATORY_MANIAC], backup: 0 },
        1,
        mikeGame,
      ),
    ),
    [],
  );
  game = mike(1, [], ['Swords to Plowshares']);
  check(
    "hexproof: Living Conundrum can't be targeted",
    cards(
      game.podRespond(
        { spells: [], perms: ['Living Conundrum'], backup: 0 },
        1,
        mike(0, ['Living Conundrum'], []),
      ),
    ),
    [],
  );
  game = mike(2, [], ['Pongify', 'Rapid Hybridization']);
  mikeGame = mike(1, [LABORATORY_MANIAC, 'Siren Stormtamer'], []);
  const response = game.podRespond(
    { spells: [], perms: [LABORATORY_MANIAC], backup: 0 },
    1,
    mikeGame,
  );
  check(
    'Siren Stormtamer counters the first removal; the second gets through',
    response.map((x) => `${x.card}:${x.shield ?? 'hit'}`),
    ['Pongify:Siren Stormtamer', 'Rapid Hybridization:hit'],
  );
  check(
    '... and Stormtamer is sacrificed',
    mikeGame.isOnBattlefield('Siren Stormtamer'),
    false,
  );
  mikeGame = mike(0, [LABORATORY_MANIAC, 'Kira, Great Glass-Spinner'], []);
  check(
    'Kira counters the first spell at each creature each turn',
    [
      mikeGame.podShield(mikeGame.findPermanent(LABORATORY_MANIAC)!),
      mikeGame.podShield(mikeGame.findPermanent(LABORATORY_MANIAC)!),
    ],
    ['Kira, Great Glass-Spinner', null],
  );
  mikeGame = mike(3, [LABORATORY_MANIAC], []);
  mikeGame.podSuffer(
    mikeGame.findPermanent(LABORATORY_MANIAC)!,
    ANSWERS['Pongify'],
  );
  check(
    'Pongify: the owner gets a 3/3',
    mikeGame
      .creatures()
      .map(
        (permanent) => `${permanent.card.power}/${permanent.card.toughness}`,
      ),
    ['3/3'],
  );
  mikeGame = mike(3, [LABORATORY_MANIAC], []);
  mikeGame.myLife = 30;
  mikeGame.podSuffer(
    mikeGame.findPermanent(LABORATORY_MANIAC)!,
    ANSWERS['Swords to Plowshares'],
  );
  check(
    'Swords: the owner gains life equal to the power',
    mikeGame.myLife,
    30 + C.get(LABORATORY_MANIAC).power,
  );
  // losing the card the win was stopped at
  game = mike(3, [LABORATORY_MANIAC], []);
  game.podLose(LABORATORY_MANIAC, 'destroy');
  check(
    'a destroyed key creature goes to the graveyard',
    [
      game.isOnBattlefield(LABORATORY_MANIAC),
      game.graveyard.map((card) => card.name),
    ],
    [false, [LABORATORY_MANIAC]],
  );
  game = mike(6, [], ['Traumatize']);
  game.podLose('Traumatize', 'countered');
  check(
    'a countered spell: card in the graveyard, its mana spent',
    [
      game.hand.length,
      game.graveyard.map((card) => card.name),
      game.openMana(),
    ],
    [0, ['Traumatize'], 1],
  );
  // commanders
  game = mike(3, [VNWXT], []);
  const otherPermanent = game.findPermanent(VNWXT)!;
  check(
    'a commander on the battlefield is known as one',
    [game.isCommander(otherPermanent), game.blockValue(otherPermanent) > 100],
    [true, true],
  );
  game.podRemove(otherPermanent, 'destroy');
  check(
    'a removed commander returns to the command zone',
    [
      game.isOnBattlefield(VNWXT),
      game.command.map((card) => card.name),
      game.graveyard.length,
    ],
    [false, [VNWXT], 0],
  );
  game = mike(3, [VNWXT], []);
  game.podLose(VNWXT, 'exile');
  check(
    'a commander removed in response to the win goes to the command zone (castable again, with tax)',
    [game.isOnBattlefield(VNWXT), game.command.map((card) => card.name)],
    [false, [VNWXT]],
  );
  // Mike's mill win stopped: Laboratory Maniac removed in response to the draw = we draw from an empty library and lose
  game = mike(3, [LABORATORY_MANIAC], []);
  game.library = [];
  game.draw(1);
  game.podLose(LABORATORY_MANIAC, 'destroy');
  game.podWinStopped();
  check(
    'Maniac removed in response to the winning draw: we lose',
    [game.milled, game.died],
    [false, true],
  );
  game = mike(3, [LABORATORY_MANIAC, 'Living Conundrum'], []);
  game.library = [];
  game.draw(1);
  game.podLose(LABORATORY_MANIAC, 'destroy');
  game.podWinStopped();
  check(
    '... unless Living Conundrum skips the draw',
    [game.milled, game.died],
    [false, false],
  );
  return haveAllPassed();
}
