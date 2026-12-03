import { createRng } from '../rng.js';

const COLS = 28;
const ROWS = 12;
const CELL = 3;
const FIELD_Y = 12;
const START_HEAD = { x: 12, y: 6 };
const START_LENGTH = 4;
const TICK_MS = [240, 210, 185, 160, 140, 120, 105, 90, 75];
const FOOD_POINTS = 7;
const BONUS_EVERY = 5;
const BONUS_STEPS = 28;
const BONUS_WARNING_STEPS = 8;
const QUEUE_SIZE = 2;
const FOOD_BLINK_MS = 300;
const BONUS_BLINK_MS = 200;
const BONUS_WARNING_BLINK_MS = 100;

const DIRECTIONS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};
const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
const KEY_DIRECTION = new Map([
  ['2', 'up'],
  ['8', 'down'],
  ['4', 'left'],
  ['6', 'right'],
]);

// Mazes 1-5 as 28x12 ASCII art: '#' wall, '.' free. Maze 0 has no art: no walls, the edges wrap around.
// Every maze keeps row 6, columns 9..20 free (the start corridor), at least 70% of the 26x10 interior free,
// all free cells connected and no dead-end cells. Difficulty rises: box, two bars, bunker with two doors,
// S-shaped walls with dead-end lanes, three chambers with 1-cell doors and C-shaped pockets.
const MAZE_ART = [
  null,
  [
    '############################',
    '#..........................#',
    '#..........................#',
    '#..........................#',
    '#..........................#',
    '#..........................#',
    '#..........................#',
    '#..........................#',
    '#..........................#',
    '#..........................#',
    '#..........................#',
    '############################',
  ],
  [
    '############################',
    '#..........................#',
    '#..........................#',
    '#.......############.......#',
    '#..........................#',
    '#..........................#',
    '#..........................#',
    '#..........................#',
    '#.......############.......#',
    '#..........................#',
    '#..........................#',
    '############################',
  ],
  [
    '############################',
    '#..........................#',
    '#..........................#',
    '#......##############......#',
    '#......#............#......#',
    '#......#............#......#',
    '#..........................#',
    '#......#............#......#',
    '#......##############......#',
    '#..........................#',
    '#..........................#',
    '############################',
  ],
  [
    '############################',
    '#..........................#',
    '#..........................#',
    '######################.....#',
    '#....................#.....#',
    '#....................#.....#',
    '#.....#....................#',
    '#.....#....................#',
    '#.....######################',
    '#..........................#',
    '#..........................#',
    '############################',
  ],
  [
    '############################',
    '#.......#..........#.......#',
    '#.......#..........#.......#',
    '#..####.#.########.#.####..#',
    '#..#..#.#.#......#.#.#..#..#',
    '#..#....#..........#....#..#',
    '#..#....................#..#',
    '#..#..#.#.#......#.#.#..#..#',
    '#..####.#.########.#.####..#',
    '#.......#..........#.......#',
    '#.......#..........#.......#',
    '############################',
  ],
];

const WALLS = MAZE_ART.map((art) => {
  if (art === null) return new Uint8Array(COLS * ROWS);
  if (art.length !== ROWS || art.some((row) => row.length !== COLS)) throw new Error('Snake maze art must be 28x12');
  return Uint8Array.from(art.join(''), (character) => (character === '#' ? 1 : 0));
});

// Food: a plus whose core blinks. Bonus: a bigger diamond ring (6x6 px = 2x2 cells) with a blinking core.
const FOOD_SPRITES = [
  ['.#.', '###', '.#.'],
  ['.#.', '#.#', '.#.'],
];
const BONUS_SPRITES = [
  ['..##..', '.#..#.', '#.##.#', '#.##.#', '.#..#.', '..##..'],
  ['..##..', '.#..#.', '#....#', '#....#', '.#..#.', '..##..'],
];
const HEAD_SPRITE = ['###', '#o#', '###'];
const DEAD_HEAD_SPRITE = ['#.#', '.#.', '#.#'];

export const meta = {
  id: 'snake',
  title: 'Wąż',
  options: [
    { id: 'level', label: 'POZIOM', values: [1, 2, 3, 4, 5, 6, 7, 8, 9], default: 1 },
    {
      id: 'maze',
      label: 'LABIRYNT',
      values: [0, 1, 2, 3, 4, 5],
      default: 0,
      format: (value) => (value === 0 ? 'BRAK' : String(value)),
    },
  ],
  scoreKey: () => 'snake',
  repeatKeys: [],
  controls: ['2 4 6 8  kierunek', 'Zjadaj, unikaj ścian i siebie', 'Po 5 zjedzonych: bonus na czas'],
  english: {
    title: 'Snake',
    options: {
      level: { label: 'LEVEL' },
      maze: { label: 'MAZE', format: (value) => (value === 0 ? 'NONE' : String(value)) },
    },
    controls: ['2 4 6 8  direction', 'Eat food; avoid walls and yourself', 'After 5 foods: a timed bonus'],
  },
  sounds: {
    eat: [[1400, 35]],
    'bonus-spawn': [[1175, 45], [1568, 45], [1976, 70]],
    'bonus-eat': [[1319, 45], [1568, 45], [2093, 45], [2637, 110]],
    'bonus-expire': [[880, 70], [659, 70], [440, 120]],
    crash: [[392, 90], [294, 90], [220, 90], [147, 280]],
    win: [[1047, 70], [1319, 70], [1568, 70], [2093, 140], [0, 50], [1568, 70], [2093, 240]],
  },
};

