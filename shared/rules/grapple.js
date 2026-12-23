// The grapple: fire a hook, hang from it, swing, and leap off.
import config from '../../config/movement.json' with { type: 'json' };
import { clamp } from '../sim/math.js';
import { holdsHook, RAPIER } from '../world/physics.js';

const rules = config.grapple;
const { gravity } = config.air;
const FIXED = RAPIER.QueryFilterFlags.ONLY_FIXED;

export class Grapple {
  constructor(world) {
    this.world = world;
    this.ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });
    this.hook = { x: 0, y: 0, z: 0 };
    this.anchor = { x: 0, y: 0, z: 0 };
    this.along = { x: 0, y: 0, z: 0 };
    this.cooldown = 0;
    this.held = false;
    this.reset();
  }

  reset() {
    /** @type {'idle'|'fly'|'hold'} */
    this.phase = 'idle';
    this.cooldown = this.travelled = this.reach = this.length = this.shortest = this.blocked = this.time = 0;
    this.catches = false;
  }

  get ready() { return this.phase === 'idle' && this.cooldown <= 0; }

  cool(dt) { this.cooldown = Math.max(0, this.cooldown - dt); }

  /** Let go without ceremony, for example because a climb started. */
  drop() { this.phase = 'idle'; }

  #cast(from, dir, distance) {
    this.ray.origin = from;
    this.ray.dir = dir;
    return this.world.castRay(this.ray, distance, true, FIXED);
  }

  /**
   * What a shot toward `aimAt` would meet.
   * @returns {{dir: object, distance: number, catches: boolean}} */
  sight(player, aimAt) {
    const from = chest(player);
    let dir;
    if (aimAt) {
      dir = { x: aimAt.x - from.x, y: aimAt.y - from.y, z: aimAt.z - from.z };
      const l = Math.hypot(dir.x, dir.y, dir.z) || 1;
      dir.x /= l; dir.y /= l; dir.z /= l;
    } else {
      const c = Math.cos(player.pitch);
      dir = { x: Math.sin(player.lookYaw) * c, y: Math.sin(player.pitch), z: Math.cos(player.lookYaw) * c };
    }
    const hit = this.#cast(from, dir, rules.range);
    let distance = hit ? hit.timeOfImpact : rules.range, catches = !!hit && holdsHook(this.world, hit.collider);
    // A hook fired from the air stops at the water.
    const { height } = player.water;
    if (from.y > height && dir.y < 0 && from.y + dir.y * distance < height) { distance = (height - from.y) / dir.y; catches = false; }
    return { dir, distance, catches };
  }

  step(player, cmd, dt) {
    this.cool(dt);
    const pressed = cmd.grapple && !this.held;
    this.held = cmd.grapple;
    if (this.phase === 'hold') {
      if (pressed) this.release(player, false);
      return;
    }
    if (pressed && this.ready) {
      const { dir, distance, catches } = this.sight(player, cmd.aimAt);
      this.along = dir; this.reach = distance; this.catches = catches;
      this.travelled = 0;
      this.phase = 'fly';
      this.cooldown = rules.cooldownSeconds;
      Object.assign(this.hook, chest(player));
      const h = this.hook;
      Object.assign(this.anchor, { x: h.x + dir.x * distance, y: h.y + dir.y * distance, z: h.z + dir.z * distance });
      player.events.emit('grappleFired', { player });
    }
    if (this.phase !== 'fly') return;
    this.travelled = Math.min(this.travelled + rules.hookSpeed * dt, this.reach);
    const back = this.reach - this.travelled, { hook, anchor, along } = this;
    hook.x = anchor.x - along.x * back; hook.y = anchor.y - along.y * back; hook.z = anchor.z - along.z * back;
    if (back > 0) return;
    if (this.catches) this.#attach(player);
    else {
      this.phase = 'idle';
      this.cooldown = rules.missCooldownSeconds;
      player.events.emit('grappleMissed', { player });
    }
  }

  #attach(player) {
    const c = chest(player), a = this.anchor;
    this.phase = 'hold';
    this.length = Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z);
    this.shortest = Math.max(rules.minLength, this.length * rules.reelShare);
    this.blocked = this.time = 0;
    // A small hop gets the feet clear of the floor or the water.
    if (player.state !== 'air') player.velocity.y = Math.max(player.velocity.y, rules.hopSpeed);
    player.state = 'swing';
    player.crouched = player.sprinting = false;
    if (player.body.fits(player.position, config.body.standHeight)) player.body.resize(player.position, config.body.standHeight);
    player.events.emit('grappleCaught', { player });
  }

  /** @param {boolean} leap Jumping off adds height and speed; letting go does not. */
  release(player, leap, reason = 'released') {
    const v = player.velocity;
    this.phase = 'idle';
    player.state = 'air';
    player.jumped = true;
    player.peakY = player.takeoffY = player.position.y;
    if (leap) {
      const flat = Math.hypot(v.x, v.z);
      v.y = Math.max(v.y, 0) * 0.6 + rules.releaseUp;
      if (flat > 1) { v.x += (v.x / flat) * rules.releaseForward; v.z += (v.z / flat) * rules.releaseForward; }
    }
    player.events.emit('grappleReleased', { player, leap, reason });
  }

  /** One step of hanging on the rope. */
  swing(player, wx, wz, amount, dt) {
    const v = player.velocity, p = player.position, a = this.anchor;
    this.time += dt;
    // Reel faster while the rope is long enough to dunk whoever hangs from it.
    const long = this.length > a.y - player.water.height - rules.chestHeight;
    this.length = Math.max(this.shortest, this.length - rules.reelSpeed * (long ? 2 : 1) * dt);
    v.y -= gravity * dt;
    v.x += wx * amount * rules.steer * dt;
    v.z += wz * amount * rules.steer * dt;
    const keep = Math.exp(-rules.drag * dt);
    v.x *= keep; v.y *= keep; v.z *= keep;

    // Where the chest would go, pulled back onto the rope's reach.
    const c = chest(player);
    let x = c.x + v.x * dt - a.x, y = c.y + v.y * dt - a.y, z = c.z + v.z * dt - a.z;
    const far = Math.hypot(x, y, z);
    if (far > this.length) {
      const k = Math.max(this.length, far - 14 * dt) / far;
      x *= k; y *= k; z *= k;
      v.x = (x + a.x - c.x) / dt; v.y = (y + a.y - c.y) / dt; v.z = (z + a.z - c.z) / dt;
    }
    const fast = Math.hypot(v.x, v.y, v.z), cap = Math.min(1, rules.maxSpeed / (fast || 1));
    v.x *= cap; v.y *= cap; v.z *= cap;

    const moved = player.body.fly(p, v.x * dt, v.y * dt, v.z * dt);
    // Walls take only the speed that ran into them.
    if (Math.hypot(moved.x, moved.y, moved.z) < fast * cap * dt * 0.97) { v.x = moved.x / dt; v.y = moved.y / dt; v.z = moved.z / dt; }
    player.peakY = player.takeoffY = p.y;

    if (this.time > rules.graceSeconds) {
      // Brushing the floor or the water on the way in is fine; touching down past the hook, or on a slack rope, ends it.
      const ahead = (a.x - p.x) * v.x + (a.z - p.z) * v.z > 0.5;
      if (moved.grounded && (!ahead || far < this.length - 0.3)) { this.release(player, false, 'landed'); return; }
      if (player.depth > config.swim.enterDepth + (ahead ? 1.2 : 0)) { this.release(player, false, 'water'); return; }
    }
    // The rope snaps when scenery stays between the hand and the hook.
    const d = chest(player), l = Math.hypot(a.x - d.x, a.y - d.y, a.z - d.z);
    const hit = l > 1 && this.#cast(d, { x: (a.x - d.x) / l, y: (a.y - d.y) / l, z: (a.z - d.z) / l }, l - 0.5);
    this.blocked = hit ? this.blocked + dt : 0;
    if (this.blocked > rules.blockedSeconds) this.release(player, false, 'snapped');
  }

  /** How much of the cooldown is left, 1 to 0. */
  get waiting() { return clamp(this.cooldown / rules.cooldownSeconds, 0, 1); }
}

const chest = (player) => ({ x: player.position.x, y: player.position.y + Math.min(rules.chestHeight, player.body.height - 0.3), z: player.position.z });
