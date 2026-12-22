// A battle royale bot. It sees with its eyes, hears gunfire, and plays through the same commands and actions as a person.
import royale from '../../config/royale.json' with { type: 'json' };
import guns from '../../config/weapons.json' with { type: 'json' };
import items from '../../config/items.json' with { type: 'json' };
import { eyeHeight } from '../rules/weapon.js';
import { emptyCommand } from '../rules/player.js';
import { angleTo, approach, clamp } from '../sim/math.js';

const RAD = Math.PI / 180, { sightMeters } = royale.bots;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Best distance for each sort of gun, and how much bots want it. */
const RANGE = { pistol: 14, smg: 10, ar: 32, shotgun: 6, sniper: 80, explosive: 30 }, WANT = { pistol: 1, smg: 3, ar: 4, shotgun: 3, sniper: 2.6, explosive: 3 };
const LOW = { light: 60, medium: 60, heavy: 12, shells: 12, rockets: 2 };

export class Bot {
  /** @param {{match: object, player: object, ability: object, persona: object, skill: number, random: () => number}} parts */
  constructor(parts) {
    Object.assign(this, parts);
    this.player.brain = this;
    this.command = emptyCommand();
    this.command.use = false;
    this.yaw = this.player.yaw; this.pitch = 0;
    this.path = []; this.goal = null; this.goalKind = '';
    this.think = this.random() * 0.3; this.look = this.random() * 0.2;
    this.foe = null; this.seen = 0; this.known = null; this.age = 99;
    this.side = 1; this.sideTime = 0; this.trigger = 0; this.burst = false; this.hop = 0; this.stuck = 0; this.fear = 0; this.wall = 0;
    this.wobble = { x: 0, y: 0, tx: 0, ty: 0, time: 0 }; this.settled = 0;
    this.skip = new Set();
    this.target = this.#chooseLanding();
  }

  /** Somewhere with loot. Places near the airship's line are likelier, and nobody picks the same spot twice. */
  #chooseLanding() {
    const { match, random, player } = this, lead = match.players.find((p) => p.team === player.team && p !== player);
    if (lead?.brain) return { x: lead.brain.target.x + (random() - 0.5) * 24, z: lead.brain.target.z + (random() - 0.5) * 24 };
    const { places, spots } = match.island, taken = match.players.filter((p) => p.brain && p !== player).map((p) => p.brain.target);
    let best = null, room = -1;
    for (let i = 0; i < 5; i++) { const t = this.#idea(places, spots), r = Math.min(...taken.map((o) => flat(o, t)), 99); if (r > room) { room = r; best = t; } }
    return best;
  }

