import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudio } from '../src/audio.js';
import { keyFromKeyboardEvent } from '../src/keys.js';
import { createLcd } from '../src/lcd.js';
import { createPhone, SHELL_SOUNDS } from '../src/phone.js';
import { browserStorage, createStorage } from '../src/storage.js';

// A scriptable stand-in for a real game: '5' scores 10 points (game over at 30, or after one press
// when `jump` is set), every key is recorded, and `update` accumulates time.
function stubGame(id, title, options = [], { jump = 10, limit = 30 } = {}) {
  const meta = {
    id,
    title,
    options,
    scoreKey: (chosen) => (chosen.mode ? `${id}-${chosen.mode}` : id),
    repeatKeys: ['4', '6'],
    controls: ['4 6  ruch'],
    sounds: { hit: [[1000, 10]] },
  };
  const created = [];
  function createGame(chosen, { seed }) {
    let score = 0;
    let over = false;
    let elapsed = 0;
    const keys = [];
    const pending = [];
    const game = {
      update(dt) {
        if (!over) elapsed += dt;
      },
      input(key) {
        if (over) return;
        keys.push(key);
        if (key === '0') score = 0; // like Wolf & Hare wrapping to 0 after 999
        if (key === '9') {
          over = true;
          pending.push({ type: 'over' });
        }
        if (key === '5') {
          score += jump;
          pending.push({ type: 'hit' }, { type: 'hit' });
          if (score >= limit) {
            over = true;
            pending.push({ type: 'over' });
          }
        }
      },
      render(lcd) {
        lcd.clear();
        lcd.text(`S${score}`, 2, 2);
      },
      getScore: () => score,
      isOver: () => over,
      getState: () => ({ score, over, elapsed, seed, options: { ...chosen } }),
      drainEvents: () => pending.splice(0),
      describe: () => `Wynik ${score}.`,
      keys,
    };
    created.push(game);
    return game;
  }
  return { meta, createGame, created };
}

const LEVEL = { id: 'level', label: 'POZIOM', values: [1, 2, 3, 4, 5, 6, 7, 8, 9], default: 1 };
const MAZE = { id: 'maze', label: 'LABIRYNT', values: [0, 1, 2], default: 0, format: (value) => (value === 0 ? 'BRAK' : String(value)) };
const MODE = { id: 'mode', label: 'TRYB', values: ['A', 'B'], default: 'A' };

function setup({ storage = createStorage(), seed = 77, big = false } = {}) {
  const games = [
    stubGame('one', 'Wąż', [LEVEL, MAZE]),
    stubGame('two', 'Tetris'),
    stubGame('three', 'Wilk i Zając', [MODE], big ? { jump: 123456789, limit: 1 } : {}),
  ];
  return { phone: createPhone({ games, storage, seed }), storage, games };
}

const screenOf = (phone) => phone.getSnapshot().screen;

test('menu: scrolling wraps, digit keys are shortcuts, Navi opens the start screen, C goes back', () => {
  const { phone } = setup();
  assert.equal(screenOf(phone), 'menu');
  phone.press('down');
  assert.equal(phone.getSnapshot().menuIndex, 1);
  phone.press('up');
  phone.press('up');
  assert.equal(phone.getSnapshot().menuIndex, 2, 'scrolling up from the first item wraps to the last');

  phone.press('select');
  assert.equal(screenOf(phone), 'start');
  assert.equal(phone.getSnapshot().gameId, 'three');
  phone.press('back');
  assert.equal(screenOf(phone), 'menu');

  phone.press('2');
  assert.equal(phone.getSnapshot().gameId, 'two');
  phone.press('back');
  phone.press('9');
  assert.equal(screenOf(phone), 'menu', 'a digit without a matching game does nothing');
  phone.press('x');
  assert.equal(screenOf(phone), 'menu');
});

