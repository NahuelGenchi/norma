let context = null;
let musicGain = null;
let effectsGain = null;
let musicTimer = null;
let musicPaused = true;
let noteIndex = 0;
let currentSettings = { musicVolume: 0.5, effectsVolume: 0.7 };

const NOTES = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

export function unlockAudio() {
  if (context) {
    if (context.state === 'suspended') context.resume().catch(() => {});
    return;
  }
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    context = new AudioCtor();
    musicGain = context.createGain();
    musicGain.gain.value = 0;
    musicGain.connect(context.destination);
    effectsGain = context.createGain();
    effectsGain.gain.value = 0;
    effectsGain.connect(context.destination);
    applyAudioSettings(currentSettings);
    if (context.state === 'suspended') context.resume().catch(() => {});
  } catch (error) {
    context = null;
    musicGain = null;
    effectsGain = null;
  }
}

function clamp01(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(1, number));
}

export function applyAudioSettings(settings) {
  currentSettings = settings;
  if (!context) return;
  try {
    const now = context.currentTime;
    musicGain.gain.setTargetAtTime(clamp01(settings.musicVolume) * 0.18, now, 0.04);
    effectsGain.gain.setTargetAtTime(clamp01(settings.effectsVolume), now, 0.04);
  } catch (error) {
    // Audio is optional.
  }
}

function playNote() {
  if (!context || musicPaused || context.state !== 'running') return;
  try {
    const start = context.currentTime;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = NOTES[noteIndex % NOTES.length];
    noteIndex += 1;
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(1, start + 0.05);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
    oscillator.connect(envelope);
    envelope.connect(musicGain);
    oscillator.start(start);
    oscillator.stop(start + 0.6);
  } catch (error) {
    // Audio is optional.
  }
}

export function startMusic() {
  musicPaused = false;
  if (!context || musicTimer) return;
  musicTimer = window.setInterval(playNote, 420);
}

export function setMusicPaused(paused) {
  musicPaused = Boolean(paused);
}

export function playClick() {
  if (!context || context.state !== 'running') return;
  try {
    const start = context.currentTime;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = 'square';
    oscillator.frequency.setValueAtTime(660, start);
    oscillator.frequency.exponentialRampToValueAtTime(440, start + 0.08);
    envelope.gain.setValueAtTime(0.35, start);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.1);
    oscillator.connect(envelope);
    envelope.connect(effectsGain);
    oscillator.start(start);
    oscillator.stop(start + 0.12);
  } catch (error) {
    // Audio is optional.
  }
}

export function playSplash() {
  if (!context || context.state !== 'running') return;
  try {
    const start = context.currentTime;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(240, start);
    oscillator.frequency.exponentialRampToValueAtTime(70, start + 0.25);
    envelope.gain.setValueAtTime(0.9, start);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);
    oscillator.connect(envelope);
    envelope.connect(effectsGain);
    oscillator.start(start);
    oscillator.stop(start + 0.32);
  } catch (error) {
    // Audio is optional.
  }
}
