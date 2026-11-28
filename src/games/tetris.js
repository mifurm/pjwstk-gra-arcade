const WIDTH = 10;
const HEIGHT = 20;
const CELL = 2;
const FIELD_X = 2;
const FIELD_Y = 3;
const LCD = "#e8efc9";
const INK = "#142014";

const SHAPES = {
  I: [[0, 1], [1, 1], [2, 1], [3, 1]],
  O: [[1, 0], [2, 0], [1, 1], [2, 1]],
  T: [[1, 0], [0, 1], [1, 1], [2, 1]],
  S: [[1, 0], [2, 0], [0, 1], [1, 1]],
  Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
  J: [[0, 0], [0, 1], [1, 1], [2, 1]],
  L: [[2, 0], [0, 1], [1, 1], [2, 1]],
};

const FONT = {
  A: ["010", "101", "111", "101", "101"],
  B: ["110", "101", "110", "101", "110"],
  C: ["011", "100", "100", "100", "011"],
  D: ["110", "101", "101", "101", "110"],
  E: ["111", "100", "110", "100", "111"],
  G: ["011", "100", "101", "101", "011"],
  I: ["111", "010", "010", "010", "111"],
  L: ["100", "100", "100", "100", "111"],
  M: ["101", "111", "111", "101", "101"],
  N: ["101", "111", "111", "111", "101"],
  O: ["010", "101", "101", "101", "010"],
  P: ["110", "101", "110", "100", "100"],
  R: ["110", "101", "110", "101", "101"],
  S: ["011", "100", "010", "001", "110"],
  T: ["111", "010", "010", "010", "010"],
  V: ["101", "101", "101", "101", "010"],
  W: ["101", "101", "111", "111", "101"],
  X: ["101", "101", "010", "101", "101"],
  U: ["101", "101", "101", "101", "111"],
  "0": ["111", "101", "101", "101", "111"],
  "1": ["010", "110", "010", "010", "111"],
  "2": ["110", "001", "010", "100", "111"],
  "3": ["110", "001", "010", "001", "110"],
  "4": ["101", "101", "111", "001", "001"],
  "5": ["111", "100", "110", "001", "110"],
  "6": ["011", "100", "110", "101", "010"],
  "7": ["111", "001", "010", "010", "010"],
  "8": ["010", "101", "010", "101", "010"],
  "9": ["010", "101", "011", "001", "110"],
};

function copyShape(shape) {
  return shape.map(([x, y]) => [x, y]);
}

function dimensions(cells) {
  return {
    width: Math.max(...cells.map(([x]) => x)) + 1,
    height: Math.max(...cells.map(([, y]) => y)) + 1,
  };
}

function rotateShape(cells) {
  const { height } = dimensions(cells);
  const rotated = cells.map(([x, y]) => [height - 1 - y, x]);
  const minX = Math.min(...rotated.map(([x]) => x));
  const minY = Math.min(...rotated.map(([, y]) => y));
  return rotated.map(([x, y]) => [x - minX, y - minY]);
}

