// A hundred fighters over a thin line: each one packed into 20 bytes, and played back smoothly however often news of them comes.
import items from '../../config/items.json' with { type: 'json' };
import guns from '../../config/weapons.json' with { type: 'json' };
import movement from '../../config/movement.json' with { type: 'json' };
import online from '../../config/online.json' with { type: 'json' };
import { angleTo, clamp, lerp } from '../../shared/sim/math.js';

const STATES = ['ground', 'air', 'slide', 'mantle', 'swing', 'swim', 'down', 'dive', 'glide', 'ride'], HELD = [null, ...Object.keys(guns.types), ...Object.keys(items.heals)], GUNS = Object.keys(guns.types).length;
export const BYTES = 20, TURN = Math.PI * 2;
const { standHeight, crouchHeight, slideHeight } = movement.body, bytes = new Uint8Array(BYTES * 128), view = new DataView(bytes.buffer);
const spin = (a) => Math.round((((a % TURN) + TURN) % TURN) / TURN * 256) & 255, small = (v) => clamp(Math.round(v * 2), -127, 127);

/** @param {[number, object][]} list Numbers in the match, and players. @returns {string} */
export function packCrowd(list) {
  let o = 0;
  for (const [i, p] of list.slice(0, 128)) {
    const { position: q, velocity: v, weapon: w } = p, held = p.inventory.held;
    view.setUint8(o, i); view.setInt16(o + 1, clamp(Math.round(q.x * 25), -32767, 32767)); view.setInt16(o + 3, clamp(Math.round(q.y * 80), -32767, 32767)); view.setInt16(o + 5, clamp(Math.round(q.z * 25), -32767, 32767));
    view.setInt8(o + 7, small(v.x)); view.setInt8(o + 8, small(v.y)); view.setInt8(o + 9, small(v.z));
    view.setUint8(o + 10, spin(p.yaw)); view.setUint8(o + 11, spin(p.lookYaw)); view.setInt8(o + 12, clamp(Math.round(p.pitch * 80), -127, 127));
    view.setUint8(o + 13, Math.max(0, STATES.indexOf(p.state)) | ((p.epoch ?? 0) << 4));
    view.setUint8(o + 14, (p.crouched ? 1 : 0) | (p.sprinting ? 2 : 0) | (p.aiming ? 4 : 0) | (p.swimming.diving ? 8 : 0) | (p.swing > 0.5 ? 16 : 0) | (p.using ? 32 : 0) | (w.reload > 0 ? 64 : 0) | (w.hot > 0 ? 128 : 0));
    view.setUint8(o + 15, held ? HELD.indexOf(held.type) : 0); view.setUint8(o + 16, held?.rarity ?? 0);
    view.setUint8(o + 17, Math.ceil(clamp(p.health.now, 0, 255))); view.setUint8(o + 18, Math.ceil(clamp(p.health.armor, 0, 255))); view.setUint8(o + 19, 0);
    o += BYTES;
  }
  return btoa(String.fromCharCode(...bytes.subarray(0, o)));
}

/** @returns {object[]} nothing when it makes no sense */
export function unpackCrowd(text) {
  let raw;
  if (typeof text !== 'string' || text.length > BYTES * 180) return [];
  try { raw = atob(text); } catch { return []; }
  const n = Math.floor(raw.length / BYTES), out = [], b = Uint8Array.from(raw, (c) => c.charCodeAt(0)), d = new DataView(b.buffer);
  for (let k = 0; k < n; k++) {
    const o = k * BYTES, state = STATES[d.getUint8(o + 13) & 15], f = d.getUint8(o + 14), held = d.getUint8(o + 15);
    if (!state || held >= HELD.length) continue;
    out.push({ i: d.getUint8(o), x: d.getInt16(o + 1) / 25, y: d.getInt16(o + 3) / 80, z: d.getInt16(o + 5) / 25, vx: d.getInt8(o + 7) / 2, vy: d.getInt8(o + 8) / 2, vz: d.getInt8(o + 9) / 2, yaw: d.getUint8(o + 10) / 256 * TURN, look: d.getUint8(o + 11) / 256 * TURN, pitch: d.getInt8(o + 12) / 80, state, epoch: d.getUint8(o + 13) >> 4,
      crouched: !!(f & 1), sprinting: !!(f & 2), aiming: !!(f & 4), diving: !!(f & 8), swing: !!(f & 16), using: !!(f & 32), reload: !!(f & 64), hot: !!(f & 128), held, rarity: d.getUint8(o + 16), hp: d.getUint8(o + 17), armor: d.getUint8(o + 18) });
  }
  return out;
}

/** Two clocks that share no zero: the quickest message so far tells how far apart they are. */
export class Clock {
  constructor() { this.offset = null; this.late = 0; }
  hear(time, now) {
    const apart = now - time;
    if (this.offset === null || apart < this.offset) this.offset = apart; else this.offset += Math.min(apart - this.offset, 200) * 0.002;
    this.late += (apart - this.offset - this.late) * 0.08;
    return time + this.offset;
  }
}

/** One fighter moved by another computer. */
export class Track {
  /** @param {{now: () => number, clock: Clock, judge?: boolean}} o `judge` keeps health here, so what comes with the news is ignored. */
  constructor(o) { Object.assign(this, { list: [], gap: 90, was: '', heldKey: '', swung: false }, o); }
  clear() { this.list = []; }

