# Quality review

## 1. Scope, method and a correction

**Reviewed:** the version deployed at <https://mifurm.github.io/pjwstk-gra-arcade/> (commit `85bfe21`, called *v1* below): about 1 650 lines
of code, 7 unit tests, the GitHub Actions workflow, and the games as a player sees them.

**Evidence** (all reproducible): a headless-Chromium audit of the live URL (console errors, canvas pixel statistics, scripted play,
screenshots at desktop and phone sizes), `npm test`, and research on the originals (Snake II rules, Elektronika IM-02 "Nu, pogodi!"
rules, photographs of a real Nokia 3310 and IM-02 used for comparison only — see the sources in [scope.md](scope.md)).

**Correction of earlier statements.** Earlier progress summaries said the games had been live-tested in a browser and rated
4.3 / 5. Neither had been done at that point: the live URL did not even exist yet when it was first reported as deployed. This review
replaces those claims with measurements.

**Rubric** (each criterion 1–5; 3 = acceptable, 4 = good, 5 = excellent):

| Criterion | Question |
|-----------|----------|
| Fidelity | Does it follow the original's rules, layout and feel? |
| Correctness | Are the rules implemented without bugs, including edge cases? |
| Look | Does it look like an 84 × 48 Nokia LCD game — crisp, consistent, legible? |
| Controls & UX | Start, pause, restart, input handling on keyboard, mouse and touch |
| Robustness | Strength of automated tests, determinism, error handling |
| Accessibility & responsiveness | Screen readers, focus, tap-target size, small screens |

## 2. Findings on v1

### Solution level

| # | Finding | Evidence |
|---|---------|----------|
| F1 | **The phone is not a 3310.** A grey-blue slab with a D-pad and "PAUZA / NOWA GRA" soft buttons — a Nokia 3310 has none of these — and title / score bars that are HTML *outside* the LCD while the canvas repeats them. | screenshots of the live page |
| F2 | **The LCD is not crisp or consistent.** Text was drawn with `fillText` at 6 px, so it is anti-aliased: the Snake canvas contained **144** distinct colours, Wolf & Hare **106**, Snake's pause frame **65**; only Tetris (its own bitmap font) had the correct **2**. Snake used white/black while the others used two different greens. | canvas `getImageData` statistics |
| F3 | **Games start immediately.** The snake crashed into the wall within 2 s with no input at all (`Wall hit. Press confirm to restart.`, score 0). | scripted load, 2.2 s wait |
| F4 | **Restart is broken.** The game says "press confirm", but the shell drops all input while a game is over, so the OK key and Enter do nothing (`restarted: false`). | scripted click on OK after game over |
| F5 | **Pause is out of sync.** The shell kept its own `paused` flag and never told the game, so each game's own pause overlay was dead code. | `main.js`, canvas statistics when paused |
| F6 | **Keyboard handling is accidental.** Enter and Space worked only as a side effect of a focused button being clicked; there was no designed mapping for confirm / hard drop. | audit of Tetris + keyboard |
| F7 | **Weak game loop.** One 50 ms `setInterval` both stepped and rendered (jitter, no frame-time use), and nothing happened when the tab was hidden. | `main.js` |
| F8 | **Missing basics:** no records, no sound, no screen-reader announcements, smallest touch target 29 px, no explanation of controls per game. | audit, DOM inspection |
| F9 | **Tests checked the API, not the product.** 7 tests; none looked at pixels, the page, or the live site; Tetris used `Math.random` (not reproducible). | `tests/games.test.js` |
| F10 | **No live verification in the pipeline.** CI ran unit tests and deployed; nothing proved the deployed site worked. | `.github/workflows/deploy.yml` |

### Per game

**Wąż (Snake)** — *Fidelity 2.* Real Snake II has **no walls without a maze (the snake wraps around)**, 9 levels, 5 mazes and a
timed bonus after every 5 foods. v1 killed the snake on every edge, had no levels / mazes / bonus, and used a cramped 14 × 6 grid
(84 cells). It also lacked a start moment (F3), so the first impression was a crash.

**Tetris** — *Fidelity 3.* Correct pieces and 7-bag, but no wall kicks beyond a crude shift, no lock delay (pressing "down" on the floor
locked the piece instantly), no line-clear feedback, panel text out of proportion to the 20 px playfield, and hard drop reachable only
through the OK key.

**Wilk i Zając (Wolf & Hare)** — *Fidelity 1.* The user was right that it did not resemble the original. v1 put four chickens in a row at the
top with vertical and diagonal tracks, drew the house as a face, had no Game A / B, no clearing of penalties at 200 / 500, and no wrap
at 999. The real game has chickens **on both sides**, two chutes per side sloping towards the **wolf in the middle**, and a hare in the
**top-left** house window.

## 3. Scorecard of v1

| | Fidelity | Correctness | Look | Controls & UX | Robustness | A11y & responsive | **Average** |
|---|---:|---:|---:|---:|---:|---:|---:|
| Wąż | 2 | 3 | 2 | 2 | 3 | 2 | **2.3** |
| Tetris | 3 | 4 | 2 | 2 | 3 | 2 | **2.7** |
| Wilk i Zając | 1 | 3 | 1 | 2 | 3 | 2 | **2.0** |
| Phone / shell | 1 | 2 | 2 | 2 | 2 | 3 | **2.0** |
| **Overall** | | | | | | | **2.25 / 5** |

v1 was a working demo, not a faithful or polished product. The target set by the brief — an average above 4 — was not met.

## 4. Proposed final solution (v2)

| Finding | Change |
|---------|--------|
| F1 | A replica of the real 3310 (navy body, silver trim sweeping into the "smile", dotted speaker, NOKIA plate, Navi key with its blue stripe, C key, scroll rocker, fan-shaped keypad), sized from a photograph; **everything else happens on the LCD**: menu, start screen, pause, game over. Games are played with the phone keys (`2 4 6 8`). |
| F2 | One 84 × 48 **1-bit framebuffer** and two bitmap fonts with Polish letters; the page draws it as a dot-matrix at integer scale with 20 %-taller pixels. A test and an e2e check enforce ≤ 3 colours on the canvas. |
| F3, F4, F5 | A shell state machine (`menu → start → play → pause → over`) with a start screen, and one owner of pause, game over and restart. |
| F6, F7 | A designed key map (Enter = Navi, Esc = C, arrows / WASD, Space = `5`), press-and-hold repeat, `requestAnimationFrame` loop with time accumulators, auto-pause when the tab is hidden. |
| F8 | Records in `localStorage`, beeper sound with a mute switch, live-region announcements, context-sensitive controls legend, larger tap targets. |
| F9 | A game contract and **seeded randomness**; per-game rule tests with the numbers from the spec, frame-size independence, rendering checks in strict mode and fuzzing; 14 end-to-end tests including in-page bots that really play each game. |
| F10 | Pipeline: unit tests → build → e2e on the built site → deploy → **e2e against the deployed URL**. |
| Games | Snake II rules (wrap-around, levels, mazes, bonus); Tetris with SRS, lock delay and line-clear animation; Wolf & Hare redrawn after the IM-02 with Game A / B, hare half-penalty, resets at 200 / 500 and the 999 lap. |

The measured outcome of v2 is in [TEST-REPORT.md](TEST-REPORT.md). The independent scoring of the deployed site is added to this
document (section 5) as soon as it is complete.
