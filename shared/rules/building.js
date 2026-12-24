// Player-built walls, floors, ramps and roofs: snapping, support, health, editing and collapse.
import config from '../../config/items.json' with { type: 'json' };
import { clamp } from '../sim/math.js';
import { RAPIER } from '../world/physics.js';

const { tile: T, high: H, cost, reach, gapSeconds } = config.build, Q = H / 4, NONE = 0x1ff;
export const PIECES = ['wall', 'floor', 'ramp', 'roof'];

/** Grid corners a piece touches, as "x,z,level". Pieces that share a corner hold each other up. */
function corners({ kind, i, j, q, turn }) {
  const c = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]];
  if (kind === 'wall') { const [a, b] = turn % 2 ? [[i, j], [i, j + 1]] : [[i, j], [i + 1, j]]; return [a, b].flatMap(([x, z]) => [`${x},${z},${q}`, `${x},${z},${q + 4}`]); }
  if (kind === 'ramp') { const high = [[2, 3], [1, 3], [0, 1], [0, 2]][turn]; return c.map(([x, z], n) => `${x},${z},${high.includes(n) ? q + 4 : q}`); }
  return c.map(([x, z]) => `${x},${z},${q}`);
}

/** The solid parts of a piece, given which of its nine tiles are left. */
export function shapes({ kind, i, j, q, turn, mask }) {
  const x = (i + 0.5) * T, z = (j + 0.5) * T, y = q * Q, out = [];
  if (kind === 'wall') {
    const flat = turn % 2 === 0;
    if (mask === NONE) return [{ size: flat ? [T, H, 0.2] : [0.2, H, T], at: flat ? [x, y + H / 2, j * T] : [i * T, y + H / 2, z], pitch: 0, yaw: 0 }];
    for (let n = 0; n < 9; n++) if (mask & (1 << n)) { const a = ((n % 3) - 1) * (T / 3), b = (Math.floor(n / 3) + 0.5) * (H / 3); out.push({ size: flat ? [T / 3, H / 3, 0.2] : [0.2, H / 3, T / 3], at: flat ? [x + a, y + b, j * T] : [i * T, y + b, z + a], pitch: 0, yaw: 0 }); }
    return out;
  }
  if (kind === 'floor') {
    if (mask === NONE) return [{ size: [T, 0.2, T], at: [x, y - 0.1, z], pitch: 0, yaw: 0 }];
    for (let n = 0; n < 9; n++) if (mask & (1 << n)) out.push({ size: [T / 3, 0.2, T / 3], at: [x + ((n % 3) - 1) * (T / 3), y - 0.1, z + (Math.floor(n / 3) - 1) * (T / 3)], pitch: 0, yaw: 0 });
    return out;
  }
  if (kind === 'ramp') return [{ size: [T, 0.2, Math.hypot(T, H)], at: [x, y + H / 2 - 0.1, z], pitch: -Math.atan2(H, T), yaw: turn * (Math.PI / 2) }];
  return [{ shape: 'pyramid', size: [T, H * 0.55, T], at: [x, y + H * 0.275, z], pitch: 0, yaw: 0 }];
}

export class Building {
  /** @param {{world: object, terrain: object, events: object, owners: Map<number, object>, nav: object, occupied: (box: object) => boolean}} parts */
  constructor(parts) {
    Object.assign(this, parts);
    /** @type {Map<string, object>} */
    this.pieces = new Map();
    this.byCorner = new Map();
    this.version = 0;
  }

  #key({ kind, i, j, turn }, q) { return `${kind === 'floor' ? 'f' : kind === 'wall' ? `w${turn % 2}` : 'r'},${i},${j},${q}`; }

  /** Anything of the same sort already here, even at a slightly different height? */
  #taken(plan) { for (let d = -2; d <= 2; d++) if (this.pieces.has(this.#key(plan, plan.q + d))) return true; return false; }

