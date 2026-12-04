import assert from 'node:assert/strict';
import test from 'node:test';
import { createGame } from '../src/games/bantumi.js';
import { createRng } from '../src/rng.js';
import { renderFrame, run } from './helpers.js';

test('Bantumi starts with six four-stone pits, sowing grants an extra turn at the player store', () => {
  const game = createGame({ level: 2 });
  assert.deepEqual(game.getState().board, [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
  game.input('6');
  game.input('6');
  game.input('5');
  const state = game.getState();
  assert.equal(state.board[6], 1);
  assert.equal(state.turn, 'player');
  assert.equal(state.moves, 1);
  assert.ok(game.drainEvents().some((event) => event.type === 'extra'));
});

test('the phone waits 500 ms and the three levels use the seeded state reproducibly', () => {
  for (const level of [1, 2, 3]) {
    const game = createGame({ level }, { seed: 23 });
    game.input('5');
    assert.equal(game.getState().turn, 'ai');
    run(game, 499);
    assert.equal(game.getState().moves, 1);
    assert.equal(game.getState().turn, 'ai');
    run(game, 1);
    assert.equal(game.getState().moves, 2);
    assert.equal(game.getState().board.reduce((sum, stones) => sum + stones, 0), 48);
    assert.notEqual(renderFrame(game).toAscii(), '');
  }
  const replay = (seed) => {
    const game = createGame({ level: 3 }, { seed });
    const states = [];
    for (let move = 0; move < 12 && !game.isOver(); move += 1) {
      game.input('5');
      run(game, 500);
      states.push(game.getState());
    }
    return states;
  };
  assert.deepEqual(replay(71), replay(71));
});

test('a complete seeded match conserves 48 stones, captures, sweeps and renders both languages', () => {
  const game = createGame({ level: 1 }, { seed: 12 });
  const rng = createRng(88);
  let sawCapture = false;
  for (let guard = 0; guard < 2000 && !game.isOver(); guard += 1) {
    const state = game.getState();
    if (state.turn === 'player') {
      const legal = state.board.slice(0, 6).flatMap((stones, index) => stones > 0 ? [index] : []);
      const target = rng.pick(legal);
      while (game.getState().cursor !== target) {
        const cursor = game.getState().cursor;
        game.input(target < cursor ? '4' : '6');
      }
      game.input('5');
    } else {
      game.update(100);
    }
    sawCapture ||= game.drainEvents().some((event) => event.type === 'capture');
    const current = game.getState();
    assert.equal(current.board.reduce((sum, stones) => sum + stones, 0), 48);
    assert.ok(current.board.every((stones) => Number.isInteger(stones) && stones >= 0));
    assert.ok(renderFrame(game, 'pl').countOn() > 20);
    const english = renderFrame(game, 'en');
    assert.ok(english.countOn() > 20);
  }
  assert.ok(game.isOver());
  assert.equal(game.getState().won, game.getState().score > game.getState().opponentScore);
  assert.ok(game.getState().board.slice(0, 6).every((stones) => stones === 0));
  assert.ok(game.getState().board.slice(7, 13).every((stones) => stones === 0));
  assert.ok(sawCapture);
  const final = game.getState();
  game.input('5');
  run(game, 1000);
  assert.deepEqual(game.getState(), final);
});
