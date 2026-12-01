// Tiny procedural sounds: no audio files, everything is a WebAudio oscillator
// or a burst of filtered noise, made when the player does something.
let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

export function ensureAudio() {
  if (ctx === null) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      ctx = null;
    }
  }
  if (ctx !== null && ctx.state === 'suspended') void ctx.resume();
}

function tone(freq, dur, type, gain, slideTo) {
  if (ctx === null || muted) return;
  const t0 = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, gain, low) {
  if (ctx === null || muted) return;
  const t0 = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = low;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(ctx.destination);
  src.start(t0);
}

// One named event per game moment; the world queues them, the loop plays them.
export function playSound(name) {
  if (ctx === null || muted) return;
  switch (name) {
    case 'chop':
      noiseBurst(0.07, 0.25, 900);
      tone(140, 0.07, 'square', 0.08, 90);
      break;
    case 'pickup':
      tone(660, 0.09, 'sine', 0.12);
      setTimeout(() => tone(880, 0.12, 'sine', 0.12), 70);
      break;
    case 'hurt':
      tone(160, 0.22, 'sawtooth', 0.16, 70);
      break;
    case 'hound-die':
      tone(320, 0.25, 'square', 0.1, 70);
      break;
    case 'build':
      tone(95, 0.14, 'triangle', 0.2, 60);
      noiseBurst(0.1, 0.15, 500);
      break;
    case 'eat':
      tone(520, 0.08, 'sine', 0.12, 700);
      break;
    case 'craft':
      tone(523, 0.1, 'sine', 0.1);
      setTimeout(() => tone(659, 0.1, 'sine', 0.1), 90);
      setTimeout(() => tone(784, 0.14, 'sine', 0.1), 180);
      break;
    case 'night':
      tone(220, 0.5, 'sine', 0.07, 110);
      break;
    case 'win':
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'sine', 0.12), i * 130));
      break;
    case 'lose':
      [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.28, 'triangle', 0.12), i * 150));
      break;
    default:
      break;
  }
}
