const WIDTH = 84;
const HEIGHT = 48;
const INITIAL_TICK_MS = 125;
const SPAWN_INTERVAL = 16;
const HARE_CYCLE = 80;
const HARE_START = 48;
const HARE_DURATION = 16;

const COLORS = {
  background: '#e5edc7',
  track: '#87966e',
  ink: '#263629',
  house: '#536747',
};

const TRACKS = [
  [[22, 12], [22, 16], [23, 19], [22, 22], [22, 25], [22, 29]],
  [[62, 12], [62, 16], [61, 19], [62, 22], [62, 25], [62, 29]],
  [[38, 12], [35, 16], [32, 20], [29, 24], [25, 29], [22, 35]],
  [[46, 12], [49, 16], [52, 20], [55, 24], [59, 29], [62, 35]],
];

const TRACK_DURATIONS = [18, 18, 24, 24];
const WOLF_POSITIONS = [
  { x: 22, y: 29 },
  { x: 62, y: 29 },
  { x: 22, y: 35 },
  { x: 62, y: 35 },
];
const NESTS = [22, 62, 38, 46];
const WOLF_PIXELS = [
  '00100100',
  '01111110',
  '11111111',
  '01101110',
  '00111100',
  '01111110',
  '01011010',
];
const HARE_PIXELS = [
  '01010',
  '01010',
  '01110',
  '11111',
  '10101',
  '01110',
];

function interpolateTrack(track, progress) {
  const scaled = Math.min(progress, 1) * (track.length - 1);
  const index = Math.min(Math.floor(scaled), track.length - 2);
  const fraction = scaled - index;
  const [x1, y1] = track[index];
  const [x2, y2] = track[index + 1];
  return {
    x: x1 + (x2 - x1) * fraction,
    y: y1 + (y2 - y1) * fraction,
  };
}

