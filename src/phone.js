// The "phone": menu -> start screen -> game -> pause / game over. Pure logic and LCD drawing, no DOM,
// so it can be unit-tested in Node. The page (src/main.js) feeds it keys and time and shows its LCD.
//
// Keys understood by press(): the keypad ('0'-'9', '*', '#') plus 'select' (Navi), 'back' (C),
// 'pause', and the direction intents 'up', 'down', 'left', 'right' (arrow keys / the scroll key).
// Inside a game the directions are the classic phone keys 2 (up), 8 (down), 4 (left), 6 (right).

import { getText, localizeGameMeta } from './i18n.js';

const DIRECTION_KEYS = { up: '2', down: '8', left: '4', right: '6' };
const GAME_KEYS = new Set('0123456789*#'.split(''));
const MAX_FRAME_MS = 100;
const VISIBLE_ROWS = 3;

// Patterns are [[frequencyHz, durationMs], ...]; 0 Hz is a rest.
export const SHELL_SOUNDS = {
  move: [[1250, 6]],
  select: [[1500, 16]],
  back: [[820, 16]],
  pause: [[700, 22], [0, 8], [520, 30]],
  resume: [[520, 22], [0, 8], [700, 30]],
  start: [[900, 26], [1200, 26], [1600, 44]],
  record: [[1200, 55], [1500, 55], [1800, 55], [2400, 110]],
};

const ARROW_LEFT = ['..#', '.##', '###', '.##', '..#'];
const ARROW_RIGHT = ['#..', '##.', '###', '##.', '#..'];

