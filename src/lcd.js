import { FONTS } from './font.js';

export const WIDTH = 84;
export const HEIGHT = 48;

// Numbers too wide for a small-font slot use K / M / G (thousands, millions, billions).
export function fitNumber(lcd, value, maxWidth) {
  const whole = Math.max(0, Math.floor(value));
  const fits = (text) => lcd.measure(text, { font: '3x5' }) <= maxWidth;
  if (fits(String(whole))) return String(whole);
  for (const [divisor, suffix] of [[1e3, 'K'], [1e6, 'M'], [1e9, 'G']]) {
    const short = `${Math.floor(whole / divisor)}${suffix}`;
    if (fits(short)) return short;
  }
  return '9'.repeat(Math.floor((maxWidth + 1) / 4));
}

// 84x48 1-bit framebuffer: the "LCD" every game draws into. The shell turns it into pixels on the
// page. With `strict: true` (used by tests) any drawing outside the screen or with a missing glyph
// throws instead of being silently clipped, which catches layout bugs early.
export function createLcd({ strict = false } = {}) {
  const data = new Uint8Array(WIDTH * HEIGHT);

  function outside(message) {
    if (strict) throw new RangeError(message);
  }

  function set(x, y, value = 1) {
    const px = Math.floor(x);
    const py = Math.floor(y);
    if (px < 0 || px >= WIDTH || py < 0 || py >= HEIGHT) {
      outside(`pixel (${px}, ${py}) is outside the ${WIDTH}x${HEIGHT} LCD`);
      return;
    }
    data[py * WIDTH + px] = value ? 1 : 0;
  }

  function get(x, y) {
    if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) return 0;
    return data[Math.floor(y) * WIDTH + Math.floor(x)];
  }

  function clear(value = 0) {
    data.fill(value ? 1 : 0);
  }

  function rect(x, y, w, h, value = 1) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = x0 + Math.floor(w);
    const y1 = y0 + Math.floor(h);
    if (x0 < 0 || y0 < 0 || x1 > WIDTH || y1 > HEIGHT) {
      outside(`rect ${x0},${y0}..${x1},${y1} exceeds the ${WIDTH}x${HEIGHT} LCD`);
    }
    for (let py = Math.max(0, y0); py < Math.min(HEIGHT, y1); py += 1) {
      for (let px = Math.max(0, x0); px < Math.min(WIDTH, x1); px += 1) {
        data[py * WIDTH + px] = value ? 1 : 0;
      }
    }
  }

  function frame(x, y, w, h, value = 1) {
    rect(x, y, w, 1, value);
    rect(x, y + h - 1, w, 1, value);
    rect(x, y, 1, h, value);
    rect(x + w - 1, y, 1, h, value);
  }

  function line(x0, y0, x1, y1, value = 1) {
    let x = Math.floor(x0);
    let y = Math.floor(y0);
    const endX = Math.floor(x1);
    const endY = Math.floor(y1);
    const dx = Math.abs(endX - x);
    const dy = -Math.abs(endY - y);
    const sx = x < endX ? 1 : -1;
    const sy = y < endY ? 1 : -1;
    let error = dx + dy;
    for (;;) {
      set(x, y, value);
      if (x === endX && y === endY) break;
      const doubled = 2 * error;
      if (doubled >= dy) {
        error += dy;
        x += sx;
      }
      if (doubled <= dx) {
        error += dx;
        y += sy;
      }
    }
  }

  // Sprite art: '#' lights a pixel, 'o' forces a pixel off (to carve holes), anything else is transparent.
  function sprite(rows, x, y, { flipX = false, flipY = false, value = 1 } = {}) {
    const height = rows.length;
    for (let r = 0; r < height; r += 1) {
      const row = rows[flipY ? height - 1 - r : r];
      const width = row.length;
      for (let c = 0; c < width; c += 1) {
        const cell = row[flipX ? width - 1 - c : c];
        if (cell === '#') set(x + c, y + r, value);
        else if (cell === 'o') set(x + c, y + r, value ? 0 : 1);
      }
    }
  }

  function glyphFor(font, character) {
    const glyph = font.glyph(character);
    if (glyph) return glyph;
    if (strict) throw new Error(`No glyph for "${character}" in font ${font.id}`);
    return font.glyph('?');
  }

  function prepare(str) {
    return Array.from(String(str).toLocaleUpperCase('pl-PL'));
  }

  function measure(str, { font = '5x7' } = {}) {
    const face = FONTS[font];
    const characters = prepare(str);
    if (characters.length === 0) return 0;
    const widths = characters.reduce((sum, character) => sum + glyphFor(face, character).width, 0);
    return widths + face.gap * (characters.length - 1);
  }

  // x is the left edge ('left'), the centre ('center') or the exclusive right edge ('right').
  // y is the top of the capital letters. Returns the width drawn.
  function text(str, x, y, { font = '5x7', value = 1, align = 'left' } = {}) {
    const face = FONTS[font];
    const total = measure(str, { font });
    let cursor = Math.floor(x);
    if (align === 'center') cursor -= Math.floor(total / 2);
    else if (align === 'right') cursor -= total;

    for (const character of prepare(str)) {
      const glyph = glyphFor(face, character);
      for (let r = 0; r < glyph.rows.length; r += 1) {
        for (let c = 0; c < glyph.width; c += 1) {
          if (glyph.rows[r][c] === '#') set(cursor + c, y + glyph.dy + r, value);
        }
      }
      cursor += glyph.width + face.gap;
    }
    return total;
  }

  function invert(x, y, w, h) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    for (let py = Math.max(0, y0); py < Math.min(HEIGHT, y0 + h); py += 1) {
      for (let px = Math.max(0, x0); px < Math.min(WIDTH, x0 + w); px += 1) {
        data[py * WIDTH + px] ^= 1;
      }
    }
  }

  function toAscii({ on = '#', off = '.' } = {}) {
    const lines = [];
    for (let y = 0; y < HEIGHT; y += 1) {
      let line = '';
      for (let x = 0; x < WIDTH; x += 1) line += data[y * WIDTH + x] ? on : off;
      lines.push(line);
    }
    return lines.join('\n');
  }

  function countOn() {
    let count = 0;
    for (let i = 0; i < data.length; i += 1) count += data[i];
    return count;
  }

  return {
    width: WIDTH,
    height: HEIGHT,
    data,
    clear,
    set,
    get,
    rect,
    frame,
    line,
    sprite,
    text,
    measure,
    invert,
    toAscii,
    countOn,
  };
}
