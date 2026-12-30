import { createGame } from './game.js';
import { drawScene } from './render.js';

const game = createGame();
const canvas = document.getElementById('garden');
const context = canvas.getContext('2d');
const titleScreen = document.getElementById('title-screen');
const levelsScreen = document.getElementById('levels-screen');
const levelList = document.getElementById('level-list');
const playButton = document.getElementById('play-button');
const levelsButton = document.getElementById('levels-button');
const backButton = document.getElementById('back-button');

let pixelWidth = 0;
let pixelHeight = 0;
const held = new Set();

function resize() {
  const rect = canvas.getBoundingClientRect();
  if (!(rect.width > 0) || !(rect.height > 0)) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const nextWidth = Math.max(1, Math.round(rect.width * dpr));
  const nextHeight = Math.max(1, Math.round(rect.height * dpr));
  if (nextWidth !== pixelWidth || nextHeight !== pixelHeight) {
    pixelWidth = nextWidth;
    pixelHeight = nextHeight;
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
}

function buildLevelList() {
  levelList.textContent = '';
  const progress = game.progress();
  for (const level of game.levels) {
    const entry = progress.find((item) => item.number === level.number);
    const item = document.createElement('li');
    if (entry && entry.status === 'locked') {
      item.textContent = `${level.number}. ${level.name.en} (locked)`;
    } else {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `${level.number}. ${level.name.en}`;
      button.addEventListener('click', () => {
        game.startLevel(level.number);
        syncUi();
      });
      item.appendChild(button);
    }
    levelList.appendChild(item);
  }
}

let listSignature = '';

function syncUi() {
  const state = game.getState();
  titleScreen.hidden = state.scene !== 'title';
  levelsScreen.hidden = state.scene !== 'levels';
  canvas.hidden = state.scene !== 'game';
  if (state.scene === 'levels') {
    const signature = JSON.stringify(game.progress());
    if (signature !== listSignature) {
      listSignature = signature;
      buildLevelList();
    }
  }
}

function updateInput() {
  const left = held.has('ArrowLeft') || held.has('KeyA');
  const right = held.has('ArrowRight') || held.has('KeyD');
  const up = held.has('ArrowUp') || held.has('KeyW');
  const down = held.has('ArrowDown') || held.has('KeyS');
  game.setInput((right ? 1 : 0) - (left ? 1 : 0), (down ? 1 : 0) - (up ? 1 : 0));
}

playButton.addEventListener('click', () => {
  const progress = game.progress();
  const next = progress.find((entry) => entry.status === 'open') || progress.find((entry) => entry.status !== 'locked');
  if (next) game.startLevel(next.number);
  syncUi();
});

levelsButton.addEventListener('click', () => {
  game.openLevels();
  syncUi();
});

backButton.addEventListener('click', () => {
  game.state.scene = 'title';
  syncUi();
});

window.addEventListener('keydown', (event) => {
  const target = event.target;
  if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
  if (event.code === 'Escape') {
    return;
  }
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code)) {
    if (game.getState().scene === 'game') {
      event.preventDefault();
      held.add(event.code);
      updateInput();
    }
  }
});

window.addEventListener('keyup', (event) => {
  if (held.has(event.code)) {
    held.delete(event.code);
    updateInput();
  }
});

window.addEventListener('blur', () => {
  held.clear();
  updateInput();
});

window.lanternMoth = {
  getState() {
    return game.getState();
  },
  progress() {
    return game.progress();
  },
  openLevels() {
    const changed = game.openLevels();
    syncUi();
    return changed;
  },
  startLevel(number) {
    const changed = game.startLevel(number);
    syncUi();
    return changed;
  },
};

resize();
if (typeof ResizeObserver === 'function') {
  new ResizeObserver(() => resize()).observe(canvas);
}
window.addEventListener('resize', resize);
syncUi();

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.max(0, (now - lastFrame) / 1000);
  lastFrame = now;
  game.update(dt);
  drawScene(context, game.view(), pixelWidth, pixelHeight);
  syncUi();
  window.requestAnimationFrame(frame);
}
window.requestAnimationFrame(frame);
