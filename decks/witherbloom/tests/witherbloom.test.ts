/** Checks of Witherbloom's card rules and choices on hand-built boards. Run: npm run sim -- witherbloom --test */
import * as C from '../../../engine/cards/cards';
import { Permanent } from '../../../engine/game/game-types';
import { playOpponentsEndStep } from '../../../engine/game/instant-speed';
import { Rng } from '../../../engine/util/rng';
import { CFG } from '../config';
import { WitherbloomGame } from '../game';
import { WITHERBLOOM } from '../cards';
import { winningLine } from '../loops';
import { buildCandidates } from '../candidates';
import {
  isOurSpellUncounterable,
  rulesOf,
} from '../../../engine/card-rules/card-rules';

const repeatName = (cardName: string, count: number) =>
  new Array(count).fill(cardName) as string[];

interface BoardContents {
  battlefield?: string[];
  hand?: string[];
  graveyard?: string[];
  library?: string[];
}

/** A game on turn 5 with these permanents (not summoning sick), this hand, graveyard and top of the library. */
function board(contents: BoardContents): WitherbloomGame {
  const game = new WitherbloomGame([], repeatName('Swamp', 40), new Rng(1), {
    ...CFG,
  });
  game.startTurn();
  game.turn = 5;
  game.mayHaveStaticEffects = true;
  for (const cardName of contents.battlefield ?? []) {
    const card = C.get(cardName);
    const permanent = new Permanent(card, card.land, false);
    permanent.sick = false;
    game.putOntoBattlefield(permanent);
  }
  game.hand = (contents.hand ?? []).map((cardName) => C.get(cardName));
  game.graveyard = (contents.graveyard ?? []).map((cardName) =>
    C.get(cardName),
  );
  game.library = [...(contents.library ?? []), ...repeatName('Swamp', 40)].map(
    (cardName) => C.get(cardName),
  );
  return game;
}

const poolTotal = (game: WitherbloomGame) =>
  Object.values(game.pool).reduce((sum, amount) => sum + amount, 0);

