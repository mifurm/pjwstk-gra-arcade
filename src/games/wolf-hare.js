const WIDTH = 84;
const HEIGHT = 48;
const LANES = [10, 31, 52, 73];
const EGG_START_Y = 11;
const CATCH_Y = 35;
const INITIAL_TICK_MS = 125;

const COLORS = {
  background: "#e5edc7",
  track: "#9aaa7e",
  ink: "#263629",
};

function createGame() {
  let score;
  let misses;
  let wolfLane;
  let eggs;
  let spawnTimer;
  let randomState;
  let paused;
  let over;

  function restart() {
    score = 0;
    misses = 0;
    wolfLane = 1;
    eggs = [];
    spawnTimer = 0;
    randomState = 0x6d2b79f5;
    paused = false;
    over = false;
  }

  function nextLane() {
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
    return Math.max(5, 12 - Math.floor(score / 3));
  }

  function getScore() {
    return score;
  }

  function getState() {
    return {
      score,
      misses,
      wolfLane,
      eggs: eggs.map(({ lane, y }) => ({ lane, y })),
      spawnTimer,
      paused,
      over,
    };
  }

  function getStatus() {
    if (over) {
      return {
        over: true,
        message: `Game over — ${misses} eggs missed. Press confirm to play again.`,
      };
    }

    return {
      over: false,
      message: paused ? "Paused. Press pause to resume." : "",
    };
  }

  function getTickMs() {
    return Math.max(60, INITIAL_TICK_MS - score * 3);
  }

  function input(action) {
    if (action === "confirm" && over) {
      restart();
      return;
    }
    if (over) return;

    if (action === "pause") {
      paused = !paused;
      return;
    }
    if (paused) return;

    if (action === "left" || action === "up") {
      wolfLane = Math.max(0, wolfLane - 1);
    } else if (action === "right" || action === "down") {
      wolfLane = Math.min(LANES.length - 1, wolfLane + 1);
    }
  }

  function step() {
    if (over || paused) return;

    const fallSpeed = getFallSpeed();
    const remainingEggs = [];

    for (const egg of eggs) {
      egg.y += fallSpeed;
      if (egg.y >= CATCH_Y) {
        if (egg.lane === wolfLane) {
          score += 1;
        } else {
          misses += 1;
          if (misses >= 3) {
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
      eggs.push({ lane: nextLane(), y: EGG_START_Y });
    }
  }

  function drawEgg(ctx, lane, y) {
    const x = LANES[lane];
    const top = Math.round(y) - 3;

    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(x - 1, top, 3, 1);
    ctx.fillRect(x - 2, top + 1, 5, 4);
    ctx.fillRect(x - 1, top + 5, 3, 1);
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(x, top + 2, 1, 2);
  }

  function drawWolf(ctx) {
    const x = LANES[wolfLane];
    const y = 38;

    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(x - 4, y, 8, 1);
    ctx.fillRect(x - 3, y - 1, 6, 4);
    ctx.fillRect(x - 4, y - 4, 2, 3);
    ctx.fillRect(x + 2, y - 4, 2, 3);
    ctx.fillRect(x - 3, y + 3, 2, 2);
    ctx.fillRect(x + 1, y + 3, 2, 2);

    ctx.fillStyle = COLORS.background;
    ctx.fillRect(x - 2, y, 1, 1);
    ctx.fillRect(x + 1, y, 1, 1);
    ctx.fillRect(x - 1, y + 2, 2, 1);
  }

  function render(ctx) {
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(0, 7, WIDTH, 1);
    ctx.font = "6px monospace";
    ctx.textBaseline = "top";
    ctx.fillText(`S${score}`, 2, 1);
    ctx.fillText(`MISS ${misses}/3`, 49, 1);

    ctx.fillStyle = COLORS.track;
    for (const x of LANES) {
      for (let y = 10; y < CATCH_Y - 2; y += 5) {
        ctx.fillRect(x, y, 1, 2);
      }
      ctx.fillRect(x - 4, CATCH_Y, 9, 1);
      ctx.fillRect(x - 3, CATCH_Y + 2, 1, 2);
      ctx.fillRect(x + 2, CATCH_Y + 2, 1, 2);
    }

    for (const egg of eggs) drawEgg(ctx, egg.lane, egg.y);
    drawWolf(ctx);

    if (paused || over) {
      ctx.fillStyle = COLORS.background;
      ctx.fillRect(22, 18, 40, 11);
      ctx.fillStyle = COLORS.ink;
      ctx.fillRect(22, 18, 40, 1);
      ctx.fillRect(22, 28, 40, 1);
      ctx.font = "7px monospace";
      ctx.textAlign = "center";
      ctx.fillText(over ? "GAME OVER" : "PAUSED", WIDTH / 2, 20);
      ctx.textAlign = "left";
    }
  }

  restart();

  return {
    title: "Wilk i Zając",
    instructions:
      "Catch the falling eggs by moving the wolf between four lanes with left/right (or up/down). Each catch scores a point; three misses end the game. Press pause to pause and confirm after game over to restart.",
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
