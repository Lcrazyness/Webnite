// Cars, trucks and boats: one set of driving rules, with every difference in config/vehicles.json.
import config from '../../config/vehicles.json' with { type: 'json' };
import { angleTo, approach, clamp } from '../sim/math.js';
import { HALF, SIZE } from '../world/island/terrain.js';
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
    for (let i = 0; i < 1200; i++) {
      let x = (random() - 0.5) * (SIZE - 180), z = (random() - 0.5) * (SIZE - 180);
      if (rules.water) { const a = random() * Math.PI * 2; let r = 640; while (r < HALF + 80 && terrain.at(Math.sin(a) * r, Math.cos(a) * r) > -1.3) r += 2; x = Math.sin(a) * (r + 5); z = Math.cos(a) * (r + 5); if (terrain.at(x, z) > -1.2 || z < -HALF + 80) continue; } else if (terrain.road(x, z) < 0.3 || terrain.slope(x, z) > 0.25 || ![[0, 0], [2, 0], [-2, 0], [0, 2.5], [0, -2.5]].every(([a, b]) => nav.open(x + a, z + b))) continue;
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
    const v = { vehicle: true, id: `v${this.all.length}`, kind, rules, mat: 'metal', home: x, steer: 0, x, y, z, yaw, pitch: 0, roll: 0, speed: 0, fall: 0, hp: rules.health, most: rules.health, riders: [], broken: false };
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
    v.far = null;
    if (p.vehicle) this.leave(p);
    this.#sit(p, v);
    // Bot teammates close by hop in when a person drives.
    if (!p.brain) for (const o of this.match.living) if (o.brain && o.team === p.team && !o.knocked && !o.aboard && !o.vehicle && v.riders.length < v.rules.seats.length && Math.hypot(o.position.x - v.x, o.position.z - v.z) < 14) this.#sit(o, v);
    this.match.events.emit('vehicleEntered', { player: p, vehicle: v });
    return true;
  }
  #sit(p, v) { this.match.stopUsing(p); p.vehicle = v; p.state = 'ride'; p.climb = null; p.crouched = p.aiming = p.sprinting = false; p.emote = null; v.riders.push(p); this.#seat(v); }

  leave(p, throwUp = 0, driver = null) {
    const v = p.vehicle, { match } = this;
    if (!v) return;
    if (driver === null) driver = v.riders[0] === p;
    if (match.asks && p === match.me) { p.leftAt = match.time; match.asks('leave', null); }
    v.riders.splice(v.riders.indexOf(p), 1); p.vehicle = null;
    if (p.alive && !p.knocked) {
      const { terrain } = this.match.island, side = v.riders.length % 2 ? -1 : 1, w = v.rules.half[0] + 0.7, spots = [[w * side, 0], [-w * side, 0], [0, v.rules.half[2] + 0.7], [0, -v.rules.half[2] - 0.7]], s = Math.sin(v.yaw), c = Math.cos(v.yaw);
      const at = spots.map(([a, b]) => ({ x: v.x + c * a + s * b, z: v.z - s * a + c * b })).find((q) => !this.#blocked(v, q)) ?? { x: v.x, z: v.z, up: 1.9 };
      p.teleport([at.x, Math.max(v.rules.water ? -0.6 : terrain.at(at.x, at.z), v.y) + 0.25 + (at.up ?? 0) + throwUp, at.z], v.yaw);
      p.velocity.x = s * v.speed * 0.4; p.velocity.z = c * v.speed * 0.4; p.velocity.y = throwUp * 5;
    }
    // When the driver gets out, nobody is left sitting in a vehicle with no one to drive it.
    if (driver) for (const o of [...v.riders]) this.leave(o, 0, false);
    this.match.events.emit('vehicleLeft', { player: p, vehicle: v });
  }
  #blocked(v, q) { return !!this.match.sim.world.castShape({ x: v.x, y: v.y + 1.3, z: v.z }, FLAT, { x: q.x - v.x, y: 0, z: q.z - v.z }, (this.ball ??= new RAPIER.Ball(0.35)), 0, 1, true, FIXED); }

  hurt(v, amount, by) {
    if (v.broken || this.match.mode.vehiclesInvincible) return;
    const { asks, me } = this.match;
    if (asks) { if (by !== me && v.riders[0] !== me) return; asks('thing', ['v', this.all.indexOf(v), amount, by === me ? 1 : 0]); v.hp = Math.max(1, v.hp - amount); this.match.events.emit('thingHurt', { thing: v, by }); return; }
    v.hp -= amount; v.lastBy = by ?? v.lastBy;
    this.match.events.emit('thingHurt', { thing: v, by });
    if (v.hp <= 0) this.wreck(v);
  }
  wreck(v) {
    if (v.broken) return;
    v.broken = true; v.hp = 0;
    for (const p of [...v.riders]) this.leave(p, 1);
    const { sim: { world }, owners } = this.match;
    owners.delete(v.collider.handle); world.removeRigidBody(v.rigid);
    this.match.events.emit('vehicleBroke', { vehicle: v });
    if (v.lastBy) this.match.explode(v.x, v.y + 0.6, v.z, 4, 55, 120, v.lastBy);
  }

  /** Online: the host says who sits where. */
  seats(v, riders) {
    const { match } = this;
    if (v.broken) return;
    for (const p of [...v.riders]) if (!riders.includes(p)) { if (p === match.me) { const { asks } = match; match.asks = null; this.leave(p); match.asks = asks; } else { v.riders.splice(v.riders.indexOf(p), 1); p.vehicle = null; if (!p.knocked && !p.out) p.state = 'air'; match.events.emit('vehicleLeft', { player: p, vehicle: v }); } }
    for (const p of riders) if (p.vehicle !== v && !p.out && !(p === match.me && match.time - (p.leftAt ?? -9) < 1)) { if (p.vehicle) p.vehicle.riders.splice(p.vehicle.riders.indexOf(p), 1); this.#sit(p, v); match.events.emit('vehicleEntered', { player: p, vehicle: v }); }
    v.riders.sort((a, b) => riders.indexOf(a) - riders.indexOf(b));
  }
  /** Driven on another computer? */
  away(v) { const d = v.riders[0], { asks, me } = this.match; return asks ? d !== me : d?.remote !== undefined; }
  #follow(v, dt) {
    const f = v.far;
    if (!f) return;
    f.age += dt;
    const over = Math.min(f.age, 0.4), s = Math.sin(f.yaw), c = Math.cos(f.yaw), x = f.x + s * f.speed * over, z = f.z + c * f.speed * over, k = Math.hypot(x - v.x, z - v.z) > 12 ? 1 : Math.min(1, 9 * dt);
    v.x += (x - v.x) * k + (k < 1 ? s * f.speed * dt * (1 - k) : 0); v.z += (z - v.z) * k + (k < 1 ? c * f.speed * dt * (1 - k) : 0); v.y += (f.y - v.y) * k; v.yaw += angleTo(v.yaw, f.yaw) * k; v.pitch += (f.pitch - v.pitch) * k; v.roll += (f.roll - v.roll) * k; v.speed = f.speed; v.steer = f.steer;
  }

  /** @param {(p: object) => object} commandOf the driver's command this step */
  step(dt, commandOf) {
    for (const v of this.all) {
      if (v.broken) continue;
      const l = v.last ??= {}; l.x = v.x; l.y = v.y; l.z = v.z; l.pitch = v.pitch; l.yaw = v.yaw; l.roll = v.roll;
      if (this.away(v)) { if (!v.riders.length && !(v.far?.age < 2)) continue; this.#follow(v, dt); this.#place(v); this.#seat(v); v.still = false; continue; }
      const driver = v.riders[0], cmd = driver ? commandOf(driver) : IDLE;
      if (!driver && Math.abs(v.speed) < 0.05 && v.still) continue;
      this.#drive(v, cmd, dt);
      if (v.broken) continue;
      this.#place(v);
      this.#seat(v);
      v.still = !driver && !v.fall;
    }
  }

  #drive(v, cmd, dt) {
    const { rules } = v, { terrain } = this.match.island, gas = clamp(cmd.moveZ, -1, 1), want = gas > 0 ? rules.top * gas : rules.back * gas, slowing = Math.sign(want) !== Math.sign(v.speed) && Math.abs(v.speed) > 0.3;
    v.speed = approach(v.speed, cmd.jump ? 0 : want, (cmd.jump || slowing ? rules.brake : gas ? rules.speedUp : rules.brake * 0.28) * dt);
    // The wheel turns quickly but never snaps, and only bites while moving.
    v.steer = approach(v.steer ?? 0, clamp(cmd.moveX, -1, 1), (cmd.moveX ? 5 : 8) * dt);
    const twist = -v.steer * rules.turn * clamp(v.speed / 6, -1, 1) * (1 - 0.4 * Math.min(1, Math.abs(v.speed) / rules.top)) * dt;
    this.#free(v);
    if (twist) { const was = v.yaw; v.yaw += twist; if (this.#touching(v).length) { v.yaw = was; v.speed *= 1 - 2 * dt; } }
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw), [w, , d] = rules.half, step = v.speed * dt;
    if (Math.abs(step) > 1e-5) {
      const sign = Math.sign(step), to = this.#slide(v, s * sign, c * sign, Math.abs(step));
      if (v.broken) return;
      // Ground rules: cars keep out of deep water and off cliffs, boats keep off the beach. Turning back is always allowed.
      const lead = (x, z) => terrain.at(x + s * d * sign, z + c * d * sign), bad = (x, z) => { const land = lead(x, z), here = lead(v.x, v.z); return rules.water ? land > -0.55 && land > here : (land < -0.55 && land < here) || (land > here && (land - terrain.at(x, z)) / d > 1.15); };
      const out = Math.hypot(to.x, to.z) > HALF + 14 && Math.hypot(to.x, to.z) > Math.hypot(v.x, v.z);
      if (out || bad(to.x, to.z)) { if (!out && !bad(to.x, v.z)) { v.x = to.x; v.speed *= 1 - 3 * dt; } else if (!out && !bad(v.x, to.z)) { v.z = to.z; v.speed *= 1 - 3 * dt; } else v.speed = approach(v.speed, 0, 60 * dt); } else { v.x = to.x; v.z = to.z; }
    }
    if (rules.water) { v.y = Math.sin(this.match.time * 1.7 + v.id.length * 2 + v.home) * 0.05; const k = Math.min(1, 5 * dt); v.pitch += (-clamp(v.speed / rules.top, 0, 1) * 0.1 - v.pitch) * k; v.roll += (v.steer * clamp(v.speed / rules.top, -1, 1) * 0.12 - v.roll) * k; return; }
    // Wheels feel for the ground, roads, floors and ramps under each corner. A ray that begins inside something, or finds a step too tall to climb, is ignored.
    const feel = (a, b) => { const x = v.x + c * a + s * b, z = v.z - s * a + c * b, land = terrain.at(x, z); this.down.origin = { x, y: v.y + 1.2, z }; const hit = this.match.sim.world.castRay(this.down, 6, true, FIXED), top = hit && hit.timeOfImpact > 0.02 ? v.y + 1.2 - hit.timeOfImpact : land; return Math.max(land, top - v.y > 0.95 ? land : top); };
    const front = Math.max(feel(w * 0.7, d * 0.75), feel(-w * 0.7, d * 0.75)), back = Math.max(feel(w * 0.7, -d * 0.75), feel(-w * 0.7, -d * 0.75)), left = feel(w * 0.8, 0), right = feel(-w * 0.8, 0), floor = Math.max((front + back) / 2, (left + right) / 2 - 0.15);
    if (v.y > floor + 0.12) { v.fall += 20 * dt; v.y = Math.max(floor, v.y - v.fall * dt); } else { v.fall = 0; v.y += (floor - v.y) * Math.min(1, 14 * dt); }
    const k = Math.min(1, (v.fall ? 3 : 8) * dt);
    v.pitch += (clamp(-Math.atan2(front - back, d * 1.5), -0.8, 0.8) - v.pitch) * k; v.roll += (clamp(Math.atan2(left - right, w * 1.6), -0.6, 0.6) - v.roll) * k;
  }

  /** The body, raised clear of kerbs and slopes, as a tilted box. */
  #box(v) { const q = turned(v), up = v.rules.half[1] + 0.6; return { at: { x: v.x + 2 * (q.x * q.y - q.w * q.z) * up, y: v.y + (1 - 2 * (q.x * q.x + q.z * q.z)) * up, z: v.z + 2 * (q.y * q.z + q.w * q.x) * up }, turn: q }; }
  #solid(v) { return (o) => o.handle !== v.collider.handle && o.shape.type !== RAPIER.ShapeType.HeightField && !this.match.sim.find(o.handle); }

  #touching(v) {
    const { at, turn } = this.#box(v), all = [];
    this.match.sim.world.intersectionsWithShape(at, turn, v.probe, (o) => { all.push(o); return true; }, undefined, undefined, undefined, v.rigid, this.#solid(v));
    return all;
  }

  /** Ease out of anything the body overlaps, such as a wall built on top of it, so a car can never stay stuck. */
  #free(v) {
    for (let i = 0; i < 3; i++) {
      const all = this.#touching(v);
      if (!all.length) return;
      const { at, turn } = this.#box(v);
      let x = 0, z = 0;
      for (const o of all) { const hit = o.contactShape(v.probe, at, turn, 0); if (!hit || hit.distance >= 0) continue; const n = Math.hypot(hit.normal1.x, hit.normal1.z), push = Math.min(0.25, 0.02 - hit.distance); if (n > 0.2) { x += (hit.normal1.x / n) * push; z += (hit.normal1.z / n) * push; } else { const c = o.translation(), dx = v.x - c.x, dz = v.z - c.z, l = Math.hypot(dx, dz) || 1; x += (dx / l) * 0.05; z += (dz / l) * 0.05; } }
      if (!x && !z) return;
      v.x += x; v.z += z;
    }
  }

  /** Move as far as possible: run people over, smash light things, slide along solid ones. Only a hit square on stops you. */
  #slide(v, dx, dz, left) {
    const { match } = this, { world } = match.sim, by = v.riders[0] ?? v.lastBy, passed = new Set(), solid = this.#solid(v);
    let x = v.x, z = v.z;
    for (let i = 0; i < 6 && left > 1e-5; i++) {
      const { at, turn } = this.#box(v), hard = Math.abs(v.speed);
      at.x += x - v.x; at.z += z - v.z;
      const hit = world.castShape(at, turn, { x: dx, y: 0, z: dz }, v.probe, 0.01, left, false, undefined, undefined, undefined, v.rigid, (o) => !passed.has(o.handle) && !v.riders.some((p) => p.body.collider.handle === o.handle) && (solid(o) || !!match.sim.find(o.handle)));
      if (!hit) { x += dx * left; z += dz * left; break; }
      const { handle } = hit.collider, person = match.sim.find(handle), thing = match.owners.get(handle);
      passed.add(handle);
      if (person) { if (hard > 5 && person.team !== by?.team && !(person.rammed > match.time)) { person.rammed = match.time + 0.8; person.hurt(hard * 3.2, { from: by, how: 'vehicle' }); person.velocity.x = dx * hard * 0.8; person.velocity.z = dz * hard * 0.8; person.velocity.y = 4; if (person.state === 'ground') person.state = 'air'; } continue; }
      let nx = hit.normal1.x, nz = hit.normal1.z;
      const n = Math.hypot(nx, nz);
      if (n < 0.35) continue; // A slope or a floor: the wheels deal with those.
      nx /= n; nz /= n;
      if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; }
      const face = -(nx * dx + nz * dz), blow = hard * face;
      if (thing && !thing.vehicle && blow > 4) { match.hurtThing(thing, blow * 24, by); if (thing.broken || thing.gone) { v.speed *= 0.86; this.hurt(v, hard * 0.8, null); if (v.broken) return { x, z }; continue; } }
      if (thing?.vehicle && blow > 4 && !(v.bumped > match.time)) { this.hurt(thing, blow * 6, by); thing.speed = v.speed * 0.4; thing.still = false; }
      if (blow > 7 && !(v.bumped > match.time)) { v.bumped = match.time + 0.4; this.hurt(v, blow * 2.2, null); match.events.emit('crashed', { vehicle: v, hard: blow }); if (v.broken) return { x, z }; }
      const go = Math.min(left, Math.max(0, hit.time_of_impact - 0.01));
      x += dx * go; z += dz * go; left -= go;
      if (face > 0.85) { v.speed *= blow > 7 ? -0.18 : 0; break; }
      // Glancing: keep the part of the motion that runs along the wall.
      v.speed *= 1 - face * face * 0.25;
      dx += nx * face; dz += nz * face; passed.delete(handle);
    }
    return { x, z };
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
