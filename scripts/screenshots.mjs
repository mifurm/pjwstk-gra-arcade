// Captures documentation screenshots of the real page (phone + LCD close-ups).
//   node scripts/screenshots.mjs [outputDir]          (defaults to docs/img, serves dist/ locally)
//   BASE_URL=https://.../ node scripts/screenshots.mjs  (captures the deployed site instead)
import { mkdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { startServer } from './serve.mjs';

const out = resolve(process.argv[2] ?? 'docs/img');
mkdirSync(out, { recursive: true });

let server = null;
let baseUrl = process.env.BASE_URL;
if (baseUrl) {
  if (!baseUrl.endsWith('/')) baseUrl += '/';
} else {
  const root = resolve(import.meta.dirname, '..', 'dist');
  if (!existsSync(join(root, 'index.html'))) throw new Error('Run "npm run build" first');
  server = await startServer({ root });
  baseUrl = server.url;
}

const browser = await chromium.launch();

async function open({ seed = 1, timescale = 1, viewport = { width: 1100, height: 900 }, dpr = 2 } = {}) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: dpr });
  const page = await context.newPage();
  await page.goto(`${baseUrl}?seed=${seed}${timescale > 1 ? `&timescale=${timescale}` : ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__arcade !== undefined);
  return { page, close: () => context.close() };
}

const press = async (page, ...keys) => {
  for (const key of keys) await page.keyboard.press(key);
};
const until = (page, predicate, timeout = 30000) =>
  page.waitForFunction((source) => new Function('snapshot', `return (${source})(snapshot)`)(window.__arcade.snapshot()), predicate.toString(), { timeout, polling: 25 });
const lcd = (page, name) => page.locator('#lcd-glass').screenshot({ path: join(out, `${name}.png`) });
const phone = (page, name) => page.locator('#phone').screenshot({ path: join(out, `${name}.png`) });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// --- the menu and start screens --------------------------------------------------------------
{
  const { page, close } = await open();
  await page.screenshot({ path: join(out, 'page-desktop.png'), scale: 'css' });
  await lcd(page, 'lcd-menu');
  await press(page, '1');
  await lcd(page, 'lcd-snake-start');
  await press(page, 'Escape', '3');
  await lcd(page, 'lcd-wolf-start');
  await close();
}

// --- Snake: a steering bot grows the snake, then the maze wall ends the run --------------------
{
  const { page, close } = await open({ seed: 5, timescale: 4 });
  await press(page, '1', 'ArrowDown', 'ArrowRight', 'ArrowRight', 'ArrowUp', 'Enter'); // level 3
  await until(page, (s) => s.screen === 'play');
  await page.evaluate(async () => {
    const keyFor = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
    const delta = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const opposite = { up: 'down', down: 'up', left: 'right', right: 'left' };
    const started = performance.now();
    for (;;) {
      const { state, screen } = window.__arcade.snapshot();
      if (screen !== 'play' || state.eaten >= 7 || performance.now() - started > 40000) return;
      const [head, ...body] = state.snake;
      const blocked = new Set(body.slice(0, -1).map((cell) => `${cell.x},${cell.y}`));
      const target = state.bonus ?? state.food;
      let best = null;
      for (const direction of Object.keys(delta)) {
        if (direction === opposite[state.direction]) continue;
        const x = (head.x + delta[direction][0] + state.cols) % state.cols;
        const y = (head.y + delta[direction][1] + state.rows) % state.rows;
        if (blocked.has(`${x},${y}`)) continue;
        const dx = Math.min(Math.abs(x - target.x), state.cols - Math.abs(x - target.x));
        const dy = Math.min(Math.abs(y - target.y), state.rows - Math.abs(y - target.y));
        const distance = dx + dy + (direction === state.direction ? -0.1 : 0);
        if (best === null || distance < best.distance) best = { direction, distance };
      }
      if (best && best.direction !== state.direction) window.dispatchEvent(new KeyboardEvent('keydown', { key: keyFor[best.direction] }));
      await new Promise((done) => setTimeout(done, 12));
    }
  });
  await press(page, 'p');
  await lcd(page, 'lcd-snake-pause');
  await phone(page, 'phone-snake-pause');
  await press(page, 'p');
  await press(page, 'Escape', 'Escape', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowUp', 'Enter'); // maze 1
  await lcd(page, 'lcd-snake-maze');
  await until(page, (s) => s.screen === 'over');
  await lcd(page, 'lcd-snake-over');
  await close();
}

// --- Tetris -----------------------------------------------------------------------------------
{
  const { page, close } = await open({ seed: 21 });
  await press(page, '2', 'Enter');
  await until(page, (s) => s.screen === 'play');
  const moves = [['ArrowLeft', 'ArrowLeft', 'ArrowLeft'], ['ArrowRight', 'ArrowRight', 'ArrowRight'], ['ArrowLeft'], ['ArrowRight'], [], ['ArrowLeft', 'ArrowLeft'], ['ArrowRight', 'ArrowRight'], ['ArrowUp'], ['ArrowUp', 'ArrowLeft']];
  for (const keys of moves) {
    await press(page, ...keys, ' ');
    await sleep(60);
  }
  await sleep(300);
  await lcd(page, 'lcd-tetris-play');
  await phone(page, 'phone-tetris-play');
  for (let i = 0; i < 40; i += 1) {
    if ((await page.evaluate(() => window.__arcade.snapshot().screen)) === 'over') break;
    await press(page, ' ');
  }
  await lcd(page, 'lcd-tetris-over');
  await close();
}

// --- Wolf & Hare: a bot catches eggs; capture the moment the hare is out ---------------------------
for (const [mode, keys] of [['a', []], ['b', ['ArrowDown', 'ArrowRight', 'ArrowUp']]]) {
  const { page, close } = await open({ seed: 9, timescale: 4 });
  await press(page, '3', ...keys, 'Enter');
  await until(page, (s) => s.screen === 'play');
  await page.evaluate(() => {
    const keyFor = ['1', '7', '3', '9'];
    window.__bot = setInterval(() => {
      const { state, screen } = window.__arcade.snapshot();
      if (screen !== 'play' || !state.eggs.length) return;
      const target = state.eggs.reduce((a, b) => (b.pos > a.pos ? b : a));
      if (state.wolf !== target.chute) window.dispatchEvent(new KeyboardEvent('keydown', { key: keyFor[target.chute] }));
    }, 8);
  });
  await until(page, (s) => s.state.score >= 6 && s.state.eggs.length >= 1, 60000);
  await lcd(page, `lcd-wolf-${mode}-play`);
  if (mode === 'a') {
    await until(page, (s) => s.state.hare, 60000);
    await lcd(page, 'lcd-wolf-a-hare');
    await phone(page, 'phone-wolf-play');
    await page.locator('#phone-model').selectOption('6310');
    await phone(page, 'phone-6310-wolf-play');
    await page.locator('#phone-model').selectOption('3310');
    await page.evaluate(() => clearInterval(window.__bot));
    await until(page, (s) => s.state.penalty > 0, 60000);
    await lcd(page, 'lcd-wolf-a-penalty');
    await until(page, (s) => s.screen === 'over', 90000);
    await lcd(page, 'lcd-wolf-a-over');
  }
  await close();
}

// --- mobile --------------------------------------------------------------------------------------
{
  const { page, close } = await open({ viewport: { width: 390, height: 844 }, dpr: 3 });
  await page.screenshot({ path: join(out, 'page-mobile.png'), scale: 'css' });
  await close();
}

await browser.close();
await server?.close();
console.log(`Screenshots saved to ${out}`);
