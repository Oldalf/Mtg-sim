/** Runs the installed Chrome or Edge without a window and steers it over its own debugging connection. */
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const BROWSER_PATHS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];
const START_TIMEOUT_MS = 20_000;

export interface Rectangle {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BrowserPage {
  /** The value of a JavaScript expression in the page; waits when it is a promise */
  evaluate<Value>(expression: string): Promise<Value>;
  /** A JPEG of part of the page, enlarged `scale` times */
  screenshot(area: Rectangle, scale: number): Promise<Buffer>;
  /** The page as a PDF, in the paper size its styles ask for */
  printToPdf(): Promise<Buffer>;
}

/** Chrome writes its port and address to this file when it is ready. */
async function readDebuggingAddress(profileFolder: string) {
  const portFile = path.join(profileFolder, 'DevToolsActivePort');
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const lines = fs.existsSync(portFile)
      ? fs.readFileSync(portFile, 'utf8').split('\n')
      : [];
    if (lines.length >= 2) return `ws://127.0.0.1:${lines[0]}${lines[1]}`;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('The browser did not start');
}

type SendCommand = (
  method: string,
  params?: object,
  sessionId?: string,
) => Promise<any>;

/** Opens the connection. Each command gets a number, and the answer with the same number belongs to it. */
async function connect(address: string): Promise<SendCommand> {
  const socket = new WebSocket(address);
  await new Promise<void>((resolve, reject) => {
    socket.onopen = () => resolve();
    socket.onerror = () => reject(new Error('Could not reach the browser'));
  });
  const waiting = new Map<number, (answer: any) => void>();
  socket.onmessage = (message) => {
    const answer = JSON.parse(String(message.data));
    waiting.get(answer.id)?.(answer);
    waiting.delete(answer.id);
  };
  socket.onclose = () => {
    for (const settle of waiting.values())
      settle({ error: { message: 'the browser closed' } });
    waiting.clear();
  };
  let lastId = 0;
  return (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++lastId;
      waiting.set(id, (answer) =>
        answer.error
          ? reject(new Error(`${method}: ${answer.error.message}`))
          : resolve(answer.result),
      );
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
}

async function openPage(
  sendCommand: SendCommand,
  url: string,
): Promise<BrowserPage> {
  const { targetId } = await sendCommand('Target.createTarget', { url });
  const { sessionId } = await sendCommand('Target.attachToTarget', {
    targetId,
    flatten: true,
  });
  const evaluate = async <Value>(expression: string): Promise<Value> => {
    const answer = await sendCommand(
      'Runtime.evaluate',
      { expression, awaitPromise: true, returnByValue: true },
      sessionId,
    );
    if (answer.exceptionDetails)
      throw new Error(
        answer.exceptionDetails.exception?.description ??
          answer.exceptionDetails.text,
      );
    return answer.result.value;
  };
  while (
    !(await evaluate<boolean>(
      `document.readyState === 'complete' && location.href !== 'about:blank'`,
    ))
  )
    await new Promise((resolve) => setTimeout(resolve, 50));
  return {
    evaluate,
    async screenshot(area, scale) {
      const { data } = await sendCommand(
        'Page.captureScreenshot',
        {
          format: 'jpeg',
          quality: 95,
          clip: { ...area, scale },
          captureBeyondViewport: true,
        },
        sessionId,
      );
      return Buffer.from(data, 'base64');
    },
    async printToPdf() {
      const { data } = await sendCommand(
        'Page.printToPDF',
        { printBackground: true, preferCSSPageSize: true },
        sessionId,
      );
      return Buffer.from(data, 'base64');
    },
  };
}

/** Opens a page, does the work and always closes the browser again. */
export async function withBrowserPage<Result>(
  url: string,
  useThePage: (page: BrowserPage) => Promise<Result>,
): Promise<Result> {
  const browserPath = BROWSER_PATHS.find((file) => fs.existsSync(file));
  if (!browserPath) throw new Error('Install Chrome or Edge to draw the cards');
  const profileFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'proxies-'));
  const browser = spawn(
    browserPath,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profileFolder}`,
      '--no-first-run',
      '--disable-extensions',
      // Taking the pictures is about seven times faster without the graphics card
      '--disable-gpu',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  const browserClosed = new Promise((resolve) => browser.once('exit', resolve));
  let sendCommand: SendCommand | null = null;
  try {
    sendCommand = await connect(await readDebuggingAddress(profileFolder));
    return await useThePage(await openPage(sendCommand, url));
  } finally {
    if (sendCommand) await sendCommand('Browser.close').catch(() => {});
    else browser.kill();
    await browserClosed;
    fs.rmSync(profileFolder, { recursive: true, force: true, maxRetries: 10 });
  }
}
