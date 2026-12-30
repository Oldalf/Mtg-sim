/**
 * `npm run pod -- gale meren samfrodo aesi mike -n 1000 [--turns 17] [--trace 1 --seed 5] [--eco] [--set key=value]`
 * Decks play each other (see engine/pod/pod.ts).
 */
import * as path from 'path';
import { Config } from '../engine/game/game-types';
import * as Pod from '../engine/pod/pod';
import { buildPodReport, printPod } from '../engine/pod/pod-report';
import { runPodTests } from '../engine/pod/pod.test';
import { runProtectionTests } from '../engine/pod/pod-protection.test';
import { runInstantSpeedWinTests } from '../engine/pod/pod-instant-speed-wins.test';
import { runStolenRemovalTests } from '../engine/pod/pod-stolen-removal.test';
import { runMnemonicBetrayalTests } from '../engine/pod/pod-mnemonic-betrayal.test';
import { runOpponentDrawTests } from '../engine/pod/pod-opponent-draws.test';
import { runImposterMechTests } from '../engine/pod/pod-imposter-mech.test';
import { runEldraziTests } from '../engine/pod/pod-eldrazi.test';
import { runControlExchangeTests } from '../engine/pod/pod-exchange.test';
import { runPodCardTests } from '../engine/pod/pod-cards.test';
import { runForcedAttackTests } from '../engine/pod/pod-forced-attacks.test';
import { runDungeonTests } from '../engine/game/dungeons.test';
import { runBlinkTests } from '../engine/game/blink.test';
import { runPlayableExileTests } from '../engine/game/playable-exile.test';
import { runTreasureTests } from '../engine/game/treasure.test';
import { runPodRankTests } from '../engine/pod/pod-rank.test';
import { runCardDrawTests } from '../engine/game/card-draw.test';
import { runCommonCardTests } from '../engine/game/common-cards.test';
import { runMergedCardTests } from '../engine/card-rules/merged-cards.test';
import { runActivatedAbilityCardTests } from '../engine/card-rules/activated-ability-cards.test';
import { runUntilEndOfTurnTests } from '../engine/card-rules/until-end-of-turn.test';
import { runAlternativeCostTests } from '../engine/card-rules/alternative-costs.test';
import { runCopiesOfEtaliTests } from '../engine/card-rules/copies-of-etali.test';
import { runMonarchTests } from '../engine/card-rules/monarch.test';
import { runDelayedTriggerTests } from '../engine/card-rules/delayed-triggers.test';
import { runPlaneswalkerTests } from '../engine/card-rules/planeswalkers.test';
import { runBlackManaTests } from '../engine/card-rules/black-mana.test';
import { runBlueAndBlackCreatureTests } from '../engine/card-rules/blue-and-black-creatures.test';
import { runTutorAndValueCreatureTests } from '../engine/card-rules/tutor-and-value-creatures.test';
import { runExtraTurnSpellTests } from '../engine/card-rules/extra-turn-spells.test';
import { runSpiritReturnTests } from '../engine/card-rules/spirit-returns.test';
import { runCodieCardTests } from '../engine/card-rules/codie-cards.test';
import { runManaSourceTests } from '../engine/card-rules/mana-sources.test';
import { runLandAndManaTests } from '../engine/card-rules/lands-and-mana.test';
import { runCheapArtifactAndLandTests } from '../engine/card-rules/cheap-artifacts.test';
import { runIsochronScepterTests } from '../engine/card-rules/isochron-scepter.test';
import { runBanishingKnackTests } from '../engine/card-rules/banishing-knack.test';
import { runComboLineTests } from '../engine/game/combo-line.test';
import { runTutorsOntoBattlefieldTests } from '../engine/card-rules/tutors-onto-battlefield.test';
import { runUntapperTests } from '../engine/card-rules/untappers.test';
import { runCheatIntoPlayTests } from '../engine/card-rules/cheat-into-play.test';
import { runGraveyardReturnTests } from '../engine/card-rules/graveyard-returns.test';
import { runValueSpellTests } from '../engine/card-rules/value-spells.test';
import { runCedhSpellTests } from '../engine/card-rules/cedh-spells.test';
import { runCedhMeasureTests } from '../engine/game/cedh-measures.test';
import { runSearchManaTests } from '../engine/game/search-mana.test';
import { runBlinkAnswerTests } from '../engine/pod/pod-blink-answer.test';
import { runGemstoneCavernsTests } from '../engine/pod/pod-gemstone-caverns.test';
import { runAnswerCardTests } from '../engine/pod/pod-answer-cards.test';
import { runEdgarRemovalTests } from '../engine/pod/pod-edgar-removal.test';
import { runOpponentCastTests } from '../engine/pod/pod-opponent-cast.test';
import { runStaxTests } from '../engine/pod/pod-stax.test';
import { runLineStopperTests } from '../engine/pod/pod-line-stoppers.test';
import { runLibraryDigTests } from '../engine/card-rules/library-digs.test';
import {
  runPodLogTests,
  runPaymentLogTests,
  runPlayerCounterTests,
} from '../engine/game-log/game-log.test';
import { describePodResult } from '../engine/pod/pod-report';
import { formatGameLog } from '../engine/game-log/game-log-text';
import { PodSpec } from '../shared/pod-types';
import { addMissingCards } from '../engine/cards/scryfall';
import { createPodRunFolder } from '../engine/game-log/logged-runs';
import { Deck } from '../engine/run/runner';
import { Args, wantsEcoMode } from './args';
import { loadDecklist } from '../engine/cards/cards';
import {
  countCardsSeen,
  mergeCounts,
  printRanking,
  buildPodRankReport,
  readCounts,
  writeCounts,
} from '../engine/pod/pod-rank';
import { enableEcoMode } from './eco';
import { LogSession } from './log-session';