test('ten-game menu: 0 opens game 10, scrolling wraps and long numbered titles fit the LCD', () => {
  const games = Array.from({ length: 10 }, (_, i) => stubGame(`game-${i}`, 'ABCDEFGHIJKL'));
  const phone = createPhone({ games, storage: createStorage() });
  const lcd = createLcd({ strict: true });
  phone.press('up');
  assert.equal(phone.getSnapshot().menuIndex, 9);
  phone.render(lcd);
  phone.press('down');
  assert.equal(phone.getSnapshot().menuIndex, 0);
  assert.ok(phone.getHelp().includes('0  dziesiąta gra'));
  for (let i = 0; i < games.length; i += 1) {
    phone.press(String((i + 1) % 10));
    assert.equal(phone.getSnapshot().gameId, games[i].meta.id);
    phone.render(lcd);
    phone.press('back');
    phone.render(lcd);
    assert.equal(phone.getSnapshot().menuIndex, i);
  }
  const small = setup().phone;
  small.press('0');
  assert.equal(screenOf(small), 'menu', '0 remains inactive without a tenth game');
});

test('start screen: rows scroll, options change with arrows and 4/6, wrap around, and are remembered', () => {
  const storage = createStorage();
  const { phone } = setup({ storage });
  phone.press('1');
  assert.deepEqual(phone.getSnapshot().options, { level: 1, maze: 0 });

  phone.press('down');
  assert.equal(phone.getSnapshot().startRow, 1);
  phone.press('right');
  phone.press('6');
  assert.equal(phone.getSnapshot().options.level, 3);
  phone.press('4');
  assert.equal(phone.getSnapshot().options.level, 2);
  phone.press('select');
  assert.equal(phone.getSnapshot().options.level, 3, 'Navi on an option row cycles it');
  for (let i = 0; i < 6; i += 1) phone.press('right');
  assert.equal(phone.getSnapshot().options.level, 9);
  phone.press('right');
  assert.equal(phone.getSnapshot().options.level, 1, 'values wrap around');
  phone.press('left');
  assert.equal(phone.getSnapshot().options.level, 9);

  phone.press('down');
  phone.press('right');
  assert.equal(phone.getSnapshot().options.maze, 1);
  phone.press('down');
  assert.equal(phone.getSnapshot().startRow, 0, 'rows wrap');
  phone.press('left');
  assert.equal(phone.getSnapshot().options.maze, 1, 'left/right on the "new game" row changes nothing');

  const again = setup({ storage });
  again.phone.press('1');
  assert.deepEqual(again.phone.getSnapshot().options, { level: 9, maze: 1 });

  storage.setString('options:one', '{"level":99,"maze":2}');
  const corrupted = setup({ storage });
  corrupted.phone.press('1');
  assert.deepEqual(corrupted.phone.getSnapshot().options, { level: 1, maze: 2 }, 'invalid saved values fall back to defaults');
  storage.setString('options:one', '{not json');
  const broken = setup({ storage });
  broken.phone.press('1');
  assert.deepEqual(broken.phone.getSnapshot().options, { level: 1, maze: 0 });
});

test('playing: directions map to 2/4/6/8, keypad keys are forwarded, the first game gets the page seed', () => {
  const { phone, games } = setup({ seed: 4242 });
  phone.press('1');
  phone.press('select');
  assert.equal(screenOf(phone), 'play');
  const first = games[0].created[0];
  assert.equal(first.getState().seed, 4242);
  assert.deepEqual(first.getState().options, { level: 1, maze: 0 });

  for (const key of ['up', 'down', 'left', 'right', '5', '0', '*', '#', '7']) phone.press(key);
  assert.deepEqual(first.keys, ['2', '8', '4', '6', '5', '0', '*', '#', '7']);
  phone.press('banana');
  assert.equal(first.keys.length, 9, 'unknown keys never reach the game');

  phone.update(5000);
  assert.equal(first.getState().elapsed, 100, 'a long frame is clamped to 100 ms');
  phone.update(16);
  assert.equal(first.getState().elapsed, 116);
});

