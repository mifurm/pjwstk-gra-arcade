import assert from 'node:assert/strict';
import test from 'node:test';
import { createLcd } from '../src/lcd.js';
import { createRng } from '../src/rng.js';
import {
  createGame,
  drawScene,
  inactiveChuteFor,
  meta,
  spawnCandidates,
  spawnEvery,
  SPRITES,
  tempoMs,
  WOLF_POSES,
} from '../src/games/wolf-hare.js';
import { press, renderFrame, run } from './helpers.js';

const KEYS = ['1', '7', '3', '9']; // wolf position / chute -> corner key
const EVENT_TYPES = ['tick', 'catch', 'miss', 'hare-in', 'hare-out', 'penalty-reset', 'lap', 'over'];
const A_STEP = tempoMs('A', 0);

// ---- helpers ------------------------------------------------------------------------------------

// The egg that reaches the wolf with the next step (position 4); only one egg can be there at a time.
const arriving = (state) => state.eggs.find((egg) => egg.pos === 4) ?? null;
const perfect = (state) => arriving(state)?.chute ?? null;

// Plan for `play`: walks away from an arriving egg (so it breaks) whenever `when(state, egg, log)`
// holds and catches it otherwise. The decision is kept until that egg has been resolved.
function missWhen(when) {
  let doomed = false;
  return (state, log) => {
    const egg = arriving(state);
    if (!egg) {
      doomed = false;
      return null;
    }
    if (!doomed && when(state, egg, log)) doomed = true;
    return doomed ? (egg.chute + 1) % 4 : egg.chute;
  };
}

// Plan: misses exactly one egg (the first to arrive) as soon as the score has reached each threshold.
function missAt(thresholds) {
  const pending = [...thresholds];
  return missWhen((state) => {
    if (pending.length === 0 || state.score < pending[0]) return false;
    pending.shift();
    return true;
  });
}

// Invariants that must hold in every state, whatever the player does.
function checkInvariants(state, previous) {
  const limit = state.mode === 'A' ? 3 : 4;
  assert.ok(Number.isInteger(state.score) && state.score >= 0 && state.score <= 999, `score ${state.score}`);
  assert.ok(Number.isInteger(state.wolf) && state.wolf >= 0 && state.wolf <= 3, `wolf ${state.wolf}`);
  assert.ok(state.penalty >= 0 && state.penalty <= 3 && Number.isInteger(state.penalty * 2), `penalty ${state.penalty}`);
  assert.equal(state.over, state.penalty >= 3, 'the game ends exactly at penalty 3');
  assert.ok(Number.isInteger(state.lap) && state.lap >= 0);
  assert.equal(typeof state.hare, 'boolean');
  assert.equal(state.inactiveChute, state.mode === 'A' ? inactiveChuteFor(state.penalty) : null);
  assert.ok(state.eggs.length <= limit, `${state.eggs.length} eggs on the board`);
  for (const egg of state.eggs) {
    assert.ok(Number.isInteger(egg.pos) && egg.pos >= 0 && egg.pos <= 4, `egg position ${egg.pos}`);
    assert.ok(Number.isInteger(egg.chute) && egg.chute >= 0 && egg.chute <= 3, `egg chute ${egg.chute}`);
  }
  assert.equal(new Set(state.eggs.map((egg) => `${egg.chute}:${egg.pos}`)).size, state.eggs.length, 'one egg per (chute, pos)');
  assert.equal(new Set(state.eggs.map((egg) => egg.pos)).size, state.eggs.length, 'two eggs would reach the wolf on one tick');
  for (const crash of state.broken) {
    assert.ok(crash.ttl > 0 && crash.ttl <= 800, `broken ttl ${crash.ttl}`);
    assert.ok(crash.chute >= 0 && crash.chute <= 3);
  }
  if (!previous) return;
  if (state.lap === previous.lap) {
    assert.ok(state.score >= previous.score, `score went ${previous.score} -> ${state.score}`);
  } else {
    assert.deepEqual([state.lap, previous.score, state.score], [previous.lap + 1, 999, 0], 'only 999 -> 0 may lower the score');
  }
  if (state.penalty < previous.penalty) {
    assert.equal(state.penalty, 0);
    assert.ok([200, 500].includes(state.score), `penalties cleared at score ${state.score}`);
  }
}

// Plays in slices (100 ms: a step never takes less than 130 ms, so a slice holds at most one step).
// Before every slice `target(state)` names the chute the wolf must stand at (null: leave him).
function play(game, { target = perfect, until = () => false, slice = 100, limit = 400000, check = false } = {}) {
  const log = { events: [], steps: 0, time: 0 };
  let previous = null;
  for (let i = 0; i < limit && !game.isOver(); i += 1) {
    const state = game.getState();
    if (check) checkInvariants(state, previous);
    previous = state;
    if (until(state, log)) break;
    const chute = target(state, log);
    if (chute !== null && chute !== state.wolf) game.input(KEYS[chute]);
    game.update(slice);
    log.time += slice;
    for (const event of game.drainEvents()) {
      if (event.type === 'tick') log.steps += 1;
      log.events.push({ ...event, step: log.steps });
    }
  }
  return log;
}

// Same as `play`, but the goal must be reached (fails instead of running into the limit).
function reach(game, until, options = {}) {
  const log = play(game, { ...options, until });
  assert.ok(until(game.getState(), log), 'the scenario did not reach its goal');
  return log;
}

const eventsOf = (log, type) => log.events.filter((event) => event.type === type);

// A perfect player in 1 ms slices: the gaps between egg steps and the score/lap each gap began at.
function measureSteps(game, count) {
  const gaps = [];
  let time = 0;
  let lastTick = null;
  let started = null;
  while (gaps.length < count && time < 60000) {
    const state = game.getState();
    const egg = arriving(state);
    if (egg && egg.chute !== state.wolf) game.input(KEYS[egg.chute]);
    game.update(1);
    time += 1;
    if (game.drainEvents().some((event) => event.type === 'tick')) {
      if (lastTick !== null) gaps.push({ ms: time - lastTick, ...started });
      lastTick = time;
      started = { score: game.getScore(), lap: game.getState().lap };
    }
  }
  return gaps;
}

