// Decides how carefully each player is simulated. People near you get full physics every step;
// far ones move along the walking map a few times a second. Both follow the same rules for shots and damage.
import royale from '../../config/royale.json' with { type: 'json' };
import movement from '../../config/movement.json' with { type: 'json' };
import { angleTo, approach, clamp } from '../sim/math.js';
import { STEP } from '../sim/simulation.js';

const { nearMeters, nearMost, coarseSteps, hearMeters } = royale.bots, { speed } = movement;

export class Pace {
  constructor(match) { this.match = match; this.focus = null; /** Online: the other people, or whom they watch. */ this.others = []; this.full = new Set(); this.noises = []; this.temper = 0; }

  /** How keen bots are to fight each other, 0 to 1, so a match lasts as long as its storm. How they treat people never changes. */
  #mood() {
    const { match } = this, list = royale.bots.leftOverTime, i = Math.max(1, list.findIndex(([t]) => t > match.time)), [t0, a] = list[i - 1], [t1, b] = list[i] ?? [t0 + 1, 0];
    const want = match.size * (a + (b - a) * clamp((match.time - t0) / (t1 - t0), 0, 1));
    this.temper = clamp(0.35 + (match.living.length - want) / (match.size * 0.07), 0, 1);
  }

  /** Gunfire that bots may hear. */
  noise(player, loud = 1) {
    const p = player.position;
    this.noises.push({ player, x: p.x, y: p.y, z: p.z, r: hearMeters * loud, at: this.match.time });
    if (this.noises.length > 40) this.noises.shift();
  }

  step(dt) {
    const { match } = this, ticks = match.sim.ticks;
    if (ticks % 20 === 0) { this.#choose(); this.#mood(); }
    const riding = new Map();
    match.vehicles.step(dt, (p) => { const cmd = p.brain ? p.brain.step(p, dt) : p.remote !== undefined ? IDLE : match.sim.actors.get(p.id).think(p, dt); riding.set(p, cmd); return cmd; });
    let i = 0;
    for (const p of [...match.living]) {
      i++;
      // Someone on another computer: it moves them. Bleeding is counted here.
      if (p.remote !== undefined) { p.track?.step(p, dt); if (p.knocked) p.hurt(royale.knock.bleed * dt, { from: p.knockedBy ?? null, pierce: true, how: 'bled out' }); continue; }
      if (p.aboard) { if (p.brain) { if ((ticks + i) % coarseSteps === 0) p.brain.ride(); } else if (match.sim.actors.get(p.id).think(p).jump) match.jump(p); continue; }
      if (p.vehicle) { const cmd = riding.get(p); if (cmd) { p.lookYaw = cmd.yaw; p.pitch = cmd.pitch; p.jumpHeld = cmd.jump; match.act(p, cmd, dt); } continue; }
      if (this.full.has(p)) {
        const cmd = match.sim.actors.get(p.id).think(p, dt);
        p.step(cmd, dt);
        if (!p.out) match.act(p, cmd, dt);
      } else if ((ticks + i) % coarseSteps === 0) {
        const cmd = match.sim.actors.get(p.id).think(p, dt * coarseSteps);
        this.#coarse(p, cmd, dt * coarseSteps);
        if (!p.out) match.act(p, cmd, dt * coarseSteps);
      }
    }
    for (const p of match.players) if (p.out && this.full.has(p) && (p.gone = (p.gone ?? 0) + dt) < 2) p.step({ ...IDLE, yaw: p.lookYaw }, dt);
  }

  #choose() {
    const { focus, match } = this, eyes = [focus, ...this.others].filter(Boolean).map((p) => p.position), near = [], most = nearMost + 4 * Math.min(4, this.others.length);
    for (const p of match.living) { if (!p.brain) { this.full.add(p); continue; } const d = Math.min(...eyes.map((at) => Math.hypot(p.position.x - at.x, p.position.z - at.z))); if (d < nearMeters + (this.full.has(p) ? 8 : 0) && match.phase !== 'wait') near.push([d, p]); }
    near.sort((a, b) => a[0] - b[0]);
    const chosen = new Set(near.slice(0, most).map(([, p]) => p));
    for (const p of match.players) {
      if (!p.brain || p.out) continue;
      if (chosen.has(p)) { if (!this.full.has(p)) { this.full.add(p); p.body.place(p.position); } } else if (this.full.delete(p)) { p.climb = null; if (['mantle', 'slide', 'swing'].includes(p.state)) p.state = 'ground'; p.crouched = false; p.body.resize(p.position, movement.body.standHeight); }
    }
  }

  /** Move without collision, but only over open ground. */
  #coarse(p, cmd, dt) {
    const { nav, storm } = this.match, v = p.velocity, at = p.position;
    p.lookYaw = cmd.yaw; p.pitch = cmd.pitch; p.aiming = cmd.aim;
    const s = Math.sin(cmd.yaw), c = Math.cos(cmd.yaw), l = Math.max(1, Math.hypot(cmd.moveX, cmd.moveZ)), wx = (s * cmd.moveZ - c * cmd.moveX) / l, wz = (c * cmd.moveZ + s * cmd.moveX) / l;
    if (p.state === 'dive' || p.state === 'glide') {
      const r = royale.drop[p.state === 'dive' ? 'dive' : 'chute'], floor = nav.height(at.x, at.z);
      if (p.state === 'dive' && at.y - floor < royale.drop.openHeight) { p.state = 'glide'; this.match.events.emit('gliderOpened', { player: p }); }
      v.x = wx * r.glide; v.z = wz * r.glide; v.y = -r.fall;
      at.x += v.x * dt; at.z += v.z * dt; at.y += v.y * dt;
      if (at.y <= floor) { at.y = floor; p.state = 'ground'; v.y = 0; const open = nav.nearest(at.x, at.z, 14); if (open) { at.x = open.x; at.z = open.z; at.y = nav.height(at.x, at.z); } }
      p.yaw = cmd.yaw; p.takeoffY = p.peakY = at.y; p.body.place(at);
      return;
    }
    if (p.knocked) { p.crawlFar?.(); p.hurt(royale.knock.bleed * dt, { from: p.knockedBy ?? null, pierce: true, how: 'bled out' }); return; }
    p.weapon.step(p, cmd, dt);
    p.sprinting = cmd.sprint && !cmd.aim && !cmd.fire;
    const pace = p.sprinting ? speed.sprint : cmd.aim ? speed.walk : speed.run;
    v.x = approach(v.x, wx * pace, 30 * dt); v.z = approach(v.z, wz * pace, 30 * dt); v.y = 0;
    let x = at.x + v.x * dt, z = at.z + v.z * dt;
    if (!nav.open(x, z) && nav.open(at.x, at.z)) { if (nav.open(x, at.z)) z = at.z; else if (nav.open(at.x, z)) x = at.x; else { x = at.x; z = at.z; } }
    at.x = x; at.z = z;
    const floor = nav.height(x, z);
    // Falling is quick; climbing something else's roof is not allowed.
    at.y = at.y > floor + 0.5 ? Math.max(floor, at.y - 14 * dt) : floor;
    p.state = 'ground'; p.floorNormal.x = p.floorNormal.z = 0; p.floorNormal.y = 1; p.takeoffY = p.peakY = at.y; p.sinceGround = 0; p.jumped = false;
    const moving = Math.hypot(v.x, v.z) > 0.3;
    p.yaw += angleTo(p.yaw, p.aiming || p.weapon.hot > 0 || !moving ? cmd.yaw : Math.atan2(v.x, v.z)) * clamp(8 * dt, 0, 1);
    p.body.place(at);
    if (storm.beyond(at) > 60) p.lost = true;
  }
}
const IDLE = { moveX: 0, moveZ: 0, yaw: 0, pitch: 0, jump: false, sprint: false, crouch: false, aim: false, fire: false, reload: false, aimAt: null, shootAt: null };
export { STEP };
