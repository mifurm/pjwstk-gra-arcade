import assert from 'node:assert/strict';
import test from 'node:test';
import { createGame } from '../src/games/breakout.js';
import { createRng } from '../src/rng.js';
import { renderFrame } from './helpers.js';

const STEP = [40, 30, 20];

test('the ball follows the ready paddle, launches and destroys bricks for points', () => {
  const game = createGame({}, { seed: 1 });
  const ready = renderFrame(game).toAscii();
  game.input('4');
  assert.equal(game.getState().paddle.x, 31);
  assert.equal(game.getState().ball.x, 38);
  game.input('5');
  assert.equal(game.getState().launched, true);
  for (let i = 0; i < 150 && game.getScore() === 0; i += 1) game.update(40);
  assert.ok(game.getState().bricks.length < 24);
  assert.equal(game.getScore(), (24 - game.getState().bricks.length) * 10);
  assert.notEqual(renderFrame(game).toAscii(), ready);
});

test('missing returns the ball but not the bricks or score, and three misses end the game', () => {
  const game = createGame({}, { seed: 5 });
  for (let life = 3; life > 0; life -= 1) {
    game.input('5');
    for (let i = 0; i < 5000 && game.getState().lives === life; i += 1) {
      const state = game.getState();
      if (state.ball.dy > 0) {
        const key = state.ball.x < 42 ? '6' : '4';
        for (let j = 0; j < 30; j += 1) game.input(key);
      }
      const before = game.getState();
      game.update(STEP[before.level - 1]);
      if (game.getState().lives < life) {
        assert.deepEqual(game.getState().bricks, before.bricks);
        assert.equal(game.getScore(), before.score);
      }
    }
    assert.equal(game.getState().lives, life - 1);
    assert.equal(game.getState().launched, false);
    renderFrame(game);
  }
  assert.equal(game.isOver(), true);
  assert.equal(game.getState().won, false);
});

test('a paddle pilot can clear all three boards and win with level-weighted scoring', () => {
  const game = createGame({}, { seed: 7 });
  const rng = createRng(41);
  let offset = 0;
  for (let i = 0; i < 30000 && !game.isOver(); i += 1) {
    const state = game.getState();
    if (!state.launched) game.input('5');
    const target = state.ball.x + 1 + offset;
    if (Math.abs(target - (state.paddle.x + 8)) > 1) game.input(target < state.paddle.x + 8 ? '4' : '6');
    game.update(STEP[state.level - 1]);
    const after = game.getState();
    if (state.ball.dy > 0 && after.ball.dy < 0 && after.ball.y === 42) offset = rng.pick([-6, -3, 0, 3, 6]);
    if (i % 100 === 0) renderFrame(game);
  }
  assert.equal(game.getState().won, true);
  assert.equal(game.getState().bricks.length, 0);
  assert.equal(game.getScore(), 24 * 10 * (1 + 2 + 3));
  renderFrame(game);
});