// ---- module contract ----------------------------------------------------------------------------

test('meta: title, mode option, score key, controls and one beep pattern per event type', () => {
  assert.equal(meta.id, 'wolf-hare');
  assert.equal(meta.title, 'Wilk i Zając');
  assert.ok([...meta.title].length <= 12);
  assert.equal(meta.options.length, 1);
  const [mode] = meta.options;
  assert.deepEqual([mode.id, mode.label, mode.values, mode.default], ['mode', 'TRYB', ['A', 'B'], 'A']);
  assert.deepEqual(mode.values.map(mode.format), ['A', 'B']);
  assert.equal(meta.scoreKey({ mode: 'A' }), 'wolf-hare-A');
  assert.equal(meta.scoreKey({ mode: 'B' }), 'wolf-hare-B');
  assert.deepEqual(meta.repeatKeys, []);
  assert.ok(meta.controls.length > 0 && meta.controls.every((line) => typeof line === 'string' && line.length > 0));

  assert.deepEqual(Object.keys(meta.sounds).sort(), [...EVENT_TYPES].sort());
  for (const [type, pattern] of Object.entries(meta.sounds)) {
    assert.ok(pattern.length > 0, type);
    for (const [frequency, ms] of pattern) assert.ok(frequency >= 0 && ms > 0, `${type}: [${frequency}, ${ms}]`);
  }
  const length = (pattern) => pattern.reduce((sum, [, ms]) => sum + ms, 0);
  assert.ok(length(meta.sounds.tick) <= 15, 'the egg-step tick is very short');
  const lapBeeps = meta.sounds.lap.filter(([frequency]) => frequency > 0);
  assert.equal(lapBeeps.length, 3, 'a new lap is announced by three short beeps');
  assert.ok(lapBeeps.every(([, ms]) => ms <= 80));
});

test('a new game: state shape, defaults and screen-reader text', () => {
  for (const mode of ['A', 'B']) {
    const game = createGame({ mode }, { seed: 1 });
    const state = game.getState();
    assert.deepEqual(
      Object.keys(state).sort(),
      ['broken', 'eggs', 'hare', 'inactiveChute', 'lap', 'mode', 'over', 'penalty', 'score', 'wolf'],
    );
    assert.deepEqual(
      { ...state, wolf: undefined },
      {
        score: 0,
        over: false,
        mode,
        penalty: 0,
        wolf: undefined,
        hare: false,
        lap: 0,
        inactiveChute: mode === 'A' ? 1 : null,
        eggs: [],
        broken: [],
      },
    );
    assert.ok([0, 1, 2, 3].includes(state.wolf));
    assert.equal(game.getScore(), 0);
    assert.equal(game.isOver(), false);
    assert.deepEqual(game.drainEvents(), []);
    assert.equal(game.describe(), 'Wynik 0. Kary 0.');
  }
  assert.equal(createGame().getState().mode, 'A');
  assert.equal(createGame({ mode: 'X' }).getState().mode, 'A');
  assert.equal(createGame({ mode: 'B' }, { seed: 3 }).getState().inactiveChute, null);
});

test('describe() reads the score and the penalty with a decimal comma', () => {
  const game = createGame({ mode: 'A' }, { seed: 3 });
  const plan = missWhen((state) => state.hare);
  reach(game, (state) => state.penalty === 0.5, { target: plan });
  assert.equal(game.describe(), `Wynik ${game.getScore()}. Kary 0,5.`);
  reach(game, (state) => state.penalty === 1.5, { target: plan });
  assert.equal(game.describe(), `Wynik ${game.getScore()}. Kary 1,5.`);
});

// ---- wolf controls ------------------------------------------------------------------------------

test('wolf keys: corners, sides and heights move him instantly; other keys are ignored', () => {
  // from position (0 UL, 1 LL, 2 UR, 3 LR): key -> new position
  const expected = {
    0: { 1: 0, 7: 1, 3: 2, 9: 3, 4: 0, 6: 2, 2: 0, 8: 1 },
    1: { 1: 0, 7: 1, 3: 2, 9: 3, 4: 1, 6: 3, 2: 0, 8: 1 },
    2: { 1: 0, 7: 1, 3: 2, 9: 3, 4: 0, 6: 2, 2: 2, 8: 3 },
    3: { 1: 0, 7: 1, 3: 2, 9: 3, 4: 1, 6: 3, 2: 2, 8: 3 },
  };
  for (const [from, keys] of Object.entries(expected)) {
    for (const [key, to] of Object.entries(keys)) {
      const game = createGame({ mode: 'B' }, { seed: 1 });
      press(game, KEYS[from]);
      assert.equal(game.getState().wolf, Number(from));
      press(game, key);
      assert.equal(game.getState().wolf, to, `key ${key} from position ${from}`);
    }
  }
  for (const from of [0, 1, 2, 3]) {
    for (const key of ['0', '5', '*', '#', 'a', 'Enter', '', ' ', '11', 5, null, undefined]) {
      const game = createGame({ mode: 'A' }, { seed: 1 });
      press(game, KEYS[from]);
      game.input(key);
      assert.equal(game.getState().wolf, from, `${String(key)} must be ignored`);
    }
  }
});

// ---- eggs: five positions, catch and break ------------------------------------------------------

test('an egg takes five positions, one per step, and is caught by the step after position 4', () => {
  const game = createGame({ mode: 'A' }, { seed: 11 });
  run(game, A_STEP - 1);
  assert.deepEqual(game.getState().eggs, [], 'nothing happens before the first step');
  run(game, 1);
  const [{ chute, pos }] = game.getState().eggs;
  assert.equal(pos, 0, 'a new egg appears at position 0');
  for (let expected = 1; expected <= 4; expected += 1) {
    run(game, A_STEP);
    assert.deepEqual(game.getState().eggs, [{ chute, pos: expected }]);
  }
  press(game, KEYS[chute]);
  run(game, A_STEP - 1);
  assert.deepEqual(game.getState().eggs, [{ chute, pos: 4 }], 'the egg waits at position 4 until the next step');
  assert.equal(game.getScore(), 0);
  game.drainEvents();
  run(game, 1);
  assert.equal(game.getScore(), 1, 'a caught egg is worth one point');
  assert.deepEqual(
    game.drainEvents().map(({ type, chute: at, score }) => [type, at, score]),
    [['tick', undefined, undefined], ['catch', chute, 1]],
  );
  const state = game.getState();
  assert.equal(state.penalty, 0);
  assert.deepEqual(state.broken, []);
  assert.ok(state.eggs.every((egg) => egg.pos === 0), 'the next egg has just appeared');
});

