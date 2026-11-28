import assert from 'node:assert/strict';
import test from 'node:test';
import { createGame, drawFrame, meta } from '../src/games/tetris.js';
import { createLcd } from '../src/lcd.js';
import { createRng } from '../src/rng.js';
import { press, renderFrame, run } from './helpers.js';

const COLS = 10;
const ROWS = 20;
const TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L']; // piece ids 1..7 on the board follow this order
const GRAVITY_MS = [800, 720, 640, 560, 480, 400, 320, 240, 160, 100];
const LINE_POINTS = { 1: 40, 2: 100, 3: 300, 4: 1200 };
const LOCK_DELAY_MS = 500;
const CLEAR_MS = 4 * 80;
const FIELD = { x: 4, y: 4 }; // top-left pixel of the 20x40 px playfield (inside its 1 px border)
const EVENT_TYPES = ['move', 'rotate', 'lock', 'drop', 'clear', 'level', 'over'];

// The Super Rotation System orientations as [x, y] offsets inside the piece's bounding box; getState().piece.x / y
// is the top-left corner of that box. Index = rotation (0 spawn, 1 clockwise, 2 half turn, 3 counter-clockwise).
const SRS = {
  I: [
    [[0, 1], [1, 1], [2, 1], [3, 1]],
    [[2, 0], [2, 1], [2, 2], [2, 3]],
    [[0, 2], [1, 2], [2, 2], [3, 2]],
    [[1, 0], [1, 1], [1, 2], [1, 3]],
  ],
  O: [[[0, 0], [1, 0], [0, 1], [1, 1]]],
  T: [
    [[1, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [1, 2]],
    [[1, 0], [0, 1], [1, 1], [1, 2]],
  ],
  S: [
    [[1, 0], [2, 0], [0, 1], [1, 1]],
    [[1, 0], [1, 1], [2, 1], [2, 2]],
    [[1, 1], [2, 1], [0, 2], [1, 2]],
    [[0, 0], [0, 1], [1, 1], [1, 2]],
  ],
  Z: [
    [[0, 0], [1, 0], [1, 1], [2, 1]],
    [[2, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [1, 2], [2, 2]],
    [[1, 0], [0, 1], [1, 1], [0, 2]],
  ],
  J: [
    [[0, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [2, 2]],
    [[1, 0], [1, 1], [0, 2], [1, 2]],
  ],
  L: [
    [[2, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [1, 2], [2, 2]],
    [[0, 1], [1, 1], [2, 1], [0, 2]],
    [[0, 0], [1, 0], [1, 1], [1, 2]],
  ],
};

// Hard-drop scripts found by an offline search over seeds: [piece type, clockwise turns, leftmost column]. The last
// piece clears exactly `lines` rows at once and no earlier piece clears anything. The piece types are asserted while
// playing, so a changed bag order fails loudly instead of silently testing something else.
const SCENARIOS = [
  { lines: 1, seed: 69, plan: [['L', 0, 0], ['I', 0, 3], ['T', 0, 7]] },
  { lines: 2, seed: 2, plan: [['I', 0, 0], ['Z', 0, 3], ['S', 1, 5], ['T', 0, 0], ['L', 3, 6], ['O', 0, 8]] },
  {
    lines: 3,
    seed: 1,
    plan: [['O', 0, 0], ['J', 3, 7], ['L', 0, 2], ['S', 0, 2], ['T', 0, 0], ['I', 1, 9], ['Z', 1, 6], ['J', 1, 5]],
  },
  {
    lines: 4,
    seed: 293,
    plan: [
      ['I', 0, 1], ['S', 1, 4], ['Z', 1, 0], ['O', 0, 2], ['J', 2, 3],
      ['L', 2, 0], ['T', 0, 6], ['T', 3, 7], ['J', 1, 6], ['I', 1, 9],
    ],
  },
];

// ---- helpers --------------------------------------------------------------------------------------------------

const byRowThenColumn = (a, b) => a[1] - b[1] || a[0] - b[0];
const offsetsInBox = (piece) => piece.cells.map(({ x, y }) => [x - piece.x, y - piece.y]).sort(byRowThenColumn);
const specOffsets = (type, rotation) => [...SRS[type][rotation]].sort(byRowThenColumn);
const lockedCells = (state) => state.board.flat().filter(Boolean).length;
const countEvents = (events, type) => events.filter((event) => event.type === type).length;

// The first seed whose opening piece (and the one after it) matches, so tests can choose the piece they need.
function findGame(match, options = {}) {
  for (let seed = 1; seed <= 500; seed += 1) {
    const game = createGame(options, { seed });
    const { piece, next } = game.getState();
    if (match(piece.type, next)) return game;
  }
  throw new Error('no seed produces the requested opening');
}

// Soft-drops until the piece rests; returns how many rows it fell.
function sink(game) {
  for (let rows = 0; ; rows += 1) {
    const before = game.getScore();
    game.input('8');
    if (game.getScore() === before) return rows;
  }
}

function pressUntilBlocked(game, key) {
  for (let presses = 0; presses < 15; presses += 1) {
    const before = JSON.stringify(game.getState().piece);
    game.input(key);
    if (JSON.stringify(game.getState().piece) === before) return;
  }
  throw new Error(`the piece never stopped moving for key ${key}`);
}

// How many rows `cells` fall straight down before they rest on the floor or the stack.
function dropRows(board, cells) {
  let rows = 0;
  while (cells.every(({ x, y }) => y + rows + 1 < ROWS && (y + rows + 1 < 0 || board[y + rows + 1][x] === 0))) rows += 1;
  return rows;
}

function finishClear(game) {
  for (let frames = 0; frames < 6 && game.getState().clearing; frames += 1) game.update(80);
}

function turnTo(game, rotation) {
  const turns = (rotation - game.getState().piece.rotation + 4) % 4;
  press(game, ...(turns === 3 ? ['1'] : Array(turns).fill('2')));
}

function shiftTo(game, column) {
  const left = Math.min(...game.getState().piece.cells.map(({ x }) => x));
  const delta = column - left;
  press(game, ...Array(Math.abs(delta)).fill(delta < 0 ? '4' : '6'));
}

// Plays a scenario script with hard drops; reports, per piece, the rows it fell and the points it earned.
function playScript(game, plan, { settleLast = true } = {}) {
  return plan.map(([type, turns, column], index) => {
    assert.equal(game.getState().piece.type, type, `piece ${index + 1} should be ${type}: the seed's bag order changed`);
    turnTo(game, turns);
    shiftTo(game, column);
    const { board, piece } = game.getState();
    assert.equal(Math.min(...piece.cells.map(({ x }) => x)), column, `piece ${index + 1} reached column ${column}`);
    const rows = dropRows(board, piece.cells);
    const scoreBefore = game.getScore();
    game.input('5');
    const report = { rows, gained: game.getScore() - scoreBefore };
    if (settleLast || index < plan.length - 1) finishClear(game);
    return report;
  });
}

// A small placement bot (El-Tetris weights) that plays only through input() and getState().
function evaluate(board, cells) {
  const grid = board.map((row) => row.map((cell) => (cell ? 1 : 0)));
  for (const { x, y } of cells) grid[y][x] = 1;
  const kept = grid.filter((row) => !row.every(Boolean));
  const cleared = ROWS - kept.length;
  while (kept.length < ROWS) kept.unshift(new Array(COLS).fill(0));
  let aggregate = 0;
  let holes = 0;
  let bumpiness = 0;
  let previous = null;
  for (let x = 0; x < COLS; x += 1) {
    const top = kept.findIndex((row) => row[x]);
    const height = top === -1 ? 0 : ROWS - top;
    aggregate += height;
    for (let y = top === -1 ? ROWS : top; y < ROWS; y += 1) if (!kept[y][x]) holes += 1;
    if (previous !== null) bumpiness += Math.abs(height - previous);
    previous = height;
  }
  return -0.510066 * aggregate + 0.760666 * cleared - 0.35663 * holes - 0.184483 * bumpiness;
}

function choosePlacement({ board, piece }) {
  let best = null;
  SRS[piece.type].forEach((shape, rotation) => {
    const left = Math.min(...shape.map(([x]) => x));
    const width = Math.max(...shape.map(([x]) => x)) - left + 1;
    for (let column = 0; column + width <= COLS; column += 1) {
      const fits = (top) =>
        shape.every(([dx, dy]) => top + dy < ROWS && (top + dy < 0 || board[top + dy][column - left + dx] === 0));
      if (!fits(-1)) continue;
      let top = -1;
      while (fits(top + 1)) top += 1;
      const cells = shape.map(([dx, dy]) => ({ x: column - left + dx, y: top + dy }));
      if (cells.some(({ y }) => y < 0)) continue;
      const value = evaluate(board, cells);
      if (!best || value > best.value) best = { rotation, column, value };
    }
  });
  return best;
}

// Turns and shifts the current piece to the bot's favourite spot and hard-drops it; returns the rows it fell.
function placeBest(game) {
  const target = choosePlacement(game.getState());
  if (target) {
    turnTo(game, target.rotation);
    shiftTo(game, target.column);
  }
  const { board, piece } = game.getState();
  const rows = dropRows(board, piece.cells);
  game.input('5');
  return rows;
}

function playPieces(game, count) {
  for (let played = 0; played < count && !game.isOver(); played += 1) {
    finishClear(game);
    placeBest(game);
  }
  finishClear(game);
}

// ---- meta and a fresh game -------------------------------------------------------------------------------------

test('meta describes the game for the shell and has a sound for every event type', () => {
  assert.equal(meta.id, 'tetris');
  assert.equal(meta.title, 'Tetris');
  assert.ok(meta.title.length <= 12);
  assert.equal(meta.options.length, 1);
  const [option] = meta.options;
  assert.equal(option.id, 'level');
  assert.equal(option.label, 'POZIOM');
  assert.deepEqual(option.values, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(option.default, 0);
  assert.ok(option.label.length <= 8);
  assert.equal(meta.scoreKey({ level: 7 }), 'tetris');
  assert.deepEqual(meta.repeatKeys, ['4', '6', '8']);
  assert.ok(meta.controls.length >= 4 && meta.controls.every((line) => typeof line === 'string' && line.length > 0));

  for (const type of EVENT_TYPES) {
    const pattern = meta.sounds[type];
    assert.ok(Array.isArray(pattern) && pattern.length > 0, `${type} has a sound`);
    for (const [frequency, duration] of pattern) {
      assert.ok(Number.isFinite(frequency) && frequency >= 0, `${type}: frequency`);
      assert.ok(duration > 0 && duration <= 400, `${type}: duration`);
    }
  }
  const length = (pattern) => pattern.reduce((sum, [, ms]) => sum + ms, 0);
  assert.ok(length(meta.sounds.move) <= 12, 'moving is only a tick');
});

test('a new game has an empty 10x20 board, a centred piece at the top and a preview', () => {
  const game = createGame({ level: 3 }, { seed: 5 });
  const state = game.getState();
  assert.equal(state.board.length, ROWS);
  assert.ok(state.board.every((row) => row.length === COLS && row.every((cell) => cell === 0)));
  assert.equal(state.score, 0);
  assert.equal(state.lines, 0);
  assert.equal(state.level, 3);
  assert.equal(state.over, false);
  assert.equal(state.clearing, false);
  assert.ok(TYPES.includes(state.piece.type) && TYPES.includes(state.next));
  assert.equal(state.piece.rotation, 0);
  assert.equal(state.piece.cells.length, 4);
  const xs = state.piece.cells.map(({ x }) => x);
  const ys = state.piece.cells.map(({ y }) => y);
  assert.ok(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - (COLS - 1) / 2) <= 0.5, 'centred');
  assert.ok(Math.min(...ys) <= 1 && Math.max(...ys) <= 1, 'in the top rows');
  assert.equal(game.getScore(), 0);
  assert.equal(game.isOver(), false);
  assert.equal(game.describe(), 'Wynik 0. Linie 0. Poziom 3.');
  assert.deepEqual(game.drainEvents(), []);
  assert.equal(createGame().getState().level, 0, 'the start level defaults to 0');
});

test('update ignores empty, negative and invalid time steps', () => {
  const game = createGame({}, { seed: 2 });
  const before = game.getState();
  for (const dt of [0, -16, NaN, Infinity]) game.update(dt);
  assert.deepEqual(game.getState(), before);
});

// ---- controls ---------------------------------------------------------------------------------------------------

test('4 and 6 move sideways, walls stop the piece silently, other keys do nothing', () => {
  const game = findGame((type) => type === 'T');
  const start = game.getState().piece;

  game.input('4');
  assert.equal(game.getState().piece.x, start.x - 1);
  assert.deepEqual(game.drainEvents().map((event) => event.type), ['move']);
  press(game, '6', '6');
  assert.equal(game.getState().piece.x, start.x + 1);
  game.drainEvents();

  pressUntilBlocked(game, '4');
  assert.equal(Math.min(...game.getState().piece.cells.map(({ x }) => x)), 0);
  game.drainEvents();
  const atWall = game.getState();
  game.input('4');
  assert.deepEqual(game.getState(), atWall);
  assert.deepEqual(game.drainEvents(), [], 'a blocked move makes no sound');

  pressUntilBlocked(game, '6');
  assert.equal(Math.max(...game.getState().piece.cells.map(({ x }) => x)), COLS - 1);

  game.drainEvents();
  const settled = game.getState();
  press(game, '0', '7', '9', '*', '#', 'a', ' ', '', 'Enter');
  assert.deepEqual(game.getState(), settled);
  assert.deepEqual(game.drainEvents(), [], 'unknown keys are ignored');
});

test('8 soft-drops one row per key press for one point and 5 hard-drops for two points per row', () => {
  const game = findGame((type) => type === 'T');
  const start = game.getState().piece;

  game.input('8');
  assert.equal(game.getState().piece.y, start.y + 1);
  assert.equal(game.getScore(), 1);
  press(game, '8', '8');
  assert.equal(game.getState().piece.y, start.y + 3);
  assert.equal(game.getScore(), 3);
  assert.equal(countEvents(game.drainEvents(), 'move'), 3);

  const { board, piece, next } = game.getState();
  const rows = dropRows(board, piece.cells);
  game.input('5');
  assert.equal(game.getScore(), 3 + 2 * rows);
  const after = game.getState();
  const id = TYPES.indexOf('T') + 1;
  assert.equal(lockedCells(after), 4);
  for (const { x, y } of piece.cells) assert.equal(after.board[y + rows][x], id, 'the piece sits where it fell');
  assert.equal(Math.max(...piece.cells.map(({ y }) => y)) + rows, ROWS - 1, 'it fell to the floor');
  assert.equal(after.piece.type, next, 'the previewed piece spawned');
  assert.deepEqual(game.drainEvents().map((event) => event.type), ['drop', 'lock']);
});

test('a resting piece cannot be soft-dropped further and soft drop alone never locks it', () => {
  const game = findGame((type) => type === 'T');
  const rows = sink(game);
  assert.equal(rows, 18);
  const score = game.getScore();
  game.drainEvents();
  press(game, '8', '8', '8');
  assert.equal(game.getScore(), score);
  assert.deepEqual(game.drainEvents(), []);
  assert.equal(lockedCells(game.getState()), 0);
});

// ---- 7-bag ------------------------------------------------------------------------------------------------------

test('pieces come from a 7-bag: every group of seven is a permutation and the preview is exact', () => {
  const sequences = new Set();
  for (let seed = 1; seed <= 30; seed += 1) {
    const game = createGame({}, { seed });
    const appeared = [];
    const previewed = [];
    for (let played = 0; played < 28; played += 1) {
      assert.equal(game.isOver(), false, `seed ${seed} ended early`);
      finishClear(game);
      const state = game.getState();
      appeared.push(state.piece.type);
      previewed.push(state.next);
      placeBest(game);
    }
    for (let bag = 0; bag < 4; bag += 1) {
      assert.equal([...appeared.slice(bag * 7, bag * 7 + 7)].sort().join(''), [...TYPES].sort().join(''), `seed ${seed}, bag ${bag}`);
    }
    previewed.slice(0, -1).forEach((type, index) => assert.equal(type, appeared[index + 1], `seed ${seed}: preview ${index}`));
    sequences.add(appeared.join(''));
  }
  assert.ok(sequences.size > 25, 'different seeds deal different pieces');
});

// ---- SRS --------------------------------------------------------------------------------------------------------

test('SRS: every piece turns through the standard four orientations in both directions', () => {
  for (const type of TYPES.filter((candidate) => candidate !== 'O')) {
    for (const [key, step] of [['2', 1], ['3', 1], ['1', 3]]) {
      const game = findGame((first) => first === type);
      const spawn = game.getState().piece;
      assert.deepEqual(offsetsInBox(spawn), specOffsets(type, 0), `${type} spawns in the SRS orientation`);
      game.drainEvents();
      for (let turn = 1; turn <= 4; turn += 1) {
        game.input(key);
        const piece = game.getState().piece;
        const rotation = (turn * step) % 4;
        assert.equal(piece.rotation, rotation, `${type} key ${key} turn ${turn}`);
        assert.deepEqual(offsetsInBox(piece), specOffsets(type, rotation), `${type} rotation ${rotation}`);
        assert.deepEqual([piece.x, piece.y], [spawn.x, spawn.y], 'a free turn needs no kick');
      }
      assert.equal(countEvents(game.drainEvents(), 'rotate'), 4);
    }
  }
});

test('SRS: the O piece never rotates and makes no sound trying', () => {
  const game = findGame((type) => type === 'O');
  game.drainEvents();
  const before = game.getState();
  press(game, '1', '2', '3');
  assert.deepEqual(game.getState(), before);
  assert.deepEqual(game.drainEvents(), []);
});

test('a turn or move that does not fit is refused without a sound', () => {
  const { seed, plan, lines } = SCENARIOS[3];
  const game = createGame({}, { seed });
  playScript(game, plan.slice(0, -1)); // a solid 9x4 block with a one-column well on the right
  turnTo(game, 1);
  shiftTo(game, COLS - 1);
  sink(game); // the I stands at the bottom of the well
  assert.deepEqual(game.getState().piece.cells.map(({ x, y }) => [x, y]), [[9, 16], [9, 17], [9, 18], [9, 19]]);

  game.drainEvents();
  const jammed = game.getState();
  press(game, '1', '2', '3', '4');
  assert.deepEqual(game.getState(), jammed, 'no kick makes the turn fit, and the wall of blocks stops the move');
  assert.deepEqual(game.drainEvents(), []);

  game.input('5');
  assert.equal(game.getState().lines, lines);
});

test('SRS wall kicks: J/L/S/T/Z shift away from walls and the floor', () => {
  // vertical T against the left wall needs the (+1, 0) kick to lie flat again
  let game = findGame((type) => type === 'T');
  press(game, '2');
  pressUntilBlocked(game, '4');
  let before = game.getState().piece;
  assert.equal(Math.min(...before.cells.map(({ x }) => x)), 0);
  game.input('1');
  let after = game.getState().piece;
  assert.deepEqual([after.rotation, after.x, after.y], [0, before.x + 1, before.y]);
  assert.equal(Math.min(...after.cells.map(({ x }) => x)), 0);

  // ... and against the right wall it needs (-1, 0)
  game = findGame((type) => type === 'T');
  press(game, '1');
  pressUntilBlocked(game, '6');
  before = game.getState().piece;
  assert.equal(Math.max(...before.cells.map(({ x }) => x)), COLS - 1);
  game.input('2');
  after = game.getState().piece;
  assert.deepEqual([after.rotation, after.x, after.y], [0, before.x - 1, before.y]);

  // a T lying on the floor lifts itself one row (and steps left) to stand up: kick (-1, +1)
  game = findGame((type) => type === 'T');
  sink(game);
  before = game.getState().piece;
  game.input('2');
  after = game.getState().piece;
  assert.deepEqual([after.rotation, after.x, after.y], [1, before.x - 1, before.y - 1]);
  assert.equal(Math.max(...after.cells.map(({ y }) => y)), ROWS - 1);
});

test('SRS wall kicks: the I piece uses its own, wider kick table', () => {
  // flat on the floor, it needs the fifth kick (+1, +2) to stand up
  let game = findGame((type) => type === 'I');
  sink(game);
  let before = game.getState().piece;
  game.input('2');
  let after = game.getState().piece;
  assert.deepEqual([after.rotation, after.x, after.y], [1, before.x + 1, before.y - 2]);
  assert.deepEqual(after.cells.map(({ y }) => y).sort((a, b) => a - b), [16, 17, 18, 19]);
  assert.ok(after.cells.every(({ x }) => x === before.x + 3));

  // upright against the left wall it needs (+2, 0) to lie down again
  game = findGame((type) => type === 'I');
  press(game, '2');
  pressUntilBlocked(game, '4');
  before = game.getState().piece;
  assert.ok(before.cells.every(({ x }) => x === 0));
  game.input('1');
  after = game.getState().piece;
  assert.deepEqual([after.rotation, after.x], [0, before.x + 2]);
  assert.deepEqual(after.cells.map(({ x }) => x).sort((a, b) => a - b), [0, 1, 2, 3]);

  // ... and against the right wall it turns upside down with (-1, 0)
  game = findGame((type) => type === 'I');
  press(game, '2');
  pressUntilBlocked(game, '6');
  before = game.getState().piece;
  assert.ok(before.cells.every(({ x }) => x === COLS - 1));
  game.input('2');
  after = game.getState().piece;
  assert.deepEqual([after.rotation, after.x], [2, before.x - 1]);
  assert.deepEqual(after.cells.map(({ x }) => x).sort((a, b) => a - b), [6, 7, 8, 9]);
});

// ---- gravity, levels, scoring ----------------------------------------------------------------------------------

function assertFalls(game, interval, label) {
  for (let fall = 0; fall < 3; fall += 1) {
    const { y } = game.getState().piece;
    run(game, interval - 1);
    assert.equal(game.getState().piece.y, y, `${label}: still in place ${interval - 1} ms after the last move`);
    run(game, 1);
    assert.equal(game.getState().piece.y, y + 1, `${label}: one row lower after ${interval} ms`);
  }
}

test('gravity: levels 0-9 fall at 800, 720, ... 100 ms per row', () => {
  GRAVITY_MS.forEach((interval, level) => {
    assertFalls(createGame({ level }, { seed: 1 }), interval, `level ${level}`);

    const game = createGame({ level }, { seed: 1 });
    run(game, Math.floor(interval / 2));
    game.input('5');
    assertFalls(game, interval, `level ${level}, a new piece after a drop made halfway through an interval`);
  });
});

test('gravity: levels 10-12 fall every 80 ms and level 13 and up every 60 ms', () => {
  const game = createGame({ level: 9 }, { seed: 3 });
  const measured = [];
  while (measured.length < 6 && !game.isOver()) {
    finishClear(game);
    const { level } = game.getState();
    if (level >= 10 && !measured.includes(level)) {
      assertFalls(game, level <= 12 ? 80 : 60, `level ${level}`);
      measured.push(level);
    }
    placeBest(game);
  }
  assert.deepEqual(measured, [10, 11, 12, 13, 14, 15]);
});

test('level = max(start level, floor(lines / 10)) and every increase is announced', () => {
  for (const [start, seed, minimumLines] of [[0, 1, 35], [5, 4, 70], [9, 2, 105]]) {
    const game = createGame({ level: start }, { seed });
    const announced = [];
    while (game.getState().lines < minimumLines && !game.isOver()) {
      finishClear(game);
      placeBest(game);
      const { level, lines } = game.getState();
      assert.equal(level, Math.max(start, Math.floor(lines / 10)), `start ${start}, ${lines} lines`);
      for (const event of game.drainEvents()) if (event.type === 'level') announced.push(event.level);
    }
    const { level } = game.getState();
    assert.ok(level > start, `start ${start} reached a higher level`);
    assert.deepEqual(announced, Array.from({ length: level - start }, (_, index) => start + 1 + index));
  }
});

test('scoring: 1, 2, 3 and 4 lines give 40, 100, 300 and 1200 times (level + 1), plus drop points', () => {
  for (const { lines, seed, plan } of SCENARIOS) {
    for (const level of [0, 4, 9]) {
      const game = createGame({ level }, { seed });
      const reports = playScript(game, plan);
      reports.forEach(({ rows, gained }, index) => {
        const bonus = index === reports.length - 1 ? LINE_POINTS[lines] * (level + 1) : 0;
        assert.equal(gained, 2 * rows + bonus, `${lines} line(s), level ${level}, piece ${index + 1}`);
      });
      const state = game.getState();
      assert.equal(state.lines, lines);
      assert.equal(state.level, level, 'a few lines do not change the level');
      assert.equal(state.score, game.getScore());
      assert.equal(game.describe(), `Wynik ${state.score}. Linie ${lines}. Poziom ${level}.`);
      assert.equal(countEvents(game.drainEvents(), 'clear'), 1);
    }
  }
});

test('scoring: a clear is worth the level it was made on, even when it raises the level', () => {
  const game = createGame({ level: 0 }, { seed: 1 });
  const levelsSeen = new Set();
  const clearSizes = new Set();
  while (game.getState().lines < 60 && !game.isOver()) {
    finishClear(game);
    const before = game.getState();
    const rows = placeBest(game);
    const after = game.getState();
    const cleared = after.lines - before.lines;
    const expected = 2 * rows + (cleared ? LINE_POINTS[cleared] * (before.level + 1) : 0);
    assert.equal(after.score - before.score, expected, `${cleared} line(s) at level ${before.level}`);
    levelsSeen.add(before.level);
    if (cleared) clearSizes.add(cleared);
    game.drainEvents();
  }
  assert.ok(levelsSeen.size >= 5, 'the run crossed several levels');
  assert.ok(clearSizes.has(1) && clearSizes.has(2), 'singles and doubles were both scored');
});

test('the clear event reports the number of lines and every event has a sound', () => {
  const seen = new Set();
  for (const { lines, seed, plan } of SCENARIOS) {
    const game = createGame({}, { seed });
    playScript(game, plan);
    const events = game.drainEvents();
    assert.deepEqual(events.filter((event) => event.type === 'clear').map((event) => event.lines), [lines]);
    for (const event of events) seen.add(event.type);
  }
  const game = createGame({ level: 9 }, { seed: 3 });
  while (game.getState().lines < 120 && !game.isOver()) {
    finishClear(game);
    placeBest(game);
    for (const event of game.drainEvents()) seen.add(event.type);
  }
  for (const type of ['move', 'drop', 'lock', 'clear', 'level']) assert.ok(seen.has(type), `${type} was emitted`);
  for (const type of seen) assert.ok(meta.sounds[type], `${type} has a sound`);
});

// ---- lock delay -------------------------------------------------------------------------------------------------

test('lock delay: a resting piece locks exactly 500 ms after it touched down', () => {
  const game = findGame((type) => type === 'T');
  sink(game);
  const resting = game.getState().piece;
  game.drainEvents();
  run(game, LOCK_DELAY_MS - 1);
  assert.deepEqual(game.getState().piece, resting, 'still in play after 499 ms');
  assert.equal(lockedCells(game.getState()), 0);
  assert.deepEqual(game.drainEvents(), []);
  run(game, 1);
  assert.equal(countEvents(game.drainEvents(), 'lock'), 1);
  assert.equal(lockedCells(game.getState()), 4);
  assert.notDeepEqual(game.getState().piece, resting, 'the next piece is in play');
});

test('lock delay: it also starts when gravity lands the piece', () => {
  const game = createGame({ level: 9 }, { seed: 4 });
  const { board, piece } = game.getState();
  const rows = dropRows(board, piece.cells);
  run(game, rows * GRAVITY_MS[9], 100);
  const resting = game.getState().piece;
  assert.equal(resting.y, piece.y + rows, 'on the floor');
  game.drainEvents();
  run(game, LOCK_DELAY_MS - 1);
  assert.deepEqual(game.getState().piece, resting);
  run(game, 1);
  assert.equal(countEvents(game.drainEvents(), 'lock'), 1);
});

test('lock delay: a successful move or rotation restarts the timer, a blocked move does not', () => {
  let game = findGame((type) => type === 'T');
  sink(game);
  game.drainEvents();
  run(game, 400);
  game.input('4');
  run(game, 499);
  assert.equal(lockedCells(game.getState()), 0, 'a move 400 ms in bought another 500 ms');
  run(game, 1);
  assert.equal(countEvents(game.drainEvents(), 'lock'), 1);

  game = findGame((type) => type === 'T');
  sink(game);
  run(game, 300);
  game.input('2');
  assert.equal(game.getState().piece.rotation, 1);
  game.drainEvents();
  run(game, 499);
  assert.equal(lockedCells(game.getState()), 0, 'a turn restarts the timer too');
  run(game, 1);
  assert.equal(countEvents(game.drainEvents(), 'lock'), 1);

  game = findGame((type) => type === 'T');
  sink(game);
  pressUntilBlocked(game, '4');
  game.drainEvents();
  run(game, 300);
  game.input('4');
  run(game, 199);
  assert.equal(lockedCells(game.getState()), 0);
  run(game, 1);
  assert.equal(countEvents(game.drainEvents(), 'lock'), 1, 'pushing against the wall changed nothing');
});

test('lock delay: the timer can be restarted at most 15 times per piece', () => {
  const game = findGame((type) => type === 'T');
  sink(game);
  game.drainEvents();
  for (let move = 0; move < 15; move += 1) {
    run(game, 400);
    game.input(move % 2 === 0 ? '4' : '6');
  }
  assert.equal(lockedCells(game.getState()), 0, 'fifteen moves kept the piece alive for 6 seconds');
  run(game, 400);
  game.input('6');
  run(game, 99);
  assert.equal(lockedCells(game.getState()), 0, 'the 16th move does not restart the timer');
  run(game, 1);
  assert.equal(countEvents(game.drainEvents(), 'lock'), 1, 'locked 500 ms after the 15th restart');
});

// An I piece lying on top of an O in the bottom-left corner, overhanging the empty floor.
function ledgeGame(level) {
  const game = findGame((type, next) => type === 'O' && next === 'I', { level });
  pressUntilBlocked(game, '4');
  game.input('5'); // the O in the corner, two rows high
  pressUntilBlocked(game, '4');
  sink(game);
  assert.deepEqual(game.getState().piece.cells.map(({ y }) => y), [17, 17, 17, 17]);
  return game;
}

test('lock delay: falling to a lower row gives a fresh timer, but the 15 restarts are per piece', () => {
  const game = ledgeGame(9);
  for (let move = 0; move < 15; move += 1) game.input(move % 2 === 0 ? '6' : '4'); // uses up all restarts
  run(game, 300);
  game.input('6'); // slides off the O: no restart left, the timer stays at 300 ms
  game.drainEvents();
  for (let waited = 0; game.getState().piece.y < ROWS - 2 && waited < 500; waited += 1) game.update(1);
  assert.ok(game.getState().piece.cells.every(({ y }) => y === ROWS - 1), 'the I fell two rows to the floor');
  run(game, 400);
  assert.equal(lockedCells(game.getState()), 2 * 2, 'a full, fresh 500 ms on the new row (it would be 200 ms otherwise)');
  game.input('6'); // there is no restart left for this piece
  run(game, 99);
  assert.equal(lockedCells(game.getState()), 2 * 2);
  run(game, 1);
  assert.equal(countEvents(game.drainEvents(), 'lock'), 1, 'so it locks 500 ms after touching down');
});

test('lock delay: a piece that slides off a ledge keeps falling and never locks in mid-air', () => {
  const game = ledgeGame(0);
  const { y: ledgeRow } = game.getState().piece;
  run(game, 300);
  press(game, '6', '6'); // columns 2-5: off the O
  game.drainEvents();
  run(game, 700); // longer than the lock delay, shorter than the 800 ms it takes to fall the next row
  assert.equal(game.getState().piece.y, ledgeRow + 1, 'one row lower, still in the air');
  assert.equal(lockedCells(game.getState()), 2 * 2, 'only the O is on the board');
  assert.deepEqual(game.drainEvents(), []);
  run(game, 599);
  assert.equal(game.getState().piece.y, ledgeRow + 1, 'the next row is 800 ms after the first fall');
  run(game, 1);
  assert.equal(game.getState().piece.y, ledgeRow + 2, 'on the floor now');
  run(game, LOCK_DELAY_MS - 1);
  assert.equal(lockedCells(game.getState()), 2 * 2);
  run(game, 1);
  assert.equal(countEvents(game.drainEvents(), 'lock'), 1);
});

// ---- clearing lines ---------------------------------------------------------------------------------------------

test('clearing: 4 x 80 ms blink, input ignored, then the rows go and the next piece starts', () => {
  const { seed, plan } = SCENARIOS[1];
  const game = createGame({ level: 5 }, { seed });
  playScript(game, plan, { settleLast: false });
  const state = game.getState();
  assert.equal(state.clearing, true);
  assert.equal(state.piece, null);
  const full = state.board.flatMap((row, y) => (row.every(Boolean) ? [y] : []));
  assert.equal(full.length, 2);
  assert.equal(game.drainEvents().filter((event) => event.type === 'clear').length, 1);

  const frames = [];
  for (let phase = 0; phase < 4; phase += 1) {
    frames.push(renderFrame(game));
    press(game, '4', '6', '1', '2', '3', '5', '8', '0', '7', '9', '*', '#');
    assert.deepEqual(game.getState(), state, 'input is ignored while the rows blink');
    assert.deepEqual(game.drainEvents(), []);
    run(game, 79);
    assert.equal(game.getState().clearing, true, `still blinking ${phase * 80 + 79} ms in`);
    game.update(1);
  }
  assert.equal(game.getState().clearing, false, `done after ${CLEAR_MS} ms`);

  const after = game.getState();
  assert.equal(lockedCells(after), lockedCells(state) - 2 * COLS);
  assert.ok(after.board.every((row) => !row.every(Boolean)));
  assert.equal(after.piece.type, state.next);
  assert.equal(after.lines, 2);

  const interval = GRAVITY_MS[5];
  run(game, interval - 1);
  assert.equal(game.getState().piece.y, after.piece.y, 'gravity was paused: the new piece gets its full first interval');
  run(game, 1);
  assert.equal(game.getState().piece.y, after.piece.y + 1);

  const differing = (a, b) => {
    const pixels = [];
    for (let y = 0; y < a.height; y += 1) for (let x = 0; x < a.width; x += 1) if (a.get(x, y) !== b.get(x, y)) pixels.push([x, y]);
    return pixels;
  };
  assert.deepEqual(differing(frames[0], frames[2]), [], 'the blink repeats');
  assert.deepEqual(differing(frames[1], frames[3]), []);
  const blinked = differing(frames[0], frames[1]);
  assert.ok(blinked.length > 2 * COLS, 'the blink is clearly visible');
  for (const [x, y] of blinked) {
    assert.ok(x >= FIELD.x && x < FIELD.x + COLS * 2, 'only inside the field');
    assert.ok(full.includes(Math.floor((y - FIELD.y) / 2)), 'only on the completed rows');
  }
});

test('clearing: frame size does not matter for the blink or the piece that follows', () => {
  const { seed, plan } = SCENARIOS[2];
  const results = [1, 16, 80, 100].map((frame) => {
    const game = createGame({ level: 2 }, { seed });
    playScript(game, plan, { settleLast: false });
    run(game, 1000, frame);
    return { state: game.getState(), events: game.drainEvents() };
  });
  for (const result of results) assert.deepEqual(result, results[0]);
});

// ---- game over --------------------------------------------------------------------------------------------------

// Hard-drops every piece where it spawns until the stack reaches the top.
function dropBlindly(game) {
  let last = null;
  for (let drops = 0; drops < 80 && !game.isOver(); drops += 1) {
    finishClear(game);
    const { board, piece } = game.getState();
    last = { cells: piece.cells, rows: dropRows(board, piece.cells) };
    game.input('5');
    if (last.cells.some(({ y }) => y + last.rows < 0)) {
      assert.equal(game.isOver(), true, 'a piece locking above the board ends the game at once');
    }
  }
  assert.ok(game.isOver(), 'blind drops fill the board');
  return last;
}

function assertEnded(game) {
  const state = game.getState();
  assert.equal(state.over, true);
  assert.equal(state.piece, null);
  assert.equal(state.clearing, false);
  const events = game.drainEvents();
  assert.equal(countEvents(events, 'over'), 1);
  assert.deepEqual(events.slice(-2).map((event) => event.type), ['lock', 'over']);

  const score = game.getScore();
  press(game, '4', '6', '2', '1', '8', '5');
  run(game, 5000);
  assert.deepEqual(game.getState(), state, 'a finished game never changes');
  assert.deepEqual(game.drainEvents(), []);
  assert.equal(game.getScore(), score);
  assert.equal(game.isOver(), true);
  renderFrame(game);
  return state;
}

test('game over: the next piece cannot spawn', () => {
  let found = 0;
  for (let seed = 1; seed <= 60 && found < 3; seed += 1) {
    const game = createGame({}, { seed });
    const last = dropBlindly(game);
    if (last.cells.some(({ y }) => y + last.rows < 0)) continue;
    found += 1;
    const state = assertEnded(game);
    assert.ok(state.board[0].some(Boolean), 'the stack reached the spawn row');
  }
  assert.equal(found, 3, 'seeds that end this way exist');
});

test('game over: a piece that locks even partly above the board ends the game', () => {
  let found = 0;
  for (let seed = 1; seed <= 60 && found < 3; seed += 1) {
    const game = createGame({}, { seed });
    const last = dropBlindly(game);
    const hidden = last.cells.filter(({ y }) => y + last.rows < 0);
    if (hidden.length === 0) continue;
    found += 1;
    assert.equal(last.rows, 0, 'it could not fall any further');
    const state = assertEnded(game);
    for (const { x, y } of last.cells.filter((cell) => cell.y + last.rows >= 0)) {
      assert.notEqual(state.board[y + last.rows][x], 0, 'the part inside the board stays visible');
    }
  }
  assert.equal(found, 3, 'seeds that end this way exist');
});

// Finds a game whose current piece is stuck partly above the board (the stack in the middle reaches the top), has been
// slid sideways until only its edge still rests on that stack, and whose visible cells leave the cells where the next
// piece spawns free. Spawn collision cannot end such a game, only the lock-out rule can.
function findPieceStuckAside() {
  const spawnCells = (type) => {
    const x = Math.floor((COLS - ({ I: 4, O: 2 }[type] ?? 3)) / 2);
    return SRS[type][0].map(([dx, dy]) => [x + dx, dy - 1]).filter(([, y]) => y >= 0);
  };
  for (let seed = 1; seed <= 300; seed += 1) {
    for (const key of ['4', '6']) {
      for (let slides = 1; slides <= 5; slides += 1) {
        const game = createGame({}, { seed });
        for (let drops = 0; drops < 40 && !game.isOver() && game.getState().piece.cells.every(({ y }) => y >= 0); drops += 1) {
          game.input('5');
        }
        if (game.isOver()) continue;
        const slid = Array.from({ length: slides }, () => {
          const before = JSON.stringify(game.getState().piece);
          game.input(key);
          return JSON.stringify(game.getState().piece) !== before;
        });
        const { piece, next } = game.getState();
        const score = game.getScore();
        game.input('8');
        const resting = game.getScore() === score;
        const clash = piece.cells.some(({ x, y }) => spawnCells(next).some(([sx, sy]) => sx === x && sy === y));
        if (slid.every(Boolean) && resting && piece.cells.some(({ y }) => y < 0) && !clash) {
          game.drainEvents();
          return game;
        }
      }
    }
  }
  throw new Error('no game with a piece stuck aside found');
}

test('game over: locking partly above the board ends the game even when the next piece would still fit', () => {
  for (const lockWith of ['hard drop', 'lock delay']) {
    const game = findPieceStuckAside();
    const { piece } = game.getState();
    assert.ok(piece.cells.some(({ y }) => y < 0), 'the piece is partly above the board');
    if (lockWith === 'hard drop') {
      game.input('5');
    } else {
      run(game, LOCK_DELAY_MS - 1);
      assert.equal(game.isOver(), false, 'the lock delay still applies up there');
      game.update(1);
    }
    assert.equal(game.isOver(), true, `locked by ${lockWith}`);
    assertEnded(game);
  }
});

// ---- determinism and frame independence -------------------------------------------------------------------------

// A bot-driven game in 400 ms blocks (a multiple of every frame size used below), so all runs press the same keys
// at the same moments and differ only in how the time between them is sliced into update() calls.
function playBlocks(frameMs, { level, seed }) {
  const game = createGame({ level }, { seed });
  const rng = createRng(seed + 1000);
  const states = [];
  for (let block = 0; block < 150; block += 1) {
    const state = game.getState();
    if (state.piece && rng.next() < 0.7) {
      const target = choosePlacement(state);
      if (target) {
        turnTo(game, target.rotation);
        shiftTo(game, target.column);
      }
      game.input(rng.next() < 0.6 ? '5' : '8');
    }
    run(game, 400, frameMs);
    states.push(game.getState());
  }
  return { states, events: game.drainEvents(), final: game.getState() };
}

test('determinism: the same seed and the same inputs give the same game, other seeds differ', () => {
  const first = playBlocks(16, { level: 6, seed: 7 });
  assert.deepEqual(playBlocks(16, { level: 6, seed: 7 }), first);
  assert.notDeepEqual(playBlocks(16, { level: 6, seed: 8 }).final, first.final);
  assert.ok(first.final.lines > 5, 'the run was an eventful game, not an idle one');
});

test('frame independence: 1, 16, 33 or 100 ms frames give identical games', () => {
  for (const setup of [{ level: 0, seed: 3 }, { level: 5, seed: 4 }, { level: 9, seed: 5 }]) {
    const reference = playBlocks(100, setup);
    assert.ok(reference.final.lines > 0 || setup.level === 0, `level ${setup.level} cleared lines`);
    assert.ok(countEvents(reference.events, 'lock') > 20, 'many pieces locked, by hard drop and by lock delay');
    for (const frame of [1, 16, 33]) {
      const result = playBlocks(frame, setup);
      assert.deepEqual(result.states, reference.states, `level ${setup.level}, ${frame} ms frames`);
      assert.deepEqual(result.events, reference.events);
    }
  }
});

test('frame independence: 5 seconds without input end in the same state with 16 ms and 100 ms frames', () => {
  for (const level of [0, 4, 9]) {
    const small = createGame({ level }, { seed: 9 });
    const large = createGame({ level }, { seed: 9 });
    run(small, 5000, 16);
    run(large, 5000, 100);
    assert.deepEqual(small.getState(), large.getState(), `level ${level}`);
    assert.deepEqual(small.drainEvents(), large.drainEvents());
  }
});

// ---- snapshots --------------------------------------------------------------------------------------------------

test('getState() and drainEvents() return copies that cannot change the game', () => {
  const game = createGame({}, { seed: 3 });
  const reference = createGame({}, { seed: 3 }).getState();
  const snapshot = game.getState();
  snapshot.board[19][0] = 7;
  snapshot.piece.cells[0].x = 99;
  snapshot.piece.type = 'X';
  snapshot.next = 'X';
  snapshot.score = 12345;
  snapshot.over = true;
  assert.deepEqual(game.getState(), reference);

  const early = game.getState();
  game.input('5');
  assert.deepEqual(early.board, reference.board, 'a snapshot is not a live view');

  game.input('4');
  const events = game.drainEvents();
  assert.ok(events.length > 0);
  events.length = 0;
  assert.deepEqual(game.drainEvents(), [], 'draining empties the queue');

  assert.deepEqual(JSON.parse(JSON.stringify(game.getState())), game.getState(), 'plain JSON data');
});

// ---- rendering --------------------------------------------------------------------------------------------------

const lit = (lcd, x, y, w, h) => {
  let count = 0;
  for (let py = y; py < y + h; py += 1) for (let px = x; px < x + w; px += 1) count += lcd.get(px, py);
  return count;
};

test('rendering: every state draws in strict mode as crisp 1-bit art, and the states look different', () => {
  const frames = {};
  const keep = (name, lcd) => {
    assert.ok(lcd.data.every((value) => value === 0 || value === 1), `${name}: only 0/1 pixels`);
    assert.ok(lcd.countOn() > 100, `${name}: not blank`);
    frames[name] = lcd.toAscii();
  };

  keep('start', renderFrame(createGame({}, { seed: 7 })));

  const middle = createGame({ level: 2 }, { seed: 6 });
  playPieces(middle, 25);
  press(middle, '8', '8');
  keep('middle', renderFrame(middle));

  const { seed, plan } = SCENARIOS[3];
  const clearing = createGame({}, { seed });
  playScript(clearing, plan, { settleLast: false });
  keep('clearing, rows lit', renderFrame(clearing));
  clearing.update(80);
  keep('clearing, rows dark', renderFrame(clearing));
  finishClear(clearing);
  keep('after clearing', renderFrame(clearing));

  const over = createGame({}, { seed: 13 });
  dropBlindly(over);
  keep('over', renderFrame(over));

  const rich = createGame({ level: 9 }, { seed: 5 });
  for (let pieces = 0; rich.getScore() < 1_000_000 && pieces < 5000; pieces += 1) {
    finishClear(rich);
    placeBest(rich);
  }
  assert.ok(rich.getScore() >= 1_000_000, 'the bot earned a seven-digit score');
  keep('seven digits', renderFrame(rich));

  const distinct = new Set(Object.values(frames));
  assert.equal(distinct.size, Object.keys(frames).length, 'no two states render alike (except by design)');
});

test('rendering: the field is a bordered 10x20 grid of solid 2x2 cells', () => {
  const game = createGame({ level: 2 }, { seed: 6 });
  playPieces(game, 15);
  press(game, '8', '8', '8');
  const state = game.getState();
  const lcd = renderFrame(game);

  const frame = { left: FIELD.x - 1, top: FIELD.y - 1, right: FIELD.x + COLS * 2, bottom: FIELD.y + ROWS * 2 };
  assert.equal(frame.top, 3, 'the same 3 px margin above...');
  assert.equal(frame.bottom, 48 - 1 - 3, '...and below: vertically centred');
  for (let y = frame.top; y <= frame.bottom; y += 1) assert.ok(lcd.get(frame.left, y) && lcd.get(frame.right, y), `border row ${y}`);
  for (let x = frame.left; x <= frame.right; x += 1) assert.ok(lcd.get(x, frame.top) && lcd.get(x, frame.bottom), `border column ${x}`);

  const active = new Set(state.piece.cells.map(({ x, y }) => `${x},${y}`));
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const pixels = lit(lcd, FIELD.x + x * 2, FIELD.y + y * 2, 2, 2);
      if (active.has(`${x},${y}`)) assert.equal(pixels, 4, `piece cell ${x},${y} is solid`);
      else if (state.board[y][x]) assert.equal(pixels, 4, `locked cell ${x},${y} is solid`);
      else assert.equal(pixels, 0, `empty cell ${x},${y}`);
    }
  }
});

test('rendering: the panel and the preview are drawn from the game state and stay out of the field', () => {
  const game = createGame({ level: 2 }, { seed: 6 });
  playPieces(game, 15);
  const state = game.getState();
  const view = { board: state.board, cells: state.piece.cells, next: state.next, score: state.score, lines: state.lines, level: state.level };
  const manual = createLcd({ strict: true });
  drawFrame(manual, view);
  assert.deepEqual(renderFrame(game).data, manual.data, 'render() draws exactly the state it reports');

  const empty = createGame({}, { seed: 1 }).getState();
  const frameFor = (changes) => {
    const lcd = createLcd({ strict: true });
    drawFrame(lcd, { board: empty.board, cells: [], next: 'T', score: 0, lines: 0, level: 0, ...changes });
    return lcd;
  };
  const base = frameFor({});
  const sameOutsideField = (lcd) => {
    for (let y = 0; y < 48; y += 1) for (let x = 0; x < 28; x += 1) assert.equal(lcd.get(x, y), base.get(x, y), `pixel ${x},${y}`);
  };

  const previews = TYPES.map((type) => frameFor({ next: type }));
  assert.equal(new Set(previews.map((lcd) => lcd.toAscii())).size, TYPES.length, 'every piece has its own preview');
  previews.forEach(sameOutsideField);

  for (const [score, lines, level] of [
    [1479, 10, 1],
    [9_999_999, 99_999, 999],
    [12_345_678_901, 1_234_567, 12_345],
    [Number.MAX_SAFE_INTEGER, 1e12, 1e9],
  ]) {
    const lcd = frameFor({ score, lines, level });
    sameOutsideField(lcd);
    for (let y = 0; y < 48; y += 1) for (let x = 81; x < 84; x += 1) assert.equal(lcd.get(x, y), 0, `right margin ${x},${y}`);
    assert.notDeepEqual(lcd.data, base.data, `${score} is shown`);
  }
});

test('rendering: a 7-digit score fills its slot without touching the rest of the panel', () => {
  const empty = createGame({}, { seed: 1 }).getState();
  const draw = (score) => {
    const lcd = createLcd({ strict: true });
    drawFrame(lcd, { board: empty.board, cells: [], next: 'I', score, lines: 0, level: 0 });
    return lcd;
  };
  const seven = draw(9_999_999);
  const bounds = { left: 84, right: -1 };
  for (let y = 9; y < 14; y += 1) {
    for (let x = 25; x < 84; x += 1) {
      if (seven.get(x, y)) {
        bounds.left = Math.min(bounds.left, x);
        bounds.right = Math.max(bounds.right, x);
      }
    }
  }
  assert.equal(bounds.right - bounds.left + 1, 7 * 4 - 1, 'seven 3x5 digits with 1 px gaps');
  const label = createLcd({ strict: true });
  label.text('WYNIK', 54, 3, { font: '3x5', align: 'center' });
  const centre = (bounds.left + bounds.right) / 2;
  assert.ok(Math.abs(centre - 54) <= 1, 'centred under the WYNIK label');
});

// ---- fuzz -------------------------------------------------------------------------------------------------------

const FUZZ_KEYS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '#', '4', '6', '8', '2'];

test('fuzz: thousands of random keys, updates and good moves never break the invariants', () => {
  let operations = 0;
  let clearedLines = 0;
  for (const [level, seed] of [[0, 21], [2, 22], [5, 23], [9, 24], [9, 25], [0, 26]]) {
    const game = createGame({ level }, { seed });
    const rng = createRng(seed * 7919);
    const events = [];
    let previous = { score: 0, lines: 0, level };
    let locks = 0;
    let over = false;

    for (let step = 0; step < 1500; step += 1) {
      operations += 1;
      const roll = rng.next();
      if (roll < 0.4) game.input(rng.pick(FUZZ_KEYS));
      else if (roll < 0.88) game.update(rng.range(1, 100));
      else if (!game.getState().clearing && !game.isOver()) placeBest(game);

      const state = game.getState();
      for (const event of game.drainEvents()) {
        events.push(event);
        assert.ok(EVENT_TYPES.includes(event.type), `unknown event ${event.type}`);
        if (event.type === 'lock') locks += 1;
        if (event.type === 'clear') assert.ok(event.lines >= 1 && event.lines <= 4);
        if (event.type === 'level') assert.equal(event.level, state.level);
      }

      assert.equal(state.board.length, ROWS);
      for (const row of state.board) {
        assert.equal(row.length, COLS);
        for (const cell of row) assert.ok(Number.isInteger(cell) && cell >= 0 && cell <= 7, `cell value ${cell}`);
      }
      assert.ok(state.score >= previous.score, 'the score never decreases');
      assert.ok(state.lines >= previous.lines, 'lines never decrease');
      assert.ok(state.level >= previous.level);
      assert.equal(state.level, Math.max(level, Math.floor(state.lines / 10)));
      assert.equal(state.score, game.getScore());
      assert.equal(state.over, game.isOver());
      assert.equal(game.describe(), `Wynik ${state.score}. Linie ${state.lines}. Poziom ${state.level}.`);
      assert.ok(TYPES.includes(state.next));
      if (over) assert.equal(state.over, true, 'a finished game stays finished');
      over = state.over;

      const fullRows = state.board.filter((row) => row.every(Boolean)).length;
      if (state.clearing) {
        assert.ok(fullRows >= 1 && state.piece === null && !state.over, 'blinking rows, no piece in play');
      } else {
        assert.equal(fullRows, 0, 'no completed row survives the clear animation');
      }
      if (state.piece) {
        assert.ok(TYPES.includes(state.piece.type));
        assert.ok(state.piece.rotation >= 0 && state.piece.rotation <= 3);
        assert.equal(state.piece.cells.length, 4);
        for (const { x, y } of state.piece.cells) {
          assert.ok(x >= 0 && x < COLS && y >= -1 && y < ROWS, `piece cell ${x},${y} is inside the walls and above the floor`);
          if (y >= 0) assert.equal(state.board[y][x], 0, `piece cell ${x},${y} overlaps the stack`);
        }
      } else {
        assert.ok(state.over || state.clearing, 'a piece is always in play unless the game is over or blinking');
      }
      if (!state.over) {
        const cleared = events.filter((event) => event.type === 'clear').reduce((sum, event) => sum + event.lines, 0);
        assert.equal(lockedCells(state), 4 * locks - 10 * (cleared - fullRows), 'every locked piece adds 4 cells, every line takes 10');
      }
      previous = state;
    }
    clearedLines += previous.lines;
  }
  assert.ok(operations >= 3000);
  assert.ok(clearedLines > 20, 'the fuzz runs cleared plenty of lines');
});
