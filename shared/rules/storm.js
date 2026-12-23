// The storm: one state that the map, the wall of cloud, the timer and the damage all read.
import royale from '../../config/royale.json' with { type: 'json' };
import { lerp } from '../sim/math.js';

const { first, lootSeconds, phases } = royale.storm;

export class Storm {
  /** @param {() => number} random @param {(x: number, z: number) => boolean} land Is this a fair place for a final circle? */
  constructor(events, random, land = () => true) {
    this.events = events;
    /** Every circle is decided at the start from the match's seed. */
    this.plan = [];
    let at = { x: 0, z: 0, radius: first };
    for (const p of phases) {
      let next = null;
      for (let i = 0; i < 60 && !next; i++) {
        const a = random() * Math.PI * 2, room = p.move ? at.radius * 0.4 + p.move * random() : Math.max(0, at.radius - p.radius) * Math.sqrt(random()) * 0.85;
        const c = { x: at.x + Math.cos(a) * room, z: at.z + Math.sin(a) * room, radius: p.radius };
        if (land(c.x, c.z) || i === 59) next = c;
      }
      this.plan.push(next);
      at = next;
    }
    Object.assign(this, { x: 0, z: 0, radius: first, phase: 0, state: 'wait', clock: lootSeconds + phases[0].wait, from: { x: 0, z: 0, radius: first }, running: false });
  }

  get next() { return this.plan[Math.min(this.phase, this.plan.length - 1)]; }
  get damage() { return phases[Math.min(this.phase, phases.length - 1)].damage; }
  get done() { return this.phase >= phases.length; }

  start() { this.running = true; }

  step(dt) {
    if (!this.running || this.done) return;
    this.clock -= dt;
    const p = phases[this.phase];
    if (this.state === 'shrink') {
      const k = 1 - Math.max(0, this.clock) / p.shrink, n = this.next;
      this.x = lerp(this.from.x, n.x, k); this.z = lerp(this.from.z, n.z, k); this.radius = lerp(this.from.radius, n.radius, k);
    }
    if (this.clock > 0) return;
    if (this.state === 'wait') {
      this.state = 'shrink'; this.clock = p.shrink; this.from = { x: this.x, z: this.z, radius: this.radius };
      this.events.emit('stormMoving', { phase: this.phase + 1, seconds: p.shrink });
    } else {
      this.phase++;
      this.state = 'wait'; this.clock = phases[this.phase]?.wait ?? 0;
      this.events.emit('stormWaiting', { phase: this.phase, seconds: this.clock });
    }
  }

  /** Metres outside the safe circle; negative inside. */
  beyond(p) { return Math.hypot(p.x - this.x, p.z - this.z) - this.radius; }
}
