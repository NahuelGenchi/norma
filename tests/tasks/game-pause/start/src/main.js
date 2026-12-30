import { createGame } from './game.js';
import { drawScene } from './render.js';
import { applyTranslations, createTranslator, getLanguage } from './i18n.js';
import { applyAudioSettings, playClick, unlockAudio } from './audio.js';

const language = getLanguage();
const t = createTranslator(language);
applyTranslations(t, language);

const params = new URLSearchParams(window.location.search);
const stage = document.getElementById('stage');
const canvas = document.getElementById('river');
const context = canvas.getContext('2d');
const titleScreen = document.getElementById('title-screen');
const overScreen = document.getElementById('over-screen');
const pauseScreen = document.getElementById('pause-screen');
const hud = document.getElementById('hud');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const finalScoreEl = document.getElementById('final-score');
const playButton = document.getElementById('play-button');
const againButton = document.getElementById('again-button');

const game = createGame({ language });

let pixelWidth = 0;
let pixelHeight = 0;
const held = new Set(['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD']);

function resize() {
  const rect = stage.getBoundingClientRect();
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
  game.setViewport(rect.width, rect.height);
}

function syncUi() {
  const snapshot = game.getState();
  titleScreen.hidden = snapshot.scene !== 'title';
  overScreen.hidden = snapshot.scene !== 'over';
  pauseScreen.hidden = !(snapshot.scene === 'game' && snapshot.paused);
  hud.hidden = snapshot.scene === 'title';
  const score = String(snapshot.score);
  if (scoreEl.textContent !== score) scoreEl.textContent = score;
  const best = String(snapshot.best);
  if (bestEl.textContent !== best) bestEl.textContent = best;
  if (snapshot.scene === 'over' && finalScoreEl.textContent !== score) finalScoreEl.textContent = score;
}

function beginRun() {
  unlockAudio();
  applyAudioSettings(game.settings);
  playClick();
  held.clear();
  game.setSteer(0);
  game.startRun();
  syncUi();
}

function pauseGame() {
  if (game.pause()) {
    syncUi();
    return true;
  }
  return false;
}

function resumeGame() {
  if (game.resume()) {
    syncUi();
    return true;
  }
  return false;
}

function togglePause() {
  const snapshot = game.getState();
  if (snapshot.scene !== 'game') return;
  if (snapshot.paused) resumeGame();
  else pauseGame();
}

function updateSteer() {
  const left = held.has('ArrowLeft') || held.has('KeyA');
  const right = held.has('ArrowRight') || held.has('KeyD');
  game.setSteer((right ? 1 : 0) - (left ? 1 : 0));
}

playButton.addEventListener('click', beginRun);
againButton.addEventListener('click', beginRun);

window.addEventListener('keydown', (event) => {
  const target = event.target;
  const tag = target && target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (event.code === 'Escape' || event.code === 'KeyP') {
    if (game.getState().scene === 'game') {
      event.preventDefault();
      if (!event.repeat) togglePause();
    }
    return;
  }
  if (held.has(event.code)) {
    event.preventDefault();
    held.add(event.code);
    updateSteer();
    return;
  }
  if (event.code === 'Enter' || event.code === 'Space') {
    const snapshot = game.getState();
    const onButton = target instanceof HTMLButtonElement;
    if (onButton) return;
    if (snapshot.scene === 'title' || snapshot.scene === 'over') {
      event.preventDefault();
      if (!event.repeat) beginRun();
    }
  }
});

window.addEventListener('keyup', (event) => {
  if (held.has(event.code)) {
    held.delete(event.code);
    updateSteer();
  }
});

window.addEventListener('blur', () => {
  held.clear();
  updateSteer();
});

window.paperBoat = {
  pause() {
    const changed = pauseGame();
    if (changed) syncUi();
    return changed;
  },
  resume() {
    const changed = resumeGame();
    if (changed) syncUi();
    return changed;
  },
  get settings() {
    return game.settings;
  },
  getState() {
    return game.getState();
  },
};

applyAudioSettings(game.settings);
resize();
if (typeof ResizeObserver === 'function') {
  new ResizeObserver(() => resize()).observe(stage);
}
window.addEventListener('resize', resize);

if (params.get('paused') === '1') {
  game.startRun();
  game.pause();
  held.clear();
  updateSteer();
}
syncUi();

let lastAudioSignature = '';
let lastFrame = performance.now();

function frame(now) {
  const dt = Math.max(0, (now - lastFrame) / 1000);
  lastFrame = now;
  game.update(dt);
  drawScene(context, game.view(), pixelWidth, pixelHeight);
  const settings = game.settings;
  const signature = `${settings.musicVolume}|${settings.effectsVolume}|${settings.screenShake}`;
  if (signature !== lastAudioSignature) {
    lastAudioSignature = signature;
    applyAudioSettings(settings);
  }
  syncUi();
  window.requestAnimationFrame(frame);
}

window.requestAnimationFrame(frame);
