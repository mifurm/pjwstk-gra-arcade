import { fitNumber } from '../lcd.js';
import { createRng } from '../rng.js';

const SMALL = { font: '3x5' };
const STEP_MS = [40, 30, 20];
const AI_EVERY = [4, 3, 2];
const PADDLE_HEIGHT = 10;
const TARGET = 5;

export const meta = {
  id: 'pong',
  title: 'Pong',
  options: [{ id: 'level', label: 'POZIOM', values: [1, 2, 3], default: 1 }],
  scoreKey: () => 'pong',
  repeatKeys: ['2', '8'],
  controls: ['2 8  lewa paletka: góra / dół', '5  serwuj szybciej', 'Pokonaj komputer: do 5 punktów'],
  english: {
    title: 'Pong',
    options: { level: { label: 'LEVEL' } },
    controls: ['2 8  move left paddle up / down', '5  serve now', 'Beat the computer: first to 5 points'],
  },
  sounds: {
    move: [[700, 6]],
    serve: [[1400, 20]],
    hit: [[1000, 12]],
    point: [[1500, 45], [1100, 45]],
    win: [[1100, 70], [1500, 70], [2000, 160]],
    over: [[330, 100], [220, 100], [110, 250]],
  },
};

export function createGame(options = {}, { seed = 1 } = {}) {
  const level = meta.options[0].values.includes(options?.level) ? options.level : 1;
  const rng = createRng(seed);
  const player = { y: 23 };
  const opponent = { y: 23 };
  let ball;
  let playerScore = 0;
  let opponentScore = 0;
  let hits = 0;
  let serving = 15;
  let ticks = 0;
  let over = false;
  let won = false;
  let accumulator = 0;
  const events = [];
  const score = () => playerScore * 100 + hits;
  const clampY = (y) => Math.max(9, Math.min(37, y));

  function resetBall(direction) {
    ball = { x: 41, y: 26, dx: direction, dy: rng.pick([-1, 1]) };
    serving = 15;
  }

  function point(side) {
    if (side === 'player') playerScore += 1;
    else opponentScore += 1;
    events.push({ type: 'point', side });
    resetBall(side === 'player' ? -1 : 1);
    if (playerScore === TARGET || opponentScore === TARGET) {
      over = true;
      won = playerScore === TARGET;
      events.push({ type: won ? 'win' : 'over' });
    }
  }

  function step() {
    ticks += 1;
    if (serving > 0) {
      serving -= 1;
      if (serving === 0) events.push({ type: 'serve' });
      return;
    }
    if (ball.dx > 0 && ticks % AI_EVERY[level - 1] === 0) {
      opponent.y = clampY(opponent.y + Math.sign(ball.y - (opponent.y + 4)));
    }
    let x = ball.x + ball.dx;
    let y = ball.y + ball.dy;
    if (y < 9 || y > 45) {
      ball.dy *= -1;
      y = ball.y + ball.dy;
    }
    const touches = (paddle) => y < paddle.y + PADDLE_HEIGHT && y + 2 > paddle.y;
    if (ball.dx < 0 && ball.x > 4 && x <= 4 && touches(player)) {
      x = 4;
      ball.dx = 1;
      ball.dy = y + 1 < player.y + PADDLE_HEIGHT / 2 ? -1 : 1;
      hits += 1;
      events.push({ type: 'hit', side: 'player' });
    } else if (ball.dx > 0 && ball.x + 2 < 80 && x + 2 >= 80 && touches(opponent)) {
      x = 78;
      ball.dx = -1;
      ball.dy = y + 1 < opponent.y + PADDLE_HEIGHT / 2 ? -1 : 1;
      events.push({ type: 'hit', side: 'opponent' });
    }
    if (x < 0) point('opponent');
    else if (x > 82) point('player');
    else {
      ball.x = x;
      ball.y = y;
    }
  }

  function input(key) {
    if (over) return;
    if (key === '2' || key === '8') {
      player.y = clampY(player.y + (key === '2' ? -3 : 3));
      events.push({ type: 'move' });
    } else if (key === '5' && serving > 0) {
      serving = 0;
      events.push({ type: 'serve' });
    }
  }

  function update(dtMs) {
    if (over || !Number.isFinite(dtMs) || dtMs <= 0) return;
    accumulator += dtMs;
    while (accumulator >= STEP_MS[level - 1] && !over) {
      accumulator -= STEP_MS[level - 1];
      step();
    }
  }

  function render(lcd, language = 'pl') {
    lcd.clear();
    lcd.text(`S${fitNumber(lcd, score(), 29)}`, 1, 1, SMALL);
    lcd.text(`${playerScore}:${opponentScore}`, 83, 1, { ...SMALL, align: 'right' });
    lcd.line(0, 8, 83, 8);
    lcd.line(0, 47, 83, 47);
    for (let y = 10; y < 46; y += 4) lcd.rect(41, y, 1, 2);
    lcd.rect(2, player.y, 2, PADDLE_HEIGHT);
    lcd.rect(80, opponent.y, 2, PADDLE_HEIGHT);
    lcd.rect(ball.x, ball.y, 2, 2);
    if (serving > 0 && !over) lcd.text(language === 'en' ? '5 SERVE' : '5 SERWIS', 42, 34, { ...SMALL, align: 'center' });
  }

  resetBall(-1);
  return {
    input,
    update,
    render,
    getScore: score,
    isOver: () => over,
    getState: () => ({
      score: score(), over, won, level, playerScore, opponentScore, hits,
      player: { ...player },
      opponent: { ...opponent },
      ball: { ...ball },
      serving: serving * STEP_MS[level - 1],
    }),
    drainEvents: () => events.splice(0),
    describe: (language = 'pl') => language === 'en'
      ? `Score ${playerScore} to ${opponentScore}. Returns ${hits}.`
      : `Wynik ${playerScore} do ${opponentScore}. Odbicia ${hits}.`,
  };
}
