// Every sound is made here with the Web Audio API; there are no recordings. Sounds in the world pan and fade with distance.
import { settings } from './settings.js';

/** `kit` is the context nodes are made in: the live one, or an offline one while a clip is rendered. */
let ctx, kit, out, buses, hiss, ear = { x: 0, z: 0, yaw: 0 }, song = null;
const last = new Map(), clips = new Map();
const MOST = 28;
let voices = 0;

/** Browsers only allow sound after a click or key. */
export function wake() {
  if (!ctx) {
    const Audio = window.AudioContext ?? window.webkitAudioContext;
    if (!Audio) return;
    ctx = kit = new Audio();
    out = ctx.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 5; out.connect(ctx.destination);
    buses = Object.fromEntries(['effects', 'music', 'interface'].map((k) => { const g = ctx.createGain(); g.connect(out); return [k, g]; }));
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = hiss.getChannelData(0); let seed = 7;
    for (let i = 0; i < d.length; i++) { seed = (seed * 16807) % 2147483647; d[i] = seed / 1073741823.5 - 1; }
    volumes();
    renderClips();
  }
  if (ctx.state === 'suspended') ctx.resume();
}
export function volumes() { if (buses) for (const k in buses) buses[k].gain.value = settings.master * settings[k] * (k === 'music' ? 0.5 : 1); }
export function listenFrom(p, yaw) { ear = { x: p.x, z: p.z, yaw }; }

/** A swept tone. */
function tone(to, t, { f = 440, f2 = f, d = 0.1, v = 0.2, type = 'sine', wait = 0, rise = 0.004 }) {
  const o = kit.createOscillator(), g = kit.createGain(), a = t + wait;
  o.type = type; o.frequency.setValueAtTime(f, a); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), a + d);
  g.gain.setValueAtTime(0.0001, a); g.gain.linearRampToValueAtTime(v, a + rise); g.gain.exponentialRampToValueAtTime(0.0008, a + d);
  o.connect(g).connect(to); o.start(a); o.stop(a + d + 0.02);
}
/** A burst of filtered noise. */
function burst(to, t, { f = 2000, f2 = f, d = 0.12, v = 0.3, q = 0.7, type = 'lowpass', wait = 0 }) {
  const n = kit.createBufferSource(), b = kit.createBiquadFilter(), g = kit.createGain(), a = t + wait;
  n.buffer = hiss; n.loop = true;
  b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, a); b.frequency.exponentialRampToValueAtTime(Math.max(40, f2), a + d);
  g.gain.setValueAtTime(v, a); g.gain.exponentialRampToValueAtTime(0.0008, a + d);
  n.connect(b).connect(g).connect(to); n.start(a, (t * 7.3) % 0.9); n.stop(a + d + 0.02);
}
const chord = (to, t, notes, gap, o) => notes.forEach((f, i) => tone(to, t, { f, wait: i * gap, ...o }));