  /** Where a piece would go for this player, and whether it is allowed. */
  plan(player, kind, { yaw, pitch, turn = 0 }) {
    const p = player.position, fx = Math.sin(yaw), fz = Math.cos(yaw), ahead = kind === 'floor' && pitch < -0.7 ? 0.2 : kind === 'wall' ? 0.1 : 2.4;
    const facing = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 1 : 3) : fz > 0 ? 0 : 2;
    let i = Math.floor((p.x + fx * ahead) / T), j = Math.floor((p.z + fz * ahead) / T), way = (facing + turn) % 4;
    if (kind === 'wall') { if (facing === 0) j++; else if (facing === 1) i++; way = facing % 2; } else if (kind !== 'ramp') way = 0;
    // Height snaps to whatever is already built close by, or to the ground.
    let q = Math.round((p.y + 0.12) / Q);
    for (const near of this.near(p.x, p.z, 6)) { q += ((((near.q - q + 2) % 4) + 4) % 4) - 2; break; }
    const x = (i + 0.5) * T, z = (j + 0.5) * T;
    if (kind === 'ramp' || kind === 'wall') { if (pitch > 0.55) q += kind === 'wall' ? 4 : 0; } else if (kind === 'floor') { if (pitch > 0.35) q += 4; } else q += 4;
    const plan = { kind, i, j, q, turn: way, mask: NONE };
    // Looking up asks for the next storey; with nothing to stand it on, build at this level instead.
    if (kind === 'wall' && pitch > 0.55 && !this.#held(plan)) plan.q -= 4;
    plan.ok = Math.hypot(x - p.x, z - p.z) < reach + T && !this.#taken(plan) && this.#held(plan);
    return plan;
  }

