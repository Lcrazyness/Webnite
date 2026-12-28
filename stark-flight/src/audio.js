// Synthesized sound effects via Web Audio — no copyrighted audio.
export class SoundEngine {
  constructor() {
    this.ctx = null; this.master = null; this.volume = 0.8;
    this.thrusterGain = null; this.flameGain = null; this.humOsc = null; this.humGain = null;
    this.windGain = null;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);
    this._loops();
  }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }
  _noiseBuffer() {
    if (this._nb) return this._nb;
    const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._nb = buf; return buf;
  }
  _loopNoise(freq, type = 'bandpass', q = 0.7) {
    const src = this.ctx.createBufferSource(); src.buffer = this._noiseBuffer(); src.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(this.master); src.start();
    return { src, f, g };
  }
  _loops() {
    const t = this._loopNoise(700, 'bandpass', 0.5); this.thruster = t;
    const fl = this._loopNoise(1800, 'bandpass', 0.4); this.flame = fl;
    const w = this._loopNoise(320, 'lowpass', 0.3); this.windGain = w.g; w.g.gain.value = 0.012;
    // arc reactor hum
    const o = this.ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 58;
    const o2 = this.ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 116;
    const g = this.ctx.createGain(); g.gain.value = 0;
    const g2 = this.ctx.createGain(); g2.gain.value = 0.35;
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(this.master);
    o.start(); o2.start(); this.humGain = g;
  }
  setThruster(level) { if (this.thruster) this.thruster.g.gain.setTargetAtTime(Math.min(0.5, level * 0.55), this.ctx.currentTime, 0.08); }
  setFlame(on) { if (this.flame) this.flame.g.gain.setTargetAtTime(on ? 0.34 : 0, this.ctx.currentTime, 0.05); }
  setHum(on, level = 0.05) { if (this.humGain) this.humGain.gain.setTargetAtTime(on ? level : 0, this.ctx.currentTime, 0.2); }
  setWind(level) { if (this.windGain) this.windGain.gain.setTargetAtTime(0.01 + Math.min(0.12, level * 0.12), this.ctx.currentTime, 0.3); }
  _tone(freqA, freqB, dur, type = 'sine', vol = 0.2, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freqA, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, freqB), t0 + dur);
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  _noiseBurst(dur, freq, vol, type = 'lowpass') {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    const s = this.ctx.createBufferSource(); s.buffer = this._noiseBuffer();
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t0); s.stop(t0 + dur);
  }
  click() { this._tone(1400, 900, 0.07, 'square', 0.06); }
  open() { this._tone(500, 1100, 0.16, 'sine', 0.12); this._tone(1000, 1600, 0.14, 'sine', 0.07, 0.06); }
  repulsor() { this._tone(900, 180, 0.18, 'sawtooth', 0.16); this._noiseBurst(0.12, 2600, 0.1, 'bandpass'); }
  chestPulse() { this._tone(500, 70, 0.45, 'sawtooth', 0.28); this._noiseBurst(0.4, 900, 0.2); }
  missile() { this._noiseBurst(0.7, 1200, 0.22, 'bandpass'); this._tone(300, 900, 0.5, 'sawtooth', 0.08); }
  gunshot() { this._noiseBurst(0.09, 2400, 0.14, 'bandpass'); this._tone(220, 80, 0.08, 'square', 0.07); }
  explosion(big = false) {
    this._noiseBurst(big ? 1.6 : 0.8, big ? 300 : 500, big ? 0.6 : 0.4);
    this._tone(big ? 90 : 140, 30, big ? 1.2 : 0.6, 'sine', 0.5);
    if (big) setTimeout(() => this._noiseBurst(0.9, 200, 0.3), 180);
  }
  hit() { this._tone(300, 140, 0.09, 'square', 0.1); }
  clank() { this._tone(1800, 900, 0.12, 'triangle', 0.12); this._noiseBurst(0.08, 3400, 0.08, 'highpass'); }
  weld() { this._noiseBurst(0.16, 4200, 0.14, 'highpass'); this._tone(2400, 1200, 0.1, 'square', 0.04); }
  powerUp() { [220, 330, 440, 660, 880].forEach((f, i) => this._tone(f, f, 0.35, 'sine', 0.1, i * 0.09)); }
  alarm() { this._tone(760, 760, 0.14, 'square', 0.08); this._tone(760, 760, 0.14, 'square', 0.08, 0.2); }
  warning() { this._tone(520, 520, 0.12, 'square', 0.07); this._tone(520, 520, 0.12, 'square', 0.07, 0.16); }
  melee() { this._noiseBurst(0.15, 700, 0.2); this._tone(160, 60, 0.18, 'sine', 0.25); }
  rocketLaunch() { this._noiseBurst(1.2, 600, 0.35); this._tone(120, 400, 1.0, 'sawtooth', 0.1); }
  success() { [523, 659, 784, 1046].forEach((f, i) => this._tone(f, f, 0.4, 'triangle', 0.1, i * 0.11)); }
  fail() { [330, 262, 196].forEach((f, i) => this._tone(f, f * 0.9, 0.35, 'triangle', 0.1, i * 0.13)); }
}
export const sound = new SoundEngine();
