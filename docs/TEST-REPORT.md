# Test report

How to reproduce everything below:

```bash
npm ci && npx playwright install chromium
npm test                                  # unit tests
npm run build && npm run test:e2e         # end-to-end tests on the built site
E2E_BROWSER=webkit npm run test:e2e       # the whole suite in WebKit (about 6 min)
E2E_BROWSER=webkit node --test --test-name-pattern='switching all fourteen|additional models|new handset|backlight|responsive' tests/e2e/arcade.e2e.mjs   # quick handset-only subset
E2E_BROWSER=webkit node --test --test-name-pattern='English|language|accessibility: announcements|responsive' tests/e2e/arcade.e2e.mjs   # bilingual UI subset
BASE_URL=https://mifurm.github.io/pjwstk-gra-arcade/ npm run test:e2e   # the same tests on the live site
```

## 1. Test layers and results

| Layer | Tests | Result | What it proves |
|-------|------:|:------:|----------------|
| Unit — LCD, fonts, RNG (`tests/lcd.test.js`) | 8 | pass | every glyph the UI uses exists and is consistent, Polish diacritics differ from their base letters, text is 1-bit and exactly measured, strict mode rejects off-screen pixels and unknown glyphs, the RNG is deterministic |
| Unit — phone shell, storage, audio, keys (`tests/phone.test.js`) | 16 | pass | menu / start / play / pause / over flows, all ten shortcuts including `0`, long numbered labels fit the LCD, option persistence, records (per score key, best-of-run, kept when a run is abandoned), sound mapping, screen-reader announcements, key mapping, failing `localStorage`, Web Audio absent or throwing |
| Unit — Snake (`tests/snake.test.js`) | 29 | pass | wrap-around, bonus after 5 foods and its value, turn queue, mazes (connected, ≥ 70 % free, start corridor free), win and crash, determinism and frame-size independence, strict rendering of every state, 19 000-action seeded fuzz |
| Unit — Tetris (`tests/tetris.test.js`) | 38 | pass | gravity table, lock delay and its 15 resets, SRS kicks, 7-bag, scoring, levels, 4 × 80 ms clear animation, game over, frame-size independence, strict rendering including 7-digit scores, 9 000-operation fuzz |
| Unit — Wolf & Hare (`tests/wolf-hare.test.js`) | 33 | pass | 5-position eggs, catch / miss, 1 vs 0.5 penalty with the hare, resets at 200 / 500, game A inactive-chute table, 999 lap, tempo properties, fairness of spawning, frame-size independence, 12 000-operation fuzz |
| Unit — shared game registry and contract (`tests/games.test.js`) | 25 | pass | all eleven real games open, render, pause and restart; every new option variant is deterministic and frame-rate independent; deep snapshots; 20 000 seeded actions with strict 1-bit rendering and rule invariants |
| Unit — Space Impact (`tests/space-impact.test.js`) | 3 | pass | movement bounds, 200 ms fire cooldown, a pilot earns points and advances waves, escaped enemies use up lives, frozen game over |
| Unit — Breakout (`tests/breakout.test.js`) | 3 | pass | launch, brick scoring, misses preserve the board, a paddle pilot clears all three boards for a win |
| Unit — Pong (`tests/pong.test.js`) | 3 | pass | paddle bounds, timed and manual serves, wins and losses at five points, rally scoring |
| Unit — Racing (`tests/racing.test.js`) | 2 | pass | lane bounds, collision, passing score, exact speed increase at 300 px, partial cars render safely |
| Unit — Pairs (`tests/pairs.test.js`) | 2 | pass | 800 ms mismatch reveal, blocked duplicate/third flips, both board sizes can be won with attempt bonuses |
| Unit — Minesweeper (`tests/minesweeper.test.js`) | 3 | pass | safe first-click neighbourhoods for every mine count, flood fill, adjacent counts, flags, correct/incorrect chording, wins and losses |
| Unit — Sokoban (`tests/sokoban.test.js`) | 3 | pass | blocked pushes, undo, all five original puzzles are solvable, exact 600 ms level transitions, cumulative scoring, 64-move undo limit |
| Unit — localization (`tests/i18n.test.js`) | 4 | pass | language precedence/validation, state-preserving changes for every game, unchanged seeded continuation, every English option and HUD in strict LCD mode, translated game-over screens and shared records |
| **Unit total** | **169** | **pass** | about 0.6 s |
| End-to-end (Playwright / Chromium) on the built `dist/` | 29 | pass | all fourteen phones, 140 game/model touch combinations, complete English UI and 168 bilingual responsive layouts; see section 2 |
| Focused bilingual UI (Playwright / WebKit) | 6 | pass | English page/model/game screens, state/settings preservation, language persistence and blocked storage, accessibility/mute, 168 layouts and tall side-panel regression |
| Previous baseline — WebKit, whole suite before localization | 26 | pass | historical full-suite result for the fourteen-phone collection; not a claim that the current 29-test suite was rerun in WebKit |

