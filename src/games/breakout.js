import { fitNumber } from '../lcd.js';
import { createRng } from '../rng.js';

const SMALL = { font: '3x5' };
const STEP_MS = [40, 30, 20];
const PADDLE_Y = 44;
const PADDLE_WIDTH = 16;
const intersects = (x, y, brick) => x < brick.x + 8 && x + 2 > brick.x && y < brick.y + 3 && y + 2 > brick.y;

export const meta = {
  id: 'breakout',
  title: 'Breakout',
  options: [{ id: 'level', label: 'POZIOM', values: [1, 2, 3], default: 1 }],
  scoreKey: () => 'breakout',
  repeatKeys: ['4', '6'],
  controls: ['4 6  ruch paletki', '5 / 2  wypuść piłkę', 'Zbij cegły na trzech planszach'],
  english: {
    title: 'Breakout',
    options: { level: { label: 'LEVEL' } },
    controls: ['4 6  move the paddle', '5 / 2  launch the ball', 'Clear the bricks on all three boards'],
  },
  sounds: {
    move: [[700, 6]],
    launch: [[1300, 20]],
    bounce: [[900, 10]],
    brick: [[1600, 20]],
    miss: [[350, 70], [220, 120]],
    level: [[1100, 50], [1500, 80]],
    win: [[1100, 70], [1500, 70], [2000, 160]],
    over: [[330, 100], [220, 100], [110, 250]],
  },
};

export function createGame(options = {}, { seed = 1 } = {}) {
  const rng = createRng(seed);
  const paddle = { x: 34, width: PADDLE_WIDTH };
  let ball;
  let bricks = [];
  let level = meta.options[0].values.includes(options?.level) ? options.level : 1;
  let score = 0;
  let lives = 3;
  let launched = false;
  let over = false;
  let won = false;
  let accumulator = 0;
  const events = [];

  function resetBall() {
    ball = { x: paddle.x + 7, y: 41, dx: 0, dy: 0 };
    launched = false;
  }

  function fillBricks() {
    bricks = Array.from({ length: 24 }, (_, i) => ({ x: 3 + i % 8 * 10, y: 11 + Math.floor(i / 8) * 4 }));
    resetBall();
  }

  function step() {
    if (!launched) return;
    let x = ball.x + ball.dx;
    let y = ball.y + ball.dy;
    if (x < 1 || x > 81) {
      ball.dx *= -1;
      x = ball.x + ball.dx;
      events.push({ type: 'bounce' });
    }
    if (y < 9) {
      ball.dy *= -1;
      y = ball.y + ball.dy;
      events.push({ type: 'bounce' });
    }
    const hit = bricks.findIndex((brick) => intersects(x, y, brick));
    if (hit >= 0) {
      const [brick] = bricks.splice(hit, 1);
      if (ball.x + 2 <= brick.x || ball.x >= brick.x + 8) ball.dx *= -1;
      else ball.dy *= -1;
      score += 10 * level;
      events.push({ type: 'brick' });
      if (bricks.length === 0) {
        if (level === 3) {
          over = true;
          won = true;
          events.push({ type: 'win' });
        } else {
          level += 1;
          fillBricks();
          events.push({ type: 'level', level });
        }
      }
      return;
    }
    if (ball.dy > 0 && ball.y + 2 <= PADDLE_Y && y + 2 >= PADDLE_Y &&
        x < paddle.x + PADDLE_WIDTH && x + 2 > paddle.x) {
      y = PADDLE_Y - 2;
      ball.dy = -1;
      ball.dx = x + 1 < paddle.x + PADDLE_WIDTH / 2 ? -1 : 1;
      events.push({ type: 'bounce' });
    }
    if (y > 46) {
      lives -= 1;
      resetBall();
      events.push({ type: 'miss' });
      if (lives === 0) {
        over = true;
        events.push({ type: 'over' });
      }
      return;
    }
    ball.x = x;
    ball.y = y;
  }

  function input(key) {
    if (over) return;
    if (key === '4' || key === '6') {
      paddle.x = Math.max(1, Math.min(67, paddle.x + (key === '4' ? -3 : 3)));
      if (!launched) ball.x = paddle.x + 7;
      events.push({ type: 'move' });
    } else if ((key === '5' || key === '2') && !launched) {
      launched = true;
      ball.dx = rng.pick([-1, 1]);
      ball.dy = -1;
      events.push({ type: 'launch' });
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
    lcd.text(`S${fitNumber(lcd, score, 29)}`, 1, 1, SMALL);
    lcd.text(`L${level}`, 42, 1, { ...SMALL, align: 'center' });
    lcd.text(`${language === 'en' ? 'HP' : 'Ż'}${lives}`, 83, 1, { ...SMALL, align: 'right' });
    lcd.line(0, 8, 83, 8);
    lcd.line(0, 8, 0, 47);
    lcd.line(83, 8, 83, 47);
    for (const brick of bricks) lcd.frame(brick.x, brick.y, 8, 3);
    lcd.rect(paddle.x, PADDLE_Y, PADDLE_WIDTH, 3);
    lcd.rect(ball.x, ball.y, 2, 2);
    if (!launched && !over) lcd.text('5 START', 42, 30, { ...SMALL, align: 'center' });
  }

  fillBricks();
  return {
    input,
    update,
    render,
    getScore: () => score,
    isOver: () => over,
    getState: () => ({
      score, over, won, level, lives, launched,
      paddle: { ...paddle },
      ball: { ...ball },
      bricks: bricks.map((brick) => ({ ...brick })),
    }),
    drainEvents: () => events.splice(0),
    describe: (language = 'pl') => language === 'en'
      ? `Score ${score}. Bricks ${bricks.length}. Lives ${lives}. Level ${level}.`
      : `Wynik ${score}. Cegły ${bricks.length}. Życia ${lives}. Poziom ${level}.`,
  };
}
