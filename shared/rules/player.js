// Player movement: the only code that decides where a player is. No rendering here.
import config from '../../config/movement.json' with { type: 'json' };
import { angleTo, approach, clamp, lerp } from '../sim/math.js';
import { Body } from './body.js';
import combat from '../../config/combat.json' with { type: 'json' };
import royale from '../../config/royale.json' with { type: 'json' };
import { Health } from './health.js';
import { Grapple } from './grapple.js';
import { findLedge, stepMantle } from './mantle.js';
import { Swimming } from './swim.js';

const { knock, drop } = royale;
const { speed, ground, air, jump, slide, landing, swim, body: size } = config;
const JUMP_SPEED = Math.sqrt(2 * air.gravity * jump.height);

/**
 * One step of player input. Move axes are relative to `yaw`, the direction the camera looks.
 * @typedef {{moveX: number, moveZ: number, yaw: number, pitch: number, jump: boolean, sprint: boolean, crouch: boolean, aim: boolean, walk: boolean, grapple: boolean,
 * fire: boolean, reload: boolean, aimAt: null | {x: number, y: number, z: number}, shootAt: null | {x: number, y: number, z: number}}} Command
 * `aimAt` is where the hook should go and `shootAt` the point under the crosshair.
 */
export const emptyCommand = () => ({ moveX: 0, moveZ: 0, yaw: 0, pitch: 0, jump: false, sprint: false, crouch: false, aim: false, walk: false, grapple: false, fire: false, reload: false, aimAt: null, shootAt: null });

export class Player {
  /** @param {string} id */
  constructor(id, world, events, spawn, water = { height: -Infinity }) {
    this.id = id;
    this.events = events;
    this.position = { x: spawn.position[0], y: spawn.position[1] + 0.02, z: spawn.position[2] };
    this.velocity = { x: 0, y: 0, z: 0 };
    this.yaw = this.lookYaw = spawn.yaw;
    this.pitch = 0;
    this.body = new Body(world, this.position);
    this.water = water;
    this.grapple = new Grapple(world);
    this.swimming = new Swimming();
    this.health = new Health();
    /** @type {null | import('./weapon.js').Weapon} */
    this.weapon = null;
    /** Players on the same team cannot hurt each other. -1 is no team. */
    this.team = -1;
    /** With a standing teammate, a player is knocked instead of eliminated. */
    this.canBeKnocked = () => false;
    this.knocked = false;
    this.safe = false; // True for bystanders, who cannot be hurt.
    /** @type {'ground'|'air'|'slide'|'mantle'|'swing'|'swim'|'down'|'dive'|'glide'} */
    this.state = 'air';
    this.crouched = this.sprinting = this.aiming = false;
    this.climb = null;
    this.slideTime = 0;
    this.sinceGround = 0;
    this.sinceJumpPress = Infinity;
    this.sinceSlideBoost = Infinity;
    this.jumped = false;
    this.jumpHeld = this.crouchHeld = false;
    this.takeoffY = this.peakY = this.position.y;
    this.floorNormal = { x: 0, y: 1, z: 0 };
  }

  get flatSpeed() { return Math.hypot(this.velocity.x, this.velocity.z); }

  /** How far the feet are below the surface. */
  get depth() { return this.water.height - this.position.y; }

  get alive() { return this.health.alive; }

  /** Lose health. `from` is whoever did it, or null for falls and drowning. */
  hurt(amount, { from = null, head = false, pierce = false, how = '', distance = 0 } = {}) {
    if (this.safe || !this.alive) return;
    const { taken, broke } = this.health.hurt(amount, pierce);
    this.events.emit('playerHurt', { player: this, from, head, taken, broke, how });
    if (this.alive) return;
    const knocks = !this.knocked && this.canBeKnocked();
    this.grapple.drop();
    this.state = 'down';
    this.climb = null;
    this.aiming = this.sprinting = false;
    if (knocks) {
      this.knocked = true;
      this.health.now = knock.health;
      this.body.resize(this.position, size.slideHeight);
      this.events.emit('playerKnocked', { player: this, from, head, how });
      return;
    }
    this.knocked = false;
    this.body.collider.setEnabled(false);
    this.events.emit('playerFell', { player: this, from, head, how, distance });
  }

