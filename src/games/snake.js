const WIDTH = 84;
const HEIGHT = 48;
const CELL_SIZE = 6;
const COLUMNS = WIDTH / CELL_SIZE;
const ROWS = 6;
const BOARD_TOP = 11;
const INITIAL_SEED = 0x3310;
const DIRECTIONS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export function createGame() {
  let snake;
  let direction;
  let queuedDirection;
  let food;
  let score;
  let over;
  let paused;
  let message;
  let randomState;

  function random() {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState;
  }

  function placeFood() {
    const occupied = new Set(snake.map(({ x, y }) => `${x},${y}`));
    const available = [];

    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLUMNS; x += 1) {
        if (!occupied.has(`${x},${y}`)) available.push({ x, y });
      }
    }

    if (available.length === 0) {
      food = null;
      over = true;
      message = 'You win! Press confirm to restart.';
      return;
    }

    food = available[random() % available.length];
  }

  function restart() {
    snake = [
      { x: 7, y: 3 },
      { x: 6, y: 3 },
      { x: 5, y: 3 },
    ];
    direction = DIRECTIONS.right;
    queuedDirection = null;
    score = 0;
    over = false;
    paused = false;
    message = '';
    randomState = INITIAL_SEED;
    placeFood();
  }

  function input(action) {
    if (action === 'confirm') {
      if (over) restart();
      else if (paused) paused = false;
      return;
    }

    if (action === 'pause') {
      if (!over) paused = !paused;
      return;
    }

    const requested = DIRECTIONS[action];
    if (!requested || over || paused) return;

    const current = queuedDirection || direction;
    if (requested.x === -current.x && requested.y === -current.y) return;
    queuedDirection = requested;
  }

  function step() {
    if (over || paused) return;

    if (queuedDirection) {
      direction = queuedDirection;
      queuedDirection = null;
    }

    const head = snake[0];
    const nextHead = { x: head.x + direction.x, y: head.y + direction.y };

    if (
      nextHead.x < 0 ||
      nextHead.x >= COLUMNS ||
      nextHead.y < 0 ||
      nextHead.y >= ROWS
    ) {
      over = true;
      message = 'Wall hit. Press confirm to restart.';
      return;
    }

    const eating = food !== null && nextHead.x === food.x && nextHead.y === food.y;
    const bodyToCheck = eating ? snake : snake.slice(0, -1);
    if (bodyToCheck.some(({ x, y }) => x === nextHead.x && y === nextHead.y)) {
      over = true;
      message = 'You hit yourself. Press confirm to restart.';
      return;
    }

    snake = [nextHead, ...snake];
    if (eating) {
      score += 1;
      placeFood();
    } else {
      snake.pop();
    }
  }

  function render(ctx) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.fillStyle = '#000';
    ctx.font = '6px monospace';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`SCORE ${score}`, 2, 7);
    if (paused) ctx.fillText('PAUSE', 61, 7);

    ctx.fillRect(0, 9, WIDTH, 1);
    ctx.fillRect(0, 10, WIDTH, 1);
    ctx.fillRect(0, 46, WIDTH, 1);
    ctx.fillRect(0, 10, 1, 37);
    ctx.fillRect(WIDTH - 1, 10, 1, 37);

    if (food) {
      const foodX = food.x * CELL_SIZE + 1;
      const foodY = BOARD_TOP + food.y * CELL_SIZE + 1;
      ctx.fillRect(foodX, foodY, 4, 4);
      ctx.fillStyle = '#fff';
      ctx.fillRect(foodX + 1, foodY + 1, 2, 2);
      ctx.fillStyle = '#000';
      ctx.fillRect(foodX + 2, foodY + 2, 1, 1);
    }

    snake.forEach(({ x, y }) => {
      ctx.fillRect(x * CELL_SIZE + 1, BOARD_TOP + y * CELL_SIZE + 1, 4, 4);
    });

    if (over) {
      ctx.fillStyle = '#000';
      ctx.fillRect(11, 19, 62, 20);
      ctx.fillStyle = '#fff';
      ctx.fillRect(12, 20, 60, 18);
      ctx.fillStyle = '#000';
      ctx.fillText(message.startsWith('You win') ? 'YOU WIN!' : 'GAME OVER', 23, 28);
      ctx.fillText('CONFIRM TO RESTART', 17, 35);
    }
  }

  function getStatus() {
    return {
      over,
      message: paused ? 'Paused' : message,
      paused,
    };
  }

  function getState() {
    return {
      snake: snake.map(({ x, y }) => ({ x, y })),
      direction: { x: direction.x, y: direction.y },
      queuedDirection: queuedDirection
        ? { x: queuedDirection.x, y: queuedDirection.y }
        : null,
      food: food ? { x: food.x, y: food.y } : null,
      score,
      over,
      paused,
    };
  }

  restart();

  return {
    title: 'Wąż',
    instructions: 'Arrows/WASD to move. Eat food and avoid walls and yourself. Pause with pause; confirm to restart after a game over.',
    getScore: () => score,
    getStatus,
    getState,
    getTickMs: () => Math.max(70, 180 - score * 5),
    input,
    step,
    render,
    restart,
  };
}
