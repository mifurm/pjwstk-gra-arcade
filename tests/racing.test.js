import assert from 'node:assert/strict';
import test from 'node:test';
import { createGame } from '../src/games/racing.js';
import { renderFrame, run } from './helpers.js';

function dodge(game) {
  const state = game.getState();
  const danger = state.traffic.find((car) => car.y >= 27 && car.y < 46 && car.lane === state.lane);
  if (danger) game.input(state.lane === 0 ? '6' : '4');
}

test('lane changes stay on the road, passing scores and speed increases at 300 px', () => {
  const game = createGame({}, { seed: 9 });
  for (let i = 0; i < 10; i += 1) game.input('4');
  assert.equal(game.getState().lane, 0);
  for (let i = 0; i < 10; i += 1) game.input('6');
  assert.equal(game.getState().lane, 2);
  for (let i = 0; i < 299 && !game.isOver(); i += 1) {
    dodge(game);
    game.update(80);
    renderFrame(game);
  }
  assert.equal(game.getState().distance, 299);
  assert.ok(game.getState().passed > 0);
  assert.equal(game.getScore(), 299 + game.getState().passed * 25);
  dodge(game);
  game.update(80);
  assert.equal(game.getState().level, 2);
  dodge(game);
  game.update(74);
  assert.equal(game.getState().distance, 300);
  game.update(1);
  assert.equal(game.getState().distance, 301);
});

test('a collision ends the run and no subsequent key or frame changes it', () => {
  const game = createGame({}, { seed: 3 });
  for (let i = 0; i < 100 && !game.isOver(); i += 1) {
    const target = game.getState().traffic[0];
    if (target) {
      while (game.getState().lane !== target.lane) game.input(game.getState().lane < target.lane ? '6' : '4');
    }
    game.update(80);
  }
  assert.equal(game.isOver(), true);
  assert.ok(game.drainEvents().some((event) => event.type === 'crash'));
  renderFrame(game);
  const final = game.getState();
  game.input('4');
  run(game, 1000);
  assert.deepEqual(game.getState(), final);
});