  /** Back on your feet after being knocked. */
  revive() {
    if (!this.knocked || !this.alive) return;
    this.knocked = false;
    this.health.now = knock.reviveHealth;
    this.state = 'air';
    this.peakY = this.takeoffY = this.position.y;
    this.crouched = false;
    this.body.resize(this.position, size.standHeight);
    this.events.emit('playerRevived', { player: this });
  }

  /** Leave the airship. */
  skydive([x, y, z], yaw, vx, vz) {
    this.teleport([x, y, z], yaw);
    Object.assign(this.velocity, { x: vx, y: -4, z: vz });
    this.state = 'dive';
  }

  /** Falling, first fast and then under a glider. `above` is the height of the ground. */
  #stepSky(cmd, wx, wz, amount, dt) {
    const v = this.velocity, p = this.position, low = this.body.floor(p.x, p.y, p.z, drop.openHeight);
    const near = !!low || p.y - this.water.height < drop.openHeight;
    if (this.state === 'dive' && (near || (cmd.jump && this.sinceJumpPress === 0))) { this.state = 'glide'; this.sinceJumpPress = Infinity; this.events.emit('gliderOpened', { player: this }); }
    else if (this.state === 'glide' && !near && this.sinceJumpPress === 0) { this.state = 'dive'; this.sinceJumpPress = Infinity; }
    const r = this.state === 'dive' ? drop.dive : drop.chute, steep = clamp(-cmd.pitch / 1.1, 0, 1) * (cmd.moveZ > 0 ? 1 : 0);
    const pace = r.glide * amount * (1 - steep * 0.45);
    this.#accelerate(wx * pace, wz * pace, 16 * dt);
    v.y = approach(v.y, -lerp(r.fall, r.steep, steep), (this.state === 'glide' ? 60 : 14) * dt);
    this.peakY = this.takeoffY = p.y;
    if (this.body.fly(p, v.x * dt, v.y * dt, v.z * dt).grounded || this.depth > swim.enterDepth) {
      this.state = 'ground'; v.y = 0; this.peakY = p.y; this.sinceGround = 0; this.jumped = false;
      this.events.emit('playerTouchedDown', { player: this });
    }
  }

  /** Full health, armor and ammo. */
  refresh() {
    this.health.reset();
    this.knocked = false;
    this.weapon?.reset();
    this.body.collider.setEnabled(true);
  }

  /** Put the player somewhere, standing still. */
  teleport([x, y, z], yaw = this.yaw) {
    Object.assign(this.position, { x, y: y + 0.02, z });
    Object.assign(this.velocity, { x: 0, y: 0, z: 0 });
    this.yaw = yaw;
    this.state = 'air';
    this.climb = null;
    this.crouched = this.jumped = false;
    this.peakY = this.takeoffY = this.position.y;
    this.grapple.reset();
    this.swimming.reset();
    this.body.resize(this.position, size.standHeight);
    this.body.place(this.position);
  }

  /** @param {Command} cmd @param {number} dt */
  step(cmd, dt) {
    this.sinceJumpPress = cmd.jump && !this.jumpHeld ? 0 : this.sinceJumpPress + dt;
    const crouchPressed = cmd.crouch && !this.crouchHeld;
    this.jumpHeld = cmd.jump;
    this.crouchHeld = cmd.crouch;
    this.sinceSlideBoost += dt;
    this.lookYaw = cmd.yaw;
    this.pitch = cmd.pitch;
    this.aiming = cmd.aim && !this.knocked;

    if (!this.alive) return this.#stepDown(dt);
    if (this.knocked) return this.#crawl(cmd, dt);
    this.weapon?.step(this, cmd, dt);
    if (this.state !== 'swim') this.swimming.breathe(this, dt);
    if (this.swimming.breath <= 0 && this.swimming.diving) this.hurt(combat.drownPerSecond * dt, { pierce: true });
    if (!this.alive) return;
    if (this.state === 'mantle') { this.grapple.cool(dt); return this.#stepMantle(dt); }

    // Wish direction in world space. Forward is where the camera looks.
    const amount = Math.min(1, Math.hypot(cmd.moveX, cmd.moveZ));
    const sin = Math.sin(cmd.yaw), cos = Math.cos(cmd.yaw);
    let wx = sin * cmd.moveZ - cos * cmd.moveX, wz = cos * cmd.moveZ + sin * cmd.moveX;
    const wl = Math.hypot(wx, wz);
    if (wl > 1e-4) { wx /= wl; wz /= wl; } else wx = wz = 0;

    if (this.state === 'dive' || this.state === 'glide') { this.#stepSky(cmd, wx, wz, amount, dt); this.#turn(wx, wz, wl > 1e-4, dt); return; }

    if (this.canGrapple !== false) this.grapple.step(this, cmd, dt);
    if (this.state === 'swing') {
      if (this.sinceJumpPress === 0) { this.sinceJumpPress = Infinity; this.grapple.release(this, true); } else this.grapple.swing(this, wx, wz, amount, dt);
      this.#turn(wx, wz, wl > 1e-4, dt);
      return;
    }
    if (this.state !== 'swim' && this.depth > swim.enterDepth) this.swimming.enter(this);
    if (this.state === 'swim') {
      if (cmd.jump && !this.swimming.diving && this.#tryMantle(...(wl > 1e-4 ? [wx, wz] : [Math.sin(this.yaw), Math.cos(this.yaw)]), swim.climbReach)) return;
      this.swimming.step(this, cmd, wx, wz, amount, dt);
      this.#turn(wx, wz, wl > 1e-4, dt);
      return;
    }

    if (this.state === 'air') this.#stepAir(wx, wz, amount, dt);
    else {
      if (this.state === 'ground') this.#stepGround(cmd, wx, wz, amount, crouchPressed, dt);
      if (this.state === 'slide') this.#stepSlide(cmd, wx, wz, dt);
    }
    this.#tryJump(cmd);
    if (cmd.jump && this.state === 'air') {
      const facing = wl > 1e-4 ? [wx, wz] : [Math.sin(this.yaw), Math.cos(this.yaw)];
      if (this.#tryMantle(...facing)) return;
    }
    this.#moveBody(dt);
    this.#turn(wx, wz, wl > 1e-4, dt);
  }

  #stepGround(cmd, wx, wz, amount, crouchPressed, dt) {
    const v = this.velocity;
    const forward = wx * Math.sin(cmd.yaw) + wz * Math.cos(cmd.yaw);
    this.sprinting = cmd.sprint && !cmd.aim && !(cmd.fire && this.weapon) && !this.crouched && amount > 0.5 && forward > 0.3;
    if (crouchPressed && !this.crouched && this.flatSpeed >= slide.minEntrySpeed) return this.#startSlide();

    if (cmd.crouch) this.crouched = true;
    else if (this.crouched && this.body.fits(this.position, size.standHeight)) this.crouched = false;
    this.body.resize(this.position, this.crouched ? size.crouchHeight : size.standHeight);

    const top = this.crouched ? speed.crouch : this.sprinting ? speed.sprint : cmd.aim || cmd.walk ? speed.walk : speed.run;
    const rate = amount > 0 ? ground.acceleration : ground.braking;
    const pace = amount * lerp(1, swim.wadeShare, clamp(this.depth / swim.leaveDepth, 0, 1)); // Wading is slower.
    this.#accelerate(wx * top * pace, wz * top * pace, rate * dt);
    v.y = 0;
  }

  #stepAir(wx, wz, amount, dt) {
    this.sprinting = false;
    // Steer without losing momentum: the target keeps whatever speed was carried in.
    if (amount > 0) {
      const top = Math.max(this.flatSpeed, speed.run * amount);
      this.#accelerate(wx * top, wz * top, ground.acceleration * air.controlShare * dt);
    }
  }

  #startSlide() {
    const v = this.velocity, now = this.flatSpeed;
    const boosted = this.sinceSlideBoost >= slide.boostCooldownSeconds;
    const to = boosted ? Math.max(now, slide.startSpeed) : now;
    v.x *= to / now; v.z *= to / now;
    if (boosted) this.sinceSlideBoost = 0;
    this.state = 'slide';
    this.slideTime = 0;
    this.sprinting = false;
    this.crouched = true;
    this.body.resize(this.position, size.slideHeight);
    this.events.emit('playerSlid', { player: this });
  }

  #stepSlide(cmd, wx, wz, dt) {
    const v = this.velocity, n = this.floorNormal;
    const now = this.flatSpeed || 0.001, dx = v.x / now, dz = v.z / now;
    // How steeply the floor falls away along the slide; positive means downhill.
    const downhill = (n.x * dx + n.z * dz) / Math.max(n.y, 0.3);
    if (downhill < 0.08) this.slideTime += dt * (downhill < -0.08 ? 1.6 : 1);
    const fade = (slide.startSpeed - slide.endSpeed) / slide.seconds;
    let next = now + (downhill > 0.08 ? downhill * slide.downhillAcceleration : -fade) * dt;
    next = Math.min(next, slide.maxSpeed);
    const turn = clamp(angleTo(Math.atan2(dx, dz), Math.atan2(wx, wz)), -1, 1) * (wx || wz ? 1 : 0) * slide.steerRate * dt;
    const s = Math.sin(turn), c = Math.cos(turn);
    v.x = (dx * c + dz * s) * next;
    v.z = (dz * c - dx * s) * next;
    if (next <= slide.endSpeed || this.slideTime >= slide.seconds || !cmd.crouch) {
      const canStand = this.body.fits(this.position, size.standHeight);
      if (cmd.crouch || !canStand) {
        // Keep gliding under a beam rather than stopping where nobody can stand.
        if (!canStand && next > speed.crouch && !this.body.fits(this.position, size.crouchHeight)) return;
        this.crouched = true;
        this.body.resize(this.position, size.crouchHeight);
      } else { this.crouched = false; this.body.resize(this.position, size.standHeight); }
      this.state = 'ground';
    }
  }

  #tryJump(cmd) {
    const grounded = this.state === 'ground' || this.state === 'slide';
    const late = this.state === 'air' && !this.jumped && this.sinceGround <= jump.coyoteSeconds;
    if (this.sinceJumpPress > jump.bufferSeconds || !(grounded || late)) return;
    if (!this.body.fits(this.position, size.standHeight)) return;
    const fromSlide = this.state === 'slide';
    this.velocity.y = JUMP_SPEED;
    this.state = 'air';
    this.jumped = true;
    this.crouched = false;
    this.sinceJumpPress = Infinity;
    this.takeoffY = this.peakY = this.position.y;
    this.body.resize(this.position, size.standHeight);
    this.events.emit('playerJumped', { player: this, fromSlide });
  }

  #tryMantle(dx, dz, extra = 0) {
    const climb = findLedge(this.body, this.position, extra ? this.position.y : this.takeoffY, dx, dz, extra);
    if (!climb) return false;
    this.climb = climb;
    this.grapple.drop();
    this.state = 'mantle';
    this.sinceJumpPress = Infinity;
    this.body.resize(this.position, size.crouchHeight);
    this.events.emit('playerMantled', { player: this, height: climb.height });
    return true;
  }

  #stepMantle(dt) {
    const { climb } = this;
    this.yaw += angleTo(this.yaw, Math.atan2(climb.wall.x, climb.wall.z)) * Math.min(1, 18 * dt);
    const done = stepMantle(climb, this.position, dt);
    this.body.place(this.position);
    if (!done) return;
    this.velocity = { x: climb.wall.x * config.mantle.exitSpeed, y: 0, z: climb.wall.z * config.mantle.exitSpeed };
    this.climb = null;
    this.state = 'ground';
    this.jumped = false;
    this.sinceGround = 0;
    this.peakY = this.takeoffY = this.position.y;
    this.crouched = !this.body.fits(this.position, size.standHeight);
    this.body.resize(this.position, this.crouched ? size.crouchHeight : size.standHeight);
  }

  /** Apply velocity, then work out what we are standing on. */
  #moveBody(dt) {
    const v = this.velocity, wasGrounded = this.state !== 'air', p = this.position;
    const { x, z } = p;
    let grounded;
    if (wasGrounded) {
      // Climbing costs a little pace; going down is free.
      const n = this.floorNormal, now = this.flatSpeed || 1;
      const uphill = Math.max(0, -(n.x * v.x + n.z * v.z) / now);
      const pace = (1 - uphill * 0.35) * dt;
      grounded = this.body.walk(p, v.x * pace, v.z * pace);
      this.#feelWalls((p.x - x) / pace, (p.z - z) / pace, dt);
    } else {
      const dy = v.y * dt - 0.5 * air.gravity * dt * dt;
      v.y = Math.max(v.y - air.gravity * dt, -air.terminalSpeed);
      const moved = this.body.fly(p, v.x * dt, dy, v.z * dt);
      grounded = moved.grounded;
      if (v.y > 0 && moved.y < dy * 0.5) v.y = 0;
      this.#feelWalls(moved.x / dt, moved.z / dt, dt);
    }

    const hit = this.body.floor(p.x, p.y + 0.35, p.z, 0.8);
    if (hit) this.floorNormal = hit.normal;
    this.peakY = Math.max(this.peakY, p.y);
    if (grounded && v.y <= 0.01) {
      if (!wasGrounded) this.#land();
      this.sinceGround = 0;
      this.takeoffY = this.peakY = p.y;
    } else {
      if (wasGrounded) {
        this.state = 'air';
        this.jumped = false;
        v.y = 0;
        this.crouched = false;
        if (this.body.fits(p, size.standHeight)) this.body.resize(p, size.standHeight);
      }
      this.sinceGround += dt;
    }
  }

  /** Lose only the speed that a wall took away, and keep what runs along it. */
  #feelWalls(gotX, gotZ, dt) {
    const v = this.velocity;
    if (Math.hypot(gotX, gotZ) > this.flatSpeed * 0.97) return;
    v.x = approach(v.x, gotX, ground.acceleration * 3 * dt);
    v.z = approach(v.z, gotZ, ground.acceleration * 3 * dt);
  }

  #land() {
    const height = this.peakY - this.position.y;
    const hard = height >= landing.hardHeight;
    this.velocity.y = 0;
    this.state = 'ground';
    this.jumped = false;
    if (hard) { this.velocity.x *= landing.hardSpeedKeep; this.velocity.z *= landing.hardSpeedKeep; }
    // Holding crouch on touchdown flows straight into a slide.
    if (this.crouchHeld && !hard && this.flatSpeed >= slide.minEntrySpeed) this.#startSlide();
    if (height > landing.softHeight) this.events.emit('playerLanded', { player: this, height, hard, hurts: height > landing.damageHeight });
    if (height > combat.fall.from) this.hurt((height - combat.fall.from) * combat.fall.perMeter, { pierce: true });
  }

  /** Knocked out: settle on the floor and stay there. */
  #stepDown(dt) {
    const v = this.velocity;
    const k = Math.exp(-5 * dt);
    v.x *= k; v.z *= k;
    v.y = Math.max(v.y - air.gravity * dt, this.depth > 0.6 ? -0.6 : -air.terminalSpeed);
    if (this.body.fly(this.position, v.x * dt, v.y * dt, v.z * dt).grounded) v.y = 0;
  }

  /** Knocked: creep along and lose health until someone helps. */
  #crawl(cmd, dt) {
    const s = Math.sin(cmd.yaw), c = Math.cos(cmd.yaw), x = s * cmd.moveZ - c * cmd.moveX, z = c * cmd.moveZ + s * cmd.moveX, l = Math.hypot(x, z);
    if (l > 0.1) { this.velocity.x = (x / l) * knock.crawl; this.velocity.z = (z / l) * knock.crawl; this.yaw += angleTo(this.yaw, Math.atan2(x, z)) * Math.min(1, 5 * dt); }
    this.#stepDown(dt);
    this.hurt(knock.bleed * dt, { from: this.knockedBy ?? null, pierce: true, how: 'bled out' });
  }

  #accelerate(tx, tz, step) {
    const v = this.velocity, dx = tx - v.x, dz = tz - v.z, d = Math.hypot(dx, dz);
    const k = d > step ? step / d : 1;
    v.x += dx * k; v.z += dz * k;
  }

  #turn(wx, wz, moving, dt) {
    let target = this.yaw, rate = ground.turnRate;
    if (this.state === 'slide') target = Math.atan2(this.velocity.x, this.velocity.z);
    else if (this.aiming || this.weapon?.hot > 0) { target = this.lookYaw; rate = ground.aimTurnRate; } else if (moving) target = Math.atan2(wx, wz);
    this.yaw += angleTo(this.yaw, target) * (1 - Math.exp(-rate * dt));
  }
}
