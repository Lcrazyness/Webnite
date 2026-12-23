// What a bot knows: only what it could see or hear, and only after a human-like delay.
import config from '../../config/movement.json' with { type: 'json' };
import { angleTo } from '../sim/math.js';
import { eyeHeight } from '../rules/weapon.js';

const STEPS = config.stepsPerSecond, HISTORY = 64;
const VIEW = (65 * Math.PI) / 180;

export class Senses {
  constructor(player, foe, ability) {
    Object.assign(this, { player, foe, ability });
    this.history = Array.from({ length: HISTORY }, () => ({ x: 0, y: 0, z: 0, vx: 0, vz: 0, height: 1.75 }));
    this.reset();
  }

  reset() {
    this.tick = 0;
    this.seenFor = 0; // Unbroken time in view
    this.inView = this.aware = false;
    /** @type {null | {x: number, y: number, z: number, vx: number, vz: number, height: number}} */
    this.known = null;
    this.age = Infinity;
  }

  /** Is there a clear line between two points? */
  clear(a, b) {
    const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, l = Math.hypot(x, y, z);
    return l < 0.01 || !this.player.body.cast(a, { x: x / l, y: y / l, z: z / l }, l);
  }

  /** A shot or a hit gives away roughly where it came from. */
  hear(at, blur, random) {
    if (this.aware) return;
    this.known = { x: at.x + (random() - 0.5) * blur, y: at.y, z: at.z + (random() - 0.5) * blur, vx: 0, vz: 0, height: 1.75 };
    this.age = 0;
  }

  update(dt, viewYaw) {
    const { player, foe, ability } = this, p = player.position, f = foe.position, now = this.history[this.tick % HISTORY];
    Object.assign(now, { x: f.x, y: f.y, z: f.z, vx: foe.velocity.x, vz: foe.velocity.z, height: foe.body.height });
    const eye = { x: p.x, y: p.y + eyeHeight(player), z: p.z };
    const close = Math.hypot(f.x - p.x, f.z - p.z) < 3;
    const ahead = this.aware || close || Math.abs(angleTo(viewYaw, Math.atan2(f.x - p.x, f.z - p.z))) < VIEW;
    this.inView = foe.alive && ahead && (this.clear(eye, { x: f.x, y: f.y + foe.body.height - 0.15, z: f.z }) || this.clear(eye, { x: f.x, y: f.y + 0.6, z: f.z }));
    // Someone recently in view is picked up again much faster.
    this.seenFor = this.inView ? this.seenFor + dt * (this.age < 1.2 ? 2 : 1) : 0;
    this.aware = this.inView && this.seenFor >= ability.reactionSeconds;
    if (this.aware) {
      const late = Math.min(this.tick, Math.round(ability.reactionSeconds * 0.4 * STEPS), HISTORY - 1);
      const was = this.history[(this.tick - late) % HISTORY], lead = (late / STEPS) * ability.leadShare;
      this.known = { ...was, x: was.x + was.vx * lead, z: was.z + was.vz * lead };
      this.age = 0;
    } else this.age += dt;
    if (this.age > ability.memorySeconds) this.known = null;
    this.tick++;
  }
}
