import assert from 'node:assert/strict';
import test from 'node:test';
import { createGame } from '../src/games/space-impact.js';
import { renderFrame, run } from './helpers.js';

test('ship bounds, fire cooldown and held-fire limits', () => {
  const game = createGame();
  for (const key of ['4', '2']) for (let i = 0; i < 60; i += 1) game.input(key);
  assert.deepEqual(game.getState().player, { x: 1, y: 10 });
  for (let i = 0; i < 10; i += 1) game.input('5');
  assert.equal(game.getState().bullets.length, 1);
  run(game, 199);
  game.input('5');
  assert.equal(game.getState().bullets.length, 1);
  run(game, 1);
  game.input('5');
  assert.equal(game.getState().bullets.length, 2);
  for (const key of ['6', '8']) for (let i = 0; i < 60; i += 1) game.input(key);
  assert.deepEqual(game.getState().player, { x: 75, y: 42 });
  renderFrame(game);
});

test('a steering pilot hits enemies, scores and advances the wave level', () => {
  const game = createGame({}, { seed: 11 });
  const seen = new Set();
  for (let i = 0; i < 5000 && game.getState().kills < 10 && !game.isOver(); i += 1) {
    const state = game.getState();
    const enemy = state.enemies.reduce((nearest, next) => !nearest || next.x < nearest.x ? next : nearest, null);
    if (enemy) {
      for (let move = 0; move < 20 && Math.abs(game.getState().player.y - enemy.y) > 1; move += 1) {
        game.input(game.getState().player.y > enemy.y ? '2' : '8');
      }
    }
    game.input('5');
    game.update(40);
    for (const event of game.drainEvents()) seen.add(event.type);
    renderFrame(game);
  }
  assert.equal(game.getState().kills, 10);
  assert.equal(game.getScore(), 100);
  assert.equal(game.getState().level, 2);
  assert.ok(seen.has('hit') && seen.has('level'));
  assert.equal(game.isOver(), false);
});

test('escaped enemies cost lives and game over freezes the simulation', () => {
  const game = createGame({}, { seed: 3 });
  run(game, 20000);
  assert.equal(game.isOver(), true);
  assert.equal(game.getState().lives, 0);
  renderFrame(game);
  const final = game.getState();
  game.input('5');
  run(game, 1000);
  assert.deepEqual(game.getState(), final);
});
