import { createRng } from '../rng.js';

// Wilk i Zając — a redraw of the Elektronika IM-02 "Nu, pogodi!" (Game & Watch "Egg" clone).
// Chutes and wolf positions: 0 upper-left, 1 lower-left, 2 upper-right, 3 lower-right.

const WIDTH = 84;
const HEIGHT = 48;

export const meta = {
  id: 'wolf-hare',
  title: 'Wilk i Zając',
  options: [{ id: 'mode', label: 'TRYB', values: ['A', 'B'], default: 'A', format: (value) => value }],
  scoreKey: (options = {}) => `wolf-hare-${options.mode === 'B' ? 'B' : 'A'}`,
  repeatKeys: [],
  controls: ['1 3 7 9  wilk w róg ekranu', '4 6  w lewo / w prawo', '2 8  kosz wyżej / niżej'],
  english: {
    title: 'Wolf & Hare',
    options: { mode: { label: 'MODE' } },
    controls: ['1 3 7 9  move wolf to a corner', '4 6  move left / right', '2 8  raise / lower basket'],
  },
  sounds: {
    tick: [[1100, 8]],
    catch: [[1500, 45]],
    miss: [[330, 110], [220, 170]],
    'hare-in': [[900, 30], [1200, 40]],
    'hare-out': [[1200, 30], [900, 40]],
    'penalty-reset': [[900, 60], [1200, 60], [1600, 120]],
    lap: [[1800, 55], [0, 45], [1800, 55], [0, 45], [1800, 55]],
    over: [[420, 160], [330, 160], [250, 330]],
  },
};

// ---- rules --------------------------------------------------------------------------------------

const LAST_POS = 4; // an egg rolls over positions 0…4; the step after 4 catches or breaks it
const MAX_PENALTY = 3;
const BROKEN_MS = 800;
const HARE_GAP_STEPS = { min: 20, max: 40 };
const HARE_STAY_STEPS = 12;
const RESET_SCORES = [200, 500];
const LAP_SCORE = 999;
const MAX_EGGS = { A: 3, B: 4 };

const TEMPO = { A: { start: 700, min: 160 }, B: { start: 560, min: 130 } };
const HUNDRED_START = 0.89; // every full hundred starts at 89 % of the previous hundred's start …
const HUNDRED_END = 0.82; // … and speeds up to 82 % of its own start by x99, so each hundred eases by 8.5 %
const LAP_FACTOR = 0.8; // each lap after 999 is 20 % faster than the one before it

const SPAWN_EVERY = {
  A: [[0, 5], [100, 4], [300, 3], [600, 2]],
  B: [[0, 4], [100, 3], [400, 2]],
};

// Milliseconds per egg step. Falls within each hundred, jumps back up by ≥ 5 % at every full
// hundred, never drops below the mode's minimum and is faster in every later lap.
export function tempoMs(mode, score, lap = 0) {
  const { start, min } = TEMPO[mode] ?? TEMPO.A;
  const hundred = Math.floor(score / 100);
  const within = (score % 100) / 99;
  const ms = start * HUNDRED_START ** hundred * (1 - (1 - HUNDRED_END) * within) * LAP_FACTOR ** lap;
  return Math.max(min, Math.round(ms));
}

// Egg steps between two spawns; shrinks with the score.
export function spawnEvery(mode, score) {
  const table = SPAWN_EVERY[mode] ?? SPAWN_EVERY.A;
  let steps = table[0][1];
  for (const [from, value] of table) if (score >= from) steps = value;
  return steps;
}

// Game A keeps one chute idle, depending on the penalty (0 → lower left, 0.5–1 → lower right,
// 1.5–2 → upper left, 2.5 → upper right). Game B uses all four.
export function inactiveChuteFor(penalty) {
  if (penalty < 0.5) return 1;
  if (penalty <= 1) return 3;
  if (penalty <= 2) return 0;
  return 2;
}

// Chutes that may receive a new egg (it appears at position 0). Every egg moves one position per
// step, so eggs only ever arrive one tick apart; the rule below keeps it that way (no second egg
// at position 0) and leaves the chosen chute's first two positions free.
export function spawnCandidates(mode, penalty, eggs) {
  if (eggs.length >= MAX_EGGS[mode] || eggs.some((egg) => egg.pos === 0)) return [];
  const idle = mode === 'A' ? inactiveChuteFor(penalty) : null;
  return [0, 1, 2, 3].filter(
    (chute) => chute !== idle && !eggs.some((egg) => egg.chute === chute && egg.pos <= 1),
  );
}

