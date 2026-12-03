import { fitNumber } from '../lcd.js';
import { createRng } from '../rng.js';

const COLS = 4;
const HIDE_MS = 800;
const SMALL = { font: '3x5' };
const DIRECTIONS = new Map([['2', [0, -1]], ['8', [0, 1]], ['4', [-1, 0]], ['6', [1, 0]]]);
const SYMBOLS = [
  ['..#..', '.###.', '#####', '.###.', '..#..'],
  ['.#.#.', '#####', '#####', '.###.', '..#..'],
  ['..#..', '#.#.#', '.###.', '#.#.#', '..#..'],
  ['.###.', '#...#', '#...#', '#...#', '.###.'],
  ['..#..', '.#.#.', '#...#', '#####', '.....'],
  ['#####', '#.#.#', '#####', '#.#.#', '#####'],
  ['...##', '...#.', '...#.', '.###.', '###..'],
  ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
];

export const meta = {
  id: 'pairs',
  title: 'Pary',
  options: [{ id: 'pairs', label: 'PARY', values: [6, 8], default: 6 }],
  scoreKey: (options) => `pairs-${options.pairs}`,
  repeatKeys: ['2', '4', '6', '8'],
  controls: ['2 4 6 8  wybór karty', '5  odkryj kartę', 'Znajdź wszystkie pary symboli'],
  english: {
    title: 'Pairs',
    options: { pairs: { label: 'PAIRS' } },
    controls: ['2 4 6 8  choose a card', '5  reveal a card', 'Find every matching pair'],
  },
  sounds: {
    move: [[700, 6]],
    flip: [[1200, 20]],
    match: [[1400, 35], [1800, 50]],
    miss: [[500, 35]],
    hide: [[700, 10]],
    win: [[1100, 70], [1500, 70], [2000, 160]],
  },
};

export function createGame(options = {}, { seed = 1 } = {}) {
  const pairCount = meta.options[0].values.includes(options?.pairs) ? options.pairs : 6;
  const rows = pairCount === 8 ? 4 : 3;
  const rng = createRng(seed);
  const deck = rng.shuffle(Array.from({ length: pairCount * 2 }, (_, i) => i % pairCount));
  const matched = new Array(deck.length).fill(false);
  const cursor = { x: 0, y: 0 };
  const events = [];
  let faceUp = [];
  let matchedPairs = 0;
  let attempts = 0;
  let hideIn = 0;
  let score = 0;
  let over = false;

  function input(key) {
    if (over) return;
    const direction = DIRECTIONS.get(key);
    if (direction) {
      cursor.x = (cursor.x + direction[0] + COLS) % COLS;
      cursor.y = (cursor.y + direction[1] + rows) % rows;
      events.push({ type: 'move' });
      return;
    }
    const index = cursor.y * COLS + cursor.x;
    if (key !== '5' || hideIn > 0 || matched[index] || faceUp.includes(index)) return;
    faceUp.push(index);
    events.push({ type: 'flip' });
    if (faceUp.length !== 2) return;
    attempts += 1;
    if (deck[faceUp[0]] === deck[faceUp[1]]) {
      for (const card of faceUp) matched[card] = true;
      faceUp = [];
      matchedPairs += 1;
      score += 100;
      events.push({ type: 'match' });
      if (matchedPairs === pairCount) {
        score += Math.max(0, 18 - attempts) * 10;
        over = true;
        events.push({ type: 'win' });
      }
    } else {
      hideIn = HIDE_MS;
      events.push({ type: 'miss' });
    }
  }

  function update(dtMs) {
    if (over || hideIn === 0 || !Number.isFinite(dtMs) || dtMs <= 0) return;
    hideIn = Math.max(0, hideIn - dtMs);
    if (hideIn === 0) {
      faceUp = [];
      events.push({ type: 'hide' });
    }
  }

  function render(lcd, language = 'pl') {
    lcd.clear();
    lcd.text(`S${fitNumber(lcd, score, 23)}`, 1, 1, SMALL);
    lcd.text(`${matchedPairs}/${pairCount}`, 42, 1, { ...SMALL, align: 'center' });
    lcd.text(`${language === 'en' ? 'T' : 'R'}${fitNumber(lcd, attempts, 23)}`, 83, 1, { ...SMALL, align: 'right' });
    lcd.line(0, 8, 83, 8);
    const height = rows === 4 ? 8 : 10;
    const gap = rows === 4 ? 1 : 2;
    for (let i = 0; i < deck.length; i += 1) {
      const x = 12 + i % COLS * 16;
      const y = 11 + Math.floor(i / COLS) * (height + gap);
      lcd.frame(x, y, 12, height);
      if (matched[i] || faceUp.includes(i)) lcd.sprite(SYMBOLS[deck[i]], x + 3, y + Math.floor((height - 5) / 2));
      else lcd.rect(x + 4, y + Math.floor(height / 2) - 1, 4, 2);
      if (i === cursor.y * COLS + cursor.x) lcd.frame(x - 1, y - 1, 14, height + 2);
    }
  }

  return {
    input,
    update,
    render,
    getScore: () => score,
    isOver: () => over,
    getState: () => ({
      score, over, won: over, pairs: pairCount, cols: COLS, rows, matchedPairs, attempts,
      cursor: { ...cursor }, deck: [...deck], matched: [...matched], faceUp: [...faceUp], hideIn,
    }),
    drainEvents: () => events.splice(0),
    describe: (language = 'pl') => language === 'en'
      ? `Matched ${matchedPairs} of ${pairCount} pairs. Attempts ${attempts}. Score ${score}.`
      : `Znaleziono ${matchedPairs} z ${pairCount} par. Próby ${attempts}. Wynik ${score}.`,
  };
}
