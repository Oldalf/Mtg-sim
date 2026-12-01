/** Rules checks on hand-built boards. Run: npm run sim -- mike --test */
import * as C from '../../../engine/cards/cards';
import { Permanent } from '../../../engine/game/game-types';
import { Rng } from '../../../engine/util/rng';
import { CFG } from '../config';
import { MikeGame } from '../game';
import {
  TOK,
  VNWXT,
  PSYCHOSIS_CRAWLER,
  OMINOUS_SEAS,
  KRANG,
  TEFERIS_AGELESS_INSIGHT,
  LABORATORY_MANIAC,
  JACE,
  TWENTY_TOED_TOAD,
  LIVING_CONUNDRUM,
  ORMOS_ARCHIVE_KEEPER,
} from '../cards';

const repeatName = (cardName: string, count: number) =>
  new Array(count).fill(cardName) as string[];

function board(
  battlefieldNames: string[] = [],
  hand: string[] = [],
  library = repeatName('Island', 40),
  graveyardNames: string[] = [],
  lands = repeatName('Island', 6),
  config = {},
): MikeGame {
  const game = new MikeGame([], library, new Rng(1), { ...CFG, ...config });
  game.startTurn();
  game.turn = 6;
  for (const landName of lands) {
    const card = C.get(landName);
    const permanent = new Permanent(card, card.land);
    permanent.sick = false;
    game.battlefield.push(permanent);
  }
  for (const cardName of battlefieldNames) {
    const otherPermanent = new Permanent(C.get(cardName));
    otherPermanent.sick = false;
    game.battlefield.push(otherPermanent);
  }
  game.hand = hand.map((cardName) => C.get(cardName));
  game.graveyard = graveyardNames.map((cardName) => C.get(cardName));
  return game;
}

