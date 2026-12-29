/**
 * Builds the Arena: the object that every deck's Game uses to reach the other players of a pod (attack them, ask
 * whether they counter a spell, make them sacrifice...). Each method hands the question to the pod rules.
 */
import { Arena } from '../game/game-types';
import { CardDef, coloursOf } from '../cards/cards';
import {
  affectsOtherPlayers,
  isStaxPiece,
  PermanentOfAnotherPlayer,
} from '../card-rules/card-rules';
import { Game } from '../game/game';
import { fightOpponent } from './pod-combat';
import { answerWin, counterSpell, shouldGoForKill } from './pod-win-answers';
import {
  attackPreference,
  bestRemovalTarget,
  bounceEveryOpponentsCreatures,
  counterTargetingPlayer,
  snipeBestTarget,
} from './pod-interaction';
import {
  bounceEveryPermanentOfColour,
  cardsOfGraveyard,
  creatureCardsInGraveyard,
  creatureCardsOfGraveyard,
  millOpponent,
  exileCreaturesFromGraveyard,
  exileGraveyard,
  returnExiledCardToGraveyard,
  takeCreatureCardFromGraveyard,
  fightBestCreature,
  everyOpponentShufflesHandAndGraveyardAndDraws,
  makeOneOpponentDiscard,
  makeOneOpponentDiscardOurChoice,
  makeOneOpponentSacrifice,
  exchangeForStormdrake,
  goadBestCreature,
  makeDefenderSacrifice,
  destroySmallPermanents,
  destroyTappedCreatures,
  damagePermanents,
  manifestFromHand,
  eachOpponentPutsPermanentFromHand,
  eachOpponentReanimates,
  exileTopCards,
  exileUntilNonland,
  isInExileOf,
  takeCardFromExileOf,
  greatestManaValueInExile,
  makeOpponentsSacrifice,
  creaturesShrinkWouldKill,
  shrinkCreatures,
  stopBestCreatureAttackingUs,
  weakenBestCreature,
} from './pod-card-effects';
import { coloursOfOpponentsLands } from './pod-land-colours';
import { PodTable } from './pod-table';

