/** Merchant Scroll, Mnemonic Wall, Unearth and Gale's trigger (engine card rules) as Gale plays them. Run: npm run sim -- gale --test */
import * as C from '../../../engine/cards/cards';
import { Rng } from '../../../engine/util/rng';
import { CFG } from '../config';
import { GaleGame } from '../game';
import { castSelfCounter } from '../candidates';

/** A game on turn 5 whose library is these cards. */
function gameWithLibrary(libraryNames: string[]): GaleGame {
  const game = new GaleGame([], libraryNames, new Rng(1), CFG);
  game.startTurn();
  game.turn = 5;
  game.hand = [];
  return game;
}

export function runNewCardTests(): boolean {
  let allPassed = true;
  const check = (label: string, got: unknown, expected: unknown) => {
    const isGood = JSON.stringify(got) === JSON.stringify(expected);
    console.log(
      `${isGood ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expected)}`,
    );
    allPassed = allPassed && isGood;
  };

  const scrollGame = gameWithLibrary([
    ...(new Array(30).fill('Island') as string[]),
    'High Tide',
    "Night's Whisper",
  ]);
  scrollGame.resolve(C.get('Merchant Scroll'));
  check(
    'Merchant Scroll finds a blue instant (High Tide), not a sorcery',
    scrollGame.hand.map((card) => card.name),
    ['High Tide'],
  );

  const wallGame = gameWithLibrary(new Array(30).fill('Island') as string[]);
  wallGame.graveyard = [C.get('Opt'), C.get('Maddening Cacophony')];
  wallGame.enter(C.get('Mnemonic Wall'));
  check(
    'Mnemonic Wall returns the best instant or sorcery (Cacophony over Opt)',
    wallGame.hand.map((card) => card.name),
    ['Maddening Cacophony'],
  );

  const unearthGame = gameWithLibrary(new Array(30).fill('Island') as string[]);
  unearthGame.enter(C.get('Syr Konrad, the Grim'));
  unearthGame.graveyard = [
    C.get('Wall of Omens'),
    C.get('Duskmantle Guildmage'),
    C.get('Mnemonic Wall'),
  ];
  const lifeBeforeUnearth = unearthGame.life.slice();
  unearthGame.resolve(C.get('Unearth'));
  check(
    'Unearth returns the creature the kill lines want most (Guildmage; Mnemonic Wall costs too much), Konrad pings once',
    [
      unearthGame.battlefield.map((permanent) => permanent.card.name),
      lifeBeforeUnearth.map(
        (life, opponent) => life - unearthGame.life[opponent],
      ),
    ],
    [
      ['Syr Konrad, the Grim', 'Duskmantle Guildmage'],
      lifeBeforeUnearth.map(() => 1),
    ],
  );

  const recastGame = gameWithLibrary(new Array(30).fill('Island') as string[]);
  recastGame.enter(C.get('Gale, Waterdeep Prodigy'));
  const opt = C.get('Opt');
  recastGame.hand = [opt];
  recastGame.graveyard = [C.get("Night's Whisper")];
  recastGame.pool.U = 1;
  recastGame.pool.B = 2;
  recastGame.castInstantOrSorcery(opt);
  check(
    "Gale's trigger: Opt from hand casts Night's Whisper from the graveyard, then it is exiled",
    [
      recastGame.graveyard.map((card) => card.name),
      recastGame.exile.map((card) => card.name),
    ],
    [['Opt'], ["Night's Whisper"]],
  );

  // Mana Sculpt on our own Opt, Gale (a Wizard) out: {C} for the mana spent on Opt, as the next main phase begins
  const sculptGame = gameWithLibrary(new Array(30).fill('Island') as string[]);
  sculptGame.enter(C.get('Gale, Waterdeep Prodigy'));
  const sculptTarget = C.get('Opt');
  const manaSculpt = C.get('Mana Sculpt');
  sculptGame.hand = [sculptTarget, manaSculpt];
  sculptGame.pool.U = 4;
  const isCountered = castSelfCounter(sculptGame, manaSculpt, sculptTarget);
  const poolBefore = sculptGame.pool.C;
  sculptGame.enterStep('main2');
  check(
    'Mana Sculpt counters our Opt with Gale out: 1 colourless, not now but as the next main phase begins',
    [isCountered, poolBefore, sculptGame.pool.C],
    [true, 0, 1],
  );
  return allPassed;
}
