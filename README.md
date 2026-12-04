# Nokia Arcade — 14 classic phones, 11 retro games

Eleven games on an 84 × 48 monochrome LCD inside **14 CSS/SVG Nokia-inspired phones from 1996–2002** — playable with the keyboard,
the mouse and touch. An unofficial, educational fan project: all code and pixel art are original, no original assets are used.

**Live:** <https://mifurm.github.io/pjwstk-gra-arcade/> · **Rules and sources:** [scope.md](scope.md) ·
**Quality review:** [docs/REVIEW.md](docs/REVIEW.md) · **Test report:** [docs/TEST-REPORT.md](docs/TEST-REPORT.md)

<p>
  <img src="docs/img/phone-wolf-play.png" alt="Wolf &amp; Hare running in the Nokia 3310 skin" height="560">
  <img src="docs/img/phone-6310-wolf-play.png" alt="The same game in the Nokia 6310 skin" height="560">
</p>

## The games

Our eleven favourites were chosen for legible monochrome play, simple keypad controls and a mix of action and puzzles.
This is a curated arcade, **not** a claim that all eleven shipped on the real handsets. Every game is available on **all 14** skins.

| Menu key | Game | Based on | What is faithful | What is our own |
|----------|------|----------|------------------|-----------------|
| `1` | **Wąż (Snake)** | Nokia **Snake II** | 9 levels, no walls and wrap-around without a maze, mazes, bonus after every 5 foods that is worth more the faster you eat it | scoring constants, bonus lifetime, layouts of mazes 2–5 |
| `2` | **Tetris** | classic Tetris (not on the real 3310) | 10 × 20 board, 7-bag, SRS rotation with wall kicks, lock delay, guideline-style scoring and levels | the speed table, 2 × 2 px cells to fit 20 rows on 48 px |
| `3` | **Wilk i Zając (Wolf & Hare)** | Elektronika **IM-02 "Nu, pogodi!"** (clone of Game & Watch *Egg*) | four chickens and four sloping chutes, wolf with a basket in four positions, 5 egg positions per chute, hare in the house window halves the penalty, penalties cleared at 200 and 500 points, Game A (3 chutes) / Game B (4 chutes), wrap after 999 | pixel art, exact tempo curve, hare timing |
| `4` | **Space Impact** | horizontal phone shoot-'em-ups | steer a ship and shoot approaching enemies | survival rules, three lives, enemy waves, difficulty and sprites |
| `5` | **Breakout** | brick-breaking arcade games | paddle, bouncing ball and destructible bricks | three 24-brick boards, three lives, launch control and tempo |
| `6` | **Pong** | paddle tennis | paddle rebounds and first-to-five points against a computer | three difficulty levels, AI timing and rally scoring |
| `7` | **Wyścigi (Racing)** | keypad lane racers | change lanes and avoid traffic | three lanes, increasing speed and distance scoring |
| `8` | **Pary (Pairs)** | phone memory games such as Pairs II | uncover two symbols and remember matching pairs | 6- or 8-pair boards, reveal timing and scoring |
| `9` | **Saper (Minesweeper)** | classic minesweeper | adjacent-mine counts, flags, empty-area flood fill and chording | 8 × 5 board, safe opening area and three mine counts |
| `0` | **Sokoban** | box-pushing puzzles | push (never pull) boxes onto goals, with undo | five original levels, 64-move undo and scoring |
| · | **Bantumi** | Kalah / mancala | six pits, one store, sowing, captures and an extra turn from a store finish | a deterministic three-level phone opponent |

Everything with a number — and every place where the sources are silent — is written down in [scope.md](scope.md).
Scroll through all eleven games on the LCD, or open **Lista 11 gier** beside the phone to see the full lineup and its shortcuts.

## Languages

Choose **English** or **Polski** using **Language / Język** beside the phone. This changes the page, phone descriptions,
game names/options/help, LCD menus and HUD labels, sound controls and screen-reader announcements. Polish remains the default.

The choice is saved separately from the phone and game settings. `?lang=en` or `?lang=pl` overrides it for one visit without
replacing the saved preference; combine it with a handset, for example `?lang=en&phone=8110`. Unsupported values are ignored.
Changing language does **not** restart a game, consume input, alter its timer/seed, or change the score, options, pause state,
phone, sound setting or high scores. Both languages share the same records.

## Controls

Use **Phone appearance / Wygląd telefonu** beside the phone (below it on mobile) to choose a handset. The default remains the 3310; the original
3310 and 6310 artwork is unchanged.

