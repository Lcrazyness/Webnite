// A player's capsule: collision, headroom and floor checks.
import { RAPIER } from '../world/physics.js';
import config from '../../config/movement.json' with { type: 'json' };

const { radius, skin } = config.body;
const DOWN = { x: 0, y: -1, z: 0 }, FLAT = { x: 0, y: 0, z: 0, w: 1 };
const MIN_FLOOR = Math.cos((config.ground.maxSlopeDegrees * Math.PI) / 180);
const FIXED = RAPIER.QueryFilterFlags.ONLY_FIXED;
const capsules = new Map();

const solid = new Map();
const solidCapsule = (height) => {
  if (!solid.has(height)) solid.set(height, new RAPIER.Capsule(height / 2 - radius, radius));
  return solid.get(height);
};

/** Query capsule for a height, slightly thinner than the real one so touching is not overlapping. */
function capsule(height) {
  if (!capsules.has(height)) capsules.set(height, new RAPIER.Capsule(height / 2 - radius, radius - 0.03));
  return capsules.get(height);
}

export class Body {
  constructor(world, position) {
    this.world = world;
    this.height = config.body.standHeight;
    this.shape = solidCapsule(this.height);
    this.rigid = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(position.x, position.y + this.height / 2, position.z));
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(this.height / 2 - radius, radius), this.rigid);
    this.origin = { x: 0, y: 0, z: 0 };
    this.along = { x: 0, y: 0, z: 0 };
    this.ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, DOWN);
  }

  /** Change height, keeping the feet where they are. */
  resize(position, height) {
    if (height === this.height) return;
    this.height = height;
    this.shape = solidCapsule(height);
    this.collider.setHalfHeight(height / 2 - radius);
    this.place(position);
  }

  place(p) {
    const at = { x: p.x, y: p.y + this.height / 2, z: p.z };
    this.rigid.setTranslation(at, true);
    this.collider.setTranslation(at);
  }

  #cast(p, dx, dy, dz, distance) {
    const { origin, along } = this;
    origin.x = p.x; origin.y = p.y + this.height / 2; origin.z = p.z;
    along.x = dx; along.y = dy; along.z = dz;
    return this.world.castShape(origin, FLAT, along, this.shape, skin, distance, false, undefined, undefined, this.collider);
  }

  /** Move `p`, sliding along whatever it meets. `flat` treats every surface as a vertical wall. */
  #sweep(p, dx, dy, dz, flat) {
    let previous = null, touched = null;
    for (let i = 0; i < 4; i++) {
      const length = Math.hypot(dx, dy, dz);
      if (length < 1e-6) break;
      const hit = this.#cast(p, dx / length, dy / length, dz / length, length);
      if (!hit) { p.x += dx; p.y += dy; p.z += dz; break; }
      const t = Math.max(hit.time_of_impact - 1e-4, 0) / length;
      p.x += dx * t; p.y += dy * t; p.z += dz * t;
      dx *= 1 - t; dy *= 1 - t; dz *= 1 - t;
      let { x, y, z } = hit.normal1;
      if (y > 0.05 && (!touched || y > touched.normal1.y)) touched = hit;
      if (flat) {
        const l = Math.hypot(x, z);
        if (l < 0.05) break;
        x /= l; z /= l; y = 0;
      }
      const into = dx * x + dy * y + dz * z;
      if (into < 0) { dx -= x * into; dy -= y * into; dz -= z * into; }
      if (previous && dx * previous.x + dy * previous.y + dz * previous.z < -1e-6) {
        if (flat) break;
        // Two surfaces at once: only the crease between them is open.
        const cx = previous.y * z - previous.z * y, cy = previous.z * x - previous.x * z, cz = previous.x * y - previous.y * x;
        const l = cx * cx + cy * cy + cz * cz;
        if (l < 1e-6) break;
        const k = (dx * cx + dy * cy + dz * cz) / l;
        dx = cx * k; dy = cy * k; dz = cz * k;
      }
      previous = { x, y, z };
    }
    return touched;
  }

  /** Can we stand on this contact? Edges report slanted normals, so feel for the surface beside them. */
  #walkable(hit) {
    const n = hit.normal1, at = hit.witness1;
    if (n.y >= MIN_FLOOR) return true;
    const l = Math.hypot(n.x, n.z);
    if (n.y < 0.02 || l < 1e-4) return false;
    const top = this.floor(at.x - (n.x / l) * 0.03, at.y + 0.08, at.z - (n.z / l) * 0.03, 0.16);
    return !!top && top.timeOfImpact > 0 && top.normal.y >= MIN_FLOOR;
  }

  /**
   * Walk across the floor: lift by a step, move, then settle back down. Steps, curbs and
   * walkable slopes cost no speed. Returns false when there is no floor left to stand on.
   */
  walk(position, dx, dz) {
    const start = { ...position };
    const lifted = this.#tryWalk(start, dx, dz, config.ground.stepHeight + 0.01);
    const reach = (p) => (p ? (p.x - start.x) * dx + (p.z - start.z) * dz : -1);
    const want = dx * dx + dz * dz;
    let best = lifted;
    // A low beam can block the lifted path while the floor-level one is clear.
    if (reach(lifted) < want * 0.95) {
      const level = this.#tryWalk(start, dx, dz, 0.006);
      if (reach(level) > reach(lifted) + 1e-6) best = level;
    }
    if (best) Object.assign(position, { x: best.x, y: best.y, z: best.z });
    this.place(position);
    return !best || best.grounded;
  }

  #tryWalk(start, dx, dz, lift) {
    const p = { ...start, grounded: true };
    if (lift > 0) {
      const roof = this.#cast(p, 0, 1, 0, lift);
      if (roof) lift = Math.max(roof.time_of_impact - 1e-3, 0);
      p.y += lift;
    }
    this.#sweep(p, dx, 0, dz, true);
    const floor = this.#cast(p, 0, -1, 0, lift + config.ground.snapDistance);
    if (!floor) { p.y -= lift; p.grounded = false; return p; }
    if (!this.#walkable(floor)) return null;
    p.y -= floor.time_of_impact;
    return p;
  }

  /**
   * Move through the air. Reports the real movement and whether we came down on a floor.
   * @returns {{grounded: boolean, x: number, y: number, z: number}}
   */
  fly(position, dx, dy, dz) {
    const { x, y, z } = position;
    const touched = this.#sweep(position, dx, dy, dz, false);
    this.place(position);
    return { grounded: dy <= 0 && !!touched && this.#walkable(touched), x: position.x - x, y: position.y - y, z: position.z - z };
  }

  /** Is there room for a capsule of this height with its feet here? */
  fits(position, height) {
    const at = { x: position.x, y: position.y + height / 2 + 0.04, z: position.z };
    return !this.world.intersectionWithShape(at, FLAT, capsule(height), FIXED);
  }

  /** First solid surface along a ray, or null. */
  cast(origin, direction, distance) {
    this.ray.origin = origin;
    this.ray.dir = direction;
    return this.world.castRayAndGetNormal(this.ray, distance, true, FIXED);
  }

  /** Floor under a point: distance down and surface normal. */
  floor(x, y, z, distance) {
    return this.cast({ x, y, z }, DOWN, distance);
  }

  dispose() {
    this.world.removeRigidBody(this.rigid);
  }
}
