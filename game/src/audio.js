// Tiny WebAudio voice for Gloamwick: footsteps, coin chimes, key clinks,
// door grinds and the wraith shriek, all synthesised — no audio files.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  ctx = new AudioCtor();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  if (muted) return;
  const audio = ensureContext();
  if (!audio) return;
  const t0 = audio.currentTime + delay;
  const osc = audio.createOscillator();
  const amp = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(audio.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  step() { tone(180 + Math.random() * 60, 0.05, 'triangle', 0.015); },
  coin() { tone(1180, 0.09, 'sine', 0.05); tone(1560, 0.14, 'sine', 0.045, null, 0.06); },
  gem() { [880, 1174, 1568].forEach((f, i) => tone(f, 0.16, 'sine', 0.05, null, i * 0.07)); },
  key() { tone(740, 0.1, 'square', 0.03); tone(1108, 0.18, 'square', 0.03, null, 0.09); },
  door() { tone(140, 0.45, 'sawtooth', 0.05, 70); tone(420, 0.2, 'triangle', 0.04, null, 0.3); },
  locked() { tone(220, 0.12, 'square', 0.04); tone(196, 0.16, 'square', 0.04, null, 0.1); },
  hurt() { tone(520, 0.3, 'sawtooth', 0.07, 160); },
  wraith() { tone(980, 0.5, 'sine', 0.035, 1420); },
  oil() { tone(392, 0.14, 'triangle', 0.05, 587); },
  scroll() { [587, 880, 1174].forEach((f, i) => tone(f, 0.2, 'triangle', 0.045, null, i * 0.08)); },
  exit() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'sine', 0.06, null, i * 0.11)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.06, null, i * 0.16)); },
  click() { tone(660, 0.06, 'triangle', 0.04); },
};
