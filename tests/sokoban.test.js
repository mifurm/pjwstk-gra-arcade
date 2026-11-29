import assert from 'node:assert/strict';
import test from 'node:test';
import { createGame } from '../src/games/sokoban.js';
import { press, renderFrame, run } from './helpers.js';

test('blocked pushes are ignored, and undo restores the box, player and move counters', () => {
  const blocked = createGame({ level: 5 });
  const initial = blocked.getState();
  blocked.input('6');
  assert.deepEqual(blocked.getState(), initial, 'two adjacent boxes cannot be pushed');
  const game = createGame();
  press(game, '6', '6');
  assert.deepEqual(game.getState().boxes, [{ x: 5, y: 2 }]);
  assert.equal(game.getState().pushes, 1);
  game.input('*');
  assert.deepEqual(game.getState().player, { x: 3, y: 2 });
  assert.deepEqual(game.getState().boxes, [{ x: 4, y: 2 }]);
  assert.equal(game.getState().moves, 1);
  assert.equal(game.getState().pushes, 0);
  press(game, '4', '4');
  const atWall = game.getState();
  game.input('4');
  assert.deepEqual(game.getState(), atWall);
  renderFrame(game);
});

test('all five original puzzles are solvable, score cumulatively and wait 600 ms between levels', () => {
  const routes = [
    '666',
    '2862',
    '28866622',
    '2288442288666622',
    '2686668844442666862',
  ];
  const game = createGame();
  let score = 0;
  for (const [i, route] of routes.entries()) {
    const selected = createGame({ level: i + 1 });
    assert.deepEqual(selected.getState().boxes, game.getState().boxes);
    press(game, ...route);
    score += 100 + Math.max(0, 50 - route.length);
    assert.equal(game.getState().placed, game.getState().boxes.length, `level ${i + 1}`);
    assert.equal(game.getScore(), score);
    renderFrame(game);
    if (i < routes.length - 1) {
      const solved = game.getState();
      game.input('*');
      game.input('6');
      assert.deepEqual(game.getState(), solved);
      run(game, 599);
      assert.equal(game.getState().level, i + 1);
      run(game, 1);
      assert.equal(game.getState().level, i + 2);
      assert.equal(game.getState().moves, 0);
      assert.equal(game.getState().canUndo, false);
    }
  }
  assert.equal(game.getState().won, true);
  const final = game.getState();
  game.input('*');
  run(game, 1000);
  assert.deepEqual(game.getState(), final);
});

test('undo retains exactly the most recent 64 successful moves', () => {
  const game = createGame();
  for (let i = 0; i < 20; i += 1) press(game, '2', '6', '8', '4');
  assert.equal(game.getState().moves, 80);
  for (let i = 0; i < 64; i += 1) game.input('*');
  assert.equal(game.getState().moves, 16);
  const exhausted = game.getState();
  game.input('*');
  assert.deepEqual(game.getState(), exhausted);
});
