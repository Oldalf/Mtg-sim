/**
 * Checks of the mana sources added for Sisay (cEDH, step 13 C2b): fetch lands, the lands with a cost or a count, the
 * fast mana, the mana creatures and what other permanents add or grant, and the Treasure makers.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Cost } from '../cards/cards';
import { HUMAN_SOLDIER, TREASURE } from '../cards/tokens';
import { playGoldfishOpponentsTurns } from '../game/turn';
import { Deck } from '../run/runner';
import { enterTriggerOfCommonCard, rulesOf } from './card-rules';
import { newGame, putOnBattlefield, TestGame } from './merged-cards.test';

const FIVE_COLOURS = ['W', 'U', 'B', 'R', 'G'];

export function runManaSourceTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);
  const fiveColourGame = (library: string[] = []): TestGame => {
    const game = newGame(allDecks, library);
    game.colors = FIVE_COLOURS.slice();
    return game;
  };
  const pays = (game: TestGame, cost: string) =>
    game.pay(Cost.parse(cost), false, true);
  const names = (cards: C.CardDef[]) => cards.map((card) => card.name);
  const battlefieldNames = (game: TestGame) =>
    game.battlefield.map((permanent) => permanent.card.name);

  {
    const game = fiveColourGame(['Volcanic Island']);
    game.hand = [C.get('Scalding Tarn')];
    game.playLand();
    const land = game.battlefield[0];
    check(
      'Scalding Tarn: 1 life, to the graveyard, finds a land with an Island or Mountain type, untapped',
      [land?.card.name, land?.tapped, game.myLife, names(game.graveyard)],
      ['Volcanic Island', false, 39, ['Scalding Tarn']],
    );
  }

  {
    const manaWith = (land: string, other: string | null) => {
      const game = fiveColourGame();
      putOnBattlefield(game, land);
      if (other) putOnBattlefield(game, other);
      return game.manaSourceKind(game.battlefield[0]);
    };
    check(
      'Gloomlake Verge taps for {U}, for {B} too with an Island or a Swamp; Tainted Wood for {C} without a Swamp',
      [
        manaWith('Gloomlake Verge', null),
        manaWith('Gloomlake Verge', 'Island'),
        manaWith('Gloomlake Verge', 'Swamp'),
        manaWith('Tainted Wood', 'Forest'),
        manaWith('Tainted Wood', 'Swamp'),
      ],
      ['U', 'U/B', 'U/B', 'C', 'B/G'],
    );
    check(
      'Spire of Industry makes any colour with an artifact, else {C}',
      [
        manaWith('Spire of Industry', null),
        manaWith('Spire of Industry', 'Sol Ring'),
      ],
      ['C', 'A'],
    );
  }

  {
    const game = fiveColourGame();
    putOnBattlefield(game, 'Selvala, Heart of the Wilds');
    const withoutGreen = game.manaSourceKind(game.battlefield[0]);
    game.pool.G = 1; // her ability costs {G}
    const alone = game.manaSourceKind(game.battlefield[0]);
    putOnBattlefield(game, 'Emiel the Blessed');
    const withEmiel = game.manaSourceKind(game.battlefield[0]);
    game.pool.G = 0;
    const paysWithoutGreen = pays(game, '{W}{U}{B}');
    putOnBattlefield(game, 'Forest');
    check(
      'Selvala: X mana of any colours, less her {G} (power 2: one; with a 4/4: three; none without a {G}), and with a Forest it pays {W}{U}{B}',
      [
        withoutGreen,
        alone,
        withEmiel,
        paysWithoutGreen,
        pays(game, '{W}{U}{B}'),
      ],
      [null, 'A', 'A3', false, true],
    );
  }

  {
    const game = fiveColourGame();
    putOnBattlefield(game, 'Sisay, Weatherlight Captain');
    const tender = putOnBattlefield(game, 'Bloom Tender');
    check(
      'Bloom Tender: one mana of each colour among our permanents (Sisay white, itself green)',
      [game.manaSourceKind(tender), pays(game, '{W}{G}')],
      ['+WG', true],
    );
  }

  {
    const game = fiveColourGame();
    const cradle = putOnBattlefield(game, "Gaea's Cradle");
    const withoutCreatures = game.manaSourceKind(cradle);
    for (const name of [
      'Birds of Paradise',
      'Bloom Tender',
      'Kinnan, Bonder Prodigy',
    ])
      putOnBattlefield(game, name).tapped = true;
    check(
      "Gaea's Cradle: {G} for each creature (none without creatures)",
      [withoutCreatures, pays(game, '{G}{G}{G}')],
      [null, true],
    );
  }

  {
    const game = fiveColourGame();
    putOnBattlefield(game, 'Ancient Tomb');
    check(
      'Ancient Tomb: {C}{C} and 2 damage to us',
      [pays(game, '{2}'), game.myLife],
      [true, 38],
    );
  }

  {
    /** Can we pay this at this much life, and how much is left? */
    const paysAtLife = (life: number, sources: string[], cost: string) => {
      const game = fiveColourGame();
      for (const name of sources) putOnBattlefield(game, name);
      game.myLife = life;
      return [pays(game, cost), game.myLife];
    };
    check(
      'a source whose damage would kill us is not tapped (Ancient Tomb, City of Brass, Talisman of Creativity)',
      [
        paysAtLife(3, ['Ancient Tomb'], '{2}'),
        paysAtLife(2, ['Ancient Tomb'], '{2}'),
        paysAtLife(2, ['City of Brass'], '{U}'),
        paysAtLife(1, ['City of Brass'], '{U}'),
        paysAtLife(1, ['Talisman of Creativity'], '{U}'),
      ],
      [
        [true, 1],
        [false, 2],
        [true, 1],
        [false, 1],
        [false, 1],
      ],
    );
    check(
      'the damage of one payment adds up, and another source is found for it',
      [
        paysAtLife(3, ['Ancient Tomb', 'City of Brass'], '{2}{U}'),
        paysAtLife(4, ['Ancient Tomb', 'City of Brass'], '{2}{U}'),
        paysAtLife(1, ['City of Brass', 'Island'], '{U}'),
      ],
      [
        [false, 3],
        [true, 1],
        [true, 1],
      ],
    );
    check(
      'a pain land still makes {C} at 1 life, but no colour',
      [
        paysAtLife(1, ['Underground River'], '{1}'),
        paysAtLife(1, ['Underground River'], '{U}'),
      ],
      [
        [true, 1],
        [false, 1],
      ],
    );
  }

  {
    const playsFetchAtLife = (life: number) => {
      const game = fiveColourGame(['Island']);
      game.myLife = life;
      game.hand = [C.get('Polluted Delta')];
      game.playLand();
      return [game.myLife, game.hand.length];
    };
    check(
      'a fetch land is not cracked for our last life',
      [playsFetchAtLife(2), playsFetchAtLife(1)],
      [
        [1, 0],
        [1, 1],
      ],
    );
  }

  {
    const game = fiveColourGame();
    putOnBattlefield(game, 'Tarnished Citadel');
    const paidRed = pays(game, '{R}');
    const lifeAfterRed = game.myLife;
    check(
      'Tarnished Citadel: a colour costs 3 life',
      [paidRed, lifeAfterRed],
      [true, 37],
    );
  }

  {
    const game = fiveColourGame();
    game.turn = 3;
    const onTurnThree = game.entersTapped(C.get('Starting Town'));
    game.turn = 4;
    check(
      'Starting Town: untapped on our first three turns, tapped after',
      [onTurnThree, game.entersTapped(C.get('Starting Town'))],
      [false, true],
    );
  }

  {
    const game = fiveColourGame();
    const vault = putOnBattlefield(game, 'Mana Vault');
    const paid = pays(game, '{3}');
    game.beginNewTurn();
    check(
      "Mana Vault: {C}{C}{C}, and it doesn't untap in our untap step",
      [paid, vault.tapped],
      [true, true],
    );
  }

  {
    const game = fiveColourGame();
    putOnBattlefield(game, 'Lotus Petal');
    check(
      'Lotus Petal: one mana of any colour, sacrificed',
      [pays(game, '{R}'), battlefieldNames(game), names(game.graveyard)],
      [true, [], ['Lotus Petal']],
    );
  }

  {
    const game = fiveColourGame();
    putOnBattlefield(game, 'Tinder Wall').sick = true;
    check(
      'Tinder Wall: sacrificed for {R}{R} the turn it enters (no {T} in the cost)',
      [pays(game, '{R}{R}'), battlefieldNames(game), names(game.graveyard)],
      [true, [], ['Tinder Wall']],
    );
  }

  {
    const game = fiveColourGame();
    putOnBattlefield(game, 'Birds of Paradise').sick = true;
    putOnBattlefield(game, 'Wild Cantor').sick = true;
    check(
      'Wild Cantor: sacrificed for one mana of any colour the turn it enters; Birds of Paradise, summoning sick, makes none',
      [pays(game, '{B}'), battlefieldNames(game), pays(game, '{G}')],
      [true, ['Birds of Paradise'], false],
    );
  }

  {
    const game = fiveColourGame();
    game.colors = ['R', 'G'];
    const diamond = putOnBattlefield(game, "Lion's Eye Diamond");
    game.hand = [C.get('Force of Will'), C.get('Volcanic Island')];
    const isPaymentSource = game.manaSourceKind(diamond) !== null;
    game.activateAbility(diamond, 'mana');
    check(
      "Lion's Eye Diamond: no source for a payment; activated, the hand is discarded and it is sacrificed for {R}{R}{R}",
      [
        isPaymentSource,
        game.hand.length,
        names(game.graveyard).sort(),
        game.pool.R,
      ],
      [false, 0, ['Force of Will', "Lion's Eye Diamond", 'Volcanic Island'], 3],
    );
  }

  {
    const game = fiveColourGame();
    const city = putOnBattlefield(game, 'City of Traitors');
    const paysTwo = game.canPay(Cost.parse('{2}'));
    game.hand = [C.get('Forest')];
    game.playLand();
    check(
      'City of Traitors: {C}{C}; when we play another land it is tapped for {C}{C} first, then sacrificed',
      [paysTwo, game.battlefield.includes(city), game.pool.C],
      [true, false, 2],
    );
  }

  {
    const game = fiveColourGame();
    game.resolve(C.get('Strike It Rich'));
    check('Strike It Rich: a Treasure', battlefieldNames(game), [
      TREASURE.name,
    ]);
  }

  {
    const game = fiveColourGame();
    game.hand = [C.get('Force of Will'), C.get('Volcanic Island')];
    const mox = putOnBattlefield(game, 'Chrome Mox');
    enterTriggerOfCommonCard(game, mox);
    check(
      'Chrome Mox: imprints a coloured nonland card from hand and taps for its colour',
      [names(game.hand), names(game.exile), game.manaSourceKind(mox)],
      [['Volcanic Island'], ['Force of Will'], 'U'],
    );
  }

  {
    const game = fiveColourGame();
    game.hand = [C.get('Volcanic Island')];
    const mox = putOnBattlefield(game, 'Mox Diamond');
    enterTriggerOfCommonCard(game, mox);
    const withLand = [
      names(game.hand),
      names(game.graveyard),
      battlefieldNames(game),
    ];
    const emptyHanded = fiveColourGame();
    const lonelyMox = putOnBattlefield(emptyHanded, 'Mox Diamond');
    enterTriggerOfCommonCard(emptyHanded, lonelyMox);
    check(
      'Mox Diamond: discards a land card; with none it goes to the graveyard',
      [withLand, battlefieldNames(emptyHanded), names(emptyHanded.graveyard)],
      [[[], ['Volcanic Island'], ['Mox Diamond']], [], ['Mox Diamond']],
    );
  }

  {
    const tapped = fiveColourGame();
    tapped.hand = [C.get('Stomping Ground')];
    tapped.playLand();
    const untapped = fiveColourGame();
    untapped.hand = [C.get('Stomping Ground')];
    untapped.paysLifeForUntappedLand = () => true;
    untapped.playLand();
    check(
      'Stomping Ground: tapped when its mana is not wanted; untapped for 2 life when the deck pays',
      [
        [tapped.battlefield[0]?.tapped, tapped.myLife],
        [untapped.battlefield[0]?.tapped, untapped.myLife],
      ],
      [
        [true, 40],
        [false, 38],
      ],
    );
  }

  {
    const game = fiveColourGame();
    const vein = putOnBattlefield(game, 'Crystal Vein');
    const ability = rulesOf(vein.card)!.activatedAbilities![0];
    const made = ability.manaMade!(game, vein);
    game.activateAbility(vein, ability.name);
    check(
      'Crystal Vein: {T}, sacrifice it for {C}{C}',
      [made, game.pool.C, names(game.graveyard)],
      [{ C: 2 }, 2, ['Crystal Vein']],
    );
  }

  {
    const game = fiveColourGame();
    const amber = putOnBattlefield(game, 'Mox Amber');
    const alone = game.manaSourceKind(amber);
    putOnBattlefield(game, 'Sisay, Weatherlight Captain');
    putOnBattlefield(game, 'Kinnan, Bonder Prodigy');
    check(
      'Mox Amber: a colour among our legendary creatures and planeswalkers (none alone)',
      [alone, game.manaSourceKind(amber)],
      [null, 'W/U/G'],
    );
  }

  {
    const game = fiveColourGame();
    const opal = putOnBattlefield(game, 'Mox Opal');
    putOnBattlefield(game, 'Sol Ring');
    const withTwo = game.manaSourceKind(opal);
    putOnBattlefield(game, 'Mana Vault');
    check(
      'Mox Opal: any colour with three artifacts out',
      [withTwo, game.manaSourceKind(opal)],
      [null, 'A'],
    );
  }

  {
    const game = fiveColourGame();
    putOnBattlefield(game, 'Kinnan, Bonder Prodigy').tapped = true;
    putOnBattlefield(game, 'Sol Ring');
    check(
      'Kinnan: Sol Ring makes one {C} more ({3} from Sol Ring alone)',
      pays(game, '{3}'),
      true,
    );
  }

  {
    const game = fiveColourGame();
    putOnBattlefield(game, 'Badgermole Cub').tapped = true;
    putOnBattlefield(game, 'Birds of Paradise');
    check(
      'Badgermole Cub: a creature tapped for mana adds one more {G} ({W}{G} from Birds alone)',
      pays(game, '{W}{G}'),
      true,
    );
  }

  {
    const game = fiveColourGame();
    const sisay = putOnBattlefield(game, 'Sisay, Weatherlight Captain');
    const withoutGranter = game.manaSourceKind(sisay);
    putOnBattlefield(game, 'Esika, God of the Tree').tapped = true;
    const withEsika = game.manaSourceKind(sisay);
    const elf = putOnBattlefield(game, 'Formidable Speaker');
    const elfWithEsika = game.manaSourceKind(elf);
    putOnBattlefield(game, 'Cryptolith Rite');
    check(
      'Esika: other legendary creatures tap for any colour; Cryptolith Rite: every creature',
      [withoutGranter, withEsika, elfWithEsika, game.manaSourceKind(elf)],
      [null, 'A', null, 'A'],
    );
  }

  {
    const game = fiveColourGame();
    putOnBattlefield(game, 'Relic of Legends').tapped = true;
    const sisay = putOnBattlefield(game, 'Sisay, Weatherlight Captain');
    sisay.sick = true;
    check(
      'Relic of Legends: tapping a legendary creature is a cost, so one that just arrived pays {R}',
      [pays(game, '{R}'), sisay.tapped],
      [true, true],
    );
  }

  {
    const game = fiveColourGame();
    const shaman = putOnBattlefield(game, 'Deathrite Shaman');
    const withoutLand = game.manaSourceKind(shaman);
    game.graveyard = [C.get('Scalding Tarn')];
    check(
      'Deathrite Shaman: exiles a land card from our graveyard for any colour',
      [withoutLand, pays(game, '{B}'), names(game.exile)],
      [null, true, ['Scalding Tarn']],
    );
  }

  {
    // a planner check pays for a ritual as a test inside a snapshot: Deathrite Shaman's land stays in the graveyard
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Deathrite Shaman');
    game.graveyard = [C.get('Scalding Tarn')];
    game.hand = [C.get('Dark Ritual')];
    const bigSpell = {
      score: 100,
      cost: new Cost(0, 0, 3),
      isInstantOrSorcery: false,
      action: () => true,
    };
    const rituals = game.ritualCandidates([bigSpell]);
    check(
      'a ritual checked by the planner leaves the graveyard and exile alone (Deathrite Shaman)',
      [rituals.length, names(game.graveyard), names(game.exile)],
      [1, ['Scalding Tarn'], []],
    );
  }

  {
    const game = fiveColourGame();
    const tithe = putOnBattlefield(game, 'Smothering Tithe');
    rulesOf(tithe.card)!.onOpponentUpkeep!(game, tithe, 0);
    check(
      "Smothering Tithe: a Treasure at each opponent's draw (they never pay)",
      game.battlefield.filter((permanent) => permanent.card === TREASURE)
        .length,
      1,
    );
  }

  {
    // two of the three goldfish opponents cast a noncreature spell and a second spell each turn (busy_opponents)
    const game = fiveColourGame();
    game.library = ['Swan Song', 'Swan Song', 'Island'].map((name) =>
      C.get(name),
    );
    game.config.busy_opponents = 2;
    putOnBattlefield(game, 'Lotho, Corrupt Shirriff');
    putOnBattlefield(game, 'The Queen of Dale');
    game.hand = [];
    const count = (card: C.CardDef) =>
      game.battlefield.filter((permanent) => permanent.card === card).length;
    game.turn = 2;
    playGoldfishOpponentsTurns(game);
    const beforeTurnThree = [count(TREASURE), count(HUMAN_SOLDIER)];
    game.turn = 3;
    const lifeBefore = game.myLife;
    playGoldfishOpponentsTurns(game);
    check(
      'busy_opponents 2, from our turn 3: Lotho makes 2 Treasures (2 life), The Queen of Dale recruits twice (Human Soldiers for the nonlands discarded)',
      [
        beforeTurnThree,
        count(TREASURE),
        lifeBefore - game.myLife,
        count(HUMAN_SOLDIER),
        names(game.graveyard),
      ],
      [[0, 0], 2, 2, 2, ['Swan Song', 'Swan Song']],
    );
  }

  {
    const game = fiveColourGame();
    game.config.busy_opponents = 2;
    putOnBattlefield(game, 'The Cabbage Merchant');
    game.turn = 3;
    playGoldfishOpponentsTurns(game);
    playGoldfishOpponentsTurns(game);
    const foods = game.foodsOnBattlefield().length;
    const paysThree = pays(game, '{W}{U}{B}');
    const paysTwo = pays(game, '{W}{U}');
    game.takeFromBattlefield(game.battlefield[0]); // the Merchant leaves
    for (const permanent of game.battlefield) permanent.tapped = false;
    check(
      'The Cabbage Merchant: a Food for each busy opponent; four Foods make two mana, not three; none without him',
      [foods, paysThree, paysTwo, pays(game, '{W}')],
      [4, false, true, false],
    );
  }

  {
    const withSource = (land: string, cost: string) => {
      const game = fiveColourGame();
      putOnBattlefield(game, land);
      return pays(game, cost);
    };
    check(
      '{R/G} (Wild Cantor): one Mountain or one Forest, not an Island',
      ['Mountain', 'Forest', 'Island'].map((land) => withSource(land, '{R/G}')),
      [true, true, false],
    );
    check(
      '{B/G}{B/G}: a Swamp and a Forest',
      (() => {
        const game = fiveColourGame();
        putOnBattlefield(game, 'Forest');
        putOnBattlefield(game, 'Swamp');
        return pays(game, '{B/G}{B/G}');
      })(),
      true,
    );
    check(
      "a hybrid card is both its colours, a Phyrexian card one: Deathrite Shaman, Mental Misstep, Dismember (not blue, so Force of Will can't exile it)",
      [
        C.coloursOf(C.get('Deathrite Shaman')),
        C.coloursOf(C.get('Mental Misstep')),
        C.get('Dismember').isBlue,
      ],
      [['B', 'G'], ['U'], false],
    );
  }

  {
    const game = fiveColourGame();
    const paidWithLife = pays(game, '{G/P}');
    const lifeAfter = game.myLife;
    game.myLife = 2;
    const atTwoLife = pays(game, '{G/P}');
    putOnBattlefield(game, 'Forest');
    check(
      '{G/P}: 2 life without mana, never our last 2; then a Forest pays it',
      [paidWithLife, lifeAfter, atTwoLife, pays(game, '{G/P}'), game.myLife],
      [true, 38, false, true, 2],
    );
  }

  {
    const game = newGame(allDecks);
    game.colors = ['U', 'B', 'R'];
    const vivi = putOnBattlefield(game, 'Vivi Ornitier');
    vivi.sick = true;
    const kindAtPowerZero = game.manaSourceKind(vivi);
    game.addCounters(vivi, 2);
    const paysBlack = game.canPay(Cost.parse('{B}'));
    const kindInOpponentsTurn = (() => {
      game.isInOpponentsTurn = true;
      const kind = game.manaSourceKind(vivi);
      game.isInOpponentsTurn = false;
      return kind;
    })();
    const paidBlueAndRed = pays(game, '{U}{R}');
    const kindAfterUse = game.manaSourceKind(vivi);
    game.clearUsesThisTurn();
    check(
      "Vivi Ornitier: no mana at power 0; at power 2 (the turn she entered) {U}{R} once a turn, untapped, never {B}, not in an opponent's turn; usable again the next turn",
      [
        kindAtPowerZero,
        paysBlack,
        kindInOpponentsTurn,
        paidBlueAndRed,
        vivi.tapped,
        kindAfterUse,
        game.manaSourceKind(vivi) !== null,
      ],
      [null, false, null, true, false, null, true],
    );
  }

  {
    const game = fiveColourGame();
    const lumberjack = putOnBattlefield(game, 'Orcish Lumberjack');
    putOnBattlefield(game, 'Taiga');
    const activated = game.activateAbility(lumberjack, 'mana');
    check(
      'Orcish Lumberjack: the untapped Forest makes its mana, then is sacrificed for 3 more',
      [
        activated,
        battlefieldNames(game),
        names(game.graveyard),
        pays(game, '{3}{R}'),
      ],
      [true, ['Orcish Lumberjack'], ['Taiga'], true],
    );
  }

  {
    const game = fiveColourGame();
    const ogre = putOnBattlefield(game, 'Treasonous Ogre');
    ogre.sick = true;
    game.myLife = 19;
    const activated = game.activateAbility(ogre, 'mana 3');
    const tooMuch = game.activateAbility(ogre, 'mana 1');
    check(
      'Treasonous Ogre: 9 life for {R}{R}{R} while summoning sick, never below 10 life',
      [activated, tooMuch, game.myLife, game.pool.R],
      [true, false, 10, 3],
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
    `${isGood ? 'OK ' : 'BAD'} mana sources (Sisay, C2b): ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
