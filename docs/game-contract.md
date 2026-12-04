# Game module contract

Every game lives in `src/games/<id>.js` and is driven by the phone shell (`src/phone.js`). The shell owns menus,
pause, game-over screens, records, sound and timing; a game only simulates and draws itself.
`src/games/index.js` registers the same eleven games for all fourteen handset skins. Its order defines menu shortcuts
`1`–`9`, then `0` for game 10; later games are opened by scrolling. The LCD menu scrolls three rows at a time and
fits long numbered labels to the small font.
Phone profiles and backlight palettes live in `src/skins.js`; games must not depend on the selected handset.
Profiles can name a shared static `artwork` chassis: the 6310i reuses the 6310 geometry, with its own colour theme and palette.
Changing models preserves the same canvas, buttons, framebuffer and game instance.
The shell also supports Polish (`pl`, default) and English (`en`). `createPhone({ language })` sets the initial language;
`phone.setLanguage(language)` changes only display copy and the announcement, never the game or its stored settings.

```js
import { createRng } from '../rng.js';

export const meta = { /* see below */ };
export function createGame(options = {}, { seed = 1 } = {}) { /* returns a game */ }
```

## `meta`

| field        | type / example                                   | meaning |
|--------------|--------------------------------------------------|---------|
| `id`         | `'snake'`                                        | unique id, also the file name (`wolf-hare.js` → `'wolf-hare'`) |
| `title`      | `'Wąż'`                                          | menu label; at most 12 characters in the 5×7 font |
| `options`    | `[{ id, label, values, default, format? }]`      | pre-game options on the start screen (**at most 2**; may be `[]`). `label` ≤ 8 chars, formatted value ≤ 5 chars. `format(value)` returns the text shown |
| `scoreKey`   | `(options) => 'snake'`                           | key under which the record is stored |
| `repeatKeys` | `['4', '6', '8']`                                | keypad keys that auto-repeat while held (keyboard repeat and touch-and-hold) |
| `controls`   | `['2 4 6 8  kierunek']`                          | Polish help lines shown under the phone |
| `english`    | `{ title, options: { level: { label: 'LEVEL' } }, controls }` | English display copy. Supply an entry for every option ID; overrides may change `label` and `format`, not IDs, values or defaults. Required to use the game in English |
| `sounds`     | `{ eat: [[1400, 35]] }`                          | event `type` → tone pattern `[[frequencyHz, durationMs], …]` (0 Hz = rest) |

## `createGame(options, { seed })` → game

`options` holds the chosen value of every entry in `meta.options` (by `id`). `seed` seeds the game's only
randomness source, `createRng(seed)`.

| member            | contract |
|-------------------|----------|
| `update(dtMs)`    | advance the simulation by `dtMs` (0 < dt ≤ 100) using internal accumulators. **Frame-rate independent:** advancing 5 000 ms in 16 ms frames and in 100 ms frames (no input) must give the same state. No-op when the game is over |
| `input(key)`      | `key` is a keypad key: `'0'`…`'9'`, `'*'`, `'#'`. Unknown keys are ignored. No-op when over |
| `render(lcd, language = 'pl')` | draw the **whole** frame into the 84×48 `lcd` (`lcd.clear()` first) using only `lcd` primitives — no canvas, DOM, `fillText`. Translate any HUD wording for `en`; language must not affect simulation state |
| `getScore()`      | current score (integer) |
| `isOver()`        | `true` once the game has ended; stays `true` |
| `getState()`      | deep-copied, JSON-serialisable snapshot (shape per game below). Mutating it must not affect the game |
| `drainEvents()`   | returns and clears the events `[{ type, … }]` emitted since the previous call (used for sound and tests) |
| `describe(language = 'pl')` | short sentence for screen readers in the requested language, e.g. `'Wynik 21. Poziom 3.'` / `'Score 21. Level 3.'` |

Pause, the pause/game-over overlays, high scores and restarting (= creating a new game) are **not** the game's job.
The shell stops calling `update()` while paused.

## Rules for game code

1. No `Math.random`, `Date`, `performance`, timers, DOM or canvas. All randomness through `createRng(seed)`.
2. Draw only through the `lcd` API (`src/lcd.js`): `clear`, `set`, `get`, `rect`, `frame`, `line`, `sprite`, `text`, `measure`,
   `invert`. Text uses the bitmap fonts `'5x7'` and `'3x5'` (Polish letters supported, text is upper-cased automatically).
3. Everything must fit the 84×48 screen. Tests render with `createLcd({ strict: true })`, which throws on any off-screen pixel
   or missing glyph.
4. Keep the display **legible**: nothing smaller than 2×2 px for gameplay objects unless the original needs it, no text on
   top of gameplay, no clutter. Compare ASCII dumps (`lcd.toAscii()`) before declaring a layout done.
5. Games never read each other and never import the shell.
6. Use the shared `fitNumber(lcd, value, maxWidth)` from `src/lcd.js` for bounded small-font score slots.
7. Polish remains the default for direct `render()`/`describe()` calls. Both languages must fit the strict LCD, including every
   option value and the English ampersand in “Wolf & Hare”. Do not localize game IDs, state fields, seeds or storage keys.