const SOUNDS = {
  hover: (g, t) => tone(g, t, { f: 900, f2: 1100, d: 0.05, v: 0.05, type: 'triangle' }),
  click: (g, t) => { tone(g, t, { f: 520, f2: 820, d: 0.08, v: 0.16, type: 'triangle' }); burst(g, t, { f: 3000, d: 0.03, v: 0.06 }); },
  back: (g, t) => tone(g, t, { f: 640, f2: 380, d: 0.1, v: 0.13, type: 'triangle' }),
  play: (g, t) => { chord(g, t, [392, 523, 659, 784], 0.07, { d: 0.35, v: 0.14, type: 'triangle' }); burst(g, t, { f: 400, f2: 5000, d: 0.4, v: 0.08, type: 'bandpass' }); },
  buy: (g, t) => { chord(g, t, [659, 880, 1175], 0.08, { d: 0.3, v: 0.13 }); chord(g, t, [2400, 3100], 0.05, { d: 0.12, v: 0.04 }); },
  refuse: (g, t) => chord(g, t, [220, 185], 0.1, { d: 0.13, v: 0.13, type: 'square' }),
  claim: (g, t) => chord(g, t, [523, 784, 1047, 1319], 0.06, { d: 0.4, v: 0.11, type: 'triangle' }),
  pistol: (g, t) => { burst(g, t, { f: 5200, f2: 500, d: 0.13, v: 0.42 }); tone(g, t, { f: 260, f2: 70, d: 0.1, v: 0.4 }); },
  smg: (g, t) => { burst(g, t, { f: 4200, f2: 700, d: 0.08, v: 0.32 }); tone(g, t, { f: 230, f2: 80, d: 0.07, v: 0.3 }); },
  ar: (g, t) => { burst(g, t, { f: 3600, f2: 300, d: 0.17, v: 0.42 }); tone(g, t, { f: 190, f2: 50, d: 0.13, v: 0.45 }); },
  shotgun: (g, t) => { burst(g, t, { f: 2600, f2: 160, d: 0.32, v: 0.6 }); tone(g, t, { f: 140, f2: 36, d: 0.24, v: 0.6 }); burst(g, t, { f: 2200, d: 0.05, v: 0.12, wait: 0.42, type: 'bandpass' }); burst(g, t, { f: 1500, d: 0.05, v: 0.12, wait: 0.54, type: 'bandpass' }); },
  sniper: (g, t) => { burst(g, t, { f: 6000, f2: 180, d: 0.55, v: 0.62 }); tone(g, t, { f: 170, f2: 30, d: 0.35, v: 0.6 }); },
  explosive: (g, t) => { burst(g, t, { f: 900, f2: 2600, d: 0.45, v: 0.35, type: 'bandpass' }); tone(g, t, { f: 120, f2: 50, d: 0.2, v: 0.4 }); },
  boom: (g, t) => { burst(g, t, { f: 1600, f2: 60, d: 0.9, v: 0.85 }); tone(g, t, { f: 90, f2: 24, d: 0.7, v: 0.8 }); },
  empty: (g, t) => burst(g, t, { f: 2600, d: 0.03, v: 0.14, type: 'bandpass' }),
  reload: (g, t) => { burst(g, t, { f: 1800, d: 0.04, v: 0.2, type: 'bandpass', q: 3 }); burst(g, t, { f: 2600, d: 0.04, v: 0.2, wait: 0.16, type: 'bandpass', q: 3 }); },
  swing: (g, t) => burst(g, t, { f: 500, f2: 1700, d: 0.16, v: 0.16, type: 'bandpass' }),
  wood: (g, t) => { tone(g, t, { f: 210, f2: 120, d: 0.09, v: 0.35, type: 'triangle' }); burst(g, t, { f: 1500, f2: 400, d: 0.08, v: 0.25 }); },
  stone: (g, t) => { burst(g, t, { f: 3400, f2: 900, d: 0.09, v: 0.35 }); tone(g, t, { f: 420, f2: 180, d: 0.05, v: 0.18, type: 'square' }); },
  metal: (g, t) => { tone(g, t, { f: 1240, f2: 1180, d: 0.3, v: 0.12 }); tone(g, t, { f: 1870, f2: 1800, d: 0.22, v: 0.08 }); burst(g, t, { f: 4000, d: 0.04, v: 0.2 }); },
  weak: (g, t) => tone(g, t, { f: 1400, f2: 2100, d: 0.12, v: 0.12 }),
  break: (g, t) => { burst(g, t, { f: 2400, f2: 220, d: 0.35, v: 0.45 }); tone(g, t, { f: 150, f2: 60, d: 0.2, v: 0.35, type: 'triangle' }); },
  build: (g, t) => { tone(g, t, { f: 300, f2: 180, d: 0.08, v: 0.3, type: 'triangle' }); burst(g, t, { f: 1800, d: 0.05, v: 0.22, wait: 0.03 }); },
  step: (g, t) => burst(g, t, { f: 700, f2: 260, d: 0.07, v: 0.13 }),
  land: (g, t) => { burst(g, t, { f: 600, f2: 120, d: 0.16, v: 0.35 }); tone(g, t, { f: 110, f2: 50, d: 0.12, v: 0.3 }); },
  jump: (g, t) => burst(g, t, { f: 420, f2: 900, d: 0.1, v: 0.1, type: 'bandpass' }),
  splash: (g, t) => burst(g, t, { f: 3000, f2: 500, d: 0.4, v: 0.3, type: 'bandpass' }),
  glider: (g, t) => burst(g, t, { f: 300, f2: 1500, d: 0.35, v: 0.45, type: 'bandpass' }),
  hit: (g, t) => tone(g, t, { f: 880, f2: 700, d: 0.05, v: 0.18, type: 'square' }),
  head: (g, t) => { tone(g, t, { f: 1500, f2: 1300, d: 0.12, v: 0.2, type: 'triangle' }); tone(g, t, { f: 2250, d: 0.16, v: 0.09 }); },
  hurt: (g, t) => { tone(g, t, { f: 170, f2: 80, d: 0.14, v: 0.4, type: 'sawtooth' }); burst(g, t, { f: 900, d: 0.08, v: 0.25 }); },
  crack: (g, t) => { burst(g, t, { f: 7000, f2: 2000, d: 0.3, v: 0.35, type: 'highpass' }); chord(g, t, [2600, 1900, 1400], 0.04, { d: 0.18, v: 0.09 }); },
  pickup: (g, t) => chord(g, t, [620, 930], 0.045, { d: 0.09, v: 0.14, type: 'triangle' }),
  chest: (g, t) => { burst(g, t, { f: 900, f2: 300, d: 0.2, v: 0.25 }); chord(g, t, [523, 659, 784, 1047, 1319], 0.055, { d: 0.5, v: 0.11, type: 'triangle' }); },
  hum: (g, t) => chord(g, t, [784, 988, 1175], 0.1, { d: 0.7, v: 0.05, rise: 0.15 }),
  drink: (g, t) => [0, 0.16, 0.32].forEach((wait) => tone(g, t, { f: 260, f2: 420, d: 0.1, v: 0.16, wait })),
  healed: (g, t) => chord(g, t, [440, 660, 880], 0.07, { d: 0.3, v: 0.12 }),
  elim: (g, t) => { chord(g, t, [392, 587, 784], 0.07, { d: 0.35, v: 0.2, type: 'triangle' }); burst(g, t, { f: 2000, f2: 200, d: 0.25, v: 0.2 }); },
  down: (g, t) => { tone(g, t, { f: 330, f2: 60, d: 0.9, v: 0.35, type: 'sawtooth' }); burst(g, t, { f: 1200, f2: 80, d: 0.7, v: 0.35 }); },
  warn: (g, t) => [0, 0.34, 0.68].forEach((wait) => { tone(g, t, { f: 294, f2: 277, d: 0.28, v: 0.18, type: 'sawtooth', wait }); }),
  storm: (g, t) => burst(g, t, { f: 260, f2: 900, d: 0.5, v: 0.22, type: 'bandpass' }),
  horn: (g, t) => [110, 138.6, 165].forEach((f) => tone(g, t, { f, d: 1.5, v: 0.15, type: 'sawtooth', rise: 0.15 })),
  ping: (g, t) => chord(g, t, [1175, 1568], 0.09, { d: 0.22, v: 0.13 }),
  tick: (g, t) => tone(g, t, { f: 1000, d: 0.05, v: 0.14, type: 'square' }),
  engine: (g, t) => { tone(g, t, { f: 66, f2: 60, d: 0.16, v: 0.26, type: 'sawtooth', rise: 0.03 }); },
  victory: (g, t) => { chord(g, t, [523, 659, 784, 1047, 784, 1047, 1319], 0.14, { d: 0.6, v: 0.18, type: 'triangle' }); chord(g, t, [131, 196, 262], 0.28, { d: 1.2, v: 0.18, type: 'sawtooth' }); },
};