The original three-game cycle also included **mutation experiments** (hand-made faults in the rules: 72 for Snake, 44 for
Tetris, about 44 for Wolf & Hare). Every mutant was caught; the experiments exposed two real bugs (below).
These historical experiments and the independent review in section 3 were not repeated for the seven new games.

## 2. End-to-end scenarios (`tests/e2e/arcade.e2e.mjs`)

1. All assets are served with the right content types, and a live run serves the commit under test (`version.json`).
2. The page loads without console errors; the LCD canvas holds a whole number of 84 × 48 cells and **at most 3 colours** (no anti-aliasing).
3. Keyboard drives the menu and start screen; chosen options survive a reload.
4. On-screen keys work with mouse and with touch; holding a movement key repeats it (Tetris slides to the wall).
5. Snake: starts moving by itself, turns, ignores a 180° turn, pauses, and the same seed gives the same first food.
6. Snake: no maze → the edges wrap; maze 1 → the wall ends the game; Enter replays, Esc leaves.
7. Snake: an in-page bot steers to the food at level 3 and scores `7 × level` per food while the snake grows by one.
8. Tetris: move, rotate, soft drop (+1), hard drop (+2 per row), pause freezes gravity, stacking tops out, the record survives a reload.
9. Wolf & Hare: wolf positions follow the keys `1 3 7 9 / 4 6 / 2 8`; a bot catches ≥ 8 eggs; idling ends the game after three misses; replay starts fresh.
10. Wolf & Hare: game B uses all four chutes.
11. The game pauses by itself when the tab is hidden.
12. Accessibility: live-region announcements, 16 labelled keys of at least 36 × 34 px on a phone, visible shape-following focus rings
    (on the 3310 Tab walks all 16 keys in reading order and exactly one ring is shown at a time), sound toggle remembered.
13. Tab / Enter keep their normal meaning on a focused link (it opens in a new tab) while the keyboard still drives the phone afterwards.
14. Responsive: six viewports × fourteen models × two languages = **168 layouts**. Phones fit ordinary screens, while taller new models on small screens
    and all models in short landscape windows scroll rather than shrink below usable size. No horizontal overflow or clipped LCD;
    every key is ≥ 24 × 24 px and the LCD is ≥ 120 px wide.
15. Fuzz: 1 500 random key events in each of all eleven games with 4× speed produce no error.
16. Phone skins: switching through all fourteen models keeps the paused game, score, selected options and framebuffer, reuses the same
    16 buttons/canvas, updates accessible labels/year/artwork and returns to the original 3310 correctly. The selector never sends game input.
17. The chosen skin survives a reload, `?phone=` overrides it for one visit only, and an unknown value is ignored.
18. 6310 keys: every key is hit at its own centre (the painted shapes never overlap) and the gap between the scroll keys is not a key.
19. 6310: holding a key repeats it (Tetris slides to the wall).
20. All fourteen phone skins: touch taps open each of all eleven games, perform a game-specific action, pause, freeze, resume and leave
    (**140 game/skin combinations**), including the Matrix-era 8110 and the blue-backlit 6310i.
21. The catalogue lists all eleven games with the correct shortcuts; every keyboard shortcut opens its game, and scrolling reaches game 11.
22. 3310 keys react to their painted shape only: every key can be hit inside its own shape, while the plastic between keys and the corners
    of key boxes that lie outside a key's shape press nothing (mutation-checked: with `pointer-events` restored on the buttons it fails;
    it also passes in WebKit).
23. All additional models survive a reload; `?phone=6310i` loads the shared 6310 chassis without replacing the saved 8110,
    and an invalid saved model falls back to 3310.
24. Every added model's 16 key centres hit the correct painted shapes; keyboard focus follows the key, mobile targets are ≥ 36 × 34 px,
    and holding a movement key repeats it. This also covers the 6310i's reused chassis and the 8110 keypad; the earlier checks
    caught and corrected a wing-key contour hit-test ambiguity.
25. The green, grey, blue and ice palettes use at most three canvas colours and preserve exactly the same 84 × 48 menu pixels.
26. The phone's position does not depend on the side panel: in a 1280 × 720 window it stays inside the window even when the panel is made
    300 px taller (as a longer description or a wider system font does), the panel growing does not move it, and in a 1600 × 1400 window it
    is still centred (3310, 6310 and 6310i in both languages; mutation-checked before localization: with the previous CSS it fails at `158.3-854.3 of 720 px`).
27. English translates page/title/meta text, every phone option/description/hint, keypad accessibility labels, the game catalogue
    and all eleven games' start/pause screens; no visible Polish control/help copy remains (language names are intentionally autonyms).
28. Language changes preserve an active Pairs game, its non-default options, pause, finished Tetris state, model, mute and saved record.
    The settings and record remain correct after a reload.