export function buildArena(table: PodTable): Arena {
  // Everything that happens outside the player's own turn goes through runOffTurn, so the other decks' triggers count.
  return {
    real: (game) => table.games.includes(game),
    board: (game, slot) => {
      const opponent =
        table.games[table.opponentsOf[table.playerOrCopyOf(game)][slot]];
      return opponent.creatures().map((creature) => opponent.power(creature));
    },
    handSize: (game, slot) =>
      table.games[table.opponentsOf[table.playerOrCopyOf(game)][slot]].hand
        .length,
    landCount: (game, slot) =>
      table.games[
        table.opponentsOf[table.playerOrCopyOf(game)][slot]
      ].landsOnBattlefield().length,
    tappedLands: (game, slot) =>
      table.games[table.opponentsOf[table.playerOrCopyOf(game)][slot]]
        .landsOnBattlefield()
        .filter((land) => land.tapped).length,
    fight: (game, slot, attackers, apply) => {
      const fight = () => fightOpponent(table, game, slot, attackers, apply);
      return apply ? table.runOffTurn(fight) : fight();
    },
    edict: (game, nontokenOnly, greatestPower) =>
      table.runOffTurn(() =>
        makeOpponentsSacrifice(table, game, nontokenOnly, greatestPower),
      ),
    annihilate: (game, slot, count, sourceName) =>
      table.runOffTurn(() =>
        makeDefenderSacrifice(table, game, slot, count, sourceName),
      ),
    snipe: (game, answer, sourceName, minimumValue = 0) =>
      table.runOffTurn(() =>
        snipeBestTarget(table, game, answer, sourceName, minimumValue),
      ),
    hasRemovalTarget: (game, answer, minimumValue = 0) =>
      bestRemovalTarget(
        table,
        table.playerOrCopyOf(game),
        answer,
        minimumValue,
      ) !== null,
    bounceAllCreatures: (game, sourceName) =>
      table.runOffTurn(() =>
        bounceEveryOpponentsCreatures(table, game, sourceName),
      ),
    counterTargetingPlayer: (game, slot, sourceName, lifeLoss) => {
      // most targets can't counter anything: no off-turn window for them (it would sync the views and change games)
      const target = table.opponentsOf[table.playerOf(game)][slot];
      if (!table.games[target].podCanShieldPlayer()) return false;
      return table.runOffTurn(() =>
        counterTargetingPlayer(table, game, slot, sourceName, lifeLoss),
      );
    },
    answerWin: (game) => answerWinBeforeItsEffects(table, game),
    counter: (game, spell) =>
      table.runOffTurn(() => counterSpell(table, game, spell)),
    takeInitiative: (game) => table.takeInitiative(table.playerOf(game)),
    becomeMonarch: (game) => table.becomeMonarch(table.playerOf(game)),
    isTurnOf: (game) => table.currentPlayer === table.playerOrCopyOf(game),
    announceCast: (game, spell) =>
      table.runOffTurn(() => {
        const caster = table.playerOf(game);
        for (const opponent of table.livingOpponents(caster))
          table.games[opponent].onOpponentCast(
            spell,
            game,
            table.opponentsOf[opponent].indexOf(caster),
          );
      }),
    announceDeath: (game, permanent) => {
      // a Treasure or a Food dying is no creature dying
      if (!permanent.card.isCreature) return;
      table.runOffTurn(() => {
        const dyingPlayer = table.playerOf(game);
        for (const opponent of table.livingOpponents(dyingPlayer))
          table.games[opponent].onOtherPlayersCreatureDies(
            permanent,
            table.opponentsOf[opponent].indexOf(dyingPlayer),
          );
      });
    },
    announceSacrifice: (game, permanent) =>
      table.runOffTurn(() => {
        const sacrificer = table.playerOf(game);
        for (const opponent of table.livingOpponents(sacrificer))
          table.games[opponent].onOtherPlayerSacrifices(
            permanent,
            table.opponentsOf[opponent].indexOf(sacrificer),
          );
      }),
    permanentsAffectingOtherPlayers: (game) =>
      permanentsOfOtherPlayers(table, game, affectsOtherPlayers),
    creaturesOfOtherPlayers: (game) =>
      permanentsOfOtherPlayers(table, game, (card) => card.isCreature),
    coloursOfOpponentsLands: (game) => coloursOfOpponentsLands(table, game),
    spellsCastInThisTurn: () =>
      table.games[table.currentPlayer]?.spellNamesCastThisTurn().length ?? 0,
    staxPermanentsOfOtherPlayers: (game) =>
      permanentsOfOtherPlayers(table, game, isStaxPiece),
    opponentLibraries: (game) => {
      const player = table.playerOrCopyOf(game);
      return table.opponentsOf[player].flatMap((opponent, slot) =>
        table.isAlive[opponent]
          ? [
              {
                slot,
                cards: table.games[opponent].library,
                comboPieces: table.games[opponent].podComboPieces,
                threat: table.games[opponent].threat(),
              },
            ]
          : [],
      );
    },
    takeFromLibrary: (game, slot, card, source) =>
      table.runOffTurn(() => {
        const owner =
          table.games[table.opponentsOf[table.playerOf(game)][slot]];
        owner.takeCard(card, 'library');
        owner.putCard(card, 'exile');
        owner.shuffle();
        game.exileGroupAsPlayable([{ card, owner: slot }], {
          playableBy: 'us',
          cost: 'normal',
          // CHECK WHEN ANOTHER DECK PLAYS IT: the engine can't play another player's land yet (playable-exile.ts)
          mayPlayLands: false,
          duration: 'while it stays exiled',
          source,
        });
      }),
    giveExiledCard: (game, taker, card, source) =>
      table.runOffTurn(() => {
        const takerPlayer = table.playerOf(taker);
        const ownerSlot = table.opponentsOf[takerPlayer].indexOf(
          table.playerOf(game),
        );
        taker.exileGroupAsPlayable([{ card, owner: ownerSlot }], {
          playableBy: 'us',
          cost: 'any type of mana',
          // CHECK WHEN ANOTHER DECK PLAYS IT: the engine can't play another player's land yet (playable-exile.ts)
          mayPlayLands: false,
          duration: 'while it stays exiled',
          source,
        });
      }),
    announceDiscards: (game, count) =>
      table.runOffTurn(() => {
        for (const opponent of table.livingOpponents(table.playerOf(game)))
          table.games[opponent].onOpponentDiscards(count);
      }),
    announceCreatureEnters: (game, permanent) =>
      table.runOffTurn(() => {
        for (const opponent of table.livingOpponents(table.playerOf(game)))
          table.games[opponent].onOtherPlayersCreatureEnters(permanent, game);
      }),
    announceLibrarySearch: (game) =>
      table.runOffTurn(() => {
        const searcher = table.playerOf(game);
        for (const opponent of table.livingOpponents(searcher))
          table.games[opponent].onOpponentSearchesLibrary(
            table.opponentsOf[opponent].indexOf(searcher),
          );
      }),
    damagePermanents: (game, count, damage, sourceName) =>
      table.runOffTurn(() =>
        damagePermanents(table, game, count, damage, sourceName),
      ),
    opponentControls: (game, cardName) =>
      table
        .livingOpponents(table.playerOrCopyOf(game))
        .some((opponent) =>
          table.games[opponent].battlefield.some(
            (permanent) => permanent.card.name === cardName,
          ),
        ),
    destroyTappedCreatures: (game) =>
      table.runOffTurn(() => destroyTappedCreatures(table, game)),
    destroySmallPermanents: (game, maximumManaValue) =>
      table.runOffTurn(() =>
        destroySmallPermanents(table, game, maximumManaValue),
      ),
    eachOpponentPutsPermanentFromHand: (game, sourceName) =>
      table.runOffTurn(() =>
        eachOpponentPutsPermanentFromHand(table, game, sourceName),
      ),
    eachOpponentReanimates: (game, sourceName) =>
      table.runOffTurn(() => eachOpponentReanimates(table, game, sourceName)),
    manifestFromHand: (game, slot, count) =>
      table.runOffTurn(() => manifestFromHand(table, game, slot, count)),
    exileTopCards: (game, slot, count) =>
      table.runOffTurn(() => exileTopCards(table, game, slot, count)),
    exileUntilNonland: (game, slot) =>
      table.runOffTurn(() => exileUntilNonland(table, game, slot)),
    isInExile: (game, slot, card) => isInExileOf(table, game, slot, card),
    takeFromExile: (game, slot, card) =>
      takeCardFromExileOf(table, game, slot, card),
    greatestManaValueInExile: () => greatestManaValueInExile(table),
    prefer: (game, slot) => attackPreference(table, game, slot),
    mustAttack: (_game, creature) => table.mustAttack(creature),
    goaderSlots: (game, creature) =>
      table.goaderSlots(table.playerOf(game), creature),
    goadCreatures: (game, slot) => {
      const goader = table.playerOf(game);
      const opponent = table.opponentsOf[goader][slot];
      for (const creature of table.games[opponent].creatures())
        table.goad(goader, creature);
      table.sayAs(
        goader,
        `goads ${table.playerName(opponent)}'s creatures`,
        'note',
      );
    },
    goadBestCreature: (game) =>
      table.runOffTurn(() => goadBestCreature(table, game)),
    shrinkCreatures: (game, amount, includeOwn, except, sourceName) =>
      table.runOffTurn(() =>
        shrinkCreatures(table, game, amount, includeOwn, except, sourceName),
      ),
    creaturesShrinkWouldKill: (game, amount) =>
      creaturesShrinkWouldKill(table, game, amount),
    weakenBestCreature: (game, powerLoss) =>
      table.runOffTurn(() => weakenBestCreature(table, game, powerLoss)),
    stopBestCreatureAttackingUs: (game) =>
      table.runOffTurn(() => stopBestCreatureAttackingUs(table, game)),
    forbiddenAttackSlots: (game, creature) =>
      table.forbiddenAttackSlots(table.playerOf(game), creature),
    go: (game) => shouldGoForKill(table, game),
    wheel: (game, cardsInOwnHand) =>
      table.runOffTurn(() =>
        everyOpponentDiscardsAndDraws(table, game, cardsInOwnHand),
      ),
    sacrificeOneOpponentsCreature: (game, slot, sourceName) =>
      table.runOffTurn(() =>
        makeOneOpponentSacrifice(table, game, slot, sourceName),
      ),
    discardOneOpponentsCards: (game, slot, count, sourceName) =>
      table.runOffTurn(() =>
        makeOneOpponentDiscard(table, game, slot, count, sourceName),
      ),
    discardOneOpponentsCardWeChoose: (game, slot, isAllowed, sourceName) =>
      table.runOffTurn(() =>
        makeOneOpponentDiscardOurChoice(
          table,
          game,
          slot,
          isAllowed,
          sourceName,
        ),
      ),
    shuffleOpponentsHandsAndGraveyardsAndDraw: (game, count) =>
      table.runOffTurn(() =>
        everyOpponentShufflesHandAndGraveyardAndDraws(table, game, count),
      ),
    fightBestCreature: (game, fighter, sourceName) =>
      table.runOffTurn(() =>
        fightBestCreature(table, game, fighter, sourceName),
      ),
    creatureCardsInGraveyard: (game, slot) =>
      creatureCardsInGraveyard(table, game, slot),
    creatureCardsOfGraveyard: (game, slot) =>
      creatureCardsOfGraveyard(table, game, slot),
    cardsOfGraveyard: (game, slot) => cardsOfGraveyard(table, game, slot),
    millOpponent: (game, slot, count) =>
      table.runOffTurn(() => millOpponent(table, game, slot, count)),
    takeCreatureCardFromGraveyard: (game, slot, card) =>
      table.runOffTurn(() =>
        takeCreatureCardFromGraveyard(table, game, slot, card),
      ),
    exileCreaturesFromGraveyard: (game, slot, sourceName) =>
      table.runOffTurn(() =>
        exileCreaturesFromGraveyard(table, game, slot, sourceName),
      ),
    announceCardDrawn: (game) =>
      table.runOffTurn(() => {
        const drawer = table.playerOf(game);
        table.cardsDrawnThisTurn[drawer] =
          (table.cardsDrawnThisTurn[drawer] ?? 0) + 1;
        const drawNumber = table.cardsDrawnThisTurn[drawer];
        for (const opponent of table.livingOpponents(drawer))
          table.games[opponent].onOpponentDrawsCard(
            table.opponentsOf[opponent].indexOf(drawer),
            drawNumber,
          );
      }),
    cardsDrawnThisTurnBy: (game, slot) =>
      table.cardsDrawnThisTurn[
        table.opponentsOf[table.playerOrCopyOf(game)][slot]
      ] ?? 0,
    opponentDraws: (game, slot, count) =>
      table.runOffTurn(() =>
        table.games[table.opponentsOf[table.playerOf(game)][slot]].draw(count),
      ),
    lastOpponentTutorsToTop: (game) => {
      const { turnOrder, isAlive } = table;
      const ourSeat = turnOrder.indexOf(table.playerOf(game));
      const playersAfterUs = [
        ...turnOrder.slice(ourSeat + 1),
        ...turnOrder.slice(0, ourSeat),
      ].filter((player) => isAlive[player]);
      const lastPlayer = playersAfterUs[playersAfterUs.length - 1];
      if (lastPlayer === undefined) return;
      table.runOffTurn(() => table.games[lastPlayer].doTutor(() => true, true));
    },
    exileGraveyard: (game, slot, sourceName) =>
      table.runOffTurn(() => exileGraveyard(table, game, slot, sourceName)),
    returnExiledCardToGraveyard: (game, slot, card) =>
      table.runOffTurn(() =>
        returnExiledCardToGraveyard(table, game, slot, card),
      ),
    countPermanentsOfColour: (game, slot, colour) =>
      table.games[
        table.opponentsOf[table.playerOrCopyOf(game)][slot]
      ].battlefield.filter((permanent) =>
        coloursOf(permanent.card).includes(colour),
      ).length,
    bounceColour: (game, colour, sourceName) =>
      table.runOffTurn(() =>
        bounceEveryPermanentOfColour(table, game, colour, sourceName),
      ),
    stormdrakeExchange: (game, stormdrake) =>
      table.runOffTurn(() => exchangeForStormdrake(table, game, stormdrake)),
    eachDraws: (game, cardCount) =>
      table.runOffTurn(() => {
        for (const opponent of table.livingOpponents(table.playerOf(game)))
          table.games[opponent].draw(cardCount);
      }),
  };
}