  add(s, at) {
    const last = this.list.at(-1);
    if (last && at <= last.at) return;
    s.at = at;
    if (last) this.gap = Math.min(1700, Math.max(at - last.at, this.gap * 0.85));
    this.list.push(s);
    if (this.list.length > 30) this.list.shift();
  }

  get delay() { return clamp(this.gap * 1.15 + this.clock.late * 2.2, 60, 1900); }

  step(p, dt) {
    const { list } = this;
    this.wear(p, dt);
    if (!list.length || p.out || p.aboard) return;
    this.shown = this.shown === undefined ? this.delay : this.shown + clamp(this.delay - this.shown, -600 * dt, 400 * dt);
    const t = this.now() - this.shown, q = p.position;
    while (list.length > 2 && list[1].at <= t) list.shift();
    const [a, b] = list, k = b ? clamp((t - a.at) / (b.at - a.at), 0, 1) : 0, s = b && k >= 0.5 ? b : a;
    if ((s.epoch ?? 0) !== (p.epoch ?? 0)) return; // From before they were brought back.
    p.lookYaw = b ? a.look + angleTo(a.look, b.look) * k : s.look; p.pitch = s.pitch;
    if (p.vehicle) { this.was = 'ride'; return; }
    if (b && Math.hypot(b.x - a.x, b.z - a.z) < Math.max(12, (b.at - a.at) * 0.06)) { q.x = lerp(a.x, b.x, k); q.y = lerp(a.y, b.y, k); q.z = lerp(a.z, b.z, k); p.yaw = a.yaw + angleTo(a.yaw, b.yaw) * k; } else { q.x = s.x; q.y = s.y; q.z = s.z; p.yaw = s.yaw; }
    const last = b ?? a, over = clamp(t - last.at, 0, online.guessMs) / 1000;
    if (over > 0) { q.x += last.vx * over; q.z += last.vz * over; if (!['ground', 'slide', 'down'].includes(last.state)) q.y += last.vy * over; }
    const v = p.velocity; v.x = s.vx; v.y = s.vy; v.z = s.vz;
    p.crouched = s.crouched; p.sprinting = s.sprinting && !p.knocked; p.aiming = s.aiming && !p.knocked; p.swimming.diving = s.diving;
    // A climb needs the exact ledge, which is not sent.
    const state = p.knocked ? 'down' : ['mantle', 'swing', 'down', 'ride'].includes(s.state) ? 'air' : s.state;
    p.state = state; p.climb = null;
    this.#moments(p, state, s);
    p.body.resize(q, p.knocked || state === 'slide' ? slideHeight : s.crouched ? crouchHeight : standHeight); p.body.place(q);
    p.sinceGround = 0; p.takeoffY = p.peakY = q.y;
  }

  /** What they hold and do with it. */
  wear(p, dt) {
    if (p.swing > 0) p.swing = Math.max(0, p.swing - dt * guns.tool.perSecond);
    const w = p.weapon; w.hot = Math.max(0, w.hot - dt);
    if (w.reload > 0) w.reload = Math.max(0.05, w.reload - dt);
    const s = this.list.at(-1);
    if (!s || p.out) return;
    if (!this.judge) { if (p.health.now > 0 && !p.knocked) p.health.now = Math.max(1, s.hp); else if (p.knocked) p.health.now = Math.max(1, s.hp); p.health.armor = s.armor; }
    const key = `${s.held}/${s.rarity}`;
    if (!this.judge && key !== this.heldKey) {
      this.heldKey = key;
      const type = HELD[s.held], gun = s.held > 0 && s.held <= GUNS, item = !type ? null : gun ? { kind: 'gun', type, rarity: guns.types[type].rarities.includes(s.rarity) ? s.rarity : guns.types[type].rarities[0] ?? 1, ammo: guns.types[type].magazine } : { kind: 'heal', type, count: 1 };
      p.inventory.slots.fill(null); p.inventory.slots[0] = item; p.inventory.active = item ? 1 : 0; w.equip(gun ? item : null);
    }
    if (s.hot && w.item) w.hot = Math.max(w.hot, 0.2);
    if (w.item) { if (s.reload && !(w.reload > 0)) w.reload = w.spec.reloadSeconds; else if (!s.reload) w.reload = 0; }
    if (s.swing && !this.swung && !w.item) { p.swing = 1; p.events.emit('swung', { player: p }); }
    this.swung = s.swing;
    const held = p.inventory.held;
    if (s.using && !p.using && held?.kind === 'heal') { p.using = { type: held.type, time: 0, seconds: 9 }; p.events.emit('useStarted', { player: p, item: held }); } else if (!s.using) p.using = null;
  }

  /** Sounds and dust that follow from how they move, so nobody has to send them. */
  #moments(p, state, s) {
    const { was } = this;
    this.was = state;
    if (state === 'air') this.fall = Math.min(this.fall ?? 0, s.vy);
    if (!was || was === state) return;
    const tell = (name, more) => p.events.emit(name, { player: p, ...more });
    if (state === 'glide' && was === 'dive') tell('gliderOpened'); else if (was === 'glide' || was === 'dive') { if (state !== 'dive' && state !== 'glide') tell('playerTouchedDown'); } else if (state === 'air' && was === 'ground' && s.vy > 2) tell('playerJumped', { fromSlide: false });
    else if (state === 'ground' && was === 'air' && this.fall < -4) tell('playerLanded', { height: this.fall ** 2 / 40, hard: this.fall < -14 }); else if (state === 'swim') tell('playerSplashed', { speed: 3 });
    if (state !== 'air') this.fall = 0;
  }
}
