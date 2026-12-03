import { fitNumber } from '../lcd.js';
import { createRng } from '../rng.js';

const STEP_MS = 40;
const SMALL = { font: '3x5' };
const SHIP = ['..##...', '####.#.', '#######', '####.#.', '..##...'];
const ENEMY = ['.####.', '##..##', '######', '.#..#.', '#....#'];
const BLAST = ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'];
const DIRECTIONS = new Map([['2', [0, -2]], ['8', [0, 2]], ['4', [-2, 0]], ['6', [2, 0]]]);
const overlaps = (a, aw, ah, b, bw, bh) =>
  a.x < b.x + bw && a.x + aw > b.x && a.y < b.y + bh && a.y + ah > b.y;

export const meta = {
  id: 'space-impact',
  title: 'Space Impact',
  options: [{ id: 'level', label: 'POZIOM', values: [1, 2, 3], default: 1 }],
  scoreKey: () => 'space-impact',
  repeatKeys: ['2', '4', '6', '8', '5'],
  controls: ['2 4 6 8  ruch statku', '5  strzał (można przytrzymać)', 'Zestrzel wrogów, zanim przelecą'],
  english: {
    title: 'Space Impact',
    options: { level: { label: 'LEVEL' } },
    controls: ['2 4 6 8  move the ship', '5  fire (hold to repeat)', 'Shoot enemies before they escape'],
  },
  sounds: {
    move: [[700, 6]],
    fire: [[1800, 12], [1100, 12]],
    hit: [[240, 35], [160, 35]],
    miss: [[300, 90], [200, 120]],
    level: [[1100, 45], [1500, 70]],
    over: [[330, 100], [220, 100], [110, 250]],
  },
};

export function createGame(options = {}, { seed = 1 } = {}) {
  const difficulty = meta.options[0].values.includes(options?.level) ? options.level : 1;
  const rng = createRng(seed);
  const player = { x: 4, y: 26 };
  const enemies = [];
  const bullets = [];
  const explosions = [];
  const events = [];
  let score = 0;
  let kills = 0;
  let level = 1;
  let lives = 3;
  let over = false;
  let ticks = 0;
  let cooldown = 0;
  let shield = 0;
  let spawnIn = 15;
  let accumulator = 0;

  function damage() {
    if (shield > 0) return;
    lives -= 1;
    shield = 25;
    events.push({ type: 'miss' });
    if (lives === 0) {
      over = true;
      events.push({ type: 'over' });
    }
  }

  function step() {
    ticks += 1;
    cooldown = Math.max(0, cooldown - 1);
    shield = Math.max(0, shield - 1);
    for (let i = explosions.length - 1; i >= 0; i -= 1) {
      explosions[i].ttl -= 1;
      if (explosions[i].ttl === 0) explosions.splice(i, 1);
    }
    for (const enemy of enemies) enemy.x -= 1;
    for (let i = bullets.length - 1; i >= 0; i -= 1) {
      const bullet = bullets[i];
      bullet.x += 3;
      const hit = enemies.findIndex((enemy) => overlaps(bullet, 2, 2, enemy, 6, 5));
      if (hit >= 0) {
        const [enemy] = enemies.splice(hit, 1);
        explosions.push({ x: Math.max(1, enemy.x), y: enemy.y, ttl: 8 });
        bullets.splice(i, 1);
        kills += 1;
        score += 10;
        events.push({ type: 'hit' });
        const reached = 1 + Math.floor(kills / 10);
        if (reached > level) {
          level = reached;
          events.push({ type: 'level', level });
        }
      } else if (bullet.x > 82) bullets.splice(i, 1);
    }
    for (let i = enemies.length - 1; i >= 0 && !over; i -= 1) {
      const enemy = enemies[i];
      if (enemy.x < 1 || overlaps(player, 7, 5, enemy, 6, 5)) {
        enemies.splice(i, 1);
        damage();
      }
    }
    spawnIn -= 1;
    if (!over && spawnIn <= 0) {
      enemies.push({ x: 77, y: rng.range(10, 42) });
      spawnIn = Math.max(9, 30 - (difficulty - 1) * 5 - (level - 1) * 2);
    }
  }

  function input(key) {
    if (over) return;
    const direction = DIRECTIONS.get(key);
    if (direction) {
      player.x = Math.max(1, Math.min(75, player.x + direction[0]));
      player.y = Math.max(10, Math.min(42, player.y + direction[1]));
      events.push({ type: 'move' });
    } else if (key === '5' && cooldown === 0 && bullets.length < 5) {
      bullets.push({ x: player.x + 7, y: player.y + 2 });
      cooldown = 5;
      events.push({ type: 'fire' });
    }
  }

  function update(dtMs) {
    if (over || !Number.isFinite(dtMs) || dtMs <= 0) return;
    accumulator += dtMs;
    while (accumulator >= STEP_MS && !over) {
      accumulator -= STEP_MS;
      step();
    }
  }

  function render(lcd, language = 'pl') {
    lcd.clear();
    lcd.text(`S${fitNumber(lcd, score, 29)}`, 1, 1, SMALL);
    lcd.text(`L${fitNumber(lcd, level, 15)}`, 42, 1, { ...SMALL, align: 'center' });
    lcd.text(`${language === 'en' ? 'HP' : 'Ż'}${lives}`, 83, 1, { ...SMALL, align: 'right' });
    lcd.line(0, 8, 83, 8);
    for (const [x, y] of [[24, 14], [58, 31], [77, 42]]) {
      lcd.rect(1 + ((x - ticks % 78 + 78) % 78), y, 2, 1);
    }
    for (const enemy of enemies) lcd.sprite(ENEMY, enemy.x, enemy.y);
    for (const bullet of bullets) lcd.rect(bullet.x, bullet.y, 2, 2);
    for (const explosion of explosions) lcd.sprite(BLAST, explosion.x, explosion.y);
    if (shield === 0 || ticks % 4 < 2) lcd.sprite(SHIP, player.x, player.y);
  }

  return {
    input,
    update,
    render,
    getScore: () => score,
    isOver: () => over,
    getState: () => ({
      score, over, difficulty, level, lives, kills,
      player: { ...player },
      enemies: enemies.map((enemy) => ({ ...enemy })),
      bullets: bullets.map((bullet) => ({ ...bullet })),
      explosions: explosions.map((explosion) => ({ ...explosion })),
      cooldown: cooldown * STEP_MS,
      shield: shield * STEP_MS,
    }),
    drainEvents: () => events.splice(0),
    describe: (language = 'pl') => language === 'en'
      ? `Score ${score}. Lives ${lives}. Enemies defeated ${kills}.`
      : `Wynik ${score}. Życia ${lives}. Zestrzelono ${kills}.`,
  };
}