test('an egg the wolf does not catch breaks: a penalty, no point, a broken egg for 800 ms', () => {
  const game = createGame({ mode: 'A' }, { seed: 11 });
  run(game, A_STEP);
  const { chute } = game.getState().eggs[0];
  press(game, KEYS[(chute + 1) % 4]);
  run(game, A_STEP * 5 - 1);
  assert.deepEqual(game.getState().eggs, [{ chute, pos: 4 }]);
  game.drainEvents();
  run(game, 1);
  const state = game.getState();
  assert.equal(state.score, 0);
  assert.equal(state.penalty, 1, 'without the hare a broken egg costs a full point');
  assert.deepEqual(state.broken, [{ chute, ttl: 800 }]);
  assert.deepEqual(
    game.drainEvents().filter((event) => event.type !== 'tick').map(({ type, chute: at, half }) => [type, at, half]),
    [['miss', chute, false]],
  );
  run(game, 400);
  assert.deepEqual(game.getState().broken, [{ chute, ttl: 400 }]);
  run(game, 399);
  assert.deepEqual(game.getState().broken, [{ chute, ttl: 1 }]);
  run(game, 1);
  assert.deepEqual(game.getState().broken, [], 'the broken egg disappears after 0.8 s');
});

test('every chute catches what reaches its end and breaks what the wolf is not at (mode B)', () => {
  const game = createGame({ mode: 'B' }, { seed: 21 });
  const log = reach(game, (state) => state.score >= 120);
  assert.deepEqual([...new Set(eventsOf(log, 'catch').map((event) => event.chute))].sort(), [0, 1, 2, 3]);
  assert.equal(game.getState().penalty, 0, 'with the wolf in place nothing breaks');

  for (const chute of [0, 1, 2, 3]) {
    const solo = createGame({ mode: 'B' }, { seed: 30 + chute });
    const soloLog = reach(solo, (state) => state.penalty > 0, { target: missWhen((state, egg) => egg.chute === chute) });
    assert.equal(eventsOf(soloLog, 'miss')[0].chute, chute);
    assert.equal(solo.getState().broken[0].chute, chute, 'the broken egg belongs to the chute it fell from');
  }
});

// ---- hare and penalties -------------------------------------------------------------------------

test('the hare looks out after 20-40 steps and stays for 12', () => {
  const game = createGame({ mode: 'B' }, { seed: 6 });
  let hareNow = false;
  let cursor = 0;
  const log = reach(game, (state, soFar) => {
    for (; cursor < soFar.events.length; cursor += 1) {
      if (soFar.events[cursor].type === 'hare-in') hareNow = true;
      if (soFar.events[cursor].type === 'hare-out') hareNow = false;
    }
    assert.equal(state.hare, hareNow, 'state.hare follows the hare events');
    return soFar.steps >= 7000;
  });
  const hareEvents = log.events.filter((event) => event.type.startsWith('hare'));
  const waits = [];
  let previous = { type: 'hare-out', step: 0 };
  for (const event of hareEvents) {
    assert.notEqual(event.type, previous.type, 'in and out alternate');
    const steps = event.step - previous.step;
    if (event.type === 'hare-out') assert.equal(steps, 12, 'the hare stays 12 steps');
    else waits.push(steps);
    previous = event;
  }
  assert.ok(waits.length >= 150, `${waits.length} visits`);
  assert.equal(Math.min(...waits), 20, 'the shortest wait is 20 steps');
  assert.equal(Math.max(...waits), 40, 'the longest wait is 40 steps');
  const mean = waits.reduce((sum, steps) => sum + steps, 0) / waits.length;
  assert.ok(mean > 27 && mean < 33, `the waits are spread over 20-40 (mean ${mean.toFixed(1)})`);
});

test('a broken egg costs 1 point, or 0.5 while the hare is out', () => {
  const full = createGame({ mode: 'A' }, { seed: 3 });
  const fullLog = reach(full, (state) => state.penalty > 0, { target: missWhen((state) => !state.hare) });
  assert.equal(full.getState().penalty, 1);
  assert.equal(eventsOf(fullLog, 'miss')[0].half, false);

  const half = createGame({ mode: 'A' }, { seed: 3 });
  const halfLog = reach(half, (state) => state.penalty > 0, { target: missWhen((state) => state.hare) });
  assert.equal(half.getState().penalty, 0.5);
  assert.equal(eventsOf(halfLog, 'miss')[0].half, true);
  assert.ok(halfLog.steps >= 20, 'the hare was out, so some time had passed');
});

test('penalties are cleared exactly when the score becomes 200 and 500', () => {
  const game = createGame({ mode: 'A' }, { seed: 8 });
  const history = [];
  // one miss earlier and one shortly before each milestone, so there is always something to clear
  const log = reach(
    game,
    (state) => {
      history.push([state.score, state.penalty]);
      return state.score >= 560;
    },
    { target: missAt([60, 160, 320, 470]), check: true },
  );

  const resets = eventsOf(log, 'penalty-reset');
  assert.deepEqual(resets.map((event) => event.score), [200, 500]);
  for (const reset of resets) {
    assert.ok(reset.cleared >= 1, `there was something to clear at ${reset.score}`);
    const before = history.filter(([score]) => score === reset.score - 1).at(-1);
    const after = history.find(([score]) => score === reset.score);
    assert.equal(before[1], reset.cleared, 'the penalty stood until the last point before the milestone');
    assert.equal(after[1], 0, `no penalty left at ${reset.score}`);
  }
  const clears = history.filter(([score, penalty], i) => i > 0 && penalty < history[i - 1][1]);
  assert.deepEqual(clears.map(([score]) => score), [200, 500], 'nothing else clears penalties');
  const first = log.events.findIndex((event) => event.type === 'penalty-reset');
  assert.deepEqual([log.events[first - 1].type, log.events[first - 1].score], ['catch', 200]);
});