| Model | Released | Visual identity |
|-------|----------|-----------------|
| **3310** | 2000 | navy shell, silver surround, slanted C/rocker and lens-shaped Navi key |
| **6310** | 2001 | silver shell, three earpiece slits, oval scroll keys and tilted digit keys |
| **5110** | 1998 | external antenna, circular earpiece, blue removable-style front and separate arrow keys |
| **6110** | 1998 | blue/violet chameleon-style shell, antenna, three earpiece slots and dark keys |
| **3210** | 1999 | internal antenna, graphite/green shell and slanted scroll rocker |
| **7110** | 1999 | tall green body, large WAP-style window, Navi roller and open sliding keypad cover |
| **8210** | 1999 | compact cobalt shell, black upper panel and silver side trim |
| **8850** | 1999 | aluminium-style finish, chrome keys, pale display and open silver slider |
| **6210** | 2000 | slender graphite body, long earpiece vents and silver screen surround |
| **8250** | 2000 | silver/lavender body, butterfly-inspired keys and blue LCD backlight |
| **8310** | 2001 | red Xpress-on-style front, silver sides and fan-shaped dark keypad |
| **6510** | 2002 | champagne finish, chrome details and ice-blue LCD backlight |
| **8110** | 1996 | black Matrix-era “banana”, external antenna, green LCD and extended sliding keypad cover |
| **6310i** | 2002 | shared 6310 chassis in gold/graphite Mistral Beige, white key legends and blue LCD backlight |

The original **Matrix phone is the 8110, not the 7110**. The film used a modified snap-open prop; the retail 8110's cover was
manual. This arcade shows the 8110 with its cover open for play; it does not simulate that mechanism. The **6310i** is a separate
selection from the green-screen 6310, while reusing its closely related physical chassis.

The choice is remembered. `?phone=8250` (or any model in the table) selects a skin for one visit without replacing the saved
preference; invalid values are ignored. Switching changes only artwork, key labels and backlight colours: the running game,
options, score, pause state, sound setting and 84 × 48 framebuffer are preserved. These are **visual adaptations**, not emulators
of each handset's display resolution, firmware or physical size. Taller models keep at least 260 px width when space allows,
so a short screen can scroll instead of shrinking the LCD and keys.

