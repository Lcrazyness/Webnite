// Any gun: ammo, timing, spread and what each shot hits. The numbers live in config/weapons.json.
import config from '../../config/combat.json' with { type: 'json' };
import guns from '../../config/weapons.json' with { type: 'json' };
import movement from '../../config/movement.json' with { type: 'json' };
import { clamp, lerp } from '../sim/math.js';
import { RAPIER } from '../world/physics.js';

const RAD = Math.PI / 180, specs = new Map();

/** Everything about one gun at one rarity. */
export function specOf(type, rarity = 1) {
  const key = `${type}${rarity}`;
  if (!specs.has(key)) {
    const r = guns.types[type].rarities.length ? guns.rarities[rarity] : { damage: 1, reload: 1, spread: 1 }, base = { ...guns.base, ...guns.types[type] };
    specs.set(key, { ...base, type, rarity, damage: base.damage * r.damage, reloadSeconds: base.reloadSeconds * r.reload, hip: base.hip * r.spread, aim: base.aim * r.spread });
  }
  return specs.get(key);
}

/** Where shots leave from: the eyes, so a player can shoot whatever they can see. */
export const eyeHeight = (player) => player.body.height - 0.2;

export class Weapon {
  /**
   * @param {() => number} random Seeded, so a fight can be replayed.
   * @param {null | {type: string, rarity: number, ammo: number}} item The gun in hand. Its loaded ammo stays with it.
   * @param {null | Record<string, number>} reserve Spare ammo by kind, or null for endless.
   */
  constructor(world, random, item = { type: 'rivet', rarity: 1, ammo: 30 }, reserve = null) {
    this.world = world;
    this.random = random;
    this.reserve = reserve;
    this.ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
    this.shots = this.hits = this.heads = 0;
    this.equip(item);
    this.reset();
  }

  /** Take another gun in hand, or none. */
  equip(item) {
    this.item = item;
    this.spec = item ? specOf(item.type, item.rarity) : null;
    this.reload = this.bloom = this.hot = 0;
    this.wait = this.wait > 0 ? this.wait : 0;
    this.reloadHeld = false;
    this.fireHeld = true; // The press that chose this gun must not fire it.
  }

  reset() {
    if (this.item) this.item.ammo = this.spec.magazine;
    this.wait = this.reload = this.bloom = this.hot = 0;
    this.reloadHeld = this.fireHeld = false;
    this.shots = this.hits = this.heads = 0;
  }

  get ammo() { return this.item?.ammo ?? 0; }
  set ammo(n) { if (this.item) this.item.ammo = n; }
  get spare() { return !this.item ? 0 : this.reserve ? this.reserve[this.spec.ammo] : Infinity; }
  get reloading() { return this.reload > 0; }
  /** 0 to 1 through the current reload. */
  get reloaded() { return this.reload > 0 ? 1 - this.reload / this.spec.reloadSeconds : 1; }

  /** Current spread in degrees, the half-angle of the cone. */
  spreadOf(player) {
    const g = this.spec;
    if (g.scope && player.aiming) return 0; // Through a scope the shot goes exactly where the cross is.
    let s = player.aiming ? g.aim : g.hip;
    if (player.state === 'air' || player.state === 'swing') s += g.air * (g.scope ? 1.5 : 1);
    else if (player.crouched) s *= g.crouch;
    return s + g.moving * clamp(player.flatSpeed / movement.speed.sprint, 0, 1) * (player.aiming ? 0.6 : 1) + this.bloom;
  }

  static canUse(player) { return player.alive && !player.knocked && !['mantle', 'swim', 'dive', 'glide', 'down', 'ride'].includes(player.state); }

  startReload(player) {
    if (this.reload > 0 || this.item.ammo >= this.spec.magazine || this.spare <= 0) return;
    this.reload = this.spec.reloadSeconds;
    player.events.emit('weaponReloading', { player });
  }