function formatPenalty(penalty) {
  return String(penalty).replace('.', ',');
}

// ---- art ----------------------------------------------------------------------------------------
// '#' lights a pixel, 'o' carves a hole, '.' is transparent (see lcd.sprite).

export const SPRITES = {
  egg: ['.#.', '###', '###', '.#.'],
  // Faces right (the right-hand hens); the left-hand hens are mirrored. Tail towards the chute.
  hen: [
    '......#.#.',
    '.....#####',
    '#....#o###',
    '##..#####.',
    '#########.',
    '.########.',
    '..######..',
    '...#..#...',
  ],
  // The same hen with her tail up, while a freshly laid egg sits at position 0.
  henLaying: [
    '#.....#.#.',
    '##...#####',
    '##...#o###',
    '##..#####.',
    '#########.',
    '.########.',
    '..######..',
    '...#..#...',
  ],
  chick: ['....###..', '...#####.', '...#o####', '...#####.', '.#######.', '########.', '.######..', '..#..#...'],
  chickHalf: ['....#', '...##', '...#o', '...##', '.####', '#####', '.####', '..#..'],
  house: [
    '........####.##.....',
    '.....##########.....',
    '..################..',
    '####################',
    '..##...........###..',
    '..##...........###..',
    '..##...........###..',
    '..##...........###..',
    '..##...........###..',
    '..##...........###..',
    '..################..',
  ],
  window: ['.....#.....', '.....#.....', '###########', '.....#.....', '.....#.....', '.....#.....'],
  hare: ['.##.##.', '.##.##.', '.##.##.', '#######', '#o###o#', '.#####.'],
  hareAlt: ['##...##', '.##.##.', '.##.##.', '#######', '#o###o#', '.#####.'],
  shell: ['#.#.#.#.#', '#########', '.#######.', '..#####..'],
  hatchling: ['..##..', '.#o##.', '##.##.', '.####.', '.####.', '..#.#.'],
};

const BASKET = ['#.....#', '#.....#', '##...##', '#######', '#######', '.#####.'];
const TAIL = ['...#', '..##', '..##', '.###', '.###', '###.', '###.', '###.', '##..'];
const HEAD = [
  '.......#...#.',
  '.......##.##.',
  '......###.###',
  '......#######',
  '.....########',
  '....#########',
  '..###o#######',
  '#############',
  '###########..',
  '.#########...',
  '....#######..',
];
const TORSO = [
  '..####..',
  '.######.',
  '########',
  '########',
  '########',
  '........',
  '########',
  '########',
  '........',
  '########',
  '########',
  '........',
  '########',
  '########',
  '########',
  '########',
];
const LEGS = [
  '..########',
  '..###..###',
  '..###..###',
  '..###..###',
  '..###..###',
  '..###..###',
  '#####.####',
  '#####.####',
];
const ARM_HIGH = ['###', '###'];
const ARM_LOW = [
  '.##',
  '.##',
  '.##',
  '.##',
  '.##',
  '##.',
  '##.',
  '##.',
  '##.',
  '##.',
  '##.',
  '##.',
];

// The wolf as [rows, x, y] layers for the left-facing pose; the right-facing pose is the mirror
// image. Reaching the lower basket he crouches (head, torso and tail drop, the legs get shorter).
export const WOLF_POSES = {
  high: [[TAIL, 46, 33], [LEGS, 36, 39], [TORSO, 38, 23], [HEAD, 35, 12], [ARM_HIGH, 35, 28], [BASKET, 28, 27]],
  low: [[TAIL, 46, 36], [LEGS.slice(3), 36, 42], [TORSO, 38, 26], [HEAD, 35, 15], [ARM_LOW, 35, 29], [BASKET, 28, 40]],
};

const EGG_W = 3;
const EGG_H = 4;
const HEN_W = 10;
const HEN_H = 8;
const WINDOW = { x: 4, y: 4 };
const HARE = { x: 6, y: 4 };

// Upper and lower chute of the left side (the right side is the mirror image). The hen sits on
// the flat perch (rows `perch`, `perch + 1`); from `from` the 2 px thick chute slopes down to `to`.
const CHUTE_ROWS = [
  { perch: 20, from: [11, 20], to: [30, 25] },
  { perch: 33, from: [11, 33], to: [30, 38] },
];
const EGG_CENTRES = [13, 17, 21, 25, 29];
const POST_X = 22;
const PENALTY_X = 26;
const PENALTY_STEP = 11;