function optionValue(value, min, max, fallback) {
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max ? number : fallback;
}

export function createGame(options = {}, { seed = 1 } = {}) {
  const chosen = options ?? {};
  const level = optionValue(chosen.level, 1, 9, 1);
  const maze = optionValue(chosen.maze, 0, 5, 0);
  const walls = WALLS[maze];
  const wrap = maze === 0;
  const stepMs = TICK_MS[level - 1];
  const rng = createRng(seed);

  const events = [];
  const occupied = new Uint8Array(COLS * ROWS);
  const snake = [];
  const queue = [];
  let direction = 'right';
  let food = null;
  let bonus = null;
  let score = 0;
  let eaten = 0;
  let over = false;
  let won = false;
  let accumulator = 0;
  let clock = 0;

  const cellIndex = (x, y) => y * COLS + x;
  const onBonus = (x, y) => bonus !== null && x >= bonus.x && x <= bonus.x + 1 && y >= bonus.y && y <= bonus.y + 1;

  function freeCells() {
    const cells = [];
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const index = cellIndex(x, y);
        if (!walls[index] && !occupied[index] && !onBonus(x, y)) cells.push(index);
      }
    }
    return cells;
  }

  // Returns false when there is no room left for food, i.e. the snake fills the whole maze.
  // A bonus that sits on the very last free cells makes way for the food.
  function placeFood() {
    let cells = freeCells();
    if (cells.length === 0 && bonus !== null) {
      bonus = null;
      cells = freeCells();
    }
    if (cells.length === 0) {
      food = null;
      return false;
    }
    const index = cells[rng.int(cells.length)];
    food = { x: index % COLS, y: Math.floor(index / COLS) };
    return true;
  }

  // A bonus due while another one is still active replaces it; with no free 2x2 spot nothing appears.
  function spawnBonus() {
    const free = (x, y) => {
      const index = cellIndex(x, y);
      return !walls[index] && !occupied[index] && !(food !== null && food.x === x && food.y === y);
    };
    const spots = [];
    for (let y = 0; y < ROWS - 1; y += 1) {
      for (let x = 0; x < COLS - 1; x += 1) {
        if (free(x, y) && free(x + 1, y) && free(x, y + 1) && free(x + 1, y + 1)) spots.push({ x, y });
      }
    }
    if (spots.length === 0) return;
    const spot = spots[rng.int(spots.length)];
    bonus = { x: spot.x, y: spot.y, remaining: BONUS_STEPS };
    events.push({ type: 'bonus-spawn' });
  }

  function crash(cause) {
    over = true;
    events.push({ type: 'crash', cause });
  }

  function step() {
    if (queue.length > 0) direction = queue.shift();
    const delta = DIRECTIONS[direction];
    const head = snake[0];
    let x = head.x + delta.x;
    let y = head.y + delta.y;
    if (wrap) {
      x = (x + COLS) % COLS;
      y = (y + ROWS) % ROWS;
    }
    if (x < 0 || x >= COLS || y < 0 || y >= ROWS || walls[cellIndex(x, y)]) {
      crash('wall');
      return;
    }

    const cell = cellIndex(x, y);
    const eating = food !== null && food.x === x && food.y === y;
    const tail = snake[snake.length - 1];
    const tailCell = cellIndex(tail.x, tail.y);
    // The tail cell is vacated by this very step, so it may be entered unless the snake grows.
    if (occupied[cell] && (eating || cell !== tailCell)) {
      crash('self');
      return;
    }

    if (!eating) {
      snake.pop();
      occupied[tailCell] = 0;
    }
    snake.unshift({ x, y });
    occupied[cell] = 1;

    if (bonus !== null) {
      if (onBonus(x, y)) {
        const points = level * (10 + 3 * bonus.remaining);
        score += points;
        bonus = null;
        events.push({ type: 'bonus-eat', points });
      } else {
        bonus.remaining -= 1;
        if (bonus.remaining === 0) {
          bonus = null;
          events.push({ type: 'bonus-expire' });
        }
      }
    }

    if (eating) {
      const points = FOOD_POINTS * level;
      eaten += 1;
      score += points;
      events.push({ type: 'eat', points });
      if (!placeFood()) {
        won = true;
        over = true;
        events.push({ type: 'win' });
        return;
      }
      if (eaten % BONUS_EVERY === 0) spawnBonus();
    }
  }

  function update(dtMs) {
    if (over || !Number.isFinite(dtMs) || dtMs <= 0) return;
    clock += dtMs;
    accumulator += dtMs;
    while (accumulator >= stepMs && !over) {
      accumulator -= stepMs;
      step();
    }
  }

  function input(key) {
    const wanted = KEY_DIRECTION.get(String(key));
    if (over || wanted === undefined) return;
    const last = queue.length > 0 ? queue[queue.length - 1] : direction;
    if (wanted === last || wanted === OPPOSITE[last] || queue.length >= QUEUE_SIZE) return;
    queue.push(wanted);
  }

  // Food or bonus within two cells straight ahead of the head: the head opens its mouth.
  function mouthOpen() {
    const delta = DIRECTIONS[queue.length > 0 ? queue[0] : direction];
    for (let distance = 1; distance <= 2; distance += 1) {
      let x = snake[0].x + delta.x * distance;
      let y = snake[0].y + delta.y * distance;
      if (wrap) {
        x = (x + COLS) % COLS;
        y = (y + ROWS) % ROWS;
      }
      if (x < 0 || x >= COLS || y < 0 || y >= ROWS || walls[cellIndex(x, y)]) return false;
      if ((food !== null && food.x === x && food.y === y) || onBonus(x, y)) return true;
    }
    return false;
  }

  const blink = (period) => Math.floor(clock / period) % 2;

  function drawHud(lcd) {
    lcd.text(String(score), 1, 2);
    lcd.text(`L${level}`, 83, 2, { align: 'right' });
    lcd.rect(0, 11, 84, 1);
    if (bonus !== null) {
      lcd.frame(35, 2, 32, 7);
      lcd.rect(37, 4, bonus.remaining, 3);
    }
  }

  function drawWalls(lcd) {
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (walls[cellIndex(x, y)]) lcd.rect(x * CELL, FIELD_Y + y * CELL, CELL, CELL);
      }
    }
  }

  // Every cell holds a 2x2 segment in its bottom-right corner; the free column/row on its left/top is lit
  // when the neighbouring cell along the body lies that way, which turns the segments into one 2 px line.
  // (The gap above row 0 keeps a snake on the top edge from merging with the HUD separator.)
  function drawSnake(lcd) {
    for (let i = snake.length - 1; i > 0; i -= 1) {
      lcd.rect(snake[i].x * CELL + 1, FIELD_Y + snake[i].y * CELL + 1, 2, 2);
    }
    for (let i = 0; i < snake.length - 1; i += 1) {
      const a = snake[i];
      const b = snake[i + 1];
      if (a.y === b.y) {
        const right = (a.x + 1) % COLS === b.x ? b : a;
        lcd.rect(right.x * CELL, FIELD_Y + right.y * CELL + 1, 1, 2);
      } else {
        const lower = (a.y + 1) % ROWS === b.y ? b : a;
        lcd.rect(lower.x * CELL + 1, FIELD_Y + lower.y * CELL, 2, 1);
      }
    }
    const x = snake[0].x * CELL;
    const y = FIELD_Y + snake[0].y * CELL;
    if (over && !won) {
      lcd.rect(x, y, CELL, CELL, 0);
      lcd.sprite(DEAD_HEAD_SPRITE, x, y);
      return;
    }
    lcd.sprite(HEAD_SPRITE, x, y);
    if (!over && mouthOpen()) {
      const delta = DIRECTIONS[queue.length > 0 ? queue[0] : direction];
      lcd.set(x + 1 + delta.x, y + 1 + delta.y, 0);
    }
  }

  function render(lcd) {
    lcd.clear();
    drawHud(lcd);
    drawWalls(lcd);
    if (food !== null) lcd.sprite(FOOD_SPRITES[blink(FOOD_BLINK_MS)], food.x * CELL, FIELD_Y + food.y * CELL);
    if (bonus !== null) {
      const fading = bonus.remaining <= BONUS_WARNING_STEPS && blink(BONUS_WARNING_BLINK_MS) === 1;
      if (!fading) lcd.sprite(BONUS_SPRITES[blink(BONUS_BLINK_MS)], bonus.x * CELL, FIELD_Y + bonus.y * CELL);
    }
    drawSnake(lcd);
  }

  function getState() {
    return {
      score,
      over,
      won,
      level,
      maze,
      cols: COLS,
      rows: ROWS,
      snake: snake.map(({ x, y }) => ({ x, y })),
      direction,
      food: food === null ? null : { x: food.x, y: food.y },
      bonus: bonus === null ? null : { x: bonus.x, y: bonus.y, remaining: bonus.remaining },
      eaten,
    };
  }

  for (let i = 0; i < START_LENGTH; i += 1) {
    snake.push({ x: START_HEAD.x - i, y: START_HEAD.y });
    occupied[cellIndex(START_HEAD.x - i, START_HEAD.y)] = 1;
  }
  placeFood();

  return {
    update,
    input,
    render,
    getScore: () => score,
    isOver: () => over,
    getState,
    drainEvents: () => events.splice(0, events.length),
    describe: (language = 'pl') => language === 'en'
      ? `Score ${score}. Level ${level}.`
      : `Wynik ${score}. Poziom ${level}.`,
  };
}
