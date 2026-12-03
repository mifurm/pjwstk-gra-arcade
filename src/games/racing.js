import { fitNumber } from '../lcd.js';
import { createRng } from '../rng.js';

const SMALL = { font: '3x5' };
const CAR = ['..###..', '.#####.', '.#...#.', '#######', '.#####.', '.#...#.', '#######', '.#####.', '..###..'];
const LANE_X = [24, 39, 54];
const PLAYER_Y = 37;

export const meta = {
  id: 'racing',
  title: 'Wyścigi',
  options: [{ id: 'level', label: 'POZIOM', values: [1, 2, 3], default: 1 }],
  scoreKey: () => 'racing',
  repeatKeys: ['4', '6'],
  controls: ['4 6  zmień pas', 'Omijaj auta na trzech pasach', 'Tempo rośnie z dystansem'],
  english: {
    title: 'Racing',
    options: { level: { label: 'LEVEL' } },
    controls: ['4 6  change lane', 'Avoid traffic on all three lanes', 'Speed increases with distance'],
  },
  sounds: {
    move: [[800, 8]],
    pass: [[1400, 20]],
    level: [[1100, 45], [1500, 60]],
    crash: [[300, 80], [200, 100], [100, 220]],
  },
};

export function createGame(options = {}, { seed = 1 } = {}) {
  const difficulty = meta.options[0].values.includes(options?.level) ? options.level : 1;
  const rng = createRng(seed);
  const traffic = [];
  const events = [];
  let lane = 1;
  let distance = 0;
  let passed = 0;
  let over = false;
  let spawnIn = 12;
  let accumulator = 0;
  const level = () => 1 + Math.floor(distance / 300);
  const stepMs = () => Math.max(25, [80, 60, 40][difficulty - 1] - (level() - 1) * 5);
  const score = () => distance + passed * 25;

  function step() {
    const before = level();
    distance += 1;
    if (level() > before) events.push({ type: 'level', level: level() });
    for (let i = traffic.length - 1; i >= 0; i -= 1) {
      const car = traffic[i];
      car.y += 1;
      if (car.lane === lane && car.y < PLAYER_Y + 9 && car.y + 9 > PLAYER_Y) {
        over = true;
        events.push({ type: 'crash' });
        return;
      }
      if (car.y >= 47) {
        traffic.splice(i, 1);
        passed += 1;
        events.push({ type: 'pass' });
      }
    }
    spawnIn -= 1;
    if (spawnIn === 0) {
      traffic.push({ lane: rng.int(3), y: 10 });
      spawnIn = 18;
    }
  }

  function input(key) {
    if (over || (key !== '4' && key !== '6')) return;
    const next = Math.max(0, Math.min(2, lane + (key === '4' ? -1 : 1)));
    if (next !== lane) {
      lane = next;
      events.push({ type: 'move' });
    }
  }

  function update(dtMs) {
    if (over || !Number.isFinite(dtMs) || dtMs <= 0) return;
    accumulator += dtMs;
    while (accumulator >= stepMs() && !over) {
      accumulator -= stepMs();
      step();
    }
  }

  function render(lcd) {
    lcd.clear();
    lcd.text(`S${fitNumber(lcd, score(), 29)}`, 1, 1, SMALL);
    lcd.text(`L${fitNumber(lcd, level(), 11)}`, 42, 1, { ...SMALL, align: 'center' });
    lcd.text(`D${fitNumber(lcd, distance, 23)}`, 83, 1, { ...SMALL, align: 'right' });
    lcd.frame(19, 8, 46, 40);
    for (let y = 10 + distance % 6; y < 47; y += 6) {
      for (const x of [34, 49]) lcd.rect(x, y, 1, Math.min(3, 47 - y));
    }
    // Cars leaving the road are drawn only up to the lower border, also in strict LCD mode.
    for (const car of traffic) lcd.sprite(CAR.slice(0, 47 - car.y), LANE_X[car.lane], car.y);
    if (over) {
      lcd.line(LANE_X[lane], PLAYER_Y, LANE_X[lane] + 6, PLAYER_Y + 8);
      lcd.line(LANE_X[lane] + 6, PLAYER_Y, LANE_X[lane], PLAYER_Y + 8);
    } else lcd.sprite(CAR, LANE_X[lane], PLAYER_Y);
  }

  return {
    input,
    update,
    render,
    getScore: score,
    isOver: () => over,
    getState: () => ({
      score: score(), over, difficulty, level: level(), lane, distance, passed,
      traffic: traffic.map((car) => ({ ...car })),
    }),
    drainEvents: () => events.splice(0),
    describe: (language = 'pl') => language === 'en'
      ? `Score ${score()}. Lane ${lane + 1}. Cars passed ${passed}.`
      : `Wynik ${score()}. Pas ${lane + 1}. Minięto ${passed} aut.`,
  };
}
