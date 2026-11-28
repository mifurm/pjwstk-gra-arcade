import assert from 'node:assert/strict';
import test from 'node:test';
import { createGame, meta } from '../src/games/snake.js';
import { createRng } from '../src/rng.js';
import { renderFrame, run } from './helpers.js';

// The module deliberately exposes nothing but `meta` and `createGame`, so the mazes are read back from the
// rendered frame: a wall is a solid 3x3 block, which no other sprite produces.

const COLS = 28;
const ROWS = 12;
const FIELD_Y = 12;
const TICKS = [240, 210, 185, 160, 140, 120, 105, 90, 75]; // scope.md: step time in ms for levels 1..9
const KEY = { up: '2', down: '8', left: '4', right: '6' };
const DELTA = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const TURN_RIGHT = { up: 'right', right: 'down', down: 'left', left: 'up' };
const EVENT_TYPES = ['eat', 'bonus-spawn', 'bonus-eat', 'bonus-expire', 'crash', 'win'];
const START_SNAKE = [
  { x: 12, y: 6 },
  { x: 11, y: 6 },
  { x: 10, y: 6 },
  { x: 9, y: 6 },
];

const key = (x, y) => `${x},${y}`;

function isSolidCell(lcd, cx, cy) {
  for (let dy = 0; dy < 3; dy += 1) {
    for (let dx = 0; dx < 3; dx += 1) {
      if (!lcd.get(cx * 3 + dx, FIELD_Y + cy * 3 + dy)) return false;
    }
  }
  return true;
}

function wallsFromFrame(lcd) {
  const walls = new Set();
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) if (isSolidCell(lcd, x, y)) walls.add(key(x, y));
  }
  return walls;
}

const wallCache = new Map();
function wallsOf(maze) {
  if (!wallCache.has(maze)) wallCache.set(maze, wallsFromFrame(renderFrame(createGame({ maze }, { seed: 1 }))));
  return wallCache.get(maze);
}

function litCount(lcd, x0, y0, x1, y1) {
  let count = 0;
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) count += lcd.get(x, y);
  return count;
}

const rowBits = (lcd, y, x0, x1) => Array.from({ length: x1 - x0 + 1 }, (_, i) => lcd.get(x0 + i, y)).join('');

function region(lcd, x0, y0, x1, y1) {
  return Array.from({ length: y1 - y0 + 1 }, (_, i) => rowBits(lcd, y0 + i, x0, x1)).join('/');
}

function start({ level = 1, maze = 0, seed = 1 } = {}) {
  const game = createGame({ level, maze }, { seed });
  const tick = TICKS[level - 1];
  return {
    game,
    level,
    maze,
    tick,
    walls: wallsOf(maze),
    state: () => game.getState(),
    head: () => game.getState().snake[0],
    press(...keys) {
      for (const pressed of keys) game.input(pressed);
    },
    step(count = 1) {
      for (let i = 0; i < count; i += 1) game.update(tick);
    },
  };
}

function neighbour(state, cell, direction) {
  let x = cell.x + DELTA[direction].x;
  let y = cell.y + DELTA[direction].y;
  if (state.maze === 0) {
    x = (x + COLS) % COLS;
    y = (y + ROWS) % ROWS;
  }
  return { x, y };
}

// Breadth-first search over the cells the head can reach; a body cell is free once the tail has moved past it.
// Returns the first direction of a shortest path to a goal cell, or null.
function planMove(state, walls, isGoal) {
  const length = state.snake.length;
  const bodyIndex = new Map(state.snake.map((cell, i) => [key(cell.x, cell.y), i]));
  const head = state.snake[0];
  const seen = new Set([key(head.x, head.y)]);
  let frontier = [{ x: head.x, y: head.y, first: null }];
  for (let distance = 1; frontier.length > 0; distance += 1) {
    const next = [];
    for (const cell of frontier) {
      for (const direction of Object.keys(DELTA)) {
        const { x, y } = neighbour(state, cell, direction);
        const id = key(x, y);
        if (seen.has(id) || walls.has(id)) continue;
        const index = bodyIndex.get(id);
        if (index !== undefined && distance < length - index) continue;
        seen.add(id);
        const first = cell.first ?? direction;
        if (isGoal(x, y)) return first;
        next.push({ x, y, first });
      }
    }
    frontier = next;
  }
  return null;
}

function openDirections(state, walls, avoid = () => false) {
  const body = new Set(state.snake.slice(0, -1).map((cell) => key(cell.x, cell.y)));
  const order = [state.direction, TURN_RIGHT[state.direction], TURN_RIGHT[TURN_RIGHT[TURN_RIGHT[state.direction]]]];
  return order.filter((direction) => {
    const cell = neighbour(state, state.snake[0], direction);
    return !walls.has(key(cell.x, cell.y)) && !body.has(key(cell.x, cell.y)) && !avoid(cell.x, cell.y);
  });
}

const foodGoal = (state) => (x, y) => state.food !== null && state.food.x === x && state.food.y === y;
const bonusGoal = (state) => (x, y) =>
  state.bonus !== null && x >= state.bonus.x && x <= state.bonus.x + 1 && y >= state.bonus.y && y <= state.bonus.y + 1;

function steer(sim, goalFor = foodGoal) {
  const state = sim.state();
  const direction = planMove(state, sim.walls, goalFor(state)) ?? openDirections(state, sim.walls)[0] ?? state.direction;
  sim.press(KEY[direction]);
  sim.step();
}

function eatFoods(sim, count) {
  const target = sim.state().eaten + count;
  for (let guard = 0; sim.state().eaten < target; guard += 1) {
    assert.ok(guard < 4000 && !sim.game.isOver(), 'the autopilot got stuck');
    steer(sim);
  }
}

// Survives one step without touching the food or the bonus.
function wander(sim) {
  const state = sim.state();
  const avoid = (x, y) => foodGoal(state)(x, y) || bonusGoal(state)(x, y);
  sim.press(KEY[openDirections(state, sim.walls, avoid)[0] ?? state.direction]);
  sim.step();
}

// A game whose opening food position suits the scenario, so tests never depend on lucky food placement.
function seedWhere(wanted, options = {}) {
  for (let seed = 1; seed <= 3000; seed += 1) {
    if (wanted(createGame(options, { seed }).getState())) return seed;
  }
  throw new Error('no suitable seed found');
}

