/** Rules checks on hand-built boards. Run: npm run sim -- brigid --test */
import { firstMainPhaseTriggers } from '../../../engine/card-rules/card-rules';
import { UNTAP_BY_RETURNING } from '../../../engine/card-rules/untappers';
import * as C from '../../../engine/cards/cards';
import { Permanent } from '../../../engine/game/game-types';
import { stubTable } from '../../../engine/pod/stub-table';
import { Rng } from '../../../engine/util/rng';
import { CFG } from '../config';
import { BrigidGame } from '../game';
import {
  ARCHDRUIDS_CHARM,
  BRIGID,
  EMIEL,
  FINALE_OF_DEVASTATION,
  HYRAX_TOWER_SCOUT,
  SEEDCRADLE_WITCH,
  STAFF_OF_DOMINATION,
  UMBRAL_MANTLE,
  VILLAGE_BELL_RINGER,
  WALKING_BALLISTA,
} from '../cards';
import { nextComboStep } from '../combo';
import {
  completesLoop,
  endlessManaLoop,
  CREATURE_EMIEL_BLINKS,
} from '../../../engine/card-rules/brigid-combo';

/** A game on turn 6 with these lands (untapped). */
function emptyBoard(lands: string[] = [], library: string[] = []): BrigidGame {
  const game = new BrigidGame([], library, new Rng(1), { ...CFG });
  game.startTurn();
  game.turn = 6;
  for (const landName of lands) put(game, landName);
  return game;
}

/** Puts a card onto the battlefield, ready to tap (not summoning sick). */
function put(game: BrigidGame, cardName: string): Permanent {
  const card = C.get(cardName);
  const permanent = new Permanent(card, card.land);
  permanent.sick = false;
  game.putOntoBattlefield(permanent);
  return permanent;
}

/** Flipped Brigid and these other creatures. */
function comboBoard(otherNames: string[], extraNames: string[] = []) {
  const game = emptyBoard();
  const brigid = put(game, BRIGID);
  brigid.transformed = true;
  for (const name of [...otherNames, ...extraNames]) put(game, name);
  return { game, brigid };
}

/** `count` plain creatures that are not pieces of a loop. */
const bodies = (count: number) =>
  new Array<string>(count).fill('Llanowar Elves');
const repeat = (name: string, count: number) =>
  new Array<string>(count).fill(name);