test('pause: Navi / C / P pause, nothing advances while paused, Navi resumes, C leaves the game', () => {
  for (const pausingKey of ['select', 'back', 'pause']) {
    const { phone, games } = setup();
    phone.press('1');
    phone.press('select');
    const game = games[0].created[0];
    phone.press(pausingKey);
    assert.equal(screenOf(phone), 'pause', `${pausingKey} pauses`);

    phone.update(500);
    phone.press('5');
    assert.equal(game.getState().elapsed, 0);
    assert.equal(game.keys.length, 0);

    phone.press('pause');
    assert.equal(screenOf(phone), 'play', 'P toggles back');
    phone.press('select');
    phone.press('select');
    assert.equal(screenOf(phone), 'play', 'Navi pauses and resumes');

    phone.press('select');
    phone.press('back');
    assert.equal(screenOf(phone), 'start', 'C from the pause screen leaves the game');
    assert.equal(phone.getSnapshot().state, null);
  }
});

test('game over: records are stored per score key, new records are flagged, Navi replays, C leaves', () => {
  const { phone, storage, games } = setup();
  phone.press('3');
  phone.press('select');
  for (let i = 0; i < 3; i += 1) phone.press('5');
  let snapshot = phone.getSnapshot();
  assert.equal(snapshot.screen, 'over');
  assert.deepEqual(snapshot.result, { score: 30, best: 30, previous: 0, record: 30, isNewRecord: true });
  assert.equal(storage.getNumber('record:three-A'), 30);

  phone.press('5');
  assert.equal(games[2].created[0].keys.length, 3, 'input after game over is ignored');

  phone.press('select');
  assert.equal(screenOf(phone), 'play');
  assert.equal(games[2].created.length, 2, 'a replay creates a brand-new game');
  assert.notEqual(games[2].created[1].getState().seed, games[2].created[0].getState().seed, 'every run gets a different seed');
  for (let i = 0; i < 3; i += 1) phone.press('5');
  assert.equal(phone.getSnapshot().result.isNewRecord, false, 'equalling the record is not a new record');

  phone.press('back');
  assert.equal(screenOf(phone), 'start');
  phone.press('down');
  phone.press('right');
  assert.equal(phone.getSnapshot().options.mode, 'B');
  assert.equal(phone.getSnapshot().record, 0, 'mode B has its own record');
  phone.press('up');
  phone.press('select');
  for (let i = 0; i < 3; i += 1) phone.press('5');
  assert.equal(phone.getSnapshot().result.isNewRecord, true);
  assert.equal(storage.getNumber('record:three-B'), 30);
  assert.equal(storage.getNumber('record:three-A'), 30);
});

test('every screen renders crisp 1-bit frames inside the 84x48 LCD, even with huge scores', () => {
  const { phone } = setup({ big: true });
  const frames = new Map();
  const capture = (name) => {
    const lcd = createLcd({ strict: true });
    phone.render(lcd);
    assert.ok(lcd.data.every((value) => value === 0 || value === 1));
    assert.ok(lcd.countOn() > 20, `${name} frame is not blank`);
    frames.set(name, lcd.toAscii());
  };

  capture('menu');
  phone.press('down');
  capture('menu-second-row');
  phone.press('1');
  capture('start-snake');
  phone.press('down');
  capture('start-level-selected');
  phone.press('down');
  capture('start-maze-selected');
  phone.press('back');
  phone.press('3');
  capture('start-wolf');
  phone.press('down');
  capture('start-mode-selected');
  phone.press('up');
  phone.press('select');
  capture('play');
  phone.press('pause');
  capture('pause');
  phone.press('pause');
  phone.press('5');
  capture('over-huge-score-new-record');
  phone.press('select');
  phone.press('5');
  capture('over-huge-score-no-record');

  assert.equal(new Set(frames.values()).size, frames.size, 'every state looks different');
});

test('the record is the best score of the run, even if the game takes the score back down', () => {
  const { phone, storage } = setup();
  phone.press('2');
  phone.press('select');
  phone.press('5');
  phone.press('5');
  phone.press('0'); // the score drops back to 0
  phone.press('9'); // and the game ends
  const { result } = phone.getSnapshot();
  assert.deepEqual(result, { score: 0, best: 20, previous: 0, record: 20, isNewRecord: true });
  assert.equal(storage.getNumber('record:two'), 20);
});