/** @param {string} name @param {{at?: {x: number, z: number}, bus?: string, volume?: number, gap?: number, far?: number}} options `gap` is the least time between two of the same */
export function play(name, { at = null, bus = 'effects', volume = 1, gap = 0.03, far = 90 } = {}) {
  if (!ctx || ctx.state !== 'running' || settings.master === 0) return;
  const t = ctx.currentTime, clip = clips.get(name);
  if (!clip || (voices >= MOST && bus === 'effects')) return;
  if (t - (last.get(name) ?? -9) < gap) return;
  let to = buses[bus];
  if (at) {
    const dx = at.x - ear.x, dz = at.z - ear.z, d = Math.hypot(dx, dz);
    if (d > far) return;
    volume *= (1 - d / far) ** 1.6;
    if (d > 1) { const pan = ctx.createStereoPanner(); pan.pan.value = Math.max(-0.85, Math.min(0.85, (-Math.cos(ear.yaw) * dx + Math.sin(ear.yaw) * dz) / d)); pan.connect(to); to = pan; }
  }
  last.set(name, t);
  const g = ctx.createGain(), n = ctx.createBufferSource();
  g.gain.value = volume; g.connect(to); n.buffer = clip; n.connect(g); n.start(t);
  voices++;
  n.onended = () => { voices--; n.disconnect(); g.disconnect(); if (to !== buses[bus]) to.disconnect(); };
}

