import assert from 'node:assert/strict';
import test from 'node:test';
import { GAMES } from '../src/games/index.js';
import { getSkinText, getText, localizeGameMeta, resolveLanguage } from '../src/i18n.js';
import { createLcd } from '../src/lcd.js';
import { createPhone } from '../src/phone.js';
import { PHONE_SKINS } from '../src/skins.js';
import { createStorage } from '../src/storage.js';

function capture(renderable, language) {
  const lcd = createLcd({ strict: true });
  const texts = [];
  const drawText = lcd.text;
  lcd.text = (value, ...args) => {
    texts.push(String(value));
    return drawText(value, ...args);
  };
  renderable.render(lcd, language);
  assert.ok(lcd.countOn() > 20);
  return texts;
}

test('language resolution uses URL, saved choice, then Polish; invalid internal languages are explicit errors', () => {
  assert.equal(resolveLanguage('en', 'pl'), 'en');
  assert.equal(resolveLanguage('pl', 'en'), 'pl');
  assert.equal(resolveLanguage('unsupported', 'en'), 'en');
  assert.equal(resolveLanguage(null, '__proto__'), 'pl');
  assert.throws(() => getText('__proto__'), /Unsupported language/);
  assert.throws(() => localizeGameMeta({ id: 'missing' }, 'en'), /Missing English metadata/);
  assert.throws(() => getSkinText({ id: '__proto__' }, 'en'), /Missing English text/);
  for (const skin of PHONE_SKINS) {
    const translated = getSkinText(skin, 'en');
    assert.ok(translated.name && translated.detail && translated.hint, `${skin.id}: complete English model copy`);
  }
});

test('switching languages never changes a game, options, pause, records, events or seeded continuation', () => {
  for (const [i, entry] of GAMES.entries()) {
    const make = () => {
      const phone = createPhone({ games: GAMES, storage: createStorage(), seed: 41 });
      if (i < 10) phone.press(String((i + 1) % 10));
      else {
        phone.press('up');
        phone.press('select');
      }
      phone.press('down');
      phone.press('right');
      phone.press('up');
      phone.press('select');
      phone.update(80);
      phone.drainEvents();
      return phone;
    };
    const phone = make();
    const reference = make();
    const playing = phone.getSnapshot();
    phone.setLanguage('en');
    assert.deepEqual(phone.getSnapshot(), playing, entry.meta.id);
    assert.match(phone.getLabel(), /Phone display:/);
    assert.match(phone.getLabel(), /Score/);
    assert.deepEqual(phone.drainEvents(), [], 'translation does not play sounds or emit game events');
    capture(phone);
    phone.press('pause');
    const paused = phone.getSnapshot();
    assert.ok(capture(phone).includes('PAUSED'));
    phone.setLanguage('pl');
    assert.deepEqual(phone.getSnapshot(), paused);
    assert.ok(capture(phone).includes('PAUZA'));
    phone.press('pause');
    for (let frame = 0; frame < 10; frame += 1) {
      phone.update(100);
      reference.update(100);
    }
    assert.deepEqual(phone.getSnapshot(), reference.getSnapshot(), 'changing language never restarts the seeded simulation');
    const beforeInvalid = phone.getSnapshot();
    assert.throws(() => phone.setLanguage('de'), /Unsupported language/);
    assert.deepEqual(phone.getSnapshot(), beforeInvalid);
  }
});

test('all English menus, every option value and each game HUD render within the strict LCD', () => {
  const phone = createPhone({ games: GAMES, storage: createStorage(), language: 'en', seed: 9 });
  assert.ok(capture(phone).includes('GAMES'));
  for (const [i, entry] of GAMES.entries()) {
    const translated = localizeGameMeta(entry.meta, 'en');
    if (i < 10) phone.press(String((i + 1) % 10));
    else {
      phone.press('down');
      phone.press('select');
    }
    assert.ok(capture(phone).includes('NEW GAME'));
    assert.ok(capture(phone).includes(translated.title));
    for (const option of translated.options) {
      phone.press('down');
      for (const value of option.values) {
        const texts = capture(phone);
        assert.ok(texts.includes(option.label));
        assert.ok(texts.includes(option.format ? option.format(value) : String(value)));
        phone.press('right');
      }
    }
    phone.press('down');
    phone.press('select');
    capture(phone);
    phone.press('pause');
    phone.press('back');
    phone.press('back');
  }
  const snake = localizeGameMeta(GAMES[0].meta, 'en');
  assert.equal(snake.options[1].format(0), 'NONE');
  assert.equal(GAMES[0].meta.options[1].format(0), 'BRAK', 'English formatting never mutates the Polish metadata');

  const expectedHud = {
    tetris: ['SCORE', 'LINES', 'LVL'],
    'space-impact': ['HP3'],
    breakout: ['HP3'],
    pong: ['5 SERVE'],
    pairs: ['T0'],
    minesweeper: ['RV0'],
    sokoban: ['L1', 'M0'],
  };
  for (const entry of GAMES) {
    const game = entry.createGame();
    const before = game.getState();
    const texts = capture(game, 'en');
    for (const expected of expectedHud[entry.meta.id] ?? []) assert.ok(texts.includes(expected), `${entry.meta.id}: ${expected}`);
    assert.match(game.describe('en'), /Score/);
    assert.deepEqual(game.getState(), before);
  }
});

test('English game-over output and high scores survive switching back and forth', () => {
  const storage = createStorage();
  const phone = createPhone({ games: GAMES, storage, language: 'en', seed: 12 });
  phone.press('2');
  phone.press('select');
  for (let i = 0; i < 50 && phone.getSnapshot().screen !== 'over'; i += 1) phone.press('5');
  const ended = phone.getSnapshot();
  assert.equal(ended.screen, 'over');
  assert.ok(ended.score > 0);
  assert.ok(capture(phone).includes('GAME OVER'));
  assert.ok(capture(phone).includes('NEW BEST!'));
  phone.setLanguage('pl');
  assert.ok(capture(phone).includes('KONIEC GRY'));
  assert.deepEqual(phone.getSnapshot(), ended);
  phone.setLanguage('en');
  assert.deepEqual(phone.getSnapshot(), ended);
  assert.equal(storage.getNumber('record:tetris'), ended.record);
  assert.match(phone.getAnnouncement().text, /game over/);
});