  #idea(places, spots) {
    const { random } = this;
    if (random() < 0.6) { const p = places[Math.floor(random() * places.length)], a = random() * 6.28, r = Math.sqrt(random()) * p.r; return { x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r }; }
    return spots[Math.floor(random() * spots.length)];
  }

  /** On the airship: leave where the line passes closest. */
  ride() {
    const { match, target } = this, s = match.ship, along = (target.x - s.x) * s.dx + (target.z - s.z) * s.dz, t = clamp((along + s.length / 2) / royale.drop.speed - 2.2, 2.2, s.seconds - 2);
    if (s.time >= t + (this.player.team % 5) * 0.16) match.jump(this.player);
  }

  #clear(a, b) { const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, l = Math.hypot(x, y, z); return l < 0.5 || !this.player.body.cast(a, { x: x / l, y: y / l, z: z / l }, l); }

  /** Look for enemies: in front and unobstructed, or close behind, or heard. */
  #watch(dt) {
    const { match, player, random } = this, p = player.position, eye = { x: p.x, y: p.y + eyeHeight(player), z: p.z };
    const { temper } = match.pace, mercy = 60 - 52 * this.skill;
    let best = null, near = Infinity;
    for (const o of match.living) {
      if (o.team === player.team || o.aboard || o.safe) continue;
      if (!o.brain && o !== player.lastHitBy && o !== this.foe && (match.time - (o.landedAt ?? match.time) < mercy || this.#crowded(o))) continue;
      const d = flat(o.position, p);
      if (d > (o.brain ? 2.5 + (sightMeters - 2.5) * temper : sightMeters) || d > near + 8) continue;
      const off = Math.abs(angleTo(this.yaw, Math.atan2(o.position.x - p.x, o.position.z - p.z)));
      if (off > 65 * RAD && d > 5 && o !== this.foe) continue;
      const score = d + (o === this.foe ? -10 : 0) + (o.knocked ? 40 : 0);
      if (score < near) { near = score; best = o; }
    }
    const seen = best && (this.#clear(eye, { x: best.position.x, y: best.position.y + best.body.height - 0.2, z: best.position.z }) || this.#clear(eye, { x: best.position.x, y: best.position.y + 0.6, z: best.position.z }));
    if (seen) {
      this.seen = best === this.foe ? this.seen + dt : dt;
      this.foe = best;
      if (this.seen > this.ability.reactionSeconds * (1 + near / 90)) { this.known = { x: best.position.x, y: best.position.y, z: best.position.z }; this.age = 0; }
    } else {
      this.seen = 0; this.age += dt;
      if (this.age > this.ability.memorySeconds) { this.known = null; this.foe = null; }
      if (!this.known) for (const n of match.pace.noises) if (match.time - n.at < 0.5 && (n.player.brain ? temper > 0.5 : !this.#crowded(n.player)) && n.player.team !== player.team && Math.hypot(n.x - p.x, n.z - p.z) < n.r) { this.known = { x: n.x + (random() - 0.5) * 8, y: n.y, z: n.z + (random() - 0.5) * 8 }; this.foe = n.player; this.age = 1; break; }
    }
    if (player.lastHitBy && player.lastHitAt > this.hitAt) { this.fear = 1; if (!this.known || this.age > 1) { const q = player.lastHitBy.position; this.known = { x: q.x, y: q.y, z: q.z }; this.foe = player.lastHitBy; this.age = 0.6; } }
    this.hitAt = player.lastHitAt ?? 0;
  }

  /** Weaker bots do not gang up on a person. */
  #crowded(o) { let n = 0; for (const b of this.match.living) if (b.brain && b !== this.player && b.brain.foe === o && b.brain.age < 3) n++; return n >= 1 + Math.floor(this.skill * 4); }

  get armed() { return this.player.inventory.slots.some((s) => s?.kind === 'gun' && (s.ammo > 0 || this.player.inventory.ammo[guns.types[s.type].ammo] > 0)); }

  /** How much would I like this item? 0 means leave it. */
  #value(item) {
    const { inventory: v, health } = this.player;
    if (item.kind === 'ammo') return v.ammo[item.type] < LOW[item.type] && v.slots.some((s) => s?.kind === 'gun' && guns.types[s.type].ammo === item.type) ? 2 : 0;
    if (item.kind === 'mat') return v.mats[item.type] < 100 ? 0.8 : 0;
    if (item.kind === 'heal') { const have = v.slots.filter((s) => s?.kind === 'heal').length; return have < 2 || v.slots.some((s) => s?.type === item.type && s.count < items.heals[item.type].stack) ? 2.4 + (health.armor < 50 ? 1 : 0) : 0; }
    const cls = guns.types[item.type].class, mine = v.slots.filter((s) => s?.kind === 'gun');
    const same = mine.find((s) => guns.types[s.type].class === cls), worth = WANT[cls] + item.rarity * 0.7;
    if (!mine.length) return 9;
    if (same) return item.rarity > same.rarity ? 1.5 : 0;
    return mine.length < 3 ? worth : worth > Math.min(...mine.map((s) => WANT[guns.types[s.type].class] + s.rarity * 0.7)) + 1 ? 1.6 : 0;
  }

  /** Take a gun even with full pockets by swapping out the worst one. */
  #grab(drop) {
    const { player, match } = this, v = player.inventory;
    if (drop.item.kind === 'gun' && !v.slots.includes(null)) {
      let worst = 0, low = Infinity;
      v.slots.forEach((s, i) => { const w = s.kind === 'heal' ? 3 : WANT[guns.types[s.type].class] + s.rarity * 0.7; if (w < low) { low = w; worst = i; } });
      match.select(player, worst + 1);
    }
    if (drop.item.kind !== 'gun' && !v.fits(drop.item)) { this.skip.add(drop.id); return; }
    if (!match.take(player, drop)) this.skip.add(drop.id);
  }

  #findLoot() {
    const { match, player } = this, p = player.position, reach = this.armed ? 34 : 70;
    let best = null, score = 0;
    const offer = (kind, t, value) => { const d = flat(t, p); if (match.storm.beyond(t) > -4) return; const s = value / (6 + d); if (s > score) { score = s; best = { kind, t }; } };
    for (const d of match.ground.near(p.x, p.z, reach)) if (!this.skip.has(d.id) && Math.abs(d.y - match.nav.height(d.x, d.z)) < 1) { const v = this.#value(d.item); if (v) offer('item', d, v); }
    for (const c of match.chests) if (!c.open && !this.skip.has(c.id) && flat(c, p) < reach && Math.abs(c.y - match.nav.height(c.x, c.z)) < 1) offer('chest', c, c.kind === 'supply' ? 9 : 5);
    return best;
  }

  #go(kind, x, z, extra = null) { this.goalKind = kind; this.goal = { x, z, extra }; this.path = this.match.nav.path(this.player.position.x, this.player.position.z, x, z, kind === 'fight' ? 900 : 2600); this.stuck = 0; }

  /** Pick what to do next. */
  #plan() {
    const { match, player, random, persona } = this, p = player.position, { storm } = match, next = storm.next;
    const wet = storm.beyond(p), late = Math.hypot(p.x - next.x, p.z - next.z) - next.radius, wait = storm.state === 'wait' ? storm.clock : 0;
    const mates = match.living.filter((o) => o.team === player.team && o !== player);
    const hurtMate = mates.find((o) => o.knocked && flat(o.position, p) < 45);
    if (hurtMate && this.age > 2 && wet < 0) return this.#go('revive', hurtMate.position.x, hurtMate.position.z, hurtMate);
    if (wet > -6 || (late > 0 && late / 5 > wait - 6)) {
      const a = Math.atan2(p.x - next.x, p.z - next.z) + (random() - 0.5) * 0.7, r = next.radius * (0.35 + random() * 0.4), to = match.nav.nearest(next.x + Math.sin(a) * r, next.z + Math.cos(a) * r, 16) ?? next;
      return this.#go('storm', to.x, to.z);
    }
    if (this.known && this.armed && this.foe && !this.foe.out) {
      const best = RANGE[player.weapon.spec?.class ?? 'ar'] * 0.6 + persona.range * 0.4, d = flat(this.known, p);
      if (this.age < 0.8 && d < best * 1.35 && d > best * 0.4) { this.path = []; this.goalKind = 'fight'; this.goal = null; return; }
      const a = Math.atan2(p.x - this.known.x, p.z - this.known.z) + (random() - 0.5) * (0.8 + persona.flank * 1.6), r = this.fear > 0.5 && player.health.share < 0.35 ? best * 1.8 : best * 0.8;
      return this.#go('fight', this.known.x + Math.sin(a) * r, this.known.z + Math.cos(a) * r);
    }
    const card = match.cards.find((c) => c.team === player.team && flat(c, p) < 90 && storm.beyond(c) < 0);
    if (card) return this.#go('card', card.x, card.z, card);
    if (player.cards?.length) { const t = match.towers.filter((o) => !(o.cool > match.time) && storm.beyond(o) < -5).sort((a, b) => flat(a, p) - flat(b, p))[0]; if (t && flat(t, p) < 220) return this.#go('tower', t.x, t.z, t); }
    const loot = this.#findLoot();
    if (loot) return this.#go(loot.kind, loot.t.x, loot.t.z, loot.t);
    const lead = mates.find((o) => !o.brain) ?? mates[0];
    if (lead && lead.team === player.team && !lead.aboard && (!lead.brain || match.players.indexOf(lead) < match.players.indexOf(player)) && flat(lead.position, p) > 14) { const a = random() * 6.28; return this.#go('follow', lead.position.x + Math.sin(a) * 6, lead.position.z + Math.cos(a) * 6); }
    // Nothing near: hunt toward where the match is going.
    if (!this.armed) { const c = match.chests.filter((o) => !o.open && storm.beyond(o) < -10).sort((a, b) => flat(a, p) - flat(b, p))[0]; if (c && flat(c, p) < 220) return this.#go('roam', c.x, c.z); }
    const r = Math.min(next.radius * 0.8, 90), a = random() * 6.28, mid = match.teamsLeft < 30 ? next : { x: p.x + (next.x - p.x) * 0.4, z: p.z + (next.z - p.z) * 0.4 };
    this.#go('roam', mid.x + Math.sin(a) * r, mid.z + Math.cos(a) * r);
  }

  #arrive() {
    const { goal, goalKind, match, player } = this;
    if (goalKind === 'card' || goalKind === 'tower') { this.command.use = true; return; }
    if (goalKind === 'item') { if (match.ground.all.has(goal.extra.id)) this.#grab(goal.extra); this.think = 0; } else if (goalKind === 'chest') { this.command.use = true; if (goal.extra.open) this.think = 0; else if ((this.waitUse = (this.waitUse ?? 0) + 1) > 60) { this.skip.add(goal.extra.id); this.waitUse = 0; this.think = 0; } } else if (goalKind === 'revive') { this.command.use = true; player.lookYaw = this.yaw; if (!goal.extra.knocked) this.think = 0; } else if (goalKind !== 'fight') this.think = Math.min(this.think, 0.4);
  }

  /** Hold the right thing: the gun for this distance, or a heal when it is quiet. */
  #choose() {
    const { player, match } = this, v = player.inventory, foe = this.known && this.age < 2.5;
    if (!foe && !player.using) {
      const heal = v.slots.findIndex((s) => s?.kind === 'heal' && player.health.helps(items.heals[s.type]));
      if (heal >= 0 && this.goalKind !== 'storm' && !player.inStorm && (player.health.now < 70 || this.age > 6)) { match.select(player, heal + 1); return true; }
    }
    if (player.using && !foe) return true;
    const d = this.known ? flat(this.known, player.position) : 25;
    let best = 0, score = -1;
    v.slots.forEach((s, i) => { if (s?.kind !== 'gun') return; const g = guns.types[s.type]; if (!s.ammo && !v.ammo[g.ammo]) return; const fit = WANT[g.class] + s.rarity * 0.5 - Math.abs(Math.log(d / RANGE[g.class])) * 2.6 + (s.ammo ? 0.8 : 0) + (v.active === i + 1 ? 0.7 : 0) + 10; if (fit > score) { score = fit; best = i + 1; } });
    if (best !== v.active) match.select(player, best);
    return false;
  }

  /** Throw up a wall when shot at. Better players do it more. */
  #shield(dt) {
    this.wall -= dt;
    const { player, match, skill, random } = this, v = player.inventory;
    if (!match.mode.build || this.wall > 0 || this.fear < 0.8 || !this.known || flat(this.known, player.position) < 7) return;
    const mat = ['metal', 'stone', 'wood'].find((m) => v.mats[m] >= 10);
    this.wall = 1.2 + random() * 2.5;
    if (!mat || random() > 0.15 + skill * 0.75) return;
    const yaw = Math.atan2(this.known.x - player.position.x, this.known.z - player.position.z);
    match.build(player, 'wall', { yaw, pitch: 0 }, mat);
    if (skill > 0.55 && random() < skill * 0.6) { player.buildWait = 0; match.build(player, 'ramp', { yaw, pitch: 0 }, mat); }
    this.fear = 0.3; this.think = Math.min(this.think, 0.3);
  }

  /** @returns {object} the command for this step */
  step(player, dt) {
    const { match, command: c, random, persona, ability, wobble } = this, p = player.position;
    c.moveX = c.moveZ = 0; c.jump = c.crouch = c.fire = c.reload = c.aim = c.sprint = c.use = false;
    c.yaw = this.yaw; c.pitch = this.pitch;
    if (match.phase === 'wait') { this.hop -= dt; if (this.hop < 0) { this.hop = 1 + random() * 5; this.side = random() < 0.4 ? 1 : 0; this.turn = random() * 6.28; } this.yaw += angleTo(this.yaw, this.turn ?? 0) * Math.min(1, 4 * dt); c.yaw = this.yaw; c.moveZ = this.side; c.jump = this.side > 0 && this.hop < 0.1; return c; }
    if (player.state === 'dive' || player.state === 'glide') { const d = flat(this.target, p); this.yaw = Math.atan2(this.target.x - p.x, this.target.z - p.z); c.yaw = this.yaw; c.moveZ = d > 6 ? 1 : 0; c.pitch = d < 60 ? -1 : -0.2; return c; }
    if (player.knocked) { const mate = match.living.find((o) => o.team === player.team && !o.knocked); if (mate) { this.yaw = Math.atan2(mate.position.x - p.x, mate.position.z - p.z); c.yaw = this.yaw; c.moveZ = 1; } return c; }

    this.look -= dt; this.think -= dt; this.fear = Math.max(0, this.fear - dt * 0.3);
    if (this.look <= 0) { this.#watch(0.2 - this.look); this.look = 0.2; }
    const fighting = this.known && this.age < 1.2 && this.armed;
    if (player.state === 'swim') { const to = match.nav.nearest(p.x, p.z, 40) ?? { x: 0, z: 0 }; this.yaw += angleTo(this.yaw, Math.atan2(to.x - p.x, to.z - p.z)) * Math.min(1, 6 * dt); c.yaw = this.yaw; c.moveZ = 1; c.jump = true; return c; }
    if (this.think <= 0 || (fighting && this.goalKind !== 'fight' && this.goalKind !== 'storm')) { this.#plan(); this.think = (fighting ? 0.9 : 2.2) * (0.7 + random() * 0.6); }
    const healing = this.#choose();
    this.#shield(dt);

    // Follow the path.
    while (this.path.length && flat(this.path[0], p) < 0.9) this.path.shift();
    let x = 0, z = 0, far = this.path.length ? flat(this.path.at(-1), p) : 0;
    if (this.path.length) { const d = flat(this.path[0], p) || 1; x = (this.path[0].x - p.x) / d; z = (this.path[0].z - p.z) / d; } else if (this.goal && !fighting) { if (flat(this.goal, p) < (this.goalKind === 'revive' ? 1.9 : 1.7)) this.#arrive(); else this.think = Math.min(this.think, 0.1); }

    let yaw = x || z ? Math.atan2(x, z) : this.yaw + Math.sin(match.time * 0.9 + player.team) * dt * 1.2, pitch = 0, d = 20;
    if (this.known && this.age < 2.5) {
      const vx = this.foe && this.age < 0.2 ? this.foe.velocity : { x: 0, z: 0 }, lead = ability.leadShare * 0.12;
      const kx = this.known.x + vx.x * lead, kz = this.known.z + vx.z * lead;
      d = Math.max(1, Math.hypot(kx - p.x, kz - p.z));
      yaw = Math.atan2(kx - p.x, kz - p.z);
      pitch = Math.atan2(this.known.y + 1.1 - p.y - eyeHeight(player), d);
    } else if (this.goal && !this.path.length && this.goal.extra) yaw = Math.atan2(this.goal.x - p.x, this.goal.z - p.z);
    wobble.time -= dt;
    if (wobble.time <= 0) {
      const size = ability.aimErrorDegrees * (this.foe?.brain ? 2.4 - 1.5 * match.pace.temper : 0.85) * persona.steady * RAD * (1 + 0.9 * Math.exp(-this.settled * 1.5)) * (player.aiming ? 0.75 : 1), a = random() * 6.28, r = Math.sqrt(random()) * size;
      wobble.tx = Math.cos(a) * r; wobble.ty = Math.sin(a) * r * 0.6; wobble.time = 0.18 + random() * 0.3;
    }
    wobble.x += (wobble.tx - wobble.x) * Math.min(1, 7 * dt); wobble.y += (wobble.ty - wobble.y) * Math.min(1, 7 * dt);
    this.settled = fighting ? this.settled + dt : 0;
    const off = angleTo(this.yaw, yaw), most = ability.turnRate * dt;
    this.yaw += clamp(off * Math.min(1, 12 * dt), -most, most);
    this.pitch = approach(this.pitch, clamp(pitch, -1.2, 1.2), most * 0.7);
    c.yaw = this.yaw + wobble.x; c.pitch = this.pitch + wobble.y;

    if (healing) { c.fire = true; x *= 0.5; z *= 0.5; } else if (fighting && player.weapon.item) {
      const g = player.weapon.spec;
      this.trigger -= dt;
      if (this.trigger <= 0) { this.burst = !this.burst; this.trigger = (this.burst ? persona.burst : persona.pause * (1 + d / 40)) * (0.6 + random() * 0.8); }
      const line = Math.abs(off) < Math.atan(1 / d) + 3 * RAD && this.age < 0.35;
      c.fire = this.burst && line && player.weapon.ammo > 0 && d < g.range && (g.auto || player.weapon.wait <= 0 && !player.weapon.fireHeld);
      c.aim = d > 9 && g.class !== 'shotgun';
      this.sideTime -= dt;
      if (this.sideTime <= 0) { this.side = -this.side || 1; this.sideTime = persona.strafe * (0.55 + random() * 0.9); if (random() < persona.jump * ability.dodge) this.hop = 0.12; }
      const s = Math.sin(this.yaw), k = Math.cos(this.yaw), w = ability.dodge;
      x = x * 0.6 - k * this.side * w; z = z * 0.6 + s * this.side * w;
      if (this.foe?.knocked) c.fire = c.fire && random() < 0.5;
    } else if (player.weapon.item && player.weapon.ammo < player.weapon.spec.magazine * 0.5 && player.weapon.spare > 0) c.reload = true;

    const l = Math.hypot(x, z);
    if (l > 0.05) { const m = Math.min(1, l); x /= l; z /= l; const s = Math.sin(c.yaw), k = Math.cos(c.yaw); c.moveZ = (x * s + z * k) * m; c.moveX = (z * s - x * k) * m; }
    c.sprint = !fighting && !healing && far > 6;
    this.hop -= dt;
    this.stuck = l > 0.3 && player.flatSpeed < 0.7 ? this.stuck + dt : Math.max(0, this.stuck - dt);
    if (this.stuck > 0.7) { this.hop = 0.25; this.stuck = 0; this.think = Math.min(this.think, 0.15); this.side = -this.side; if (this.goal?.extra?.id) { this.fails = (this.fails ?? 0) + 1; if (this.fails > 3) { this.skip.add(this.goal.extra.id); this.fails = 0; } } }
    c.jump = this.hop > 0;
    return c;
  }
}