/** Windfall: each opponent discards its hand and draws as many cards as the biggest hand had (at least ours). */
/**
 * A deck declared its win and already took the opponents' life (or library, or poison) in its own game: the table
 * would apply that to the real players before they answer, so the win would kill them even when it is stopped. The
 * opponents' arrays go back to how they were before the win (podPre) while the others answer, and the win's effects
 * are added back on top only if it stands.
 */
function answerWinBeforeItsEffects(table: PodTable, game: Game): boolean {
  const beforeWin = game.podPre;
  if (!beforeWin) return table.runOffTurn(() => answerWin(table, game));
  const afterWin = [game.life, game.opponentLibrarySizes, game.poison];
  [game.life, game.opponentLibrarySizes, game.poison] = beforeWin.map(
    (values) => values.slice(),
  );
  const isStopped = table.runOffTurn(() => answerWin(table, game));
  if (!isStopped) {
    // (on top of what the answers changed meanwhile)
    const current = [game.life, game.opponentLibrarySizes, game.poison];
    current.forEach((values, kind) =>
      values.forEach((_, slot) => {
        values[slot] += afterWin[kind][slot] - beforeWin[kind][slot];
      }),
    );
  }
  return isStopped;
}

function everyOpponentDiscardsAndDraws(
  table: PodTable,
  game: Game<unknown>,
  cardsInOwnHand: number,
): number {
  const opponents = table.livingOpponents(table.playerOf(game));
  const cardsToDraw = Math.max(
    cardsInOwnHand,
    ...opponents.map((opponent) => table.games[opponent].hand.length),
  );
  for (const opponent of opponents) {
    const opponentGame = table.games[opponent];
    const discardedCount = opponentGame.hand.length;
    for (const card of opponentGame.hand.slice()) {
      opponentGame.takeCard(card, 'hand');
      opponentGame.toGraveyard(card);
    }
    opponentGame.podAnnounceDiscards(discardedCount);
    opponentGame.draw(cardsToDraw);
  }
  table.sayAs(
    table.playerOf(game),
    `every other player discards its hand and draws ${cardsToDraw}`,
  );
  return cardsToDraw;
}

/** The other living players' permanents whose cards pass `isWanted`, with their controllers' games. */
function permanentsOfOtherPlayers(
  table: PodTable,
  game: Game<unknown>,
  isWanted: (card: CardDef) => boolean,
): PermanentOfAnotherPlayer[] {
  const us = table.playerOrCopyOf(game);
  return table.livingPlayers().flatMap((other) =>
    other === us
      ? []
      : table.games[other].battlefield
          .filter((permanent) => isWanted(permanent.card))
          .map((permanent) => ({
            controller: table.games[other],
            permanent,
          })),
  );
}
