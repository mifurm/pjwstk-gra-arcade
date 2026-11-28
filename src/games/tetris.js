import { createRng } from '../rng.js';

export const meta = {
  id: 'tetris',
  title: 'Tetris',
  options: [{ id: 'level', label: 'POZIOM', values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], default: 0 }],
  scoreKey: () => 'tetris',
  repeatKeys: ['4', '6', '8'],
  controls: [
    '4 6  w lewo / w prawo',
    '2 3  obrót w prawo',
    '1  obrót w lewo',
    '8  szybkie opadanie',
    '5  twardy zrzut',
  ],
  sounds: {
    move: [[900, 6]],
    rotate: [[1300, 9]],
    lock: [[240, 26]],
    drop: [[640, 9], [340, 14]],
    clear: [[880, 45], [1175, 45], [1480, 45], [1760, 90]],
    level: [[1320, 55], [0, 12], [1320, 55], [1760, 120]],
    over: [[330, 130], [262, 130], [196, 130], [131, 340]],
  },
};

const COLS = 10;
const ROWS = 20;
const TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

const GRAVITY_MS = [800, 720, 640, 560, 480, 400, 320, 240, 160, 100];
const GRAVITY_MS_LEVELS_10_12 = 80;
const GRAVITY_MS_LEVELS_13_UP = 60;
const LOCK_DELAY_MS = 500;
const MAX_LOCK_RESETS = 15;
const CLEAR_PHASE_MS = 80;
const CLEAR_PHASES = 4;
const CLEAR_MS = CLEAR_PHASE_MS * CLEAR_PHASES;
const LINE_POINTS = [0, 40, 100, 300, 1200];
const SOFT_DROP_POINTS = 1;
const HARD_DROP_POINTS = 2;
// One hidden row above the field: pieces spawn into it and may never climb higher.
const TOP_ROW = -1;

function gravityMs(level) {
  if (level < GRAVITY_MS.length) return GRAVITY_MS[level];
  return level <= 12 ? GRAVITY_MS_LEVELS_10_12 : GRAVITY_MS_LEVELS_13_UP;
}