test('abandoning a run from the pause screen still keeps a record that was beaten', () => {
  const { phone, storage } = setup();
  phone.press('2');
  phone.press('select');
  phone.press('5');
  phone.press('5');
  phone.press('pause');
  phone.press('back');
  assert.equal(screenOf(phone), 'start');
  assert.equal(storage.getNumber('record:two'), 20);
  assert.equal(phone.getSnapshot().record, 20, 'the start screen shows it');

  phone.press('select');
  phone.press('5');
  phone.press('pause');
  phone.press('back');
  assert.equal(storage.getNumber('record:two'), 20, 'a lower score never replaces the record');
});

test('the start screen refuses games with more than two options', () => {
  const crowded = stubGame('crowded', 'Zatłoczona', [LEVEL, MAZE, MODE]);
  assert.throws(() => createPhone({ games: [crowded], storage: createStorage() }), /at most two options/);
});

test('sounds: shell and game events resolve to tone patterns, once per type per drain', () => {
  const { phone } = setup();
  phone.drainSounds();
  phone.press('1');
  assert.deepEqual(phone.drainSounds(), [SHELL_SOUNDS.select]);
  phone.press('select');
  assert.deepEqual(phone.drainSounds(), [SHELL_SOUNDS.start]);
  phone.press('5');
  assert.deepEqual(phone.drainSounds(), [[[1000, 10]]], 'two "hit" events collapse into one beep; "over"-less events are silent');
  phone.press('pause');
  assert.deepEqual(phone.drainSounds(), [SHELL_SOUNDS.pause]);
  phone.press('pause');
  phone.drainSounds();
  phone.press('5');
  phone.press('5');
  const kinds = phone.drainSounds();
  assert.ok(kinds.some((pattern) => pattern === SHELL_SOUNDS.record), 'a new record plays the record jingle');
});

test('screen-reader support: announcements change with the state; labels and help are always available', () => {
  const { phone } = setup();
  const seen = [phone.getAnnouncement()];
  const next = () => {
    const announcement = phone.getAnnouncement();
    assert.ok(announcement.id > seen.at(-1).id, `"${announcement.text}" is announced as a new message`);
    seen.push(announcement);
  };
  assert.match(seen[0].text, /Menu gier/);
  phone.press('down');
  next();
  phone.press('select');
  next();
  assert.match(phone.getAnnouncement().text, /Tetris\. Nowa gra/);
  phone.press('back');
  next();
  phone.press('1');
  phone.press('select');
  phone.press('pause');
  assert.equal(phone.getAnnouncement().text, 'Pauza.');
  phone.press('pause');
  assert.equal(phone.getAnnouncement().text, 'Wznowiono.');

  const screens = [];
  const probe = () => {
    assert.ok(phone.getLabel().length > 10);
    assert.ok(phone.getHelp().length >= 2);
    screens.push(phone.getSnapshot().screen);
  };
  probe();
  phone.press('pause');
  probe();
  phone.press('pause');
  for (let i = 0; i < 3; i += 1) phone.press('5');
  probe();
  phone.press('back');
  probe();
  phone.press('back');
  probe();
  assert.deepEqual(screens, ['play', 'pause', 'over', 'start', 'menu']);
  phone.press('1');
  phone.press('select');
  assert.ok(phone.getHelp().includes('4 6  ruch'), 'in-game help comes from the game');
});

test('auto-pause only affects a running game; repeat keys follow the active screen', () => {
  const { phone } = setup();
  phone.autoPause();
  assert.equal(screenOf(phone), 'menu');
  assert.equal(phone.isRepeatable('down'), true);
  assert.equal(phone.isRepeatable('5'), false);

  phone.press('1');
  phone.press('select');
  assert.equal(phone.isRepeatable('left'), true, 'left is key 4, which the game lists as repeatable');
  assert.equal(phone.isRepeatable('up'), false);
  assert.equal(phone.isRepeatable('6'), true);
  phone.autoPause();
  assert.equal(screenOf(phone), 'pause');
  assert.equal(phone.isRepeatable('left'), false);
});

