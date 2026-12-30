import { LEVELS, SAVED_PROGRESS } from './levels.js';

const WORLD_WIDTH = 800;
const WORLD_HEIGHT = 500;

export function createGame() {
  const progress = SAVED_PROGRESS.map((entry) => ({ ...entry }));

  const state = {
    scene: 'title',
    level: null,
    time: 0,
    moth: { x: 110, y: 250, wing: 0 },
    lantern: { x: 680, y: 240, glow: 0 },
    webs: [],
    nextWebIn: 0.5,
    input: { x: 0, y: 0 },
    message: '',
    flash: 0,
  };

  function levelEntry(number) {
    return progress.find((entry) => entry.number === number) || null;
  }

  function openLevels() {
    state.scene = 'levels';
    state.level = null;
    state.time = 0;
    state.webs = [];
    state.input.x = 0;
    state.input.y = 0;
    return true;
  }

  function resetRun(number) {
    const entry = levelEntry(number);
    state.level = number;
    state.time = 0;
    state.webs = [];
    state.nextWebIn = 0.5;
    state.input.x = 0;
    state.input.y = 0;
    state.message = '';
    state.flash = 0;
    state.moth.x = 110;
    state.moth.y = 250;
    state.moth.wing = 0;
    state.lantern.x = 680;
    state.lantern.y = 170 + ((number * 53) % 170);
    state.lantern.glow = 0;
    if (entry) entry.status = entry.status === 'locked' ? 'locked' : entry.status;
  }

  function startLevel(number) {
    const entry = levelEntry(Number(number));
    if (!entry || entry.status === 'locked') return false;
    state.scene = 'game';
    resetRun(entry.number);
    return true;
  }

  function spawnWeb() {
    const top = 60;
    const bottom = WORLD_HEIGHT - 60;
    const radius = 22 + Math.random() * 14;
    state.webs.push({
      x: 420 + Math.random() * 260,
      y: top + radius + Math.random() * Math.max(1, bottom - top - radius * 2),
      radius,
      drift: 14 + Math.random() * 12,
      phase: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.8,
    });
  }

  function finishLevel() {
    const entry = levelEntry(state.level);
    if (entry) {
      const stars = state.time <= 18 ? 3 : state.time <= 28 ? 2 : 1;
      if (entry.status !== 'finished' || stars > entry.stars) entry.stars = stars;
      if (entry.status !== 'finished' || entry.bestTime === null || state.time < entry.bestTime) {
        entry.bestTime = Number(state.time.toFixed(1));
      }
      entry.status = 'finished';
    }
    state.scene = 'levels';
    state.level = null;
    state.time = 0;
    state.webs = [];
    state.input.x = 0;
    state.input.y = 0;
    state.message = '';
  }

  function setInput(x, y) {
    state.input.x = x;
    state.input.y = y;
  }

  function update(dt) {
    state.flash = Math.max(0, state.flash - dt * 2.5);
    if (state.scene !== 'game') return;
    const step = Math.max(0, Math.min(dt, 0.05));
    state.time += step;
    state.moth.wing += step * 14;
    state.lantern.glow += step * 2;

    const speed = 215;
    state.moth.x += state.input.x * speed * step;
    state.moth.y += state.input.y * speed * step;
    state.moth.y += Math.sin(state.time * 3.1) * 12 * step;
    state.moth.x = Math.max(50, Math.min(WORLD_WIDTH - 50, state.moth.x));
    state.moth.y = Math.max(50, Math.min(WORLD_HEIGHT - 50, state.moth.y));

    state.nextWebIn -= step;
    if (state.nextWebIn <= 0 && state.moth.x < state.lantern.x - 160) {
      spawnWeb();
      state.nextWebIn = Math.max(0.55, 1.05 - state.time * 0.01);
    }

    for (const web of state.webs) {
      web.x -= web.drift * step;
      web.phase += web.spin * step;
    }
    state.webs = state.webs.filter((web) => web.x > -80);

    for (const web of state.webs) {
      const dx = state.moth.x - web.x;
      const dy = state.moth.y - web.y;
      if (dx * dx + dy * dy < (web.radius + 12) * (web.radius + 12)) {
        state.moth.x = Math.max(70, web.x - web.radius - 42);
        state.flash = 1;
        state.time = Math.max(0, state.time + 1);
        break;
      }
    }

    const lx = state.lantern.x - state.moth.x;
    const ly = state.lantern.y - state.moth.y;
    if (Math.sqrt(lx * lx + ly * ly) < 42) finishLevel();
  }

  function getState() {
    return {
      scene: state.scene,
      level: state.level,
      time: Number(state.time.toFixed(3)),
      moth: { x: Math.round(state.moth.x), y: Math.round(state.moth.y) },
      webCount: state.webs.length,
    };
  }

  function currentProgress() {
    return progress.map((entry) => ({ ...entry }));
  }

  return {
    levels: LEVELS,
    state,
    view: () => state,
    update,
    setInput,
    openLevels,
    startLevel,
    finishLevel,
    getState,
    progress: currentProgress,
  };
}