/** Render every sound once. Playing a clip takes three nodes; building it live took up to twenty, and a big fight could crash the tab. */
async function renderClips() {
  const Offline = window.OfflineAudioContext ?? window.webkitOfflineAudioContext, rate = ctx.sampleRate;
  for (const name in SOUNDS) {
    const off = new Offline(1, Math.ceil(rate * 2.6), rate);
    kit = off; SOUNDS[name](off.destination, 0); kit = ctx;
    const whole = await off.startRendering(), d = whole.getChannelData(0);
    let end = d.length; while (end > 400 && Math.abs(d[end - 1]) < 0.0006) end--;
    const clip = ctx.createBuffer(1, end, rate); clip.copyToChannel(d.subarray(0, end), 0);
    clips.set(name, clip);
  }
}

/** A calm looping tune for the lobby, written a bar at a time. */
const BARS = [[196, 247, 294, 370], [165, 196, 247, 330], [131, 196, 262, 330], [147, 220, 294, 370]], LEAD = [0, 2, 4, 2, 5, 4, 2, 0], SCALE = [392, 440, 494, 587, 659, 740];
export function music(on) {
  if (!on) { clearInterval(song); song = null; return; }
  if (song || !ctx) return;
  let bar = 0, next = ctx.currentTime + 0.1;
  song = setInterval(() => {
    if (ctx.state !== 'running' || next > ctx.currentTime + 0.6) return;
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    const g = buses.music, notes = BARS[bar % 4], beat = 0.36;
    tone(g, next, { f: notes[0] / 2, d: beat * 7.5, v: 0.3, type: 'triangle', rise: 0.02 });
    for (let i = 0; i < 8; i++) {
      tone(g, next, { f: notes[[0, 2, 1, 3, 2, 1, 3, 2][i]], d: 0.5, v: 0.1, type: 'triangle', wait: i * beat });
      if (i % 2 === 0) burst(g, next, { f: 90, f2: 50, d: 0.12, v: 0.7, wait: i * beat }); else burst(g, next, { f: 7000, d: 0.04, v: 0.07, type: 'highpass', wait: i * beat });
      if (bar % 8 > 3 && (i + bar) % 3 !== 1) tone(g, next, { f: SCALE[(LEAD[i] + bar) % 6], d: 0.42, v: 0.09, wait: i * beat, rise: 0.02 });
    }
    next += beat * 8; bar++;
  }, 150);
}

let motor = null;
/** The engine of what you drive. `share` is speed from 0 to 1, or null for off. */
export function engine(share, kind = 'car') {
  if (!ctx) return;
  if (share === null) { if (motor) { motor.g.gain.setTargetAtTime(0, ctx.currentTime, 0.08); const m = motor; setTimeout(() => { m.a.stop(); m.b.stop(); m.g.disconnect(); }, 400); motor = null; } return; }
  if (!motor) {
    const a = ctx.createOscillator(), b = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    a.type = 'sawtooth'; b.type = 'square'; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0;
    a.connect(f); b.connect(f); f.connect(g).connect(buses.effects); a.start(); b.start();
    motor = { a, b, f, g };
  }
  const base = { car: 58, truck: 40, boat: 50 }[kind] * (1 + share * 1.7), t = ctx.currentTime;
  motor.a.frequency.setTargetAtTime(base, t, 0.08); motor.b.frequency.setTargetAtTime(base * 0.502, t, 0.08); motor.f.frequency.setTargetAtTime(300 + share * 900, t, 0.1); motor.g.gain.setTargetAtTime(0.1 + share * 0.07, t, 0.1);
}
