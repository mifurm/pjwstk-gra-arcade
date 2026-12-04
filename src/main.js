import { createAudio } from './audio.js';
import { GAMES } from './games/index.js';
import { getSkinText, getText, localizeGameMeta, resolveLanguage } from './i18n.js';
import { keyFromKeyboardEvent } from './keys.js';
import { createLcd, HEIGHT, WIDTH } from './lcd.js';
import { createPhone } from './phone.js';
import { applySkinArtwork, LCD_COLORS, PHONE_SKINS } from './skins.js';
import { browserStorage, createStorage } from './storage.js';

const PIXEL_ASPECT_LIMIT = 1.5; // the 3310's LCD pixels are taller than wide (about 1.2 on high-density screens)
const MAX_FRAME_MS = 100;
const REPEAT_DELAY_MS = 240;
const REPEAT_EVERY_MS = 75;

function pageSeed() {
  const raw = new URLSearchParams(location.search).get('seed');
  const parsed = raw === null ? Number.NaN : Number.parseInt(raw, 10);
  if (Number.isFinite(parsed)) return parsed >>> 0;
  const random = new Uint32Array(1);
  crypto.getRandomValues(random);
  return random[0];
}

// `?timescale=4` runs the games faster (1-8x); only meant for automated tests and demos.
function pageTimeScale() {
  const parsed = Number(new URLSearchParams(location.search).get('timescale'));
  return Number.isFinite(parsed) && parsed >= 1 ? Math.min(parsed, 8) : 1;
}

// Draws the 84x48 framebuffer as a dot-matrix: integer-sized cells with a 1 px gap, so the LCD stays
// crisp at any zoom / device pixel ratio. `frame` is the live framebuffer, redrawn after every resize
// (resizing a canvas clears it).
function createLcdView(canvas, frame) {
  const context = canvas.getContext('2d', { alpha: false });
  const slot = canvas.parentElement;
  const drawn = new Uint8Array(WIDTH * HEIGHT).fill(255);
  let colors = LCD_COLORS.green;
  let cellW = 4;
  let cellH = 5;
  let gapX = 1;
  let gapY = 1;

  function fit() {
    const ratio = window.devicePixelRatio || 1;
    const box = slot.getBoundingClientRect();
    const usableWidth = box.width * 0.96 * ratio;
    const usableHeight = box.height * 0.93 * ratio;
    cellW = Math.max(1, Math.floor(usableWidth / WIDTH));
    // Use the height the glass allows, up to 1.5x the width: about 1.2 (the real display's taller pixels) on
    // high-density screens, and a larger, more legible picture on 1x screens.
    cellH = Math.max(1, Math.min(Math.floor(usableHeight / HEIGHT), Math.round(cellW * PIXEL_ASPECT_LIMIT)));
    gapX = cellW >= 3 ? 1 : 0;
    gapY = cellH >= 3 ? 1 : 0;
    canvas.width = cellW * WIDTH;
    canvas.height = cellH * HEIGHT;
    canvas.style.width = `${canvas.width / ratio}px`;
    canvas.style.height = `${canvas.height / ratio}px`;
    drawn.fill(255);
    draw(frame);
  }

  function draw(lcd) {
    let changed = false;
    for (let i = 0; i < lcd.data.length; i += 1) {
      if (lcd.data[i] !== drawn[i]) {
        changed = true;
        break;
      }
    }
    if (!changed) return;
    drawn.set(lcd.data);

    context.fillStyle = colors.gap;
    context.fillRect(0, 0, canvas.width, canvas.height);
    for (const [value, color] of [[0, colors.off], [1, colors.on]]) {
      context.fillStyle = color;
      for (let y = 0; y < HEIGHT; y += 1) {
        for (let x = 0; x < WIDTH; x += 1) {
          if (lcd.data[y * WIDTH + x] === value) context.fillRect(x * cellW, y * cellH, cellW - gapX, cellH - gapY);
        }
      }
    }
  }

  return {
    fit,
    draw,
    setColors(palette) {
      colors = palette;
      drawn.fill(255);
      draw(frame);
    },
  };
}

const canvas = document.querySelector('#lcd');
const helpList = document.querySelector('#help');
const gameList = document.querySelector('#games');
const announcer = document.querySelector('#announcer');
const soundButton = document.querySelector('#sound');

