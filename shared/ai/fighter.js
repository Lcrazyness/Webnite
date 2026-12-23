// A bot that fights. It plays through the same commands as a person: it looks, walks and pulls the trigger.
import config from '../../config/combat.json' with { type: 'json' };
import { eyeHeight } from '../rules/weapon.js';
import { emptyCommand } from '../rules/player.js';
import { angleTo, approach, clamp } from '../sim/math.js';
import { STEP } from '../sim/simulation.js';
import { Senses } from './senses.js';

const RAD = Math.PI / 180;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Fighter {
  /** @param {{player: object, foe: object, nav: import('./nav.js').Nav, events: object, ability: object, persona: object, random: () => number}} parts */
  constructor({ player, foe, foes = [foe], nav, events, ability, persona, random }) {
    foe ??= foes[0];
    /** Everyone on the other side. `foe` is the one being fought now. */
    this.foes = foes; this.pick = random() * 0.4;
    Object.assign(this, { player, foe, nav, ability, persona, random });
    this.command = emptyCommand();
    this.senses = new Senses(player, foe, ability);
    this.stops = [
      events.on('weaponFired', ({ player: who }) => { if (foes.includes(who) && !this.senses.aware && flat(who.position, player.position) < 45) { this.face(who); this.senses.hear(who.position, 5, random); } }),
      events.on('playerHurt', ({ player: who, from }) => { if (who === player && foes.includes(from)) { this.bitten = from; if (!this.senses.aware) this.face(from); this.senses.hear(from.position, 2.5, random); this.stung = 1; } }),
    ];
    this.reset();
  }

  /** Turn to another opponent. */
  face(foe) { if (this.foe === foe) return; this.foe = foe; this.senses.foe = foe; this.senses.reset(); }

  /** With several opponents: the nearest one in sight, then whoever just hurt me. Sticks with a choice unless another is clearly better. */
  #pickFoe() {
    const { player, senses } = this, p = player.position, eye = { x: p.x, y: p.y + eyeHeight(player), z: p.z };
    let best = null, low = Infinity;
    for (const f of this.foes) {
      if (!f.alive) continue;
      const at = f.position, d = flat(at, p), seen = senses.clear(eye, { x: at.x, y: at.y + f.body.height - 0.2, z: at.z });
      const cost = d + (seen ? 0 : 24) - (f === this.foe ? 5 : 0) - (f === this.bitten && this.stung > 0 ? 7 : 0) + f.health.share * 5;
      if (cost < low) { low = cost; best = f; }
    }
    if (best) this.face(best);
  }

  dispose() { for (const stop of this.stops) stop(); }

  reset() {
    this.senses.reset();
    Object.assign(this.command, emptyCommand());
    this.yaw = this.player.yaw; this.pitch = 0;
    this.path = []; this.goal = null;
    this.think = 0; this.stung = 0; this.stuck = 0;
    this.side = this.random() < 0.5 ? -1 : 1; this.sideTime = 0;
    this.bursting = false; this.trigger = 0;
    this.slide = this.hop = 0;
    this.wobble = { x: 0, y: 0, tx: 0, ty: 0, time: 0 };
    this.settled = 0; this.aimHead = false; this.search = this.yaw;
  }

  /** Hurt, reloading or patient bots want something solid between them and the other player. */
  get hiding() {
    const { player, persona } = this, w = player.weapon;
    if (w.reloading) return persona.cover > 0.25;
    return player.health.share < 0.55 - persona.nerve * 0.45 && persona.cover > 0.3 && this.stung > 0;
  }

  #chooseGoal() {
    const { player, persona, senses, random, nav } = this, p = player.position, foe = senses.known, hide = this.hiding;
    let best = null, bestScore = -Infinity;
    for (let i = 0; i < 26; i++) {
      const spot = nav.spots[Math.floor(random() * nav.spots.length)], walk = flat(spot, p);
      let score = random() * 0.25;
      if (!foe) score -= Math.abs(walk - 14) * 0.03;
      else {
        const d = flat(spot, foe), eye = { x: foe.x, y: foe.y + 1.5, z: foe.z };
        const standing = senses.clear({ x: spot.x, y: spot.y + 1.55, z: spot.z }, eye), crouching = standing && senses.clear({ x: spot.x, y: spot.y + 0.9, z: spot.z }, eye);
        const gap = (d - persona.range) / persona.range; // Too close is worse than too far.
        score -= (gap < 0 ? -gap * 2.4 : gap * 1.2) + walk * (hide ? 0.09 : 0.035);
        if (hide) score += standing ? -1.5 : 1;
        else score += standing ? 0.6 + (crouching ? 0 : persona.cover * 0.8) : -0.5;
        // Come at them from where they are not looking.
        const seenFrom = Math.abs(angleTo(this.foe.lookYaw, Math.atan2(spot.x - foe.x, spot.z - foe.z))) / Math.PI;
        score += persona.flank * seenFrom * 0.9;
        if (walk < 3) score -= persona.roam * 0.5;
      }
      if (score > bestScore) { bestScore = score; best = spot; }
    }
    this.goal = best;
    this.path = best ? nav.path(p, best) : [];
    if (this.path.length) this.path.shift();
    this.think = (hide ? 0.7 : 1.1 + (1 - persona.roam) * 2.2) * (0.7 + random() * 0.6);
  }

  /** Direction along the path, or null once there. */
  #along() {
    const p = this.player.position;
    while (this.path.length && flat(this.path[0], p) < (this.path.length > 1 ? 0.45 : 0.7)) this.path.shift();
    if (!this.path.length) return null;
    const d = flat(this.path[0], p) || 1;
    return { x: (this.path[0].x - p.x) / d, z: (this.path[0].z - p.z) / d };
  }

  #look(dt, along) {
    const { player, senses, ability, persona, random, wobble } = this, p = player.position, foe = senses.known;
    let yaw = this.yaw, pitch = 0, far = 10;
    if (foe && (senses.aware || senses.age < 2.5 || !along)) {
      far = Math.max(1, flat(foe, p));
      const high = foe.y + foe.height * (this.aimHead ? 0.92 : 0.62);
      yaw = Math.atan2(foe.x - p.x, foe.z - p.z);
      pitch = Math.atan2(high - p.y - eyeHeight(player), far);
    } else if (along) yaw = Math.atan2(along.x, along.z) + Math.sin(senses.tick * 0.02) * 0.5;
    else yaw = this.search + Math.sin(senses.tick * 0.018) * 1.2;

    // Hands are never still: the error wanders, and is worst just after spotting someone or while moving fast.
    wobble.time -= dt;
    if (wobble.time <= 0) {
      const size = ability.aimErrorDegrees * persona.steady * RAD * (1 + 0.9 * Math.exp(-this.settled * 1.6)) * (0.8 + player.flatSpeed * 0.05) * (player.aiming ? 0.75 : 1);
      const a = random() * Math.PI * 2, r = Math.sqrt(random()) * size;
      wobble.tx = Math.cos(a) * r; wobble.ty = Math.sin(a) * r * 0.6;
      wobble.time = 0.18 + random() * 0.3;
    }
    wobble.x += (wobble.tx - wobble.x) * Math.min(1, 7 * dt);
    wobble.y += (wobble.ty - wobble.y) * Math.min(1, 7 * dt);
    this.settled = senses.aware ? this.settled + dt : 0;

    const off = angleTo(this.yaw, yaw), most = ability.turnRate * dt;
    this.yaw += clamp(off * Math.min(1, ability.turnRate * 2.2 * dt), -most, most);
    this.pitch = approach(this.pitch, clamp(pitch, -1.2, 1.2), most * 0.7);
    return { far, off: Math.abs(off) };
  }

  #shoot(dt, { far, off }) {
    const { player, senses, persona, random, command, ability } = this, w = player.weapon;
    this.trigger -= dt;
    command.fire = false;
    if (!senses.aware) { this.bursting = false; this.trigger = Math.min(this.trigger, 0.1); return; }
    if (this.trigger <= 0) {
      this.bursting = !this.bursting;
      this.trigger = (this.bursting ? persona.burst : persona.pause) * (0.6 + random() * 0.8);
      if (this.bursting) this.aimHead = random() < ability.headShare;
    }
    // A target this close to the sights is worth a shot.
    command.fire = this.bursting && off < Math.atan(0.9 / far) + 3 * RAD && w.ammo > 0;
  }

  /** @returns {import('../rules/player.js').Command} */
  step(frozen = false) {
    const { player, foe, senses, persona, ability, random, command } = this, dt = STEP, p = player.position;
    if (frozen || !player.alive) { Object.assign(command, emptyCommand(), { yaw: this.yaw }); return command; }
    if (this.foes.length > 1 && (this.pick -= dt) <= 0) { this.pick = foe.alive ? 0.45 : 0.15; this.#pickFoe(); }
    senses.update(dt, this.yaw);
    this.stung = Math.max(0, this.stung - dt * 0.35);
    this.think -= dt;
    if (this.think <= 0 || (senses.aware && !this.wasAware)) this.#chooseGoal();
    this.wasAware = senses.aware;

    const along = this.#along(), sight = this.#look(dt, along), fighting = senses.aware && this.foe.alive;
    this.#shoot(dt, sight);
    let x = 0, z = 0;
    if (along) { x = along.x; z = along.z; }
    if (fighting) {
      // Side-steps make a harder target. Better players do it more.
      this.sideTime -= dt;
      if (this.sideTime <= 0) {
        this.side = -this.side;
        this.sideTime = persona.strafe * (0.55 + random() * 0.9);
        if (random() < persona.jump * ability.dodge) this.hop = 0.1;
      }
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw), weight = ability.dodge * (along ? 0.65 : 1);
      x = x * (1 - weight * 0.5) + -c * this.side * weight; z = z * (1 - weight * 0.5) + s * this.side * weight;
      // Do not back into a wall or off the deck.
      const l = Math.hypot(x, z);
      if (l > 0.05 && player.body.cast({ x: p.x, y: p.y + 0.6, z: p.z }, { x: x / l, y: 0, z: z / l }, 0.9)) this.sideTime = 0;
    }
    const l = Math.hypot(x, z), amount = Math.min(1, l);
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    if (l > 0.05) { x /= l; z /= l; } else x = z = 0;
    const left = this.path.length ? flat(this.path.at(-1), p) : 0;
    command.moveZ = (x * s + z * c) * amount;
    command.moveX = (z * s - x * c) * amount;
    command.sprint = !fighting && left > 4;
    command.aim = fighting && sight.far > 6 && random() < 0.98 ? persona.aims * ability.patienceToAim > 0.45 || (command.aim && persona.aims > 0.3) : false;

    // Slide into the open, crouch behind low cover while waiting.
    if (this.slide <= 0 && player.state === 'ground' && !player.crouched && player.flatSpeed > 5 && left > 4 && random() < persona.slide * dt * (fighting || this.stung > 0.6 ? 2.4 : 0.8)) this.slide = 0.65;
    this.slide -= dt;
    const low = fighting && l < 0.6 && !this.bursting ? persona.crouch : 0;
    command.crouch = this.slide > 0 || (low > 0.2 && !along) || (player.weapon.reloading && persona.crouch > 0.2 && !along);

    // Bumped into something: hop, then think again.
    this.stuck = l > 0.3 && player.flatSpeed < 0.6 ? this.stuck + dt : 0;
    if (this.stuck > 0.5) { this.hop = 0.25; this.think = 0; this.side = -this.side; this.stuck = 0; }
    this.hop -= dt;
    command.jump = this.hop > 0;

    command.reload = !fighting && player.weapon.ammo < player.weapon.spec.magazine * 0.5 && senses.age > 0.8;
    command.yaw = this.yaw + this.wobble.x;
    command.pitch = this.pitch + this.wobble.y;
    command.shootAt = command.aimAt = null; // Shoots where it looks, errors and all.
    return command;
  }
}
