/**
 * The log analyzer (tools/analyze.ts) takes up to half a minute and cannot report in the middle of a turn, so the
 * app runs it in one worker thread: the server stays free, and Stop ends the worker. The same bundle (dist/sim.js)
 * runs as the worker; sim.ts sends it the job.
 */
import { Worker } from 'worker_threads';
import type { AnalyzeReport } from '../../shared/report-types';
import type { Deck } from './runner';
import { analyzeRealLog } from '../tools/analyze';
import type { RunControl } from './worker-pool';

/** What the worker is asked: the files are full paths. */
export interface AnalyzeJob {
  analyze: {
    deck: string;
    logFile: string;
    listFile: string;
    aiRuns: number;
    budget: number;
  };
}

/** What the worker sends back: progress while it works, then the report. */
export type AnalyzeMessage =
  { stepsDone: number } | { report: AnalyzeReport } | { error: string };

/** In the worker: does the job and sends its messages. */
export function runAnalyzeJob(
  decks: Record<string, Deck>,
  job: AnalyzeJob,
  send: (message: AnalyzeMessage) => void,
): void {
  const { deck, logFile, listFile, aiRuns, budget } = job.analyze;
  try {
    const report = analyzeRealLog(
      decks[deck],
      logFile,
      listFile,
      aiRuns,
      budget,
      (stepsDone) => send({ stepsDone }),
    );
    send({ report });
  } catch (error) {
    send({ error: error instanceof Error ? error.message : String(error) });
  }
}

/**
 * Runs the job in a worker. Resolves with the report, or undefined when the stop signal ended the worker first;
 * rejects with what went wrong. onProgress gets the steps done (checked turns, then AI replays).
 */
export function analyzeInWorker(
  job: AnalyzeJob,
  control: RunControl = {},
): Promise<AnalyzeReport | undefined> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(__filename, { workerData: 'sim-worker' });
    const stop = () => {
      void worker.terminate();
      resolve(undefined);
    };
    control.stopSignal?.addEventListener('abort', stop);
    worker.on('message', (message: AnalyzeMessage) => {
      if ('stepsDone' in message) control.onProgress?.(message.stepsDone, 0);
      else {
        void worker.terminate();
        if ('report' in message) resolve(message.report);
        else reject(new Error(message.error));
      }
    });
    worker.on('error', reject);
    worker.on('exit', () => {
      control.stopSignal?.removeEventListener('abort', stop);
      resolve(undefined);
    });
    worker.postMessage(job);
  });
}
