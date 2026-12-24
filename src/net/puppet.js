// The friend's player on this computer: packs what a player is doing into a short list, and plays such lists back smoothly.
import online from '../../config/online.json' with { type: 'json' };
import movement from '../../config/movement.json' with { type: 'json' };
import { angleTo, clamp, lerp } from '../../shared/sim/math.js';

const STATES = ['ground', 'air', 'slide', 'mantle', 'swing', 'swim', 'down'], ROPE = ['idle', 'fly', 'hold'];
const HEIGHTS = [movement.body.standHeight, movement.body.crouchHeight, movement.body.slideHeight], LEAST = Math.min(...HEIGHTS), MOST = Math.max(...HEIGHTS);
const short = (v) => Math.round(v * 1000) / 1000;
const FIXED = 19; // Numbers before the optional ones.

/** @returns {number[]} [round, time, position, velocity, yaw, look, pitch, state, flags, height, reload, hot, rope, breath, then the hook or the climb] */
export function pack(player, round, time) {
  const { position: p, velocity: v, grapple: g, weapon: w, climb: c } = player, rope = ROPE.indexOf(g.phase);
  const list = [round, Math.round(time), short(p.x), short(p.y), short(p.z), short(v.x), short(v.y), short(v.z), short(player.yaw), short(player.lookYaw), short(player.pitch), Math.max(0, STATES.indexOf(player.state)),
    (player.crouched ? 1 : 0) | (player.sprinting ? 2 : 0) | (player.aiming ? 4 : 0) | (player.swimming.diving ? 8 : 0), short(player.body.height), short(w.reload), short(w.hot), rope, short(player.floorNormal.y), c ? 1 : 0];
  if (rope > 0) list.push(short(g.hook.x), short(g.hook.y), short(g.hook.z));
  if (c) list.push(short(c.time / c.seconds), short(c.edge.x), short(c.edge.y), short(c.edge.z));
  return list;
}

/** Back into words, or null when it cannot be right. */
export function unpack(list) {
  if (!Array.isArray(list) || list.length < FIXED || list.length > FIXED + 7 || !list.every(Number.isFinite)) return null;
  const [round, time, x, y, z, vx, vy, vz, yaw, lookYaw, pitch, state, flags, height, reload, hot, rope, floor, climbs, ...rest] = list;
  if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > 2000 || Math.max(Math.abs(vx), Math.abs(vy), Math.abs(vz)) > 200 || !STATES[state] || !ROPE[rope] || rest.length !== (rope > 0 ? 3 : 0) + (climbs ? 4 : 0)) return null;
  const hook = rope > 0 ? rest.splice(0, 3) : null;
  return { round, time, x, y, z, vx, vy, vz, yaw, lookYaw, pitch: clamp(pitch, -1.6, 1.6), state: STATES[state], crouched: !!(flags & 1), sprinting: !!(flags & 2), aiming: !!(flags & 4), diving: !!(flags & 8), height: clamp(height, LEAST, MOST), reload: Math.max(0, reload), hot: clamp(hot, 0, 1), rope: ROPE[rope], floor, hook, climb: climbs ? { time: clamp(rest[0], 0, 1), seconds: 1, edge: { x: rest[1], y: rest[2], z: rest[3] } } : null };
}

/** Shows the past, a little behind, so there is nearly always a next position to move toward. */
export class Puppet {
  constructor(player) { this.player = player; this.clear(); }

  clear() { this.list = []; this.offset = null; this.late = 0; }

  /** @param {object} s From unpack. @param {number} now This computer's clock. */
  add(s, now) {
    // Two clocks that share no zero: the quickest message so far tells how far apart they are.
    const apart = now - s.time;
    if (this.offset === null || apart < this.offset) this.offset = apart; else this.offset += Math.min(apart - this.offset, 200) * 0.002;
    this.late += (apart - this.offset - this.late) * 0.08;
    const last = this.list.at(-1);
    if (last && s.time <= last.time) return;
    this.list.push(s);
    if (this.list.length > 40) this.list.shift();
  }

  get delay() { return clamp(online.delayMs + this.late * 2.2, online.delayMs, online.mostDelayMs); }

  /** Move the player to where it was `delay` ago. */
  apply(now) {
    const { list, player } = this;
    if (!list.length) return;
    this.shown = this.shown === undefined ? this.delay : this.shown + clamp(this.delay - this.shown, -1, 1); // Never jump to a new delay.
    const at = now - this.offset - this.shown;
    while (list.length > 2 && list[1].time <= at) list.shift();
    const [a, b] = list, p = player.position;
    let s = a, k = 0;
    if (b && at >= a.time) {
      k = clamp((at - a.time) / (b.time - a.time), 0, 1);
      if (k >= 0.5) s = b;
    }
    const far = b && Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 5;
    if (b && !far) {
      p.x = lerp(a.x, b.x, k); p.y = lerp(a.y, b.y, k); p.z = lerp(a.z, b.z, k);
      player.yaw = a.yaw + angleTo(a.yaw, b.yaw) * k; player.lookYaw = a.lookYaw + angleTo(a.lookYaw, b.lookYaw) * k; player.pitch = lerp(a.pitch, b.pitch, k);
    } else { p.x = s.x; p.y = s.y; p.z = s.z; player.yaw = s.yaw; player.lookYaw = s.lookYaw; player.pitch = s.pitch; }
    // Nothing newer has come: carry on the same way for a moment, then wait.
    const last = b ?? a, over = clamp(at - last.time, 0, online.guessMs) / 1000;
    if (over > 0) { p.x += last.vx * over; p.z += last.vz * over; if (last.state !== 'ground' && last.state !== 'slide') p.y += last.vy * over; }

    Object.assign(player.velocity, { x: s.vx, y: s.vy, z: s.vz });
    player.crouched = s.crouched; player.sprinting = s.sprinting; player.aiming = s.aiming; player.floorNormal.y = s.floor;
    if (player.alive) player.state = s.state === 'down' ? 'ground' : s.state;
    player.climb = s.climb; player.swimming.diving = s.diving;
    const { grapple, weapon, body } = player;
    grapple.phase = s.rope; if (s.hook) [grapple.hook.x, grapple.hook.y, grapple.hook.z] = s.hook;
    weapon.reload = Math.min(s.reload, weapon.spec.reloadSeconds); weapon.hot = s.hot;
    body.resize(p, s.height); body.place(p);
  }
}
