import assert from 'node:assert/strict';
import test from 'node:test';
import { createGame } from '../src/games/minesweeper.js';
import { moveCursor, renderFrame } from './helpers.js';

function neighbours(state, index) {
  return state.board.map((_, i) => i).filter((i) =>
    i !== index && Math.abs(i % state.cols - index % state.cols) <= 1 &&
    Math.abs(Math.floor(i / state.cols) - Math.floor(index / state.cols)) <= 1,
  );
}

test('flags block revealing and every first-click neighbourhood is safe for every mine count', () => {
  for (const mines of [5, 8, 10]) {
    for (const first of [0, 7, 19, 32, 39]) {
      const game = createGame({ mines }, { seed: 17 });
      moveCursor(game, first);
      game.input('*');
      game.input('5');
      assert.equal(game.getState().started, false);
      game.input('*');
      game.input('5');
      const state = game.getState();
      assert.equal(state.board.filter((cell) => cell.mine).length, mines);
      for (const i of [first, ...neighbours(state, first)]) assert.equal(state.board[i].mine, false);
      assert.ok(state.revealed > 1, 'the empty opening flood-fills neighbours');
      for (const [i, cell] of state.board.entries()) {
        assert.equal(cell.adjacent, neighbours(state, i).filter((near) => state.board[near].mine).length);
      }
      renderFrame(game);
    }
  }
});

function chordScenario() {
  const game = createGame({ mines: 10 }, { seed: 9 });
  game.input('5');
  const state = game.getState();
  const index = state.board.findIndex((cell, i) => cell.revealed && cell.adjacent > 0 &&
    neighbours(state, i).some((near) => !state.board[near].mine && !state.board[near].revealed));
  assert.ok(index >= 0, 'the scripted board has a numbered frontier');
  return { game, state, index, nearby: neighbours(state, index) };
}

test('correct flags chord open neighbours; a false flag exposes a mine and loses', () => {
  const good = chordScenario();
  for (const i of good.nearby.filter((near) => good.state.board[near].mine)) {
    moveCursor(good.game, i);
    good.game.input('*');
  }
  const before = good.game.getState().revealed;
  moveCursor(good.game, good.index);
  good.game.input('5');
  assert.ok(good.game.getState().revealed > before);
  assert.equal(good.game.getState().won || !good.game.isOver(), true);
  renderFrame(good.game);

  const bad = chordScenario();
  const mines = bad.nearby.filter((i) => bad.state.board[i].mine);
  const falseFlag = bad.nearby.find((i) => !bad.state.board[i].mine && !bad.state.board[i].revealed);
  for (const i of [...mines.slice(1), falseFlag]) {
    moveCursor(bad.game, i);
    bad.game.input('*');
  }
  moveCursor(bad.game, bad.index);
  bad.game.input('5');
  assert.equal(bad.game.isOver(), true);
  assert.equal(bad.game.getState().won, false);
  renderFrame(bad.game);
});

test('revealing safe cells wins; revealing a mine loses and both terminal boards stay frozen', () => {
  for (const win of [true, false]) {
    const game = createGame({ mines: 8 }, { seed: 3 });
    game.input('5');
    const board = game.getState().board;
    for (const [i, cell] of board.entries()) {
      if (game.isOver() || (win ? cell.mine : !cell.mine)) continue;
      moveCursor(game, i);
      game.input('5');
      renderFrame(game);
    }
    assert.equal(game.isOver(), true);
    assert.equal(game.getState().won, win);
    if (win) {
      assert.equal(game.getState().revealed, 32);
      assert.equal(game.getScore(), 32 * 5 + 100);
    }
    const final = game.getState();
    game.input('*');
    game.update(100);
    assert.deepEqual(game.getState(), final);
  }
});
