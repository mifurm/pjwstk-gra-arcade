// End-to-end tests: the real page in headless Chromium.
//   npm run build && npm run test:e2e                 -> tests the freshly built dist/ on a local server
//   BASE_URL=https://example.github.io/app/ npm run test:e2e   -> tests a deployed site ("live testing")
//   E2E_SCREENSHOTS=test-results/shots ...             -> also saves screenshots of key moments
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { chromium, firefox, webkit } from 'playwright';
import { GAMES } from '../../src/games/index.js';
import { getSkinText, getText } from '../../src/i18n.js';
import { LCD_COLORS, PHONE_SKINS } from '../../src/skins.js';
import { startServer } from '../../scripts/serve.mjs';

const LIVE_URL = process.env.BASE_URL;
const SHOTS = process.env.E2E_SCREENSHOTS;
const ENGINE_NAME = process.env.E2E_BROWSER ?? 'chromium'; // chromium | firefox | webkit
const ROOT = resolve(import.meta.dirname, '../..');
const MENU_GAMES = GAMES.slice(0, 10).map((entry, i) => [String((i + 1) % 10), entry.meta.id]);

let browser;
let localServer = null;
let baseUrl;

before(async () => {
  if (LIVE_URL) {
    baseUrl = LIVE_URL.endsWith('/') ? LIVE_URL : `${LIVE_URL}/`;
  } else {
    const root = resolve(ROOT, process.env.E2E_DIR ?? 'dist');
    assert.ok(existsSync(join(root, 'index.html')), `${root} has no index.html - run "npm run build" first`);
    localServer = await startServer({ root });
    baseUrl = localServer.url;
  }
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  const engine = { chromium, firefox, webkit }[ENGINE_NAME];
  assert.ok(engine, `unknown E2E_BROWSER "${ENGINE_NAME}"`);
  browser = await engine.launch();
});

after(async () => {
  await browser?.close();
  await localServer?.close();
});

