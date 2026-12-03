import { fitNumber } from '../lcd.js';

const COLS = 10;
const ROWS = 7;
const CELL = 5;
const FIELD_X = 17;
const FIELD_Y = 12;
const CLEAR_MS = 600;
const SMALL = { font: '3x5' };
const DIRECTIONS = new Map([['2', [0, -1]], ['8', [0, 1]], ['4', [-1, 0]], ['6', [1, 0]]]);
const PLAYER = ['.###.', '.#.#.', '.###.', '..#..', '.#.#.'];
const LEVELS = [
  ['##########', '#        #', '# @ $ .  #', '#        #', '#        #', '#        #', '##########'],
  ['##########', '#   ..   #', '#   $$   #', '#   @    #', '#        #', '#        #', '##########'],
  ['##########', '#        #', '# .# .   #', '# $  $   #', '# @ #    #', '#        #', '##########'],
  ['##########', '# . . .  #', '# $ $ $  #', '#  # #   #', '#   @    #', '#        #', '##########'],
  ['##########', '#        #', '#   #    #', '# @$$ .. #', '#        #', '#        #', '##########'],
].map((art) => {
  if (art.length !== ROWS || art.some((row) => row.length !== COLS)) throw new Error('Sokoban levels must be 10x7');
  const walls = new Array(COLS * ROWS).fill(false);
  const goals = [];
  const boxes = [];
  const players = [];
  art.forEach((row, y) => [...row].forEach((cell, x) => {
    if (cell === '#') walls[y * COLS + x] = true;
    else if (cell === '.') goals.push({ x, y });
    else if (cell === '$') boxes.push({ x, y });
    else if (cell === '@') players.push({ x, y });
    else if (cell !== ' ') throw new Error(`Unknown Sokoban cell: ${cell}`);
  }));
  if (players.length !== 1 || boxes.length === 0 || boxes.length !== goals.length) {
    throw new Error('Sokoban levels need one player and one goal per box');
  }
  return { walls, goals, boxes, player: players[0] };
});

export const meta = {
  id: 'sokoban',
  title: 'Sokoban',
  options: [{ id: 'level', label: 'POZIOM', values: [1, 2, 3, 4, 5], default: 1 }],
  scoreKey: () => 'sokoban',
  repeatKeys: ['2', '4', '6', '8'],
  controls: ['2 4 6 8  ruch / pchnij skrzynię', '*  cofnij ruch (do 64 ruchów)', 'Ustaw wszystkie skrzynie na celach'],
  english: {
    title: 'Sokoban',
    options: { level: { label: 'LEVEL' } },
    controls: ['2 4 6 8  move / push a box', '*  undo (up to 64 moves)', 'Push every box onto a goal'],
  },
  sounds: {
    move: [[700, 6]],
    push: [[500, 20]],
    undo: [[900, 15]],
    clear: [[1200, 40], [1600, 60]],
    level: [[1400, 30]],
    win: [[1100, 70], [1500, 70], [2000, 160]],
  },
};