// Spawn orientation of every piece inside its square bounding box (SRS); the other three
// orientations are the same cells rotated clockwise inside that box.
const SPAWN_SHAPES = {
  I: { size: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]] },
  O: { size: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  T: { size: 3, cells: [[1, 0], [0, 1], [1, 1], [2, 1]] },
  S: { size: 3, cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  Z: { size: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
  J: { size: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  L: { size: 3, cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
};

const SHAPES = Object.fromEntries(
  Object.entries(SPAWN_SHAPES).map(([type, { size, cells }]) => {
    const states = [cells];
    for (let turn = 1; turn < 4; turn += 1) {
      states.push(states[turn - 1].map(([x, y]) => [size - 1 - y, x]));
    }
    return [type, states];
  }),
);

// SRS wall kicks exactly as published (keys 'from>to', offsets [dx, dy] with y pointing UP);
// the game flips dy because board rows grow downwards.
const KICKS_JLSTZ = {
  '0>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '1>0': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '1>2': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '2>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '2>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '3>2': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '3>0': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '0>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
};

const KICKS_I = {
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '1>0': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  '2>1': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '3>2': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '0>3': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};

function cellsOf(type, rotation, x, y) {
  return SHAPES[type][rotation].map(([dx, dy]) => ({ x: x + dx, y: y + dy }));
}

function sanitizeLevel(value) {
  const level = Math.trunc(Number(value));
  return Number.isFinite(level) && level > 0 ? level : 0;
}

export function createGame(options = {}, { seed = 1 } = {}) {
  const startLevel = sanitizeLevel(options?.level);
  const rng = createRng(seed);
  const board = Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
  const queue = [];
  let piece = null;
  let score = 0;
  let lines = 0;
  let level = startLevel;
  let over = false;
  let events = [];

  let fallTimer = 0;
  let lockTimer = 0;
  let lockResets = 0;
  let lowestRow = 0;
  let grounded = false;
  let clearTimer = 0;
  let clearRows = [];

  const emit = (type, extra = {}) => events.push({ type, ...extra });

  function fits(type, rotation, x, y) {
    for (const [dx, dy] of SHAPES[type][rotation]) {
      const cx = x + dx;
      const cy = y + dy;
      if (cx < 0 || cx >= COLS || cy < TOP_ROW || cy >= ROWS) return false;
      if (cy >= 0 && board[cy][cx] !== 0) return false;
    }
    return true;
  }

  const canFall = () => fits(piece.type, piece.rotation, piece.x, piece.y + 1);
  const bottomOf = () => piece.y + Math.max(...SHAPES[piece.type][piece.rotation].map(([, dy]) => dy));

  // Called after the piece moved, turned or fell. Reaching a lower row than ever before starts a
  // fresh lock delay; a move or turn made while resting restarts it, at most MAX_LOCK_RESETS times
  // per piece (so lifting the piece with kicks cannot stall forever either).
  function settle(wasGrounded) {
    const bottom = bottomOf();
    if (bottom > lowestRow) {
      lowestRow = bottom;
      lockTimer = 0;
    } else if (wasGrounded && lockResets < MAX_LOCK_RESETS) {
      lockResets += 1;
      lockTimer = 0;
    }
    grounded = !canFall();
  }

  function finish() {
    over = true;
    piece = null;
    clearRows = [];
    emit('over');
  }

  function spawn() {
    while (queue.length < 2) queue.push(...rng.shuffle(TYPES));
    const type = queue.shift();
    const x = Math.floor((COLS - SPAWN_SHAPES[type].size) / 2);
    if (!fits(type, 0, x, TOP_ROW)) {
      finish();
      return;
    }
    piece = { type, rotation: 0, x, y: TOP_ROW };
    // The spawn row is hidden above the field: step into view straight away when there is room.
    if (canFall()) piece.y += 1;
    fallTimer = 0;
    lockTimer = 0;
    lockResets = 0;
    lowestRow = bottomOf();
    grounded = !canFall();
  }

  function fullRows() {
    const rows = [];
    for (let y = 0; y < ROWS; y += 1) {
      if (board[y].every((cell) => cell !== 0)) rows.push(y);
    }
    return rows;
  }

  function startClear(rows) {
    score += LINE_POINTS[rows.length] * (level + 1);
    lines += rows.length;
    emit('clear', { lines: rows.length });
    const reached = Math.max(startLevel, Math.floor(lines / 10));
    if (reached > level) {
      level = reached;
      emit('level', { level });
    }
    clearRows = rows;
    clearTimer = 0;
  }

  function finishClear() {
    const kept = board.filter((_, y) => !clearRows.includes(y));
    const emptied = Array.from({ length: clearRows.length }, () => new Array(COLS).fill(0));
    board.splice(0, ROWS, ...emptied, ...kept);
    clearRows = [];
    clearTimer = 0;
    spawn();
  }

  function lock() {
    const id = TYPES.indexOf(piece.type) + 1;
    let lockedOut = false;
    for (const cell of cellsOf(piece.type, piece.rotation, piece.x, piece.y)) {
      if (cell.y < 0) lockedOut = true;
      else board[cell.y][cell.x] = id;
    }
    piece = null;
    emit('lock');
    if (lockedOut) {
      finish();
      return;
    }
    const rows = fullRows();
    if (rows.length > 0) startClear(rows);
    else spawn();
  }

  function shift(dx) {
    if (!fits(piece.type, piece.rotation, piece.x + dx, piece.y)) return;
    const wasGrounded = grounded;
    piece.x += dx;
    settle(wasGrounded);
    emit('move', { dx, dy: 0 });
  }

  function turn(direction) {
    if (piece.type === 'O') return;
    const from = piece.rotation;
    const to = (from + direction + 4) % 4;
    const kicks = (piece.type === 'I' ? KICKS_I : KICKS_JLSTZ)[`${from}>${to}`];
    for (const [dx, dy] of kicks) {
      const x = piece.x + dx;
      const y = piece.y - dy;
      if (!fits(piece.type, to, x, y)) continue;
      const wasGrounded = grounded;
      piece.rotation = to;
      piece.x = x;
      piece.y = y;
      settle(wasGrounded);
      emit('rotate', { direction });
      return;
    }
  }

  function softDrop() {
    if (!canFall()) return;
    piece.y += 1;
    fallTimer = 0;
    score += SOFT_DROP_POINTS;
    settle(false);
    emit('move', { dx: 0, dy: 1 });
  }

  function hardDrop() {
    let rows = 0;
    while (canFall()) {
      piece.y += 1;
      rows += 1;
    }
    score += HARD_DROP_POINTS * rows;
    emit('drop', { rows });
    lock();
  }

  function gravityStep() {
    fallTimer = 0;
    if (!canFall()) return;
    piece.y += 1;
    settle(false);
  }

  // Time is cut into slices that end at the next timer event (gravity step, lock delay, end of the
  // clear animation), so the outcome never depends on how the caller splits dt into frames.
  function update(dtMs) {
    if (over || !Number.isFinite(dtMs) || dtMs <= 0) return;
    let remaining = dtMs;
    while (remaining > 0 && !over) {
      if (clearRows.length > 0) {
        const left = CLEAR_MS - clearTimer;
        if (remaining < left) {
          clearTimer += remaining;
          return;
        }
        remaining -= left;
        finishClear();
        continue;
      }
      const untilFall = gravityMs(level) - fallTimer;
      const untilLock = grounded ? LOCK_DELAY_MS - lockTimer : Infinity;
      const untilEvent = Math.max(0, Math.min(untilFall, untilLock));
      if (remaining < untilEvent) {
        fallTimer += remaining;
        if (grounded) lockTimer += remaining;
        return;
      }
      remaining -= untilEvent;
      fallTimer += untilEvent;
      if (grounded) lockTimer += untilEvent;
      if (untilLock <= untilFall) lock();
      else gravityStep();
    }
  }

  function input(key) {
    if (over || !piece) return;
    switch (String(key)) {
      case '4':
        shift(-1);
        break;
      case '6':
        shift(1);
        break;
      case '2':
      case '3':
        turn(1);
        break;
      case '1':
        turn(-1);
        break;
      case '8':
        softDrop();
        break;
      case '5':
        hardDrop();
        break;
      default:
    }
  }

  function view() {
    const phase = Math.floor(clearTimer / CLEAR_PHASE_MS);
    return {
      board,
      cells: piece ? cellsOf(piece.type, piece.rotation, piece.x, piece.y) : [],
      next: queue[0],
      score,
      lines,
      level,
      hiddenRows: clearRows.length > 0 && phase % 2 === 1 ? clearRows : [],
    };
  }

  spawn();

  return {
    update,
    input,
    render: (lcd) => drawFrame(lcd, view()),
    getScore: () => score,
    isOver: () => over,
    getState: () => ({
      score,
      over,
      level,
      lines,
      board: board.map((row) => [...row]),
      piece: piece
        ? {
            type: piece.type,
            rotation: piece.rotation,
            x: piece.x,
            y: piece.y,
            cells: cellsOf(piece.type, piece.rotation, piece.x, piece.y),
          }
        : null,
      next: queue[0],
      clearing: clearRows.length > 0,
    }),
    drainEvents() {
      const drained = events;
      events = [];
      return drained;
    },
    describe: () => `Wynik ${score}. Linie ${lines}. Poziom ${level}.`,
  };
}

// ---- drawing ---------------------------------------------------------------------------------

// Layout (84x48): the 22x42 field frame sits at the left margin, vertically centred; everything in
// the panel is centred on one vertical axis, in three blocks (score, lines + level, next piece)
// separated by equal gaps, the first aligned with the top and the last with the bottom of the frame.
const CELL = 2;
const FIELD_X = 4;
const FIELD_Y = 4;
const PANEL_AXIS = 54;
const SMALL = { font: '3x5' };

// Cells are solid 2x2 blocks: at this size any texture makes rows and holes hard to read.
function drawCell(lcd, cx, cy) {
  lcd.rect(FIELD_X + cx * CELL, FIELD_Y + cy * CELL, CELL, CELL);
}

// Numbers too wide for their slot are shortened with K / M / G (thousands, millions, billions).
function fitNumber(lcd, value, maxWidth) {
  const whole = Math.max(0, Math.floor(value));
  const fits = (text) => lcd.measure(text, SMALL) <= maxWidth;
  if (fits(String(whole))) return String(whole);
  for (const [divisor, suffix] of [[1e3, 'K'], [1e6, 'M'], [1e9, 'G']]) {
    const short = `${Math.floor(whole / divisor)}${suffix}`;
    if (fits(short)) return short;
  }
  return '9'.repeat(Math.floor((maxWidth + 1) / 4));
}

function drawLabelled(lcd, label, value, centreX, y, maxWidth) {
  lcd.text(label, centreX, y, { ...SMALL, align: 'center' });
  lcd.text(fitNumber(lcd, value, maxWidth), centreX, y + 6, { ...SMALL, align: 'center' });
}

function drawPreview(lcd, type) {
  const shape = SHAPES[type][0];
  const left = Math.min(...shape.map(([x]) => x));
  const top = Math.min(...shape.map(([, y]) => y));
  const width = (Math.max(...shape.map(([x]) => x)) - left + 1) * CELL;
  const height = (Math.max(...shape.map(([, y]) => y)) - top + 1) * CELL;
  const boxX = PANEL_AXIS - 10;
  const boxY = 33;
  lcd.frame(boxX, boxY, 20, 12);
  const x = boxX + 1 + Math.floor((18 - width) / 2);
  const y = boxY + 1 + Math.floor((10 - height) / 2);
  for (const [cx, cy] of shape) lcd.rect(x + (cx - left) * CELL, y + (cy - top) * CELL, CELL, CELL);
}

// Draws one whole frame from plain data (the game's render() feeds it its own state). Exported so
// tests can render states that are impractical to reach by playing, such as an eight-digit score.
export function drawFrame(lcd, { board, cells, next, score, lines, level, hiddenRows = [] }) {
  lcd.clear();
  lcd.frame(FIELD_X - 1, FIELD_Y - 1, COLS * CELL + 2, ROWS * CELL + 2);
  for (let y = 0; y < ROWS; y += 1) {
    if (hiddenRows.includes(y)) continue;
    for (let x = 0; x < COLS; x += 1) {
      if (board[y][x] !== 0) drawCell(lcd, x, y);
    }
  }
  for (const cell of cells) {
    if (cell.y >= 0) drawCell(lcd, cell.x, cell.y);
  }

  // The slot widths keep the three values clear of the field and of each other.
  drawLabelled(lcd, 'WYNIK', score, PANEL_AXIS, 3, 46);
  drawLabelled(lcd, 'LINIE', lines, PANEL_AXIS - 12, 18, 23);
  drawLabelled(lcd, 'POZ.', level, PANEL_AXIS + 14, 18, 19);
  drawPreview(lcd, next);
}
