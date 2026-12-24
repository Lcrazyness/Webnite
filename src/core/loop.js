/** Runs `step` 60 times per second whatever the screen does, then `draw` once per frame. */
export class Loop {
  constructor(stepSeconds, step, draw) {
    Object.assign(this, { stepSeconds, step, draw, spare: 0, last: 0, paused: true, frameMs: 16, stepMs: 0 });
  }

  /** Browsers stop drawing a hidden page. With `on`, a small helper keeps the steps coming, for matches other people are in. */
  unseen(on) {
    if (on === !!this.helper) return;
    if (!on) { this.helper.terminate(); this.helper = null; return; }
    try {
      const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 40)'], { type: 'text/javascript' }));
      this.helper = new Worker(url); URL.revokeObjectURL(url);
      this.helper.onmessage = () => { if (document.hidden) this.#advance(performance.now()); };
    } catch { this.helper = null; }
  }

  #advance(now) {
    const real = Math.max(0, Math.min((now - this.last) / 1000, 0.25));
    if (this.last) this.frameMs += (real * 1000 - this.frameMs) * 0.05;
    this.last = now;
    if (!this.paused) {
      this.spare += real;
      // After a long stall, drop time rather than spiral.
      for (let i = 0; i < 6 && this.spare >= this.stepSeconds; i++) {
        const t = performance.now();
        this.step(this.stepSeconds);
        this.stepMs += (performance.now() - t - this.stepMs) * 0.05;
        this.spare -= this.stepSeconds;
      }
      if (this.spare > this.stepSeconds) this.spare %= this.stepSeconds;
    }
    return real;
  }

  start() {
    const frame = (now) => {
      requestAnimationFrame(frame);
      const real = this.#advance(now);
      this.draw(real, this.paused ? 1 : this.spare / this.stepSeconds);
    };
    requestAnimationFrame(frame);
  }
}
