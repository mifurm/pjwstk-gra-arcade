import assert from 'node:assert/strict';
import test from 'node:test';
import { FONT_3X5, FONT_5X7 } from '../src/font.js';
import { createLcd, HEIGHT, WIDTH } from '../src/lcd.js';
import { createRng } from '../src/rng.js';
import { textArt } from './helpers.js';

const CHARSET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZĄĆĘŁŃÓŚŹŻ0123456789 .,:!?-+/%()<>=*#\'_&';

test('both fonts define every character the UI needs, with consistent glyph geometry', () => {
  for (const font of [FONT_5X7, FONT_3X5]) {
    for (const character of CHARSET) {
      const glyph = font.glyph(character);
      assert.ok(glyph, `${font.id} is missing "${character}"`);
      assert.ok(glyph.width >= 1);
      assert.ok(glyph.rows.every((row) => row.length === glyph.width), `${font.id} "${character}" has ragged rows`);
      const accent = glyph.dy === -1 ? 1 : 0;
      const ogonek = 'ĄĘ'.includes(character) ? 1 : 0;
      assert.equal(glyph.rows.length, font.height + accent + ogonek, `${font.id} "${character}" has the wrong height`);
    }
  }
});

test('Polish diacritics are visibly different from their base letters', () => {
  for (const pair of ['AĄ', 'CĆ', 'EĘ', 'NŃ', 'OÓ', 'SŚ', 'ZŹ', 'ZŻ', 'LŁ']) {
    for (const font of ['5x7', '3x5']) {
      assert.notEqual(textArt(pair[0], font), textArt(pair[1], font), `${pair} looks identical in ${font}`);
    }
  }
});

test('text is crisp 1-bit, measured exactly, and aligned by anchor', () => {
  const lcd = createLcd({ strict: true });
  const width = lcd.text('WĄŻ', 10, 10);
  assert.equal(width, lcd.measure('WĄŻ'));
  assert.equal(width, 5 + 1 + 5 + 1 + 5);
  assert.ok(lcd.data.every((value) => value === 0 || value === 1));

  const centered = createLcd({ strict: true });
  centered.text('AB', 42, 10, { align: 'center' });
  const right = createLcd({ strict: true });
  right.text('AB', 84, 10, { align: 'right' });
  assert.equal(centered.get(37, 11), 1, 'centred text starts floor(width / 2) to the left of the anchor');
  assert.equal(centered.get(36, 11), 0);
  assert.equal(right.get(83, 14), 1, 'right-aligned text ends just before the anchor');
});

test('lowercase input is rendered with the uppercase glyphs', () => {
  assert.equal(textArt('wilk i zając'), textArt('WILK I ZAJĄC'));
});

test('strict mode rejects off-screen drawing and unknown glyphs; normal mode clips silently', () => {
  const strict = createLcd({ strict: true });
  assert.throws(() => strict.set(WIDTH, 0), RangeError);
  assert.throws(() => strict.rect(80, 0, 10, 4), RangeError);
  assert.throws(() => strict.text('~', 0, 0), /No glyph/);

  const loose = createLcd();
  loose.set(-5, 100);
  loose.rect(80, 44, 10, 10);
  loose.text('~', 0, 0);
  assert.equal(loose.get(83, 47), 1);
});

test('sprites support flipping and carving holes; lines include both endpoints', () => {
  const lcd = createLcd({ strict: true });
  lcd.rect(0, 0, 3, 2);
  lcd.sprite(['.o.', 'o.o'], 0, 0);
  assert.deepEqual([0, 1, 2].map((x) => lcd.get(x, 0)), [1, 0, 1], "'o' carves a hole, '.' is transparent");
  assert.deepEqual([0, 1, 2].map((x) => lcd.get(x, 1)), [0, 1, 0]);

  const flipped = createLcd({ strict: true });
  flipped.sprite(['#..'], 0, 0, { flipX: true });
  assert.equal(flipped.get(2, 0), 1);
  assert.equal(flipped.get(0, 0), 0);

  const diagonal = createLcd({ strict: true });
  diagonal.line(2, 2, 9, 5);
  assert.equal(diagonal.get(2, 2), 1);
  assert.equal(diagonal.get(9, 5), 1);
});

test('toAscii has exactly 84x48 cells and invert toggles pixels', () => {
  const lcd = createLcd({ strict: true });
  lcd.rect(0, 0, 4, 4);
  lcd.invert(2, 2, 4, 4);
  const rows = lcd.toAscii().split('\n');
  assert.equal(rows.length, HEIGHT);
  assert.ok(rows.every((row) => row.length === WIDTH));
  assert.equal(rows[0].slice(0, 6), '####..');
  assert.equal(rows[3].slice(0, 6), '##..##');
});

test('seeded RNG is deterministic, uniform enough, and restorable', () => {
  const a = createRng(123);
  const b = createRng(123);
  const sequence = Array.from({ length: 5 }, () => a.next());
  assert.deepEqual(sequence, Array.from({ length: 5 }, () => b.next()));
  assert.notDeepEqual(sequence, Array.from({ length: 5 }, () => createRng(124).next()));

  const rng = createRng(7);
  const counts = [0, 0, 0, 0];
  for (let i = 0; i < 4000; i += 1) counts[rng.int(4)] += 1;
  assert.ok(counts.every((count) => count > 800 && count < 1200), `skewed distribution ${counts}`);

  const saved = rng.getState();
  const expected = rng.next();
  rng.setState(saved);
  assert.equal(rng.next(), expected);
  assert.deepEqual([...rng.shuffle([1, 2, 3, 4, 5])].sort(), [1, 2, 3, 4, 5]);
});
