// Loose gear that trails behind the body: braid, coat tails, satchel, lantern.
import { clamp } from '../../shared/sim/math.js';

const PARTS = {
  braid1: { stiff: 70, drag: 7, pull: 0.012, wind: 0.055, limit: 0.7 },
  braid2: { stiff: 48, drag: 5, pull: 0.014, wind: 0.05, limit: 0.7 },
  braid3: { stiff: 36, drag: 4, pull: 0.016, wind: 0.045, limit: 0.8 },
  lantern: { stiff: 80, drag: 4, pull: 0.022, wind: 0.025, limit: 0.8 },
  pack: { stiff: 160, drag: 12, pull: 0.005, wind: 0, limit: 0.15 },
  coatBackL: { stiff: 60, drag: 8, pull: 0.012, wind: 0.075, limit: 1.1 },
  coatBackR: { stiff: 56, drag: 8, pull: 0.012, wind: 0.075, limit: 1.1 },
  coatFrontL: { stiff: 60, drag: 9, pull: 0.01, wind: 0.02, limit: 1.3 },
  coatFrontR: { stiff: 56, drag: 9, pull: 0.01, wind: 0.02, limit: 1.3 },
};

export class Springs {
  constructor() {
    this.parts = Object.entries(PARTS).map(([name, rules]) => ({ name, rules, x: 0, z: 0, vx: 0, vz: 0 }));
    this.byName = Object.fromEntries(this.parts.map((p) => [p.name, p]));
  }

  /** `v` and `a` are velocity and acceleration in the character's own space. `tilt` keeps parts hanging down. */
  step(dt, v, a, tilt, time) {
    const steps = Math.max(1, Math.ceil(dt / 0.012)), h = dt / steps;
    const flutter = Math.sin(time * 13) * Math.min(1, Math.hypot(v.x, v.z) / 8);
    for (const p of this.parts) {
      const { stiff, drag, pull, wind, limit } = p.rules;
      const hang = p.name.startsWith('coat') || p.name === 'lantern' ? tilt : tilt * 0.4;
      const tx = clamp(v.z * wind + a.z * pull - hang + flutter * wind * 0.8 - Math.max(-v.y, 0) * wind * -0.4, -limit, limit);
      const tz = clamp(-(v.x * wind + a.x * pull), -limit, limit);
      for (let i = 0; i < steps; i++) {
        p.vx += ((tx - p.x) * stiff - p.vx * drag) * h; p.vz += ((tz - p.z) * stiff - p.vz * drag) * h;
        p.x += p.vx * h; p.z += p.vz * h;
      }
      p.x = clamp(p.x, -limit, limit); p.z = clamp(p.z, -limit, limit);
    }
  }
}
