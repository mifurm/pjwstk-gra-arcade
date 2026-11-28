import { createGame as createSnake } from './games/snake.js';
import { createGame as createTetris } from './games/tetris.js';
import { createGame as createWolfHare } from './games/wolf-hare.js';

const games = {
  snake: createSnake,
  tetris: createTetris,
  'wolf-hare': createWolfHare,
};

const canvas = document.querySelector('#game-screen');
const context = canvas.getContext('2d');
const title = document.querySelector('#game-title');
const score = document.querySelector('#score');
const status = document.querySelector('#game-status');
const pauseButton = document.querySelector('#pause-button');
const gameButtons = [...document.querySelectorAll('[data-game]')];

let activeId = 'snake';
let game = games[activeId]();
let paused = false;
let elapsed = 0;

function render() {
  game.render(context);
  const gameStatus = game.getStatus();
  title.textContent = game.title.toLocaleUpperCase('pl-PL');
  score.textContent = `WYNIK ${String(game.getScore()).padStart(3, '0')}`;
  status.textContent = paused && !gameStatus.over ? 'Pauza' : gameStatus.message;
  pauseButton.textContent = paused ? 'WZNÓW' : 'PAUZA';
}

function chooseGame(id) {
  if (!games[id]) return;
  activeId = id;
  game = games[id]();
  paused = false;
  elapsed = 0;
  for (const button of gameButtons) {
    const selected = button.dataset.game === id;
    button.classList.toggle('is-active', selected);
    button.setAttribute('aria-pressed', String(selected));
  }
  render();
}

function sendInput(action) {
  if (!paused && !game.getStatus().over) {
    game.input(action);
    render();
  }
}

function togglePause() {
  if (game.getStatus().over) return;
  paused = !paused;
  render();
}

function restart() {
  game.restart();
  paused = false;
  elapsed = 0;
  render();
}

for (const button of gameButtons) {
  button.addEventListener('click', () => chooseGame(button.dataset.game));
}

document.querySelectorAll('[data-action]').forEach((button) => {
  button.addEventListener('click', () => sendInput(button.dataset.action));
});

pauseButton.addEventListener('click', togglePause);
document.querySelector('#restart-button').addEventListener('click', restart);
document.querySelector('#pause-key').addEventListener('click', togglePause);
document.querySelector('#restart-key').addEventListener('click', restart);

const keyActions = {
  ArrowUp: 'up',
  w: 'up',
  ArrowDown: 'down',
  s: 'down',
  ArrowLeft: 'left',
  a: 'left',
  ArrowRight: 'right',
  d: 'right',
};

document.addEventListener('keydown', (event) => {
  const action = keyActions[event.key] ?? keyActions[event.key.toLowerCase()];
  if (action) {
    event.preventDefault();
    sendInput(action);
    return;
  }
  if (event.key.toLowerCase() === 'p' || event.key === ' ') {
    event.preventDefault();
    togglePause();
    return;
  }
  if (event.key === '*') {
    event.preventDefault();
    togglePause();
    return;
  }
  if (event.key === '0') {
    restart();
    return;
  }
  if (event.key === '1') chooseGame('snake');
  if (event.key === '2') chooseGame('tetris');
  if (event.key === '3') chooseGame('wolf-hare');
});

setInterval(() => {
  if (!paused && !game.getStatus().over) {
    elapsed += 50;
    while (elapsed >= game.getTickMs() && !game.getStatus().over) {
      const tickMs = game.getTickMs();
      game.step();
      elapsed -= tickMs;
    }
  }
  render();
}, 50);

render();