  #grounded(plan) {
    const y = plan.q * Q;
    return corners(plan).some((c) => { const [a, b, q] = c.split(',').map(Number); return q * Q <= this.terrain.at(a * T, b * T) + 0.95 && q === plan.q; }) || y <= this.terrain.at((plan.i + 0.5) * T, (plan.j + 0.5) * T) + 0.95;
  }
  #held(plan) { return this.#grounded(plan) || corners(plan).some((c) => this.byCorner.get(c)?.size); }

  /** @returns {object | null} the new piece */
  place(player, plan, mat) {
    const { mats } = player.inventory;
    if (!plan.ok || mats[mat] < cost || player.buildWait > 0) return null;
    player.buildWait = gapSeconds;
    mats[mat] -= cost;
    const spec = config.mats[mat], piece = { ...plan, mat, most: spec.hp, hp: spec.hp * spec.start, grow: spec.hp * (1 - spec.start) / spec.seconds, growLeft: spec.hp * (1 - spec.start), owner: player.id, team: player.team, colliders: [], piece: true, age: 0 };
    return this.#add(piece, player);
  }

  #add(piece, player) {
    piece.key = this.#key(piece, piece.q);
    this.pieces.set(piece.key, piece);
    for (const c of corners(piece)) { if (!this.byCorner.has(c)) this.byCorner.set(c, new Set()); this.byCorner.get(c).add(piece); }
    this.#solidify(piece);
    this.events.emit('built', { player, piece });
    return piece;
  }

  /* ---- Online: pieces that were placed on another computer. ---- */

  /** Would this spot take a piece? */
  allows(plan) { return !this.#taken(plan) && this.#held(plan); }
  keyOf(plan) { return this.#key(plan, plan.q); }
  /** Exactly this piece, whatever stood there before. */
  put({ kind, i, j, q, turn, mask = NONE, mat, hp, owner, team, growLeft }, player) {
    const spec = config.mats[mat], old = this.pieces.get(this.#key({ kind, i, j, turn }, q));
    if (old && old.mat === mat && old.turn === turn && old.mask === mask && old.kind === kind) { Object.assign(old, { hp, owner, team, growLeft }); return old; }
    if (old) this.#take(old);
    return this.#add({ kind, i, j, q, turn, mask, mat, most: spec.hp, hp, grow: spec.hp * (1 - spec.start) / spec.seconds, growLeft, owner, team, colliders: [], piece: true, age: 0, ok: true }, player);
  }
  /** Take away one piece, and nothing that leans on it. */
  lose(key) { const piece = this.pieces.get(key); if (!piece) return; this.#take(piece); this.events.emit('pieceBroke', { piece }); }
  reshape(key, mask, turn) {
    const piece = this.pieces.get(key);
    if (!piece || (piece.mask === mask && piece.turn === turn)) return;
    if (piece.turn !== turn) this.#swapCorners(piece, () => { piece.turn = turn; }); else { piece.mask = mask; this.#solidify(piece); this.events.emit('edited', { player: null, piece }); }
  }

  #solidify(piece) {
    this.#soften(piece);
    piece.shapes = shapes(piece);
    for (const s of piece.shapes) {
      const [w, h, d] = s.size, a = s.pitch / 2, b = s.yaw / 2;
      const desc = s.shape === 'pyramid' ? RAPIER.ColliderDesc.convexHull(new Float32Array([-w / 2, -h / 2, -d / 2, w / 2, -h / 2, -d / 2, -w / 2, -h / 2, d / 2, w / 2, -h / 2, d / 2, 0, h / 2, 0])) : RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2);
      const c = this.world.createCollider(desc.setTranslation(...s.at).setRotation({ x: Math.sin(a) * Math.cos(b), y: Math.cos(a) * Math.sin(b), z: -Math.sin(a) * Math.sin(b), w: Math.cos(a) * Math.cos(b) }));
      piece.colliders.push(c);
      this.owners.set(c.handle, piece);
      if (piece.kind !== 'floor') this.nav.mark(s, 1);
    }
    this.version++;
  }

  #soften(piece) {
    for (const c of piece.colliders) { this.owners.delete(c.handle); this.world.removeCollider(c, false); }
    if (piece.kind !== 'floor') for (const s of piece.shapes ?? []) this.nav.mark(s, -1);
    piece.colliders.length = 0;
  }

  hurt(piece, amount, by = null) {
    if (piece.gone) return;
    piece.hp -= amount;
    this.version++;
    this.events.emit('pieceHurt', { piece, amount, by });
    if (piece.hp <= 0) this.remove(piece);
  }

  remove(piece) {
    if (piece.gone) return;
    const lost = [piece];
    this.#take(piece);
    // Anything that no longer connects to the ground comes down too.
    const safe = new Set();
    for (const c of corners(piece)) for (const start of this.byCorner.get(c) ?? []) {
      if (safe.has(start)) continue;
      const group = new Set([start]), queue = [start];
      let held = false;
      while (queue.length) { const at = queue.pop(); if (this.#grounded(at)) held = true; for (const k of corners(at)) for (const n of this.byCorner.get(k) ?? []) if (!group.has(n)) { group.add(n); queue.push(n); } }
      if (held) for (const g of group) safe.add(g); else for (const g of group) { this.#take(g); lost.push(g); }
    }
    for (const p of lost) this.events.emit('pieceBroke', { piece: p });
  }

  #take(piece) {
    piece.gone = true;
    this.#soften(piece);
    this.pieces.delete(piece.key);
    for (const c of corners(piece)) { const set = this.byCorner.get(c); set?.delete(piece); if (!set?.size) this.byCorner.delete(c); }
    this.version++;
  }

  /** Cut tiles out of a wall or floor, or turn a ramp. Only the builder's team may edit. */
  edit(player, piece, mask) {
    if (piece.gone || piece.team !== player.team) return false;
    if (piece.kind === 'ramp') { this.#swapCorners(piece, () => { piece.turn = (piece.turn + 1) % 4; }); return true; }
    if ((piece.kind !== 'wall' && piece.kind !== 'floor') || !(mask & NONE)) return false;
    piece.mask = mask & NONE;
    this.#solidify(piece);
    this.events.emit('edited', { player, piece });
    return true;
  }

  #swapCorners(piece, change) {
    for (const c of corners(piece)) this.byCorner.get(c)?.delete(piece);
    change();
    for (const c of corners(piece)) { if (!this.byCorner.has(c)) this.byCorner.set(c, new Set()); this.byCorner.get(c).add(piece); }
    this.#solidify(piece);
    this.events.emit('edited', { player: null, piece });
  }

  * near(x, z, r) { for (const p of this.pieces.values()) if (Math.abs((p.i + 0.5) * T - x) < r && Math.abs((p.j + 0.5) * T - z) < r) yield p; }

  /** New pieces strengthen until they are complete. */
  step(dt) {
    for (const p of this.pieces.values()) { p.age += dt; if (p.growLeft > 0) { const n = clamp(p.grow * dt, 0, p.growLeft); p.hp += n; p.growLeft -= n; } }
  }
}
export { NONE as WHOLE };
