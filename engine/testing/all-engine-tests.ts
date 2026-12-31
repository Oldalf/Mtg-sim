/** Every test of the engine (`npm run pod -- --test`), in the order they run. A new test file is added to ENGINE_TESTS. */
import type { Deck } from '../run/runner';
import { runPodTests } from '../pod/pod.test';
import { runProtectionTests } from '../pod/pod-protection.test';
import { runInstantSpeedWinTests } from '../pod/pod-instant-speed-wins.test';
import { runStolenRemovalTests } from '../pod/pod-stolen-removal.test';
import { runMnemonicBetrayalTests } from '../pod/pod-mnemonic-betrayal.test';
import { runOpponentDrawTests } from '../pod/pod-opponent-draws.test';
import { runImposterMechTests } from '../pod/pod-imposter-mech.test';
import { runEldraziTests } from '../pod/pod-eldrazi.test';
import { runControlExchangeTests } from '../pod/pod-exchange.test';
import { runPodCardTests } from '../pod/pod-cards.test';
import { runForcedAttackTests } from '../pod/pod-forced-attacks.test';
import { runDungeonTests } from '../game/dungeons.test';
import { runBlinkTests } from '../game/blink.test';
import { runPlayableExileTests } from '../game/playable-exile.test';
import { runTreasureTests } from '../game/treasure.test';
import { runPodRankTests } from '../pod/pod-rank.test';
import { runCardDrawTests } from '../game/card-draw.test';
import { runCommonCardTests } from '../game/common-cards.test';
import { runMergedCardTests } from '../card-rules/merged-cards.test';
import { runActivatedAbilityCardTests } from '../card-rules/activated-ability-cards.test';
import { runUntilEndOfTurnTests } from '../card-rules/until-end-of-turn.test';
import { runAlternativeCostTests } from '../card-rules/alternative-costs.test';
import { runCopiesOfEtaliTests } from '../card-rules/copies-of-etali.test';
import { runMonarchTests } from '../card-rules/monarch.test';
import { runDelayedTriggerTests } from '../card-rules/delayed-triggers.test';
import { runPlaneswalkerTests } from '../card-rules/planeswalkers.test';
import { runBlackManaTests } from '../card-rules/black-mana.test';
import { runBlueAndBlackCreatureTests } from '../card-rules/blue-and-black-creatures.test';
import { runTutorAndValueCreatureTests } from '../card-rules/tutor-and-value-creatures.test';
import { runExtraTurnSpellTests } from '../card-rules/extra-turn-spells.test';
import { runSpiritReturnTests } from '../card-rules/spirit-returns.test';
import { runCodieCardTests } from '../card-rules/codie-cards.test';
import { runManaSourceTests } from '../card-rules/mana-sources.test';
import { runLandAndManaTests } from '../card-rules/lands-and-mana.test';
import { runCheapArtifactAndLandTests } from '../card-rules/cheap-artifacts.test';
import { runIsochronScepterTests } from '../card-rules/isochron-scepter.test';
import { runBanishingKnackTests } from '../card-rules/banishing-knack.test';
import { runComboLineTests } from '../game/combo-line.test';
import { runTutorsOntoBattlefieldTests } from '../card-rules/tutors-onto-battlefield.test';
import { runUntapperTests } from '../card-rules/untappers.test';
import { runCheatIntoPlayTests } from '../card-rules/cheat-into-play.test';
import { runGraveyardReturnTests } from '../card-rules/graveyard-returns.test';
import { runValueSpellTests } from '../card-rules/value-spells.test';
import { runCedhSpellTests } from '../card-rules/cedh-spells.test';
import { runCedhMeasureTests } from '../game/cedh-measures.test';
import { runSearchManaTests } from '../game/search-mana.test';
import { runBlinkAnswerTests } from '../pod/pod-blink-answer.test';
import { runGemstoneCavernsTests } from '../pod/pod-gemstone-caverns.test';
import { runAnswerCardTests } from '../pod/pod-answer-cards.test';
import { runEdgarRemovalTests } from '../pod/pod-edgar-removal.test';
import { runOpponentCastTests } from '../pod/pod-opponent-cast.test';
import { runStaxTests } from '../pod/pod-stax.test';
import { runLineStopperTests } from '../pod/pod-line-stoppers.test';
import { runLibraryDigTests } from '../card-rules/library-digs.test';
import {
  runPodLogTests,
  runPaymentLogTests,
  runPlayerCounterTests,
} from '../game-log/game-log.test';

/** Prints its results and returns true when all of them are right. */
type EngineTest = (allDecks: Record<string, Deck>) => boolean;

const ENGINE_TESTS: EngineTest[] = [
  runPodTests,
  runPodLogTests,
  runPlayerCounterTests,
  runPaymentLogTests,
  runControlExchangeTests,
  runForcedAttackTests,
  runOpponentCastTests,
  runStaxTests,
  runLineStopperTests,
  runLibraryDigTests,
  runBlinkAnswerTests,
  runGemstoneCavernsTests,
  runAnswerCardTests,
  runEdgarRemovalTests,
  runSearchManaTests,
  runBlinkTests,
  runPlayableExileTests,
  runDungeonTests,
  runTreasureTests,
  runCommonCardTests,
  runMergedCardTests,
  runActivatedAbilityCardTests,
  runUntilEndOfTurnTests,
  runAlternativeCostTests,
  runCopiesOfEtaliTests,
  runMonarchTests,
  runDelayedTriggerTests,
  runPlaneswalkerTests,
  runBlackManaTests,
  runTutorAndValueCreatureTests,
  runBlueAndBlackCreatureTests,
  runExtraTurnSpellTests,
  runCardDrawTests,
  runSpiritReturnTests,
  runCodieCardTests,
  runManaSourceTests,
  runLandAndManaTests,
  runCheapArtifactAndLandTests,
  runIsochronScepterTests,
  runBanishingKnackTests,
  runComboLineTests,
  runTutorsOntoBattlefieldTests,
  runUntapperTests,
  runGraveyardReturnTests,
  runCheatIntoPlayTests,
  runValueSpellTests,
  runCedhMeasureTests,
  runCedhSpellTests,
  runPodRankTests,
  runEldraziTests,
  runProtectionTests,
  runInstantSpeedWinTests,
  runStolenRemovalTests,
  runMnemonicBetrayalTests,
  runOpponentDrawTests,
  runImposterMechTests,
  runPodCardTests,
];

/** Runs every test, also after one has failed. */
export function runAllEngineTests(allDecks: Record<string, Deck>): boolean {
  const results = ENGINE_TESTS.map((runTest) => runTest(allDecks));
  return results.every((hasPassed) => hasPassed);
}
