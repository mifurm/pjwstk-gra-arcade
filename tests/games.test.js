import assert from 'node:assert/strict';
import test from 'node:test';
import { GAMES } from '../src/games/index.js';
import { createPhone } from '../src/phone.js';
import { createRng } from '../src/rng.js';
import { createStorage } from '../src/storage.js';
import { renderFrame, run } from './helpers.js';

const NEW_GAMES = GAMES.slice(3);
const KEYS = ['2', '4', '5', '6', '8', '*', '1', '3', '7', '9', '0', '#', 'x', 'toString', '__proto__'];
const defaults = (meta) => Object.fromEntries(meta.options.map((option) => [option.id, option.default]));
const variants = (meta) => meta.options.flatMap((option) => option.values.map((value) => ({ ...defaults(meta), [option.id]: value })));
const inside = (point, width = 1, height = 1) => {
  assert.ok(Number.isInteger(point.x) && Number.isInteger(point.y));
  assert.ok(point.x >= 0 && point.x + width <= 84 && point.y >= 0 && point.y + height <= 48);
};

function invariants(id, state) {
  assert.ok(Number.isInteger(state.score) && state.score >= 0);
  if (id === 'space-impact') {
    inside(state.player, 7, 5);
    assert.ok(state.lives >= 0 && state.lives <= 3);
    assert.ok(state.bullets.length <= 5);
    for (const bullet of state.bullets) inside(bullet, 2, 2);
    for (const enemy of state.enemies) inside(enemy, 6, 5);
    for (const blast of state.explosions) inside(blast, 5, 5);
    assert.equal(state.score, state.kills * 10);
  } else if (id === 'breakout') {
    inside(state.ball, 2, 2);
    assert.ok(state.lives >= 0 && state.lives <= 3);
    assert.ok(state.bricks.length <= 24);
    assert.ok(state.paddle.x >= 1 && state.paddle.x + state.paddle.width <= 83);
    assert.equal(new Set(state.bricks.map((brick) => `${brick.x},${brick.y}`)).size, state.bricks.length);
  } else if (id === 'pong') {
    inside(state.ball, 2, 2);
    for (const paddle of [state.player, state.opponent]) assert.ok(paddle.y >= 9 && paddle.y <= 37);
    assert.ok(state.playerScore <= 5 && state.opponentScore <= 5);
    assert.equal(state.score, state.playerScore * 100 + state.hits);
  } else if (id === 'racing') {
    assert.ok(state.lane >= 0 && state.lane <= 2);
    assert.equal(state.score, state.distance + state.passed * 25);
    for (const car of state.traffic) assert.ok(car.lane >= 0 && car.lane <= 2 && car.y >= 10 && car.y < 47);
  } else if (id === 'pairs') {
    assert.ok(state.cursor.x >= 0 && state.cursor.x < state.cols && state.cursor.y >= 0 && state.cursor.y < state.rows);
    assert.equal(state.deck.length, state.pairs * 2);
    for (let symbol = 0; symbol < state.pairs; symbol += 1) assert.equal(state.deck.filter((value) => value === symbol).length, 2);
    assert.equal(state.matched.filter(Boolean).length, state.matchedPairs * 2);
    assert.ok(state.faceUp.length <= 2 && new Set(state.faceUp).size === state.faceUp.length);
    assert.ok(state.faceUp.every((index) => index >= 0 && index < state.deck.length && !state.matched[index]));
    assert.ok(state.hideIn >= 0 && state.hideIn <= 800);
  } else if (id === 'minesweeper') {
    assert.ok(state.cursor.x >= 0 && state.cursor.x < state.cols && state.cursor.y >= 0 && state.cursor.y < state.rows);
    assert.equal(state.board.filter((cell) => cell.mine).length, state.started ? state.mines : 0);
    assert.equal(state.board.filter((cell) => cell.revealed && !cell.mine).length, state.revealed);
    assert.equal(state.board.filter((cell) => cell.flagged).length, state.flags);
    assert.equal(state.score, state.revealed * 5 + (state.won ? 100 : 0));
    assert.ok(state.board.every((cell) => cell.adjacent >= 0 && cell.adjacent <= 8));
  } else if (id === 'sokoban') {
    assert.equal(state.boxes.length, state.goals.length);
    assert.equal(new Set(state.boxes.map((box) => `${box.x},${box.y}`)).size, state.boxes.length);
    for (const point of [state.player, ...state.boxes]) {
      assert.ok(point.x >= 0 && point.x < state.cols && point.y >= 0 && point.y < state.rows);
      assert.equal(state.walls[point.y * state.cols + point.x], false);
    }
    assert.ok(!state.boxes.some((box) => box.x === state.player.x && box.y === state.player.y));
    assert.ok(state.moves >= state.pushes && state.pushes >= 0);
    assert.ok(state.clearIn >= 0 && state.clearIn <= 600);
  } else if (id === 'bantumi') {
    assert.equal(state.board.length, 14);
    assert.equal(state.board.reduce((sum, stones) => sum + stones, 0), 48);
    assert.ok(state.board.every((stones) => Number.isInteger(stones) && stones >= 0));
    assert.ok(state.cursor >= 0 && state.cursor < 6);
    assert.ok(state.aiIn >= 0 && state.aiIn <= 500);
    assert.equal(state.score, state.board[6]);
    assert.equal(state.opponentScore, state.board[13]);
    if (!state.over && state.turn === 'player') assert.ok(state.board.slice(0, 6).some(Boolean));
  }
}