function shuffledBag() {
  const bag = Object.keys(SHAPES);
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

function drawText(ctx, text, x, y, color = INK) {
  ctx.fillStyle = color;
  let cursor = x;
  for (const char of String(text).toUpperCase()) {
    const glyph = FONT[char];
    if (glyph) {
      for (let row = 0; row < glyph.length; row += 1) {
        for (let col = 0; col < glyph[row].length; col += 1) {
          if (glyph[row][col] === "1") {
            ctx.fillRect(cursor + col, y + row, 1, 1);
          }
        }
      }
    }
    cursor += char === " " ? 2 : 4;
  }
}

export function createGame() {
  let board;
  let bag;
  let current;
  let nextType;
  let score;
  let lines;
  let level;
  let over;
  let paused;

  function takeType() {
    if (bag.length === 0) bag = shuffledBag();
    return bag.pop();
  }

  function makePiece(type) {
    const cells = copyShape(SHAPES[type]);
    const { width } = dimensions(cells);
    return {
      type,
      cells,
      x: Math.floor((WIDTH - width) / 2),
      y: 0,
    };
  }

  function collides(piece, dx = 0, dy = 0, cells = piece.cells) {
    return cells.some(([x, y]) => {
      const boardX = piece.x + x + dx;
      const boardY = piece.y + y + dy;
      return boardX < 0
        || boardX >= WIDTH
        || boardY >= HEIGHT
        || (boardY >= 0 && board[boardY][boardX] !== null);
    });
  }

  function spawnPiece() {
    const type = nextType;
    nextType = takeType();
    current = makePiece(type);
    if (collides(current)) over = true;
  }

  function clearLines() {
    let cleared = 0;
    for (let y = HEIGHT - 1; y >= 0; y -= 1) {
      if (board[y].every((cell) => cell !== null)) {
        board.splice(y, 1);
        board.unshift(Array(WIDTH).fill(null));
        cleared += 1;
        y += 1;
      }
    }
    if (cleared > 0) {
      const points = [0, 40, 100, 300, 1200][cleared] ?? 1200;
      score += points * level;
      lines += cleared;
      level = Math.floor(lines / 10) + 1;
    }
  }

  function lockPiece() {
    for (const [x, y] of current.cells) {
      const boardY = current.y + y;
      const boardX = current.x + x;
      if (boardY < 0) {
        over = true;
        return;
      }
      board[boardY][boardX] = current.type;
    }
    clearLines();
    spawnPiece();
  }

  function move(dx, dy) {
    if (!collides(current, dx, dy)) {
      current.x += dx;
      current.y += dy;
      return true;
    }
    return false;
  }

  function hardDrop() {
    let distance = 0;
    while (move(0, 1)) distance += 1;
    score += distance * 2;
    lockPiece();
  }

  function rotate() {
    if (current.type === "O") return;
    const rotated = rotateShape(current.cells);
    for (const kick of [0, -1, 1, -2, 2]) {
      if (!collides(current, kick, 0, rotated)) {
        current.cells = rotated;
        current.x += kick;
        return;
      }
    }
  }

  function getTickMs() {
    return Math.max(100, 800 - (level - 1) * 60);
  }

  function renderPiece(ctx, piece, offsetX, offsetY, cellSize, color = INK) {
    ctx.fillStyle = color;
    for (const [x, y] of piece.cells) {
      ctx.fillRect(
        offsetX + (piece.x + x) * cellSize,
        offsetY + (piece.y + y) * cellSize,
        cellSize,
        cellSize,
      );
    }
  }

  function render(ctx) {
    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, 84, 48);

    ctx.fillStyle = INK;
    ctx.fillRect(FIELD_X - 1, FIELD_Y - 1, WIDTH * CELL + 2, HEIGHT * CELL + 2);
    ctx.fillStyle = LCD;
    ctx.fillRect(FIELD_X, FIELD_Y, WIDTH * CELL, HEIGHT * CELL);

    for (let y = 0; y < HEIGHT; y += 1) {
      for (let x = 0; x < WIDTH; x += 1) {
        if (board[y][x] !== null) {
          ctx.fillStyle = INK;
          ctx.fillRect(FIELD_X + x * CELL, FIELD_Y + y * CELL, CELL, CELL);
        }
      }
    }

    if (!over) {
      renderPiece(ctx, current, FIELD_X, FIELD_Y, CELL);
    }

    ctx.fillStyle = INK;
    ctx.fillRect(25, 0, 1, 48);
    drawText(ctx, "TETRIS", 29, 2);
    drawText(ctx, "SCORE", 29, 10);
    drawText(ctx, String(score).slice(-7), 29, 16);
    drawText(ctx, "LVL", 29, 25);
    drawText(ctx, String(level), 29, 31);
    drawText(ctx, "NEXT", 29, 40);

    const preview = makePiece(nextType);
    const { width, height } = dimensions(preview.cells);
    preview.x = Math.floor((4 - width) / 2);
    preview.y = Math.floor((4 - height) / 2);
    renderPiece(ctx, preview, 61, 38, 2);

    if (paused || over) {
      const message = over ? "OVER" : "PAUSE";
      const boxWidth = message.length * 4 - 1;
      const x = FIELD_X + Math.floor((WIDTH * CELL - boxWidth) / 2);
      const y = FIELD_Y + 17;
      ctx.fillStyle = LCD;
      ctx.fillRect(x - 2, y - 2, boxWidth + 4, 9);
      ctx.fillStyle = INK;
      ctx.fillRect(x - 2, y - 2, boxWidth + 4, 1);
      ctx.fillRect(x - 2, y + 7, boxWidth + 4, 1);
      drawText(ctx, message, x, y);
    }
  }

  function restart() {
    board = Array.from({ length: HEIGHT }, () => Array(WIDTH).fill(null));
    bag = [];
    score = 0;
    lines = 0;
    level = 1;
    over = false;
    paused = false;
    nextType = takeType();
    spawnPiece();
  }

  restart();

  return {
    title: "Tetris",
    instructions: "Left/right move, up rotates, down soft-drops, confirm hard-drops, pause toggles.",
    getScore: () => score,
    getState: () => ({
      board: board.map((row) => [...row]),
      current: { ...current, cells: copyShape(current.cells) },
      nextType,
      score,
      lines,
      level,
      over,
      paused,
    }),
    getStatus: () => ({
      over,
      message: over ? "Game over" : paused ? "Paused" : "Playing",
    }),
    getTickMs,
    input(action) {
      if (action === "pause") {
        if (!over) paused = !paused;
        return;
      }
      if (over || paused) {
        if (over && action === "confirm") restart();
        return;
      }
      if (action === "left") move(-1, 0);
      else if (action === "right") move(1, 0);
      else if (action === "up") rotate();
      else if (action === "down") {
        if (move(0, 1)) score += 1;
        else lockPiece();
      } else if (action === "confirm") hardDrop();
    },
    step() {
      if (over || paused) return;
      if (!move(0, 1)) lockPiece();
    },
    render,
    restart,
  };
}