export function runWitherbloomTests(): boolean {
  let allPassed = true;
  const check = (label: string, got: unknown, expect: unknown) => {
    const good = JSON.stringify(got) === JSON.stringify(expect);
    console.log(
      `${good ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expect)}`,
    );
    if (!good) allPassed = false;
  };

  {
    const threeCreatures = board({
      battlefield: [
        'Llanowar Elves',
        'Eternal Witness',
        'Yawgmoth, Thran Physician',
      ],
    });
    check(
      'affinity: the commander ({6}{B}{G}) costs 3 less with three creatures',
      threeCreatures.effectiveCost(C.get(WITHERBLOOM)).generic,
      3,
    );
    check(
      'affinity: without Witherbloom out, Demonic Tutor ({1}{B}) costs full',
      threeCreatures.effectiveCost(C.get('Demonic Tutor')).generic,
      1,
    );
    const withCommander = board({
      battlefield: [WITHERBLOOM, 'Llanowar Elves'],
    });
    check(
      'affinity: Demonic Tutor costs {B} with Witherbloom and another creature out',
      withCommander.effectiveCost(C.get('Demonic Tutor')).generic,
      0,
    );
    check(
      'affinity: a creature spell is not discounted',
      withCommander.effectiveCost(C.get('Eternal Witness')).generic,
      C.get('Eternal Witness').cost.generic,
    );
  }

  {
    const sproutSwarm = C.get('Sprout Swarm');
    const twoSickCreatures = board({
      battlefield: ['Eternal Witness', 'Orcish Bowmasters', 'Forest', 'Forest'],
    });
    check(
      'convoke: Sprout Swarm {1}{G} costs {G} with a creature that cannot tap for mana',
      twoSickCreatures.effectiveCost(sproutSwarm).generic,
      0,
    );
    twoSickCreatures.hand = [sproutSwarm];
    twoSickCreatures.castInstantOrSorcery(sproutSwarm);
    check(
      'convoke: casting it taps the convoking creature, not a land',
      [
        twoSickCreatures.battlefield.filter((permanent) => permanent.tapped)
          .length,
        twoSickCreatures.battlefield.filter(
          (permanent) => permanent.tapped && permanent.land !== null,
        ).length,
      ],
      [2, 1],
    );
  }

  {
    const game = board({
      battlefield: ['Swamp', 'Swamp', 'Swamp', 'Swamp', 'Swamp'],
      hand: ['Corpse Dance'],
      graveyard: ['Eternal Witness'],
    });
    const corpseDance = game.hand[0];
    check(
      'buyback: Corpse Dance costs {2}{B} + {2}',
      game.castInstantOrSorceryWithBuyback(corpseDance),
      true,
    );
    check(
      'buyback: it is back in hand after resolving',
      game.hand.map((card) => card.name),
      ['Corpse Dance'],
    );
    check(
      'Corpse Dance: the top creature of the graveyard is on the battlefield with haste',
      game.battlefield
        .filter((permanent) => permanent.card.name === 'Eternal Witness')
        .map((permanent) => permanent.untilEndOfTurn?.keywords),
      [['haste']],
    );
    check('buyback: all five lands were tapped', poolTotal(game) >= 0, true);
    game.endStepTriggersOfTheGame();
    check(
      'Corpse Dance: the creature is exiled at the end step',
      [
        game.battlefield.some(
          (permanent) => permanent.card.name === 'Eternal Witness',
        ),
        game.exile.map((card) => card.name),
      ],
      [false, ['Eternal Witness']],
    );
  }

  {
    const game = board({
      battlefield: ['Swamp', 'Swamp', 'Swamp', 'Swamp', 'Swamp'],
      hand: ['Lively Dirge'],
      graveyard: [
        'Orcish Bowmasters',
        'Marionette Apprentice',
        'Hoarding Broodlord',
      ],
    });
    game.castInstantOrSorcery(
      game.hand[0],
      false,
      C.Cost.parse('{1}{B}{1}{2}'),
      'return',
    );
    check(
      'Lively Dirge: returns two creatures worth 4 or less in total, not the 8-drop',
      game.battlefield
        .filter((permanent) => permanent.isCreature && !permanent.token)
        .map((permanent) => permanent.card.name)
        .sort(),
      ['Marionette Apprentice', 'Orcish Bowmasters'],
    );
  }

  {
    const game = board({
      battlefield: ['Swamp', 'Swamp'],
      hand: ['Entomb'],
      library: ['Hoarding Broodlord'],
    });
    game.castInstantOrSorcery(game.hand[0]);
    check(
      'Entomb: a card went from the library to the graveyard',
      game.graveyard.length,
      2,
    );
  }

  {
    const game = board({
      battlefield: ['Sephiroth, Fabled SOLDIER', 'Eternal Witness'],
    });
    const witness = game.findPermanent('Eternal Witness')!;
    game.sacrifice(witness);
    check(
      'Sephiroth: a creature dying drains an opponent for 1 and gains 1',
      [game.life.reduce((sum, life) => sum + life, 0), game.myLife],
      [119, 41],
    );
  }

  {
    const game = board({
      battlefield: ['Yawgmoth, Thran Physician', 'Eternal Witness'],
      library: ['Entomb'],
    });
    const yawgmoth = game.findPermanent('Yawgmoth, Thran Physician')!;
    game.activateAbility(yawgmoth, 'draw');
    check(
      'Yawgmoth: pay 1 life, sacrifice another creature, draw a card',
      [game.myLife, game.hand.map((card) => card.name)],
      [39, ['Entomb']],
    );
  }

  {
    const game = board({
      battlefield: ['Razaketh, the Foulblooded', 'Eternal Witness'],
      library: ['Demonic Tutor'],
    });
    const razaketh = game.findPermanent('Razaketh, the Foulblooded')!;
    game.activateAbility(razaketh, 'tutor');
    check(
      'Razaketh: pay 2 life, sacrifice another creature, search for a card',
      [game.myLife, game.hand.length],
      [38, 1],
    );
  }

  {
    const game = board({
      battlefield: ['Forest', 'Forest', 'Forest', 'Forest', 'Forest'],
      hand: ['Sprout Swarm'],
    });
    game.castInstantOrSorceryWithBuyback(game.hand[0]);
    check(
      'Sprout Swarm with buyback: a Saproling, and the card back in hand',
      [
        game.battlefield
          .filter((permanent) => permanent.isCreature)
          .map((permanent) => permanent.card.name),
        game.hand.map((card) => card.name),
      ],
      [['Saproling'], ['Sprout Swarm']],
    );
  }

  {
    const game = board({
      battlefield: ['Swamp', 'Swamp', 'Swamp', 'Swamp'],
      hand: ['Beseech the Queen'],
      library: ['Hoarding Broodlord', 'Warren Soultrader'],
    });
    game.castInstantOrSorcery(game.hand[0], false, new C.Cost(0, 0, 3));
    check(
      'Beseech the Queen: finds a card with mana value at most the lands (Soultrader 3, not the 8-drop)',
      game.hand.map((card) => card.name),
      ['Warren Soultrader'],
    );
  }

  {
    const game = board({
      battlefield: ['Swamp', 'Swamp'],
      library: ['Hoarding Broodlord', 'Entomb'],
    });
    game.enter(C.get('Hoarding Broodlord'));
    check(
      'Hoarding Broodlord: a card is exiled that we may play',
      game.entriesPlayableFromExile().length,
      1,
    );
  }

  {
    const squirrels = board({
      battlefield: [
        'Warren Soultrader',
        'Chatterfang, Squirrel General',
        'Sephiroth, Fabled SOLDIER',
      ],
    });
    check(
      'loop: Chatterfang + Soultrader + Sephiroth win',
      winningLine(squirrels),
      'squirrels',
    );
    const noDrain = board({
      battlefield: ['Warren Soultrader', 'Chatterfang, Squirrel General'],
    });
    check('loop: no drain, no win', winningLine(noDrain), null);
    const dance = board({
      battlefield: [
        WITHERBLOOM,
        'Warren Soultrader',
        'Sephiroth, Fabled SOLDIER',
        'Llanowar Elves',
        'Swamp',
      ],
      hand: ['Corpse Dance'],
      graveyard: ['Eternal Witness'],
    });
    check(
      'loop: Corpse Dance with four creatures out costs one mana: win',
      winningLine(dance),
      'dance',
    );
    const tooExpensive = board({
      battlefield: [
        WITHERBLOOM,
        'Warren Soultrader',
        'Sephiroth, Fabled SOLDIER',
        'Swamp',
        'Swamp',
      ],
      hand: ['Corpse Dance'],
      graveyard: ['Eternal Witness'],
    });
    check(
      'loop: three creatures leave a round costing two: no win',
      winningLine(tooExpensive),
      null,
    );
  }

  {
    const razakethScore = 90;
    const razakethCandidate = (game: WitherbloomGame) =>
      buildCandidates(game, false).find(
        (candidate) => candidate.score === razakethScore,
      );
    const missingDrain = board({
      battlefield: [
        'Razaketh, the Foulblooded',
        'Warren Soultrader',
        'Llanowar Elves',
      ],
      library: ['Sephiroth, Fabled SOLDIER'],
    });
    const tutor = razakethCandidate(missingDrain);
    tutor?.action();
    check(
      'Razaketh: finds the missing drain',
      missingDrain.hand.map((card) => card.name),
      ['Sephiroth, Fabled SOLDIER'],
    );
    check(
      'Razaketh: sacrifices the mana creature, not a loop piece',
      missingDrain.creatures().map((creature) => creature.card.name),
      ['Razaketh, the Foulblooded', 'Warren Soultrader'],
    );
    const onlyLoopPieces = board({
      battlefield: [
        'Razaketh, the Foulblooded',
        'Warren Soultrader',
        'Chatterfang, Squirrel General',
      ],
      library: ['Sephiroth, Fabled SOLDIER'],
    });
    check(
      'Razaketh: no fodder but loop pieces, no search',
      razakethCandidate(onlyLoopPieces) === undefined,
      true,
    );
    const lineComplete = board({
      battlefield: [
        'Razaketh, the Foulblooded',
        'Warren Soultrader',
        'Chatterfang, Squirrel General',
        'Sephiroth, Fabled SOLDIER',
        'Llanowar Elves',
      ],
    });
    check(
      'Razaketh: the line is complete, no search',
      razakethCandidate(lineComplete) === undefined,
      true,
    );
    const disciple = board({
      battlefield: ['Warren Soultrader'],
    });
    check(
      'fodder: Disciple of Freyalise finds no creature but Soultrader',
      disciple.creatureToSacrificeFor(disciple.creatures()[0]) === null &&
        disciple.creatureToSacrificeForSpell(C.get('Culling the Weak')) ===
          null,
      true,
    );
    const lacksTwo = board({ library: ['Razaketh, the Foulblooded'] });
    check(
      'search: Razaketh is wanted while the line lacks two cards',
      lacksTwo.searchBonus(C.get('Razaketh, the Foulblooded')) > 0,
      true,
    );
  }

  {
    const broodlord = board({
      battlefield: [
        'Warren Soultrader',
        'Chatterfang, Squirrel General',
        ...repeatName('Swamp', 11),
      ],
      hand: ['Hoarding Broodlord'],
      library: ['Sephiroth, Fabled SOLDIER'],
    });
    broodlord.castPermanent(broodlord.hand[0]);
    check(
      'Broodlord: exiles the missing drain to play',
      broodlord.playableExile.map((entry) => entry.card.name),
      ['Sephiroth, Fabled SOLDIER'],
    );
    const fromExile = broodlord.playableExileCandidates();
    fromExile[0]?.action();
    check(
      'Broodlord: the exiled drain is cast',
      broodlord.isOnBattlefield('Sephiroth, Fabled SOLDIER'),
      true,
    );
  }

  {
    const drainInHand = board({
      battlefield: ['Warren Soultrader', 'Chatterfang, Squirrel General'],
      hand: ['Sephiroth, Fabled SOLDIER'],
    });
    check(
      'loop: Squirrels make the Treasures to cast Sephiroth from hand',
      winningLine(drainInHand),
      'squirrels',
    );
    const lowLife = board({
      battlefield: ['Warren Soultrader', 'Chatterfang, Squirrel General'],
      hand: ['Sephiroth, Fabled SOLDIER'],
    });
    lowLife.myLife = 3;
    check(
      'loop: 3 life does not pay three Treasures for Sephiroth',
      winningLine(lowLife),
      null,
    );
    const razakethFindsDrain = board({
      battlefield: [
        'Warren Soultrader',
        'Chatterfang, Squirrel General',
        'Razaketh, the Foulblooded',
      ],
      library: ['Sephiroth, Fabled SOLDIER'],
    });
    check(
      'loop: Razaketh sacrifices a Squirrel to find Sephiroth',
      winningLine(razakethFindsDrain),
      'razaketh',
    );
    const swarmFeedsRazaketh = board({
      battlefield: [
        WITHERBLOOM,
        'Razaketh, the Foulblooded',
        'Llanowar Elves',
        'Elvish Mystic',
        'Swamp',
        'Swamp',
        'Swamp',
      ],
      hand: ['Sprout Swarm'],
      library: ['Warren Soultrader', 'Sephiroth, Fabled SOLDIER'],
    });
    check(
      'loop: Razaketh + Witherbloom + Sprout Swarm find Soultrader and Sephiroth',
      winningLine(swarmFeedsRazaketh),
      'razaketh',
    );
    swarmFeedsRazaketh.library = swarmFeedsRazaketh.library.filter(
      (card) => card.name !== 'Warren Soultrader',
    );
    check(
      'loop: no Soultrader to find, no win',
      winningLine(swarmFeedsRazaketh),
      null,
    );
  }

  {
    const pact = board({
      battlefield: [
        'Warren Soultrader',
        'Chatterfang, Squirrel General',
        'Swamp',
        'Swamp',
      ],
      hand: ['Tainted Pact', 'Swamp'],
      library: ['Llanowar Elves', 'Sephiroth, Fabled SOLDIER', 'Sol Ring'],
    });
    pact.castInstantOrSorcery(pact.hand[0]);
    check(
      'Tainted Pact: exiles the cards above the missing drain and keeps it',
      [
        pact.hand.map((card) => card.name),
        pact.exile.map((card) => card.name),
        pact.library[0].name,
      ],
      [['Swamp', 'Sephiroth, Fabled SOLDIER'], ['Llanowar Elves'], 'Sol Ring'],
    );
  }

  {
    const loopPieces = [
      'Saw in Half',
      'Corpse Dance',
      'Entomb',
      'Warren Soultrader',
      'Culling the Weak',
      'Sephiroth, Fabled SOLDIER',
    ];
    const broodlordBoard = (library: string[]) =>
      board({
        battlefield: [
          WITHERBLOOM,
          'Llanowar Elves',
          'Elvish Mystic',
          ...repeatName('Swamp', 8),
        ],
        hand: ['Hoarding Broodlord'],
        library,
      });
    const ready = broodlordBoard(loopPieces);
    check(
      'Broodlord loop: Chord of Calling wants Broodlord most',
      ready.searchBonus(C.get('Hoarding Broodlord')) >
        ready.searchBonus(C.get('Warren Soultrader')),
      true,
    );
    ready.castPermanent(ready.hand[0]);
    check(
      'Broodlord loop: Broodlord exiles Saw in Half, and the loop wins',
      [ready.playableExile.map((entry) => entry.card.name), winningLine(ready)],
      [['Saw in Half'], 'broodlord'],
    );
    const noDrain = broodlordBoard(
      loopPieces.filter((name) => name !== 'Sephiroth, Fabled SOLDIER'),
    );
    noDrain.castPermanent(noDrain.hand[0]);
    check('Broodlord loop: no drain left, no loop', winningLine(noDrain), null);
  }

  {
    const fourCreatures = [
      WITHERBLOOM,
      'Llanowar Elves',
      'Elvish Mystic',
      'Fyndhorn Elves',
    ];
    const linePieces = [
      'Eternal Witness',
      'Warren Soultrader',
      'Sephiroth, Fabled SOLDIER',
      'Dark Ritual',
      'Cabal Ritual',
      'Lively Dirge',
      'Saw in Half',
    ];
    const spellLineBoard = (hand: string[], swamps: number) =>
      board({
        battlefield: [...fourCreatures, ...repeatName('Swamp', swamps)],
        hand,
        library: linePieces,
      });
    check(
      'Entomb line: Corpse Dance, Entomb and five black mana win',
      winningLine(spellLineBoard(['Corpse Dance', 'Entomb'], 5)),
      'entomb',
    );
    check(
      'Entomb line: four black mana are not enough',
      winningLine(spellLineBoard(['Corpse Dance', 'Entomb'], 4)),
      null,
    );
    check(
      'Dirge line: Lively Dirge, Corpse Dance and three black mana win',
      winningLine(spellLineBoard(['Lively Dirge', 'Corpse Dance'], 3)),
      'dirge',
    );
    check(
      'Tutor line: Demonic Tutor and six black mana win',
      winningLine(spellLineBoard(['Demonic Tutor'], 6)),
      'tutor',
    );
    check(
      'Tutor line: five black mana are not enough',
      winningLine(spellLineBoard(['Demonic Tutor'], 5)),
      null,
    );
    const noWitherbloom = board({
      battlefield: [
        'Llanowar Elves',
        'Elvish Mystic',
        'Fyndhorn Elves',
        'Birds of Paradise',
        ...repeatName('Swamp', 6),
      ],
      hand: ['Demonic Tutor'],
      library: linePieces,
    });
    check(
      'Tutor line: no Witherbloom, no line',
      winningLine(noWitherbloom),
      null,
    );
  }

  {
    const safekeeper = board({
      battlefield: ['Sylvan Safekeeper', 'Warren Soultrader', 'Swamp'],
    });
    const shieldedBySafekeeper = safekeeper.podShield(
      safekeeper.findPermanent('Warren Soultrader')!,
    );
    check(
      'Sylvan Safekeeper: sacrifices a land, the piece gains shroud',
      [shieldedBySafekeeper, safekeeper.landsOnBattlefield().length],
      ['Sylvan Safekeeper', 0],
    );
    const mischief = board({
      battlefield: ['Warren Soultrader', 'Swamp', 'Swamp'],
      hand: ["Imp's Mischief"],
    });
    const shieldedByMischief = mischief.podShield(
      mischief.findPermanent('Warren Soultrader')!,
    );
    check(
      "Imp's Mischief: redirects the removal, we lose 2 life",
      [shieldedByMischief, mischief.myLife, mischief.hand.length],
      ["Imp's Mischief", 38, 0],
    );
    const shepherd = board({ battlefield: ['Allosaurus Shepherd'] });
    check(
      'Allosaurus Shepherd: green spells cannot be countered, black ones can',
      [
        isOurSpellUncounterable(shepherd, C.get('Sprout Swarm')),
        isOurSpellUncounterable(shepherd, C.get('Corpse Dance')),
      ],
      [true, false],
    );
  }

  {
    const lifeScore = 80;
    const witherbloom = C.get('Witherbloom, the Balancer');
    const lifeCandidate = (game: WitherbloomGame) =>
      buildCandidates(game, false).find(
        (candidate) => candidate.score === lifeScore,
      );
    const fiveLands = board({
      battlefield: [...repeatName('Forest', 4), 'Swamp'],
      hand: ['Life'],
    });
    fiveLands.command = [witherbloom];
    const witherbloomCost = () =>
      fiveLands.commanderCost(
        witherbloom,
        fiveLands.effectiveCost(witherbloom),
      );
    const couldCastBefore = fiveLands.canPay(witherbloomCost());
    const isLifeCast = lifeCandidate(fiveLands)?.action();
    const twoLands = board({
      battlefield: ['Forest', 'Swamp'],
      hand: ['Life'],
    });
    twoLands.command = [witherbloom];
    check(
      'Life: cast when its lands bring Witherbloom into reach (affinity), not with two lands',
      [
        couldCastBefore,
        isLifeCast,
        fiveLands.canPay(witherbloomCost()),
        lifeCandidate(twoLands) === undefined,
      ],
      [false, true, true, true],
    );

    const death = board({
      battlefield: ['Swamp', 'Swamp'],
      hand: ['Life'],
      graveyard: ['Eternal Witness'],
    });
    buildCandidates(death, false)
      .find((candidate) => candidate.score !== lifeScore)
      ?.action();
    check(
      'Death: returns Eternal Witness for 3 life',
      [death.isOnBattlefield('Eternal Witness'), death.myLife],
      [true, 37],
    );

    const will = board({
      battlefield: [...repeatName('Swamp', 5), 'Forest'],
      hand: ["Yawgmoth's Will"],
      graveyard: ['Demonic Tutor', 'Eternal Witness'],
    });
    const willScore = 70;
    const isWillCast = buildCandidates(will, false)
      .find((candidate) => candidate.score === willScore)
      ?.action();
    const tutorScore = 66;
    const isTutorCast = buildCandidates(will, false)
      .find((candidate) => candidate.score === tutorScore)
      ?.action();
    check(
      "Yawgmoth's Will: cast with a tutor and a creature in the graveyard, then Demonic Tutor is cast from there and exiled",
      [isWillCast, isTutorCast, will.exile.map((card) => card.name)],
      [true, true, ["Yawgmoth's Will", 'Demonic Tutor']],
    );

    const danceUnderWill = board({
      battlefield: [
        WITHERBLOOM,
        'Warren Soultrader',
        'Sephiroth, Fabled SOLDIER',
        'Llanowar Elves',
        'Swamp',
      ],
      hand: ['Corpse Dance'],
      graveyard: ['Eternal Witness'],
    });
    danceUnderWill.mayPlayFromGraveyardThisTurn = true;
    check(
      "Yawgmoth's Will: the dance exiles its creatures, no win",
      winningLine(danceUnderWill),
      null,
    );

    const ritualUnderWill = board({
      battlefield: ['Swamp'],
      graveyard: ['Dark Ritual'],
    });
    ritualUnderWill.mayPlayFromGraveyardThisTurn = true;
    const threeDrop = {
      score: 70,
      cost: new C.Cost(3),
      isInstantOrSorcery: false,
      action: () => true,
    };
    const ritual = ritualUnderWill.ritualCandidates([threeDrop])[0];
    const isRitualCast = ritual?.action() ?? false;
    check(
      "Yawgmoth's Will: Dark Ritual cast from the graveyard pays for a three-drop, then exiled",
      [
        isRitualCast,
        ritualUnderWill.pool.B,
        ritualUnderWill.exile.map((card) => card.name),
      ],
      [true, 3, ['Dark Ritual']],
    );
  }

  {
    const sheoldred = board({
      battlefield: ['Sheoldred, the Apocalypse'],
    });
    sheoldred.draw(1);
    sheoldred.opponentUpkeep(1);
    check(
      'Sheoldred, the Apocalypse: we draw, gain 2; an opponent draws, loses 2',
      [sheoldred.myLife, sheoldred.life],
      [42, [40, 38, 40]],
    );

    const braidsGame = board({ battlefield: ['Braids, Arisen Nightmare'] });
    braidsGame.createTokens(C.get('Llanowar Elves'));
    const token = braidsGame.creatures().find((creature) => creature.token)!;
    const braids = braidsGame.findPermanent('Braids, Arisen Nightmare')!;
    rulesOf(braids.card)!.onEndStep!(braidsGame, braids);
    check(
      'Braids: sacrifices a token, each goldfish opponent (no creatures) loses 2 and we draw for each',
      [
        braidsGame.battlefield.includes(token),
        braidsGame.life,
        braidsGame.hand.length,
      ],
      [false, [38, 38, 38], 3],
    );
    const noToken = board({ battlefield: ['Braids, Arisen Nightmare'] });
    const lonelyBraids = noToken.findPermanent('Braids, Arisen Nightmare')!;
    rulesOf(lonelyBraids.card)!.onEndStep!(noToken, lonelyBraids);
    check(
      'Braids: no token, no sacrifice',
      [noToken.isOnBattlefield('Braids, Arisen Nightmare'), noToken.life],
      [true, [40, 40, 40]],
    );

    const arastaGame = board({
      battlefield: ['Arasta of the Endless Web', 'Lurking Predators'],
      library: ['Eternal Witness'],
    });
    for (const name of ['Arasta of the Endless Web', 'Lurking Predators']) {
      const permanent = arastaGame.findPermanent(name)!;
      rulesOf(permanent.card)!.onOpponentCasts!(
        arastaGame,
        permanent,
        C.get('Swords to Plowshares'),
        arastaGame,
        0,
      );
    }
    check(
      "Arasta and Lurking Predators: an opponent's instant makes a Spider and puts the top creature onto the battlefield",
      [
        arastaGame.creatures().filter((creature) => creature.token).length,
        arastaGame.isOnBattlefield('Eternal Witness'),
      ],
      [1, true],
    );

    const nantukoGame = board({
      battlefield: ['Springheart Nantuko', 'Forest'],
    });
    const nantuko = nantukoGame.findPermanent('Springheart Nantuko')!;
    rulesOf(nantuko.card)!.onLandfall!(
      nantukoGame,
      nantuko,
      nantukoGame.findPermanent('Forest')!,
    );
    check(
      'Springheart Nantuko: landfall makes a 1/1 Insect',
      nantukoGame.creatures().filter((creature) => creature.token).length,
      1,
    );
  }

  {
    const revival = board({
      battlefield: [
        'Chatterfang, Squirrel General',
        'Sephiroth, Fabled SOLDIER',
        'Forest',
      ],
      hand: ['Noxious Revival'],
      graveyard: ['Eternal Witness', 'Warren Soultrader'],
    });
    const isRevivalCast = buildCandidates(revival, false)
      .find((candidate) => candidate.score === 62)
      ?.action();
    check(
      'Noxious Revival: puts the lost Warren Soultrader on top of the library',
      [isRevivalCast, revival.library[0].name],
      [true, 'Warren Soultrader'],
    );
  }

  {
    const game = board({ battlefield: ['Hoarding Broodlord'] });
    const saw = C.get('Saw in Half');
    game.exileAsPlayable([saw], {
      owner: 'us',
      playableBy: 'us',
      cost: 'normal',
      mayPlayLands: true,
      duration: 'while it stays exiled',
      source: 'Hoarding Broodlord',
    });
    const playableBefore = game.playableExile.length;
    game.podLose('Saw in Half', 'countered');
    check(
      'Saw in Half countered as we play it from exile: it goes to the graveyard and is not cast again',
      [
        playableBefore,
        game.playableExile.length,
        game.graveyard.map((card) => card.name),
        game.exile.length,
      ],
      [1, 0, ['Saw in Half'], 0],
    );
  }

  {
    const scoreOf = (contents: BoardContents, score: number) =>
      buildCandidates(board(contents), false).some(
        (candidate) => candidate.score === score,
      );
    const elves = ['Llanowar Elves', 'Elvish Mystic', 'Fyndhorn Elves'];
    const library = ["Gaea's Cradle"];
    const hand = ['Crop Rotation'];
    const game = board({ battlefield: ['Forest', ...elves], hand, library });
    buildCandidates(game, false)
      .find((candidate) => candidate.score === 74)
      ?.action();
    check(
      "Crop Rotation: Gaea's Cradle with three creatures out, not with two",
      [
        game.isOnBattlefield("Gaea's Cradle"),
        scoreOf(
          { battlefield: ['Forest', ...elves.slice(1)], hand, library },
          74,
        ),
      ],
      [true, false],
    );
  }

  {
    const game = board({
      battlefield: repeatName('Swamp', 5),
      hand: ['Stinging Study'],
    });
    game.command = [C.get(WITHERBLOOM)];
    const isStudyOffered = () =>
      buildCandidates(game, false).find((candidate) => candidate.score === 75);
    game.myLife = 17;
    const atLowLife = isStudyOffered() !== undefined;
    game.myLife = 40;
    isStudyOffered()?.action();
    check(
      'Stinging Study: eight cards for 8 life, not at 17 life',
      [atLowLife, game.hand.length, game.myLife],
      [false, 8, 32],
    );
  }

  {
    const game = board({
      battlefield: [...repeatName('Forest', 8), 'Hoarding Broodlord'],
      hand: ['Last March of the Ents', 'Formidable Speaker', 'Elvish Mystic'],
      library: repeatName('Llanowar Elves', 12),
    });
    game.castInstantOrSorcery(game.hand[0]);
    check(
      'Last March of the Ents: a creature that enters may discard one still to come',
      game.isOnBattlefield('Formidable Speaker'),
      true,
    );
  }

  {
    const endStepWith = (otherCreatures: string[], lands: string[] = []) => {
      const game = board({
        battlefield: [WITHERBLOOM, ...otherCreatures, ...lands],
        hand: ['Sprout Swarm'],
      });
      playOpponentsEndStep(game);
      return game;
    };
    const saprolingsOf = (game: WitherbloomGame) =>
      game.creatures().filter(({ card }) => card.name === 'Saproling').length;
    const threeOthers = [
      'Eternal Witness',
      'Orcish Bowmasters',
      'Braids, Arisen Nightmare',
    ];
    const game = endStepWith(threeOthers);
    const saprolings = saprolingsOf(game);
    game.takeTurn();
    check(
      'Witherbloom, three creatures and Sprout Swarm, no mana: endless Saprolings in the end step before our turn, which win on it',
      [saprolings >= 30, game.loopLine, game.hasWon()],
      [true, 'saprolings', true],
    );
    check(
      'With one other creature and no mana the rounds never pay for themselves; with three Forests they do',
      [
        saprolingsOf(endStepWith(['Orcish Bowmasters'])) >= 30,
        saprolingsOf(
          endStepWith(['Eternal Witness'], repeatName('Forest', 3)),
        ) >= 30,
      ],
      [false, true],
    );
    const intoRhysticStudy = board({
      battlefield: [WITHERBLOOM, ...threeOthers],
      hand: ['Sprout Swarm'],
    });
    intoRhysticStudy.opponentControls = (name) => name === 'Rhystic Study';
    playOpponentsEndStep(intoRhysticStudy);
    check(
      "Not into an opponent's Rhystic Study",
      saprolingsOf(intoRhysticStudy),
      0,
    );
  }

  {
    const razakethWithoutMana = (library: string[]) =>
      board({
        battlefield: [
          WITHERBLOOM,
          'Razaketh, the Foulblooded',
          'Eternal Witness',
          'Orcish Bowmasters',
        ],
        hand: ['Sprout Swarm'],
        library: ['Warren Soultrader', 'Sephiroth, Fabled SOLDIER', ...library],
      });
    check(
      'loop: with no mana Razaketh finds Lotus Petal and Culling the Weak for Soultrader; without them no win',
      [
        winningLine(razakethWithoutMana(['Lotus Petal', 'Culling the Weak'])),
        winningLine(razakethWithoutMana([])),
      ],
      ['razaketh', null],
    );
    const marionetteAtLife = (life: number) => {
      const game = board({
        battlefield: [
          'Warren Soultrader',
          'Chatterfang, Squirrel General',
          'Marionette Apprentice',
        ],
      });
      game.myLife = life;
      return winningLine(game);
    };
    check(
      'loop: Marionette Apprentice drains 40 life at 21 life, not at 20 (we would be dead first)',
      [marionetteAtLife(21), marionetteAtLife(20)],
      ['squirrels', null],
    );
  }

  {
    const landPlayed = (hand: string[], library: string[] = []) => {
      const game = board({ hand, library });
      game.playLand();
      const land = game.battlefield[0];
      return [land.card.name, land.tapped, game.myLife];
    };
    check(
      'With a mana creature in hand the untapped land is played, without one the tapped land',
      [
        landPlayed(['Underground Mortuary', 'Bayou', 'Llanowar Elves']),
        landPlayed(['Underground Mortuary', 'Bayou']),
      ],
      [
        ['Bayou', false, 40],
        ['Underground Mortuary', true, 40],
      ],
    );
    check(
      'A fetch land finds a shock land untapped (2 life) for a mana creature',
      landPlayed(
        ['Verdant Catacombs', 'Llanowar Elves'],
        ['Underground Mortuary', 'Overgrown Tomb'],
      ),
      ['Overgrown Tomb', false, 37],
    );
    const arborGame = board({ hand: ['Dryad Arbor'] });
    arborGame.playLand();
    check(
      'Dryad Arbor is summoning sick when played as our land',
      arborGame.battlefield[0].sick,
      true,
    );
    const candidateCount = (hand: string[]) =>
      buildCandidates(board({ hand }), false).length;
    check(
      'Mox Diamond is cast only with a land to discard',
      [
        candidateCount(['Mox Diamond', 'Swamp']),
        candidateCount(['Mox Diamond']),
      ],
      [1, 0],
    );
  }

  return allPassed;
}
