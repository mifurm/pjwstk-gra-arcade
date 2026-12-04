import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { createLcd } from '../src/lcd.js';

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, body) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, 'ascii');
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0);
  return Buffer.concat([head, body, tail]);
}

// Renders an LCD frame as a PNG (each LCD pixel becomes a `scale`x`scale` block with a thin grid), so a
// frame can be looked at with an image viewer instead of being guessed from ASCII.
export function lcdToPng(lcd, { scale = 8, on = [27, 42, 28], off = [167, 187, 143], gap = [157, 177, 133] } = {}) {
  const width = lcd.width * scale;
  const height = lcd.height * scale;
  const row = 1 + width * 3;
  const raw = Buffer.alloc(row * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * row] = 0;
    for (let x = 0; x < width; x += 1) {
      const lit = lcd.data[Math.floor(y / scale) * lcd.width + Math.floor(x / scale)];
      const edge = scale >= 4 && (x % scale === scale - 1 || y % scale === scale - 1);
      const color = edge ? gap : lit ? on : off;
      raw.set(color, y * row + 1 + x * 3);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

export function savePng(lcd, path, options) {
  writeFileSync(path, lcdToPng(lcd, options));
}

export function renderFrame(game, language = 'pl') {
  const lcd = createLcd({ strict: true });
  game.render(lcd, language);
  return lcd;
}

// Advance a game the way the page does: in ~16 ms animation frames.
export function run(game, ms, frameMs = 16) {
  let left = ms;
  while (left > 0) {
    const dt = Math.min(frameMs, left);
    game.update(dt);
    left -= dt;
  }
}

export function press(game, ...keys) {
  for (const key of keys) game.input(key);
}

export function moveCursor(game, index) {
  const { cursor, cols, rows } = game.getState();
  const right = (index % cols - cursor.x + cols) % cols;
  const down = (Math.floor(index / cols) - cursor.y + rows) % rows;
  for (let i = 0; i < right; i += 1) game.input('6');
  for (let i = 0; i < down; i += 1) game.input('8');
}

// Draws `str` with the given font into a fresh strict LCD and returns the lit pixels as ASCII
// (cropped to the used rows) - handy for eyeballing glyphs in test failures.
export function textArt(str, font = '5x7', y = 2) {
  const lcd = createLcd({ strict: true });
  lcd.text(str, 1, y, { font });
  return lcd
    .toAscii()
    .split('\n')
    .filter((line) => line.includes('#'))
    .join('\n');
}