const storage = createStorage(browserStorage());
const audio = createAudio({ storage });
const seed = pageSeed();
let language = resolveLanguage(new URLSearchParams(location.search).get('lang'), storage.getString('language'));
const phone = createPhone({ games: GAMES, storage, seed, language });
const lcd = createLcd();
const view = createLcdView(canvas, lcd);

// The same buttons and framebuffer survive every model change; only their artwork, labels and palette change.
const skinSelect = document.querySelector('#phone-model');
const phoneElement = document.querySelector('#phone');
const languageSelect = document.querySelector('#language');
const polishModelLabels = new Map([...skinSelect.options].map((option) => [option.value, option.textContent]));

function showSkinText(skin) {
  const copy = getText(language);
  const modelText = getSkinText(skin, language);
  phoneElement.setAttribute('aria-label', copy.page.phone(skin.id));
  document.querySelector('#model-name').textContent = `Nokia ${skin.id}`;
  document.querySelector('#model-detail').textContent = `${skin.year} · ${modelText.detail}`;
  document.querySelector('#model-hint').textContent = modelText.hint;
  const keys = {
    select: skin.controls === 'navi' ? copy.keys.navi : copy.keys.leftSoft,
    back: skin.controls === 'navi' ? copy.keys.clear : copy.keys.rightSoft,
    up: skin.controls === 'roller' ? copy.keys.rollerUp : copy.keys.up,
    down: skin.controls === 'roller' ? copy.keys.rollerDown : copy.keys.down,
  };
  for (const [key, label] of Object.entries(keys)) {
    phoneElement.querySelector(`[data-key="${key}"]`).setAttribute('aria-label', label);
  }
}

function showSkin(model) {
  const skin = PHONE_SKINS.find((entry) => entry.id === model);
  if (!skin) throw new Error(`Unknown phone model: ${model}`);
  skinSelect.value = model;
  phoneElement.dataset.model = model;
  showSkinText(skin);
  applySkinArtwork(phoneElement, skin);
  view.setColors(LCD_COLORS[skin.lcd]);
}

showSkin(phoneElement.dataset.model);
skinSelect.addEventListener('change', () => {
  showSkin(skinSelect.value);
  storage.setString('phone', skinSelect.value);
});

let lastAnnouncement = -1;
let lastLabel = '';
let lastHelp = '';

function keyedItem(keys, description) {
  const item = document.createElement('li');
  const badge = document.createElement('kbd');
  badge.textContent = keys;
  const text = document.createElement('span');
  text.textContent = description;
  item.append(badge, text);
  return item;
}

function showPageLanguage() {
  const copy = getText(language);
  document.documentElement.lang = language;
  document.title = copy.page.title;
  document.querySelector('meta[name="description"]').content = copy.page.description;
  languageSelect.value = language;
  for (const [attribute, target] of [['data-i18n', null], ['data-i18n-label', 'aria-label']]) {
    for (const node of document.querySelectorAll(`[${attribute}]`)) {
      const key = node.getAttribute(attribute);
      const value = copy.page[key];
      if (typeof value !== 'string') throw new Error(`Missing page translation: ${language}.${key}`);
      if (target) node.setAttribute(target, value);
      else node.textContent = value;
    }
  }
  for (const [key, label] of Object.entries(copy.keys.digits)) {
    phoneElement.querySelector(`[data-key="${key}"]`).setAttribute('aria-label', label);
  }
  for (const skin of PHONE_SKINS) {
    const option = [...skinSelect.options].find((entry) => entry.value === skin.id);
    option.textContent = language === 'pl'
      ? polishModelLabels.get(skin.id)
      : `Nokia ${skin.id} · ${skin.year} · ${getSkinText(skin, language).name}`;
  }
  gameList.replaceChildren(...GAMES.map((entry, i) => keyedItem(i < 10 ? String((i + 1) % 10) : '·', localizeGameMeta(entry.meta, language).title)));
  showSkinText(PHONE_SKINS.find((entry) => entry.id === skinSelect.value));
  showSoundState();
}

languageSelect.addEventListener('change', () => {
  const next = languageSelect.value;
  phone.setLanguage(next);
  language = next;
  storage.setString('language', language);
  showPageLanguage();
  syncInterface();
  phone.render(lcd);
  view.draw(lcd);
});