test('three penalty points end the game: three whole misses or six half misses', () => {
  const whole = createGame({ mode: 'A' }, { seed: 2 });
  const wholeLog = play(whole, { target: missWhen((state) => !state.hare) });
  assert.equal(whole.isOver(), true);
  assert.deepEqual(eventsOf(wholeLog, 'miss').map((event) => event.half), [false, false, false]);
  assert.equal(whole.getState().penalty, 3);

  const halves = createGame({ mode: 'B' }, { seed: 2 });
  const halvesLog = play(halves, { target: missWhen((state) => state.hare), check: true });
  assert.equal(halves.isOver(), true);
  assert.deepEqual(eventsOf(halvesLog, 'miss').map((event) => event.penalty), [0.5, 1, 1.5, 2, 2.5, 3]);
  assert.ok(eventsOf(halvesLog, 'miss').every((event) => event.half));
});

test('the penalty never exceeds 3: a whole miss on top of 2.5 ends the game at exactly 3', () => {
  const game = createGame({ mode: 'B' }, { seed: 2 });
  reach(game, (state) => state.penalty === 2.5, { target: missWhen((state) => state.hare) });
  assert.equal(game.isOver(), false);
  const log = play(game, { target: missWhen((state) => !state.hare), check: true });
  assert.equal(game.isOver(), true);
  const [miss] = eventsOf(log, 'miss');
  assert.deepEqual([miss.half, miss.penalty], [false, 3]);
  assert.equal(game.getState().penalty, 3);
  assert.match(game.describe(), /Kary 3\.$/);
});

test('game over is final: the last events are miss, over; input and time are ignored', () => {
  const game = createGame({ mode: 'A' }, { seed: 5 });
  const log = play(game, { target: missWhen(() => true), check: true });
  assert.equal(game.isOver(), true);
  assert.ok(game.getState().penalty >= 3);
  assert.deepEqual(log.events.slice(-3).map((event) => event.type), ['tick', 'miss', 'over']);
  assert.equal(eventsOf(log, 'over').length, 1);
  assert.equal(game.describe(), 'Wynik 0. Kary 3.');
  const frozen = game.getState();
  game.input('3');
  game.input('7');
  game.update(100);
  game.update(5000);
  assert.deepEqual(game.getState(), frozen, 'a finished game ignores input and time');
  assert.deepEqual(game.drainEvents(), []);
  assert.equal(game.isOver(), true);
  assert.equal(renderFrame(game).countOn() > 200, true, 'the last frame can still be drawn');
});

// ---- mode A / B chutes --------------------------------------------------------------------------

test('game A: the idle chute follows the penalty (0 LL, 0.5-1 LR, 1.5-2 UL, 2.5 UR)', () => {
  const table = [[0, 1], [0.5, 3], [1, 3], [1.5, 0], [2, 0], [2.5, 2]];
  for (const [penalty, idle] of table) assert.equal(inactiveChuteFor(penalty), idle, `penalty ${penalty}`);

  const game = createGame({ mode: 'A' }, { seed: 4 });
  const seen = new Map();
  const spawnedOnIdle = [];
  reach(
    game,
    (state) => {
      seen.set(state.penalty, state.inactiveChute);
      for (const egg of state.eggs) if (egg.pos === 0 && egg.chute === state.inactiveChute) spawnedOnIdle.push(state);
      return state.penalty >= 2.5;
    },
    { target: missWhen((state) => state.hare) },
  );
  assert.deepEqual([...seen].sort((a, b) => a[0] - b[0]), table, 'every penalty step was visited');
  assert.deepEqual(spawnedOnIdle, [], 'a new egg never appears on the idle chute');
});

test('game A: eggs already rolling on a chute that turns idle keep rolling; only new eggs avoid it', () => {
  // Misses one egg once the score is past 100 (two eggs are then in flight). With luck the other egg
  // is rolling on the chute that goes idle at that very moment, so try later and later misses.
  let found = false;
  for (let wait = 1; wait <= 60 && !found; wait += 1) {
    const game = createGame({ mode: 'A' }, { seed: 9 });
    reach(game, (state) => state.score >= 100);
    let idle = null;
    let stranded = [];
    play(game, {
      target: missWhen((state, egg, log) => log.steps >= wait),
      limit: 2000,
      until: (state) => {
        if (state.penalty === 0) return false;
        idle = state.inactiveChute;
        stranded = state.eggs.filter((egg) => egg.chute === idle);
        return true;
      },
    });
    if (stranded.length === 0) continue;
    found = true;
    const log = play(game, {
      limit: 600,
      until: (state, soFar) => {
        assert.ok(state.eggs.every((egg) => egg.chute !== idle || egg.pos > 0), 'no new egg on the idle chute');
        return soFar.steps >= 12;
      },
    });
    assert.ok(
      eventsOf(log, 'catch').some((event) => event.chute === idle),
      `the egg that was rolling on chute ${idle} still arrived`,
    );
  }
  assert.equal(found, true, 'found a game in which an egg was rolling on the chute that went idle');
});

test('game B uses all four chutes and reports no idle chute; game A spares the lower left one', () => {
  const used = new Set();
  const gameB = createGame({ mode: 'B' }, { seed: 12 });
  reach(gameB, (state) => {
    assert.equal(state.inactiveChute, null);
    for (const egg of state.eggs) if (egg.pos === 0) used.add(egg.chute);
    return state.score >= 60;
  });
  assert.deepEqual([...used].sort(), [0, 1, 2, 3]);

  const usedA = new Set();
  const gameA = createGame({ mode: 'A' }, { seed: 12 });
  reach(gameA, (state) => {
    for (const egg of state.eggs) if (egg.pos === 0) usedA.add(egg.chute);
    return state.score >= 60;
  });
  assert.deepEqual([...usedA].sort(), [0, 2, 3], 'without penalties game A leaves the lower-left chute unused');
});

