import assert from 'node:assert/strict';
import test from 'node:test';
import { createGame } from '../src/games/pairs.js';
import { moveCursor, renderFrame, run } from './helpers.js';

test('mismatches stay visible for 800 ms, duplicate and third-card reveals are ignored', () => {
  const game = createGame({}, { seed: 7 });
  const deck = game.getState().deck;
  game.input('5');
  game.input('5');
  assert.deepEqual(game.getState().faceUp, [0]);
  assert.equal(game.getState().attempts, 0);
  const first = renderFrame(game).toAscii();
  const other = deck.findIndex((symbol) => symbol !== deck[0]);
  moveCursor(game, other);
  game.input('5');
  assert.equal(game.getState().attempts, 1);
  assert.equal(game.getState().hideIn, 800);
  const third = deck.findIndex((_, i) => i !== 0 && i !== other);
  moveCursor(game, third);
  game.input('5');
  assert.deepEqual(game.getState().faceUp, [0, other]);
  run(game, 799);
  assert.equal(game.getState().faceUp.length, 2);
  assert.equal(game.getState().hideIn, 1);
  run(game, 1);
  assert.deepEqual(game.getState().faceUp, []);
  game.input('5');
  assert.deepEqual(game.getState().faceUp, [third]);
  assert.notEqual(renderFrame(game).toAscii(), first);
});

test('both board sizes can be matched to completion with the attempt bonus', () => {
  for (const pairs of [6, 8]) {
    const game = createGame({ pairs }, { seed: 31 });
    const deck = game.getState().deck;
    for (let symbol = 0; symbol < pairs; symbol += 1) {
      for (const [i, value] of deck.entries()) {
        if (value !== symbol) continue;
        moveCursor(game, i);
        game.input('5');
      }
      renderFrame(game);
    }
    assert.equal(game.getState().won, true);
    assert.equal(game.getState().attempts, pairs);
    assert.equal(game.getScore(), pairs * 100 + (18 - pairs) * 10);
    const final = game.getState();
    game.input('5');
    run(game, 1000);
    assert.deepEqual(game.getState(), final);
  }
});