function createGame() {
  let score;
  let misses;
  let penaltyHalfPoints;
  let wolfPosition;
  let eggs;
  let spawnTimer;
  let randomState;
  let ticks;
  let hareVisible;
  let paused;
  let over;

  function restart() {
    score = 0;
    misses = 0;
    penaltyHalfPoints = 0;
    wolfPosition = 2;
    eggs = [];
    spawnTimer = 0;
    randomState = 0x6d2b79f5;
    ticks = 0;
    hareVisible = false;
    paused = false;
    over = false;
  }

  function nextTrack() {
    randomState ^= randomState << 13;
    randomState ^= randomState >>> 17;
    randomState ^= randomState << 5;
    randomState >>>= 0;
    return randomState & 3;
  }

  function getFallSpeed() {
    return 1 + Math.min(score, 20) * 0.075;
  }

  function getSpawnInterval() {
    return Math.max(6, SPAWN_INTERVAL - Math.floor(score / 3));
  }

  function getScore() {
    return score;
  }

  function getState() {
    return {
      score,
      misses,
      penaltyHalfPoints,
      wolfPosition,
      eggs: eggs.map((egg) => ({
        track: egg.track,
        progress: egg.progress,
        ...interpolateTrack(TRACKS[egg.track], egg.progress),
      })),
      spawnTimer,
      ticks,
      hareVisible,
      paused,
      over,
    };
  }

  function getStatus() {
    if (over) {
      return {
        over: true,
        message: 'Koniec gry — wybierz 3 lub naciśnij OK.',
      };
    }

    return {
      over: false,
      message: paused ? 'Pauza' : '',
    };
  }

  function getTickMs() {
    return Math.max(60, INITIAL_TICK_MS - score * 3);
  }

  function input(action) {
    if (action === 'confirm' && over) {
      restart();
      return;
    }
    if (over) return;

    if (action === 'pause') {
      paused = !paused;
      return;
    }
    if (paused) return;

    const column = wolfPosition % 2;
    const row = Math.floor(wolfPosition / 2);
    if (action === 'left') wolfPosition = row * 2;
    else if (action === 'right') wolfPosition = row * 2 + 1;
    else if (action === 'up') wolfPosition = column;
    else if (action === 'down') wolfPosition = 2 + column;
  }

  function step() {
    if (over || paused) return;

    ticks += 1;
    const cyclePosition = ticks % HARE_CYCLE;
    hareVisible = cyclePosition >= HARE_START
      && cyclePosition < HARE_START + HARE_DURATION;

    const fallSpeed = getFallSpeed();
    const remainingEggs = [];

    for (const egg of eggs) {
      egg.progress += fallSpeed / TRACK_DURATIONS[egg.track];
      if (egg.progress >= 1) {
        if (egg.track === wolfPosition) {
          score += 1;
        } else {
          misses += 1;
          penaltyHalfPoints += hareVisible ? 1 : 2;
          if (penaltyHalfPoints >= 6) {
            over = true;
            break;
          }
        }
      } else {
        remainingEggs.push(egg);
      }
    }

    eggs = over ? [] : remainingEggs;
    if (over) return;

    spawnTimer += 1;
    if (spawnTimer >= getSpawnInterval()) {
      spawnTimer = 0;
      const track = nextTrack();
      eggs.push({ track, progress: 0 });
    }
  }

  function drawHouse(ctx) {
    ctx.fillStyle = COLORS.house;
    ctx.fillRect(1, 12, 17, 7);
    ctx.fillRect(3, 10, 13, 2);
    ctx.fillRect(5, 9, 9, 1);
    ctx.fillRect(7, 8, 5, 1);
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(3, 13, 13, 4);
    ctx.fillRect(8, 15, 3, 4);
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(5, 14, 2, 2);
    ctx.fillRect(12, 14, 2, 2);
    ctx.fillRect(8, 18, 3, 1);

    if (hareVisible) {
      ctx.fillStyle = COLORS.ink;
      for (let y = 0; y < HARE_PIXELS.length; y += 1) {
        for (let x = 0; x < HARE_PIXELS[y].length; x += 1) {
          if (HARE_PIXELS[y][x] === '1') ctx.fillRect(8 + x, 11 + y, 1, 1);
        }
      }
    }
  }

  function drawChicken(ctx, centerX) {
    const top = 8;
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(centerX - 2, top + 2, 5, 3);
    ctx.fillRect(centerX + 1, top, 3, 3);
    ctx.fillRect(centerX + 4, top + 1, 2, 1);
    ctx.fillRect(centerX + 2, top - 1, 1, 1);
    ctx.fillRect(centerX - 1, top + 5, 1, 2);
    ctx.fillRect(centerX + 2, top + 5, 1, 2);
    ctx.fillRect(centerX - 4, top + 7, 9, 1);
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(centerX + 2, top + 1, 1, 1);
  }

  function drawTrack(ctx, points) {
    ctx.fillStyle = COLORS.track;
    for (let segment = 0; segment < points.length - 1; segment += 1) {
      const [x1, y1] = points[segment];
      const [x2, y2] = points[segment + 1];
      const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
      for (let step = 0; step <= steps; step += 2) {
        const ratio = steps === 0 ? 0 : step / steps;
        const x = Math.round(x1 + (x2 - x1) * ratio);
        const y = Math.round(y1 + (y2 - y1) * ratio);
        ctx.fillRect(x, y, 2, 1);
        ctx.fillRect(x, y + 2, 2, 1);
      }
    }
  }

  function drawEgg(ctx, egg) {
    const { x, y } = interpolateTrack(TRACKS[egg.track], egg.progress);
    const eggX = Math.round(x);
    const eggY = Math.round(y) - 3;
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(eggX, eggY, 2, 1);
    ctx.fillRect(eggX - 1, eggY + 1, 4, 3);
    ctx.fillRect(eggX, eggY + 4, 2, 1);
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(eggX, eggY + 2, 1, 1);
  }

  function drawWolf(ctx) {
    const { x, y } = WOLF_POSITIONS[wolfPosition];
    const facesRight = wolfPosition % 2 === 0;
    ctx.fillStyle = COLORS.ink;

    for (let row = 0; row < WOLF_PIXELS.length; row += 1) {
      const pixels = facesRight ? WOLF_PIXELS[row].split('').reverse() : WOLF_PIXELS[row];
      for (let column = 0; column < pixels.length; column += 1) {
        if (pixels[column] === '1') {
          ctx.fillRect(x - 4 + column, y - 7 + row, 1, 1);
        }
      }
    }

    ctx.fillRect(x - 5, y + 1, 10, 1);
    ctx.fillRect(x - 4, y + 2, 1, 2);
    ctx.fillRect(x + 3, y + 2, 1, 2);
    ctx.fillRect(x - 3, y + 4, 7, 1);
  }

  function render(ctx) {
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.fillStyle = COLORS.ink;
    ctx.font = '6px monospace';
    ctx.textBaseline = 'top';
    ctx.fillText(`WYNIK ${score}`, 2, 1);
    ctx.fillText(`KARA ${(penaltyHalfPoints / 2).toFixed(1)}`, 53, 1);
    ctx.fillRect(0, 7, WIDTH, 1);

    drawHouse(ctx);
    for (const track of TRACKS) drawTrack(ctx, track);
    for (const nest of NESTS) drawChicken(ctx, nest);
    for (const egg of eggs) drawEgg(ctx, egg);
    ctx.fillStyle = COLORS.track;
    ctx.fillRect(0, 46, WIDTH, 2);
    drawWolf(ctx);

    if (paused || over) {
      ctx.fillStyle = COLORS.background;
      ctx.fillRect(20, 18, 44, 11);
      ctx.fillStyle = COLORS.ink;
      ctx.fillRect(20, 18, 44, 1);
      ctx.fillRect(20, 28, 44, 1);
      ctx.font = '6px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(over ? 'KONIEC GRY' : 'PAUZA', WIDTH / 2, 21);
      ctx.textAlign = 'left';
    }
  }

  restart();

  return {
    title: 'Wilk i Zając',
    instructions: 'Złap jajka na czterech torach. Lewo/prawo wybiera stronę, góra/dół poziom wilka. Zając w domku zmniejsza karę za nieudany chwyt.',
    getScore,
    getState,
    getStatus,
    getTickMs,
    input,
    step,
    render,
    restart,
  };
}

export { createGame };