// ---- spawning -----------------------------------------------------------------------------------

test('spawnCandidates: idle chute, free first two positions, egg limits, no simultaneous arrival', () => {
  const egg = (chute, pos) => ({ chute, pos });
  assert.deepEqual(spawnCandidates('B', 0, []), [0, 1, 2, 3]);
  assert.deepEqual(spawnCandidates('A', 0, []), [0, 2, 3]);
  assert.deepEqual(spawnCandidates('A', 1, []), [0, 1, 2]);
  assert.deepEqual(spawnCandidates('A', 2, []), [1, 2, 3]);
  assert.deepEqual(spawnCandidates('A', 2.5, []), [0, 1, 3]);

  assert.deepEqual(spawnCandidates('B', 0, [egg(2, 1)]), [0, 1, 3], 'position 1 is not free');
  assert.deepEqual(spawnCandidates('B', 0, [egg(2, 2)]), [0, 1, 2, 3], 'positions 0 and 1 are free');
  assert.deepEqual(spawnCandidates('B', 0, [egg(3, 4), egg(0, 2)]), [0, 1, 2, 3]);

  assert.deepEqual(spawnCandidates('B', 0, [egg(0, 0)]), [], 'two eggs at position 0 would arrive on the same tick');
  assert.deepEqual(spawnCandidates('A', 0, [egg(3, 0)]), []);

  const three = [egg(0, 4), egg(1, 3), egg(2, 2)];
  assert.deepEqual(spawnCandidates('A', 0, three), [], 'at most 3 eggs in game A');
  assert.deepEqual(spawnCandidates('B', 0, three), [0, 1, 2, 3], 'game B allows a 4th egg');
  assert.deepEqual(spawnCandidates('B', 0, [...three, egg(3, 1)]), [], 'at most 4 eggs in game B');
});

test('eggs come every spawnEvery steps, one at a time, and every one of them can be caught', () => {
  for (const mode of ['A', 'B']) {
    let previous = spawnEvery(mode, 0);
    for (let score = 0; score <= 999; score += 1) {
      const steps = spawnEvery(mode, score);
      assert.ok(steps <= previous && steps >= 2, `${mode} ${score}: ${steps}`);
      previous = steps;
    }
    assert.ok(spawnEvery(mode, 999) < spawnEvery(mode, 0), 'the gap shrinks with the score');
  }

  for (const mode of ['A', 'B']) {
    const game = createGame({ mode }, { seed: 14 });
    const spawns = [];
    let spawned = 0;
    let resolved = 0;
    let cursor = 0;
    const log = reach(
      game,
      (state, soFar) => {
        const fresh = state.eggs.filter((egg) => egg.pos === 0);
        if (fresh.length > 0 && spawns.at(-1)?.step !== soFar.steps) {
          spawns.push({ step: soFar.steps, score: state.score });
          spawned += 1;
        }
        for (; cursor < soFar.events.length; cursor += 1) {
          if (soFar.events[cursor].type === 'catch' || soFar.events[cursor].type === 'miss') resolved += 1;
        }
        assert.equal(spawned, resolved + state.eggs.length, 'every egg is on a chute or resolved');
        return state.score >= 300;
      },
      { check: true },
    );
    assert.equal(spawns[0].step, 1, 'the first egg comes with the first step');
    for (let i = 1; i < spawns.length; i += 1) {
      const gap = spawns[i].step - spawns[i - 1].step;
      assert.ok(gap >= spawnEvery(mode, spawns[i].score), `${mode}: gap ${gap} at score ${spawns[i].score}`);
      assert.ok(gap <= spawnEvery(mode, 0), 'a free chute is always found');
    }
    assert.equal(eventsOf(log, 'miss').length, 0, 'with the wolf in the right place every egg is caught');
    assert.equal(game.getScore(), resolved, 'each resolved egg was a point');
  }
});

// ---- tempo --------------------------------------------------------------------------------------

test('tempo: 700/560 ms to start, quicker within a hundred, eases by >= 5 % at every full hundred', () => {
  assert.equal(tempoMs('A', 0), 700);
  assert.equal(tempoMs('B', 0), 560);
  for (const [mode, minimum] of [['A', 160], ['B', 130]]) {
    for (let lap = 0; lap < 6; lap += 1) {
      for (let score = 0; score <= 999; score += 1) {
        const ms = tempoMs(mode, score, lap);
        assert.ok(Number.isInteger(ms) && ms >= minimum, `${mode} ${score}/${lap}: ${ms}`);
        if (score % 100 !== 0) assert.ok(ms <= tempoMs(mode, score - 1, lap), 'quicker (or equal) within a hundred');
        if (lap > 0) assert.ok(ms <= tempoMs(mode, score, lap - 1), 'later laps are never slower');
      }
    }
    for (let hundred = 0; hundred <= 9; hundred += 1) {
      const first = tempoMs(mode, hundred * 100);
      const last = tempoMs(mode, hundred * 100 + 99);
      assert.ok(last < first * 0.9, `${mode}: speeds up inside hundred ${hundred} (${first} -> ${last})`);
      if (hundred > 0) {
        const before = tempoMs(mode, hundred * 100 - 1);
        assert.ok(first >= before * 1.05, `${mode}: eases ${before} -> ${first} ms at ${hundred * 100}`);
      }
    }
    assert.ok(tempoMs(mode, 999) < tempoMs(mode, 0) / 2.5, 'the first lap ends far quicker than it began');
    assert.ok(tempoMs(mode, 999) > minimum, 'the first lap never reaches the minimum');
    for (let score = 0; score <= 999; score += 1) {
      assert.ok(tempoMs(mode, score, 1) < tempoMs(mode, score, 0), `${mode} ${score}: the second lap is quicker`);
    }
    assert.ok(tempoMs(mode, 0, 1) > tempoMs(mode, 999, 0), 'a new lap still starts calmer than the last one ended');
  }
  assert.equal(tempoMs('A', 5000, 9), 160, 'the minimum holds');
  assert.equal(tempoMs('B', 5000, 9), 130);
});