test('all eleven real games open, render, pause and restart through the shared phone shell', () => {
  assert.equal(GAMES.length, 11);
  assert.equal(new Set(GAMES.map((entry) => entry.meta.id)).size, 11);
  for (const [i, entry] of GAMES.entries()) {
    const phone = createPhone({ games: GAMES, storage: createStorage(), seed: 19 });
    if (i < 10) phone.press(String((i + 1) % 10));
    else {
      phone.press('up');
      phone.press('select');
    }
    assert.equal(phone.getSnapshot().screen, 'start');
    assert.equal(phone.getSnapshot().gameId, entry.meta.id);
    renderFrame(phone);
    for (const option of entry.meta.options) {
      phone.press('down');
      phone.press('right');
      renderFrame(phone);
    }
    for (let row = 0; row < entry.meta.options.length; row += 1) phone.press('up');
    phone.press('select');
    phone.update(100);
    renderFrame(phone);
    phone.press('pause');
    const paused = phone.getSnapshot();
    phone.update(100);
    phone.press('5');
    assert.deepEqual(phone.getSnapshot(), paused);
    renderFrame(phone);
    phone.press('pause');
    assert.equal(phone.getSnapshot().screen, 'play');
    phone.press('back');
    phone.press('back');
    assert.equal(phone.getSnapshot().screen, 'start');
    phone.press('select');
    assert.equal(phone.getSnapshot().score, 0);
    assert.equal(phone.getSnapshot().screen, 'play');
  }
});

for (const entry of NEW_GAMES) {
  test(`${entry.meta.id}: seeded inputs and timers agree in 16 ms and 100 ms frames`, () => {
    for (const options of variants(entry.meta)) {
      const replay = (frameMs) => {
        const game = entry.createGame(options, { seed: 91 });
        const checkpoints = [];
        for (let i = 0; i < 30; i += 1) {
          game.input(KEYS[i % KEYS.length]);
          run(game, 400, frameMs);
          checkpoints.push({ state: game.getState(), events: game.drainEvents() });
        }
        return checkpoints;
      };
      assert.deepEqual(replay(16), replay(100), JSON.stringify(options));
      assert.deepEqual(replay(16), replay(16), 'the seed and input sequence reproduce the run');
    }
  });

  test(`${entry.meta.id}: snapshots are independent, including nested objects and arrays`, () => {
    const game = entry.createGame(defaults(entry.meta), { seed: 27 });
    game.input('5');
    run(game, 600);
    const snapshot = game.getState();
    const before = JSON.stringify(snapshot);
    const mutate = (value) => {
      if (!value || typeof value !== 'object') return;
      for (const key of Object.keys(value)) {
        if (value[key] && typeof value[key] === 'object') mutate(value[key]);
        else value[key] = 'changed';
      }
      if (Array.isArray(value)) value.push(null);
    };
    mutate(snapshot);
    assert.equal(JSON.stringify(game.getState()), before);
  });

  test(`${entry.meta.id}: seeded fuzz preserves rules and renders every frame in strict 1-bit mode`, () => {
    const rng = createRng(431);
    const choices = variants(entry.meta);
    let game;
    for (let i = 0; i < 2500; i += 1) {
      if (!game || game.isOver() || i % 250 === 0) game = entry.createGame(choices[Math.floor(i / 250) % choices.length], { seed: rng.range(1, 100000) });
      game.input(rng.pick(KEYS));
      game.update(rng.range(1, 100));
      const state = game.getState();
      invariants(entry.meta.id, state);
      assert.equal(game.getScore(), state.score);
      assert.equal(game.isOver(), state.over);
      const lcd = renderFrame(game);
      assert.ok(lcd.countOn() > 20);
      assert.ok(lcd.data.every((value) => value === 0 || value === 1));
      for (const event of game.drainEvents()) assert.ok(entry.meta.sounds[event.type], `${event.type} has no sound`);
      assert.deepEqual(game.drainEvents(), []);
    }
  });
}
