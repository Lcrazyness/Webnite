// Cars, trucks and boats: one set of driving rules, with every difference in config/vehicles.json.
import config from '../../config/vehicles.json' with { type: 'json' };
import { angleTo, approach, clamp } from '../sim/math.js';
import { RAPIER } from '../world/physics.js';

const FIXED = RAPIER.QueryFilterFlags.ONLY_FIXED, IDLE = { moveX: 0, moveZ: 0, jump: false }, FLAT = { x: 0, y: 0, z: 0, w: 1 };
export const KINDS = config;

export class Vehicles {
  constructor(match) {
    this.match = match; this.all = [];
    this.down = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    for (const kind in config) for (let i = 0; i < config[kind].count; i++) this.#spawn(kind);
  }

  /** Cars wait beside roads, boats just off the beach, all well apart. */
  #spawn(kind) {
    const { match: { island: { terrain }, nav, random }, all } = this, rules = config[kind], wide = rules.half[0] + 0.7;
    for (let i = 0; i < 400; i++) {
      let x = (random() - 0.5) * 560, z = (random() - 0.5) * 560;
      if (rules.water) { const a = random() * Math.PI * 2; let r = 170; while (r < 310 && terrain.at(Math.sin(a) * r, Math.cos(a) * r) > -1.3) r += 2; x = Math.sin(a) * (r + 5); z = Math.cos(a) * (r + 5); if (terrain.at(x, z) > -1.2 || z < -300) continue; } else if (terrain.road(x, z) < 0.3 || terrain.slope(x, z) > 0.25 || ![[0, 0], [2, 0], [-2, 0], [0, 2.5], [0, -2.5]].every(([a, b]) => nav.open(x + a, z + b))) continue;
      if (all.some((v) => Math.hypot(v.x - x, v.z - z) < 40)) continue;
      if (!this.#clear(x, z, rules.half[2] + 0.6)) continue;
      // Face a way that has room to pull off.
      for (let n = 0, yaw = random() * Math.PI * 2; n < 12; n++, yaw += Math.PI / 6) if ([3, 6, 9, 12].every((d) => { const ax = x + Math.sin(yaw) * d, az = z + Math.cos(yaw) * d, y = terrain.at(ax, az); return this.#clear(ax, az, wide) && (rules.water ? y < -0.8 : y > 0 && terrain.slope(ax, az) < 0.35); })) return this.add(kind, x, z, yaw);
    }
  }

  /** No solid scenery standing within `r` of this spot. */
  #clear(x, z, r) {
    const { terrain, parts } = this.match.island, y = Math.max(0, terrain.at(x, z));
    this.solid ??= parts.filter((p) => p.solid);
    return !this.solid.some(({ at, size, yaw, pitch }) => {
      const dx = x - at[0], dz = z - at[2], reach = r + Math.hypot(size[0], size[1], size[2]) / 2;
      if (dx * dx + dz * dz > reach * reach) return false;
      const tall = (Math.abs(pitch) > 0.1 ? Math.hypot(size[1], size[2]) : size[1]) / 2;
      if (at[1] - tall > y + 2.2 || at[1] + tall < y + 0.25) return false;
      const s = Math.sin(yaw), c = Math.cos(yaw), lx = Math.abs(c * dx - s * dz) - size[0] / 2, lz = Math.abs(s * dx + c * dz) - size[2] / 2;
      return Math.hypot(Math.max(0, lx), Math.max(0, lz)) < r;
    });
  }

  add(kind, x, z, yaw) {
    const { sim: { world }, owners, island: { terrain } } = this.match, rules = config[kind], [w, h, d] = rules.half, y = rules.water ? 0 : terrain.at(x, z);
    const v = { vehicle: true, id: `v${this.all.length}`, kind, rules, mat: 'metal', x, y, z, yaw, pitch: 0, roll: 0, speed: 0, fall: 0, hp: rules.health, most: rules.health, riders: [], broken: false };
    v.rigid = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    v.collider = world.createCollider(RAPIER.ColliderDesc.cuboid(w, h, d).setTranslation(0, h + 0.25, 0), v.rigid);
    v.probe = new RAPIER.Cuboid(w, h * 0.6, d);
    owners.set(v.collider.handle, v);
    this.all.push(v);
    this.#place(v);
    return v;
  }

  get(p) { return p.vehicle ?? null; }

  enter(p, v) {
    if (v.broken || v.riders.length >= v.rules.seats.length || v.riders.some((o) => o.team !== p.team)) return false;
    this.#sit(p, v);
    // Bot teammates close by hop in when a person drives.
    if (!p.brain) for (const o of this.match.living) if (o.brain && o.team === p.team && !o.knocked && !o.aboard && !o.vehicle && v.riders.length < v.rules.seats.length && Math.hypot(o.position.x - v.x, o.position.z - v.z) < 14) this.#sit(o, v);
    this.match.events.emit('vehicleEntered', { player: p, vehicle: v });
    return true;
  }
  #sit(p, v) { this.match.stopUsing(p); p.vehicle = v; p.state = 'ride'; p.climb = null; p.crouched = p.aiming = p.sprinting = false; p.emote = null; v.riders.push(p); this.#seat(v); }

  leave(p, throwUp = 0) {
    const v = p.vehicle;
    if (!v) return;
    const driver = v.riders[0] === p;
    v.riders.splice(v.riders.indexOf(p), 1); p.vehicle = null;
    if (p.alive && !p.knocked) {
      const { terrain } = this.match.island, side = v.riders.length % 2 ? -1 : 1, w = v.rules.half[0] + 0.7, spots = [[w * side, 0], [-w * side, 0], [0, v.rules.half[2] + 0.7], [0, -v.rules.half[2] - 0.7]], s = Math.sin(v.yaw), c = Math.cos(v.yaw);
      const at = spots.map(([a, b]) => ({ x: v.x + c * a + s * b, z: v.z - s * a + c * b })).find((q) => !this.#blocked(v, q)) ?? { x: v.x, z: v.z };
      p.teleport([at.x, Math.max(v.rules.water ? -0.6 : terrain.at(at.x, at.z), v.y) + 0.25 + throwUp, at.z], v.yaw);
      p.velocity.x = s * v.speed * 0.4; p.velocity.z = c * v.speed * 0.4; p.velocity.y = throwUp * 5;
    }
    if (driver && !p.brain) for (const o of [...v.riders]) this.leave(o);
    this.match.events.emit('vehicleLeft', { player: p, vehicle: v });
  }
  #blocked(v, q) { return !!this.match.sim.world.castShape({ x: v.x, y: v.y + 1.3, z: v.z }, FLAT, { x: q.x - v.x, y: 0, z: q.z - v.z }, (this.ball ??= new RAPIER.Ball(0.35)), 0, 1, true, FIXED); }

  hurt(v, amount, by) {
    if (v.broken) return;
    v.hp -= amount; v.lastBy = by ?? v.lastBy;
    this.match.events.emit('thingHurt', { thing: v, by });
    if (v.hp > 0) return;
    v.broken = true; v.hp = 0;
    for (const p of [...v.riders]) this.leave(p, 1);
    const { sim: { world }, owners } = this.match;
    owners.delete(v.collider.handle); world.removeRigidBody(v.rigid);
    this.match.events.emit('vehicleBroke', { vehicle: v });
    if (v.lastBy) this.match.explode(v.x, v.y + 0.6, v.z, 4, 55, 120, v.lastBy);
  }

  /** @param {(p: object) => object} commandOf the driver's command this step */
  step(dt, commandOf) {
    for (const v of this.all) {
      if (v.broken) continue;
      const driver = v.riders[0], cmd = driver ? commandOf(driver) : IDLE;
      if (!driver && Math.abs(v.speed) < 0.05 && v.still) continue;
      this.#drive(v, cmd, dt);
      this.#place(v);
      this.#seat(v);
      v.still = !driver && !v.fall;
    }
  }

  #drive(v, cmd, dt) {
    const { rules } = v, { terrain } = this.match.island, gas = cmd.moveZ, want = gas > 0 ? rules.top * gas : rules.back * gas, slowing = Math.sign(want) !== Math.sign(v.speed) && Math.abs(v.speed) > 0.3;
    v.speed = approach(v.speed, cmd.jump ? 0 : want, (cmd.jump || slowing ? rules.brake : gas ? rules.speedUp : rules.brake * 0.28) * dt);
    v.yaw -= cmd.moveX * rules.turn * clamp(v.speed / 7, -1, 1) * (1 - 0.35 * Math.min(1, Math.abs(v.speed) / rules.top)) * dt;
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw), step = v.speed * dt;
    let nx = v.x + s * step, nz = v.z + c * step;
    if (Math.abs(step) > 1e-4) {
      const sign = Math.sign(step), [, , d] = rules.half, fx = nx + s * d * sign, fz = nz + c * d * sign, land = terrain.at(fx, fz), rise = (land - terrain.at(v.x, v.z)) / d;
      const stopped = rules.water ? land > -0.55 : land < -0.55 || rise > 1.1;
      if (Math.hypot(nx, nz) > 345) { nx = v.x; nz = v.z; v.speed = 0; } else if (stopped) { nx = v.x; nz = v.z; v.speed *= -0.2; } else if (this.#hit(v, s * sign, c * sign, Math.abs(step) + 0.05)) { nx = v.x; nz = v.z; }
    }
    v.x = nx; v.z = nz;
    if (rules.water) { v.y = Math.sin(this.match.time * 1.7 + v.x) * 0.05; v.pitch = -clamp(v.speed / rules.top, 0, 1) * 0.1; v.roll = cmd.moveX * clamp(v.speed / rules.top, -1, 1) * 0.12; return; }
    // Wheels feel for the ground, roads, floors and ramps under each corner.
    const [w, , d] = rules.half, feel = (a, b) => { const x = v.x + c * a + s * b, z = v.z - s * a + c * b; this.down.origin = { x, y: v.y + 1.2, z }; const hit = this.match.sim.world.castRay(this.down, 6, true, FIXED); return Math.max(hit ? v.y + 1.2 - hit.timeOfImpact : v.y - 4.8, terrain.at(x, z)); };
    const front = Math.max(feel(w * 0.7, d * 0.75), feel(-w * 0.7, d * 0.75)), back = Math.max(feel(w * 0.7, -d * 0.75), feel(-w * 0.7, -d * 0.75)), left = feel(w * 0.8, 0), right = feel(-w * 0.8, 0), floor = (front + back) / 2;
    if (v.y > floor + 0.12) { v.fall += 20 * dt; v.y = Math.max(floor, v.y - v.fall * dt); } else { v.fall = 0; v.y += (floor - v.y) * Math.min(1, 16 * dt); }
    const k = Math.min(1, 9 * dt);
    v.pitch += (clamp(-Math.atan2(front - back, d * 1.5), -0.8, 0.8) - v.pitch) * k; v.roll += (clamp(Math.atan2(left - right, w * 1.6), -0.6, 0.6) - v.roll) * k;
  }

  /** Something ahead: run people over, smash light things, stop at solid ones. */
  #hit(v, dx, dz, reach) {
    const { match } = this, { world } = match.sim, at = { x: v.x, y: v.y + v.rules.half[1] + 0.6, z: v.z }, turn = { x: 0, y: Math.sin(v.yaw / 2), z: 0, w: Math.cos(v.yaw / 2) }, hard = Math.abs(v.speed);
    for (let i = 0; i < 4; i++) {
      const hit = world.castShape(at, turn, { x: dx, y: 0, z: dz }, v.probe, 0, reach, true, undefined, undefined, undefined, v.rigid, (o) => o.shape.type !== RAPIER.ShapeType.HeightField && !v.riders.some((p) => p.body.collider.handle === o.handle) && !(this.passed?.has(o.handle)));
      if (!hit) { this.passed = null; return false; }
      const { handle } = hit.collider, person = match.sim.find(handle), thing = match.owners.get(handle), by = v.riders[0] ?? v.lastBy;
      (this.passed ??= new Set()).add(handle);
      if (person) { if (hard > 5 && person.team !== by?.team && !(person.rammed > match.time)) { person.rammed = match.time + 0.8; person.hurt(hard * 3.2, { from: by, how: 'vehicle' }); person.velocity.x = dx * hard * 0.8; person.velocity.z = dz * hard * 0.8; person.velocity.y = 4; if (person.state === 'ground') person.state = 'air'; } continue; }
      if (thing?.vehicle) { if (hard > 4) { this.hurt(thing, hard * 6, by); thing.speed = v.speed * 0.3; thing.still = false; } } else if (thing && hard > 5) { match.hurtThing(thing, hard * 24, by); if (thing.broken || thing.gone) { v.speed *= 0.82; this.hurt(v, hard * 0.8, null); if (v.broken) return true; continue; } }
      if (hard > 6) { this.hurt(v, hard * 2.2, null); match.events.emit('crashed', { vehicle: v, hard }); }
      v.speed *= -0.22; this.passed = null;
      return true;
    }
    this.passed = null;
    return false;
  }

  #place(v) {
    if (v.broken) return;
    const { x, y, z, w } = turned(v);
    v.rigid.setTranslation({ x: v.x, y: v.y, z: v.z }, true); v.rigid.setRotation({ x, y, z, w }, true);
  }

  /** Keep everyone on board in their seat. */
  #seat(v) {
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw);
    v.riders.forEach((p, i) => {
      const [a, h, b] = v.rules.seats[i], q = p.position;
      q.x = v.x + c * a + s * b; q.y = v.y + h - Math.sin(v.pitch) * b - 0.28; q.z = v.z - s * a + c * b;
      p.velocity.x = s * v.speed; p.velocity.z = c * v.speed; p.velocity.y = 0;
      p.yaw += angleTo(p.yaw, v.yaw); p.peakY = p.takeoffY = q.y; p.body.place(q);
    });
  }
}

/** Yaw, then pitch, then roll, as a quaternion. */
function turned({ yaw, pitch, roll }) {
  const a = Math.sin(pitch / 2), A = Math.cos(pitch / 2), b = Math.sin(yaw / 2), B = Math.cos(yaw / 2), g = Math.sin(roll / 2), G = Math.cos(roll / 2);
  return { x: a * B * G + A * b * g, y: A * b * G - a * B * g, z: A * B * g - a * b * G, w: A * B * G + a * b * g };
}