// A snake that has just eaten its fifth food: the bonus is on the board with all 28 steps left.
function startWithBonus(options = {}) {
  const sim = start({ level: 4, seed: 5, ...options });
  eatFoods(sim, 5);
  assert.notEqual(sim.state().bonus, null, 'the bonus should have appeared');
  return sim;
}

// A closed route through every cell of a rectangle with an even height (the top row, a serpentine through
// the rest, the left column back up): a snake that follows it fills the board without ever crashing.
function hamiltonianCycle(x0, y0, x1, y1) {
  const cells = [];
  for (let x = x0; x <= x1; x += 1) cells.push([x, y0]);
  for (let y = y0 + 1; y <= y1; y += 1) {
    if ((y - y0) % 2 === 1) for (let x = x1; x > x0; x -= 1) cells.push([x, y]);
    else for (let x = x0 + 1; x <= x1; x += 1) cells.push([x, y]);
  }
  for (let y = y1; y > y0; y -= 1) cells.push([x0, y]);
  return cells;
}

function routeAround(bounds) {
  const cells = hamiltonianCycle(...bounds);
  const at = cells.findIndex(([x, y]) => x === 12 && y === 6);
  if (cells[(at + 1) % cells.length].join() !== '13,6') cells.reverse();
  const route = new Map();
  cells.forEach(([x, y], i) => {
    const [nx, ny] = cells[(i + 1) % cells.length];
    route.set(key(x, y), nx > x ? 'right' : nx < x ? 'left' : ny > y ? 'down' : 'up');
  });
  return { route, size: cells.length };
}

function playToWin(maze) {
  const sim = start({ level: 9, maze, seed: 3 });
  const { route, size } = routeAround(maze === 0 ? [0, 0, 27, 11] : [1, 1, 26, 10]);
  const events = [];
  for (let guard = 0; !sim.game.isOver(); guard += 1) {
    assert.ok(guard < 100000, 'the Hamiltonian autopilot did not finish');
    // Food and bonus placement is checked on every step; the full invariants once the board is nearly
    // full, where every placement has very few free cells to choose from.
    const state = sim.state();
    assertPlacement(state, sim.walls);
    if (state.snake.length >= size - 40) assertInvariants(state, sim.walls);
    const head = state.snake[0];
    sim.press(KEY[route.get(key(head.x, head.y))]);
    sim.step();
    events.push(...sim.game.drainEvents());
  }
  return { sim, events, size };
}

const wonGames = new Map();
function wonGame(maze) {
  if (!wonGames.has(maze)) wonGames.set(maze, playToWin(maze));
  return wonGames.get(maze);
}

function adjacent(a, b, wrap) {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  const horizontal = dy === 0 && (dx === 1 || (wrap && dx === COLS - 1));
  const vertical = dx === 0 && (dy === 1 || (wrap && dy === ROWS - 1));
  return horizontal || vertical;
}

// Food and bonus: inside the grid, off the walls, not on each other (cheap enough to run on every step).
function assertPlacement(state, walls) {
  if (state.food === null) assert.ok(state.won, 'food may only be missing after a win');
  else {
    assert.ok(state.food.x >= 0 && state.food.x < COLS && state.food.y >= 0 && state.food.y < ROWS, 'food outside the grid');
    assert.ok(!walls.has(key(state.food.x, state.food.y)), 'food on a wall');
  }
  if (state.bonus !== null) {
    const { x, y, remaining } = state.bonus;
    assert.ok(x >= 0 && x <= COLS - 2 && y >= 0 && y <= ROWS - 2, 'bonus must fit the grid');
    assert.ok(Number.isInteger(remaining) && remaining >= 1 && remaining <= 28, `bonus remaining ${remaining}`);
    for (const [cx, cy] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) {
      assert.ok(!walls.has(key(cx, cy)), 'bonus on a wall');
      assert.ok(!(state.food && state.food.x === cx && state.food.y === cy), 'bonus on the food');
    }
  }
}

function assertInvariants(state, walls, previous) {
  const wrap = state.maze === 0;
  assert.equal(state.snake.length, 4 + state.eaten, 'length == 4 + eaten');
  const cells = new Set();
  state.snake.forEach((cell, i) => {
    assert.ok(Number.isInteger(cell.x) && cell.x >= 0 && cell.x < COLS, `x out of the grid: ${cell.x}`);
    assert.ok(Number.isInteger(cell.y) && cell.y >= 0 && cell.y < ROWS, `y out of the grid: ${cell.y}`);
    assert.ok(!walls.has(key(cell.x, cell.y)), `snake on a wall at ${key(cell.x, cell.y)}`);
    assert.ok(!cells.has(key(cell.x, cell.y)), `snake overlaps itself at ${key(cell.x, cell.y)}`);
    cells.add(key(cell.x, cell.y));
    if (i > 0) assert.ok(adjacent(state.snake[i - 1], cell, wrap), 'the body must stay connected');
  });

  assertPlacement(state, walls);
  if (state.food !== null) assert.ok(!cells.has(key(state.food.x, state.food.y)), 'food on the snake');
  if (state.bonus !== null) {
    const { x, y } = state.bonus;
    for (const [cx, cy] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) assert.ok(!cells.has(key(cx, cy)), 'bonus on the snake');
  }
  assert.ok(state.score >= 7 * state.level * state.eaten, 'every food is worth at least 7 x level');
  if (state.won) assert.ok(state.over);
  if (previous) {
    assert.ok(state.score >= previous.score, 'the score never decreases');
    assert.ok(state.eaten >= previous.eaten);
    if (previous.over) assert.deepEqual(state, previous, 'a finished game must stay frozen');
  }
}