const DEFAULT_ROUNDS_CAP = 17;
const DEFAULT_GAMES = 1000;

/** The --set options: threat and policy are pod settings of their own, the rest are deck settings for every deck. */
function parsePodSettings(settings: string[]): {
  deckSettings: Config;
  threat?: string;
  policy?: string;
} {
  const deckSettings: Config = {};
  let threat: string | undefined;
  let policy: string | undefined;
  for (const setting of settings) {
    const [key, value] = setting.split('=');
    if (key === 'threat') threat = value;
    else if (key === 'policy') policy = value;
    else
      deckSettings[key] =
        value === 'true' ? true : value === 'false' ? false : Number(value);
  }
  return { deckSettings, threat, policy };
}

export async function runPodCommand(
  args: Args,
  decks: Record<string, Deck>,
): Promise<void> {
  const { deckSettings, threat, policy } = parsePodSettings(args.settings);
  if (args.test) {
    const podTestsPassed = runPodTests();
    const isLogHarmless = runPodLogTests(decks);
    const areCountersLogged = runPlayerCounterTests(decks);
    const arePaymentsLogged = runPaymentLogTests(decks);
    const isExchangeRight = runControlExchangeTests(decks);
    const areForcedAttacksRight = runForcedAttackTests(decks);
    const areOpponentCastTriggersRight = runOpponentCastTests(decks);
    const areStaxPiecesRight = runStaxTests(decks);
    const areLineStoppersRight = runLineStopperTests(decks);
    const areLibraryDigsRight = runLibraryDigTests(decks);
    const areBlinkAnswersRight = runBlinkAnswerTests(decks);
    const isGemstoneCavernsRight = runGemstoneCavernsTests(decks);
    const areAnswerCardsRight = runAnswerCardTests(decks);
    const isEdgarRemovalRight = runEdgarRemovalTests(decks);
    const isSearchManaRight = runSearchManaTests();
    const isBlinkRight = runBlinkTests(decks);
    const isPlayableExileRight = runPlayableExileTests(decks);
    const areDungeonsRight = runDungeonTests(decks);
    const areTreasuresRight = runTreasureTests(decks);
    const areCommonCardsRight = runCommonCardTests(decks);
    const areMergedCardsRight = runMergedCardTests(decks);
    const areAbilityCardsRight = runActivatedAbilityCardTests(decks);
    const areUntilEndOfTurnEffectsRight = runUntilEndOfTurnTests(decks);
    const areAlternativeCostsRight = runAlternativeCostTests(decks);
    const areCopiesOfEtaliRight = runCopiesOfEtaliTests(decks);
    const isMonarchRight = runMonarchTests(decks);
    const areDelayedTriggersRight = runDelayedTriggerTests(decks);
    const arePlaneswalkersRight = runPlaneswalkerTests(decks);
    const areBlackManaCardsRight = runBlackManaTests(decks);
    const areTutorAndValueCreaturesRight = runTutorAndValueCreatureTests(decks);
    const areBlueAndBlackCreaturesRight = runBlueAndBlackCreatureTests(decks);
    const areExtraTurnSpellsRight = runExtraTurnSpellTests(decks);
    const areCardDrawCardsRight = runCardDrawTests(decks);
    const doSpiritsReturnRight = runSpiritReturnTests(decks);
    const areCodieCardsRight = runCodieCardTests(decks);
    const areManaSourcesRight = runManaSourceTests(decks);
    const areLandsAndManaRight = runLandAndManaTests(decks);
    const areCheapArtifactsAndLandsRight = runCheapArtifactAndLandTests(decks);
    const isIsochronScepterRight = runIsochronScepterTests(decks);
    const isBanishingKnackRight = runBanishingKnackTests(decks);
    const areComboLinesRight = runComboLineTests(decks);
    const areTutorsRight = runTutorsOntoBattlefieldTests(decks);
    const areUntappersRight = runUntapperTests(decks);
    const areGraveyardReturnsRight = runGraveyardReturnTests(decks);
    const areCheatsRight = runCheatIntoPlayTests(decks);
    const areValueSpellsRight = runValueSpellTests(decks);
    const areCedhMeasuresRight = runCedhMeasureTests(decks);
    const areCedhSpellsRight = runCedhSpellTests(decks);
    const isPodRankRight = runPodRankTests();
    const areEldraziRight = runEldraziTests(decks);
    const isProtectionRight = runProtectionTests(decks);
    const areInstantSpeedWinsRight = runInstantSpeedWinTests(decks);
    const isStolenRemovalRight = runStolenRemovalTests(decks);
    const isMnemonicBetrayalRight = runMnemonicBetrayalTests(decks);
    const areOpponentDrawsRight = runOpponentDrawTests(decks);
    const isImposterMechRight = runImposterMechTests(decks);
    const arePodCardsRight = runPodCardTests(decks);
    process.exit(
      podTestsPassed &&
        arePodCardsRight &&
        areLineStoppersRight &&
        areInstantSpeedWinsRight &&
        areExtraTurnSpellsRight &&
        isMnemonicBetrayalRight &&
        areOpponentDrawsRight &&
        areLandsAndManaRight &&
        areCheapArtifactsAndLandsRight &&
        isIsochronScepterRight &&
        isBanishingKnackRight &&
        areComboLinesRight &&
        isImposterMechRight &&
        areAlternativeCostsRight &&
        areCopiesOfEtaliRight &&
        isLogHarmless &&
        areCountersLogged &&
        arePaymentsLogged &&
        isExchangeRight &&
        areForcedAttacksRight &&
        areOpponentCastTriggersRight &&
        areStaxPiecesRight &&
        areLibraryDigsRight &&
        areBlinkAnswersRight &&
        isGemstoneCavernsRight &&
        areAnswerCardsRight &&
        isEdgarRemovalRight &&
        isSearchManaRight &&
        isBlinkRight &&
        isPlayableExileRight &&
        areDungeonsRight &&
        areTreasuresRight &&
        areCommonCardsRight &&
        areMergedCardsRight &&
        areAbilityCardsRight &&
        areUntilEndOfTurnEffectsRight &&
        isMonarchRight &&
        areDelayedTriggersRight &&
        arePlaneswalkersRight &&
        areBlackManaCardsRight &&
        areTutorAndValueCreaturesRight &&
        areBlueAndBlackCreaturesRight &&
        areCardDrawCardsRight &&
        areManaSourcesRight &&
        areTutorsRight &&
        areUntappersRight &&
        areGraveyardReturnsRight &&
        areCheatsRight &&
        areValueSpellsRight &&
        areCedhSpellsRight &&
        areCedhMeasuresRight &&
        doSpiritsReturnRight &&
        areCodieCardsRight &&
        isPodRankRight &&
        areEldraziRight &&
        isProtectionRight &&
        isStolenRemovalRight
        ? 0
        : 1,
    );
  }
  if (args.rankMerge) {
    const rankings = args.lists.map(readCounts);
    for (const [index, counts] of rankings.entries())
      printRanking(args.lists[index], counts);
    printRanking('both lists together', mergeCounts(rankings));
    return;
  }
  const spec = Pod.podSpec(
    decks,
    args.lists,
    args.turns ?? DEFAULT_ROUNDS_CAP,
    deckSettings,
    threat,
    policy,
  );
  spec.rank = args.rank;
  await addMissingCards(spec.lists);
  if (args.trace) {
    printTracedGames(args, decks, spec);
    return;
  }
  let workers = args.workers;
  let dutyPercent = 100;
  if (wantsEcoMode(args)) ({ workers, dutyPercent } = enableEcoMode(args));
  const games = args.gamesGiven ? args.games : DEFAULT_GAMES;
  const startTime = Date.now();
  const logSession = new LogSession(!args.noLog);
  const runFolder = logSession.startRun(() => createPodRunFolder(spec, games));
  const result = await Pod.simulatePod(
    spec,
    games,
    workers,
    dutyPercent,
    runFolder,
  );
  logSession.finishRun(runFolder, result.logRows);
  const report = buildPodReport(spec, result.games);
  const counts = args.rank
    ? countCardsSeen(result.games, loadDecklist(spec.lists[0]).library)
    : null;
  // a rank run keeps its counts in the report, so the app can merge it with other runs
  logSession.saveReport({
    ...report,
    ...(counts
      ? { rank: buildPodRankReport(spec.decks[0], [spec.lists[0]], counts) }
      : {}),
    runFolder: runFolder && path.basename(runFolder),
  });
  printPod(report);
  if (counts) {
    printRanking(`${spec.decks[0]} (${spec.lists[0]})`, counts);
    if (args.rankSave) writeCounts(args.rankSave, counts);
  }
  logSession.printGamesWorthALook();
  console.log(`\n(${((Date.now() - startTime) / 1000).toFixed(0)}s)`);
}

/** --trace: plays a few games with the full play-by-play log. */
function printTracedGames(
  args: Args,
  decks: Record<string, Deck>,
  spec: PodSpec,
): void {
  for (let seed = args.seed; seed < args.seed + args.trace; seed++) {
    const game = Pod.playPod(decks, spec, seed, true);
    const title = `Pod game, seed ${seed}: ${describePodResult(spec, game)}`;
    console.log(
      '\n' + formatGameLog(game.log!, { title, showMoves: args.showMoves }),
    );
  }
}