On the **3310, 5110 and 3210**, Navi selects/pauses and **C** goes back. On the other models, the **left soft key** selects/pauses
and the **right soft key** goes back. The two scroll buttons (the upper/lower half of the 7110's roller) move up/down;
green/red handset and power markings are decorative. The 7110, 8850 and 8110 slider covers stay open, keeping every keypad key available.

The phone keys are the real thing: the **Navi** key selects / pauses, **C** goes back, the rocker scrolls, and the keypad is
the game pad (`2 4 6 8` move, as in Snake II). On a computer:

| Keyboard | Phone key | Menu | In a game |
|----------|-----------|------|-----------|
| `Enter` | Navi | open / select | pause · resume |
| `Esc`, `Backspace` | C | back | pause (then leave) |
| `↑ ↓ ← →`, `W A S D` | scroll / `2 8 4 6` | choose game and options | move |
| `1`–`9`, `0` | digit keys | open game 1–9; `0` opens game 10; scroll to game 11 | game-specific; Wilk i Zając uses corners (`1 3 7 9`) |
| `Space` | `5` | open game 5 | action: drop, fire, launch, serve or reveal |
| `*` | `*` | – | Saper: flag · Sokoban: undo |
| `P` | – | – | pause |

Holding a movement key (or pressing and holding an on-screen key) repeats it. The page shows the controls for the current
screen next to the phone. Digit keys are menu shortcuts; `2/8` scroll option rows only on the start screen.
After you press `Tab`, the phone keys behave like ordinary buttons (`Enter` / `Space` press the focused key),
so the page stays usable with a keyboard or a screen reader. Records and options are stored in `localStorage`; sound can be switched off.

## How it is built

```
index.html · styles.css          the phone: vector artwork + one HTML button per key (with an SVG face), sized in photo pixels
                                 (the 6310 skin is drawn in the pixels of another reference photo: see the "6310 skin" comment in styles.css)
src/skins.js                     fourteen-model catalogue, original 300-unit SVG profiles, shared-chassis mapping and LCD palettes
src/i18n.js                      Polish/English page and shell copy, translated model descriptions and display-metadata helpers
src/main.js                      page glue: animation loop, canvas dot-matrix, keyboard/pointer/touch, audio, a11y hooks
src/phone.js                     the "phone" state machine: menu → start screen → game → pause / game over, records
src/lcd.js  src/font.js          84 × 48 1-bit framebuffer, 5×7 and 3×5 bitmap fonts (with Polish letters)
src/games/*.js                   one module per game + shared registry, see docs/game-contract.md
src/rng.js  src/audio.js  src/storage.js  src/keys.js
tests/                           unit tests (node:test)      tests/e2e/   end-to-end tests (Playwright)
scripts/                         build, static server, documentation screenshots
```

Design decisions worth knowing:

- **A 3310 drawn from a photograph.** The artwork of the 3310 skin is a vector redraw of a public-domain photo of a real 3310 (Wikimedia
  Commons, "Nokia 3310 blue.jpg", Michael Brandtner): outlines and prints (digits, letters, the **C** and rocker symbols, the wordmark) were
  traced from it, mirrored about the phone's axis and smoothed; colours were sampled from it. Every measurement of the skin is a pixel of
  that photo. The **C** key and the rocker are the one-piece, slanted shapes of the real phone (the rocker is pressed at either end),
  the Navi key is the flat lens with its blue bar, and the keypad keys are the tilted lenses with their letters.
- **Keys react to their painted shape.** Each key is a `<button>` whose face is a small SVG; the button itself ignores the pointer and
  only the painted shape counts, so neighbouring keys never steal each other's clicks. The focus ring follows the outline of the key.
- **One game, fourteen bodies.** New skins reuse the same 16 buttons and canvas, with per-model SVG outlines, key geometry and four
  backlight palettes. Neither changing the handset nor selecting its menu option sends input to the game.
- **Two languages, one run.** Games supply English display metadata and accept a language when rendering/describing themselves.
  The shell changes only display copy; game IDs, state, random sequence, stored options and record keys stay language-independent.
- **A real 84 × 48 LCD.** Games draw into a 1-bit framebuffer (`createLcd`) — no canvas, no `fillText`. The page draws that frame as
  a dot-matrix at an integer scale (cells with a 1 px gap) and with pixels about 20 % taller than wide, like the real display.
  The result is crisp at any zoom or device-pixel ratio.
- **A tiny game contract** ([docs/game-contract.md](docs/game-contract.md)): `meta` + `createGame(options, { seed })` with
  `update(dt)`, `input(key)`, `render(lcd)`, `getState()` and `drainEvents()`. The shell owns menus, pause, records and sound; a game
  only simulates and draws itself, so each game is testable without a browser.
- **Deterministic.** All randomness comes from a seeded generator; `?seed=123` reproduces a game. `?timescale=4` speeds games up
  (used by the end-to-end tests).
- **Frame-rate independent.** Games advance with time accumulators; 16 ms and 100 ms frames give the same result.
- **Accessible.** Every key is a real `<button>` with a Polish label, a live region announces menu and game events, the canvas has a
  descriptive label, focus rings are visible, the game pauses when the tab is hidden.

## Development

```bash
npm ci                                  # installs Playwright (dev only; the site itself has no dependencies)
npm test                                # unit tests: LCD, fonts, RNG, shell, and the rules of every game
npm run build                           # writes dist/ (index.html, styles.css, src/, version.json)
npm run serve                           # serves dist/ at http://127.0.0.1:4173/
npx playwright install chromium         # once
npm run test:e2e                        # end-to-end tests against the freshly built dist/
BASE_URL=https://mifurm.github.io/pjwstk-gra-arcade/ npm run test:e2e   # the same tests against the live site
npm run screenshots                     # regenerates docs/img/*.png from the built site
```

### Continuous delivery

`.github/workflows/deploy.yml` runs on every push to `main`: **unit tests → build → end-to-end tests on the built site → deploy to
GitHub Pages → the same end-to-end tests against the deployed URL** (after waiting for `version.json` to report the new commit).
Pull requests run the first three steps only. In parallel, an informational job runs the end-to-end suite in Firefox and WebKit
(`E2E_BROWSER=firefox|webkit npm run test:e2e`); it reports but never blocks a deployment.

## Legal

Nokia and the handset model names are trademarks of their respective owners; this project is not affiliated with or endorsed by them. No Nokia, Elektronika
or Nintendo code, graphics or sounds are used. The outlines and prints of the 3310 artwork were traced from a public-domain photograph
(Wikimedia Commons, "Nokia 3310 blue.jpg", Michael Brandtner); the photo itself is not part of the repository. Other reference photos used
while designing (Wikimedia Commons, CC BY-SA 3.0 / 4.0 or public domain; listed in [scope.md](scope.md)) were only looked at and are not part
of the repository either. Additional handset designs are original vector interpretations of the industrial designs, not photo
traces; their reference pages are listed in [scope.md](scope.md).