export function runMikeTests(): boolean {
  let allPassed = true;
  const check = (label: string, got: unknown, expect: unknown) => {
    const good = JSON.stringify(got) === JSON.stringify(expect);
    console.log(
      `${good ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expect)}`,
    );
    allPassed = allPassed && good;
  };

  // ---- the engine's rules of Mike's cards (U1b step 5a, "Others")
  const knowledgeGame = board(['Body of Knowledge'], repeatName('Opt', 3));
  knowledgeGame.mayHaveStaticEffects = true;
  check(
    'Body of Knowledge: power equal to the hand (3), no maximum hand size',
    [
      knowledgeGame.power(knowledgeGame.battlefield.at(-1)!),
      knowledgeGame.maximumHandSize() === Infinity,
    ],
    [3, true],
  );
  const fblthpGame = board(['Fblthp, Impossibly Lost'], [], ['Island']);
  fblthpGame.onCombatDamage([fblthpGame.battlefield.at(-1)!], 1);
  check(
    'Fblthp: combat damage with one card left draws it and wins, no loss for the second draw',
    [fblthpGame.hand.length, fblthpGame.wonTheGameBy, fblthpGame.died],
    [1, 'mill', false],
  );
  const twoIslandsGame = board([], [], undefined, [], repeatName('Island', 2));
  const threeIslandsGame = board(
    [],
    [],
    undefined,
    [],
    repeatName('Island', 3),
  );
  check(
    'Mystic Sanctuary: tapped with two other Islands, untapped with three',
    [
      twoIslandsGame.entersTapped(C.get('Mystic Sanctuary')),
      threeIslandsGame.entersTapped(C.get('Mystic Sanctuary')),
    ],
    [true, false],
  );
  const washOutGame = board(['Body of Knowledge']);
  washOutGame.resolve(C.get('Wash Out'));
  check(
    'Wash Out in a goldfish game: Mike names a colour none of its permanents has (Body of Knowledge stays)',
    washOutGame.battlefield.some(
      (permanent) => permanent.card.name === 'Body of Knowledge',
    ),
    true,
  );
  const drainGame = board();
  drainGame.weCounteredSpell(C.get('Mana Drain'), C.get(PSYCHOSIS_CRAWLER));
  drainGame.enterStep('main1');
  check(
    'Mana Drain countered a 5-mana spell: 5 colourless as our next main phase begins',
    drainGame.pool.C,
    5,
  );

  // ---- drawing from an empty library
  let game = board([LABORATORY_MANIAC], [], []);
  game.draw(1);
  check(
    'Laboratory Maniac: drawing from an empty library wins',
    [game.milled, game.died],
    [true, false],
  );
  game = board([JACE], [], []);
  game.draw(1);
  check(
    'Jace: drawing from an empty library wins',
    [game.milled, game.died],
    [true, false],
  );
  game = board([LIVING_CONUNDRUM], [], []);
  game.draw(3);
  check(
    'Living Conundrum: the draws are skipped',
    [game.milled, game.died, game.hand.length],
    [false, false, 0],
  );
  game = board([ORMOS_ARCHIVE_KEEPER], [], []);
  game.draw(2);
  check(
    'Ormos: two empty draws = ten +1/+1 counters',
    [game.findPermanent(ORMOS_ARCHIVE_KEEPER)!.counters, game.died],
    [10, false],
  );
  game = board([], [], []);
  game.draw(1);
  check('no protection: drawing from an empty library loses', game.died, true);
  game = board([LABORATORY_MANIAC, LIVING_CONUNDRUM], [], []);
  game.draw(1);
  check(
    'Maniac and Conundrum together: we win (Maniac is chosen)',
    game.milled,
    true,
  );

  // ---- doubling draws
  game = board([VNWXT], []);
  game.speed = 4;
  game.draw(1);
  check('Vnwxt at max speed: draw two instead', game.hand.length, 2);
  game = board([VNWXT], []);
  game.speed = 3;
  game.draw(1);
  check('Vnwxt below max speed: draw one', game.hand.length, 1);
  game = board([TEFERIS_AGELESS_INSIGHT], []);
  game.draw(1);
  check(
    "Teferi's Ageless Insight: an effect draw gives two",
    game.hand.length,
    2,
  );
  game = board([TEFERIS_AGELESS_INSIGHT], []);
  game.enterStep('draw');
  game.draw(1);
  check(
    'Teferi: the first draw of the draw step is just one card',
    game.hand.length,
    1,
  );
  game = board([TEFERIS_AGELESS_INSIGHT, VNWXT], []);
  game.speed = 4;
  game.draw(1);
  check(
    'Teferi + Vnwxt (max speed): one effect draw gives four',
    game.hand.length,
    4,
  );
  game = board([TEFERIS_AGELESS_INSIGHT, VNWXT], []);
  game.speed = 4;
  game.enterStep('draw');
  game.draw(1);
  check(
    'Teferi + Vnwxt: the draw step gives three (the first card is exempt from Teferi)',
    game.hand.length,
    3,
  );
  game = board([TEFERIS_AGELESS_INSIGHT, VNWXT, PSYCHOSIS_CRAWLER], []);
  game.speed = 3;
  game.draw(1);
  check(
    "Teferi's two cards are decided before Crawler's drain gives Vnwxt max speed",
    [game.hand.length, game.speed],
    [2, 4],
  );

  // ---- draw triggers
  game = board([PSYCHOSIS_CRAWLER], []);
  game.draw(3);
  check(
    'Psychosis Crawler: each draw drains every opponent 1',
    game.life,
    [37, 37, 37],
  );
  game = board([PSYCHOSIS_CRAWLER, KRANG], []);
  game.draw(2);
  check("Krang doubles Psychosis Crawler's trigger", game.life, [36, 36, 36]);
  game = board(['Aurora Shifter', PSYCHOSIS_CRAWLER], []);
  game.energyCounters = 2;
  game.enterStep('combat');
  game.draw(1);
  check(
    'Aurora Shifter pays {E}{E} at the beginning of combat to become a Crawler: two drains per draw',
    [game.battlefield[6].copyOf?.name, game.energyCounters, game.life],
    [PSYCHOSIS_CRAWLER, 0, [38, 38, 38]],
  );
  game = board([OMINOUS_SEAS], []);
  game.draw(7);
  check(
    'Ominous Seas: seven draws, seven counters, no Kraken',
    [
      game.findPermanent(OMINOUS_SEAS)!.otherCounters,
      game.battlefield.filter((permanent) => permanent.card === TOK.kraken)
        .length,
    ],
    [7, 0],
  );
  game.draw(1);
  check(
    'Ominous Seas: the eighth draw makes an 8/8 Kraken',
    [
      game.findPermanent(OMINOUS_SEAS)!.otherCounters,
      game.battlefield.filter((permanent) => permanent.card === TOK.kraken)
        .length,
    ],
    [0, 1],
  );
  game = board(['Clinquant Skymage', 'Oneirophage'], []);
  game.draw(2);
  check(
    'Skymage and Oneirophage grow with each draw',
    game.battlefield.filter((permanent) => permanent.counters === 2).length,
    2,
  );
  game = board(["Emrakul's Messenger", 'Mischievous Mystic'], []);
  game.draw(1);
  const none = game.battlefield.length;
  game.draw(1);
  check(
    'Messenger / Mystic: only the second card each turn makes a Spawn and a Faerie',
    [none, game.battlefield.length],
    [8, 10],
  );

  // ---- Auras
  game = board(['Spectral Sailor'], []);
  game.mayHaveStaticEffects = true; // (the board is put on the battlefield directly)
  game.enter(C.get('Nerd Rage'));
  game.enter(C.get('Aqueous Form'));
  const sailor = game.findPermanent('Spectral Sailor')!;
  check(
    'Nerd Rage and Aqueous Form enter attached to our creature: two cards, no maximum hand size, unblockable',
    [
      sailor.attached.length,
      game.hand.length,
      game.hasNoMaximumHandSize(),
      game.hasOwnKeyword(sailor, 'unblockable'),
    ],
    [2, 2, true, true],
  );
  game.dies(sailor);
  check(
    '...and go to the graveyard when it dies',
    game.graveyard.map((card) => card.name).sort(),
    ['Aqueous Form', 'Nerd Rage', 'Spectral Sailor'],
  );

  // ---- speed
  game = board([VNWXT], []);
  game.speed = 1;
  game.damageOpponent(0, 3);
  game.damageOpponent(1, 3);
  check('speed rises once per turn when an opponent loses life', game.speed, 2);
  game.startTurn();
  game.damageOpponent(0, 1);
  check('...and again on the next turn', game.speed, 3);
  game = board([], []);
  game.damageOpponent(0, 3);
  check('without a speed card there is no speed', game.speed, 0);
  game = board([], ['Amonkhet Raceway']);
  game.putLandFromHand(C.get('Amonkhet Raceway'));
  check('a Raceway entering starts our engines', game.speed, 1);
  game.isInOpponentsTurn = true;
  game.damageOpponent(0, 1);
  check(
    "...and an opponent's life loss in their turn doesn't raise it",
    game.speed,
    1,
  );
  game = board([], [], undefined, [], ['Muraganda Raceway']);
  game.speed = 4;
  check(
    'Muraganda Raceway at max speed taps for two',
    game.manaSourceKind(game.battlefield[0]),
    'C2',
  );
  game = board(
    [],
    ['Island'],
    undefined,
    [],
    ['Avishkar Raceway', 'Island', 'Island'],
  );
  game.speed = 4;
  const raceway = game.battlefield[0];
  check(
    "Avishkar Raceway can't tap to pay for its own {3}",
    game.activateAbility(raceway, 'draw'),
    false,
  );
  game.battlefield.push(
    Object.assign(new Permanent(C.get('Island'), C.get('Island').land), {
      sick: false,
    }),
  );
  check(
    '...with three other lands: discard a card, draw a card',
    [
      game.activateAbility(raceway, 'draw'),
      game.hand.length,
      game.graveyard.length,
    ],
    [true, 1, 1],
  );

  // ---- Toad
  game = board([TWENTY_TOED_TOAD], repeatName('Island', 20));
  check(
    'Twenty-Toed Toad with twenty cards in hand wins',
    (game.checkKill(), game.areOpponentsBeaten()),
    true,
  );
  game = board([TWENTY_TOED_TOAD], repeatName('Island', 19));
  check(
    '...with nineteen it does not',
    (game.checkKill(), game.areOpponentsBeaten()),
    false,
  );
  game = board([TWENTY_TOED_TOAD, 'Invisible Stalker', 'Spectral Sailor'], []);
  game.onAttack(game.battlefield.slice(7));
  check(
    'Twenty-Toed Toad: we attack with two other creatures: a counter on it and a card',
    [game.battlefield[6].counters, game.hand.length, game.areOpponentsBeaten()],
    [1, 1, false],
  );
  game = board(
    [TWENTY_TOED_TOAD, 'Invisible Stalker'],
    repeatName('Island', 19),
  );
  game.onAttack(game.battlefield.slice(6));
  check(
    '...attacking with it at nineteen cards: the card comes first, then it wins',
    game.areOpponentsBeaten(),
    true,
  );

  // ---- the AI's safety rule
  game = board([], [], repeatName('Island', 6));
  check(
    'no protection: the AI will not draw into the last 3 cards',
    [game.mayDraw(2), game.mayDraw(4)],
    [true, false],
  );
  game = board([LIVING_CONUNDRUM], [], repeatName('Island', 6));
  check(
    'Living Conundrum on the battlefield: drawing everything is fine',
    game.mayDraw(20),
    true,
  );
  game = board([LABORATORY_MANIAC], [], repeatName('Island', 6));
  check(
    'a win piece on the battlefield: drawing everything is the plan',
    game.mayDraw(20),
    true,
  );

  // ---- Slick Imitator copies a Windfall (Pontus: 15 cards in hand = 30 drawn, then the copy discards 30 and draws 60)
  game = board(
    [VNWXT, 'Slick Imitator'],
    ['Windfall', ...repeatName('Brainstorm', 14)],
    repeatName('Island', 300),
  );
  game.speed = 4;
  game.castInstantOrSorcery(C.get('Windfall'));
  check(
    'Windfall with 14 other cards at max speed, copied by Slick Imitator: 28 drawn, then 56',
    [game.hand.length, game.isOnBattlefield('Slick Imitator')],
    [56, false],
  );
  game = board(
    [VNWXT, LABORATORY_MANIAC],
    ['Flux', ...repeatName('Brainstorm', 14)],
    repeatName('Island', 25),
  );
  game.speed = 4;
  game.castInstantOrSorcery(C.get('Flux'));
  check(
    'Flux with a win piece out and a small library: the whole hand is refilled and the library runs out (win)',
    game.milled,
    true,
  );

  // ---- the Water Crystal makes blue spells cheaper
  game = board(['The Water Crystal'], []);
  check(
    'The Water Crystal: Pull from Tomorrow (X=3) costs one less',
    game.effectiveCost(
      C.get('Pull from Tomorrow'),
      C.Cost.parse('{U}{U}').withGeneric(3),
    ).manaValue,
    4,
  );

  return allPassed;
}
