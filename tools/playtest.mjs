// Headless playtest + screenshot capture for Gloamwick.
// Serves game/, drives headless Chrome over CDP, captures the four staged
// scenes into screenshots/, then actually plays: starts a run, walks with
// the keyboard, clicks a corridor to pathfind, pauses — asserting state
// moves and no page errors occur.
//   node tools/playtest.mjs

import { spawn } from 'node:child_process';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';

const PORT = 8947;
const CDP_PORT = 9351;
const BASE = `http://127.0.0.1:${PORT}`;
const SHOT_DIR = new URL('../screenshots/', import.meta.url).pathname;
mkdirSync(SHOT_DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn('node', ['serve.ts', String(PORT)], { stdio: 'ignore' });
const chrome = spawn(
  process.env.CHROME_BIN || '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  ['--headless=new', '--disable-gpu', '--no-sandbox',
    `--remote-debugging-port=${CDP_PORT}`, '--window-size=1280,800',
    '--user-data-dir=/tmp/gloamwick-profile', '--hide-scrollbars', 'about:blank'],
  { stdio: 'ignore' },
);

async function connect() {
  for (let i = 0; i < 80; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json`)).json();
      const page = targets.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* chrome not up yet */ }
    await sleep(250);
  }
  throw new Error('chrome did not start');
}

const ws = new WebSocket(await connect());
await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }));
let nextId = 1;
const pending = new Map();
const pageErrors = [];
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method === 'Runtime.exceptionThrown') pageErrors.push(msg.params.exceptionDetails?.text || 'exception');
  if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') pageErrors.push(msg.params.entry.text);
});
function send(method, params = {}) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve) => pending.set(id, resolve));
}
async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.result?.exceptionDetails) throw new Error(JSON.stringify(res.result.exceptionDetails).slice(0, 300));
  return res.result?.result?.value;
}
async function goto(url) {
  await send('Page.navigate', { url });
  await sleep(900);
}
async function key(code, keyName) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: keyName, windowsVirtualKeyCode: 0 });
  await sleep(120);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: keyName, windowsVirtualKeyCode: 0 });
}
async function holdKey(code, keyName, ms) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: keyName, windowsVirtualKeyCode: 0 });
  await sleep(ms);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: keyName, windowsVirtualKeyCode: 0 });
}

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

const shots = [
  ['1-cover.jpg', 'cover'],
  ['2-title.jpg', 'title'],
  ['3-hunt.jpg', 'hunt'],
  ['4-cleared.jpg', 'cleared'],
];
for (const [name, scene] of shots) {
  await goto(`${BASE}/?shot=${scene}`);
  for (let i = 0; i < 40; i++) {
    const ready = await evaluate('Boolean(window.__gloamwick)').catch(() => false);
    if (ready) break;
    await sleep(250);
  }
  await sleep(500);
  const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 84 });
  writeFileSync(SHOT_DIR + name, Buffer.from(shot.result.data, 'base64'));
  console.log(name, statSync(SHOT_DIR + name).size, 'bytes');
}

// Play a real slice: title -> run -> keyboard walk -> click pathfind -> pause.
await goto(`${BASE}/`);
await key('Enter', 'Enter');
await sleep(400);
const screenAfterStart = await evaluate('window.__gloamwick.screen');
for (const [code, name] of [['KeyD', 'd'], ['KeyW', 'w'], ['KeyD', 'd'], ['KeyS', 's'], ['KeyA', 'a'], ['KeyW', 'w']]) {
  await holdKey(code, name, 650);
}
const afterKeys = await evaluate('({steps: __gloamwick.steps, elapsed: __gloamwick.elapsed, explored: __gloamwick.explored.size, screen: __gloamwick.screen})');
let afterClick = await evaluate('({steps: __gloamwick.steps, screen: __gloamwick.screen, oil: __gloamwick.player.oil})');
for (const [cx, cy] of [[480, 420], [700, 300], [300, 600], [820, 650], [200, 250], [600, 700]]) {
  if (afterClick.steps > afterKeys.steps + 2) break;
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx, y: cy, button: 'left', clickCount: 1 });
  await sleep(2600);
  afterClick = await evaluate('({steps: __gloamwick.steps, screen: __gloamwick.screen, oil: __gloamwick.player.oil})');
}
await key('KeyP', 'p');
await sleep(250);
const paused = await evaluate('window.__gloamwick.screen');
console.log(JSON.stringify({ screenAfterStart, afterKeys, afterClick, paused, pageErrors }));

const ok = screenAfterStart === 'play' && afterKeys.steps > 3 && afterKeys.explored > 20
  && afterClick.steps > afterKeys.steps && paused === 'paused' && pageErrors.length === 0;
console.log(ok ? 'playtest OK' : 'playtest FAILED');
ws.close();
chrome.kill();
server.kill();
process.exit(ok ? 0 : 1);
