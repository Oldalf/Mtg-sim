/**
 * Checks of the lands and cheap artifacts of the cEDH Gale decks: the snow basics (land types, not names), Undercity
 * Sewers' surveil, the fast and shock lands, Springleaf Drum (taps a creature, even a summoning-sick one), Mishra's
 * Bauble, Sensei's Divining Top and Otawara's channel.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Cost } from '../cards/cards';
import { Deck } from '../run/runner';
import { playLandCard } from '../game/land-play';
import { podSpec, seatPlayers } from '../pod/pod';
import { rulesOf } from './card-rules';
import { newGame, putOnBattlefield, TestGame } from './merged-cards.test';

const names = (cards: C.CardDef[]) => cards.map((card) => card.name);

function putBlueAndBlackGame(allDecks: Record<string, Deck>): TestGame {
  const game = newGame(allDecks);
  game.colors = ['U', 'B'];
  return game;
}

export function runCheapArtifactAndLandTests(
  allDecks: Record<string, Deck>,
): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const game = putBlueAndBlackGame(allDecks);
    game.library = [C.get('Snow-Covered Island')];
    game.hand = [C.get('Evolving Wilds')];
    playLandCard(game, game.hand[0], 'hand');
    check(
      'Evolving Wilds finds a Snow-Covered Island when it is the only basic Island',
      names(game.landsOnBattlefield().map((land) => land.card)),
      ['Snow-Covered Island'],
    );
  }
  {
    const game = putBlueAndBlackGame(allDecks);
    game.library = [C.get('Snow-Covered Swamp')];
    game.hand = [C.get('Polluted Delta')];
    playLandCard(game, game.hand[0], 'hand');
    check(
      'a fetch land for Island or Swamp finds a Snow-Covered Swamp',
      names(game.landsOnBattlefield().map((land) => land.card)),
      ['Snow-Covered Swamp'],
    );
  }
  {
    const game = putBlueAndBlackGame(allDecks);
    game.library = ['Island', 'Snow-Covered Island', 'Island', 'Swamp'].map(
      (name) => C.get(name),
    );
    rulesOf(C.get('Tainted Pact'))!.resolve!(game, C.get('Tainted Pact'), {
      fromGraveyard: false,
      mode: null,
    });
    check(
      'Tainted Pact: Snow-Covered Island is not the name Island, so it stops at the second Island, not at the Snow-Covered one',
      names(game.library),
      ['Swamp'],
    );
  }
  {
    const snowIsland = C.get('Snow-Covered Island').land!;
    check(
      'Snow-Covered Island is a basic Island that taps for {U}',
      [snowIsland.basic, snowIsland.island, snowIsland.mana],
      [true, true, 'U'],
    );
  }
  {
    const game = putBlueAndBlackGame(allDecks);
    let surveils = 0;
    game.scry = (_count: number, isSurveil = false) => {
      if (isSurveil) surveils += 1;
    };
    game.hand = [C.get('Undercity Sewers')];
    playLandCard(game, game.hand[0], 'hand');
    check(
      'Undercity Sewers: enters tapped and surveils 1',
      [game.landsOnBattlefield()[0].tapped, surveils],
      [true, 1],
    );
  }
  {
    const game = putBlueAndBlackGame(allDecks);
    const shores = C.get('Darkslick Shores');
    for (let i = 0; i < 2; i++) putOnBattlefield(game, 'Island');
    const withTwoOthers = game.entersTapped(shores);
    putOnBattlefield(game, 'Island');
    check(
      'Darkslick Shores: untapped with two other lands, tapped with three',
      [withTwoOthers, game.entersTapped(shores)],
      [false, true],
    );
  }
  {
    const game = putBlueAndBlackGame(allDecks);
    const lifeBefore = game.myLife;
    game.paysLifeForUntappedLand = () => true;
    game.hand = [C.get('Watery Grave')];
    playLandCard(game, game.hand[0], 'hand');
    check(
      'Watery Grave, 2 life paid: untapped; Underground Sea and Morphic Pool: untapped',
      [
        game.landsOnBattlefield()[0].tapped,
        lifeBefore - game.myLife,
        game.entersTapped(C.get('Underground Sea')),
        game.entersTapped(C.get('Morphic Pool')),
      ],
      [false, 2, false, false],
    );
    game.paysLifeForUntappedLand = () => false;
    check(
      'Watery Grave, no life paid: tapped',
      game.entersTapped(C.get('Watery Grave')),
      true,
    );
  }
  {
    // (no lands yet, a black card in hand: black is the colour we need)
    const landsAfterPlaying = (landName: string) => {
      const game = putBlueAndBlackGame(allDecks);
      const lifeBefore = game.myLife;
      game.battlefield = [];
      game.paysLifeForUntappedLand = () => true;
      game.library = ['Watery Grave', 'Swamp', 'Island'].map(C.get);
      game.hand = [landName, 'Dark Ritual'].map(C.get);
      playLandCard(game, game.hand[0], 'hand');
      const [land] = game.landsOnBattlefield();
      return [
        land.card.name,
        game.manaSourceKind(land),
        land.tapped,
        lifeBefore - game.myLife,
      ];
    };
    check(
      'Clearwater Pathway: its black face; Multiversal Passage: a Swamp for 2 life; Prismatic Vista: a basic',
      [
        landsAfterPlaying('Clearwater Pathway'),
        landsAfterPlaying('Multiversal Passage'),
        landsAfterPlaying('Prismatic Vista'),
      ],
      [
        ['Clearwater Pathway', 'B', false, 0],
        ['Multiversal Passage', 'B', false, 2],
        ['Swamp', 'B', false, 1],
      ],
    );
    check(
      'Sink into Stupor as a land: untapped for 3 life',
      landsAfterPlaying('Sink into Stupor'),
      ['Sink into Stupor', 'U', false, 3],
    );
  }
  {
    const game = putBlueAndBlackGame(allDecks);
    putOnBattlefield(game, 'Springleaf Drum');
    const withoutCreature = game.canPay(Cost.parse('{U}'));
    const sickCreature = putOnBattlefield(game, 'Birds of Paradise');
    sickCreature.sick = true;
    const withSickCreature = game.canPay(Cost.parse('{U}'));
    const isPaid = game.pay(Cost.parse('{U}'));
    check(
      'Springleaf Drum: no mana without an untapped creature; with a summoning-sick one it taps it for {U}',
      [withoutCreature, withSickCreature, isPaid, sickCreature.tapped],
      [false, true, true, true],
    );
  }
  {
    const game = putBlueAndBlackGame(allDecks);
    putOnBattlefield(game, 'Holdout Settlement');
    const colourlessAlone = game.canPay(Cost.parse('{1}'));
    const blueAlone = game.canPay(Cost.parse('{U}'));
    const creature = putOnBattlefield(game, 'Gran-Gran');
    creature.sick = true;
    const isPaid = game.pay(Cost.parse('{U}'));
    check(
      'Holdout Settlement: only {C} without an untapped creature; with one it taps it for {U}',
      [colourlessAlone, blueAlone, isPaid, creature.tapped],
      [true, false, true, true],
    );
  }
  {
    const game = putBlueAndBlackGame(allDecks);
    game.chosenCreatureType = () => 'Wizard';
    for (const name of ['Cavern of Souls', 'Island'])
      putOnBattlefield(game, name);
    const oracle = C.get("Thassa's Oracle");
    game.hand.push(oracle);
    const canPayForACounterspell = game.canPay(Cost.parse('{U}{U}'));
    const isOracleCast = game.castPermanent(oracle);
    check(
      "Cavern of Souls: its {U} pays for Thassa's Oracle (a Wizard), not for a {U}{U} counterspell",
      [canPayForACounterspell, isOracleCast],
      [false, true],
    );
  }
  {
    const game = putBlueAndBlackGame(allDecks);
    game.chosenCreatureType = () => 'Wizard';
    for (const name of ['Cavern of Souls', 'Swamp'])
      putOnBattlefield(game, name);
    check(
      "Cavern of Souls and a Swamp: Thassa's Oracle's second {U} is not paid",
      game.canPay(game.effectiveCost(C.get("Thassa's Oracle"))),
      false,
    );
  }
  {
    const game = putBlueAndBlackGame(allDecks);
    putOnBattlefield(game, 'Springleaf Drum');
    const cheapCreature = putOnBattlefield(game, 'Gran-Gran');
    const wantedCreature = putOnBattlefield(game, 'Gale, Waterdeep Prodigy');
    cheapCreature.sick = true;
    wantedCreature.sick = true;
    game.permanentToTapForCost = () => wantedCreature;
    game.pay(Cost.parse('{U}'));
    check(
      'Springleaf Drum: the deck chooses the creature to tap (GameCore.permanentToTapForCost)',
      [wantedCreature.tapped, cheapCreature.tapped],
      [true, false],
    );
  }
  {
    const game = putBlueAndBlackGame(allDecks);
    const bauble = putOnBattlefield(game, "Mishra's Bauble");
    const isActivated = game.activateAbility(bauble, 'look at the top card');
    const handBeforeUpkeep = game.hand.length;
    game.upkeep();
    check(
      "Mishra's Bauble: sacrificed, and draws a card at the next upkeep, not before",
      [
        isActivated,
        game.isOnBattlefield("Mishra's Bauble"),
        handBeforeUpkeep,
        game.hand.length,
      ],
      [true, false, 0, 1],
    );
    const secondBauble = putOnBattlefield(game, "Mishra's Bauble");
    game.activateAbility(secondBauble, 'look at the top card');
    game.opponentUpkeep();
    check(
      "Mishra's Bauble: also draws at an opponent's upkeep",
      game.hand.length,
      2,
    );
  }
  {
    const game = newGame(allDecks);
    game.library = ['Sol Ring', 'Mana Vault', 'Lotus Petal', 'Island'].map(
      (name) => C.get(name),
    );
    game.orderTopCardsOfLibrary = (cards) => cards.slice().reverse();
    putOnBattlefield(game, 'Island');
    const top = putOnBattlefield(game, "Sensei's Divining Top");
    game.activateAbility(top, 'look at the top three');
    check(
      "Sensei's Divining Top {1}: the deck orders the top three (here reversed)",
      names(game.library.slice(0, 3)),
      ['Lotus Petal', 'Mana Vault', 'Sol Ring'],
    );
    game.activateAbility(top, 'draw');
    check(
      "Sensei's Divining Top {T}: draws a card and goes on top of the library",
      [
        names(game.hand),
        game.isOnBattlefield("Sensei's Divining Top"),
        game.library[0].name,
      ],
      [['Lotus Petal'], false, "Sensei's Divining Top"],
    );
  }
  {
    const spec = podSpec(allDecks, ['sisay', 'gale', 'meren', 'aesi'], 17, {});
    const table = seatPlayers(allDecks, spec, 1, false);
    const sisay = table.games[0];
    const gale = table.games[1];
    sisay.battlefield = [];
    for (let i = 0; i < 3; i++) putOnBattlefield(sisay, 'Island');
    const galeCommander = gale.command[0].name;
    gale.takeCard(gale.command[0], 'command');
    putOnBattlefield(gale, galeCommander);
    const otawara = C.get('Otawara, Soaring City');
    sisay.hand = [otawara];
    table.startTurnLog(0);
    table.refreshView(0);
    const isChannelledWithThreeLands = sisay.activateFromHand(
      otawara,
      'bounce a permanent',
    );
    putOnBattlefield(sisay, 'Island');
    const isChannelled = sisay.activateFromHand(otawara, 'bounce a permanent');
    check(
      'Otawara channel {3}{U} in a pod: needs four mana, discards itself and bounces an opponent threat',
      [
        isChannelledWithThreeLands,
        isChannelled,
        names(sisay.graveyard),
        gale.isOnBattlefield(galeCommander),
      ],
      [false, true, ['Otawara, Soaring City'], false],
    );
  }
  {
    const game = putBlueAndBlackGame(allDecks);
    game.hand = [C.get('Otawara, Soaring City')];
    for (let i = 0; i < 4; i++) putOnBattlefield(game, 'Island');
    check(
      'Otawara channel in a goldfish game: no permanent to bounce, so it is not offered',
      game.activateFromHand(game.hand[0], 'bounce a permanent'),
      false,
    );
  }

  const wrong = checks
    .map(([label, actual, expected]): [string, string, string] => [
      label,
      JSON.stringify(actual),
      JSON.stringify(expected),
    ])
    .filter(([, actual, expected]) => actual !== expected)
    .map(
      ([label, actual, expected]) =>
        `${label}: ${actual}, expected ${expected}`,
    );
  const isGood = wrong.length === 0;
  console.log(
    `${isGood ? 'OK ' : 'BAD'} cheap artifacts and lands (Gale cEDH): ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
