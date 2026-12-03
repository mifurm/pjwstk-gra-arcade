import { fitNumber } from '../lcd.js';
import { createRng } from '../rng.js';

const COLS = 8;
const ROWS = 5;
const CELL = 7;
const FIELD_X = 14;
const FIELD_Y = 12;
const SMALL = { font: '3x5' };
const DIRECTIONS = new Map([['2', [0, -1]], ['8', [0, 1]], ['4', [-1, 0]], ['6', [1, 0]]]);
const MINE = ['..#..', '.###.', '#####', '.###.', '..#..'];
const FLAG = ['###', '##.', '#..', '#..', '###'];

export const meta = {
  id: 'minesweeper',
  title: 'Saper',
  options: [{ id: 'mines', label: 'MINY', values: [5, 8, 10], default: 5 }],
  scoreKey: (options) => `minesweeper-${options.mines}`,
  repeatKeys: ['2', '4', '6', '8'],
  controls: ['2 4 6 8  wybór pola', '5  odkryj / otwórz sąsiadów', '*  postaw / zdejmij flagę', 'Pierwsze pole i sąsiedzi są bezpieczni'],
  english: {
    title: 'Minesweeper',
    options: { mines: { label: 'MINES' } },
    controls: ['2 4 6 8  choose a cell', '5  reveal / open neighbours', '*  place / remove a flag', 'The first cell and its neighbours are safe'],
  },
  sounds: {
    move: [[700, 6]],
    reveal: [[1100, 12]],
    flag: [[1500, 18]],
    win: [[1100, 70], [1500, 70], [2000, 160]],
    over: [[300, 90], [200, 100], [100, 250]],
  },
};

export function createGame(options = {}, { seed = 1 } = {}) {
  const mines = meta.options[0].values.includes(options?.mines) ? options.mines : 5;
  const rng = createRng(seed);
  const board = Array.from({ length: COLS * ROWS }, () => ({ mine: false, adjacent: 0, revealed: false, flagged: false }));
  const cursor = { x: 0, y: 0 };
  const events = [];
  let started = false;
  let revealed = 0;
  let score = 0;
  let over = false;
  let won = false;
  const flags = () => board.filter((cell) => cell.flagged).length;

  function neighbours(index) {
    const x = index % COLS;
    const y = Math.floor(index / COLS);
    const cells = [];
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if ((dx || dy) && x + dx >= 0 && x + dx < COLS && y + dy >= 0 && y + dy < ROWS) {
          cells.push((y + dy) * COLS + x + dx);
        }
      }
    }
    return cells;
  }

  function placeMines(first) {
    const safe = new Set([first, ...neighbours(first)]);
    const candidates = board.map((_, index) => index).filter((index) => !safe.has(index));
    for (const index of rng.shuffle(candidates).slice(0, mines)) board[index].mine = true;
    for (let i = 0; i < board.length; i += 1) {
      board[i].adjacent = neighbours(i).filter((index) => board[index].mine).length;
    }
    started = true;
  }

  function revealCells(indices) {
    // A chord with incorrect flags must lose even if a safe neighbour would complete the board first.
    const hit = indices.find((index) => board[index].mine && !board[index].flagged && !board[index].revealed);
    if (hit !== undefined) {
      board[hit].revealed = true;
      over = true;
      events.push({ type: 'over' });
      return;
    }
    const queue = [...indices];
    while (queue.length > 0) {
      const index = queue.pop();
      const cell = board[index];
      if (cell.revealed || cell.flagged) continue;
      cell.revealed = true;
      revealed += 1;
      score += 5;
      if (cell.adjacent === 0) queue.push(...neighbours(index));
    }
    events.push({ type: 'reveal' });
    if (revealed === board.length - mines) {
      over = true;
      won = true;
      score += 100;
      for (const cell of board) if (cell.mine) cell.flagged = true;
      events.push({ type: 'win' });
    }
  }

  function input(key) {
    if (over) return;
    const direction = DIRECTIONS.get(key);
    if (direction) {
      cursor.x = (cursor.x + direction[0] + COLS) % COLS;
      cursor.y = (cursor.y + direction[1] + ROWS) % ROWS;
      events.push({ type: 'move' });
      return;
    }
    const index = cursor.y * COLS + cursor.x;
    const cell = board[index];
    if (key === '*' && !cell.revealed) {
      cell.flagged = !cell.flagged;
      events.push({ type: 'flag' });
    } else if (key === '5' && !cell.flagged) {
      if (!started) placeMines(index);
      if (!cell.revealed) revealCells([index]);
      else {
        const nearby = neighbours(index);
        if (nearby.filter((i) => board[i].flagged).length === cell.adjacent) {
          revealCells(nearby.filter((i) => !board[i].flagged));
        }
      }
    }
  }

  function render(lcd, language = 'pl') {
    lcd.clear();
    lcd.text(`M${mines - flags()}`, 1, 1, SMALL);
    lcd.text(`${language === 'en' ? 'RV' : 'OD'}${revealed}`, 42, 1, { ...SMALL, align: 'center' });
    lcd.text(`S${fitNumber(lcd, score, 23)}`, 83, 1, { ...SMALL, align: 'right' });
    lcd.line(0, 8, 83, 8);
    for (let i = 0; i < board.length; i += 1) {
      const x = FIELD_X + i % COLS * CELL;
      const y = FIELD_Y + Math.floor(i / COLS) * CELL;
      const cell = board[i];
      lcd.frame(x, y, CELL, CELL);
      if (cell.mine && over && !won) lcd.sprite(MINE, x + 1, y + 1);
      else if (cell.flagged) lcd.sprite(FLAG, x + 2, y + 1);
      else if (!cell.revealed) lcd.rect(x + 2, y + 2, 3, 3);
      else if (cell.adjacent > 0) lcd.text(cell.adjacent, x + 2, y + 1, SMALL);
      if (i === cursor.y * COLS + cursor.x) lcd.invert(x, y, CELL, CELL);
    }
  }

  return {
    input,
    update() {},
    render,
    getScore: () => score,
    isOver: () => over,
    getState: () => ({
      score, over, won, started, mines, flags: flags(), revealed, cols: COLS, rows: ROWS,
      cursor: { ...cursor }, board: board.map((cell) => ({ ...cell })),
    }),
    drainEvents: () => events.splice(0),
    describe: (language = 'pl') => language === 'en'
      ? `Revealed ${revealed} of ${board.length - mines} cells. Flags ${flags()}. Score ${score}.`
      : `Odkryto ${revealed} z ${board.length - mines} pól. Flagi ${flags()}. Wynik ${score}.`,
  };
}
