/** Judging the cards of a list: --rank (which cards help most when seen early) and --cut (replace a card by a land). */
import * as fs from 'fs';
import * as path from 'path';
import * as C from '../cards/cards';
import { Config } from '../game/game-types';
import { buildKillTurnReport, printCompare, table } from './report';
import { Deck, simulate, WinTurnAndCards } from '../run/runner';
import type { RankReport, RankRow } from '../../shared/report-types';

const signed = (x: number, decimals: number) =>
  (x >= 0 ? '+' : '') + x.toFixed(decimals);
const padLeft = (text: string, width: number) => text.padStart(width);

/** --rank: how much sooner the deck kills when it has seen a card by turn 4. This shows correlation, not proof. */
export async function rank(
  deck: Deck,
  listFile: string,
  gameCount: number,
  config: Config,
  workers: number,
): Promise<void> {
  const games = (
    await simulate(deck, listFile, gameCount, config, workers, 'seen4')
  ).seen4!;
  printRankReport(
    buildRankReport(deck, C.loadDecklist(listFile), games, config),
  );
}

/** The ranking as data, from games played with 'seen4': what `printRankReport` prints and the page shows. */
export function buildRankReport(
  deck: Deck,
  decklist: C.Decklist,
  games: WinTurnAndCards[],
  config: Config,
): RankReport {
  const maxTurn = config.max_turn as number;
  const rankTurn = deck.rankTurn ?? 7;
  const protection = deck.rankProtect;
  const isProtected = (card: string) =>
    !!protection &&
    ((protection.cards ?? []).includes(card) ||
      (protection.sections.includes(decklist.sections[card] ?? '') &&
        !(protection.except ?? []).includes(card)));
  // a game with no kill counts as the turn after the last one
  const turnOf = (killTurn: number | null) =>
    killTurn === null ? maxTurn + 1 : killTurn;
  const percentKillingBy = (turns: number[]) =>
    (turns.filter((turn) => turn <= rankTurn).length / turns.length) * 100;
  const mean = (numbers: number[]) =>
    numbers.reduce((sum, value) => sum + value, 0) / numbers.length;

  const rankings: RankRow[] = [];
  for (const card of [...new Set(decklist.library)].sort()) {
    const turnsWithCard = games
      .filter(([, cardsSeen]) => cardsSeen.includes(card))
      .map(([killTurn]) => turnOf(killTurn));
    const turnsWithoutCard = games
      .filter(([, cardsSeen]) => !cardsSeen.includes(card))
      .map(([killTurn]) => turnOf(killTurn));
    if (turnsWithCard.length < 30 || turnsWithoutCard.length < 30) continue;
    rankings.push({
      card,
      turnsSooner: mean(turnsWithoutCard) - mean(turnsWithCard),
      winByRankTurnPointsMore:
        percentKillingBy(turnsWithCard) - percentKillingBy(turnsWithoutCard),
      seenPercent: (turnsWithCard.length / games.length) * 100,
    });
  }
  rankings.sort(
    (first, second) =>
      second.turnsSooner - first.turnsSooner ||
      second.winByRankTurnPointsMore - first.winByRankTurnPointsMore,
  );
  const notJudged = rankings.filter((row) => isProtected(row.card));
  return {
    kind: 'rank',
    gameCount: games.length,
    maxTurn,
    rankTurn,
    rows: rankings.filter((row) => !isProtected(row.card)),
    notJudged,
    notJudgedSections: protection?.sections ?? [],
  };
}