function syncInterface() {
  for (const pattern of phone.drainSounds()) audio.play(pattern);

  const announcement = phone.getAnnouncement();
  if (announcement.id !== lastAnnouncement) {
    lastAnnouncement = announcement.id;
    announcer.textContent = announcement.text;
  }

  const label = phone.getLabel();
  if (label !== lastLabel) {
    lastLabel = label;
    canvas.setAttribute('aria-label', label);
  }

  const help = phone.getHelp();
  const signature = help.join('|');
  if (signature !== lastHelp) {
    lastHelp = signature;
    helpList.replaceChildren(
      ...help.map((line) => {
        const [keys, ...description] = line.split('  ');
        return keyedItem(description.length ? keys : '·', description.length ? description.join('  ') : keys);
      }),
    );
  }
}

function press(key) {
  phone.press(key);
  syncInterface();
}

// ---- on-screen keys: press and hold repeats movement keys (touch and mouse) --------------------
function bindKey(button) {
  const key = button.dataset.key;
  let delay = 0;
  let repeat = 0;

  const stop = () => {
    clearTimeout(delay);
    clearInterval(repeat);
    button.classList.remove('is-down');
  };

  button.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault(); // no focus ring, no text selection, no synthetic mouse events
    stop();
    try {
      button.setPointerCapture(event.pointerId);
    } catch {
      // capture is only an optimisation
    }
    button.classList.add('is-down');
    audio.unlock();
    press(key);
    if (phone.isRepeatable(key)) {
      delay = setTimeout(() => {
        repeat = setInterval(() => {
          if (phone.isRepeatable(key)) press(key);
        }, REPEAT_EVERY_MS);
      }, REPEAT_DELAY_MS);
    }
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave']) {
    button.addEventListener(type, stop);
  }
  button.addEventListener('pointerup', (event) => {
    audio.unlock(); // a touch only counts as a user gesture on release (Safari, Chrome)
    if (event.pointerType === 'mouse') button.blur(); // keep keyboard shortcuts working after a click
  });
  // Keyboard / assistive-technology activation arrives as a click with detail 0; pointer clicks are
  // already handled by pointerdown.
  button.addEventListener('click', (event) => {
    audio.unlock();
    if (event.detail === 0) press(key);
  });
}

document.querySelectorAll('[data-key]').forEach(bindKey);

// ---- keyboard --------------------------------------------------------------------------------
window.addEventListener('keydown', (event) => {
  const target = event.target;
  if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable]')) return;
  const key = keyFromKeyboardEvent(event);
  if (!key) return;
  // A keyboard-focused button or link keeps its own Enter / Space behaviour (so the page stays usable
  // with Tab), everything else drives the phone.
  const interactive = target instanceof HTMLElement ? target.closest('a[href], button, summary') : null;
  if (interactive?.matches(':focus-visible') && (event.key === 'Enter' || event.key === ' ')) return;
  event.preventDefault();
  if (event.repeat && !phone.isRepeatable(key)) return;
  audio.unlock();
  press(key);
});

// ---- sound toggle ----------------------------------------------------------------------------
function showSoundState() {
  const copy = getText(language).page;
  soundButton.textContent = audio.enabled ? copy.soundOn : copy.soundOff;
  soundButton.setAttribute('aria-pressed', String(audio.enabled));
}

soundButton.addEventListener('click', (event) => {
  const enabled = audio.toggle();
  showSoundState();
  if (enabled) {
    audio.unlock();
    audio.play([[1000, 30]]);
  }
  if (event.detail > 0) soundButton.blur();
});

// ---- loop ------------------------------------------------------------------------------------
let previous = 0;
const timeScale = pageTimeScale();

function frame(now) {
  const elapsed = previous ? Math.min(now - previous, MAX_FRAME_MS) : 0;
  previous = now;
  phone.update(elapsed * timeScale);
  syncInterface();
  phone.render(lcd);
  view.draw(lcd);
  requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    phone.autoPause();
    syncInterface();
  }
});
window.addEventListener('pagehide', () => phone.autoPause());

view.fit();
new ResizeObserver(() => view.fit()).observe(canvas.parentElement);

// Moving the window to a screen with another pixel density changes devicePixelRatio without any layout change.
function watchPixelRatio() {
  const query = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  query.addEventListener(
    'change',
    () => {
      view.fit();
      watchPixelRatio();
    },
    { once: true },
  );
}
watchPixelRatio();

showPageLanguage();
syncInterface();
phone.render(lcd);
view.draw(lcd);

// Read-only hooks for the end-to-end tests and for debugging.
window.__arcade = Object.freeze({
  seed,
  timeScale,
  snapshot: () => phone.getSnapshot(),
  lcd: () => lcd.toAscii(),
});

requestAnimationFrame(frame);