29. The saved language survives reloads; a Polish URL override does not replace saved English; unsupported URL/stored values are safe.
    The English UI and language switching also work when `localStorage` is blocked.

Current bilingual run against `dist/`: **29 / 29 passed in about 84 s** (3 tests in parallel), using Chromium.
The **six focused WebKit checks passed in about 44 s**. Before localization, the whole 26-test suite passed in WebKit in about 6 minutes.
All **169 unit tests** also passed. Startup copy and the first LCD frame are initialized before exposing the app's ready hook;
language copy is not rebuilt on every animation frame, and the localized mute button updates immediately on click.
The deployment workflow runs the same end-to-end suite twice, on the built site before
publishing and against the live URL afterwards (see `.github/workflows/deploy.yml`).

**Found by the deployment pipeline.** The first CI run of the 8110 / 6310i commit failed on the Linux runner at `laptop-6310i` (the
84-layout responsive scenario) in Chromium, Firefox and WebKit, so nothing was deployed. The 6310i description wraps to three lines, which
made the side panel taller than a 720 px window; the phone, centred in that taller row, ended below the window edge. On macOS the narrower
system fonts leave the panel just under the window height, so the same scenario had passed locally. The phone is now aligned to the top of
its row, so its position no longer depends on the panel (scenario 26). The failure was reproduced locally by injecting DejaVu Sans, a typical
Linux font, into every page of a throwaway copy of the suite (not part of the repository): the old CSS fails exactly like CI, the new CSS
passes 26 / 26 in Chromium and in WebKit. The same CI run also showed one WebKit-only failure of the key-repeat check, which held the key for
a fixed 600 ms; it now waits up to 4 s for the movement.

## 3. Historical defects found and fixed in the original three-game cycle

| # | Found by | Defect | Fix |
|---|----------|--------|-----|
| 1 | font unit test | the 3 × 5 font had no `*` and `#` | glyphs added |
| 2 | Tetris unit tests | clearing two rows at once removed the wrong rows | corrected |
| 3 | Wolf mutation experiment | the penalty could reach 3.5 | clamped at 3 |
| 4 | first end-to-end run (my own assertions) | wrong expectation that the menu cursor resets; a one-character label rejected | tests corrected (the cursor staying on the last game is intended) |
| 5 | visual review of the phone | pause and game-over pop-ups left clipped fragments of the game beside them | full-screen pop-ups with a key hint |
| 6 | visual comparison on a bot-played stack | carved Tetris cells made rows and holes unreadable | solid 2 × 2 cells |
| 7 | measurement at 1× display density | the LCD filled 60 % of the glass height | cell height uses the glass height up to 1.5 × the width |
| 8 | Wolf & Hare author's question | after the 999 wrap the displayed score drops, so the record would be lost | the record is the best score of the run |
| 9 | independent code review | Enter swallowed on a focused link | links / summaries / buttons keep Enter and Space when keyboard-focused |
| 10 | independent code review | LCD clipped in windows shorter than ~600 px at 1× | cell size may drop to 1 px, the phone keeps ≥ 280 px width in short landscape windows (the page scrolls) |
| 11 | independent code review | keys as small as 30 × 19 px on a phone held sideways | same rule; every key ≥ 24 × 24 px is now an end-to-end assertion |
| 12 | independent code review | a blank LCD frame was painted on every resize | the last frame is redrawn after every resize; a device-pixel-ratio change is observed |
| 13 | independent code review | `package-lock.json` pointed at a private package mirror | canonical `registry.npmjs.org` URLs (integrity hashes unchanged) |
| 14 | independent code review | CI wait loop reused cache-buster values; live run did not check the commit | `cb=<run id>-<attempt>`, `EXPECT_COMMIT` asserted against `version.json`; deploy never cancelled mid-flight; write permissions only on the deploy job |
| 15 | independent code review | documentation links to files that did not exist | files added |
| 16 | independent code review | tempo curve loses the ≥ 5 % jump at hundreds from the 3rd lap | documented in `scope.md` (matters only after ≈ 2 000 points) |
| 17 | independent code review (suspicions) | audio unlock only on `pointerdown`; a record lost when a run is left from the pause screen; a stale stored value could win after a failed write | unlock on release and click; the record is banked when leaving; memory wins after a failed write |
| 18 | user review of the phone | the **C** key, the rocker and the keypad of the 3310 looked unnatural: CSS-rounded rectangles, a rotated box and two borders as chevrons | the front of the 3310 is redrawn as vectors traced from a public-domain photograph of the real phone: one-piece slanted C key and rocker with their printed symbols, flat Navi lens, tilted keypad lenses with digits and letters, the light ring with its chin and the LCD window; keys react to their painted shape and the focus ring follows it (scenarios 12 and 22) |

The independent review found **no game-logic defect** in any of the three games (it compared the SRS kick tables line by line, checked
frame-rate independence over 3 games × options × 4 seeds × 7 frame sizes with 0 differences, and fuzzed the shell with 300 runs of junk input).
