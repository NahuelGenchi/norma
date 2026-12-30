import { playSplash, startMusic, setMusicPaused } from './audio.js';

export const WORLD_WIDTH = 800;
export const RIVER_BANK = 28;
export const BOAT_HALF_WIDTH = 22;

export function createGame({ language = 'en' } = {}) {
  const settings = {
    musicVolume: 0.5,
    effectsVolume: 0.7,
    screenShake: true,
  };

  const state = {
    scene: 'title',
    paused: false,
    time: 0,
    score: 0,
    best: 0,
    rippleTime: 0,
    worldHeight: 600,
    boat: { x: WORLD_WIDTH / 2, y: 508 },
    rocks: [],
    nextRockIn: 0.5,
    shake: 0,
    steer: 0,
  };

  function boatY() {
    return Math.max(120, state.worldHeight - 92);
  }

  function resetRun() {
    state.time = 0;
    state.score = 0;
    state.rippleTime = 0;
    state.rocks = [];
    state.nextRockIn = 0.5;
    state.shake = 0;
    state.boat.x = WORLD_WIDTH / 2;
    state.boat.y = boatY();
  }

  function spawnRock() {
    const radius = 14 + Math.random() * 16;
    const shape = [];
    const points = 9;
    for (let i = 0; i < points; i += 1) shape.push(0.78 + Math.random() * 0.34);
    state.rocks.push({
      x: 70 + Math.random() * (WORLD_WIDTH - 140),
      y: -radius - 12,
      radius,
      speed: 175 + Math.min(185, state.time * 8) + Math.random() * 55,
      rotation: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 1.4,
      shape,
    });
  }

  function collides(rock) {
    const left = state.boat.x - BOAT_HALF_WIDTH;
    const right = state.boat.x + BOAT_HALF_WIDTH;
    const top = state.boat.y - 22;
    const bottom = state.boat.y + 18;
    const nearestX = Math.max(left, Math.min(rock.x, right));
    const nearestY = Math.max(top, Math.min(rock.y, bottom));
    const dx = rock.x - nearestX;
    const dy = rock.y - nearestY;
    const reach = rock.radius * 0.88;
    return dx * dx + dy * dy < reach * reach;
  }

  function endRun() {
    state.scene = 'over';
    state.paused = false;
    state.steer = 0;
    state.best = Math.max(state.best, state.score);
    setMusicPaused(true);
  }

  function startRun() {
    resetRun();
    state.scene = 'game';
    state.paused = false;
    state.steer = 0;
    setMusicPaused(false);
    startMusic();
  }

  function pause() {
    if (state.scene !== 'game' || state.paused) return false;
    state.paused = true;
    state.steer = 0;
    setMusicPaused(true);
    return true;
  }

  function resume() {
    if (state.scene !== 'game' || !state.paused) return false;
    state.paused = false;
    setMusicPaused(false);
    return true;
  }

  function quitToTitle() {
    resetRun();
    state.scene = 'title';
    state.paused = false;
    state.steer = 0;
    setMusicPaused(true);
  }

  function setViewport(cssWidth, cssHeight) {
    if (!(cssWidth > 0) || !(cssHeight > 0)) return;
    state.worldHeight = (WORLD_WIDTH * cssHeight) / cssWidth;
    state.boat.y = boatY();
  }

  function setSteer(direction) {
    state.steer = Math.sign(direction);
  }

  function update(dt) {
    if (state.scene !== 'game' || state.paused) return;
    const step = Math.max(0, Math.min(dt, 0.05));
    state.time += step;
    state.rippleTime += step;
    state.score = Math.floor(state.time * 10);
    state.best = Math.max(state.best, state.score);
    state.boat.y = boatY();

    const boatSpeed = 430;
    state.boat.x += state.steer * boatSpeed * step;
    const minX = RIVER_BANK + 24;
    const maxX = WORLD_WIDTH - RIVER_BANK - 24;
    state.boat.x = Math.max(minX, Math.min(maxX, state.boat.x));

    state.nextRockIn -= step;
    if (state.nextRockIn <= 0) {
      spawnRock();
      const gap = Math.max(0.36, 0.8 - state.time * 0.006);
      state.nextRockIn = gap * (0.78 + Math.random() * 0.45);
    }

    for (const rock of state.rocks) {
      rock.y += rock.speed * step;
      rock.rotation += rock.spin * step;
    }
    state.rocks = state.rocks.filter((rock) => rock.y - rock.radius < state.worldHeight + 30);

    if (state.shake > 0) state.shake = Math.max(0, state.shake - step * 2.8);

    for (const rock of state.rocks) {
      if (collides(rock)) {
        if (settings.screenShake) state.shake = 1;
        playSplash();
        endRun();
        break;
      }
    }
  }

  // State for drawing, with the live lists (not copied).
  function view() {
    return state;
  }

  // Plain copy for callers outside the game loop.
  function getState() {
    return {
      scene: state.scene,
      paused: state.paused,
      time: Number(state.time.toFixed(3)),
      score: state.score,
      best: state.best,
      lang: language,
      boat: { x: Math.round(state.boat.x), y: Math.round(state.boat.y) },
      rockCount: state.rocks.length,
    };
  }

  return {
    settings,
    startRun,
    pause,
    resume,
    quitToTitle,
    setViewport,
    setSteer,
    update,
    view,
    getState,
  };
}