## `getState()` shapes (the page's e2e bots and the tests rely on these names)

**Snake** — `{ score, over, won, level, maze, cols: 28, rows: 12, snake: [{x, y}, …] /* head first */,
direction: 'up'|'down'|'left'|'right', food: {x, y} | null, bonus: {x, y, remaining} | null, eaten }`

**Tetris** — `{ score, over, level, lines, board: number[20][10] /* 0 empty, 1…7 locked piece id */,
piece: { type: 'I'|'O'|'T'|'S'|'Z'|'J'|'L', rotation: 0..3, x, y, cells: [{x, y}, …4] } | null, next: 'I'|…,
clearing: boolean }`

**Wolf & Hare** — `{ score, over, mode: 'A'|'B', penalty /* 0…3 in steps of 0.5 */, wolf: 0..3 /* 0 UL, 1 LL, 2 UR, 3 LR */,
hare: boolean, lap, inactiveChute: 0..3 | null, eggs: [{chute: 0..3, pos: 0..4}, …],
broken: [{chute: 0..3, ttl}, …] }`

**Space Impact** — `{ score, over, difficulty: 1..3, level, lives: 0..3, kills, player: {x, y},
enemies: [{x, y}, …], bullets: [{x, y}, …], explosions: [{x, y, ttl /* steps */}, …],
cooldown /* ms */, shield /* ms */ }`

**Breakout** — `{ score, over, won, level: 1..3, lives: 0..3, launched,
paddle: {x, width: 16}, ball: {x, y, dx, dy}, bricks: [{x, y}, …] }`

**Pong** — `{ score, over, won, level: 1..3, playerScore: 0..5, opponentScore: 0..5, hits,
player: {y}, opponent: {y}, ball: {x, y, dx, dy}, serving /* ms */ }`

**Racing** — `{ score, over, difficulty: 1..3, level, lane: 0..2, distance, passed, traffic: [{lane, y}, …] }`

**Pairs** — `{ score, over, won, pairs: 6|8, cols: 4, rows: 3|4, matchedPairs, attempts,
cursor: {x, y}, deck: number[] /* symbol ids 0..pairs-1 */, matched: boolean[],
faceUp: number[] /* card indices, at most two */, hideIn /* ms */ }`

**Minesweeper** — `{ score, over, won, started, mines: 5|8|10, flags, revealed /* safe cells */,
cols: 8, rows: 5, cursor: {x, y}, board: [{mine, adjacent: 0..8, revealed, flagged}, …] }`
The board is row-major. Mines are placed on the first reveal, not when the game is created.

**Sokoban** — `{ score, over, won, level: 1..5, moves, pushes, placed, clearIn /* ms */,
cols: 10, rows: 7, player: {x, y}, boxes: [{x, y}, …], goals: [{x, y}, …],
walls: boolean[] /* row-major */, canUndo }`

**Bantumi** — `{ score, opponentScore, over, won, level: 1..3, board: number[14],
cursor: 0..5, turn: 'player'|'ai', aiIn /* ms */, moves, captures }`

## Events

Events are plain objects with a `type`; extra fields are optional. Every event type that should make a sound must have a
pattern in `meta.sounds`.

- Snake: `eat`, `bonus-spawn`, `bonus-eat`, `bonus-expire`, `crash`, `win`
- Tetris: `move`, `rotate`, `lock`, `drop`, `clear` (`lines`), `level`, `over`
- Wolf & Hare: `tick`, `catch`, `miss` (`half`), `hare-in`, `hare-out`, `penalty-reset`, `lap`, `over`
- Space Impact: `move`, `fire`, `hit`, `miss`, `level` (`level`), `over`
- Breakout: `move`, `launch`, `bounce`, `brick`, `miss`, `level` (`level`), `win`, `over`
- Pong: `move`, `serve`, `hit` (`side`), `point` (`side`), `win`, `over`
- Racing: `move`, `pass`, `level` (`level`), `crash`
- Pairs: `move`, `flip`, `match`, `miss`, `hide`, `win`
- Minesweeper: `move`, `reveal`, `flag`, `win`, `over`
- Sokoban: `move`, `push`, `undo`, `clear`, `level` (`level`), `win`
- Bantumi: `move`, `sow`, `capture` (`stones`), `extra`, `ai`, `win`, `over`

## Tests (`tests/<id>.test.js`, `node:test` + `node:assert/strict`)

Use `tests/helpers.js` (`renderFrame`, `run`, `press`) and `createLcd({ strict: true })`. Required for every game:
Shared registry, timing, snapshot and strict-render fuzz checks also live in `tests/games.test.js`.

- **Rules as in `scope.md`** — each rule with concrete numbers there has a test (scripted scenarios with a fixed seed).
- **Determinism** — same seed + same inputs ⇒ same state; frame-size independence (16 ms vs 100 ms frames).
- **Rendering** — every reachable screen (start, mid-game, game over, special states) renders without throwing in strict
  mode, uses only 0/1 pixels, and is not blank; the frames of different states differ.
- **Fuzz** — thousands of seeded random key presses and updates never throw and never violate the invariants listed in
  the game's section of `scope.md` (for example: the snake never overlaps itself).
- **Snapshots** — `getState()` is a deep copy.