test('update() steps at exactly the pace tempoMs gives for the current score', () => {
  for (const mode of ['A', 'B']) {
    const game = createGame({ mode }, { seed: 17 });
    reach(game, (state) => state.score >= 99);
    const gaps = measureSteps(game, 14);
    assert.equal(gaps.length, 14);
    for (const gap of gaps) assert.equal(gap.ms, tempoMs(mode, gap.score), `${mode} at score ${gap.score}`);
    assert.ok(gaps.some((gap) => gap.score >= 100), 'covers the ease at the full hundred');
    assert.ok(gaps.some((gap) => gap.score < 100));
  }
});

// ---- the lap after 999 --------------------------------------------------------------------------

test('after 999 the next catch wraps the score to 0 (penalty kept) and the new lap is quicker', () => {
  for (const mode of ['A', 'B']) {
    const game = createGame({ mode }, { seed: 19 });
    const plan = missAt([800]);
    const log = reach(game, (state) => state.score === 999, { target: plan, check: true });
    const before = game.getState();
    assert.equal(before.lap, 0);
    assert.ok(before.penalty > 0 && before.penalty < 3, 'a penalty is carried across the wrap');
    assert.equal(eventsOf(log, 'lap').length, 0);

    const lapLog = reach(game, (state) => state.lap === 1, { target: plan, check: true });
    const after = game.getState();
    assert.equal(after.score, 0);
    assert.equal(after.penalty, before.penalty, 'penalties are kept');
    const lastEvents = lapLog.events.slice(-4).filter((event) => event.type === 'catch' || event.type === 'lap');
    assert.deepEqual(lastEvents.map((event) => [event.type, event.score ?? event.lap]), [['catch', 0], ['lap', 1]]);
    assert.equal(eventsOf(lapLog, 'penalty-reset').length, 0, 'the wrap is not a clearing');
    assert.equal(game.describe(), `Wynik 0. Kary ${String(before.penalty).replace('.', ',')}.`);

    const gaps = measureSteps(game, 6);
    for (const gap of gaps) {
      assert.equal(gap.lap, 1);
      assert.equal(gap.ms, tempoMs(mode, gap.score, 1), `${mode}: second-lap pace at score ${gap.score}`);
      assert.ok(gap.ms < tempoMs(mode, gap.score, 0), 'quicker than the same score in the first lap');
    }
  }
});

// ---- determinism, frame independence, snapshots -------------------------------------------------

test('the same seed and inputs give the same game; a different seed another one', () => {
  const trace = (seed, mode) => {
    const game = createGame({ mode }, { seed });
    const log = play(game, { until: (state, soFar) => soFar.steps >= 200 });
    return { log, state: game.getState() };
  };
  for (const mode of ['A', 'B']) {
    assert.deepEqual(trace(5, mode), trace(5, mode));
    assert.notDeepEqual(trace(5, mode).log.events, trace(6, mode).log.events);
  }
});

test('frame size does not matter: 16 ms and 100 ms frames end in the same state, with and without a player', () => {
  for (const mode of ['A', 'B']) {
    for (const total of [4000, 4500, 7900, 12000, 40000]) {
      const outcomes = [16, 100, 7, 33].map((frame) => {
        const game = createGame({ mode }, { seed: 23 });
        run(game, total, frame);
        return { state: game.getState(), events: game.drainEvents() };
      });
      for (const outcome of outcomes.slice(1)) assert.deepEqual(outcome, outcomes[0], `${mode} after ${total} ms`);
    }
  }
  // a perfect player sees the same game whether he looks every 16 ms or every 100 ms
  for (const mode of ['A', 'B']) {
    const results = [16, 100].map((slice) => {
      const game = createGame({ mode }, { seed: 24 });
      const log = play(game, { slice, until: (state, soFar) => soFar.time >= 40000 });
      return { state: { ...game.getState(), wolf: 0 }, events: log.events };
    });
    assert.deepEqual(results[0], results[1]);
    assert.ok(results[0].state.score > 5);
  }
});

test('update() ignores empty, negative and non-finite time', () => {
  const game = createGame({ mode: 'A' }, { seed: 2 });
  const before = game.getState();
  for (const dt of [0, -16, NaN, Infinity, -Infinity]) game.update(dt);
  assert.deepEqual(game.getState(), before);
  assert.deepEqual(game.drainEvents(), []);
});

test('getState() is a deep copy and drainEvents() hands over each event once', () => {
  const game = createGame({ mode: 'A' }, { seed: 3 });
  reach(game, (state) => state.broken.length > 0 && state.eggs.length > 0, { target: missWhen(() => true) });
  const state = game.getState();
  const snapshot = JSON.parse(JSON.stringify(state));
  assert.deepEqual(state, snapshot, 'the state is plain, serialisable data');

  state.score = 500;
  state.penalty = 0;
  state.wolf = 3;
  state.hare = !state.hare;
  state.eggs[0].pos = 4;
  state.eggs.push({ chute: 0, pos: 2 });
  state.broken[0].ttl = 99999;
  state.broken.length = 0;
  assert.deepEqual(game.getState(), snapshot, 'mutating a snapshot never changes the game');
  assert.notEqual(game.getState().eggs, game.getState().eggs, 'every call returns fresh objects');

  run(game, 3000);
  const events = game.drainEvents();
  assert.ok(events.length > 0);
  events.length = 0;
  assert.deepEqual(game.drainEvents(), [], 'drained events are gone');
});

// ---- rendering ----------------------------------------------------------------------------------

const BLANK = { score: 0, penalty: 0, wolf: 1, hare: false, eggs: [], broken: [], blink: true };

function frameOf(scene) {
  const lcd = createLcd({ strict: true });
  drawScene(lcd, { ...BLANK, ...scene });
  return lcd;
}

function differences(a, b) {
  const points = [];
  for (let y = 0; y < a.height; y += 1) {
    for (let x = 0; x < a.width; x += 1) if (a.get(x, y) !== b.get(x, y)) points.push({ x, y });
  }
  return points;
}

function lit(lcd, x0, y0, x1, y1) {
  let count = 0;
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) count += lcd.get(x, y);
  return count;
}

