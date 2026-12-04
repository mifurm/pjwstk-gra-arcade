import { createRng } from '../rng.js';

const PITS = 6;
const PLAYER_STORE = 6;
const AI_STORE = 13;
const AI_DELAY_MS = 500;
const SMALL = { font: '3x5' };

export const meta = {
  id: 'bantumi',
  title: 'Bantumi',
  options: [{ id: 'level', label: 'POZIOM', values: [1, 2, 3], default: 1 }],
  scoreKey: (options) => `bantumi-${options.level}`,
  repeatKeys: ['4', '6'],
  controls: ['4 6  wybór dołka', '5  rozsyp kamienie', 'Zbierz więcej niż telefon'],
  english: {
    title: 'Bantumi',
    options: { level: { label: 'LEVEL' } },
    controls: ['4 6  choose a pit', '5  sow the stones', 'Collect more stones than the phone'],
  },
  sounds: {
    move: [[700, 6]],
    sow: [[1000, 8]],
    capture: [[1200, 30], [1600, 45]],
    extra: [[1400, 25], [1900, 45]],
    ai: [[650, 8]],
    win: [[1100, 70], [1500, 70], [2000, 160]],
    over: [[300, 90], [200, 100], [100, 250]],
  },
};

function otherStore(side) {
  return side === 'player' ? AI_STORE : PLAYER_STORE;
}

function ownStore(side) {
  return side === 'player' ? PLAYER_STORE : AI_STORE;
}

function ownPits(side) {
  return side === 'player' ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12];
}

function isOwnPit(side, index) {
  return side === 'player' ? index >= 0 && index < 6 : index >= 7 && index < 13;
}

function opposite(index) {
  return 12 - index;
}

function sideFinished(board, side) {
  return ownPits(side).every((index) => board[index] === 0);
}

function finish(board) {
  const playerEmpty = sideFinished(board, 'player');
  const aiEmpty = sideFinished(board, 'ai');
  if (!playerEmpty && !aiEmpty) return false;
  for (const index of ownPits('player')) {
    board[PLAYER_STORE] += board[index];
    board[index] = 0;
  }
  for (const index of ownPits('ai')) {
    board[AI_STORE] += board[index];
    board[index] = 0;
  }
  return true;
}

function sow(board, side, pit) {
  let stones = board[pit];
  board[pit] = 0;
  let index = pit;
  while (stones > 0) {
    index = (index + 1) % board.length;
    if (index === otherStore(side)) continue;
    board[index] += 1;
    stones -= 1;
  }
  let captured = 0;
  if (isOwnPit(side, index) && board[index] === 1 && board[opposite(index)] > 0) {
    captured = board[opposite(index)] + 1;
    board[ownStore(side)] += captured;
    board[index] = 0;
    board[opposite(index)] = 0;
  }
  const extraTurn = index === ownStore(side);
  const over = finish(board);
  return { last: index, captured, extraTurn: extraTurn && !over, over };
}

function resultOfMove(board, side, pit) {
  const next = [...board];
  const outcome = sow(next, side, pit);
  return { board: next, side: outcome.over ? null : outcome.extraTurn ? side : side === 'player' ? 'ai' : 'player', outcome };
}

function legalPits(board, side) {
  return ownPits(side).filter((index) => board[index] > 0);
}

function evaluate(board) {
  const stores = board[AI_STORE] - board[PLAYER_STORE];
  const pits = ownPits('ai').reduce((sum, index) => sum + board[index], 0)
    - ownPits('player').reduce((sum, index) => sum + board[index], 0);
  return stores * 100 + pits;
}