export function printRankReport(report: RankReport): void {
  const { maxTurn, rankTurn, notJudged } = report;
  console.log(
    `${report.gameCount} games. 'Faster' = how many turns sooner you kill on average when you had seen the card by turn 4`,
  );
  console.log(
    `(no kill by turn ${maxTurn} counts as turn ${maxTurn + 1}).  Noise is roughly +/-0.08 turns and +/-3 points.`,
  );
  console.log(
    'This shows correlation, not proof: test a low-ranked card with a cut test before cutting it.\n' +
      'A card is compared with the cards drawn instead of it, not with a land: one as good as a land ranks below 0\n' +
      '(lands rank above 0). It cannot see what a goldfish game cannot (interaction, answers), nor a card that wins\n' +
      'only with others later than turn 4.\n',
  );
  const printRow = (row: RankRow) =>
    console.log(
      `  ${row.card.padEnd(38)} ${padLeft(signed(row.turnsSooner, 2), 7)} ${padLeft(signed(row.winByRankTurnPointsMore, 1), 10)}% ` +
        `${padLeft(row.seenPercent.toFixed(0), 7)}%`,
    );
  console.log(
    `  ${'card'.padEnd(38)} ${padLeft('faster', 7)} ${padLeft(`win by T${rankTurn}`, 11)} ${padLeft('seen in', 8)}`,
  );
  for (const row of report.rows) printRow(row);
  if (notJudged.length) {
    console.log(
      `
  Not judged (${report.notJudgedSections.join(' / ')}: interaction does nothing against goldfish opponents, like ` +
        'counterspells; keep or cut them on judgement):',
    );
    for (const row of notJudged) printRow(row);
  }
}

/** Writes a copy of a decklist with one copy of `card` replaced by one `replacement` (a basic land). */
export function cutVariant(
  baseListFile: string,
  card: string,
  replacement: string,
  outFile: string,
): void {
  const lines = fs.readFileSync(baseListFile, 'utf-8').split(/\r?\n/);
  const outLines: string[] = [];
  let removed = false;
  let added = false;
  for (const line of lines) {
    const cardLine = C.parseDecklistLine(line);
    if (cardLine && !removed && cardLine.name === card) {
      removed = true;
      if (cardLine.count > 1)
        outLines.push(`${cardLine.count - 1}x ${cardLine.writtenText}`);
      continue;
    }
    if (cardLine && !added && cardLine.name === replacement) {
      outLines.push(`${cardLine.count + 1}x ${cardLine.writtenText}`);
      added = true;
      continue;
    }
    outLines.push(line);
  }
  if (!removed) throw new Error(`'${card}' is not in ${baseListFile}`);
  if (!added) outLines.push(`1x ${replacement}`);
  fs.writeFileSync(outFile, outLines.join('\n').replace(/\n*$/, '\n'), 'utf-8');
}

const cutFolderOf = (deck: Deck) => path.join(deck.dir, 'lists', 'cuts');

/** The variant lists of a cut test, written to the deck's lists/cuts/: one per card, in the order of the cards. */
export function writeCutVariants(
  deck: Deck,
  listFile: string,
  cards: string[],
  replacement: string,
): string[] {
  fs.mkdirSync(cutFolderOf(deck), { recursive: true });
  return cards.map((card) => {
    const variantFile = path.join(
      cutFolderOf(deck),
      'cut_' +
        card.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') +
        '.txt',
    );
    cutVariant(listFile, card, replacement, variantFile);
    return variantFile;
  });
}

/** --cut: replaces each card in turn by a land and compares the results with the original list. */
export async function cuts(
  deck: Deck,
  listFile: string,
  cards: string[],
  replacement: string,
  gameCount: number,
  config: Config,
  workers: number,
): Promise<void> {
  const variantFiles = writeCutVariants(deck, listFile, cards, replacement);
  const maxTurn = config.max_turn as number;
  const killTable = async (file: string) =>
    table(
      (await simulate(deck, file, gameCount, config, workers)).kills!,
      maxTurn,
    );
  const tables = [await killTable(listFile)];
  for (const [index, card] of cards.entries()) {
    tables.push(await killTable(variantFiles[index]));
    console.log(`  done: cut ${card}`);
  }
  console.log(
    `\nEach card replaced by 1 ${replacement}. A difference near 0 or positive means the land does as well.`,
  );
  printCompare(
    buildKillTurnReport(
      [listFile, ...variantFiles],
      tables,
      config,
      gameCount,
      deck.metrics,
      deck.compareTurns,
    ),
  );
  console.log(`\nVariant lists are saved in ${cutFolderOf(deck)}.`);
}