export function runBrigidTests(): boolean {
  let allPassed = true;
  const check = (label: string, got: unknown, expect: unknown) => {
    const good = JSON.stringify(got) === JSON.stringify(expect);
    console.log(
      `${good ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expect)}`,
    );
    if (!good) allPassed = false;
  };
  const loopName = (game: BrigidGame) => endlessManaLoop(game)?.name ?? null;

  {
    const game = emptyBoard(['Forest']);
    const brigid = put(game, BRIGID);
    firstMainPhaseTriggers(game);
    check(
      'Brigid flips at the first main phase for {G}',
      [brigid.transformed, game.battlefield[0].tapped],
      [true, true],
    );
  }
  {
    const game = emptyBoard(['Plains']);
    const brigid = put(game, BRIGID);
    firstMainPhaseTriggers(game);
    check('Brigid does not flip without {G}', brigid.transformed, false);
  }
  {
    const game = emptyBoard(['Plains', 'Plains', 'Plains']);
    const brigid = C.get(BRIGID);
    game.command = [brigid];
    game.castPermanent(brigid, true);
    check(
      'Brigid enters: a 1/1 Kithkin token',
      game.battlefield.filter((permanent) => permanent.token).length,
      1,
    );
  }
  {
    const { game, brigid } = comboBoard(bodies(3));
    check(
      'flipped Brigid taps for one mana for each other creature',
      game.manaSourceKind(brigid),
      'A3',
    );
    brigid.sick = true;
    check(
      'Brigid summoning sick taps for no mana',
      game.manaSourceKind(brigid),
      null,
    );
    brigid.sick = false;
    brigid.transformed = false;
    check(
      'Brigid on her front face taps for no mana',
      game.manaSourceKind(brigid),
      null,
    );
  }
  {
    const staffBoard = (others: number) => {
      const { game } = comboBoard(bodies(others), [STAFF_OF_DOMINATION]);
      return loopName(game);
    };
    check(
      'Staff of Domination: endless mana with 5 other creatures',
      staffBoard(5),
      STAFF_OF_DOMINATION,
    );
    check('Staff of Domination: none with 4', staffBoard(4), null);
  }
  {
    const mantleBoard = (others: number, isEquipped: boolean) => {
      const { game } = comboBoard(bodies(others), [UMBRAL_MANTLE]);
      if (isEquipped)
        game.activateAbility(game.findPermanent(UMBRAL_MANTLE)!, 'equip');
      return loopName(game);
    };
    check(
      'Umbral Mantle equipped: endless mana with 4 other creatures',
      mantleBoard(4, true),
      UMBRAL_MANTLE,
    );
    check('Umbral Mantle equipped: none with 3', mantleBoard(3, true), null);
    check('Umbral Mantle not equipped: none', mantleBoard(4, false), null);
  }
  {
    const emielBoard = (others: number, blinker: string | null) => {
      const { game } = comboBoard(bodies(others), [
        EMIEL,
        ...(blinker ? [blinker] : []),
      ]);
      return endlessManaLoop(game) !== null;
    };
    // Emiel and the blinked creature count as creatures: 2 + 2 others = 4
    check(
      'Emiel and Village Bell-Ringer: endless mana with 4 other creatures',
      emielBoard(2, VILLAGE_BELL_RINGER),
      true,
    );
    check(
      'Emiel and Hyrax Tower Scout: endless mana with 4 other creatures',
      emielBoard(2, HYRAX_TOWER_SCOUT),
      true,
    );
    check(
      'Emiel and Bell-Ringer: none with 3 other creatures',
      emielBoard(1, VILLAGE_BELL_RINGER),
      false,
    );
    check('Emiel alone: none', emielBoard(5, null), false);
  }
  {
    const { game, brigid } = comboBoard(bodies(5), [STAFF_OF_DOMINATION]);
    brigid.sick = true;
    check('Brigid summoning sick: no loop', endlessManaLoop(game), null);
  }
  {
    // the untaps themselves, paid for real
    const { game, brigid } = comboBoard([]);
    const staff = put(game, STAFF_OF_DOMINATION);
    game.pool.G = 20;
    brigid.tapped = true;
    staff.tapped = true;
    game.activateAbility(staff, 'untap itself');
    game.activateAbility(staff, 'untap creature', [brigid]);
    check(
      'Staff untaps itself for {1}, then Brigid for {3} (and taps)',
      [brigid.tapped, staff.tapped, game.pool.G],
      [false, true, 16],
    );
  }
  {
    const { game, brigid } = comboBoard([]);
    const mantle = put(game, UMBRAL_MANTLE);
    game.activateAbility(mantle, 'equip');
    game.pool.G = 20;
    brigid.tapped = true;
    game.activateAbility(mantle, 'untap equipped creature');
    check(
      'Umbral Mantle: {3} untaps the equipped Brigid (+2/+2)',
      [brigid.tapped, game.pool.G, game.power(brigid)],
      [false, 17, 5],
    );
  }
  {
    const { game, brigid } = comboBoard([]);
    const emiel = put(game, EMIEL);
    const scout = put(game, HYRAX_TOWER_SCOUT);
    game.pool.G = 20;
    brigid.tapped = true;
    game.activateAbility(emiel, 'blink', [scout]);
    check(
      "Emiel's {3} blinks Hyrax Tower Scout, whose enter trigger untaps Brigid",
      [brigid.tapped, game.pool.G],
      [false, 17],
    );
  }
  {
    const { game, brigid } = comboBoard([]);
    const emiel = put(game, EMIEL);
    const bellRinger = put(game, VILLAGE_BELL_RINGER);
    game.pool.G = 20;
    brigid.tapped = true;
    emiel.tapped = true;
    game.activateAbility(emiel, 'blink', [bellRinger]);
    check(
      'Village Bell-Ringer entering untaps all our creatures',
      [brigid.tapped, emiel.tapped],
      [false, false],
    );
  }
  {
    const game = emptyBoard(repeat('Forest', 4));
    const ballista = C.get(WALKING_BALLISTA);
    game.hand = [ballista];
    game.castPermanentWithX(ballista, 4);
    const permanent = game.findPermanent(WALKING_BALLISTA)!;
    check(
      'Walking Ballista cast for {X}{X} with X = 2: two counters',
      permanent.counters,
      2,
    );
    game.activateAbility(permanent, 'ping');
    check(
      'Ballista pings: a counter off, 1 damage to an opponent',
      [permanent.counters, game.life.filter((life) => life < 40).length],
      [1, 1],
    );
    game.activateAbility(permanent, 'ping');
    check(
      'Ballista with its last counter removed dies',
      game.findPermanent(WALKING_BALLISTA) ?? null,
      null,
    );
  }
  {
    const game = emptyBoard(repeat('Forest', 12), [WALKING_BALLISTA]);
    const finale = C.get(FINALE_OF_DEVASTATION);
    game.hand = [finale];
    const elves = put(game, 'Llanowar Elves');
    game.castInstantOrSorceryWithX(finale, 10);
    const ballista = game.findPermanent(WALKING_BALLISTA);
    check(
      'Finale of Devastation at X = 10: Ballista with no counters, +10/+10 and haste for our creatures',
      [
        ballista?.counters,
        ballista && game.power(ballista),
        game.hasOwnKeyword(elves, 'haste'),
        game.power(elves),
      ],
      [0, 10, true, 11],
    );
  }
  {
    const game = emptyBoard(repeat('Forest', 12), [WALKING_BALLISTA]);
    const finale = C.get(FINALE_OF_DEVASTATION);
    game.hand = [finale];
    const elves = put(game, 'Llanowar Elves');
    game.castInstantOrSorceryWithX(finale, 2);
    check(
      'Finale of Devastation at X = 2: no bonus for our creatures',
      game.power(elves),
      1,
    );
  }
  {
    const { game } = comboBoard(bodies(5), [STAFF_OF_DOMINATION]);
    put(game, WALKING_BALLISTA);
    const step = nextComboStep(game);
    const didWin = step ? step() : false;
    check(
      'endless mana and Walking Ballista out: every opponent is pinged to 0 and the game is won',
      [didWin, game.life, game.hasWon()],
      [true, [0, 0, 0], true],
    );
  }
  {
    const { game } = comboBoard(bodies(5), [STAFF_OF_DOMINATION]);
    const ballista = C.get(WALKING_BALLISTA);
    game.library = [ballista];
    nextComboStep(game)!();
    check(
      'Staff of Domination with endless mana draws the library: Ballista to hand',
      game.hand.includes(ballista),
      true,
    );
  }
  {
    const { game } = comboBoard(bodies(5), [STAFF_OF_DOMINATION]);
    check(
      'no Ballista anywhere: no step of the combo (tutors in hand may find it)',
      nextComboStep(game),
      null,
    );
  }
  {
    const game = emptyBoard();
    const wanted = (count: number) =>
      game
        .piecesWanted()
        .slice(0, count)
        .map((piece) => piece.name);
    check(
      'tutors: no untapper at all, Umbral Mantle is wanted first',
      wanted(1),
      [UMBRAL_MANTLE],
    );
    put(game, EMIEL);
    check(
      'tutors: Emiel is out, a creature he can blink is wanted first',
      [
        wanted(1),
        game.wantedPiece([C.get(STAFF_OF_DOMINATION), C.get(HYRAX_TOWER_SCOUT)])
          ?.name,
      ],
      [[CREATURE_EMIEL_BLINKS.name], HYRAX_TOWER_SCOUT],
    );
    put(game, HYRAX_TOWER_SCOUT);
    check('tutors: an untapper is out, Walking Ballista is wanted', wanted(2), [
      WALKING_BALLISTA,
    ]);
  }
  {
    const { game } = comboBoard(bodies(5), [STAFF_OF_DOMINATION]);
    const attempt = game.winAttempt();
    check(
      'winAttempt names Brigid, the Staff and the Ballista',
      [attempt?.perms, attempt?.abilities],
      [
        [BRIGID, STAFF_OF_DOMINATION, WALKING_BALLISTA],
        [BRIGID, STAFF_OF_DOMINATION],
      ],
    );
  }
  {
    // with endless mana and Walking Ballista in the library: the new ways to find it
    const findsBallista = (extraNames: string[], handNames: string[]) => {
      const { game } = comboBoard(bodies(5), [
        STAFF_OF_DOMINATION,
        ...extraNames,
      ]);
      game.library = [...repeat('Forest', 20), WALKING_BALLISTA].map((name) =>
        C.get(name),
      );
      // (the Staff's own draw would find it first: this board's loop is the Staff, but its draw is tested above)
      game.battlefield = game.battlefield.filter(
        (permanent) => permanent.card.name !== STAFF_OF_DOMINATION,
      );
      put(game, UMBRAL_MANTLE);
      game.activateAbility(game.findPermanent(UMBRAL_MANTLE)!, 'equip');
      game.hand = handNames.map((name) => C.get(name));
      game.pool.G = 60;
      game.pool.W = 60;
      for (let step = 0; step < 40; step++) {
        const next = nextComboStep(game);
        if (!next || game.hand.some((card) => card.name === WALKING_BALLISTA))
          break;
        next();
      }
      return game.hand.some((card) => card.name === WALKING_BALLISTA);
    };
    check(
      "endless mana finds Ballista: Emiel blinks Ranger of Eos; Recruitment Officer digs; Archdruid's Charm; nothing",
      [
        findsBallista([EMIEL, 'Ranger of Eos'], []),
        findsBallista(['Recruitment Officer'], []),
        findsBallista([], [ARCHDRUIDS_CHARM]),
        findsBallista([], []),
      ],
      [true, true, true, false],
    );
  }
  {
    const { game, brigid } = comboBoard(bodies(5), [SEEDCRADLE_WITCH]);
    const witch = game.findPermanent(SEEDCRADLE_WITCH)!;
    game.pool.G = 20;
    game.pool.W = 20;
    const loop = endlessManaLoop(game)?.name;
    brigid.tapped = true;
    game.activateAbility(witch, 'untap one', [brigid]);
    check(
      'Seedcradle Witch: a loop with 5 other creatures; {2}{G}{W} untaps Brigid, the Witch stays untapped',
      [loop, brigid.tapped, witch.tapped, game.pool.G + game.pool.W],
      [SEEDCRADLE_WITCH, false, false, 36],
    );
  }
  {
    // before the loop: Stoneforge Mystic finds Umbral Mantle; Finale of Devastation fetches the missing Emiel at X = 4
    const game = emptyBoard(repeat('Plains', 8), [
      'Forest',
      UMBRAL_MANTLE,
      EMIEL,
      WALKING_BALLISTA,
    ]);
    game.hand = [C.get('Stoneforge Mystic')];
    game.castPermanent(game.hand[0]);
    const mantleInHand = game.hand.some((card) => card.name === UMBRAL_MANTLE);
    const finaleGame = emptyBoard(repeat('Forest', 8), [
      'Forest',
      EMIEL,
      WALKING_BALLISTA,
    ]);
    put(finaleGame, HYRAX_TOWER_SCOUT);
    finaleGame.hand = [C.get(FINALE_OF_DEVASTATION)];
    const finale = finaleGame
      .candidates(false)
      .find((candidate) => candidate.score === 70);
    finale?.action();
    check(
      'Stoneforge Mystic finds Umbral Mantle; Finale with Hyrax out fetches Emiel (X = 4)',
      [mantleInHand, finaleGame.isOnBattlefield(EMIEL)],
      [true, true],
    );
  }
  {
    // with endless mana: Silence is cast before the Ballista
    const { game } = comboBoard(bodies(5), [STAFF_OF_DOMINATION]);
    game.hand = [C.get(WALKING_BALLISTA), C.get('Silence')];
    game.pool.G = 60;
    game.pool.W = 60;
    nextComboStep(game)?.();
    const silenceFirst = [
      game.areOpponentsLockedOutOfSpells(),
      game.hand.map((card) => card.name),
    ];
    // the card that completes the loop: Umbral Mantle with 4 other creatures, not with 3
    const mantleCompletes = (creatureCount: number) =>
      completesLoop(
        comboBoard(bodies(creatureCount)).game,
        C.get(UMBRAL_MANTLE),
      );
    check(
      'endless mana: Silence before the Ballista; Umbral Mantle completes the loop with 4 other creatures, not 3',
      [silenceFirst, mantleCompletes(4), mantleCompletes(3)],
      [[true, [WALKING_BALLISTA]], true, false],
    );
  }
  {
    // Nature's Rhythm waits for the X that finds the missing Hyrax Tower Scout (Emiel out) instead of fetching an elf
    const rhythmOffered = (forestCount: number) => {
      const game = emptyBoard(repeat('Forest', forestCount), [
        'Llanowar Elves',
        HYRAX_TOWER_SCOUT,
      ]);
      put(game, EMIEL);
      game.hand = [C.get("Nature's Rhythm")];
      return game.candidates(false).some((candidate) => candidate.score === 72);
    };
    check(
      "Nature's Rhythm with Emiel out: not with 4 Forests (X = 2), cast with 5 (X = 3 for Hyrax)",
      [rhythmOffered(4), rhythmOffered(5)],
      [false, true],
    );
  }
  {
    // Quirion Ranger: return a Forest (a tapped one first), untap Brigid; once each turn
    const { game, brigid } = comboBoard([]);
    const ranger = put(game, 'Quirion Ranger');
    put(game, 'Forest');
    const tappedForest = put(game, 'Forest');
    tappedForest.tapped = true;
    brigid.tapped = true;
    const first = game.activateAbility(ranger, UNTAP_BY_RETURNING, [brigid]);
    brigid.tapped = true;
    const second = game.activateAbility(ranger, UNTAP_BY_RETURNING, [brigid]);
    check(
      'Quirion Ranger returns the tapped Forest and untaps Brigid, once each turn',
      [first, second, brigid.tapped, game.battlefield.includes(tappedForest)],
      [true, false, true, false],
    );
  }
  {
    // a pod: the piece that completes the loop weighs as the start of the win (above counter_any 85), not as a piece
    const mantleWeightSeen = (otherCreatureCount: number) => {
      const { game } = comboBoard(bodies(otherCreatureCount));
      game.hand = [C.get(UMBRAL_MANTLE)];
      game.pool.G = 3;
      let weightSeen = 0;
      game.arena = stubTable({
        counter: (_caster: unknown, spell: C.CardDef) => {
          if (spell.name === UMBRAL_MANTLE) weightSeen = game.podWeight(spell);
          return false;
        },
      });
      game.develop();
      return weightSeen;
    };
    check(
      'A pod: Umbral Mantle that completes the loop weighs 180, one that does not 80',
      [mantleWeightSeen(4), mantleWeightSeen(3)],
      [180, 80],
    );
  }
  return allPassed;
}
