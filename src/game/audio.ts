// Synthesized sounds with Web Audio: no sound files. Unlocked on the first
// click or key press. Positional sounds fall off with distance and pan by
// horizontal offset from the listener.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;

export function unlockAudio() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.6;
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    } catch { ctx = null; return; }
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

for (const type of ['pointerdown', 'keydown']) addEventListener(type, unlockAudio, { capture: true });

export interface Listener { x: number; y: number }

function spatial(listener: Listener | null, x?: number, y?: number) {
  if (!ctx || !master) return null;
  const gain = ctx.createGain();
  const pan = ctx.createStereoPanner();
  let volume = 1;
  if (listener && x !== undefined && y !== undefined) {
    const dx = x - listener.x, dy = y - listener.y;
    const d = Math.hypot(dx, dy);
    volume = 1 / (1 + d / 260);
    pan.pan.value = Math.max(-1, Math.min(1, dx / 500));
  }
  gain.connect(pan).connect(master);
  return { gain, volume, now: ctx.currentTime };
}

/** A quiet two-note whistle. */
export function playWhistle(listener: Listener | null, x: number, y: number) {
  const s = spatial(listener, x, y);
  if (!s || !ctx) return;
  const { gain, volume, now } = s;
  const peak = 0.22 * volume;
  for (const [start, f0, f1] of [[0, 1250, 1650], [0.28, 1650, 1150]] as const) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, now + start);
    osc.frequency.exponentialRampToValueAtTime(f1, now + start + 0.22);
    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vib.frequency.value = 7; vibGain.gain.value = 18;
    vib.connect(vibGain).connect(osc.frequency);
    env.gain.setValueAtTime(0, now + start);
    env.gain.linearRampToValueAtTime(peak, now + start + 0.04);
    env.gain.linearRampToValueAtTime(0, now + start + 0.24);
    osc.connect(env).connect(gain);
    osc.start(now + start); osc.stop(now + start + 0.26);
    vib.start(now + start); vib.stop(now + start + 0.26);
  }
}

export function playShot(listener: Listener | null, x: number, y: number) {
  const s = spatial(listener, x, y);
  if (!s || !ctx || !noise) return;
  const { gain, volume, now } = s;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(3200, now);
  filter.frequency.exponentialRampToValueAtTime(300, now + 0.15);
  gain.gain.setValueAtTime(0.7 * volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
  src.connect(filter).connect(gain);
  src.start(now); src.stop(now + 0.2);
  const thump = ctx.createOscillator();
  const tg = ctx.createGain();
  thump.frequency.setValueAtTime(150, now);
  thump.frequency.exponentialRampToValueAtTime(50, now + 0.1);
  tg.gain.setValueAtTime(0.5 * volume, now);
  tg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
  thump.connect(tg).connect(gain);
  thump.start(now); thump.stop(now + 0.13);
}

/** A short blade swish: Knife mode. */
export function playStab(listener: Listener | null, x: number, y: number) {
  const s = spatial(listener, x, y);
  if (!s || !ctx || !noise) return;
  const { gain, volume, now } = s;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 2;
  filter.frequency.setValueAtTime(1800, now);
  filter.frequency.exponentialRampToValueAtTime(5200, now + 0.12);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.45 * volume, now + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
  src.connect(filter).connect(gain);
  src.start(now); src.stop(now + 0.18);
}

export function playReload() {
  const s = spatial(null);
  if (!s || !ctx || !noise) return;
  const { gain, now } = s;
  for (const t of [0, 0.5, 1.3]) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = t > 1 ? 2400 : 1600; bp.Q.value = 6;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.5, now + t);
    env.gain.exponentialRampToValueAtTime(0.001, now + t + 0.05);
    src.connect(bp).connect(env).connect(gain);
    src.start(now + t); src.stop(now + t + 0.06);
  }
}

export function playFound(listener: Listener | null, x: number, y: number) {
  const s = spatial(listener, x, y);
  if (!s || !ctx) return;
  const { gain, volume, now } = s;
  [523, 659, 784].forEach((f, i) => {
    const osc = ctx!.createOscillator();
    const env = ctx!.createGain();
    osc.type = 'triangle';
    osc.frequency.value = f;
    env.gain.setValueAtTime(0, now + i * 0.08);
    env.gain.linearRampToValueAtTime(0.25 * Math.max(volume, 0.4), now + i * 0.08 + 0.02);
    env.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.3);
    osc.connect(env).connect(gain);
    osc.start(now + i * 0.08); osc.stop(now + i * 0.08 + 0.32);
  });
}

export function playPhase() {
  const s = spatial(null);
  if (!s || !ctx) return;
  const { gain, now } = s;
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.value = 440;
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
  osc.connect(gain);
  osc.start(now); osc.stop(now + 0.36);
}