test('keyboard mapping: arrows and WASD are directions, Enter is Navi, Esc/Backspace is C, modifiers are ignored', () => {
  const map = (key, extra = {}) => keyFromKeyboardEvent({ key, ...extra });
  assert.deepEqual(
    ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'S', 'a', 'D'].map((key) => map(key)),
    ['up', 'down', 'left', 'right', 'up', 'down', 'left', 'right'],
  );
  assert.deepEqual(
    ['Enter', 'Escape', 'Backspace', ' ', 'p', '7', '*', '#', '0'].map((key) => map(key)),
    ['select', 'back', 'back', '5', 'pause', '7', '*', '#', '0'],
  );
  assert.equal(map('x'), null);
  assert.equal(map('F5'), null);
  assert.equal(map('w', { ctrlKey: true }), null);
  assert.equal(map('r', { metaKey: true }), null);
});

test('storage never throws: broken or missing localStorage falls back to memory', () => {
  const broken = createStorage({
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('quota');
    },
  });
  broken.setNumber('record:x', 12);
  broken.setBool('sound', false);
  broken.setString('options:x', '{}');
  assert.equal(broken.getNumber('record:x'), 12);
  assert.equal(broken.getBool('sound', true), false);
  assert.equal(broken.getString('options:x'), '{}');
  assert.equal(createStorage(null).getNumber('missing', 5), 5);
  assert.equal(createStorage(null).getBool('missing', true), true);
  assert.equal(browserStorage(), null, 'no localStorage in Node');

  // When writes fail (quota exceeded) but reads still work, the newest values must win over the stale stored ones.
  const stale = new Map([['arcade3310:record:z', '5']]);
  const full = createStorage({ getItem: (key) => stale.get(key) ?? null, setItem() { throw new Error('quota'); } });
  assert.equal(full.getNumber('record:z'), 5);
  full.setNumber('record:z', 9);
  assert.equal(full.getNumber('record:z'), 9, 'a failed write does not resurrect the stale stored value');

  const backing = new Map();
  const real = createStorage({ getItem: (key) => backing.get(key) ?? null, setItem: (key, value) => backing.set(key, value) });
  real.setNumber('record:y', 7);
  assert.equal(backing.get('arcade3310:record:y'), '7', 'values are namespaced in the real backend');
  backing.set('arcade3310:record:z', 'not a number');
  assert.equal(real.getNumber('record:z', 3), 3);
});

test('audio: patterns become square-wave oscillators, rests stay silent, mute persists, missing Web Audio is harmless', () => {
  class FakeAudioContext {
    constructor() {
      this.currentTime = 0;
      this.state = 'suspended';
      this.destination = {};
      this.oscillators = [];
      FakeAudioContext.last = this;
    }

    createOscillator() {
      const oscillator = { frequency: { value: 0 }, type: '', connect() {}, start: (at) => (oscillator.startAt = at), stop() {} };
      this.oscillators.push(oscillator);
      return oscillator;
    }

    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
    }

    resume() {
      this.state = 'running';
    }
  }

  const storage = createStorage();
  const audio = createAudio({ storage, AudioContextClass: FakeAudioContext });
  assert.equal(audio.enabled, true);
  audio.play([[1000, 10], [0, 5], [500, 10]]);
  const { oscillators, state } = FakeAudioContext.last;
  assert.equal(state, 'running', 'the context is resumed from the user gesture');
  assert.deepEqual(oscillators.map((oscillator) => [oscillator.type, oscillator.frequency.value]), [['square', 1000], ['square', 500]]);
  assert.ok(oscillators[1].startAt > oscillators[0].startAt + 0.014, 'the rest delays the second tone');

  assert.equal(audio.toggle(), false);
  audio.play([[800, 10]]);
  assert.equal(FakeAudioContext.last.oscillators.length, 2, 'muted audio plays nothing');
  assert.equal(createAudio({ storage, AudioContextClass: FakeAudioContext }).enabled, false, 'mute is remembered');

  assert.doesNotThrow(() => createAudio({ AudioContextClass: null }).play([[800, 10]]));
  const exploding = class {
    constructor() {
      throw new Error('no audio device');
    }
  };
  assert.doesNotThrow(() => createAudio({ AudioContextClass: exploding }).play([[800, 10]]));
});
