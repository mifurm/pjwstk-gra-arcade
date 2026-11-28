import assert from 'node:assert/strict';
import test from 'node:test';
import { createGame as createSnake } from '../src/games/snake.js';
import { createGame as createTetris } from '../src/games/tetris.js';
import { createGame as createWolfHare } from '../src/games/wolf-hare.js';

function createCanvasContext() {
  return {
    fillStyle: '',
    font: '',
    textAlign: '',
    textBaseline: '',
    fillRect(x, y, width, height) {
      assert.ok(x >= 0 && y >= 0, `rectangle starts outside the screen: ${x}, ${y}`);
      assert.ok(width > 0 && height > 0, 'rectangle must have a positive size');
      assert.ok(x + width <= 84 && y + height <= 48, 'rectangle exceeds 84x48 LCD');
    },
    fillText() {},
  };
}

function withFixedRandom(value, action) {
  const originalRandom = Math.random;
  Math.random = () => value;
  try {
    return action();
  } finally {
    Math.random = originalRandom;
  }
}

function moveWolfToPosition(game, position) {
  const { wolfPosition } = game.getState();
  const column = wolfPosition % 2;
  const row = Math.floor(wolfPosition / 2);
  const targetColumn = position % 2;
  const targetRow = Math.floor(position / 2);
  if (column !== targetColumn) game.input(targetColumn === 0 ? 'left' : 'right');
  if (row !== targetRow) game.input(targetRow === 0 ? 'up' : 'down');
}

test('all games expose score/status and render within the 84x48 display', () => {
  const games = [createSnake(), createTetris(), createWolfHare()];

  for (const game of games) {
    assert.ok(game.title);
    assert.equal(game.getScore(), 0);
    assert.equal(game.getStatus().over, false);
    assert.ok(game.getTickMs() > 0);
    assert.equal(typeof game.getState, 'function');
    game.render(createCanvasContext());
  }
});

test('snake rejects a reverse turn, grows on food, speeds up, and ends at a wall', () => {
  const game = createSnake();
  const initialState = game.getState();
  const initialFood = initialState.food;

  initialState.snake[0].x = -100;
  assert.notEqual(game.getState().snake[0].x, -100, 'state snapshots must not mutate the game');

  game.input('left');
  game.step();
  assert.deepEqual(game.getState().snake[0], { x: 8, y: 3 });
  assert.equal(game.getState().direction.x, 1, 'a direct reversal must be ignored');

  game.restart();
  const start = game.getState();
  const food = start.food;
  const blockers = new Set(start.snake.slice(1).map(({ x, y }) => `${x},${y}`));
  const options = [
    { action: 'up', x: 0, y: -1 },
    { action: 'right', x: 1, y: 0 },
    { action: 'down', x: 0, y: 1 },
    { action: 'left', x: -1, y: 0 },
  ];
  const queue = [{
    x: start.snake[0].x,
    y: start.snake[0].y,
    dx: start.direction.x,
    dy: start.direction.y,
    path: [],
  }];
  const visited = new Set();
  let route;

  while (queue.length > 0) {
    const node = queue.shift();
    if (node.x === food.x && node.y === food.y) {
      route = node.path;
      break;
    }

    for (const option of options) {
      if (option.x === -node.dx && option.y === -node.dy) continue;
      const x = node.x + option.x;
      const y = node.y + option.y;
      const key = `${x},${y},${option.x},${option.y}`;
      if (
        x < 0 || x >= 14 || y < 0 || y >= 6
        || blockers.has(`${x},${y}`)
        || visited.has(key)
      ) continue;
      visited.add(key);
      queue.push({
        x,
        y,
        dx: option.x,
        dy: option.y,
        path: [...node.path, option.action],
      });
    }
  }

  assert.ok(route, `seeded food should be reachable (food at ${food.x},${food.y})`);
  for (const direction of route) {
    game.input(direction);
    game.step();
  }
  assert.equal(game.getScore(), 1);
  assert.equal(game.getState().snake.length, 4);
  assert.ok(game.getTickMs() < 180, 'speed should increase with score');
  assert.notDeepEqual(game.getState().food, initialFood);

  game.restart();
  for (let step = 0; step < 7; step += 1) game.step();
  assert.equal(game.getStatus().over, true);
  game.input('confirm');
  assert.equal(game.getStatus().over, false);
  assert.equal(game.getScore(), 0);
});