  step(player, cmd, dt) {
    this.wait = Math.max(0, this.wait - dt);
    this.hot = Math.max(0, this.hot - dt);
    if (!this.item) return;
    const g = this.spec;
    this.bloom = Math.max(0, this.bloom - g.recover * dt * (this.wait > 0 ? 0.15 : 1));
    if (!Weapon.canUse(player)) { this.reload = 0; return; }
    const pressed = cmd.fire && !this.fireHeld;
    if (!cmd.fire) this.fireHeld = false;
    if (this.reload > 0) {
      // Shotguns with shells in them can cut a reload short.
      if (pressed && g.class === 'shotgun' && this.item.ammo > 0) this.reload = 0;
      else {
        this.reload -= dt;
        if (this.reload <= 0) {
          this.reload = 0;
          const want = Math.min(g.magazine - this.item.ammo, this.spare);
          this.item.ammo += want;
          if (this.reserve) this.reserve[g.ammo] -= want;
          player.events.emit('weaponReloaded', { player });
        }
        return;
      }
    }
    if (cmd.reload && !this.reloadHeld) this.startReload(player);
    this.reloadHeld = cmd.reload;
    if (!cmd.fire || this.reload > 0) return;
    this.hot = 0.7;
    if (this.wait > 0 || (!g.auto && !pressed)) return;
    this.fireHeld = true;
    if (this.item.ammo <= 0) { this.startReload(player); if (!this.reloading) { this.wait = 0.35; player.events.emit('weaponEmpty', { player }); } return; }
    this.#shoot(player, cmd);
    this.item.ammo--;
    this.wait += 1 / g.perSecond;
    this.bloom = Math.min(this.bloom + g.perShot, g.most);
    if (this.item.ammo === 0) this.startReload(player);
  }

  /** What a straight line from the player's eyes toward `dir` meets first: players, solid things, and leaves or trim (`cover`). `owner` is set for loose things. */
  trace(player, dir, range = this.spec?.range ?? 90) {
    this.ray.origin = { x: player.position.x, y: player.position.y + eyeHeight(player), z: player.position.z };
    this.ray.dir = dir;
    const hit = this.world.castRayAndGetNormal(this.ray, range, true, undefined, undefined, player.body.collider);
    return this.cover?.ray(this.ray.origin, dir, hit ? hit.timeOfImpact : range, !player.brain) ?? hit;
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
    const g = this.spec, d = Weapon.direction(player, cmd.shootAt), cone = Math.tan(this.spreadOf(player) * RAD), total = new Map();
    this.shots++;
    if (g.projectile) { player.events.emit('rocketFired', { player, spec: g, dir: d }); player.events.emit('weaponFired', { player, spec: g, rays: [], to: null, normal: null, target: null, head: false, damage: 0 }); return; }
    const rays = [];
    for (let n = 0; n < g.pellets; n++) {
      // An even scatter inside the spread cone.
      const r = cone * Math.sqrt(this.random()), a = this.random() * Math.PI * 2;
      const flat = Math.hypot(d.x, d.z) || 1, c = Math.cos(a) * r, s = Math.sin(a) * r;
      let x = d.x + (d.z / flat) * c - (d.x / flat) * d.y * s, y = d.y + flat * s, z = d.z - (d.x / flat) * c - (d.z / flat) * d.y * s;
      const l = Math.hypot(x, y, z);
      x /= l; y /= l; z /= l;
      const hit = this.trace(player, { x, y, z }), distance = hit ? hit.timeOfImpact : g.range;
      const from = this.ray.origin, to = { x: from.x + x * distance, y: from.y + y * distance, z: from.z + z * distance };
      const owner = (hit && (hit.owner ?? player.others?.(hit.collider.handle))) || null, target = owner?.health ? owner : null;
      const far = clamp((distance - g.falloffFrom) / (g.falloffTo - g.falloffFrom), 0, 1);
      const shot = { to, normal: hit?.normal ?? null, target, thing: target ? null : owner, head: false, damage: 0 };
      if (target?.alive && !(player.team >= 0 && target.team === player.team)) {
        shot.head = !target.knocked && to.y + (hit.lift ?? 0) > target.position.y + target.body.height - config.headSize;
        shot.damage = g.damage * lerp(1, g.falloffShare, far) * (shot.head ? g.headshot : 1);
        const t = total.get(target) ?? { damage: 0, head: false, distance };
        t.damage += shot.damage; t.head ||= shot.head;
        total.set(target, t);
      } else if (shot.thing) shot.damage = g.damage * g.structure;
      rays.push(shot);
    }
    if (total.size) { this.hits++; if ([...total.values()].some((t) => t.head)) this.heads++; }
    player.events.emit('weaponFired', { player, spec: g, rays, ...rays[0] });
    for (const [target, t] of total) target.hurt(t.damage, { from: player, head: t.head, how: g.type, distance: t.distance });
  }
}