test('meta describes the game for the shell: options, record key, controls and a sound for every event', () => {
  assert.equal(meta.id, 'snake');
  assert.equal(meta.title, 'Wąż');
  assert.ok(Array.from(meta.title).length <= 12);

  const [level, maze] = meta.options;
  assert.deepEqual([level.id, level.label, level.default], ['level', 'POZIOM', 1]);
  assert.deepEqual(level.values, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual([maze.id, maze.label, maze.default], ['maze', 'LABIRYNT', 0]);
  assert.deepEqual(maze.values, [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(maze.values.map((value) => maze.format(value)), ['BRAK', '1', '2', '3', '4', '5']);
  for (const option of meta.options) {
    assert.ok(option.label.length <= 8, `${option.label} is too long`);
    for (const value of option.values) assert.ok(String(option.format ? option.format(value) : value).length <= 5);
    assert.ok(option.values.includes(option.default));
  }

  assert.equal(meta.scoreKey({ level: 7, maze: 3 }), 'snake');
  assert.deepEqual(meta.repeatKeys, []);
  assert.ok(meta.controls.length >= 2 && meta.controls.every((line) => typeof line === 'string' && line.trim() !== ''));
  assert.ok(meta.controls.some((line) => line.includes('2 4 6 8')));

  assert.deepEqual(Object.keys(meta.sounds).sort(), [...EVENT_TYPES].sort());
  for (const [type, pattern] of Object.entries(meta.sounds)) {
    assert.ok(pattern.length >= 1, `${type} needs at least one tone`);
    for (const [frequency, duration] of pattern) {
      assert.ok(frequency >= 0 && Number.isFinite(frequency), `${type}: bad frequency`);
      assert.ok(duration > 0 && duration <= 300, `${type}: tones should be short`);
    }
    assert.ok(pattern.reduce((sum, [, duration]) => sum + duration, 0) <= 800, `${type} is not a short beep`);
  }
});

test('a new game matches the start position from scope.md and exposes exactly the documented state', () => {
  const game = createGame({ level: 3, maze: 2 }, { seed: 5 });
  const state = game.getState();
  assert.deepEqual(Object.keys(state).sort(), [
    'bonus', 'cols', 'direction', 'eaten', 'food', 'level', 'maze', 'over', 'rows', 'score', 'snake', 'won',
  ]);
  assert.deepEqual(state.snake, START_SNAKE);
  assert.equal(state.direction, 'right');
  assert.deepEqual([state.score, state.over, state.won, state.eaten, state.bonus], [0, false, false, 0, null]);
  assert.deepEqual([state.level, state.maze, state.cols, state.rows], [3, 2, 28, 12]);
  assert.ok(state.food && Number.isInteger(state.food.x) && Number.isInteger(state.food.y));
  assert.ok(!wallsOf(2).has(key(state.food.x, state.food.y)));
  assert.ok(!state.snake.some((cell) => cell.x === state.food.x && cell.y === state.food.y));
  assert.equal(game.getScore(), 0);
  assert.equal(game.isOver(), false);
  assert.deepEqual(game.drainEvents(), []);

  for (const defaults of [createGame(), createGame(null), createGame({ level: 0, maze: 9 }), createGame({ level: 'x', maze: 1.5 })]) {
    const { level, maze } = defaults.getState();
    assert.deepEqual([level, maze], [1, 0]);
  }
  assert.equal(createGame({ level: '4', maze: '1' }).getState().level, 4, 'numeric strings from option menus are accepted');
});

test('the step time follows the level table, the snake moves at once, and bad frame times are ignored', () => {
  TICKS.forEach((tick, index) => {
    const game = createGame({ level: index + 1, maze: 0 }, { seed: 1 });
    const x = () => game.getState().snake[0].x;
    game.update(0);
    game.update(-50);
    game.update(Number.NaN);
    game.update(tick - 1);
    assert.equal(x(), 12, `level ${index + 1}: no step before ${tick} ms`);
    game.update(1);
    assert.equal(x(), 13, `level ${index + 1}: first step after ${tick} ms, without any key press`);
    run(game, tick * 5, 7);
    assert.equal(x(), 18, `level ${index + 1}: five more steps in ${tick * 5} ms (the remainder carries over)`);
    assert.equal(game.getState().direction, 'right');
  });
});

test('every food is worth 7 x level and grows the snake by exactly one cell', () => {
  for (let level = 1; level <= 9; level += 1) {
    const sim = start({ level, seed: 11 });
    eatFoods(sim, 1);
    let state = sim.state();
    assert.equal(state.score, 7 * level, `level ${level}`);
    assert.equal(sim.game.getScore(), 7 * level);
    assert.equal(state.eaten, 1);
    assert.equal(state.snake.length, 5);
    assert.deepEqual(sim.game.drainEvents().map((event) => event.type), ['eat']);
    assert.ok(state.food && !state.snake.some((cell) => cell.x === state.food.x && cell.y === state.food.y), 'new food on a free cell');

    eatFoods(sim, 1);
    state = sim.state();
    assert.deepEqual([state.score, state.eaten, state.snake.length], [14 * level, 2, 6]);
  }
  const sim = start({ level: 3, seed: 2 });
  assert.equal(sim.game.describe(), 'Wynik 0. Poziom 3.');
  eatFoods(sim, 1);
  assert.equal(sim.game.describe(), 'Wynik 21. Poziom 3.');
});

test('a bonus appears after every 5th food, never earlier, on free cells', () => {
  const sim = start({ level: 2, seed: 8 });
  eatFoods(sim, 4);
  assert.equal(sim.state().bonus, null);
  assert.ok(!sim.game.drainEvents().some((event) => event.type === 'bonus-spawn'));

  eatFoods(sim, 1);
  let state = sim.state();
  assert.equal(state.eaten, 5);
  assert.deepEqual(sim.game.drainEvents().map((event) => event.type).filter((type) => type !== 'eat'), ['bonus-spawn']);
  assert.equal(state.bonus.remaining, 28);
  assertInvariants(state, sim.walls);

  for (let guard = 0; sim.state().bonus !== null; guard += 1) {
    assert.ok(guard < 60, 'could not reach the bonus in time');
    steer(sim, bonusGoal);
  }
  sim.game.drainEvents();
  eatFoods(sim, 4);
  assert.equal(sim.state().bonus, null, 'no bonus after the 9th food');
  eatFoods(sim, 1);
  state = sim.state();
  assert.equal(state.eaten, 10);
  assert.equal(state.bonus?.remaining, 28, 'a new bonus after the 10th food');
  assert.ok(sim.game.drainEvents().some((event) => event.type === 'bonus-spawn'));
});

test('the bonus lasts exactly 28 steps, counts down once per step and then expires', () => {
  const sim = startWithBonus();
  sim.game.drainEvents();
  for (let elapsed = 1; elapsed <= 27; elapsed += 1) {
    wander(sim);
    assert.equal(sim.state().bonus?.remaining, 28 - elapsed, `after ${elapsed} steps`);
  }
  assert.ok(!sim.game.drainEvents().some((event) => event.type === 'bonus-expire'), 'still on the board with 1 step left');

  wander(sim);
  const state = sim.state();
  assert.equal(state.bonus, null);
  assert.deepEqual(sim.game.drainEvents().map((event) => event.type), ['bonus-expire']);
  assert.equal(state.score, 7 * 4 * 5, 'an expired bonus is worth nothing');
  assert.equal(state.snake.length, 9);
});

test('eating the bonus pays level x (10 + 3 x remaining steps) and does not grow the snake', () => {
  for (const level of [1, 4, 9]) {
    const sim = startWithBonus({ level, seed: 5 + level });
    sim.game.drainEvents();
    let paid = null;
    for (let guard = 0; paid === null; guard += 1) {
      assert.ok(guard < 60, 'could not reach the bonus in time');
      const before = sim.state();
      steer(sim, bonusGoal);
      const events = sim.game.drainEvents();
      if (events.some((event) => event.type === 'bonus-eat')) {
        const after = sim.state();
        paid = { gained: after.score - before.score, remaining: before.bonus.remaining };
        assert.equal(after.bonus, null);
        assert.equal(after.snake.length, before.snake.length, 'the bonus does not lengthen the snake');
        assert.equal(after.eaten, before.eaten);
        assert.ok(!events.some((event) => event.type === 'eat'));
      }
    }
    assert.ok(paid.remaining >= 1 && paid.remaining <= 28);
    assert.equal(paid.gained, level * (10 + 3 * paid.remaining), `level ${level}, ${paid.remaining} steps left`);
  }
});

test('maze 0 has no walls: leaving through any edge re-enters on the opposite one', () => {
  const cases = [
    { edge: 'right', go: (sim) => sim.step(15), last: { x: 27, y: 6 }, wrapped: { x: 0, y: 6 } },
    {
      edge: 'bottom',
      go: (sim) => {
        sim.press('8');
        sim.step(5);
      },
      last: { x: 12, y: 11 },
      wrapped: { x: 12, y: 0 },
    },
    {
      edge: 'top',
      go: (sim) => {
        sim.press('2');
        sim.step(6);
      },
      last: { x: 12, y: 0 },
      wrapped: { x: 12, y: 11 },
    },
    {
      edge: 'left',
      go: (sim) => {
        sim.press('8');
        sim.step();
        sim.press('4');
        sim.step(12);
      },
      last: { x: 0, y: 7 },
      wrapped: { x: 27, y: 7 },
    },
  ];
  for (const { edge, go, last, wrapped } of cases) {
    const sim = start({ seed: 1 });
    go(sim);
    assert.deepEqual(sim.head(), last, `${edge}: reaches the last cell`);
    assert.equal(sim.game.isOver(), false);
    sim.step();
    const state = sim.state();
    assert.deepEqual(state.snake[0], wrapped, `${edge}: wraps to the opposite edge`);
    assert.deepEqual(state.snake[1], last, `${edge}: the body follows through the edge`);
    assert.equal(state.over, false, `${edge}: no crash`);
    assert.ok(!sim.game.drainEvents().some((event) => event.type === 'crash'));
    assertInvariants(state, sim.walls);
  }
});

test('walls kill: the snake stops in front of the first wall it meets, in every maze', () => {
  for (let maze = 1; maze <= 5; maze += 1) {
    const walls = wallsOf(maze);
    let wallX = 13;
    while (wallX < COLS && !walls.has(key(wallX, 6))) wallX += 1;
    assert.ok(wallX < COLS, `maze ${maze}: no wall on row 6`);
    const sim = start({ maze, seed: 4 });
    sim.step(wallX - 1 - 12);
    assert.deepEqual(sim.head(), { x: wallX - 1, y: 6 }, `maze ${maze}: last free cell before the wall`);
    assert.equal(sim.game.isOver(), false);
    sim.game.drainEvents();

    sim.step();
    const state = sim.state();
    assert.equal(state.over, true, `maze ${maze}: hitting the wall at x=${wallX} ends the game`);
    assert.equal(state.won, false);
    assert.deepEqual(state.snake[0], { x: wallX - 1, y: 6 }, 'the head never enters the wall');
    assert.deepEqual(sim.game.drainEvents().map((event) => event.type), ['crash']);
    assertInvariants(state, walls);
  }
  assert.equal(wallsOf(1).has(key(27, 6)), true, 'maze 1 is the box: x=27 is its right wall');
});

test('a finished game ignores time and keys and keeps reporting game over', () => {
  const sim = start({ maze: 1 });
  sim.step(15);
  const frozen = sim.state();
  assert.equal(frozen.over, true);
  sim.game.drainEvents();
  const lastFrame = renderFrame(sim.game).toAscii();
  sim.press('2', '4', '8', '6');
  sim.step(10);
  sim.game.update(100);
  assert.deepEqual(sim.state(), frozen);
  assert.equal(sim.game.isOver(), true);
  assert.deepEqual(sim.game.drainEvents(), []);
  assert.equal(sim.game.getScore(), frozen.score);
  for (let elapsed = 0; elapsed < 1000; elapsed += 50) {
    sim.game.update(50);
    assert.equal(renderFrame(sim.game).toAscii(), lastFrame, 'even the blinking stops: update() is a no-op once over');
  }
});

test('running into the own body ends the game', () => {
  const sim = start({ seed: 9 });
  eatFoods(sim, 1);
  sim.game.drainEvents();
  let direction = sim.state().direction;
  for (let turn = 1; turn <= 3; turn += 1) {
    direction = TURN_RIGHT[direction];
    sim.press(KEY[direction]);
    sim.step();
    if (turn < 3) assert.equal(sim.game.isOver(), false, `turn ${turn} still leaves room`);
  }
  assert.equal(sim.game.isOver(), true, 'the third right turn closes a loop through the neck');
  assert.deepEqual(sim.game.drainEvents().map((event) => event.type).filter((type) => type !== 'eat'), ['crash']);
});

test('the cell the tail is leaving is free: a length-4 snake can run in circles on a 2x2 block', () => {
  // (With a 5-cell snake the very same three turns end in the previous test's crash.)
  const seed = seedWhere(({ food }) => !(food.y === 7 && (food.x === 11 || food.x === 12)));
  const sim = start({ seed });
  sim.press('8');
  sim.step();
  sim.press('4');
  sim.step();
  assert.deepEqual(sim.state().snake, [{ x: 11, y: 7 }, { x: 12, y: 7 }, { x: 12, y: 6 }, { x: 11, y: 6 }]);

  sim.press('2');
  sim.step();
  assert.equal(sim.game.isOver(), false, 'the head may enter (11, 6): the tail leaves it in the same step');
  assert.deepEqual(sim.state().snake, [{ x: 11, y: 6 }, { x: 11, y: 7 }, { x: 12, y: 7 }, { x: 12, y: 6 }]);

  sim.press('6');
  sim.step();
  for (let lap = 0; lap < 4; lap += 1) {
    for (const turn of ['8', '4', '2', '6']) {
      sim.press(turn);
      sim.step();
      assert.equal(sim.game.isOver(), false, `lap ${lap}, key ${turn}`);
    }
  }
  assert.deepEqual(sim.state().snake, [{ x: 12, y: 6 }, { x: 11, y: 6 }, { x: 11, y: 7 }, { x: 12, y: 7 }]);
  assert.equal(sim.state().eaten, 0);
});

test('steering uses keys 2 4 6 8 only; reversing and repeating a direction are ignored', () => {
  const sim = start({ seed: 1 });
  sim.press('4');
  sim.step();
  assert.deepEqual(sim.state().snake[0], { x: 13, y: 6 }, 'a 180 degree turn is ignored');
  assert.equal(sim.state().direction, 'right');

  for (const other of ['0', '1', '3', '5', '7', '9', '*', '#', 'x', '', 'Enter']) sim.press(other);
  sim.step();
  assert.deepEqual(sim.state().snake[0], { x: 14, y: 6 }, 'other keys do nothing');

  sim.press('6', '6', '6');
  sim.step();
  assert.deepEqual(sim.state().snake[0], { x: 15, y: 6 });

  sim.press('8');
  assert.equal(sim.state().direction, 'right', 'a turn only takes effect on the next step');
  sim.step();
  assert.deepEqual([sim.state().snake[0], sim.state().direction], [{ x: 15, y: 7 }, 'down']);
  sim.press('2');
  sim.step();
  assert.deepEqual(sim.state().snake[0], { x: 15, y: 8 }, 'reversing 2 after 8 is ignored as well');
  sim.press('4');
  sim.step();
  assert.deepEqual([sim.state().snake[0], sim.state().direction], [{ x: 14, y: 8 }, 'left']);
});

test('the input buffer keeps at most 2 turns and judges reversals against the last queued direction', () => {
  const buffered = start({ seed: 1 });
  buffered.press('8', '4', '2');
  buffered.step();
  assert.deepEqual(buffered.head(), { x: 12, y: 7 }, 'first queued turn: down');
  buffered.step();
  assert.deepEqual(buffered.head(), { x: 11, y: 7 }, 'second queued turn: left');
  buffered.step();
  assert.deepEqual(buffered.head(), { x: 10, y: 7 }, 'the third key was dropped, not delayed: still going left');
  assert.equal(buffered.game.isOver(), false);

  const doubled = start({ seed: 1 });
  doubled.press('8', '8', '4');
  doubled.step(2);
  assert.deepEqual(doubled.head(), { x: 11, y: 7 }, 'a repeated direction does not use up a buffer slot');

  // Right now the snake heads right: 2 is no reversal of that, but it is one of the queued 8.
  const reversed = start({ seed: 1 });
  reversed.press('8', '2');
  reversed.step(2);
  assert.deepEqual(reversed.head(), { x: 12, y: 8 }, 'reversal is checked against the last queued direction');
  assert.equal(reversed.game.isOver(), false);
});

test('the snake fills the whole board for a win: event, won flag, frozen state', () => {
  for (const [maze, cells] of [[0, 336], [1, 260]]) {
    const { sim, events, size } = wonGame(maze);
    const state = sim.state();
    assert.equal(size, cells);
    assert.equal(state.won, true, `maze ${maze}`);
    assert.equal(state.over, true);
    assert.equal(sim.game.isOver(), true);
    assert.equal(state.snake.length, cells, 'every free cell holds the snake');
    assert.equal(state.eaten, cells - 4);
    assert.equal(state.food, null);
    assert.equal(state.bonus, null);
    assert.ok(state.score >= 7 * 9 * state.eaten);
    assert.equal(events.filter((event) => event.type === 'win').length, 1);
    assert.equal(events.at(-1).type, 'win');
    assert.equal(events.filter((event) => event.type === 'eat').length, state.eaten);
    assert.ok(!events.some((event) => event.type === 'crash'));
    assertInvariants(state, sim.walls);

    sim.press('2', '4', '6', '8');
    sim.game.update(100);
    assert.deepEqual(sim.state(), state);
    assert.deepEqual(sim.game.drainEvents(), []);
  }
});

test('same seed and keys give the same game; frame size does not matter', () => {
  const combos = [
    { level: 1, maze: 0, seed: 21 },
    { level: 3, maze: 0, seed: 22 },
    { level: 5, maze: 3, seed: 23 },
    { level: 9, maze: 1, seed: 24 },
  ];
  for (const options of combos) {
    // Record an autopilot's key presses once (100 ms frames, a decision every 400 ms)...
    const walls = wallsOf(options.maze);
    const recorder = createGame(options, { seed: options.seed });
    const script = [];
    for (let slot = 0; slot < 30; slot += 1) {
      const state = recorder.getState();
      const direction = planMove(state, walls, foodGoal(state));
      script.push(direction && !state.over ? [KEY[direction]] : []);
      for (const pressed of script.at(-1)) recorder.input(pressed);
      run(recorder, 400, 100);
    }

    // ...and replay it with several frame sizes: every 400 ms checkpoint must agree.
    const replay = (frameMs) => {
      const game = createGame(options, { seed: options.seed });
      return script.map((keys) => {
        for (const pressed of keys) game.input(pressed);
        run(game, 400, frameMs);
        return { state: game.getState(), events: game.drainEvents() };
      });
    };
    const reference = replay(100);
    for (const frameMs of [16, 33, 7]) {
      assert.deepEqual(replay(frameMs), reference, `level ${options.level} maze ${options.maze}: ${frameMs} ms frames`);
    }
    assert.deepEqual(replay(100), reference, 'repeatable');
    assert.ok(reference.some(({ events }) => events.length > 0), 'the script should produce some events');
  }
});

test('without input, 5 000 ms in 16 ms frames equals 5 000 ms in 100 ms frames, for every level', () => {
  for (const maze of [0, 1, 4]) {
    for (let level = 1; level <= 9; level += 1) {
      const fine = createGame({ level, maze }, { seed: 77 });
      const coarse = createGame({ level, maze }, { seed: 77 });
      run(fine, 5000, 16);
      run(coarse, 5000, 100);
      assert.deepEqual(fine.getState(), coarse.getState(), `level ${level}, maze ${maze}`);
      assert.deepEqual(fine.drainEvents(), coarse.drainEvents());
    }
  }
});

test('the seed alone decides the board: the same seed gives the same food, other seeds give other boards', () => {
  const food = (seed) => JSON.stringify(createGame({}, { seed }).getState().food);
  assert.equal(food(1), food(1));
  assert.ok(new Set(Array.from({ length: 12 }, (_, i) => food(i + 1))).size >= 6);
});

test('getState() is a deep, JSON-serialisable copy; drainEvents() returns and clears', () => {
  const sim = startWithBonus();
  const state = sim.state();
  assert.notEqual(sim.game.getState(), sim.game.getState());
  assert.deepEqual(JSON.parse(JSON.stringify(state)), state);

  const before = JSON.stringify(state);
  state.score = -1;
  state.over = true;
  state.snake[0].x = 99;
  state.snake.push({ x: 1, y: 1 });
  state.food.x = -5;
  state.bonus.remaining = 0;
  state.bonus.x = 99;
  state.direction = 'left';
  assert.equal(JSON.stringify(sim.state()), before, 'mutating a snapshot must not touch the game');
  assert.equal(sim.game.getScore(), 7 * 4 * 5);
  assert.equal(sim.game.isOver(), false);

  const events = sim.game.drainEvents();
  assert.ok(events.length > 0);
  assert.deepEqual(sim.game.drainEvents(), [], 'draining clears the queue');
});

// The snake of the start screen sits on row 6 and maze 0 has no border, so the food is kept away from that
// row and from the edges: the pixel checks below can then tell the snake and food from everything else.
const quietSeed = seedWhere(
  ({ food }) => ((food.y >= 1 && food.y <= 3) || (food.y >= 9 && food.y <= 10)) && food.x > 1 && food.x < 26,
);
const startState = () => createGame({ level: 1, maze: 0 }, { seed: quietSeed });

test('every screen renders in strict mode as a 1-bit, non-blank, distinct frame with the HUD separator', () => {
  const crashed = start({ maze: 1 });
  crashed.step(15);
  const midGame = start({ level: 5, maze: 3, seed: 11 });
  eatFoods(midGame, 9);
  const wrapped = start({ seed: 7 });
  wrapped.step(17);

  const screens = {
    start: startState(),
    'start level 9': createGame({ level: 9, maze: 0 }, { seed: 7 }),
    'maze 1': createGame({ level: 1, maze: 1 }, { seed: 7 }),
    'maze 2': createGame({ level: 1, maze: 2 }, { seed: 7 }),
    'maze 3': createGame({ level: 1, maze: 3 }, { seed: 7 }),
    'maze 4': createGame({ level: 1, maze: 4 }, { seed: 7 }),
    'maze 5': createGame({ level: 1, maze: 5 }, { seed: 7 }),
    'mid game': midGame.game,
    'with bonus': startWithBonus().game,
    'across the edge': wrapped.game,
    'game over': crashed.game,
    won: wonGame(0).sim.game,
    'won in a maze': wonGame(1).sim.game,
  };
  const seen = new Map();
  for (const [name, game] of Object.entries(screens)) {
    const lcd = renderFrame(game);
    assert.ok(lcd.data.every((value) => value === 0 || value === 1), `${name}: only 0/1 pixels`);
    assert.ok(lcd.countOn() > 30, `${name}: not blank`);
    for (let x = 0; x < 84; x += 1) assert.equal(lcd.get(x, 11), 1, `${name}: separator at (${x}, 11)`);
    assert.ok(litCount(lcd, 0, 0, 83, 10) > 10, `${name}: the HUD shows something`);
    const ascii = lcd.toAscii();
    assert.ok(!seen.has(ascii), `${name} looks exactly like ${seen.get(ascii)}`);
    seen.set(ascii, name);
    assert.equal(renderFrame(game).toAscii(), ascii, `${name}: rendering is repeatable`);
  }
  assert.equal(seen.size, Object.keys(screens).length);
});

test('the snake is a continuous 2 px line with a distinguishable 3x3 head', () => {
  const lcd = renderFrame(startState());
  // Start snake: cells x = 9..12 on row 6 -> pixels x 27..38, y 30..32.
  for (const y of [31, 32]) assert.equal(rowBits(lcd, y, 28, 35), '11111111', `body line is unbroken on row ${y}`);
  for (const y of [29, 30, 33]) assert.equal(rowBits(lcd, y, 28, 35), '00000000', `the body is only 2 px thick (row ${y})`);
  assert.equal(rowBits(lcd, 31, 27, 27) + rowBits(lcd, 32, 27, 27), '00', 'the tail ends cleanly');

  const head = litCount(lcd, 36, 30, 38, 32);
  assert.equal(head, 8, 'the head is a 3x3 block with an eye pixel');
  assert.equal(lcd.get(37, 31), 0, 'eye');
  assert.equal(litCount(lcd, 39, 29, 41, 33), 0, 'nothing is drawn in front of the head');
  assert.ok(!isSolidCell(lcd, 12, 6), 'the head must not look like a wall');
});

test('food is a small sprite and the bonus a clearly different 6x6 one; both stay on their cells', () => {
  const sim = startWithBonus({ seed: 5 });
  const { food, bonus } = sim.state();
  const lcd = renderFrame(sim.game);
  const foodPixels = litCount(lcd, food.x * 3, FIELD_Y + food.y * 3, food.x * 3 + 2, FIELD_Y + food.y * 3 + 2);
  assert.ok(foodPixels >= 4 && foodPixels <= 5, `food sprite has ${foodPixels} pixels`);
  const bx = bonus.x * 3;
  const by = FIELD_Y + bonus.y * 3;
  const bonusPixels = litCount(lcd, bx, by, bx + 5, by + 5);
  assert.ok(bonusPixels >= 12 && bonusPixels <= 20, `bonus sprite has ${bonusPixels} pixels`);
  assert.ok(bonusPixels > 2 * foodPixels, 'the bonus is clearly bigger than the food');
  for (let cy = 0; cy < 2; cy += 1) {
    for (let cx = 0; cx < 2; cx += 1) assert.ok(!isSolidCell(lcd, bonus.x + cx, bonus.y + cy), 'the bonus must not look like a wall');
  }
  assert.ok(!isSolidCell(lcd, food.x, food.y), 'the food must not look like a wall');
});

test('the bonus blinks during its last 8 steps to warn that it is about to vanish', () => {
  const sim = startWithBonus();
  const { x, y } = sim.state().bonus;
  const visible = () => litCount(renderFrame(sim.game), x * 3, FIELD_Y + y * 3, x * 3 + 5, FIELD_Y + y * 3 + 5) > 0;
  const early = [];
  const late = [];
  for (let step = 0; step < 28; step += 1) {
    (sim.state().bonus.remaining > 8 ? early : late).push(visible());
    wander(sim);
  }
  assert.equal(early.length, 20);
  assert.ok(early.every(Boolean), 'the bonus is steady while there is plenty of time');
  assert.ok(late.includes(true) && late.includes(false), 'and blinks at the end');
});

test('the HUD shows the score and L<level>; the bonus bar shrinks with the remaining time and vanishes with it', () => {
  const level1 = renderFrame(createGame({ level: 1 }, { seed: 7 }));
  const level2 = renderFrame(createGame({ level: 2 }, { seed: 7 }));
  assert.equal(region(level1, 0, 12, 83, 47), region(level2, 0, 12, 83, 47), 'the field does not depend on the level');
  assert.equal(region(level1, 0, 0, 60, 10), region(level2, 0, 0, 60, 10), 'neither does the left of the HUD');
  assert.notEqual(region(level1, 70, 0, 83, 10), region(level2, 70, 0, 83, 10), 'the level label at the right: L1 / L2');
  assert.ok(litCount(level1, 1, 2, 5, 8) > 0, 'the score starts at the left edge, in the 5x7 font');
  assert.equal(litCount(level1, 31, 0, 69, 10), 0, 'no bar without a bonus');

  const sim = startWithBonus({ seed: 6 });
  assert.notEqual(region(renderFrame(sim.game), 0, 0, 30, 10), region(level1, 0, 0, 30, 10), 'the score changes the HUD');
  const bars = [];
  for (let step = 0; step < 28; step += 1) {
    if (step === 0 || step === 14 || step === 27) bars.push(litCount(renderFrame(sim.game), 31, 0, 69, 10));
    wander(sim);
  }
  assert.ok(bars[0] > bars[1] && bars[1] > bars[2] && bars[2] > 0, `bar pixels shrink with the time left: ${bars}`);
  assert.equal(litCount(renderFrame(sim.game), 31, 0, 69, 10), 0, 'the bar disappears with the bonus');
});

test('the food blinks but stays readable, and the animation depends on elapsed time, not on the frame size', () => {
  const game = startState();
  const { food } = game.getState();
  const patterns = new Set();
  for (let elapsed = 0; elapsed < 1000; elapsed += 50) {
    const lcd = renderFrame(game);
    const pixels = litCount(lcd, food.x * 3, FIELD_Y + food.y * 3, food.x * 3 + 2, FIELD_Y + food.y * 3 + 2);
    assert.ok(pixels >= 4, `the food stays visible at ${elapsed} ms`);
    patterns.add(region(lcd, food.x * 3, FIELD_Y + food.y * 3, food.x * 3 + 2, FIELD_Y + food.y * 3 + 2));
    game.update(50);
  }
  assert.equal(game.getState().food.x, food.x, 'the food was not eaten meanwhile');
  assert.ok(patterns.size >= 2, 'the food sprite animates');

  const fine = startState();
  const coarse = startState();
  run(fine, 1000, 16);
  run(coarse, 1000, 100);
  assert.equal(renderFrame(fine).toAscii(), renderFrame(coarse).toAscii());
});

test('the head opens its mouth toward food right ahead, and a crash turns it into an X', () => {
  const ahead = seedWhere(({ food }) => food.y === 6 && (food.x === 13 || food.x === 14));
  const hungry = renderFrame(createGame({}, { seed: ahead }));
  const calm = renderFrame(startState());
  assert.equal(litCount(hungry, 36, 30, 38, 32), 7, 'the mouth is open: one head pixel less');
  assert.equal(hungry.get(38, 31), 0, 'in front of the head');
  assert.equal(litCount(calm, 36, 30, 38, 32), 8);

  const sim = start({ maze: 1, seed: quietSeed });
  sim.step(14);
  const alive = renderFrame(sim.game);
  assert.equal(sim.game.isOver(), false);
  sim.step();
  const dead = renderFrame(sim.game);
  assert.equal(sim.game.isOver(), true);
  assert.notEqual(alive.toAscii(), dead.toAscii());
  const [hx, hy] = [26 * 3, FIELD_Y + 6 * 3];
  assert.equal(litCount(alive, hx, hy, hx + 2, hy + 2), 8);
  assert.equal(litCount(dead, hx, hy, hx + 2, hy + 2), 5, 'X');
  assert.equal(dead.get(hx + 1, hy + 1), 1);
  assert.equal(dead.get(hx + 1, hy), 0);
});

test('mazes 1-5 keep the rules: border box, free start corridor, 70% free, connected, 2x2 room for a bonus', () => {
  assert.equal(wallsOf(0).size, 0, 'maze 0 draws no walls at all');
  const open = renderFrame(startState());
  for (const [name, lit] of Object.entries({
    top: litCount(open, 0, FIELD_Y, 83, FIELD_Y),
    bottom: litCount(open, 0, 47, 83, 47),
    left: litCount(open, 0, FIELD_Y, 0, 47),
    right: litCount(open, 83, FIELD_Y, 83, 47),
  })) assert.equal(lit, 0, `maze 0 has no border on the ${name} edge`);

  const border = new Set();
  for (let x = 0; x < COLS; x += 1) border.add(key(x, 0)).add(key(x, ROWS - 1));
  for (let y = 0; y < ROWS; y += 1) border.add(key(0, y)).add(key(COLS - 1, y));
  assert.deepEqual([...wallsOf(1)].sort(), [...border].sort(), 'maze 1 is exactly the wall around the field');

  const counts = [];
  for (let maze = 1; maze <= 5; maze += 1) {
    const walls = wallsOf(maze);
    for (const cell of border) assert.ok(walls.has(cell), `maze ${maze}: border wall ${cell}`);
    for (let x = 9; x <= 20; x += 1) assert.ok(!walls.has(key(x, 6)), `maze ${maze}: start corridor blocked at ${x}`);

    let interiorFree = 0;
    for (let y = 1; y < ROWS - 1; y += 1) {
      for (let x = 1; x < COLS - 1; x += 1) if (!walls.has(key(x, y))) interiorFree += 1;
    }
    assert.ok(interiorFree >= 0.7 * 26 * 10, `maze ${maze}: only ${interiorFree}/260 interior cells are free`);

    const free = [];
    for (let y = 0; y < ROWS; y += 1) for (let x = 0; x < COLS; x += 1) if (!walls.has(key(x, y))) free.push({ x, y });
    const reached = new Set([key(12, 6)]);
    const pending = [{ x: 12, y: 6 }];
    while (pending.length > 0) {
      const cell = pending.pop();
      for (const direction of Object.keys(DELTA)) {
        const next = { x: cell.x + DELTA[direction].x, y: cell.y + DELTA[direction].y };
        if (next.x < 0 || next.y < 0 || next.x >= COLS || next.y >= ROWS) continue;
        if (walls.has(key(next.x, next.y)) || reached.has(key(next.x, next.y))) continue;
        reached.add(key(next.x, next.y));
        pending.push(next);
      }
    }
    assert.equal(reached.size, free.length, `maze ${maze}: all free cells must be 4-connected`);

    const roomy = free.some(({ x, y }) => [[1, 0], [0, 1], [1, 1]].every(([dx, dy]) => !walls.has(key(x + dx, y + dy)) && x + dx < COLS && y + dy < ROWS));
    assert.ok(roomy, `maze ${maze}: no free 2x2 spot for the bonus`);

    const deadEnds = free.filter(({ x, y }) => Object.values(DELTA).filter((d) => walls.has(key(x + d.x, y + d.y))).length >= 3);
    assert.deepEqual(deadEnds, [], `maze ${maze}: a dead-end cell would make food impossible to collect`);
    counts.push(walls.size);
  }
  for (let i = 1; i < counts.length; i += 1) {
    assert.ok(counts[i] >= counts[i - 1] + 8, `maze ${i + 1} must be clearly harder (more walls) than maze ${i}: ${counts}`);
  }
});

test('food and bonus never appear on walls, the snake or each other, in any maze', () => {
  for (let maze = 0; maze <= 5; maze += 1) {
    const walls = wallsOf(maze);
    const covered = new Set();
    for (let seed = 1; seed <= 150; seed += 1) {
      const state = createGame({ maze }, { seed }).getState();
      assertInvariants(state, walls);
      covered.add(key(state.food.x, state.food.y));
    }
    assert.ok(covered.size >= 60, `maze ${maze}: food positions look too uniform (${covered.size})`);

    const sim = start({ maze, seed: 31 });
    eatFoods(sim, 5);
    assert.equal(sim.state().bonus?.remaining, 28, `maze ${maze}: bonus after the 5th food`);
    assertInvariants(sim.state(), walls);
  }
});

test('fuzz: thousands of random keys and updates keep every invariant, across all levels and mazes', () => {
  const rng = createRng(20240607);
  const noise = ['0', '1', '3', '5', '7', '9', '*', '#', 'x', ''];
  const seen = {};
  let actions = 0;
  let games = 0;

  for (let maze = 0; maze <= 5; maze += 1) {
    const walls = wallsOf(maze);
    for (let level = 1; level <= 9; level += 1) {
      // A third of the games get purely random keys; the rest follow an autopilot that occasionally slips.
      const chaotic = (maze + level) % 3 === 0;
      const length = chaotic ? 160 : 450;
      const fresh = () => {
        games += 1;
        return createGame({ level, maze }, { seed: rng.range(1, 1e6) });
      };
      let game = fresh();
      let previous = game.getState();

      for (let i = 0; i < length; i += 1) {
        const roll = rng.next();
        if (roll < 0.4) game.update(rng.range(1, 100));
        else if (roll < 0.92) {
          const state = game.getState();
          const planned = chaotic ? null : planMove(state, walls, state.bonus ? bonusGoal(state) : foodGoal(state));
          game.input(KEY[planned && rng.next() < 0.97 ? planned : rng.pick(Object.keys(KEY))]);
        } else game.input(rng.pick(noise));
        actions += 1;

        for (const event of game.drainEvents()) {
          assert.ok(meta.sounds[event.type], `event ${event.type} has no sound`);
          seen[event.type] = (seen[event.type] ?? 0) + 1;
        }
        const state = game.getState();
        assertInvariants(state, walls, previous);
        assert.equal(game.isOver(), state.over);
        assert.equal(game.getScore(), state.score);
        if (i % 25 === 0) renderFrame(game);

        if (state.over) {
          game.update(50);
          game.input('2');
          assert.deepEqual(game.getState(), state, 'no-op after the end');
          renderFrame(game);
          game = fresh();
          previous = game.getState();
        } else previous = state;
      }
    }
  }
  assert.ok(actions >= 3000, `only ${actions} actions`);
  assert.ok(games > 54, 'finished games should have been restarted');
  for (const type of ['eat', 'bonus-spawn', 'bonus-eat', 'crash']) {
    assert.ok(seen[type] > 0, `fuzzing never produced ${type}: ${JSON.stringify(seen)}`);
  }
});