test('tetris clears a completed row, scores it, and returns independent snapshots', () => {
  withFixedRandom(0, () => {
    const game = createTetris();
    const snapshot = game.getState();
    snapshot.board[0][0] = 'changed';
    assert.equal(game.getState().board[0][0], null);

    assert.equal(game.getState().current.type, 'I');
    for (let step = 0; step < 3; step += 1) game.input('left');
    game.input('confirm');

    assert.equal(game.getState().current.type, 'L');
    game.input('right');
    game.input('confirm');

    assert.equal(game.getState().current.type, 'J');
    for (let step = 0; step < 4; step += 1) game.input('right');
    game.input('confirm');

    assert.equal(game.getState().lines, 1);
    assert.ok(game.getScore() >= 40, 'a cleared row must award points');
    game.render(createCanvasContext());
  });
});

test('tetris soft drop, hard drop, pause, top-out, and restart behave correctly', () => {
  withFixedRandom(0, () => {
    const game = createTetris();
    const initialY = game.getState().current.y;
    game.input('down');
    assert.equal(game.getState().current.y, initialY + 1);
    assert.equal(game.getScore(), 1);

    game.input('pause');
    const pausedY = game.getState().current.y;
    game.step();
    assert.equal(game.getState().current.y, pausedY);
    game.input('pause');

    for (let drop = 0; drop < 100 && !game.getStatus().over; drop += 1) {
      game.input('confirm');
    }
    assert.equal(game.getStatus().over, true, 'stacking pieces should eventually top out');
    game.restart();
    assert.equal(game.getStatus().over, false);
    assert.equal(game.getScore(), 0);
  });
});

test('wolf catches eggs on four two-axis positions for points and increasing speed', () => {
  const game = createWolfHare();

  for (let step = 0; step < 16; step += 1) game.step();
  const egg = game.getState().eggs[0];
  assert.ok(egg, 'an egg should spawn after the initial interval');
  const snapshot = game.getState();
  snapshot.eggs[0].track = -1;
  assert.equal(game.getState().eggs[0].track, egg.track, 'state snapshots must be isolated');

  moveWolfToPosition(game, egg.track);
  for (let step = 0; step < 30 && game.getScore() === 0; step += 1) game.step();

  assert.equal(game.getScore(), 1);
  assert.equal(game.getState().misses, 0);
  assert.ok(game.getTickMs() < 125, 'game speed should increase after successful catches');
});

test('wolf ends after three missed eggs and can restart', () => {
  const game = createWolfHare();

  for (let step = 0; step < 500 && !game.getStatus().over; step += 1) {
    const occupiedPositions = new Set(game.getState().eggs.map(({ track }) => track));
    const safePosition = [0, 1, 2, 3].find((position) => !occupiedPositions.has(position));
    assert.notEqual(safePosition, undefined, 'at least one of four positions must remain safe');
    moveWolfToPosition(game, safePosition);
    game.step();
  }

  assert.ok(game.getState().misses >= 3);
  assert.ok(game.getState().penaltyHalfPoints >= 6);
  assert.equal(game.getStatus().over, true);
  game.input('confirm');
  assert.equal(game.getStatus().over, false);
  assert.equal(game.getScore(), 0);
  assert.equal(game.getState().misses, 0);
});

test('the hare appears in its house and halves the penalty for a missed egg', () => {
  const game = createWolfHare();
  let observedHareMiss = false;

  for (let step = 0; step < 200 && !observedHareMiss; step += 1) {
    const state = game.getState();
    const nextTick = state.ticks + 1;
    const hareWillAppear = nextTick % 80 >= 48 && nextTick % 80 < 64;
    const eggNearCatch = state.eggs.find((egg) => egg.progress >= 0.9);

    if (hareWillAppear && eggNearCatch) {
      moveWolfToPosition(game, (eggNearCatch.track + 1) % 4);
      const penaltyBefore = game.getState().penaltyHalfPoints;
      game.step();
      const penaltyAfter = game.getState().penaltyHalfPoints;
      if (penaltyAfter > penaltyBefore) {
        assert.equal(penaltyAfter - penaltyBefore, 1);
        observedHareMiss = true;
      }
      continue;
    }

    if (eggNearCatch) {
      moveWolfToPosition(game, eggNearCatch.track);
    } else {
      const activePositions = new Set(state.eggs.map(({ track }) => track));
      const safePosition = [0, 1, 2, 3].find((position) => !activePositions.has(position));
      moveWolfToPosition(game, safePosition);
    }
    game.step();
  }

  assert.equal(observedHareMiss, true, 'the hare should reduce a missed-egg penalty to half a mark');
  assert.equal(game.getState().hareVisible, true);
  game.render(createCanvasContext());
});