export function createGame(options = {}) {
  let level = meta.options[0].values.includes(options?.level) ? options.level : 1;
  let player;
  let boxes;
  let moves = 0;
  let pushes = 0;
  let score = 0;
  let clearIn = 0;
  let over = false;
  const history = [];
  const events = [];
  const layout = () => LEVELS[level - 1];
  const same = (a, b) => a.x === b.x && a.y === b.y;
  const isWall = (x, y) => x < 0 || x >= COLS || y < 0 || y >= ROWS || layout().walls[y * COLS + x];
  const placed = () => boxes.filter((box) => layout().goals.some((goal) => same(box, goal))).length;

  function loadLevel() {
    player = { ...layout().player };
    boxes = layout().boxes.map((box) => ({ ...box }));
    moves = 0;
    pushes = 0;
    history.length = 0;
  }

  function input(key) {
    if (over || clearIn > 0) return;
    if (key === '*') {
      const previous = history.pop();
      if (previous) {
        ({ player, boxes, moves, pushes } = previous);
        events.push({ type: 'undo' });
      }
      return;
    }
    const direction = DIRECTIONS.get(key);
    if (!direction) return;
    const next = { x: player.x + direction[0], y: player.y + direction[1] };
    if (isWall(next.x, next.y)) return;
    const box = boxes.find((candidate) => same(candidate, next));
    const destination = { x: next.x + direction[0], y: next.y + direction[1] };
    if (box && (isWall(destination.x, destination.y) || boxes.some((candidate) => same(candidate, destination)))) return;
    history.push({ player: { ...player }, boxes: boxes.map((candidate) => ({ ...candidate })), moves, pushes });
    if (history.length > 64) history.shift();
    player = next;
    moves += 1;
    if (box) {
      Object.assign(box, destination);
      pushes += 1;
    }
    events.push({ type: box ? 'push' : 'move' });
    if (placed() === boxes.length) {
      score += 100 + Math.max(0, 50 - moves);
      if (level === LEVELS.length) {
        over = true;
        events.push({ type: 'win' });
      } else {
        clearIn = CLEAR_MS;
        events.push({ type: 'clear' });
      }
    }
  }

  function update(dtMs) {
    if (over || clearIn === 0 || !Number.isFinite(dtMs) || dtMs <= 0) return;
    clearIn = Math.max(0, clearIn - dtMs);
    if (clearIn === 0) {
      level += 1;
      loadLevel();
      events.push({ type: 'level', level });
    }
  }

  function render(lcd, language = 'pl') {
    lcd.clear();
    lcd.text(`${language === 'en' ? 'L' : 'E'}${level}`, 1, 1, SMALL);
    const status = clearIn > 0 ? (language === 'en' ? 'SOLVED' : 'ETAP OK') : `${language === 'en' ? 'M' : 'R'}${fitNumber(lcd, moves, 19)}`;
    lcd.text(status, 42, 1, { ...SMALL, align: 'center' });
    lcd.text(`S${fitNumber(lcd, score, 19)}`, 83, 1, { ...SMALL, align: 'right' });
    lcd.line(0, 8, 83, 8);
    for (let i = 0; i < layout().walls.length; i += 1) {
      if (layout().walls[i]) lcd.rect(FIELD_X + i % COLS * CELL, FIELD_Y + Math.floor(i / COLS) * CELL, CELL, CELL);
    }
    for (const goal of layout().goals) {
      const x = FIELD_X + goal.x * CELL;
      const y = FIELD_Y + goal.y * CELL;
      lcd.line(x + 1, y + 2, x + 3, y + 2);
      lcd.line(x + 2, y + 1, x + 2, y + 3);
    }
    for (const box of boxes) {
      const x = FIELD_X + box.x * CELL;
      const y = FIELD_Y + box.y * CELL;
      lcd.frame(x, y, CELL, CELL);
      if (layout().goals.some((goal) => same(box, goal))) lcd.rect(x + 1, y + 1, 3, 3);
      else lcd.set(x + 2, y + 2);
    }
    lcd.sprite(PLAYER, FIELD_X + player.x * CELL, FIELD_Y + player.y * CELL);
  }

  loadLevel();
  return {
    input,
    update,
    render,
    getScore: () => score,
    isOver: () => over,
    getState: () => ({
      score, over, won: over, level, moves, pushes, placed: placed(), clearIn, cols: COLS, rows: ROWS,
      player: { ...player }, boxes: boxes.map((box) => ({ ...box })),
      goals: layout().goals.map((goal) => ({ ...goal })), walls: [...layout().walls], canUndo: !over && clearIn === 0 && history.length > 0,
    }),
    drainEvents: () => events.splice(0),
    describe: (language = 'pl') => language === 'en'
      ? `Level ${level}. Moves ${moves}. Boxes on goals ${placed()} of ${boxes.length}. Score ${score}.`
      : `Etap ${level}. Ruchy ${moves}. Skrzynie na celach ${placed()} z ${boxes.length}. Wynik ${score}.`,
  };
}
