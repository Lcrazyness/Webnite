// The rivet gun: ammo, timing, spread and what each shot hits.
import config from '../../config/combat.json' with { type: 'json' };
import movement from '../../config/movement.json' with { type: 'json' };
import { clamp, lerp } from '../sim/math.js';
import { RAPIER } from '../world/physics.js';

const rules = config.rivet, { spread } = rules;
const RAD = Math.PI / 180;

/** Where shots leave from: the eyes, so a player can shoot whatever they can see. */
export const eyeHeight = (player) => player.body.height - 0.2;

export class Weapon {
  /** @param {() => number} random Seeded, so a fight can be replayed. */
  constructor(world, random) {
    this.world = world;
    this.random = random;
    this.ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
    this.reset();
  }

  reset() {
    this.ammo = rules.magazine;
    this.wait = this.reload = this.bloom = this.hot = 0;
    this.reloadHeld = false;
    this.shots = this.hits = this.heads = 0;
  }

  get reloading() { return this.reload > 0; }
  /** 0 to 1 through the current reload. */
  get reloaded() { return this.reload > 0 ? 1 - this.reload / rules.reloadSeconds : 1; }

  /** Current spread in degrees, the half-angle of the cone. */
  spreadOf(player) {
    let s = player.aiming ? spread.aim : spread.hip;
    if (player.state === 'air' || player.state === 'swing') s += spread.air;
    else if (player.crouched) s *= spread.crouch;
    return s + spread.moving * clamp(player.flatSpeed / movement.speed.sprint, 0, 1) * (player.aiming ? 0.6 : 1) + this.bloom;
  }

  static canUse(player) { return player.alive && player.state !== 'mantle' && player.state !== 'swim'; }

  startReload(player) {
    if (this.reload > 0 || this.ammo === rules.magazine) return;
    this.reload = rules.reloadSeconds;
    player.events.emit('weaponReloading', { player });
  }

  step(player, cmd, dt) {
    this.wait = Math.max(0, this.wait - dt);
    this.hot = Math.max(0, this.hot - dt);
    this.bloom = Math.max(0, this.bloom - spread.recover * dt * (this.wait > 0 ? 0.15 : 1));
    if (!Weapon.canUse(player)) { this.reload = 0; return; }
    if (this.reload > 0) {
      this.reload -= dt;
      if (this.reload <= 0) { this.reload = 0; this.ammo = rules.magazine; player.events.emit('weaponReloaded', { player }); }
      return;
    }
    if (cmd.reload && !this.reloadHeld) this.startReload(player);
    this.reloadHeld = cmd.reload;
    if (!cmd.fire || this.reload > 0) return;
    this.hot = 0.7;
    if (this.wait > 0) return;
    if (this.ammo <= 0) { this.startReload(player); return; }
    this.#shoot(player, cmd);
    this.ammo--;
    this.wait += 1 / rules.perSecond;
    this.bloom = Math.min(this.bloom + spread.perShot, spread.most);
    if (this.ammo === 0) this.startReload(player);
  }

  /** What a straight line from the player's eyes toward `aimAt` meets first, players included. */
  trace(player, dir, range = rules.range) {
    this.ray.origin = { x: player.position.x, y: player.position.y + eyeHeight(player), z: player.position.z };
    this.ray.dir = dir;
    return this.world.castRayAndGetNormal(this.ray, range, true, undefined, undefined, player.body.collider);
  }

  static direction(player, aimAt) {
    if (!aimAt) {
      const c = Math.cos(player.pitch);
      return { x: Math.sin(player.lookYaw) * c, y: Math.sin(player.pitch), z: Math.cos(player.lookYaw) * c };
    }
    const x = aimAt.x - player.position.x, y = aimAt.y - player.position.y - eyeHeight(player), z = aimAt.z - player.position.z, l = Math.hypot(x, y, z) || 1;
    return { x: x / l, y: y / l, z: z / l };
  }

  #shoot(player, cmd) {
    const d = Weapon.direction(player, cmd.shootAt);
    // An even scatter inside the spread cone.
    const r = Math.tan(this.spreadOf(player) * RAD) * Math.sqrt(this.random()), a = this.random() * Math.PI * 2;
    const flat = Math.hypot(d.x, d.z) || 1, c = Math.cos(a) * r, s = Math.sin(a) * r;
    let x = d.x + (d.z / flat) * c - (d.x / flat) * d.y * s, y = d.y + flat * s, z = d.z - (d.x / flat) * c - (d.z / flat) * d.y * s;
    const l = Math.hypot(x, y, z);
    x /= l; y /= l; z /= l;
    const hit = this.trace(player, { x, y, z }), distance = hit ? hit.timeOfImpact : rules.range;
    const from = this.ray.origin, to = { x: from.x + x * distance, y: from.y + y * distance, z: from.z + z * distance };
    const target = hit && player.others?.(hit.collider.handle);
    this.shots++;
    const shot = { player, to, normal: hit?.normal ?? null, target: target ?? null, head: false, damage: 0 };
    if (target?.alive) {
      shot.head = to.y > target.position.y + target.body.height - config.headSize;
      const far = clamp((distance - rules.falloffFrom) / (rules.falloffTo - rules.falloffFrom), 0, 1);
      shot.damage = rules.damage * lerp(1, rules.falloffShare, far) * (shot.head ? config.headshot : 1);
      this.hits++;
      if (shot.head) this.heads++;
    }
    player.events.emit('weaponFired', shot);
    if (shot.damage) target.hurt(shot.damage, { from: player, head: shot.head });
  }
}