export function createGame(options = {}, { seed = 1 } = {}) {
  const level = meta.options[0].values.includes(options?.level) ? options.level : 1;
  const rng = createRng(seed);
  const board = [...Array(PITS).fill(4), 0, ...Array(PITS).fill(4), 0];
  const events = [];
  let cursor = 0;
  let turn = 'player';
  let aiIn = 0;
  let moves = 0;
  let captures = 0;
  let over = false;
  let won = false;

  function selectPit() {
    const legal = legalPits(board, 'player');
    if (!legal.includes(cursor)) cursor = legal[0] ?? 0;
  }

  function playMove(side, pit) {
    const outcome = sow(board, side, pit);
    moves += 1;
    if (outcome.captured > 0) {
      captures += 1;
      events.push({ type: 'capture', stones: outcome.captured });
    } else {
      events.push({ type: 'sow' });
    }
    if (outcome.over) {
      over = true;
      won = board[PLAYER_STORE] > board[AI_STORE];
      events.push({ type: won ? 'win' : 'over' });
      aiIn = 0;
      return;
    }
    if (outcome.extraTurn) {
      events.push({ type: 'extra' });
      if (side === 'ai') aiIn = AI_DELAY_MS;
      return;
    }
    turn = side === 'player' ? 'ai' : 'player';
    if (turn === 'ai') aiIn = AI_DELAY_MS;
    else selectPit();
  }

  function evaluateAiMove(pit) {
    const start = resultOfMove(board, 'ai', pit);
    if (start.outcome.over) return start.board[AI_STORE] - start.board[PLAYER_STORE];
    return start.board[AI_STORE] - board[AI_STORE] + (start.side === 'ai' ? 8 : 0);
  }

  function minimax(position, side, depth) {
    if (depth === 0 || side === null) return evaluate(position);
    const movesHere = legalPits(position, side);
    const values = movesHere.map((pit) => {
      const next = resultOfMove(position, side, pit);
      return minimax(next.board, next.side, depth - 1);
    });
    return side === 'ai' ? Math.max(...values) : Math.min(...values);
  }

  function chooseAiPit() {
    const choices = legalPits(board, 'ai');
    if (level === 1) return rng.pick(choices);
    if (level === 2) {
      const ranked = choices.map((pit) => ({ pit, value: evaluateAiMove(pit) }));
      const best = Math.max(...ranked.map(({ value }) => value));
      return rng.pick(ranked.filter(({ value }) => value === best)).pit;
    }
    const ranked = choices.map((pit) => {
      const next = resultOfMove(board, 'ai', pit);
      return { pit, value: minimax(next.board, next.side, 3) };
    });
    const best = Math.max(...ranked.map(({ value }) => value));
    return rng.pick(ranked.filter(({ value }) => value === best)).pit;
  }

  function input(key) {
    if (over || turn !== 'player') return;
    if (key === '4' || key === '6') {
      const delta = key === '4' ? -1 : 1;
      for (let step = 0; step < PITS; step += 1) {
        cursor = (cursor + delta + PITS) % PITS;
        if (board[cursor] > 0) break;
      }
      events.push({ type: 'move' });
    } else if (key === '5' && board[cursor] > 0) {
      playMove('player', cursor);
      selectPit();
    }
  }

  function update(dtMs) {
    if (over || turn !== 'ai' || !Number.isFinite(dtMs) || dtMs <= 0) return;
    let remaining = dtMs;
    while (!over && turn === 'ai' && remaining > 0) {
      if (remaining < aiIn) {
        aiIn -= remaining;
        return;
      }
      remaining -= aiIn;
      aiIn = 0;
      playMove('ai', chooseAiPit());
      events.push({ type: 'ai' });
    }
  }

  function drawPit(lcd, index, x, y, selected = false) {
    lcd.frame(x, y, 9, 11);
    lcd.text(board[index], x + 4, y + 3, { ...SMALL, align: 'center' });
    if (selected) lcd.invert(x, y, 9, 11);
  }

  function render(lcd, language = 'pl') {
    lcd.clear();
    const who = turn === 'player' ? (language === 'en' ? 'YOU' : 'TY') : 'AI';
    lcd.text(`${language === 'en' ? 'YOU' : 'TY'}${board[PLAYER_STORE]}`, 1, 1, SMALL);
    lcd.text(who, 42, 1, { ...SMALL, align: 'center' });
    lcd.text(`AI${board[AI_STORE]}`, 83, 1, { ...SMALL, align: 'right' });
    lcd.line(0, 8, 83, 8);
    lcd.frame(0, 11, 9, 27);
    lcd.text(board[AI_STORE], 4, 22, { ...SMALL, align: 'center' });
    lcd.frame(75, 11, 9, 27);
    lcd.text(board[PLAYER_STORE], 79, 22, { ...SMALL, align: 'center' });
    for (let column = 0; column < PITS; column += 1) {
      drawPit(lcd, 12 - column, 11 + column * 10, 11);
      drawPit(lcd, column, 11 + column * 10, 26, turn === 'player' && column === cursor);
    }
    if (aiIn > 0 && !over) lcd.rect(39, 22, 6, 2);
  }

  return {
    input,
    update,
    render,
    getScore: () => board[PLAYER_STORE],
    isOver: () => over,
    getState: () => ({
      score: board[PLAYER_STORE],
      opponentScore: board[AI_STORE],
      over,
      won,
      level,
      board: [...board],
      cursor,
      turn,
      aiIn,
      moves,
      captures,
    }),
    drainEvents: () => events.splice(0),
    describe: (language = 'pl') => language === 'en'
      ? `Score ${board[PLAYER_STORE]}. Opponent ${board[AI_STORE]}. ${turn === 'player' ? 'Your turn.' : 'Phone turn.'}`
      : `Wynik ${board[PLAYER_STORE]}. Telefon ${board[AI_STORE]}. ${turn === 'player' ? 'Twój ruch.' : 'Ruch telefonu.'}`,
  };
}