function mirrorX(x, width = 1) {
  return WIDTH - width - x;
}

function chuteY({ from, to }, x) {
  return from[1] + Math.round(((x - from[0]) * (to[1] - from[1])) / (to[0] - from[0]));
}

function eggSlot(chute, pos) {
  const row = CHUTE_ROWS[chute & 1];
  const centre = EGG_CENTRES[pos];
  const x = centre - 1;
  return { x: chute >= 2 ? mirrorX(x, EGG_W) : x, y: chuteY(row, centre) - EGG_H - 1 };
}

function drawHouse(lcd, hare, blink) {
  lcd.sprite(SPRITES.house, 0, 0);
  if (!hare) lcd.sprite(SPRITES.window, WINDOW.x, WINDOW.y);
  else lcd.sprite(blink ? SPRITES.hare : SPRITES.hareAlt, HARE.x, HARE.y);
}

function drawPenalty(lcd, penalty, blink) {
  const full = Math.floor(penalty);
  for (let i = 0; i < full; i += 1) lcd.sprite(SPRITES.chick, PENALTY_X + i * PENALTY_STEP, 1);
  if (penalty > full && blink) lcd.sprite(SPRITES.chickHalf, PENALTY_X + full * PENALTY_STEP, 1);
}

function drawChutes(lcd, eggs) {
  for (let chute = 0; chute < 4; chute += 1) {
    const right = chute >= 2;
    const row = CHUTE_ROWS[chute & 1];
    const put = (x, y) => lcd.set(right ? mirrorX(x) : x, y);
    for (let x = 0; x < row.from[0]; x += 1) {
      put(x, row.perch);
      put(x, row.perch + 1);
    }
    for (let x = row.from[0]; x <= row.to[0]; x += 1) {
      put(x, chuteY(row, x));
      put(x, chuteY(row, x) + 1);
    }
    for (let y = chuteY(row, POST_X) + 2; y < chuteY(row, POST_X) + 6; y += 1) put(POST_X, y);
    const laying = eggs.some((egg) => egg.chute === chute && egg.pos === 0);
    lcd.sprite(laying ? SPRITES.henLaying : SPRITES.hen, right ? mirrorX(1, HEN_W) : 1, row.perch - HEN_H, {
      flipX: !right,
    });
  }
}

function drawBroken(lcd, chute) {
  const right = chute >= 2;
  lcd.sprite(SPRITES.shell, right ? mirrorX(17, 9) : 17, HEIGHT - 5, { flipX: right });
  lcd.sprite(SPRITES.hatchling, right ? mirrorX(10, 6) : 10, HEIGHT - 7, { flipX: right });
}

function drawWolf(lcd, wolf) {
  const right = wolf >= 2;
  for (const [rows, x, y] of WOLF_POSES[wolf & 1 ? 'low' : 'high']) {
    lcd.sprite(rows, right ? mirrorX(x, rows[0].length) : x, y, { flipX: right });
  }
}

// Draws one whole frame from a plain scene description (the game's state plus the blink phase).
export function drawScene(lcd, { score, penalty, wolf, hare, eggs, broken, blink = true }) {
  lcd.clear();
  drawHouse(lcd, hare, blink);
  lcd.text(String(score).padStart(3, '0'), WIDTH - 1, 1, { align: 'right' });
  drawPenalty(lcd, penalty, blink);
  drawChutes(lcd, eggs);
  lcd.rect(0, HEIGHT - 1, WIDTH, 1);
  for (const { chute, pos } of eggs) {
    const { x, y } = eggSlot(chute, pos);
    lcd.sprite(SPRITES.egg, x, y);
  }
  for (const { chute } of broken) drawBroken(lcd, chute);
  drawWolf(lcd, wolf);
}

// ---- game ---------------------------------------------------------------------------------------

const BLINK_MS = 300;

