/** Runs `step` 60 times per second whatever the screen does, then `draw` once per frame. */
export class Loop {
  constructor(stepSeconds, step, draw) {
    Object.assign(this, { stepSeconds, step, draw, spare: 0, last: 0, paused: true, frameMs: 16, stepMs: 0 });
  }

  start() {
    const frame = (now) => {
      requestAnimationFrame(frame);
      const real = Math.min((now - this.last) / 1000, 0.25);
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
      this.draw(real, this.paused ? 1 : this.spare / this.stepSeconds);
    };
    requestAnimationFrame(frame);
  }
}