const inside = (points, x0, y0, x1, y1) => points.every(({ x, y }) => x >= x0 && x <= x1 && y >= y0 && y <= y1);

test('sprite art is well formed', () => {
  const sprites = [...Object.values(SPRITES), ...Object.values(WOLF_POSES).flatMap((layers) => layers.map(([rows]) => rows))];
  for (const rows of sprites) {
    assert.ok(rows.every((row) => row.length === rows[0].length && /^[#o.]+$/.test(row)), rows.join('|'));
  }
});

test('every screen renders in strict mode with 0/1 pixels, none blank, all different', () => {
  const everywhere = [0, 1, 2, 3].flatMap((chute) => [0, 1, 2, 3, 4].map((pos) => ({ chute, pos })));
  const scenes = {
    start: {},
    'wolf upper left': { wolf: 0 },
    'wolf upper right': { wolf: 2 },
    'wolf lower right': { wolf: 3 },
    'hare out': { hare: true },
    'penalty 0.5': { penalty: 0.5 },
    'penalty 1': { penalty: 1 },
    'penalty 1.5': { penalty: 1.5 },
    'penalty 2': { penalty: 2 },
    'penalty 2.5': { penalty: 2.5 },
    'penalty 3 (game over)': { penalty: 3 },
    'broken egg left': { broken: [{ chute: 1, ttl: 800 }] },
    'broken egg right': { broken: [{ chute: 2, ttl: 300 }] },
    'eggs on every chute': { eggs: everywhere },
    'score 456': { score: 456 },
    'score 999': { score: 999 },
    'everything at once': {
      score: 321,
      penalty: 2.5,
      wolf: 3,
      hare: true,
      eggs: everywhere,
      broken: [{ chute: 0, ttl: 1 }, { chute: 3, ttl: 1 }],
    },
  };
  const seen = new Map();
  for (const [name, scene] of Object.entries(scenes)) {
    const lcd = frameOf(scene);
    assert.ok(lcd.data.every((value) => value === 0 || value === 1), `${name}: only 0/1`);
    assert.ok(lcd.countOn() > 200 && lcd.countOn() < 84 * 48 * 0.6, `${name}: ${lcd.countOn()} lit pixels`);
    const picture = lcd.toAscii();
    assert.equal(seen.get(picture), undefined, `${name} looks like ${seen.get(picture)}`);
    seen.set(picture, name);
  }

  // every single egg on every chute and position is clearly visible, and each one is different
  const empty = frameOf({});
  const pictures = new Set();
  for (const egg of everywhere) {
    const lcd = frameOf({ eggs: [egg] });
    pictures.add(lcd.toAscii());
    assert.ok(differences(empty, lcd).length >= 6, `egg ${JSON.stringify(egg)} is hardly visible`);
  }
  assert.equal(pictures.size, 20);
});

test('layout: house with the hare window top-left, score top-right, hens and chutes on both sides, wolf in the middle', () => {
  const lcd = frameOf({ wolf: 1 });
  assert.ok(lit(lcd, 0, 0, 19, 11) > 70, 'a house in the top-left corner');
  assert.ok(lit(lcd, 62, 0, 83, 9) > 30, 'the score in the top-right corner');
  assert.equal(lit(lcd, 0, 47, 83, 47), 84, 'a ground line along the bottom');
  assert.equal(lit(lcd, 24, 0, 58, 9), 0, 'no penalty chicks before the first penalty');
  assert.ok(lit(lcd, 36, 12, 47, 46) > 120, 'the wolf stands in the middle');
  for (const [x0, x1] of [[1, 10], [73, 82]]) {
    assert.ok(lit(lcd, x0, 12, x1, 19) > 25, `upper hen at x ${x0}-${x1}`);
    assert.ok(lit(lcd, x0, 25, x1, 32) > 25, `lower hen at x ${x0}-${x1}`);
  }
  // each chute slopes down towards the middle: the first lit row of every column keeps going down
  const chutes = [
    { rows: [19, 26], from: 11, to: 30 },
    { rows: [32, 39], from: 11, to: 30 },
    { rows: [19, 26], from: 72, to: 53 },
    { rows: [32, 39], from: 72, to: 53 },
  ];
  chutes.forEach(({ rows, from, to }, chute) => {
    const step = Math.sign(to - from);
    const firstLit = (x) => {
      for (let y = rows[0]; y <= rows[1]; y += 1) if (lcd.get(x, y)) return y;
      return null;
    };
    const start = firstLit(from);
    assert.notEqual(start, null, `chute ${chute} starts next to its hen`);
    let previous = start;
    for (let x = from; x !== to + step; x += step) {
      const y = firstLit(x);
      assert.ok(y !== null && y >= previous, `chute ${chute}, column ${x}`);
      previous = y;
    }
    assert.ok(previous - start >= 4, `chute ${chute} falls by at least 4 px`);
  });
});

test('the hare shows only in the house window; penalty chicks and score only in their corners', () => {
  const empty = frameOf({});
  const hare = differences(empty, frameOf({ hare: true }));
  assert.ok(hare.length > 10);
  assert.ok(inside(hare, 4, 4, 14, 9), 'the hare is inside the window');

  let previous = empty;
  for (const penalty of [1, 2, 3]) {
    const next = frameOf({ penalty });
    const added = differences(previous, next);
    assert.ok(added.length >= 12, `penalty ${penalty} adds a chick`);
    assert.ok(inside(added, 24, 0, 58, 9), 'the chicks sit at the top-centre');
    previous = next;
  }
  const half = frameOf({ penalty: 0.5, blink: true });
  assert.ok(differences(empty, half).length >= 6, 'a half penalty is a half chick');
  assert.deepEqual(differences(empty, frameOf({ penalty: 0.5, blink: false })), [], 'the half chick blinks');
  assert.ok(differences(frameOf({ penalty: 1 }), frameOf({ penalty: 1.5, blink: true })).length >= 6);
  assert.deepEqual(differences(frameOf({ penalty: 1 }), frameOf({ penalty: 1.5, blink: false })), []);

  assert.ok(inside(differences(frameOf({ score: 0 }), frameOf({ score: 888 })), 62, 0, 83, 9));
  assert.ok(differences(frameOf({ score: 5 }), frameOf({ score: 105 })).length > 0, 'three digits');
});

test('little animations: the hare twitches its ears, a hen lifts her tail when her egg appears', () => {
  const still = frameOf({ hare: true, blink: true });
  const twitch = differences(still, frameOf({ hare: true, blink: false }));
  assert.ok(twitch.length >= 2 && inside(twitch, 4, 4, 14, 9), 'the hare moves inside its window');

  const hens = [[1, 12, 10, 19], [1, 25, 10, 32], [73, 12, 82, 19], [73, 25, 82, 32]];
  const within = (points, [x0, y0, x1, y1]) => points.filter(({ x, y }) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
  for (const chute of [0, 1, 2, 3]) {
    const changes = differences(frameOf({ eggs: [{ chute, pos: 0 }] }), frameOf({ eggs: [{ chute, pos: 1 }] }));
    assert.ok(within(changes, hens[chute]).length >= 2, `the hen of chute ${chute} reacts to a new egg`);
    for (const [other, box] of hens.entries()) {
      if (other !== chute) assert.deepEqual(within(changes, box), [], `hen ${other} stays put`);
    }
  }
});

test('the four wolf positions are four different sprites; the right ones mirror the left ones', () => {
  const rowsOf = (wolf, mirror) => {
    const lcd = frameOf({ wolf, eggs: [{ chute: wolf, pos: 3 }] });
    const rows = [];
    for (let y = 12; y < 48; y += 1) {
      let row = '';
      for (let x = 0; x < 84; x += 1) row += lcd.get(mirror ? 83 - x : x, y);
      rows.push(row);
    }
    return rows.join('\n');
  };
  assert.equal(rowsOf(0, false), rowsOf(2, true), 'upper right mirrors upper left');
  assert.equal(rowsOf(1, false), rowsOf(3, true), 'lower right mirrors lower left');
  assert.equal(new Set([0, 1, 2, 3].map((wolf) => rowsOf(wolf, false))).size, 4);
  assert.notEqual(rowsOf(0, false), rowsOf(0, true), 'the wolf is not symmetric');

  // the basket sits at the chosen chute: upper ones around y 27-32, lower ones around y 40-45
  const [ul, ll, ur, lr] = [0, 1, 2, 3].map((wolf) => frameOf({ wolf }));
  assert.ok(lit(ul, 28, 27, 34, 32) > 15 && lit(ul, 50, 27, 55, 32) === 0);
  assert.ok(lit(ll, 28, 40, 34, 45) > 15 && lit(ll, 50, 40, 55, 45) === 0);
  assert.ok(lit(ur, 49, 27, 55, 32) > 15 && lit(ur, 28, 27, 33, 32) === 0);
  assert.ok(lit(lr, 49, 40, 55, 45) > 15 && lit(lr, 28, 40, 33, 45) === 0);
});

test('render() draws the whole frame from the live state, game over included', () => {
  const dirty = createLcd({ strict: true });
  dirty.clear(1);
  const game = createGame({ mode: 'B' }, { seed: 3 });
  game.render(dirty);
  assert.equal(dirty.toAscii(), renderFrame(game).toAscii(), 'the frame does not depend on what was on the LCD');

  const frames = new Set();
  const seen = new Set();
  play(game, {
    target: missWhen((state) => state.hare),
    until: (state) => {
      const lcd = renderFrame(game);
      assert.ok(lcd.data.every((value) => value === 0 || value === 1));
      assert.ok(lcd.countOn() > 200);
      frames.add(lcd.toAscii());
      if (state.hare) seen.add('hare');
      if (state.broken.length > 0) seen.add('broken egg');
      if (state.penalty % 1 !== 0) seen.add('half penalty');
      if (state.eggs.length >= 2) seen.add('several eggs');
      return false;
    },
  });
  assert.ok(game.isOver(), 'the run ends in a game over');
  assert.deepEqual([...seen].sort(), ['broken egg', 'half penalty', 'hare', 'several eggs']);
  assert.ok(frames.size > 40, `${frames.size} different frames while playing`);
  assert.equal(renderFrame(game).toAscii(), renderFrame(game).toAscii(), 'rendering has no side effects');
  assert.ok(lit(renderFrame(game), 24, 0, 58, 9) > 40, 'three chicks on the game-over screen');
});

// ---- fuzz ---------------------------------------------------------------------------------------

test('fuzz: thousands of random keys, updates and renders keep every invariant (both modes)', () => {
  const keys = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '#', 'x', '', undefined, 7];
  const seenEvents = new Set();
  let operations = 0;
  let games = 0;
  for (const mode of ['A', 'B']) {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const rng = createRng(seed * 7919 + (mode === 'B' ? 13 : 0));
      let game = createGame({ mode }, { seed });
      let previous = null;
      games += 1;
      for (let i = 0; i < 1500; i += 1) {
        const roll = rng.int(10);
        if (roll < 3) game.input(rng.pick(keys));
        else if (roll < 6) {
          const egg = arriving(game.getState());
          if (egg) game.input(KEYS[egg.chute]); // keeps the games alive for a while
        } else game.update(1 + rng.int(100));
        if (i % 25 === 0) renderFrame(game);
        for (const event of game.drainEvents()) {
          seenEvents.add(event.type);
          assert.ok(EVENT_TYPES.includes(event.type), `unknown event ${event.type}`);
        }
        const state = game.getState();
        checkInvariants(state, previous);
        assert.equal(game.getScore(), state.score);
        assert.equal(game.isOver(), state.over);
        assert.match(game.describe(), /^Wynik \d+\. Kary \d(,5)?\.$/);
        previous = state;
        operations += 1;
        if (state.over) {
          game = createGame({ mode }, { seed: seed + i });
          previous = null;
          games += 1;
        }
      }
    }
  }
  assert.ok(operations >= 3000);
  assert.ok(games > 12, 'many games were played to their end');
  for (const type of ['tick', 'catch', 'miss', 'hare-in', 'hare-out', 'over']) assert.ok(seenEvents.has(type), `no ${type} event seen`);
});