// ---- helpers ------------------------------------------------------------------------------------
async function open({ seed = 1, timescale = 1, viewport = { width: 1280, height: 800 }, dpr = 1, touch = false, skin = null, language = null } = {}) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch && ENGINE_NAME !== 'firefox' });
  const page = await context.newPage();
  const problems = [];
  page.on('console', (message) => message.type() === 'error' && problems.push(`console: ${message.text()}`));
  page.on('pageerror', (error) => problems.push(`pageerror: ${error}`));
  page.on('requestfailed', (request) => problems.push(`request failed: ${request.url()}`));
  page.on('response', (response) => response.status() >= 400 && problems.push(`${response.status()} ${response.url()}`));
  const query = `?seed=${seed}${timescale > 1 ? `&timescale=${timescale}` : ''}${skin ? `&phone=${skin}` : ''}${language ? `&lang=${language}` : ''}`;
  await page.goto(`${baseUrl}${query}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__arcade !== undefined);
  return { page, context, problems, close: () => context.close() };
}

const snap = (page) => page.evaluate(() => window.__arcade.snapshot());
const press = async (page, ...keys) => {
  for (const key of keys) await page.keyboard.press(key);
};
// Safari-style engines skip buttons with Tab unless Option is held.
const tab = (page) => page.keyboard.press(ENGINE_NAME === 'webkit' ? 'Alt+Tab' : 'Tab');
const until = (page, predicate, arg = null, timeout = 20000) =>
  page.waitForFunction(({ source, argument }) => new Function('snapshot', 'arg', `return (${source})(snapshot, arg)`)(window.__arcade.snapshot(), argument), { source: predicate.toString(), argument: arg }, { timeout, polling: 25 });
const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};
const keySizes = (page) =>
  page.locator('button[data-key]').evaluateAll((nodes) =>
    nodes.map((node) => {
      const box = node.getBoundingClientRect();
      return { name: node.getAttribute('aria-label'), width: box.width, height: box.height };
    }),
  );

// Starts a game from the menu with the keyboard: digit key, then Enter on "NOWA GRA".
async function start(page, digit) {
  await press(page, digit, 'Enter');
  await until(page, (s) => s.screen === 'play');
}

// Sets option rows on the start screen: [[rowIndex, 'ArrowRight' | 'ArrowLeft', times], ...] then returns to row 0.
async function configure(page, steps) {
  for (const [row, key, times] of steps) {
    for (let i = 0; i < row; i += 1) await press(page, 'ArrowDown');
    for (let i = 0; i < times; i += 1) await press(page, key);
    for (let i = 0; i < row; i += 1) await press(page, 'ArrowUp');
  }
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

describe('Nokia 3310 arcade (end to end)', { concurrency: 3 }, () => {
  test('all assets are served with the right types, and a live run serves the expected commit', async () => {
    const context = await browser.newContext();
    const files = ['', 'styles.css', 'src/main.js', 'src/phone.js', 'src/skins.js', 'src/i18n.js', 'src/lcd.js', 'src/font.js', 'src/rng.js', 'src/audio.js', 'src/storage.js', 'src/keys.js', 'src/games/index.js', ...GAMES.map((entry) => `src/games/${entry.meta.id}.js`)];
    for (const file of files) {
      const response = await context.request.get(`${baseUrl}${file}?cb=${Date.now()}`);
      assert.equal(response.status(), 200, `${file || 'index'} -> ${response.status()}`);
      const type = response.headers()['content-type'] ?? '';
      if (file.endsWith('.js')) assert.match(type, /javascript/, `${file} content-type ${type}`);
      if (file.endsWith('.css')) assert.match(type, /css/);
      if (file === '') assert.match(type, /html/);
    }

    const version = await (await context.request.get(`${baseUrl}version.json?cb=${Date.now()}`)).json();
    assert.ok(version.commit && version.builtAt, 'version.json carries the commit and build time');
    if (process.env.EXPECT_COMMIT) assert.equal(version.commit, process.env.EXPECT_COMMIT, 'the deployed site is the commit under test');
    await context.close();
  });

  test('loads cleanly, shows the games menu, and the LCD is crisp 1-bit dot-matrix', async () => {
    const { page, problems, close } = await open({ dpr: 2 });
    assert.match(await page.title(), /Nokia 3310/);
    await page.waitForFunction(() => window.__arcade.lcd().includes('#'), null, { timeout: 5000 }); // first animation frame
    const snapshot = await snap(page);
    assert.equal(snapshot.screen, 'menu');

    const lcd = await page.evaluate(() => {
      const canvas = document.querySelector('#lcd');
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      const colors = new Set();
      for (let i = 0; i < data.length; i += 4) colors.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
      return { width: canvas.width, height: canvas.height, colors: colors.size, label: canvas.getAttribute('aria-label'), art: window.__arcade.lcd() };
    });
    assert.equal(lcd.width % 84, 0, 'canvas width is a whole number of LCD cells');
    assert.equal(lcd.height % 48, 0, 'canvas height is a whole number of LCD cells');
    assert.ok(lcd.colors <= 3, `only gap/off/on colours, found ${lcd.colors} (anti-aliasing would add more)`);
    const aspect = lcd.height / 48 / (lcd.width / 84);
    assert.ok(aspect >= 1.0 && aspect <= 1.5, `LCD pixels are as tall as or taller than wide, like the real 3310 (${aspect.toFixed(2)})`);
    assert.ok(lcd.art.split('#').length > 150, 'the menu actually draws pixels');
    assert.match(lcd.label, /menu gier/i);
    await shot(page, '01-menu');
    assert.deepEqual(problems, []);
    await close();
  });

  test('keyboard drives the menu and start screen; options are remembered after a reload', async () => {
    const { page, problems, close } = await open();
    await press(page, 'ArrowDown', 'ArrowDown');
    assert.equal((await snap(page)).menuIndex, 2);
    await press(page, 'ArrowUp');
    assert.equal((await snap(page)).menuIndex, 1);
    await press(page, 'Enter');
    assert.deepEqual([(await snap(page)).screen, (await snap(page)).gameId], ['start', 'tetris']);
    await press(page, 'Escape');
    assert.equal((await snap(page)).screen, 'menu');

    await press(page, '3');
    assert.equal((await snap(page)).gameId, 'wolf-hare');
    await press(page, 'ArrowDown', 'ArrowRight');
    assert.equal((await snap(page)).options.mode, 'B');
    await shot(page, '02-start-wolf-mode-b');

    await page.reload();
    await page.waitForFunction(() => window.__arcade !== undefined);
    await press(page, '3');
    assert.equal((await snap(page)).options.mode, 'B', 'the chosen mode survives a reload');
    assert.deepEqual(problems, []);
    await close();
  });

  test('the catalogue lists all eleven games and every keyboard shortcut reaches the matching game', async () => {
    const { page, problems, close } = await open();
    await page.locator('.catalog summary').click();
    assert.equal(await page.locator('#games li').count(), 11);
    assert.deepEqual(await page.locator('#games li span').allTextContents(), GAMES.map((entry) => entry.meta.title));
    assert.deepEqual(
      await page.locator('#games kbd').allTextContents(),
      [...MENU_GAMES.map(([digit]) => digit), '·'],
    );
    await page.locator('.catalog summary').evaluate((node) => node.blur());
    for (const [digit, game] of MENU_GAMES) {
      await press(page, digit);
      assert.equal((await snap(page)).gameId, game);
      assert.equal((await snap(page)).screen, 'start');
      await press(page, 'Escape');
    }
    assert.equal((await snap(page)).menuIndex, 9);
    await press(page, 'ArrowDown');
    assert.equal((await snap(page)).menuIndex, 10);
    await press(page, 'Enter');
    assert.equal((await snap(page)).gameId, 'bantumi', 'scrolling reaches game 11');
    await press(page, 'Escape');
    await press(page, 'ArrowDown');
    assert.equal((await snap(page)).menuIndex, 0);
    assert.deepEqual(problems, []);
    await close();
  });

  test('English translates the page, every phone description and all eleven game screens', async () => {
    const { page, problems, close } = await open({ language: 'en', skin: '6310i', dpr: 2 });
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    assert.equal(await page.locator('#language').inputValue(), 'en');
    assert.match(await page.title(), /14 phones/);
    assert.match(await page.locator('#help-title').innerText(), /^controls$/i);
    assert.equal(await page.locator('#sound').innerText(), 'Sound: on');
    assert.equal(await page.locator('.side').getAttribute('aria-label'), 'Help and settings');
    assert.match(await page.locator('.fineprint').first().innerText(), /After pressing Tab/);
    for (const skin of PHONE_SKINS) {
      await page.getByLabel('Phone model', { exact: true }).selectOption(skin.id);
      assert.equal(await page.locator('#phone').getAttribute('aria-label'), `Nokia ${skin.id}-style phone`);
      assert.equal(await page.locator('#model-hint').innerText(), getSkinText(skin, 'en').hint);
      assert.equal(await page.locator('#model-detail').innerText(), `${skin.year} · ${getSkinText(skin, 'en').detail}`);
      for (const [key, label] of Object.entries(getText('en').keys.digits)) {
        assert.equal(await page.locator(`[data-key="${key}"]`).getAttribute('aria-label'), label);
      }
    }
    await page.locator('.catalog summary').click();
    assert.deepEqual(await page.locator('#games li span').allTextContents(), GAMES.map((entry) => entry.meta.english.title));
    await page.locator('.catalog summary').evaluate((node) => node.blur());
    for (const [i, [digit]] of MENU_GAMES.entries()) {
      await press(page, digit);
      assert.ok((await page.locator('#lcd').getAttribute('aria-label')).includes(GAMES[i].meta.english.title));
      await press(page, 'Enter', 'p');
      assert.equal((await snap(page)).screen, 'pause');
      assert.match(await page.locator('#lcd').getAttribute('aria-label'), /paused/);
      assert.match(await page.locator('#lcd').getAttribute('aria-label'), /Score/);
      await press(page, 'Escape', 'Escape');
    }
    await press(page, 'ArrowDown', 'Enter');
    assert.ok((await page.locator('#lcd').getAttribute('aria-label')).includes('Bantumi'));
    await press(page, 'Enter', 'p');
    assert.equal((await snap(page)).screen, 'pause');
    assert.match(await page.locator('#lcd').getAttribute('aria-label'), /paused/i);
    await press(page, 'Escape', 'Escape');
    assert.doesNotMatch(await page.locator('body').innerText(), /Sterowanie|Wygląd telefonu|Dźwięk:|Po naciśnięciu/);
    await shot(page, '14-english-menu');
    assert.deepEqual(problems, []);
    await close();
  });

  test('language changes preserve active, paused and finished games, options, phone, sound and records', async () => {
    const { page, problems, close } = await open({ skin: '8110' });
    await page.locator('#sound').click();
    await press(page, '8');
    await configure(page, [[1, 'ArrowRight', 1]]);
    await press(page, 'Enter', 'Space');
    const playing = await snap(page);
    assert.equal(playing.options.pairs, 8);
    assert.equal(playing.state.faceUp.length, 1);
    for (const language of ['en', 'pl', 'en']) {
      await page.locator('#language').selectOption(language);
      assert.deepEqual(await snap(page), playing, 'an active untimed game is not restarted or sent a key');
      assert.equal(await page.locator('#phone-model').inputValue(), '8110');
      assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'false');
    }
    assert.equal(await page.locator('#sound').innerText(), 'Sound: off');
    await page.locator('[data-key="select"]').click();
    const paused = await snap(page);
    for (const language of ['pl', 'en']) {
      await page.locator('#language').selectOption(language);
      assert.deepEqual(await snap(page), paused);
      assert.match(await page.locator('#lcd').getAttribute('aria-label'), language === 'en' ? /paused/ : /pauza/);
    }
    await shot(page, '15-english-pause');
    await page.locator('[data-key="back"]').click();
    await page.locator('[data-key="back"]').click();
    await start(page, '2');
    for (let i = 0; i < 50 && (await snap(page)).screen !== 'over'; i += 1) await press(page, 'Space');
    const ended = await snap(page);
    assert.equal(ended.screen, 'over');
    assert.ok(ended.record > 0);
    for (const language of ['pl', 'en']) {
      await page.locator('#language').selectOption(language);
      assert.deepEqual(await snap(page), ended, 'game over and the stored record are unchanged');
    }
    assert.match(await page.locator('#lcd').getAttribute('aria-label'), /game over/);
    await shot(page, '16-english-game-over');
    await page.reload();
    await page.waitForFunction(() => window.__arcade !== undefined);
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    assert.equal(await page.locator('#sound').innerText(), 'Sound: off');
    await press(page, '2');
    assert.equal((await snap(page)).record, ended.record);
    assert.deepEqual(problems, []);
    await close();
  });

  test('language preference persists, URL overrides stay temporary, and English works without localStorage', async () => {
    const { page, problems, close } = await open();
    assert.equal(await page.locator('html').getAttribute('lang'), 'pl');
    await page.locator('#language').selectOption('en');
    await page.reload();
    await page.waitForFunction(() => window.__arcade !== undefined);
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    await page.goto(`${baseUrl}?lang=pl`);
    await page.waitForFunction(() => window.__arcade !== undefined);
    assert.equal(await page.locator('html').getAttribute('lang'), 'pl');
    assert.equal(await page.evaluate(() => localStorage.getItem('arcade3310:language')), 'en');
    await page.goto(`${baseUrl}?lang=__proto__`);
    await page.waitForFunction(() => window.__arcade !== undefined);
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    await page.evaluate(() => localStorage.setItem('arcade3310:language', 'unknown'));
    await page.reload();
    await page.waitForFunction(() => window.__arcade !== undefined);
    assert.equal(await page.locator('html').getAttribute('lang'), 'pl');
    assert.deepEqual(problems, []);
    await close();

    const context = await browser.newContext();
    await context.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Storage blocked', 'SecurityError'); } });
    });
    const blocked = await context.newPage();
    const errors = [];
    blocked.on('pageerror', (error) => errors.push(String(error)));
    await blocked.goto(`${baseUrl}?lang=en&phone=6310i`);
    await blocked.waitForFunction(() => window.__arcade !== undefined);
    assert.equal(await blocked.locator('html').getAttribute('lang'), 'en');
    assert.equal(await blocked.locator('#phone-model').inputValue(), '6310i');
    await blocked.locator('#language').selectOption('pl');
    assert.equal(await blocked.locator('html').getAttribute('lang'), 'pl');
    assert.deepEqual(errors, []);
    await context.close();
  });

  test('on-screen keys work with mouse and touch, and holding a movement key repeats it', async () => {
    const mouse = await open();
    await mouse.page.locator('[data-key="2"]').click();
    assert.equal((await snap(mouse.page)).gameId, 'tetris');
    await mouse.page.locator('[data-key="back"]').click();
    assert.equal((await snap(mouse.page)).menuIndex, 1, 'the menu cursor stays on the game you just left');
    await mouse.page.locator('[data-key="down"]').click();
    assert.equal((await snap(mouse.page)).menuIndex, 2);
    await mouse.page.locator('[data-key="up"]').click();
    assert.equal((await snap(mouse.page)).menuIndex, 1);
    await mouse.page.locator('[data-key="select"]').click();
    await mouse.page.locator('[data-key="select"]').click();
    await until(mouse.page, (s) => s.screen === 'play');

    const before = await snap(mouse.page);
    const box = await mouse.page.locator('[data-key="4"]').boundingBox();
    await mouse.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await mouse.page.mouse.down();
    await sleep(900);
    await mouse.page.mouse.up();
    const after = await snap(mouse.page);
    const minX = (s) => Math.min(...s.state.piece.cells.map((cell) => cell.x));
    assert.ok(minX(before) - minX(after) >= 3 || minX(after) === 0, `holding key 4 slid the piece to the left wall (${minX(before)} -> ${minX(after)})`);
    assert.deepEqual(mouse.problems, []);
    await mouse.close();

    const touch = await open({ touch: true, viewport: { width: 390, height: 844 }, dpr: 3 });
    await touch.page.locator('[data-key="1"]').tap();
    assert.equal((await snap(touch.page)).gameId, 'snake');
    await touch.page.locator('[data-key="select"]').tap();
    await until(touch.page, (s) => s.screen === 'play');
    await touch.page.locator('[data-key="2"]').tap();
    await until(touch.page, (s) => s.state.direction === 'up');
    assert.deepEqual(touch.problems, []);
    await touch.close();
  });

  test('switching all fourteen phone skins preserves the paused game, controls, options, score and framebuffer', async () => {
    const { page, problems, close } = await open();
    assert.equal(await page.locator('#phone-model option').count(), 14);
    assert.deepEqual(await page.locator('#phone-model option').evaluateAll((options) => options.map((option) => option.value)), PHONE_SKINS.map((skin) => skin.id));
    assert.equal(await page.locator('#phone').getAttribute('data-model'), '3310');
    await press(page, '2');
    await configure(page, [[1, 'ArrowRight', 2]]);
    await press(page, 'Enter', 'Space', 'p');
    assert.ok((await snap(page)).score > 0);
    const paused = await snap(page);
    const buttons = await page.locator('button[data-key]').elementHandles();
    const canvas = await page.locator('#lcd').elementHandle();
    const pixels = await page.evaluate(() => new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.__arcade.lcd()))),
    ));
    const selector = page.getByLabel('Model telefonu', { exact: true });
    await selector.focus();
    await press(page, 'ArrowDown');
    for (const skin of PHONE_SKINS) {
      await selector.selectOption(skin.id);
      assert.deepEqual(await snap(page), paused, `${skin.id}: model selection never drives or resets the game`);
      assert.equal(await page.locator('#phone').getAttribute('aria-label'), `Telefon w stylu Nokia ${skin.id}`);
      assert.equal(await page.locator('#model-name').innerText(), `Nokia ${skin.id}`);
      assert.match(await page.locator('#model-detail').innerText(), new RegExp(String(skin.year)));
      const art = skin.design ? '.art-classic' : `.art-${skin.artwork ?? skin.id}`;
      assert.equal(await page.locator(art).isVisible(), true);
      for (const other of ['.art-3310', '.art-6310', ...(skin.design ? [] : ['.art-classic'])]) {
        if (other !== art && await page.locator(other).count()) assert.equal(await page.locator(other).isVisible(), false);
      }
      assert.equal(await page.evaluate(() => window.__arcade.lcd()), pixels, `${skin.id}: framebuffer is unchanged`);
      assert.ok(await page.evaluate(({ buttons, canvas }) =>
        buttons.every((button) => button.isConnected) && canvas === document.querySelector('#lcd'),
      { buttons, canvas }), 'switching keeps the original buttons and canvas, including their event handlers');
      await shot(page, `12-phone-${skin.id}`);
    }
    await selector.selectOption('3310');
    assert.equal(await page.locator('.art-3310').isVisible(), true);
    await page.locator('[data-key="select"]').click();
    await until(page, (s) => s.screen === 'play');
    assert.deepEqual(problems, []);
    await close();
  });

  test('additional models persist after reload; 6310i URL overrides and invalid preferences remain safe', async () => {
    const { page, problems, close } = await open();
    for (const skin of PHONE_SKINS.slice(2)) {
      await page.locator('#phone-model').selectOption(skin.id);
      await page.reload();
      await page.waitForFunction(() => window.__arcade !== undefined);
      assert.equal(await page.locator('#phone').getAttribute('data-model'), skin.id);
      assert.equal(await page.locator('#phone-model').inputValue(), skin.id);
      assert.equal(await page.locator(skin.design ? '.art-classic' : `.art-${skin.artwork ?? skin.id}`).isVisible(), true);
    }
    await page.locator('#phone-model').selectOption('8110');
    await page.goto(`${baseUrl}?phone=6310i`);
    await page.waitForFunction(() => window.__arcade !== undefined);
    assert.equal(await page.locator('#phone').getAttribute('data-model'), '6310i');
    assert.equal(await page.locator('.art-6310').isVisible(), true);
    assert.match(await page.locator('#model-detail').innerText(), /niebieskie/);
    await page.goto(`${baseUrl}?phone=not-a-phone`);
    await page.waitForFunction(() => window.__arcade !== undefined);
    assert.equal(await page.locator('#phone').getAttribute('data-model'), '8110', 'the 6310i override never replaces the saved Matrix phone');
    assert.match(await page.locator('#model-detail').innerText(), /Matrix/);
    await page.evaluate(() => localStorage.setItem('arcade3310:phone', '__proto__'));
    await page.reload();
    await page.waitForFunction(() => window.__arcade !== undefined);
    assert.equal(await page.locator('#phone').getAttribute('data-model'), '3310', 'invalid saved models return to the original default');
    assert.deepEqual(problems, []);
    await close();
  });

  test('new handset key shapes are individually hittable, focusable and repeat correctly', async () => {
    const { page, problems, close } = await open({ touch: true, viewport: { width: 390, height: 844 }, dpr: 2 });
    for (const skin of PHONE_SKINS.slice(2)) {
      await page.locator('#phone-model').selectOption(skin.id);
      await page.locator('#phone').scrollIntoViewIfNeeded();
      const hits = await page.locator('button[data-key]').evaluateAll((buttons) => buttons.map((button) => {
        const box = button.getBoundingClientRect();
        return {
          key: button.dataset.key, name: button.getAttribute('aria-label'), width: box.width, height: box.height,
          hit: document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('button[data-key]')?.dataset.key,
        };
      }));
      assert.equal(hits.length, 16);
      for (const hit of hits) {
        assert.equal(hit.hit, hit.key, `${skin.id}: the centre of ${hit.key} belongs to that key`);
        assert.ok(hit.name && hit.width >= 36 && hit.height >= 34, `${skin.id}: ${hit.key} is a labelled 36x34 px target`);
      }
      await page.locator('[data-key="select"]').focus();
      if (skin.design) {
        const ring = await page.locator('[data-key="select"] .retro-focus').evaluate((node) => getComputedStyle(node).opacity);
        assert.equal(ring, '1', `${skin.id}: keyboard focus follows the painted key`);
      } else {
        const edge = await page.locator('[data-key="select"]').evaluate((node) => getComputedStyle(node).getPropertyValue('--edge').trim());
        assert.equal(edge, '#7cc4ff', `${skin.id}: keyboard focus follows the shared chassis key`);
      }
      await page.locator('[data-key="select"]').evaluate((node) => node.blur());
      await page.locator('[data-key="2"]').tap();
      await page.locator('[data-key="select"]').tap();
      const before = (await snap(page)).state.piece.x;
      const box = await page.locator('[data-key="4"]').boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      // Wait for the repeat instead of sleeping a fixed time: a loaded CI runner delivers timers late.
      const repeated = await until(page, (s, from) => from - s.state.piece.x >= 3, before, 4000).then(() => true, () => false);
      await page.mouse.up();
      assert.ok(repeated, `${skin.id}: holding a key repeats movement`);
      await press(page, 'Escape', 'Escape', 'Escape');
    }
    assert.deepEqual(problems, []);
    await close();
  });

  test('backlight palettes change the LCD colours without stretching or changing its pixels', async () => {
    const { page, problems, close } = await open({ dpr: 2 });
    const seen = new Set();
    const frames = new Set();
    for (const skin of PHONE_SKINS) {
      await page.locator('#phone-model').selectOption(skin.id);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const colors = await page.locator('#lcd').evaluate((canvas) => {
        const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        const values = new Set();
        for (let i = 0; i < pixels.length; i += 4) values.add(`#${[...pixels.slice(i, i + 3)].map((value) => value.toString(16).padStart(2, '0')).join('')}`);
        return [...values].sort();
      });
      assert.ok(colors.length <= 3);
      for (const color of colors) assert.ok(Object.values(LCD_COLORS[skin.lcd]).includes(color), `${skin.id}: unexpected LCD colour ${color}`);
      seen.add(skin.lcd);
      frames.add(await page.evaluate(() => window.__arcade.lcd()));
    }
    assert.equal(seen.size, 4, 'green, grey, blue and ice backlights are exercised');
    assert.equal(frames.size, 1, 'every model shows exactly the same 84x48 menu frame');
    assert.deepEqual(problems, []);
    await close();
  });

  test('the chosen skin is remembered across reloads, and ?phone= overrides it for one visit only', async () => {
    const { page, problems, close } = await open();
    await page.locator('#phone-model').selectOption('6310');
    await page.reload();
    await page.waitForFunction(() => window.__arcade !== undefined);
    assert.equal(await page.locator('#phone').getAttribute('data-model'), '6310', 'the 6310 comes back after a reload');
    assert.equal(await page.locator('#phone-model').inputValue(), '6310', 'and the selector shows it');
    assert.match(await page.locator('#model-hint').innerText(), /funkcyjny/);

    await page.goto(`${baseUrl}?phone=3310`);
    await page.waitForFunction(() => window.__arcade !== undefined);
    assert.equal(await page.locator('#phone').getAttribute('data-model'), '3310', '?phone=3310 wins over the stored choice');
    await page.goto(`${baseUrl}?phone=nonsense`);
    await page.waitForFunction(() => window.__arcade !== undefined);
    assert.equal(await page.locator('#phone').getAttribute('data-model'), '6310', 'an unknown ?phone= value is ignored; the one-off override was not stored');
    assert.deepEqual(problems, []);
    await close();
  });

  test('6310 keys: each one is hit at its own centre, and the painted shapes never overlap each other', async () => {
    const { page, problems, close } = await open({ viewport: { width: 390, height: 844 }, dpr: 2, skin: '6310' });
    const hits = await page.evaluate(() =>
      [...document.querySelectorAll('button[data-key]')].map((button) => {
        const box = button.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return { key: button.dataset.key, hit: hit?.closest('button[data-key]')?.dataset.key ?? null };
      }),
    );
    assert.equal(hits.length, 16);
    for (const { key, hit } of hits) assert.equal(hit, key, `the centre of key ${key} belongs to ${hit}`);

    // A click in the gap between two keys (here: between the scroll keys) presses nothing.
    const gap = await page.evaluate(() => {
      const up = document.querySelector('[data-key="up"]').getBoundingClientRect();
      const down = document.querySelector('[data-key="down"]').getBoundingClientRect();
      return { x: (up.left + up.right) / 2, y: (up.bottom + down.top) / 2 };
    });
    const before = await snap(page);
    await page.mouse.click(gap.x, gap.y);
    assert.deepEqual(await snap(page), before, 'the gap between the scroll keys is not a key');
    assert.deepEqual(problems, []);
    await close();
  });

  test('6310: holding a key repeats it, like on the 3310', async () => {
    const { page, problems, close } = await open({ skin: '6310' });
    await page.locator('[data-key="2"]').click();
    await page.locator('[data-key="select"]').click();
    await until(page, (s) => s.screen === 'play');
    const minX = (s) => Math.min(...s.state.piece.cells.map((cell) => cell.x));
    const before = minX(await snap(page));
    const box = await page.locator('[data-key="4"]').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await sleep(900);
    await page.mouse.up();
    const after = minX(await snap(page));
    assert.ok(before - after >= 3 || after === 0, `holding key 4 slid the piece to the left wall (${before} -> ${after})`);
    assert.deepEqual(problems, []);
    await close();
  });

  test('all fourteen phone skins: touch keys play, pause, resume and leave all eleven games', async () => {
    const actions = {
      snake: { keys: ['2'], changed: (s) => s.state.direction === 'up' },
      tetris: { keys: ['4'], changed: (s, before) => s.state.piece.x < before.state.piece.x },
      'wolf-hare': { keys: ['9'], changed: (s) => s.state.wolf === 3 },
      'space-impact': { keys: ['6', '5'], changed: (s) => s.state.player.x > 4 && s.state.bullets.length > 0 },
      breakout: { keys: ['6', '5'], changed: (s) => s.state.paddle.x > 34 && s.state.launched },
      pong: { keys: ['2', '5'], changed: (s) => s.state.player.y < 23 && s.state.serving === 0 },
      racing: { keys: ['4'], changed: (s) => s.state.lane === 0 },
      pairs: { keys: ['5'], changed: (s) => s.state.faceUp.length === 1 },
      minesweeper: { keys: ['*'], changed: (s) => s.state.flags === 1 },
      sokoban: { keys: ['6'], changed: (s) => s.state.moves === 1 },
      bantumi: { keys: ['5'], changed: (s) => s.state.moves === 1 },
    };
    for (const { id: skin } of PHONE_SKINS) {
      const { page, problems, close } = await open({ touch: true, viewport: { width: 390, height: 844 }, dpr: 3, skin });
      for (const [digit, game] of [...MENU_GAMES, [null, 'bantumi']]) {
        if (digit) await page.locator(`[data-key="${digit}"]`).tap();
        else {
          await page.locator('[data-key="down"]').tap();
          await page.locator('[data-key="select"]').tap();
        }
        assert.equal((await snap(page)).gameId, game);
        await page.locator('[data-key="select"]').tap();
        await until(page, (s) => s.screen === 'play');
        const before = await snap(page);
        for (const key of actions[game].keys) await page.locator(`[data-key="${key}"]`).tap();
        await until(page, actions[game].changed, before);
        await shot(page, `13-${skin}-${game}`);
        await page.locator('[data-key="select"]').tap();
        assert.equal((await snap(page)).screen, 'pause');
        const paused = await snap(page);
        await sleep(100);
        assert.deepEqual(await snap(page), paused, `${skin} ${game}: paused state is frozen`);
        await page.locator('[data-key="select"]').tap();
        await until(page, (s) => s.screen === 'play');
        await page.locator('[data-key="select"]').tap();
        await page.locator('[data-key="back"]').tap();
        assert.equal((await snap(page)).screen, 'start');
        await page.locator('[data-key="back"]').tap();
        assert.equal((await snap(page)).screen, 'menu');
        assert.deepEqual(problems, [], `${skin} ${game}`);
      }
      await close();
    }
  });

  test('Snake: moves on its own, turns, ignores reversing, pauses, and is deterministic for a seed', async () => {
    const { page, problems, close } = await open({ seed: 11 });
    await start(page, '1');
    const first = (await snap(page)).state;
    assert.equal(first.snake.length, 4);
    assert.equal(first.snake[0].y, 6);
    assert.ok(first.snake[0].x >= 12 && first.snake[0].x <= 14, 'the head starts at column 12 (a slow machine may already have taken a step)');
    assert.equal(first.direction, 'right');
    const startFood = first.food;

    await until(page, (s) => s.state.snake[0].x >= 14);
    await press(page, 'ArrowUp');
    await until(page, (s) => s.state.direction === 'up');
    await press(page, 'ArrowDown');
    await sleep(500);
    assert.notEqual((await snap(page)).state.direction, 'down', 'a 180-degree turn is ignored');
    await shot(page, '03-snake-playing');

    await press(page, 'p');
    assert.equal((await snap(page)).screen, 'pause');
    const frozen = (await snap(page)).state.snake[0];
    await sleep(700);
    assert.deepEqual((await snap(page)).state.snake[0], frozen, 'nothing moves while paused');
    await shot(page, '04-snake-paused');
    await press(page, 'p');
    await until(page, (s, head) => s.state.snake[0].x !== head.x || s.state.snake[0].y !== head.y, frozen);
    assert.deepEqual(problems, []);
    await close();

    const again = await open({ seed: 11 });
    await start(again.page, '1');
    assert.deepEqual((await snap(again.page)).state.food, startFood, 'the same seed gives the same first food');
    await again.close();
  });

  test('Snake: with no maze the edges wrap; in maze 1 the wall ends the game, Enter replays, Esc leaves', async () => {
    const { page, problems, close } = await open({ seed: 3, timescale: 6 });
    await press(page, '1');
    await configure(page, [[1, 'ArrowLeft', 1]]); // level 1 -> 9 (fastest)
    assert.equal((await snap(page)).options.level, 9);
    await press(page, 'Enter');
    await until(page, (s) => s.screen === 'play');

    const heads = await page.evaluate(async () => {
      const xs = [];
      for (let i = 0; i < 120; i += 1) {
        const { state, screen } = window.__arcade.snapshot();
        if (screen !== 'play') break;
        xs.push(state.snake[0].x);
        await new Promise((done) => setTimeout(done, 15));
      }
      return xs;
    });
    const wrapped = heads.some((x, i) => i > 0 && x < heads[i - 1] - 10);
    assert.ok(wrapped, `the head wrapped from the right edge to the left (${heads.join(',')})`);
    assert.equal((await snap(page)).screen, 'play', 'still alive after crossing the edge');

    await press(page, 'Escape'); // pause
    await press(page, 'Escape'); // leave to start screen
    assert.equal((await snap(page)).screen, 'start');
    await configure(page, [[2, 'ArrowRight', 1]]); // maze 0 -> 1 (walls)
    assert.equal((await snap(page)).options.maze, 1);
    await press(page, 'Enter');
    await until(page, (s) => s.screen === 'over', null, 15000);
    const crashed = await snap(page);
    assert.equal(crashed.state.over, true);
    assert.equal(crashed.result.score % 63, 0, 'only whole foods (7 x level 9) were scored before the crash');
    await shot(page, '05-snake-game-over');

    await press(page, 'Enter');
    await until(page, (s) => s.screen === 'play');
    await press(page, 'Escape');
    await press(page, 'Escape');
    await press(page, 'Escape');
    assert.equal((await snap(page)).screen, 'menu');
    assert.deepEqual(problems, []);
    await close();
  });

  test('Snake: a steering bot eats food in real time and the score follows the level', async () => {
    const { page, problems, close } = await open({ seed: 5, timescale: 4 });
    await press(page, '1');
    await configure(page, [[1, 'ArrowRight', 2]]); // level 3
    await press(page, 'Enter');
    await until(page, (s) => s.screen === 'play');

    const result = await page.evaluate(async () => {
      const keyFor = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
      const delta = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
      const opposite = { up: 'down', down: 'up', left: 'right', right: 'left' };
      const started = performance.now();
      while (performance.now() - started < 25000) {
        const { state, screen } = window.__arcade.snapshot();
        if (screen !== 'play') break;
        if (state.eaten >= 3) break;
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
      const { state } = window.__arcade.snapshot();
      return { eaten: state.eaten, score: state.score, length: state.snake.length, level: state.level, over: state.over };
    });
    assert.equal(result.level, 3);
    assert.ok(result.eaten >= 3, `the bot ate ${result.eaten} foods`);
    assert.ok(result.score >= 3 * 7 * 3, `each food is worth 7 x level (score ${result.score})`);
    assert.equal(result.length, 4 + result.eaten);
    assert.equal(result.over, false);
    assert.deepEqual(problems, []);
    await close();
  });

  test('Tetris: moves, rotates, soft/hard drops, obeys pause, stacks up to game over, and remembers the record', async () => {
    const { page, problems, close } = await open({ seed: 21 });
    await start(page, '2');
    const minX = (s) => Math.min(...s.state.piece.cells.map((cell) => cell.x));
    const spawn = await snap(page);
    assert.equal(spawn.state.level, 0);
    assert.equal(spawn.state.board.flat().filter(Boolean).length, 0);

    await press(page, 'ArrowLeft', 'ArrowLeft');
    assert.equal(minX(await snap(page)), minX(spawn) - 2, 'two left moves');
    await press(page, 'ArrowRight');
    if (spawn.state.piece.type !== 'O') {
      const rotation = (await snap(page)).state.piece.rotation;
      await press(page, 'ArrowUp');
      assert.notEqual((await snap(page)).state.piece.rotation, rotation, 'rotation changed');
    }
    const row = (await snap(page)).state.piece.y;
    await press(page, 'ArrowDown');
    assert.ok((await snap(page)).state.piece.y >= row + 1, 'soft drop moves the piece down at least one row');
    assert.equal((await snap(page)).score, 1, 'and scores 1');
    await shot(page, '06-tetris-playing');

    await press(page, 'p');
    const frozen = (await snap(page)).state.piece.y;
    await sleep(1200);
    assert.equal((await snap(page)).state.piece.y, frozen, 'gravity is paused');
    await shot(page, '07-tetris-paused');
    await press(page, 'p');
    await until(page, (s, y) => s.state.piece.y > y, frozen, 5000);

    const before = (await snap(page)).score;
    await press(page, ' ');
    const dropped = await snap(page);
    assert.ok(dropped.score >= before + 2, 'a hard drop scores 2 per row');
    assert.equal(dropped.state.board.flat().filter(Boolean).length, 4, 'the piece locked into the stack');

    for (let i = 0; i < 40; i += 1) {
      if ((await snap(page)).screen === 'over') break;
      await press(page, ' ');
    }
    const over = await snap(page);
    assert.equal(over.screen, 'over', 'dropping every piece in the middle tops out');
    assert.ok(over.result.score > 0 && over.result.isNewRecord);
    await shot(page, '08-tetris-game-over');

    await page.reload();
    await page.waitForFunction(() => window.__arcade !== undefined);
    await press(page, '2');
    assert.equal((await snap(page)).record, over.result.score, 'the record is shown on the start screen after a reload');
    assert.deepEqual(problems, []);
    await close();
  });

  test('Wolf & Hare: wolf positions follow the keys, a bot catches eggs, idling ends the game after three misses', async () => {
    const { page, problems, close } = await open({ seed: 9, timescale: 4 });
    await press(page, '3');
    assert.equal((await snap(page)).options.mode, 'A');
    await press(page, 'Enter');
    await until(page, (s) => s.screen === 'play');
    const state = async () => (await snap(page)).state;
    assert.equal((await state()).inactiveChute, 1, 'game A starts without the lower-left chute');

    await press(page, '1');
    assert.equal((await state()).wolf, 0);
    await press(page, 'ArrowRight');
    assert.equal((await state()).wolf, 2, 'right keeps the height: upper-left -> upper-right');
    await press(page, 'ArrowDown');
    assert.equal((await state()).wolf, 3);
    await press(page, 'ArrowLeft');
    assert.equal((await state()).wolf, 1);
    await press(page, 'ArrowUp');
    assert.equal((await state()).wolf, 0);
    await press(page, '9');
    assert.equal((await state()).wolf, 3);
    await press(page, '7');
    assert.equal((await state()).wolf, 1);
    await press(page, '3');
    assert.equal((await state()).wolf, 2);

    const caught = await page.evaluate(async () => {
      const keyFor = ['1', '7', '3', '9'];
      const started = performance.now();
      while (performance.now() - started < 40000) {
        const { state, screen } = window.__arcade.snapshot();
        if (screen !== 'play' || state.score >= 8) break;
        if (state.eggs.length) {
          const target = state.eggs.reduce((a, b) => (b.pos > a.pos ? b : a));
          if (state.wolf !== target.chute) window.dispatchEvent(new KeyboardEvent('keydown', { key: keyFor[target.chute] }));
        }
        await new Promise((done) => setTimeout(done, 8));
      }
      const { state } = window.__arcade.snapshot();
      return { score: state.score, penalty: state.penalty, over: state.over };
    });
    assert.ok(caught.score >= 8, `the bot caught ${caught.score} eggs`);
    assert.ok(caught.penalty <= 1, `the bot missed at most one egg (penalty ${caught.penalty})`);
    assert.equal(caught.over, false);
    await shot(page, '09-wolf-playing');

    await until(page, (s) => s.screen === 'over', null, 60000);
    const over = await snap(page);
    assert.ok(over.state.penalty >= 3);
    assert.ok(over.result.score >= 8);
    await shot(page, '10-wolf-game-over');
    await press(page, 'Enter');
    await until(page, (s) => s.screen === 'play');
    assert.equal((await state()).penalty, 0, 'a replay starts fresh');
    assert.equal((await state()).score, 0);
    assert.deepEqual(problems, []);
    await close();
  });

  test('Wolf & Hare: mode B uses all four chutes', async () => {
    const { page, problems, close } = await open({ seed: 4 });
    await press(page, '3', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'Enter');
    await until(page, (s) => s.screen === 'play');
    const state = (await snap(page)).state;
    assert.equal(state.mode, 'B');
    assert.equal(state.inactiveChute, null);
    assert.deepEqual(problems, []);
    await close();
  });

  test('the game pauses by itself when the tab is hidden', async () => {
    const { page, close } = await open();
    await start(page, '2');
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.equal((await snap(page)).screen, 'pause');
    await close();
  });

  test('keys react to their painted shape only: each answers inside its own shape, the plastic between keys does nothing', async () => {
    const { page, problems, close } = await open({ viewport: { width: 390, height: 844 }, dpr: 2 });
    const hit = await page.evaluate(() => {
      const answered = [];
      for (const button of document.querySelectorAll('button[data-key]')) {
        const box = button.getBoundingClientRect();
        const found = Array.from({ length: 144 }, (_, i) => [box.left + (box.width * ((i % 12) + 0.5)) / 12, box.top + (box.height * (Math.floor(i / 12) + 0.5)) / 12])
          .some(([x, y]) => document.elementFromPoint(x, y)?.closest('button[data-key]') === button);
        if (found) answered.push(button.dataset.key);
      }
      return answered;
    });
    assert.equal(hit.length, 16, `every key has a shape that can be hit (found: ${hit.join(' ')})`);

    // Plastic between keys (photo pixels): the chin of the ring, the body between key rows, and corners of key boxes
    // that lie outside the shape of the key they belong to.
    const phone = await page.locator('#phone').boundingBox();
    const before = await snap(page);
    for (const [x, y] of [[640, 1905], [450, 2200], [830, 2420], [60, 2300], [140, 1975], [1155, 1975], [710, 1745]]) {
      await page.mouse.click(phone.x + (x * phone.width) / 1283, phone.y + (y * phone.width) / 1283);
    }
    assert.deepEqual(await snap(page), before, 'clicking the plastic between keys presses nothing');
    await page.locator('[data-key="2"]').click();
    assert.notDeepEqual(await snap(page), before, 'while a key press still works');
    assert.deepEqual(problems, []);
    await close();
  });

  test('accessibility: announcements, labels, focus ring, tap-target sizes, sound toggle', async () => {
    const { page, problems, close } = await open({ viewport: { width: 390, height: 844 }, dpr: 2 });
    const announced = () => page.locator('#announcer').innerText();
    assert.match(await announced(), /Menu gier/);
    await press(page, 'ArrowDown');
    assert.match(await announced(), /Tetris/);

    const buttons = await keySizes(page);
    assert.equal(buttons.length, 16, '12 keypad keys + Navi + C + 2 scroll keys');
    for (const button of buttons) {
      assert.ok(button.name && button.name.length >= 1, 'every key has an accessible name');
      assert.ok(button.width >= 36 && button.height >= 34, `${button.name} is at least 36x34 css px (${button.width.toFixed(0)}x${button.height.toFixed(0)})`);
    }

    // Every key can be reached with Tab (in reading order), and the focused key outlines its own shape.
    const reached = [];
    for (let i = 0; i < 16; i += 1) {
      await tab(page);
      reached.push(
        await page.evaluate(() => {
          const element = document.activeElement;
          const opacity = (button) => [...button.querySelectorAll('.n3-focus')].map((ring) => getComputedStyle(ring).opacity);
          const others = [...document.querySelectorAll('button[data-key]')].filter((button) => button !== element).flatMap(opacity);
          return { key: element?.dataset?.key ?? null, own: opacity(element), others };
        }),
      );
    }
    assert.deepEqual(
      reached.map((entry) => entry.key),
      ['select', 'back', 'up', 'down', '1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'],
      'Tab reaches all 16 on-screen keys',
    );
    for (const entry of reached) {
      assert.ok(entry.own.length > 0 && entry.own.every((opacity) => opacity === '1'), `key ${entry.key} shows a focus ring along its own shape`);
      assert.ok(entry.others.every((opacity) => opacity === '0'), `no other key shows a focus ring while ${entry.key} is focused`);
    }

    const toggle = page.locator('#sound');
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
    await page.reload();
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'false', 'mute is remembered');
    assert.deepEqual(problems, []);
    await close();

    // The 6310 keys are shapes of their own: same names and sizes, and the focus ring follows the shape of the key.
    const six = await open({ viewport: { width: 390, height: 844 }, dpr: 2, skin: '6310' });
    const sixButtons = await keySizes(six.page);
    assert.equal(sixButtons.length, 16);
    for (const button of sixButtons) {
      assert.ok(button.name && button.name.length >= 1, '6310: every key has an accessible name');
      assert.ok(button.width >= 36 && button.height >= 34, `6310: ${button.name} is at least 36x34 css px (${button.width.toFixed(0)}x${button.height.toFixed(0)})`);
    }
    assert.ok(sixButtons.some((button) => /funkcyjny/.test(button.name)), '6310: the soft keys are named after what they are');
    await tab(six.page);
    const sixFocus = await six.page.evaluate(() => ({ key: document.activeElement.dataset.key, edge: getComputedStyle(document.activeElement).getPropertyValue('--edge').trim() }));
    assert.equal(sixFocus.key, 'select');
    assert.equal(sixFocus.edge, '#7cc4ff', '6310: the focused key outlines its own shape');
    assert.deepEqual(six.problems, []);
    await six.close();
  });

  test('Tab, Enter and Space keep their normal meaning on focused links, while the keyboard still plays', async () => {
    const { page, context, problems, close } = await open();
    await context.route(/^https:\/\/github\.com\//, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>stub</title>' }));
    await page.evaluate(() => {
      window.addEventListener('keydown', (event) => {
        window.__lastKeydownPrevented = event.defaultPrevented;
      });
    });

    for (let i = 0; i < 40 && !(await page.evaluate(() => document.activeElement?.matches('.fineprint a'))); i += 1) await tab(page);
    assert.ok(await page.evaluate(() => document.activeElement?.matches('.fineprint a:focus-visible')), 'Tab reaches the scope.md link');
    const [popup] = await Promise.all([page.waitForEvent('popup'), page.keyboard.press('Enter')]);
    assert.match(popup.url(), /github\.com/, 'Enter follows the link (in a new tab, so the game is not lost)');
    assert.equal(await page.evaluate(() => window.__lastKeydownPrevented), false, 'Enter on a focused link is not swallowed');
    assert.equal((await snap(page)).screen, 'menu', "and it does not press the phone's Navi key");

    // After leaving the link the keyboard drives the phone again.
    await page.evaluate(() => document.activeElement.blur());
    await press(page, 'Enter');
    assert.equal((await snap(page)).screen, 'start');
    assert.deepEqual(problems, []);
    await close();
  });

  test('responsive: the phone fits ordinary screens; in short windows it stays usable and the page scrolls', async () => {
    const cases = [
      { name: 'mobile', viewport: { width: 390, height: 844 }, dpr: 3, fitsHeight: true },
      { name: 'small-mobile', viewport: { width: 320, height: 568 }, dpr: 2, fitsHeight: true },
      { name: 'laptop', viewport: { width: 1280, height: 720 }, dpr: 1, fitsHeight: true },
      { name: 'desktop', viewport: { width: 1920, height: 1080 }, dpr: 1, fitsHeight: true },
      { name: 'landscape-phone', viewport: { width: 667, height: 375 }, dpr: 2, fitsHeight: false },
      { name: 'short-window', viewport: { width: 1280, height: 500 }, dpr: 1, fitsHeight: false },
    ];
    for (const { name, viewport, dpr, fitsHeight, model, language } of cases.flatMap((entry) =>
      ['pl', 'en'].flatMap((language) => PHONE_SKINS.map((skin) => ({
        ...entry,
        model: skin.id,
        language,
        name: `${entry.name}-${skin.id}-${language}`,
        fitsHeight: entry.fitsHeight && (!skin.design || (entry.viewport.height - 24) * 300 / skin.design.height >= 260),
      }))),
    )) {
      const { page, problems, close } = await open({ viewport, dpr, language });
      await page.locator('#phone-model').selectOption(model);
      await page.waitForFunction(() => {
        const canvas = document.querySelector('#lcd').getBoundingClientRect();
        const glass = document.querySelector('#lcd-glass').getBoundingClientRect();
        return canvas.left >= glass.left - 0.5 && canvas.right <= glass.right + 0.5 &&
          canvas.top >= glass.top - 0.5 && canvas.bottom <= glass.bottom + 0.5;
      });
      const layout = await page.evaluate(() => {
        const phone = document.querySelector('#phone').getBoundingClientRect();
        const canvas = document.querySelector('#lcd').getBoundingClientRect();
        const glass = document.querySelector('#lcd-glass').getBoundingClientRect();
        const keys = [...document.querySelectorAll('button[data-key]')].map((node) => node.getBoundingClientRect());
        return {
          phone: { top: phone.top, bottom: phone.bottom, left: phone.left, right: phone.right, width: phone.width },
          canvasInsideGlass: canvas.left >= glass.left - 0.5 && canvas.right <= glass.right + 0.5 && canvas.top >= glass.top - 0.5 && canvas.bottom <= glass.bottom + 0.5,
          canvasWidth: canvas.width,
          smallestKey: { width: Math.min(...keys.map((box) => box.width)), height: Math.min(...keys.map((box) => box.height)) },
          overflowX: document.documentElement.scrollWidth > innerWidth,
          innerWidth,
          innerHeight,
        };
      });
      assert.ok(!layout.overflowX, `${name}: no horizontal scrolling`);
      assert.ok(layout.phone.left >= 0 && layout.phone.right <= layout.innerWidth + 1, `${name}: the phone fits the viewport width`);
      if (fitsHeight) assert.ok(layout.phone.top >= 0 && layout.phone.bottom <= layout.innerHeight + 1, `${name}: the phone fits the viewport height`);
      else assert.ok(layout.phone.width >= 260, `${name}: the phone keeps a usable size instead of shrinking (${layout.phone.width.toFixed(0)} px)`);
      assert.ok(layout.canvasInsideGlass, `${name}: the LCD is not clipped by its glass`);
      assert.ok(layout.canvasWidth >= 120, `${name}: the LCD is big enough to read (${layout.canvasWidth.toFixed(0)} css px)`);
      assert.ok(layout.smallestKey.width >= 24 && layout.smallestKey.height >= 24, `${name}: every key is at least 24x24 css px (WCAG 2.5.8), smallest ${layout.smallestKey.width.toFixed(0)}x${layout.smallestKey.height.toFixed(0)}`);
      await shot(page, `11-layout-${name}`);
      assert.deepEqual(problems, [], name);
      await close();
    }
  });

  test("responsive: the phone's position does not depend on the side panel: it stays in the window when the panel is taller, and centred in a tall window", async () => {
    for (const { model, language } of ['pl', 'en'].flatMap((language) => ['3310', '6310', '6310i'].map((model) => ({ model, language })))) {
      const { page, problems, close } = await open({ viewport: { width: 1600, height: 1400 }, language });
      await page.locator('#phone-model').selectOption(model);
      const place = () => page.locator('#phone').evaluate((node) => {
        const box = node.getBoundingClientRect();
        return { top: box.top, bottom: box.bottom, innerHeight };
      });
      const tall = await place();
      assert.ok(Math.abs(tall.top - (tall.innerHeight - tall.bottom)) < 1.5, `${model}: in a tall window the phone is centred (${tall.top.toFixed(1)} px above, ${(tall.innerHeight - tall.bottom).toFixed(1)} px below)`);

      await page.setViewportSize({ width: 1280, height: 720 });
      const before = await place();
      // As if a longer description or a wider system font (Linux, Windows) made the side panel 300 px taller.
      await page.addStyleTag({ content: '.side { padding-bottom: 300px; }' });
      const after = await place();
      assert.ok(after.top >= 0 && after.bottom <= after.innerHeight + 1, `${model}: the phone stays inside the window (${after.top.toFixed(1)}-${after.bottom.toFixed(1)} of ${after.innerHeight} px)`);
      assert.ok(Math.abs(after.top - before.top) < 0.5, `${model}: a taller side panel does not move the phone (${before.top.toFixed(1)} -> ${after.top.toFixed(1)})`);
      assert.deepEqual(problems, [], model);
      await close();
    }
  });

  test('random input in every game never causes an error (fuzz)', async () => {
    const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape', 'p', ' ', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '#', 'a', 'd', 'w', 's', 'Backspace'];
    for (const [i, [game]] of MENU_GAMES.entries()) {
      const { page, problems, close } = await open({ seed: 101 + i, timescale: 4 });
      await press(page, game, 'Enter');
      await page.evaluate(async ({ pool, count }) => {
        let state = 12345;
        const random = () => {
          state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
          return state / 4294967296;
        };
        for (let i = 0; i < count; i += 1) {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: pool[Math.floor(random() * pool.length)], repeat: random() < 0.2 }));
          if (i % 7 === 0) await new Promise((done) => setTimeout(done, 12));
        }
      }, { pool: keys, count: 1500 });
      const snapshot = await snap(page);
      assert.ok(['menu', 'start', 'play', 'pause', 'over'].includes(snapshot.screen), `game ${game}: valid screen ${snapshot.screen}`);
      assert.deepEqual(problems, [], `game ${game}`);
      await close();
    }
  });
});