export function createGame(options = {}, { seed = 1 } = {}) {
  const mode = options?.mode === 'B' ? 'B' : 'A';
  const rng = createRng(seed);

  let score = 0;
  let lap = 0;
  let penalty = 0;
  let wolf = 1;
  let hare = false;
  let over = false;
  let eggs = [];
  let broken = [];
  let events = [];
  let sinceSpawn = spawnEvery(mode, 0);
  let hareSteps = rng.range(HARE_GAP_STEPS.min, HARE_GAP_STEPS.max);
  let sinceStep = 0;
  let clock = 0;

  function input(key) {
    if (over) return;
    const row = wolf & 1;
    const side = wolf >> 1;
    switch (key) {
      case '1': wolf = 0; break;
      case '7': wolf = 1; break;
      case '3': wolf = 2; break;
      case '9': wolf = 3; break;
      case '4': wolf = row; break;
      case '6': wolf = 2 + row; break;
      case '2': wolf = side * 2; break;
      case '8': wolf = side * 2 + 1; break;
      default:
    }
  }

  function catchEgg(chute, outcome) {
    const wrapped = score >= LAP_SCORE;
    score = wrapped ? 0 : score + 1;
    outcome.push({ type: 'catch', chute, score });
    if (wrapped) {
      lap += 1;
      outcome.push({ type: 'lap', lap });
    }
    if (RESET_SCORES.includes(score)) {
      outcome.push({ type: 'penalty-reset', score, cleared: penalty });
      penalty = 0;
    }
  }

  function breakEgg(chute, outcome) {
    const half = hare;
    penalty = Math.min(MAX_PENALTY, penalty + (half ? 0.5 : 1));
    broken.push({ chute, ttl: BROKEN_MS });
    outcome.push({ type: 'miss', chute, half, penalty });
  }

  // One tick of the game clock: every egg rolls one position; the step after position 4 resolves it.
  function step() {
    const outcome = [];
    const rolled = eggs.length > 0;
    const stillRolling = [];
    for (const egg of eggs) {
      egg.pos += 1;
      if (egg.pos <= LAST_POS) stillRolling.push(egg);
      else if (egg.chute === wolf) catchEgg(egg.chute, outcome);
      else breakEgg(egg.chute, outcome);
    }
    eggs = stillRolling;

    if (penalty >= MAX_PENALTY) {
      over = true;
      outcome.push({ type: 'over', score });
      events.push({ type: 'tick' }, ...outcome);
      return;
    }

    hareSteps -= 1;
    if (hareSteps === 0) {
      hare = !hare;
      hareSteps = hare ? HARE_STAY_STEPS : rng.range(HARE_GAP_STEPS.min, HARE_GAP_STEPS.max);
      outcome.push({ type: hare ? 'hare-in' : 'hare-out' });
    }

    sinceSpawn += 1;
    let spawned = false;
    if (sinceSpawn >= spawnEvery(mode, score)) {
      const candidates = spawnCandidates(mode, penalty, eggs);
      if (candidates.length > 0) {
        eggs.push({ chute: rng.pick(candidates), pos: 0 });
        sinceSpawn = 0;
        spawned = true;
      }
    }

    if (rolled || spawned) events.push({ type: 'tick' });
    events.push(...outcome);
  }

  function elapse(ms) {
    clock += ms;
    for (const crash of broken) crash.ttl -= ms;
    broken = broken.filter((crash) => crash.ttl > 0);
  }

  function update(dtMs) {
    if (over || !(dtMs > 0) || !Number.isFinite(dtMs)) return;
    let left = dtMs;
    while (left > 0) {
      const need = tempoMs(mode, score, lap) - sinceStep;
      if (need > left) {
        elapse(left);
        sinceStep += left;
        return;
      }
      elapse(need);
      left -= need;
      sinceStep = 0;
      step();
      if (over) return;
    }
  }

  function getState() {
    return {
      score,
      over,
      mode,
      penalty,
      wolf,
      hare,
      lap,
      inactiveChute: mode === 'A' ? inactiveChuteFor(penalty) : null,
      eggs: eggs.map(({ chute, pos }) => ({ chute, pos })),
      broken: broken.map(({ chute, ttl }) => ({ chute, ttl })),
    };
  }

  return {
    update,
    input,
    render(lcd) {
      drawScene(lcd, { score, penalty, wolf, hare, eggs, broken, blink: Math.floor(clock / BLINK_MS) % 2 === 0 });
    },
    getScore: () => score,
    isOver: () => over,
    getState,
    drainEvents() {
      const drained = events;
      events = [];
      return drained;
    },
    describe: (language = 'pl') => language === 'en'
      ? `Score ${score}. Penalties ${penalty}.`
      : `Wynik ${score}. Kary ${formatPenalty(penalty)}.`,
  };
}
