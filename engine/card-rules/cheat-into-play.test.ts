/**
 * Checks of the cards that put a big creature into play or build a pile (Doomsday, Polymorph, Show and Tell, Proteus
 * Staff, Exhume), Haunted One's tap trigger with undying, Scion of Halaster's choice, Saw in Half's copies, Culling the
 * Weak, Gale's recast of a card from the graveyard and Expansion Algorithm. Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { resolveReanimationSpell } from '../game/reanimation';
import { Deck } from '../run/runner';
import { podSpec, seatPlayers } from '../pod/pod';
import { Cost } from '../cards/cards';
import { rulesOf } from './card-rules';
import { newGame, putOnBattlefield } from '../testing/test-games';

const GALE = 'Gale, Waterdeep Prodigy';

const names = (cards: C.CardDef[]) => cards.map((card) => card.name);

export function runCheatIntoPlayTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);
  const resolveSpell = (
    game: ReturnType<typeof newGame>,
    name: string,
    mode: string | null = null,
  ) =>
    rulesOf(C.get(name))!.resolve!(game, C.get(name), {
      fromGraveyard: false,
      mode,
    });

  {
    const game = newGame(allDecks);
    game.library = ['Island', 'Swamp', "Thassa's Oracle", 'Dark Ritual'].map(
      C.get,
    );
    game.graveyard = ['Force of Will', 'Brainstorm'].map(C.get);
    game.doomsdayPile = () => ['Force of Will', "Thassa's Oracle"].map(C.get);
    resolveSpell(game, 'Doomsday');
    check(
      'Doomsday: the pile (filled up to five from the rest) is the library, the rest is exiled, half life is lost',
      [
        names(game.library.slice(0, 2)),
        game.library.length,
        game.graveyard.length,
        game.exile.length,
        game.myLife,
      ],
      [['Force of Will', "Thassa's Oracle"], 5, 0, 1, 20],
    );
  }
  {
    const game = newGame(allDecks);
    game.library = ['Island', 'Island', 'Griselbrand', 'Island'].map(C.get);
    putOnBattlefield(game, 'Baral, Chief of Compliance');
    resolveSpell(game, 'Polymorph');
    check(
      'Polymorph: our creature dies, the first creature card revealed enters, the rest is shuffled back',
      [
        game.isOnBattlefield('Griselbrand'),
        game.isOnBattlefield('Baral, Chief of Compliance'),
        names(game.graveyard),
        game.library.length,
      ],
      [true, false, ['Baral, Chief of Compliance'], 3],
    );
  }
  {
    const game = newGame(allDecks);
    game.hand = ['Island', 'Griselbrand', 'Brainstorm'].map(C.get);
    resolveSpell(game, 'Show and Tell');
    check(
      'Show and Tell: the best permanent card from hand enters (not the instant)',
      [game.isOnBattlefield('Griselbrand'), names(game.hand)],
      [true, ['Island', 'Brainstorm']],
    );
  }
  {
    const game = newGame(allDecks);
    game.library = ['Island', 'Griselbrand', 'Island'].map(C.get);
    const staff = putOnBattlefield(game, 'Proteus Staff');
    const baral = putOnBattlefield(game, 'Baral, Chief of Compliance');
    game.step = 'main1';
    game.pool.U = 1;
    game.pool.C = 2;
    const isActivated = game.activateAbility(staff, 'proteus', [baral]);
    check(
      'Proteus Staff: our creature goes into the library, Griselbrand enters',
      [
        isActivated,
        game.isOnBattlefield('Griselbrand'),
        names(game.library).includes('Baral, Chief of Compliance'),
      ],
      [true, true, true],
    );
  }
  {
    // Springleaf Drum's cost taps a summoning-sick Gale: that also runs Haunted One's trigger
    const game = newGame(allDecks);
    game.commanderNames = [GALE];
    putOnBattlefield(game, 'Haunted One');
    putOnBattlefield(game, 'Springleaf Drum');
    const gale = putOnBattlefield(game, GALE);
    gale.sick = true;
    game.pay(Cost.parse('{U}'));
    game.runBecameTappedTriggers();
    check(
      'Haunted One: Springleaf Drum tapping Gale for its cost gives Gale undying',
      [gale.tapped, game.hasOwnKeyword(gale, 'undying')],
      [true, true],
    );
  }
  {
    const game = newGame(allDecks);
    game.commanderNames = [GALE];
    putOnBattlefield(game, 'Haunted One');
    const gale = putOnBattlefield(game, GALE);
    const snapcaster = putOnBattlefield(game, 'Snapcaster Mage');
    const elf = putOnBattlefield(game, 'Llanowar Elves');
    game.becameTapped(gale);
    check(
      'Haunted One: a commander that becomes tapped gives itself and creatures sharing a type +2/+0 and undying',
      [
        game.power(gale) - C.get(GALE).power,
        game.power(snapcaster) - C.get('Snapcaster Mage').power,
        game.power(elf) - C.get('Llanowar Elves').power,
        game.hasOwnKeyword(snapcaster, 'undying'),
        game.hasOwnKeyword(elf, 'undying'),
      ],
      [2, 2, 0, true, false],
    );
    game.dies(snapcaster);
    const returned = game.battlefield.find(
      (permanent) => permanent.card.name === 'Snapcaster Mage',
    );
    check(
      'Undying: the creature returns with a +1/+1 counter',
      returned?.counters,
      1,
    );
    if (returned) game.dies(returned);
    check(
      'Undying: with a +1/+1 counter it stays dead',
      game.isOnBattlefield('Snapcaster Mage'),
      false,
    );
  }
  {
    const game = newGame(allDecks);
    game.commanderNames = [GALE];
    putOnBattlefield(game, 'Scion of Halaster');
    putOnBattlefield(game, GALE);
    game.library = ['Island', 'Doomsday', 'Swamp'].map(C.get);
    game.cardToPutInGraveyardWithScion = (topTwo) => topTwo[0];
    game.draw(1);
    check(
      "Scion of Halaster: the deck's choice goes to the graveyard, the other is drawn",
      [names(game.graveyard), names(game.hand)],
      [['Island'], ['Doomsday']],
    );
  }
  {
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Hullbreaker Horror');
    const ring = putOnBattlefield(game, 'Sol Ring');
    game.ownPermanentToReturnWithHullbreaker = () => ring;
    game.weCastSpell(C.get('Lotus Petal'));
    check(
      "Hullbreaker Horror: a spell cast returns the permanent of ours the deck picks (a loop's Sol Ring) to hand",
      [game.isOnBattlefield('Sol Ring'), names(game.hand)],
      [false, ['Sol Ring']],
    );
  }
  {
    const game = newGame(allDecks);
    const archaeomancer = putOnBattlefield(game, 'Archaeomancer');
    game.graveyard = ['Dark Ritual', 'Brainstorm'].map(C.get);
    game.permanentChosenForSpell = archaeomancer;
    resolveSpell(game, 'Saw in Half');
    // (the copies enter after the spell is in the graveyard: casting.ts runs this step)
    game.runAfterSpellResolves();
    const tokens = game.battlefield.filter((permanent) => permanent.token);
    check(
      'Saw in Half: two token copies at half power and toughness, each with its enter trigger',
      [
        tokens.length,
        tokens.map((token) => game.power(token)),
        tokens.map((token) => game.toughness(token)),
        game.hand.length,
      ],
      [2, [1, 1], [1, 1], 2],
    );
    game.pool.B = 1;
    game.hand.push(C.get('Culling the Weak'));
    const isCast = game.castInstantOrSorcery(C.get('Culling the Weak'));
    check(
      'Culling the Weak: sacrifices a creature and adds BBBB',
      [isCast, game.pool.B, game.battlefield.filter((p) => p.token).length],
      [true, 4, 1],
    );
  }
  {
    const galeGame = (hand: string[], graveyard: string[]) => {
      const game = newGame(allDecks);
      putOnBattlefield(game, GALE);
      game.hand = hand.map(C.get);
      game.graveyard = graveyard.map(C.get);
      game.library = new Array(20).fill('Island').map(C.get);
      return game;
    };
    const probe = galeGame(['Gitaxian Probe'], ['Dark Ritual']);
    probe.pool.B = 1;
    probe.castInstantOrSorcery(C.get('Gitaxian Probe'));
    check(
      'Gale: Gitaxian Probe from hand recasts Dark Ritual from the graveyard (net +2 mana), which is then exiled',
      [probe.pool.B, names(probe.exile), names(probe.graveyard)],
      [3, ['Dark Ritual'], ['Gitaxian Probe']],
    );
    const ritual = galeGame(['Dark Ritual'], ['Gitaxian Probe']);
    ritual.pool.B = 1;
    ritual.castInstantOrSorcery(C.get('Dark Ritual'));
    check(
      'Gale: Dark Ritual from hand recasts Gitaxian Probe from the graveyard (it draws a card)',
      [names(ritual.exile), ritual.hand.length],
      [['Gitaxian Probe'], 1],
    );
    const tutor = galeGame(['Demonic Tutor'], ['Vampiric Tutor']);
    tutor.pool.B = 3;
    tutor.pool.U = 1;
    tutor.castInstantOrSorcery(C.get('Demonic Tutor'));
    check(
      'Gale: Demonic Tutor from hand recasts Vampiric Tutor from the graveyard, then it is exiled',
      names(tutor.exile),
      ['Vampiric Tutor'],
    );
  }
  {
    const game = newGame(allDecks);
    game.poison[0] = 1;
    resolveSpell(game, 'Expansion Algorithm', 'x=3');
    check(
      'Expansion Algorithm: proliferating 3 times adds 3 poison to an opponent that has some',
      [game.poison[0], game.poison[1]],
      [4, 0],
    );
  }
  {
    const spec = podSpec(
      allDecks,
      ['goldfish', 'kefka', 'etali', 'sisay'],
      5,
      {},
    );
    const table = seatPlayers(allDecks, spec, 1, false);
    table.startTurnLog(0);
    const [us, ...opponents] = table.games;
    for (const game of table.games) {
      game.battlefield = [];
      game.hand = [];
      game.graveyard = [];
    }
    us.graveyard = [C.get('Griselbrand')];
    for (const opponent of opponents) {
      opponent.hand = [C.get('Sol Ring')];
      opponent.graveyard = [C.get('Llanowar Elves')];
    }
    table.refreshView(0);
    resolveReanimationSpell(us, C.get('Exhume'));
    check(
      'Exhume in a pod: every player puts a creature card from their graveyard onto the battlefield',
      [
        us.isOnBattlefield('Griselbrand'),
        ...opponents.map((game) => game.isOnBattlefield('Llanowar Elves')),
      ],
      [true, true, true, true],
    );
    rulesOf(C.get('Show and Tell'))!.resolve!(us, C.get('Show and Tell'), {
      fromGraveyard: false,
      mode: null,
    });
    check(
      'Show and Tell in a pod: each opponent puts a permanent card from hand onto the battlefield',
      opponents.map((game) => game.isOnBattlefield('Sol Ring')),
      [true, true, true],
    );
  }

  let isRight = true;
  for (const [label, actual, expected] of checks) {
    if (JSON.stringify(actual) === JSON.stringify(expected)) continue;
    isRight = false;
    console.log(
      `FAIL ${label}\n  got      ${JSON.stringify(actual)}\n  expected ${JSON.stringify(expected)}`,
    );
  }
  console.log(
    isRight
      ? `Cheat-into-play checks: ${checks.length} ok`
      : 'Cheat-into-play checks: FAILED',
  );
  return isRight;
}