export function createPhone({ games, storage, seed = 1, language = 'pl' }) {
  if (games.some((entry) => entry.meta.options.length > 2)) {
    throw new Error('The start screen has room for at most two options per game');
  }
  let screen = 'menu';
  let menuIndex = 0;
  let current = games[0];
  let options = {};
  let startRow = 0;
  let game = null;
  let result = null;
  let best = 0;
  let runCount = 0;
  let queue = [];
  let announcement = { id: 0, text: '' };
  let text = getText(language).shell;
  let displayMeta = games.map((entry) => localizeGameMeta(entry.meta, language));
  const currentMeta = () => displayMeta[menuIndex];

  const emit = (type, extra = {}) => queue.push({ source: 'shell', type, ...extra });
  const say = (text) => {
    announcement = { id: announcement.id + 1, text };
  };
  const optionText = (option, value) => (option.format ? option.format(value) : String(value));

  // ---- options and records -------------------------------------------------------------------
  function loadOptions(meta) {
    const chosen = Object.fromEntries(meta.options.map((option) => [option.id, option.default]));
    try {
      const saved = JSON.parse(storage.getString(`options:${meta.id}`, 'null'));
      for (const option of meta.options) {
        if (option.values.includes(saved?.[option.id])) chosen[option.id] = saved[option.id];
      }
    } catch {
      // ignore corrupted settings
    }
    return chosen;
  }

  const scoreKey = () => (current.meta.scoreKey ? current.meta.scoreKey(options) : current.meta.id);
  const recordOf = () => storage.getNumber(`record:${scoreKey()}`, 0);

  // ---- transitions ---------------------------------------------------------------------------
  function sayMenu() {
    say(text.menuAnnouncement(displayMeta[menuIndex].title, menuIndex + 1, games.length));
  }

  function openMenu(silent = false) {
    screen = 'menu';
    game = null;
    if (!silent) emit('back');
    sayMenu();
  }

  function openStart(index) {
    menuIndex = index;
    current = games[index];
    options = loadOptions(current.meta);
    startRow = 0;
    screen = 'start';
    emit('select');
    say(text.startAnnouncement(currentMeta().title));
  }

  function startGame() {
    const gameSeed = runCount === 0 ? seed : (Math.imul(seed ^ runCount, 0x9e3779b1) + runCount) >>> 0;
    runCount += 1;
    game = current.createGame({ ...options }, { seed: gameSeed });
    result = null;
    best = 0;
    screen = 'play';
    emit('start');
    say(text.playAnnouncement(currentMeta().title));
  }

  function pause() {
    screen = 'pause';
    emit('pause');
    say(text.pausedAnnouncement);
  }

  function resume() {
    screen = 'play';
    emit('resume');
    say(text.resumedAnnouncement);
  }

  // Stores the best score of the run as the record when it beats the old one. The best score, not the final one:
  // a game may take the score back down (Wolf & Hare wraps to 0 after 999 but, as in the original, the record
  // stays 999). Also used when a run is abandoned from the pause screen, so a good score is never lost.
  function bankRecord() {
    const reached = Math.max(best, game.getScore());
    const previous = recordOf();
    const isNewRecord = reached > previous;
    if (isNewRecord) storage.setNumber(`record:${scoreKey()}`, reached);
    return { reached, previous, isNewRecord };
  }

  function finish() {
    const score = game.getScore();
    const { reached, previous, isNewRecord } = bankRecord();
    result = { score, best: reached, previous, record: Math.max(previous, reached), isNewRecord };
    screen = 'over';
    if (isNewRecord) emit('record');
    say(text.overAnnouncement(score, isNewRecord));
  }

  function collectGameEvents() {
    for (const event of game.drainEvents()) queue.push({ source: 'game', ...event });
    best = Math.max(best, game.getScore());
    if (screen === 'play' && game.isOver()) finish();
  }

  function changeOption(row, delta) {
    const option = current.meta.options[row - 1];
    if (!option) return;
    const index = option.values.indexOf(options[option.id]);
    options[option.id] = option.values[(index + delta + option.values.length) % option.values.length];
    storage.setString(`options:${current.meta.id}`, JSON.stringify(options));
    emit('move');
    const displayed = currentMeta().options[row - 1];
    say(`${displayed.label} ${optionText(displayed, options[option.id])}.`);
  }

  // ---- input ---------------------------------------------------------------------------------
  function pressInMenu(key) {
    if (key === 'up' || key === 'down') {
      menuIndex = (menuIndex + (key === 'up' ? -1 : 1) + games.length) % games.length;
      emit('move');
      sayMenu();
    } else if (key === 'select') {
      openStart(menuIndex);
    } else if (/^[0-9]$/.test(key)) {
      const index = key === '0' ? 9 : Number(key) - 1;
      if (index < games.length) openStart(index);
    }
  }

  function sayRow() {
    if (startRow === 0) {
      say(text.newGameAnnouncement);
      return;
    }
    const option = currentMeta().options[startRow - 1];
    say(`${option.label} ${optionText(option, options[option.id])}.`);
  }

  function pressInStart(key) {
    const rows = 1 + current.meta.options.length;
    const mapped = { 2: 'up', 8: 'down', 4: 'left', 6: 'right' }[key] ?? key;
    if (mapped === 'up' || mapped === 'down') {
      startRow = (startRow + (mapped === 'up' ? -1 : 1) + rows) % rows;
      emit('move');
      sayRow();
    } else if (mapped === 'left' || mapped === 'right') {
      if (startRow > 0) changeOption(startRow, mapped === 'left' ? -1 : 1);
    } else if (mapped === 'select') {
      if (startRow === 0) startGame();
      else changeOption(startRow, 1);
    } else if (mapped === 'back') {
      openMenu();
    }
  }

  function pressInPlay(key) {
    if (key === 'select' || key === 'pause' || key === 'back') {
      pause();
      return;
    }
    const mapped = DIRECTION_KEYS[key] ?? key;
    if (GAME_KEYS.has(mapped)) {
      game.input(mapped);
      collectGameEvents();
    }
  }

  function press(key) {
    switch (screen) {
      case 'menu':
        pressInMenu(key);
        break;
      case 'start':
        pressInStart(key);
        break;
      case 'play':
        pressInPlay(key);
        break;
      case 'pause':
        if (key === 'select' || key === 'pause') resume();
        else if (key === 'back') {
          bankRecord();
          screen = 'start';
          game = null;
          emit('back');
          say(text.startAnnouncement(currentMeta().title));
        }
        break;
      case 'over':
        if (key === 'select') startGame();
        else if (key === 'back') {
          screen = 'start';
          emit('back');
          say(text.startAnnouncement(currentMeta().title));
        }
        break;
      default:
    }
  }

  function update(dtMs) {
    if (screen !== 'play') return;
    game.update(Math.min(Math.max(dtMs, 0), MAX_FRAME_MS));
    collectGameEvents();
  }

  function autoPause() {
    if (screen === 'play') pause();
  }

  // ---- LCD drawing ---------------------------------------------------------------------------
  function fontFor(lcd, text, maxWidth) {
    return lcd.measure(text, { font: '5x7' }) <= maxWidth ? { font: '5x7', dy: 0 } : { font: '3x5', dy: 1 };
  }

  function drawFitted(lcd, text, x, y, maxWidth, align, value = 1) {
    const { font, dy } = fontFor(lcd, text, maxWidth);
    lcd.text(text, x, y + dy, { font, align, value });
  }

  function drawSignal(lcd, x, y) {
    [2, 3, 5, 7].forEach((height, i) => lcd.rect(x + i * 2, y + 7 - height, 1, height));
  }

  function drawBattery(lcd, x, y) {
    lcd.frame(x, y, 10, 7);
    lcd.rect(x + 10, y + 2, 1, 3);
    lcd.rect(x + 2, y + 2, 2, 3);
    lcd.rect(x + 5, y + 2, 2, 3);
  }

  function drawRow(lcd, y, selected, label, extra) {
    const ink = selected ? 0 : 1;
    if (selected) lcd.rect(0, y, 84, 9);
    if (extra) lcd.text(label, 2, y + 1, { value: ink });
    else drawFitted(lcd, label, 2, y + 1, 80, 'left', ink);
    if (extra) {
      const rightEdge = 79;
      const width = lcd.measure(extra.text);
      lcd.text(extra.text, rightEdge, y + 1, { align: 'right', value: ink });
      if (selected) {
        lcd.sprite(ARROW_LEFT, rightEdge - width - 4, y + 2, { value: 0 });
        lcd.sprite(ARROW_RIGHT, 80, y + 2, { value: 0 });
      }
    }
  }

  function renderMenu(lcd) {
    lcd.clear();
    drawSignal(lcd, 2, 1);
    drawBattery(lcd, 71, 1);
    lcd.text(text.games, 42, 1, { align: 'center' });

    const first = Math.min(Math.max(0, menuIndex - VISIBLE_ROWS + 1), Math.max(0, games.length - VISIBLE_ROWS));
    games.slice(first, first + VISIBLE_ROWS).forEach((entry, row) => {
      drawRow(lcd, 10 + row * 9, first + row === menuIndex, `${first + row + 1} ${displayMeta[first + row].title}`);
    });
    lcd.text(text.select, 42, 39, { align: 'center' });
  }

  function renderStart(lcd) {
    lcd.clear();
    lcd.text(currentMeta().title, 42, 1, { align: 'center' });
    drawRow(lcd, 10, startRow === 0, text.newGame);
    currentMeta().options.forEach((option, i) => {
      drawRow(lcd, 19 + i * 9, startRow === i + 1, option.label, { text: optionText(option, options[option.id]) });
    });
    drawFitted(lcd, `${text.best} ${recordOf()}`, 42, 39, 80, 'center');
  }

  function box(lcd, x, y, width, height) {
    lcd.rect(x, y, width, height, 0);
    lcd.frame(x, y, width, height);
    lcd.frame(x + 2, y + 2, width - 4, height - 4);
  }

  // A short key hint in the small font, centred.
  function hint(lcd, text, y) {
    lcd.text(text, 42, y, { font: '3x5', align: 'center' });
  }

  // Pause and game over replace the whole picture so no half-covered pieces of the game peek out.
  function renderPause(lcd) {
    lcd.clear();
    box(lcd, 6, 5, 72, 38);
    lcd.text(text.paused, 42, 9, { align: 'center' });
    drawFitted(lcd, `${text.score} ${game.getScore()}`, 42, 18, 62, 'center');
    hint(lcd, text.resumeHint, 28);
    hint(lcd, text.quitHint, 34);
  }

  function renderOver(lcd) {
    lcd.clear();
    box(lcd, 4, 3, 76, 42);
    lcd.text(text.gameOver, 42, 8, { align: 'center' });
    drawFitted(lcd, `${text.score} ${result.score}`, 42, 17, 66, 'center');
    drawFitted(lcd, result.isNewRecord ? text.newBest : `${text.best} ${result.record}`, 42, 26, 66, 'center');
    hint(lcd, text.replayHint, 36);
  }

  function render(lcd) {
    if (screen === 'menu') renderMenu(lcd);
    else if (screen === 'start') renderStart(lcd);
    else if (screen === 'pause') renderPause(lcd);
    else if (screen === 'over') renderOver(lcd);
    else game.render(lcd, language);
  }

  // ---- information for the page --------------------------------------------------------------
  function getLabel() {
    switch (screen) {
      case 'menu':
        return text.menuLabel(displayMeta[menuIndex].title);
      case 'start':
        return text.startLabel(currentMeta().title);
      case 'play':
        return text.playLabel(currentMeta().title, game.describe(language));
      case 'pause':
        return text.pauseLabel(currentMeta().title, game.describe(language));
      default:
        return text.overLabel(currentMeta().title, result.score);
    }
  }

  function getHelp() {
    switch (screen) {
      case 'menu':
        return [
          text.chooseHelp,
          text.openHelp,
          `${games.length <= 3 ? games.map((_, i) => i + 1).join(' ') : `1-${Math.min(9, games.length)}`}  ${text.shortcutHelp}`,
          ...(games.length >= 10 ? [text.tenthHelp] : []),
        ];
      case 'start':
        return [...text.startHelp];
      case 'play':
        return [...currentMeta().controls, text.pauseHelp];
      case 'pause':
        return [...text.pausedHelp];
      default:
        return [...text.overHelp];
    }
  }

  function isRepeatable(key) {
    if (screen === 'menu' || screen === 'start') return key === 'up' || key === 'down' || key === 'left' || key === 'right';
    if (screen !== 'play') return false;
    return current.meta.repeatKeys.includes(DIRECTION_KEYS[key] ?? key);
  }

  function drainEvents() {
    const events = queue;
    queue = [];
    return events;
  }

  function drainSounds() {
    const patterns = new Map();
    for (const event of drainEvents()) {
      const table = event.source === 'game' ? current.meta.sounds : SHELL_SOUNDS;
      const pattern = table?.[event.type];
      if (pattern && !patterns.has(`${event.source}:${event.type}`)) patterns.set(`${event.source}:${event.type}`, pattern);
    }
    return [...patterns.values()];
  }

  function getSnapshot() {
    return {
      screen,
      menuIndex,
      startRow,
      gameId: screen === 'menu' ? null : current.meta.id,
      options: { ...options },
      score: game ? game.getScore() : 0,
      record: screen === 'menu' ? 0 : recordOf(),
      result: result ? { ...result } : null,
      state: game ? game.getState() : null,
    };
  }

  function setLanguage(next) {
    const nextText = getText(next).shell;
    const nextMeta = games.map((entry) => localizeGameMeta(entry.meta, next));
    language = next;
    text = nextText;
    displayMeta = nextMeta;
    say(getLabel());
  }

  sayMenu();

  return {
    press,
    update,
    render,
    autoPause,
    setLanguage,
    isRepeatable,
    getLabel,
    getHelp,
    getAnnouncement: () => announcement,
    getSnapshot,
    drainEvents,
    drainSounds,
  };
}
