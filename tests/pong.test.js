import assert from 'node:assert/strict';
import test from 'node:test';
import { createGame } from '../src/games/pong.js';
import { renderFrame, run } from './helpers.js';

test('the paddle stays inside the court and a serve can wait or start with 5', () => {
  const game = createGame();
  for (let i = 0; i < 30; i += 1) game.input('2');
  assert.equal(game.getState().player.y, 9);
  for (let i = 0; i < 30; i += 1) game.input('8');
  assert.equal(game.getState().player.y, 37);
  const ball = game.getState().ball;
  run(game, 599);
  assert.deepEqual(game.getState().ball, ball);
  assert.ok(game.getState().serving > 0);
  run(game, 1);
  assert.equal(game.getState().serving, 0);
  run(game, 40);
  assert.equal(game.getState().ball.x, ball.x - 1);
  const fast = createGame();
  fast.input('5');
  run(fast, 40);
  assert.equal(fast.getState().ball.x, 40);
  renderFrame(game);
});

test('a tracking paddle can win a first-to-five match and receives rally points', () => {
  const game = createGame({}, { seed: 13 });
  for (let i = 0; i < 30000 && !game.isOver(); i += 1) {
    const state = game.getState();
    if (state.serving > 0) game.input('5');
    if (state.ball.dx < 0) {
      for (let move = 0; move < 15 && Math.abs(game.getState().player.y + 5 - state.ball.y - 1) > 2; move += 1) {
        game.input(game.getState().player.y + 5 > state.ball.y + 1 ? '2' : '8');
      }
    }
    game.update(40);
    if (i % 100 === 0) renderFrame(game);
  }
  const state = game.getState();
  assert.equal(state.won, true);
  assert.equal(state.playerScore, 5);
  assert.ok(state.hits > 0 && state.opponentScore < 5);
  assert.equal(game.getScore(), 500 + state.hits);
  renderFrame(game);
});

test('missing the left paddle ends the match at five opponent points', () => {
  const game = createGame({}, { seed: 9 });
  for (let i = 0; i < 30000 && !game.isOver(); i += 1) {
    const state = game.getState();
    game.input('5');
    if (state.ball.dx < 0) for (let move = 0; move < 15; move += 1) game.input(state.ball.y < 28 ? '8' : '2');
    game.update(40);
  }
  assert.equal(game.getState().opponentScore, 5);
  assert.equal(game.getState().won, false);
  renderFrame(game);
  const final = game.getState();
  game.input('2');
  run(game, 1000);
  assert.deepEqual(game.getState(), final);
});
