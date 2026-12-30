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
/** An enemy within this many metres comes before everything else. */
const NEAR = 26, SPOT = 40;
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
    this.hide = 0; this.box = null; this.rush = 0; this.rushAt = 0; this.forget = 0;
    this.wobble = { x: 0, y: 0, tx: 0, ty: 0, time: 0 }; this.settled = 0;
    this.skip = new Set();
    this.called = -99; this.flee = 0; this.order = null;
    this.target = this.#chooseLanding();
    // Vehicle driving is a separate decision from walking. Keeping its target here also makes a storm change easy to follow.
    this.vehicleGoal = null; this.vehicleStuck = 0; this.vehicleReverse = 0; this.vehicleLast = null; this.leaveVehicle = false;
  }

  /** The person this bot plays for: the first on its team who is still in. */
  get boss() { const { match, player } = this; if (match.mode.team < 2) return null; return (this.team ??= match.players.filter((p) => p !== player && p.team === player.team)).find((p) => !p.brain && !p.out) ?? null; }
  /** Which of the teammates I am, so we do not all do the same thing or stand in the same spot. */
  get #turn() { return this.match.players.indexOf(this.player) % this.match.mode.team; }

  /** Somewhere with loot. Places near the airship's line are likelier, and nobody picks the same spot twice. */
  #chooseLanding() {
    const { match, random, player } = this, lead = match.players.find((p) => p.team === player.team);
    if (lead?.brain && lead !== player) return { x: lead.brain.target.x + (random() - 0.5) * 24, z: lead.brain.target.z + (random() - 0.5) * 24 };
    const { places, spots } = match.island, s = match.ship, taken = match.players.filter((p) => p.brain && p !== player).map((p) => p.brain.target);
    let best = null, room = -1;
    // Out of gliding range is out of the question; after that, the more room the better.
    for (let i = 0; i < 16; i++) { const t = this.#idea(places, spots), off = s ? Math.abs((t.x - s.x) * s.dz - (t.z - s.z) * s.dx) : 0, r = Math.min(...taken.map((o) => flat(o, t)), 150) - Math.max(0, off - 330) * 2 + random() * 25; if (r > room || !best) { room = r; best = t; } }
    return best;
  }

  #idea(places, spots) {
    const { random } = this;
    if (random() < 0.6) { const p = places[Math.floor(random() * places.length)], a = random() * 6.28, r = Math.sqrt(random()) * p.r; return { x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r }; }
    return spots[Math.floor(random() * spots.length)];
  }

  /** On the airship: leave where the line passes closest. */
  ride() {
    const { match, boss } = this;
    if (!this.aimed) this.#aim();
    // Leave with your person, a moment behind them.
    if (boss) { if (!boss.aboard) { this.follow ??= match.time + 0.25 + this.#turn * 0.2; if (match.time > this.follow) match.jump(this.player); } return; }
    const { target } = this, s = match.ship, along = (target.x - s.x) * s.dx + (target.z - s.z) * s.dz, t = clamp((along + s.length / 2) / royale.drop.speed - 2.2, 2.2, s.seconds - 2);
    if (s.time >= t + (this.player.team % 5) * 0.16) match.jump(this.player);
  }

  /** Pick again once the airship's line is known; teammates copy whoever leads. */
  #aim() {
    const { match, player } = this, lead = match.players.find((p) => p.team === player.team && p !== player);
    this.aimed = true;
    if (lead?.brain && !lead.brain.aimed && match.players.indexOf(lead) < match.players.indexOf(player)) lead.brain.#aim();
    this.target = this.#chooseLanding();
  }

  #clear(a, b) { const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, l = Math.hypot(x, y, z); if (l < 0.5) return true; const dir = { x: x / l, y: y / l, z: z / l }; return !this.player.body.cast(a, dir, l) && !this.match.cover.ray(a, dir, l); }

  /** Look for enemies: in front and unobstructed, or close behind, or heard. */
  #watch(dt) {
    const { match, player, random } = this, p = player.position, eye = { x: p.x, y: p.y + eyeHeight(player), z: p.z };
    const { temper } = match.pace, mercy = 24 - 20 * this.skill;
    let best = null, near = Infinity;
    for (const o of match.living) {
      if (o.team === player.team || o.aboard || o.safe) continue;
      const d = flat(o.position, p);
      // A person who just landed, or who already has enough bots on them, is left alone from afar. Never from close by.
      if (d > NEAR && !o.brain && o !== player.lastHitBy && o !== this.foe && (match.time - (o.landedAt ?? match.time) < mercy || this.#crowded(o))) continue;
      if (d > (o.brain ? SPOT + (sightMeters - SPOT) * temper : sightMeters) || d > near + 8) continue;
      const off = Math.abs(angleTo(this.yaw, Math.atan2(o.position.x - p.x, o.position.z - p.z)));
      if (off > 85 * RAD && d > 9 && o !== this.foe) continue; // Anyone this close is noticed, even from behind.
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
      if (!this.known) for (const n of match.pace.noises) if (match.time - n.at < 0.5 && (n.player.brain ? temper > 0.5 || Math.hypot(n.x - p.x, n.z - p.z) < 30 : !this.#crowded(n.player)) && n.player.team !== player.team && Math.hypot(n.x - p.x, n.z - p.z) < n.r) { this.known = { x: n.x + (random() - 0.5) * 8, y: n.y, z: n.z + (random() - 0.5) * 8 }; this.foe = n.player; this.age = 1; break; }
    }
    if (player.lastHitBy && player.lastHitAt > this.hitAt) { this.fear = 1; if (!this.known || this.age > 1) { const q = player.lastHitBy.position; this.known = { x: q.x, y: q.y, z: q.z }; this.foe = player.lastHitBy; this.age = 0.6; } }
    this.hitAt = player.lastHitAt ?? 0;
    if (match.mode.team > 1) this.#listen(!!seen && best === this.foe && this.age === 0);
  }

  /** Teammates tell each other what they see, and help with whoever their person is shooting at. */
  #listen(sees) {
    const { match, player, boss } = this, p = player.position;
    if (sees) { if (boss && this.foe && !this.foe.knocked && match.time - this.called > 14 && !match.living.some((o) => o.brain && o !== player && o.team === player.team && o.brain.foe === this.foe && match.time - o.brain.called < 14)) { this.called = match.time; match.events.emit('spotted', { player, foe: this.foe, at: { ...this.known } }); } return; }
    if (boss?.hitting && match.time - boss.hitting.at < 2.5 && !boss.hitting.who.out && flat(boss.hitting.who.position, p) < 110) { const q = boss.hitting.who.position; this.foe = boss.hitting.who; this.known = { x: q.x, y: q.y, z: q.z }; this.age = Math.max(0.4, match.time - boss.hitting.at); return; }
    if (this.known) return;
    for (const o of match.living) { const b = o.brain; if (o === player || o.team !== player.team) continue; if (b?.known && b.age < 1 && b.foe && !b.foe.out && flat(o.position, p) < 70) { this.known = { ...b.known }; this.foe = b.foe; this.age = 0.9; return; } if (!b && o.lastHitBy && !o.lastHitBy.out && match.time - o.lastHitAt < 2 && flat(o.position, p) < 90) { const q = o.lastHitBy.position; this.foe = o.lastHitBy; this.known = { x: q.x, y: q.y, z: q.z }; this.age = 0.6; return; } }
  }

  /** Weaker bots do not gang up on a person. */
  #crowded(o) { let n = 0; for (const b of this.match.living) if (b.brain && b !== this.player && b.brain.foe === o && b.brain.age < 3) n++; return n >= 1 + Math.floor(this.skill * 4); }

  get armed() {
    const { player } = this, endless = player.weapon.reserve === null;
    return player.inventory.slots.some((s) => s?.kind === 'gun' && (s.ammo > 0 || endless || player.inventory.ammo[guns.types[s.type].ammo] > 0));
  }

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
    const { match, player, boss } = this;
    if (match.mode.lockedInventory || match.objective) return null;
    const p = player.position, reach = this.armed ? 34 : 70, near = boss && !boss.aboard && boss.state !== 'dive' && boss.state !== 'glide' ? boss.position : null;
    let best = null, score = 0;
    const offer = (kind, t, value) => { const d = flat(t, p); if (match.storm.beyond(t) > -4) return; if (near && (flat(t, near) > (this.armed ? 32 : 60) || (flat(t, near) < 5 && (kind === 'chest' || this.armed)))) return; /* Stay with your person, and leave them what is at their feet. */ const s = value / (6 + d); if (s > score) { score = s; best = { kind, t }; } };
    for (const d of match.ground.near(p.x, p.z, reach)) if (!this.skip.has(d.id) && Math.abs(d.y - match.nav.height(d.x, d.z)) < 1) { const v = this.#value(d.item); if (v) offer('item', d, v); }
    for (const c of match.chests) if (!c.open && !this.skip.has(c.id) && flat(c, p) < reach && Math.abs(c.y - match.nav.height(c.x, c.z)) < 1) offer('chest', c, c.kind === 'supply' ? 9 : 5);
    return best;
  }

  /** A nearby car is useful when the safe circle is far away, or on an occasional quiet roam. */
  #nearestVehicle(max) {
    const { match, player } = this, p = player.position;
    let best = null, score = Infinity;
    for (const v of match.vehicles.all) {
      if (v.broken || v.rules.water || match.time < (this.vehicleCooldown ?? 0)) continue;
      const d = flat(v, p);
      if (d > max || match.storm.beyond(v) > -2 || v.riders.length >= v.rules.seats.length || v.riders.some((o) => o.team !== player.team)) continue;
      const value = d - (v.riders.length ? 5 : 0) - (this.#late ? 18 : 0);
      if (value < score) { score = value; best = v; }
    }
    return best;
  }

  #vehicle() {
    const { match, player, random } = this, p = player.position;
    if (player.state !== 'ground' || player.aboard || player.vehicle || match.phase === 'wait' || match.time < (this.vehicleCooldown ?? 0)) return false;
    // The one-on-one training lab is deliberately on foot; vehicles belong to a full match.
    if (match.size <= 2) return false;
    const late = this.#late, far = late ? flat(p, match.storm.next) - match.storm.next.radius : 0;
    const quietRoam = !this.boss && !this.known && this.goalKind === 'roam' && random() < 0.08 + this.skill * 0.16;
    if (!(late && far > 35) && !quietRoam) return false;
    // A bot driving away from its person would strand them; stay with a nearby human teammate instead.
    if (this.boss && !this.boss.vehicle && flat(this.boss.position, p) > 22) return false;
    const v = this.#nearestVehicle(late ? 100 : 42);
    return v ? this.#go('vehicle', v.x, v.z, v) : false;
  }

  /** Follow a cached walking-grid route with the vehicle, rather than driving through a ridge. */
  #rallyRoute(goal, vehicle) {
    const { match, player } = this, state = player.objective, key = `${state?.next ?? 0}:${state?.lap ?? 0}:${match.vehicles.all.indexOf(vehicle)}`;
    if (this.rallyRouteKey !== key || !this.rallyRoute || match.time > (this.rallyRouteUntil ?? 0)) {
      const path = match.nav.path(player.position.x, player.position.z, goal.x, goal.z, 5000);
      this.rallyRoute = path.length ? path : [goal]; this.rallyRouteKey = key; this.rallyRouteUntil = match.time + 12;
    }
    while (this.rallyRoute.length > 1 && flat(this.rallyRoute[0], player.position) < 10) this.rallyRoute.shift();
    return this.rallyRoute[0] ?? goal;
  }

  /** Drive with the same gas, steering and brake commands a person uses. */
  #ride(dt) {
    const { match, player, command: c } = this, v = player.vehicle;
    if (!v) { this.vehicleGoal = null; return c; }
    const driver = v.riders[0] === player;
    if (!driver || v.broken) {
      if (v.broken || !v.riders.length || this.leaveVehicle) this.leaveVehicle = true;
      return c;
    }
    const p = player.position, now = match.time, late = this.#late, next = match.storm.next, rally = match.objective?.type === 'rally';
    let goal = rally ? match.objective.vehicleGoal(this) : this.vehicleGoal;
    if (rally && !goal) goal = { x: p.x, z: p.z, kind: 'rally', until: Infinity };
    if (rally) this.vehicleGoal = goal;
    if (!rally && (late || !goal || now > goal.until)) {
      if (late) {
        const a = Math.atan2(p.z - next.z, p.x - next.x) + this.#turn * 0.45, r = Math.max(0, next.radius * 0.42);
        const to = match.nav.nearest(next.x + Math.cos(a) * r, next.z + Math.sin(a) * r, 20) ?? next;
        goal = { x: to.x, z: to.z, kind: 'storm', until: now + 12 };
      } else {
        const places = match.island.places, at = places[(match.players.indexOf(player) + Math.floor(now / 20)) % places.length];
        goal = { x: at.x, z: at.z, kind: 'roam', until: now + 24 };
      }
      this.vehicleGoal = goal;
    }
    const target = rally ? this.#rallyRoute(goal, v) : goal;
    // If the wheels are not making progress, back up briefly instead of pushing through a wall forever.
    if (!this.vehicleLast || now - this.vehicleLast.at > 0.75) {
      const moved = this.vehicleLast ? Math.hypot(v.x - this.vehicleLast.x, v.z - this.vehicleLast.z) : 99;
      // A car pinned against scenery has zero speed too. In a rally, a stationary car with a goal
      // is stuck even when the old speed-based test would never start a recovery manoeuvre.
      if (moved < 0.12 && (Math.abs(v.speed) > 0.2 || rally)) this.vehicleStuck += 0.75; else this.vehicleStuck = Math.max(0, this.vehicleStuck - 0.4);
      this.vehicleLast = { x: v.x, z: v.z, at: now };
      if (this.vehicleStuck > 1.1 && now >= (this.vehicleReverseUntil ?? 0)) { this.vehicleReverseUntil = now + 1.1; this.vehicleStuck = 0.8; }
      if (this.vehicleStuck > 4) { this.leaveVehicle = true; this.vehicleCooldown = now + 15; this.vehicleGoal = null; }
    }
    const reversing = now < (this.vehicleReverseUntil ?? 0), d = flat(target, p), desired = Math.atan2(target.x - p.x, target.z - p.z), off = angleTo(v.yaw, desired);
    let gas = d < 14 ? 0.18 : d < 35 ? 0.48 : 1, brake = false;
    if (reversing) { gas = -0.7; brake = false; } else if (Math.abs(off) > 1.25 && Math.abs(v.speed) > 4) { gas = 0; brake = true; } else if (Math.abs(off) > 0.72 && Math.abs(v.speed) > 5) { gas = 0.12; brake = true; }
    const direction = Math.sign(gas || v.speed || 1), steer = clamp(-off * 1.8 * direction, -1, 1);
    const arrived = rally ? false : goal.kind === 'roam' ? d < 18 : match.storm.beyond(p) < -8 && d < Math.max(10, next.radius * 0.65);
    c.yaw = desired; c.pitch = 0; c.moveX = steer; c.moveZ = gas; c.jump = brake; c.sprint = c.crouch = c.fire = c.reload = c.aim = false;
    if (arrived || this.leaveVehicle || (v.hp < v.most * 0.18 && this.skill < 0.55)) {
      c.use = true; this.leaveVehicle = false; this.vehicleGoal = null; this.vehicleCooldown = now + 8; this.vehicleStuck = 0; this.path = []; this.goal = null; this.goalKind = ''; this.think = 0;
    }
    return c;
  }

  #go(kind, x, z, extra = null) { this.goalKind = kind; this.goal = { x, z, extra }; this.path = this.match.nav.path(this.player.position.x, this.player.position.z, x, z, kind === 'fight' ? 900 : 2600); this.stuck = 0; return true; }

  /** Is someone close enough to be the first thing to deal with? */
  get #threat() { return !!this.known && this.age < 2 && !!this.foe && !this.foe.out && !this.foe.knocked && flat(this.known, this.player.position) < NEAR; }

  /** Would staying out here for this long cost too much health? */
  #deadly(seconds) { const { match: { storm }, player: { position: p, health } } = this; return storm.beyond(p) > -1 && storm.damage * seconds > health.now * 0.6; }

  /** The storm has me, or will before I can walk to the next circle. */
  get #late() {
    if (this.match.objective) return false;
    const { match: { storm }, player: { position: p } } = this, { next } = storm, left = Math.hypot(p.x - next.x, p.z - next.z) - next.radius, wait = storm.state === 'wait' ? storm.clock : 0;
    return storm.beyond(p) > -6 || (left > 0 && left / 5 > wait - 6);
  }

  /**
   * What matters most, best first. Each time a bot thinks it goes down this list and does the first thing that applies,
   * so the order here is how bots set their priorities.
   */
  static priorities = [
    ['near enemy', (b) => b.#threat && !b.#deadly(8) && b.#fight(true)],
    ['fallen teammate', (b) => b.#rescue()],
    ['loot at my feet', (b) => b.#late && b.#snatch()],
    ['drive to safety', (b) => b.#vehicle()],
    ['storm', (b) => b.#late && b.#run()],
    ['keep up with my person', (b) => b.#strayed && b.#escort()],
    ['break off', (b) => b.#retreat()],
    ['far enemy', (b) => b.known && b.foe && !b.foe.out && b.#fight(false)],
    ['bring a teammate back', (b) => b.#recall()],
    ['help my person', (b) => b.#assist()],
    ['loot', (b) => { const l = b.#findLoot(); return l && b.#go(l.kind, l.t.x, l.t.z, l.t); }],
    ['materials', (b) => { const m = (!b.boss || flat(b.boss.position, b.player.position) < 20) && b.#findMats(); if (m) { b.chop = 0; return b.#go('harvest', m.x, m.z, m); } return false; }],
    ['stay together', (b) => b.#together()],
    ['go hunting', (b) => b.#roam()],
  ];

  #plan() {
    if (this.match.objective) { this.#objectivePlan(); return; }
    for (const [name, act] of Bot.priorities) if (act(this)) { this.doing = name; return; }
  }

  /** Objective modes replace royale loot, storm and team priorities with their own goal. */
  #objectivePlan() {
    const { match, player } = this, objective = match.objective;
    this.doing = objective.type;
    if (objective.type === 'rally') {
      const goal = objective.plan(this);
      if (goal) return this.#go(goal.kind, goal.x, goal.z, goal.extra);
      this.goal = null; this.path = []; return true;
    }
    if (objective.type === 'beacon') {
      if (this.known && this.age < 1.5 && this.armed && flat(this.known, player.position) < 24) return this.#fight(true);
      const goal = objective.plan(this);
      return goal ? this.#go('beacon', goal.x, goal.z, goal.extra) : false;
    }
    if (objective.type === 'gunGame') {
      if (this.known && this.age < 2 && this.armed) return this.#fight(false);
      const foe = match.living.filter((o) => o !== player && o.team !== player.team && !o.safe).sort((a, b) => flat(a.position, player.position) - flat(b.position, player.position))[0];
      return foe ? this.#go('hunt', foe.position.x, foe.position.z, foe) : false;
    }
    return false;
  }

  /** Close in to the range my gun likes and shoot. Without a gun: snatch one, swing the pickaxe, or get away. */
  #fight(near) {
    const { match, player, random, persona, skill } = this, p = player.position, d = flat(this.known, p);
    if (!this.armed) {
      const gun = this.#gunNear(d < 7 ? 5 : 26);
      if (gun) return this.#go('item', gun.x, gun.z, gun);
      if (!near) return false;
      if (d < 6 || !this.foe.inventory?.held || this.foe.inventory.held.kind !== 'gun') return this.#go('brawl', this.known.x, this.known.z);
      const a = Math.atan2(p.x - this.known.x, p.z - this.known.z) + (random() - 0.5), to = match.nav.nearest(p.x + Math.sin(a) * 26, p.z + Math.cos(a) * 26, 8);
      return to && this.#go('flee', to.x, to.z);
    }
    const best = RANGE[player.weapon.spec?.class ?? 'ar'] * 0.6 + persona.range * 0.4;
    if (this.age < 0.8 && d < best * 1.35 && d > best * 0.4) { this.path = []; this.goalKind = 'fight'; this.goal = null; return true; }
    // Teammates come from different sides, so one wall cannot stop them all.
    const team = match.mode.team > 1 ? (this.#turn - 1) * 0.7 : 0, a = Math.atan2(p.x - this.known.x, p.z - this.known.z) + team + (random() - 0.5) * (0.8 + persona.flank * 1.6), r = this.fear > 0.5 && player.health.share < 0.35 ? best * 1.8 : best * 0.8;
    // Better players look at a few places and take the highest.
    let to = { x: this.known.x + Math.sin(a) * r, z: this.known.z + Math.cos(a) * r }, high = match.nav.height(to.x, to.z);
    for (let i = 1; i < 1 + skill * 5; i++) { const b = a + (i % 2 ? 1 : -1) * i * 0.35, x = this.known.x + Math.sin(b) * r, z = this.known.z + Math.cos(b) * r, y = match.nav.height(x, z); if (y > high + 0.8 && match.nav.open(x, z)) { high = y; to = { x, z }; } }
    return this.#go('fight', to.x, to.z);
  }

  #gunNear(r) {
    const { match, player: { position: p } } = this; let best = null, near = r;
    for (const d of match.ground.near(p.x, p.z, r)) if (d.item.kind === 'gun' && !this.skip.has(d.id) && Math.abs(d.y - match.nav.height(d.x, d.z)) < 1 && flat(d, p) < near) { near = flat(d, p); best = d; }
    return best;
  }

  /** Lift a teammate who is down, even with the storm at our backs, as long as we would both live through it. */
  #rescue() {
    const { match, player } = this, p = player.position, mates = match.living.filter((o) => o.team === player.team && o !== player), up = mates.filter((o) => !o.knocked);
    const hurt = mates.filter((o) => o.knocked && flat(o.position, p) < (o.brain ? 60 : 160)).sort((a, b) => (a.brain ? 1 : 0) - (b.brain ? 1 : 0) || flat(a.position, p) - flat(b.position, p))[0];
    if (!hurt) return false;
    const d = flat(hurt.position, p), out = match.storm.beyond(hurt.position) > -12;
    if (out && match.storm.damage * (d / 6 + royale.knock.reviveSeconds + 3) > player.health.now * 0.75) return false;
    // One of us lifts them, whoever is closest; for your person, nearly whatever the danger.
    if (up.some((o) => o.brain && flat(o.position, hurt.position) < d - 0.5)) return false;
    if (!(this.age > 2 || !hurt.brain && !(this.known && flat(this.known, p) < 9) || d < 3)) return false;
    return this.#go('revive', hurt.position.x, hurt.position.z, hurt);
  }

  /** On the way out of the storm: only what lies right here, on the safe side, while the storm has not caught me. */
  #snatch() {
    const { match, player: { position: p } } = this, { storm } = match;
    if (storm.beyond(p) > -0.5) return false;
    let best = null, top = 0;
    for (const d of match.ground.near(p.x, p.z, 6)) { if (this.skip.has(d.id) || storm.beyond(d) > -1 || Math.abs(d.y - match.nav.height(d.x, d.z)) >= 1) continue; const v = this.#value(d.item) / (2 + flat(d, p)); if (v > top) { top = v; best = d; } }
    return best && top > 0.3 && this.#go('item', best.x, best.z, best);
  }

  #run() {
    const { match, player: { position: p }, random } = this, { next } = match.storm;
    const a = Math.atan2(p.x - next.x, p.z - next.z) + (random() - 0.5) * 0.7, r = next.radius * (0.35 + random() * 0.4), to = match.nav.nearest(next.x + Math.sin(a) * r, next.z + Math.cos(a) * r, 16) ?? next;
    return this.#go('storm', to.x, to.z);
  }

  /** How far my person is, once they are on the ground. */
  get #leash() { const { boss } = this; return boss && !boss.aboard && boss.state !== 'dive' && boss.state !== 'glide' ? flat(boss.position, this.player.position) : 0; }
  get #strayed() { return this.#leash > 55; }

  /** Hurt and losing: break off and find somewhere to patch up. The bots' own fights often end this way, as real ones do. */
  #retreat() {
    const { match, player: { position: p }, random } = this;
    if (!this.known || !this.foe?.brain || this.flee <= match.time) return false;
    const a = Math.atan2(p.x - this.known.x, p.z - this.known.z) + (random() - 0.5) * 1.1, to = match.nav.nearest(p.x + Math.sin(a) * 32, p.z + Math.cos(a) * 32, 10);
    return to && this.#go('flee', to.x, to.z);
  }

  #recall() {
    const { match, player } = this, p = player.position, { storm } = match, card = match.cards.find((c) => c.team === player.team && flat(c, p) < (c.player.brain ? 90 : 220) && storm.beyond(c) < 0);
    if (card) return this.#go('card', card.x, card.z, card);
    if (!player.cards?.length) return false;
    const t = match.towers.filter((o) => !(o.cool > match.time) && storm.beyond(o) < -5).sort((a, b) => flat(a, p) - flat(b, p))[0];
    return t && flat(t, p) < 220 && this.#go('tower', t.x, t.z, t);
  }

  /** Follow a ping, hand over what my person lacks, and stay close. */
  #assist() {
    const { match, player, boss } = this, p = player.position;
    if (!boss || !this.armed) return false;
    const { order } = match;
    if (order?.team === player.team && match.time < order.until && flat(order, p) < 160 && flat(order, p) > 7) { const a = this.#turn * 2.1, to = match.nav.nearest(order.x + Math.sin(a) * 3, order.z + Math.cos(a) * 3, 6) ?? order; return this.#go('order', to.x, to.z); }
    if (this.#leash < 30) { const gift = this.#spare(boss); if (gift) return this.#go('give', boss.position.x, boss.position.z, gift); }
    return this.#leash > 26 && this.#escort();
  }

  #together() {
    const { match, player, random } = this, p = player.position;
    if (this.boss) return this.#escort();
    const lead = match.living.find((o) => o.team === player.team && o !== player);
    if (!lead || lead.aboard || (lead.brain && match.players.indexOf(lead) > match.players.indexOf(player)) || flat(lead.position, p) <= 14) return false;
    const a = random() * 6.28;
    return this.#go('follow', lead.position.x + Math.sin(a) * 6, lead.position.z + Math.cos(a) * 6);
  }

  /** Nothing near: hunt toward where the match is going. */
  #roam() {
    const { match, player: { position: p }, random } = this, { storm } = match, { next } = storm;
    if (!this.armed) { const c = match.chests.filter((o) => !o.open && storm.beyond(o) < -10).sort((a, b) => flat(a, p) - flat(b, p))[0]; if (c && flat(c, p) < 220) return this.#go('roam', c.x, c.z); }
    const r = Math.min(next.radius * 0.8, 90), a = random() * 6.28, mid = match.teamsLeft < 30 ? next : { x: p.x + (next.x - p.x) * 0.4, z: p.z + (next.z - p.z) * 0.4 };
    return this.#go('roam', mid.x + Math.sin(a) * r, mid.z + Math.cos(a) * r);
  }

  /** Walk in formation: spread out behind and beside your person, a little ahead when they stand still. */
  #escort() {
    const { match, boss, random } = this, q = boss.position, v = boss.velocity, moving = Math.hypot(v.x, v.z) > 1.5, a = (moving ? Math.atan2(v.x, v.z) : boss.lookYaw) + [0, 2.3, -2.3, Math.PI][this.#turn] + (random() - 0.5) * 0.5, r = moving ? 5 : 6 + random() * 3;
    const to = match.nav.nearest(q.x + Math.sin(a) * r + v.x * 1.2, q.z + Math.cos(a) * r + v.z * 1.2, 5) ?? q;
    if (!moving && flat(to, this.player.position) < 4) { this.goal = null; this.path = []; this.goalKind = 'guard'; this.watchYaw = Math.atan2(this.player.position.x - q.x, this.player.position.z - q.z) + (random() - 0.5) * 1.4; return true; }
    this.#go('follow', to.x, to.z);
    this.soon = true;
    return true;
  }

  /** Something your person needs more than I do: a weapon, a heal, or ammo for what they carry. */
  #spare(boss) {
    const { player: { inventory: v, health }, match } = this, theirs = boss.inventory;
    if (boss.knocked || match.time < (this.gave ?? 0)) return null;
    const mine = v.slots.filter((s) => s?.kind === 'gun'), armed = theirs.slots.some((s) => s?.kind === 'gun');
    if (!armed && mine.length > 1) { const slot = v.slots.findIndex((s, i) => s?.kind === 'gun' && i + 1 !== v.active); if (slot >= 0) return { slot }; }
    if (health.now >= 45 && (boss.health.now < 60 || boss.health.armor < 50) && !theirs.slots.some((s) => s?.kind === 'heal')) { const slot = v.slots.findIndex((s) => s?.kind === 'heal' && (boss.health.armor < 50 && items.heals[s.type].shield || boss.health.now < 60 && items.heals[s.type].health)); if (slot >= 0) return { slot }; }
    for (const s of theirs.slots) { if (s?.kind !== 'gun') continue; const type = guns.types[s.type].ammo; if (theirs.ammo[type] < LOW[type] * 0.4 && v.ammo[type] > LOW[type]) return { ammo: type, count: Math.floor(v.ammo[type] / 2) }; }
    return null;
  }

  /** Put it down at their feet, and leave it there. */
  #give({ slot, ammo, count }) {
    const { match, player, boss } = this, item = ammo ? { kind: 'ammo', type: ammo, count } : player.inventory.slots[slot];
    this.think = 0;
    if (!boss || !item) return;
    player.lookYaw = Math.atan2(boss.position.x - player.position.x, boss.position.z - player.position.z);
    const before = match.ground.next;
    if (ammo) match.dropStack(player, 'ammo', ammo, count); else match.dropSlot(player, slot);
    this.gave = match.time + 12;
    for (const d of match.ground.near(player.position.x, player.position.z, 4)) if (d.id >= before) { for (const o of match.living) if (o.brain && o.team === player.team) o.brain.skip.add(d.id); d.saved = player.team; d.cool = match.time + 1; }
    match.events.emit('shared', { player, to: boss, item });
  }

  #arrive() {
    const { goal, goalKind, match, player } = this;
    if (goalKind === 'vehicle') {
      const v = goal.extra;
      if (!v || v.broken || match.time < (this.vehicleCooldown ?? 0)) { this.think = 0; return; }
      if (match.vehicles.enter(player, v)) { this.vehicleGoal = null; this.vehicleLast = null; this.vehicleStuck = 0; }
      else this.vehicleCooldown = match.time + 3;
      this.think = 0; return;
    }
    if (goalKind === 'give') return this.#give(goal.extra);
    if (goalKind === 'harvest') { const t = goal.extra; this.chop ||= match.time; if (t.broken || match.time - this.chop > 9) { this.skip.add(t); this.think = 0; } else if (player.inventory.active === 0) this.command.fire = true; return; }
    if (goalKind === 'card' || goalKind === 'tower') { this.command.use = true; return; }
    if (goalKind === 'item') { if (match.ground.all.has(goal.extra.id)) this.#grab(goal.extra); this.think = 0; } else if (goalKind === 'chest') { this.command.use = true; if (goal.extra.open) this.think = 0; else if ((this.waitUse = (this.waitUse ?? 0) + 1) > 60) { this.skip.add(goal.extra.id); this.waitUse = 0; this.think = 0; } } else if (goalKind === 'revive') { if (this.known && this.age < 4 && match.mode.build && this.#stuff() && !(this.shield > match.time)) { this.shield = match.time + 5; this.#put('wall', Math.atan2(this.known.x - player.position.x, this.known.z - player.position.z), this.#stuff()); } this.command.use = true; player.lookYaw = this.yaw; if (!goal.extra.knocked) this.think = 0; } else if (goalKind !== 'fight') this.think = Math.min(this.think, 0.4);
  }

  /** The heal that fits best, if it is worth the time. Weaker bots forget, or drink at silly moments. */
  #medicine() {
    const { player: { health, inventory }, skill, random, match } = this;
    if (this.forget > match.time) return -1;
    let best = -1, top = 0;
    inventory.slots.forEach((s, i) => {
      if (s?.kind !== 'heal') return;
      const h = items.heals[s.type], life = h.health ? clamp(Math.min(100, health.now + h.health) - health.now, 0, 100) : 0, more = h.shield ? clamp(Math.min(health.armorMost, health.armor + h.shield) - health.armor, 0, 100) : 0, waste = (h.health ?? 0) + (h.shield ?? 0) - life - more;
      const worth = (life * 1.3 + more - waste * 0.6 * skill) / (h.seconds + 2);
      if (life + more > 4 && worth > top) { top = worth; best = i; }
    });
    // Full or nearly full: a good player saves it for later.
    if (best >= 0 && random() > 0.35 + skill * 0.65) { this.forget = match.time + 4 + random() * 8; return -1; }
    return best;
  }

  /** Hold the right thing: the gun for this distance, a heal when it is quiet or there is cover, or the pickaxe for materials. */
  #choose() {
    const { player, match } = this, v = player.inventory, foe = this.known && this.age < 2.5 && !this.#hidden;
    if (!foe && !player.using && this.goalKind !== 'storm' && this.goalKind !== 'brawl' && !player.inStorm) {
      const heal = this.#medicine();
      if (heal >= 0) { match.select(player, heal + 1); return true; }
    }
    if (player.using && !foe) return true;
    if (this.goalKind === 'harvest' && !this.known) { if (v.active) match.select(player, 0); return false; }
    const d = this.known ? flat(this.known, player.position) : 25;
    let best = 0, score = -1;
    v.slots.forEach((s, i) => { if (s?.kind !== 'gun') return; const g = guns.types[s.type]; if (!s.ammo && !v.ammo[g.ammo] && player.weapon.reserve !== null) return; const fit = WANT[g.class] + s.rarity * 0.5 - Math.abs(Math.log(d / RANGE[g.class])) * 2.6 + (s.ammo ? 0.8 : 0) + (v.active === i + 1 ? 0.7 : 0) + 10; if (fit > score) { score = fit; best = i + 1; } });
    if (best !== v.active) match.select(player, best);
    return false;
  }

  /** Behind something solid, or boxed in, where the enemy cannot see. */
  get #hidden() { return !!this.known && this.age > 0.35 && (this.hide > this.match.time || !!this.box); }

  /** The strongest material there is enough of. */
  #stuff(pieces = 1) { const { mats } = this.player.inventory; return ['metal', 'stone', 'wood'].find((m) => mats[m] >= pieces * items.build.cost); }

  #put(kind, yaw, mat, pitch = 0) { this.player.buildWait = 0; return this.match.build(this.player, kind, { yaw, pitch }, mat); }

  /** Four walls to heal behind. One comes down again when it is time to leave. */
  #boxIn(yaw) {
    const mat = this.#stuff(4);
    if (!mat) return false;
    this.box = [0, 1, 2, 3].map((n) => this.#put('wall', yaw + n * Math.PI / 2, mat)).filter(Boolean);
    if (this.box.length < 2) { this.box = null; return false; }
    this.boxUntil = this.match.time + 9;
    return true;
  }
  #unbox() { const { box, match } = this; this.box = null; const door = box.filter((b) => !b.gone).at(-1); if (door) match.building.remove(door); this.think = 0; }

  /** Open the middle of your own wall to shoot through it. Beginners do not know the trick and walk around. */
  #window() {
    const { shell, match, player, skill, random } = this;
    this.shell = null;
    if (!shell.gone && skill > 0.4 && random() < skill * 1.1 && player.health.now > 35 && flat({ x: (shell.i + 0.5) * 4, z: (shell.j + 0.5) * 4 }, player.position) < 6) { match.building.edit(player, shell, 0b111000111); this.known && (this.age = Math.min(this.age, 1)); this.think = 0; }
  }

  /** The nearest spot close by that the enemy cannot see. */
  #findCover() {
    const { match: { nav }, player: { position: p }, known, random, skill } = this, eye = { x: known.x, y: known.y + 1.6, z: known.z }, start = random() * 6.28, tries = 6 + Math.round(skill * 12);
    let best = null, least = 99;
    for (let i = 0; i < tries; i++) {
      const a = start + i * 2.4, r = 2 + (i / tries) * 11, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
      if (r > least || !nav.open(x, z) || !nav.straight(p.x, p.z, x, z)) continue;
      const y = nav.height(x, z);
      if (Math.abs(y - p.y) < 3 && !this.#clear(eye, { x, y: y + 1.1, z })) { best = { x, z }; least = r; }
    }
    return best;
  }

  /** Under fire, hurt or out of ammo: build, or use what is around. How often and how well depends on skill. */
  #protect(dt) {
    this.wall -= dt;
    if (this.shell && this.match.time > this.shellAt) this.#window();
    const { player, match, skill, random, persona } = this, p = player.position, { health } = player;
    if (health.now < 60 && this.known && this.foe?.brain && this.flee < match.time - 8 && match.pace.temper < 0.75 && !(flat(this.known, p) < 10) && random() < 0.9 - persona.nerve * 0.35) { this.flee = match.time + 6; this.think = 0; }
    if (this.box) { if (this.box.every((b) => b.gone) || match.time > this.boxUntil || (!player.using && !this.fear && (match.time > this.boxUntil - 6)) || this.goalKind === 'storm') this.#unbox(); return; }
    if (this.wall > 0 || !this.known || !this.armed || this.goalKind === 'storm') return;
    const hurt = health.now < 45, dry = player.weapon.reloading, d = flat(this.known, p);
    if (this.fear < 0.8 && !(hurt && this.age < 4) && !(dry && skill > 0.4) && !(skill > 0.5 && d > 12 && this.age < 0.3 && random() < 0.05)) return;
    this.wall = 2.6 - skill * 1.7 + random() * 1.6;
    if (random() > 0.12 + skill * 0.83) return; // Beginners mostly just stand there.
    const yaw = Math.atan2(this.known.x - p.x, this.known.z - p.z);
    if (match.mode.build && this.#stuff() && random() < 0.35 + skill * 0.55) {
      const mat = this.#stuff();
      if (hurt && skill > 0.45 && this.#medicine() >= 0 && this.#boxIn(yaw)) { this.fear = 0; return; }
      if (d < 5) { if (skill > 0.7) this.#put('ramp', yaw, mat); return; }
      this.shell = this.#put('wall', yaw, mat); this.shellAt = match.time + 1.5 - skill * 0.9;
      if (skill > 0.35 && random() < skill * 0.45) { this.#put('ramp', yaw, this.#stuff() ?? mat); if (skill > 0.55 && d < 40 && !hurt) { this.rush = 2.4; this.rushAt = 0; } }
      this.fear = 0.3;
      return;
    }
    const spot = random() < 0.35 + persona.cover * 0.4 + skill * 0.35 ? this.#findCover() : null;
    if (spot) { this.#go('cover', spot.x, spot.z); this.hide = 0; this.think = 3.5; this.fear = 0.3; }
  }

  /** Climb toward the enemy on ramps with a wall in front: the high ground wins fights. */
  #push(dt, yaw) {
    const { player, match } = this, mat = this.#stuff();
    this.rush -= dt; this.rushAt -= dt;
    if (!mat || !this.known || player.state !== 'ground' && player.state !== 'air') { this.rush = 0; return; }
    if (this.rushAt <= 0 && player.state === 'ground') { this.rushAt = 0.42; if (this.skill > 0.75 && this.random() < 0.3) this.#put('wall', yaw, mat, 0.2); this.#put('ramp', yaw, mat); if (match.building.pieces.size > 900) this.rush = 0; }
  }

  /** Something breakable close by, when materials run low. Better players stock up far more. */
  #findMats() {
    const { match, player, skill } = this, p = player.position, { mats } = player.inventory;
    if (!match.mode.build || mats.wood + mats.stone + mats.metal > 20 + skill * 330 || this.random() > 0.25 + skill * 0.75) return null;
    let best = null, near = 24;
    for (const t of match.things) { if (t.broken || t.most > 5000 || Math.abs(t.x - p.x) > near || Math.abs(t.z - p.z) > near || this.skip.has(t)) continue; const d = flat(t, p); if (d < near && match.storm.beyond(t) < -8) { near = d; best = t; } }
    return best;
  }

  /** @returns {object} the command for this step */
  step(player, dt) {
    const { match, command: c, random, persona, ability, wobble } = this, p = player.position;
    c.moveX = c.moveZ = 0; c.jump = c.crouch = c.fire = c.reload = c.aim = c.sprint = c.use = false;
    c.yaw = this.yaw; c.pitch = this.pitch;
    if (match.phase === 'wait') { this.hop -= dt; if (this.hop < 0) { this.hop = 1 + random() * 5; this.side = random() < 0.4 ? 1 : 0; this.turn = random() * 6.28; } this.yaw += angleTo(this.yaw, this.turn ?? 0) * Math.min(1, 4 * dt); c.yaw = this.yaw; c.moveZ = this.side; c.jump = this.side > 0 && this.hop < 0.1; return c; }
    if ((player.state === 'dive' || player.state === 'glide') && this.boss && !this.boss.aboard) { const q = this.boss.position, a = this.#turn * 1.9; this.target = { x: q.x + Math.sin(a) * 7, z: q.z + Math.cos(a) * 7 }; }
    if (player.state === 'dive' || player.state === 'glide') { const d = flat(this.target, p); this.yaw = Math.atan2(this.target.x - p.x, this.target.z - p.z); c.yaw = this.yaw; c.moveZ = d > 6 ? 1 : 0; c.pitch = d < 60 ? -1 : -0.2; return c; }
    if (player.knocked) { const mate = match.living.find((o) => o.team === player.team && !o.knocked); if (mate) { this.yaw = Math.atan2(mate.position.x - p.x, mate.position.z - p.z); c.yaw = this.yaw; c.moveZ = 1; } return c; }

    this.look -= dt; this.think -= dt; this.fear = Math.max(0, this.fear - dt * 0.3);
    if (this.look <= 0) { this.#watch(0.2 - this.look); this.look = 0.2; }
    const fighting = this.known && this.age < 1.2 && this.armed;
    if (player.state === 'swim') { const to = match.nav.nearest(p.x, p.z, 40) ?? { x: 0, z: 0 }; this.yaw += angleTo(this.yaw, Math.atan2(to.x - p.x, to.z - p.z)) * Math.min(1, 6 * dt); c.yaw = this.yaw; c.moveZ = 1; c.jump = true; return c; }
    if (player.vehicle) return this.#ride(dt);
    const again = match.time > (this.planned ?? 0) + 0.4;
    if (this.think <= 0 || again && (fighting && (!['fight', 'storm', 'cover', 'revive', 'flee'].includes(this.goalKind) || ['storm', 'flee'].includes(this.goalKind) && this.#threat && !this.#deadly(8) && this.flee < match.time)) || again && (!this.armed && this.#threat && !['item', 'brawl', 'flee', 'revive'].includes(this.goalKind))) { this.soon = false; this.planned = match.time; this.#plan(); this.think = this.soon ? 0.8 : (fighting || this.#late || this.goalKind === 'brawl' ? 0.9 : 2.2) * (0.7 + random() * 0.6); }
    const healing = this.#choose();
    this.#protect(dt);
    if (this.goalKind === 'cover' && this.goal && flat(this.goal, p) < 1.3 && !(this.hide > match.time)) { this.hide = match.time + 1.2 + (1 - persona.nerve) * 2 + (player.health.now < 50 ? 3 : 0); this.think = this.hide - match.time; }

    // Follow the path.
    while (this.path.length && flat(this.path[0], p) < 0.9) this.path.shift();
    let x = 0, z = 0, far = this.path.length ? flat(this.path.at(-1), p) : 0;
    if (this.path.length) { const d = flat(this.path[0], p) || 1; x = (this.path[0].x - p.x) / d; z = (this.path[0].z - p.z) / d; } else if (this.goal && !fighting) { const reach = this.goalKind === 'vehicle' ? 5 : this.goalKind === 'revive' ? 1.9 : this.goalKind === 'give' ? 3.4 : this.goalKind === 'harvest' ? 2.6 : 1.7; if (flat(this.goal, p) < reach) this.#arrive(); else this.think = Math.min(this.think, 0.1); }

    let yaw = x || z ? Math.atan2(x, z) : this.goalKind === 'guard' ? this.watchYaw + Math.sin(match.time * 0.7 + player.team) * 0.5 : this.yaw + Math.sin(match.time * 0.9 + player.team) * dt * 1.2, pitch = 0, d = 20;
    if (this.known && this.age < 2.5) {
      const vx = this.foe && this.age < 0.2 ? this.foe.velocity : { x: 0, z: 0 }, lead = ability.leadShare * 0.12;
      const kx = this.known.x + vx.x * lead, kz = this.known.z + vx.z * lead;
      d = Math.max(1, Math.hypot(kx - p.x, kz - p.z));
      yaw = Math.atan2(kx - p.x, kz - p.z);
      pitch = Math.atan2(this.known.y + 1.1 - p.y - eyeHeight(player), d);
    } else if (this.goal && !this.path.length && this.goal.extra) { yaw = Math.atan2(this.goal.x - p.x, this.goal.z - p.z); if (this.goalKind === 'harvest') pitch = Math.atan2(Math.min(this.goal.extra.y, p.y + 1.4) - p.y - eyeHeight(player), Math.max(1, flat(this.goal, p))); }
    // People on the move keep looking around. So do these, which is how they notice someone beside them.
    if (!this.known && this.path.length && !['revive', 'storm'].includes(this.goalKind)) { this.peek = (this.peek ?? random() * 3) - dt; if (this.peek < -0.7) { this.peek = 1.6 + random() * 3; this.peekSide = random() < 0.5 ? -1 : 1; } if (this.peek < 0) yaw += (this.peekSide ?? 1) * 1.1; }
    wobble.time -= dt;
    if (wobble.time <= 0) {
      const size = (this.foe?.brain ? ability.aimErrorDegrees * (6.4 - 5.4 * match.pace.temper) : ability.missPeopleDegrees) * persona.steady * RAD * (1 + 0.9 * Math.exp(-this.settled * 1.5)) * (player.aiming ? 0.75 : 1), a = random() * 6.28, r = Math.sqrt(random()) * size;
      wobble.tx = Math.cos(a) * r; wobble.ty = Math.sin(a) * r * 0.6; wobble.time = 0.18 + random() * 0.3;
    }
    wobble.x += (wobble.tx - wobble.x) * Math.min(1, 7 * dt); wobble.y += (wobble.ty - wobble.y) * Math.min(1, 7 * dt);
    this.settled = fighting ? this.settled + dt : 0;
    const off = angleTo(this.yaw, yaw), most = ability.turnRate * dt;
    this.yaw += clamp(off * Math.min(1, 12 * dt), -most, most);
    this.pitch = approach(this.pitch, clamp(pitch, -1.2, 1.2), most * 0.7);
    c.yaw = this.yaw + wobble.x; c.pitch = this.pitch + wobble.y;

    if (this.rush > 0) { this.#push(dt, yaw); if (this.rush > 0) { x = Math.sin(yaw); z = Math.cos(yaw); } }
    if (this.goalKind === 'revive' && this.goal && flat(this.goal, p) < 1.9) { c.use = true; c.yaw = this.yaw; } else if (healing) { c.fire = true; x *= 0.5; z *= 0.5; } else if (fighting && player.weapon.item) {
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
    } else if (this.goalKind === 'brawl' && this.known && this.age < 2) {
      // No gun yet, and someone right here: run at them with the pickaxe.
      x = Math.sin(yaw); z = Math.cos(yaw); if (player.inventory.active) match.select(player, 0); c.fire = d < 2.9 && Math.abs(off) < 0.7; if (d < 1.2) x = z = 0;
    } else if (player.weapon.item && player.weapon.ammo < player.weapon.spec.magazine * 0.5 && player.weapon.spare > 0) c.reload = true;

    if (this.hide > match.time || this.box) { x = z = 0; c.crouch = !!(this.hide > match.time) && this.skill > 0.3; if (player.weapon.item && player.weapon.ammo < player.weapon.spec.magazine && player.weapon.spare > 0) c.reload = true; }
    const l = Math.hypot(x, z);
    if (l > 0.05) { const m = Math.min(1, l); x /= l; z /= l; const s = Math.sin(c.yaw), k = Math.cos(c.yaw); c.moveZ = (x * s + z * k) * m; c.moveX = (z * s - x * k) * m; }
    c.sprint = (!fighting || this.goalKind === 'cover') && !healing && far > (this.goalKind === 'cover' ? 1.5 : 6) && !(this.goalKind === 'follow' && this.boss && !this.boss.sprinting && flat(this.boss.position, p) < 9);
    this.hop -= dt;
    this.stuck = l > 0.3 && player.flatSpeed < 0.7 ? this.stuck + dt : Math.max(0, this.stuck - dt);
    if (this.stuck > 0.7) { this.hop = 0.25; this.stuck = 0; this.think = Math.min(this.think, 0.15); this.side = -this.side; if (this.goal?.extra?.id) { this.fails = (this.fails ?? 0) + 1; if (this.fails > 3) { this.skip.add(this.goal.extra.id); this.fails = 0; } } }
    c.jump = this.hop > 0;
    return c;
  }
}
