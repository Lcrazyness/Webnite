// A whole battle royale match with no drawing: waiting pier, airship, loot, storm, eliminations and the winner.
import royale from '../../config/royale.json' with { type: 'json' };
import guns from '../../config/weapons.json' with { type: 'json' };
import items from '../../config/items.json' with { type: 'json' };
import { Building } from '../rules/building.js';
import { Health } from '../rules/health.js';
import { Inventory } from '../rules/inventory.js';
import { Ground, roll } from '../rules/loot.js';
import { Storm } from '../rules/storm.js';
import { eyeHeight, Weapon } from '../rules/weapon.js';
import { angleTo } from '../sim/math.js';
import { createRandom } from '../sim/random.js';
import { Simulation, STEP } from '../sim/simulation.js';
import { addIsland, createIsland, PIER, SIZE } from '../world/island/island.js';
import { Cover } from '../world/island/cover.js';
import { Vehicles } from './vehicles.js';
import { Pace } from './pace.js';
import { createObjective } from './objectives.js';

const { tool } = guns;
const number = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;

export class Match {
  /** @param {{mode?: string, seed?: number, players?: number}} options */
  constructor({ mode = 'solo', seed = 1, players, noBuild = false, hold = false } = {}) {
    /** The clock stands still until everyone has loaded. */
    this.hold = hold;
    /** Online, on a guest's computer: tells the host what this player wants to do to the world. Only the host changes it. @type {null | ((kind: string, d: any) => void)} */
    this.asks = null;
    /** The player this computer moves, online. */
    this.me = null;
    this.mode = { ...royale.modes[mode], ...(noBuild ? { build: false } : {}) }; this.modeId = mode; this.seed = seed;
    if (!this.mode) throw new Error(`Unknown mode: ${mode}`);
    this.random = createRandom(seed);
    this.island = createIsland();
    this.sim = new Simulation(this.island, seed);
    this.events = this.sim.events;
    this.owners = new Map();
    this.things = addIsland(this.sim.world, this.island, this.owners);
    this.cover = new Cover(this.island, this.things);
    this.nav = this.island.nav; this.nav.reset();
    this.building = new Building({ world: this.sim.world, terrain: this.island.terrain, events: this.events, owners: this.owners, nav: this.nav });
    this.ground = new Ground(this.events);
    const { terrain } = this.island;
    this.storm = new Storm(this.events, this.random, (x, z) => terrain.at(x, z) > 2 && terrain.slope(x, z) < 0.6);
    this.size = Math.max(1, Math.min(players ?? this.mode.players ?? royale.players, 100));
    /** @type {object[]} */
    this.players = []; this.living = []; this.ours = (p) => !this.asks || p === this.me;
    this.respawns = [];
    this.objective = createObjective(this);
    this.objectiveMarkers = [];
    this.finishers = [];
    this.rockets = [];
    this.supplies = [];
    this.supplyAt = royale.loot.supplySeconds.slice();
    /** @type {'wait' | 'fly' | 'play' | 'over'} */
    this.phase = 'wait';
    this.clock = this.mode.groundStart ? 1 : royale.waitSeconds; this.time = 0;
    this.pace = new Pace(this);
    this.#stock();
    this.vehicles = new Vehicles(this);
    /** Teammates who can still be brought back, and the towers that do it. */
    this.cards = [];
    this.towers = this.mode.team > 1 ? this.island.places.filter((_, i) => i % 2 === 0 || i === 1).map((p, i) => { const s = this.nav.nearest(p.x + Math.cos(i * 2) * p.r * 0.75, p.z + Math.sin(i * 2) * p.r * 0.75, 30) ?? p; return { id: `tower${i}`, x: s.x, y: this.nav.height(s.x, s.z), z: s.z }; }) : [];
    this.#listen();
  }

  #stock() {
    this.chests = [];
    if (this.mode.lockedInventory) return;
    this.island.spots.forEach((s, i) => {
      if (s.kind === 'floor') { if (this.random() < 0.86) { let n = 0; for (const item of roll('floor', this.random)) this.ground.drop(item, s.x + n++ * 0.6, s.y, s.z); } } else if (s.kind === 'ammo' || this.random() < 0.8) this.chests.push({ id: i, kind: s.kind, x: s.x, y: s.y, z: s.z, yaw: s.yaw, open: false });
    });
  }

  /** @param {(player: object) => object} think Gives one command per step. */
  join(id, name, think) {
    const n = this.players.length;
    const spot = this.mode.groundStart && this.objective?.spawnFor ? this.objective.spawnFor(n) : null;
    const spawn = spot ? { position: [spot.x, spot.y, spot.z], yaw: spot.yaw ?? this.random() * 6 } : { position: [PIER.x + ((n % 11) - 5) * 3.4, PIER.y, PIER.z + (Math.floor(n / 11) - 4) * 2.7], yaw: this.random() * 6 };
    const p = this.sim.add(id, spawn, think);
    p.others = (handle) => this.sim.find(handle) ?? this.owners.get(handle);
    p.health = new Health({ armorMost: royale.shield, armorStart: 0 });
    p.inventory = new Inventory();
    p.weapon = new Weapon(this.sim.world, this.sim.random, null, p.inventory.ammo);
    p.weapon.cover = this.cover;
    p.name = name;
    p.team = Math.floor(n / this.mode.team);
    p.canGrapple = false;
    p.safe = this.mode.objective ? this.mode.safe === true : true;
    p.team = this.mode.objective ? n : Math.floor(n / this.mode.team);
    p.canBeKnocked = () => this.mode.team > 1 && this.living.some((o) => o !== p && o.team === p.team && !o.knocked);
    Object.assign(p, {
      score: { elims: 0, damage: 0, revives: 0, opened: 0, mats: 0, place: 0, seconds: 0, heads: 0 },
      buildWait: 0, swing: 0, using: null, aboard: false, holdE: null, out: false,
      objective: { stage: 0, score: 0, captures: 0, next: 0, lap: 0, completed: 0, finished: false, finishTime: 0, respawnAt: 0, vehicleIndex: n },
    });
    if (this.mode.objective === 'gunGame') this.giveModeGun(p, 0);
    if (this.mode.objective === 'beacon') this.giveModeGun(p, null, this.mode.startingGun);
    this.players.push(p); this.living.push(p);
    if (this.mode.autoVehicles && this.objective?.type === 'rally') {
      const cars = this.vehicles.all.filter((v) => !v.rules.water), vehicle = cars[n % cars.length];
      if (vehicle && !vehicle.riders.length && this.vehicles.enter(p, vehicle)) p.objective.vehicleIndex = this.vehicles.all.indexOf(vehicle);
    }
    return p;
  }

  get teamsLeft() { return new Set(this.living.map((p) => p.team)).size; }
  mates(p) { return this.players.filter((o) => o !== p && o.team === p.team); }

  /** Give an objective-mode gun without filling the rest of the inventory. */
  giveModeGun(player, stage = 0, type = null) {
    if (!this.mode.objective) return;
    const sequence = this.objective.sequence ?? [], chosen = type ?? sequence[Math.min(stage, sequence.length - 1)] ?? 'pistol';
    const spec = guns.types[chosen];
    if (!spec) return;
    const item = { kind: 'gun', type: chosen, rarity: 1, ammo: spec.magazine };
    player.weapon.equip(item);
    player.weapon.reserve = null;
    player.inventory.slots[0] = item;
    player.inventory.active = 1;
    player.objective.stage = stage ?? 0;
  }

  /** Restart an objective player without changing the round or awarding another elimination. */
  respawn(player) {
    if (!this.mode.respawn || !player.out || this.phase === 'over') return;
    const n = this.players.indexOf(player), spot = this.objective?.spawnFor ? this.objective.spawnFor(n, player) : { x: PIER.x + (n % 11) * 3, y: PIER.y, z: PIER.z + (Math.floor(n / 11) - 4) * 2.7, yaw: this.random() * 6 };
    if (!spot) return;
    player.out = false; player.knocked = false; player.gone = 0; player.climb = null;
    player.health.reset(); player.inventory.spill(); player.body.collider.setEnabled(true);
    player.teleport([spot.x, spot.y + 0.3, spot.z], spot.yaw ?? 0);
    player.state = 'ground'; player.lookYaw = spot.yaw ?? 0; player.pitch = 0; player.aiming = player.sprinting = false;
    player.lastHitBy = player.knockedBy = null; player.objective.respawnAt = 0;
    if (!this.living.includes(player)) this.living.push(player);
    if (this.mode.objective === 'gunGame') this.giveModeGun(player, player.objective.stage);
    else this.giveModeGun(player, null, this.mode.startingGun);
    this.events.emit('respawned', { player });
  }

  finishObjective(winners, reason = 'objective') {
    if (this.phase === 'over') return;
    const team = winners[0]?.team ?? -1, ranked = this.objective?.ranked() ?? [...this.players];
    const ordered = [...winners, ...ranked.filter((p) => !winners.includes(p))];
    ordered.forEach((p, i) => { p.score.place = i + 1; if (!p.out) p.score.seconds = this.time; });
    this.phase = 'over';
    this.events.emit('matchOver', { team, winners, reason });
  }

  #listen() {
    const { events } = this;
    events.on('weaponFired', ({ player, rays, spec }) => {
      this.stopUsing(player);
      for (const r of rays) if (r.thing) this.hurtThing(r.thing, r.damage, player);
      this.pace.noise(player, spec.class === 'sniper' ? 1.6 : 1);
    });
    events.on('rocketFired', ({ player, spec, dir }) => {
      const p = player.position, y = p.y + eyeHeight(player);
      const wall = player.weapon.trace(player, dir, 0.8), out = wall ? Math.max(0, wall.timeOfImpact - 0.05) : 0.8; // Never start on the far side of a wall.
      this.rockets.push({ player, spec, x: p.x + dir.x * out, y: y + dir.y * out, z: p.z + dir.z * out, dx: dir.x, dy: dir.y, dz: dir.z, life: 5 });
    });
    events.on('playerHurt', ({ player, from, taken, head }) => {
      this.stopUsing(player);
      if (from && from !== player && from.team !== player.team) { from.score.damage += taken; if (head) from.score.heads++; player.lastHitBy = from; player.lastHitAt = this.time; if (!from.brain) from.hitting = { who: player, at: this.time }; }
    });
    events.on('playerKnocked', ({ player, from }) => { if (player.vehicle) this.vehicles.leave(player); player.knockedBy = from ?? player.lastHitBy ?? null; this.stopUsing(player); });
    events.on('playerFell', (e) => this.#eliminate(e));
  }

  #eliminate(event) {
    const { player, from, how, distance, head } = event;
    if (player.out) return;
    if (this.mode.objective) {
      const by = (from && from !== player ? from : null) ?? player.knockedBy ?? (player.lastHitBy && this.time - player.lastHitAt < 15 ? player.lastHitBy : null);
      this.#objectiveOut(player, by, { how, distance, head });
      return;
    }
    player.out = true;
    if (player.vehicle) this.vehicles.leave(player);
    const recent = player.lastHitBy && this.time - player.lastHitAt < 15 ? player.lastHitBy : null, by = (from && from !== player ? from : null) ?? player.knockedBy ?? recent;
    if (by && by !== player) by.score.elims++;
    this.living.splice(this.living.indexOf(player), 1);
    player.score.seconds = this.time;
    const p = player.position, spill = player.inventory.spill();
    player.weapon.equip(null);
    spill.forEach((item, i) => { const a = (i / spill.length) * Math.PI * 2; this.#scatter(item, p, a, 1.1).until = this.time + royale.loot.deathSeconds; });
    this.events.emit('eliminated', { player, by, how: how || 'fell', distance, head, left: this.living.length });
    // Teammates still knocked go too when nobody is left standing.
    const mates = this.living.filter((o) => o.team === player.team);
    if (mates.length && mates.every((o) => o.knocked)) { for (const o of mates) o.hurt(1e4, { from: o.knockedBy, pierce: true, how: 'team wiped' }); return; }
    if (mates.length) for (const o of [player, ...(player.cards ?? [])]) { const card = { player: o, team: o.team, x: p.x, y: p.y, z: p.z, until: this.time + royale.reboot.cardSeconds }; this.cards.push(card); this.events.emit('cardDropped', { card }); }
    player.cards = [];
    if (!mates.length) { const place = this.teamsLeft + 1; for (const o of this.players) if (o.team === player.team) o.score.place = place; this.events.emit('teamOut', { team: player.team, place }); }
    if (this.phase !== 'over' && this.phase !== 'wait' && this.teamsLeft <= 1) this.#finish();
  }

  /** Objective eliminations end in a respawn, not a dropped inventory or a lost round. */
  #objectiveOut(player, by, { how = 'fell', distance = 0, head = false, respawnAt: toldAt } = {}, rules = true) {
    if (player.out) return;
    player.out = true; player.health.now = 0; player.knocked = false; player.state = 'down'; player.climb = null;
    player.aiming = player.sprinting = false; player.gone = 0;
    player.body.collider.setEnabled(false);
    if (player.vehicle) this.vehicles.leave(player);
    if (rules && by && by !== player) by.score.elims++;
    const at = this.living.indexOf(player); if (at >= 0) this.living.splice(at, 1);
    player.score.seconds = this.time;
    player.weapon.equip(null);
    const respawnAt = Number.isFinite(toldAt) ? toldAt : this.time + number(this.mode.respawnSeconds, 3);
    player.objective.respawnAt = respawnAt;
    this.events.emit('eliminated', { player, by, how, distance, head, left: this.living.length, objective: true, respawnAt });
    if (rules) this.objective?.eliminated(player, by);
  }

  /** A guest hears from the host that someone is out. */
  strikeOut(player, by, { how, distance, head, objective = false, respawnAt }) {
    if (this.mode.objective || objective) {
      if (objective && Number.isFinite(respawnAt)) player.objective.respawnAt = respawnAt;
      this.#objectiveOut(player, by, { how, distance, head, respawnAt }, false);
      return;
    }
    player.out = true; player.health.now = 0; player.knocked = false; player.state = 'down'; player.climb = null; player.aiming = player.sprinting = false; player.gone = 0;
    player.body.collider.setEnabled(false);
    if (by && by !== player) by.score.elims++;
    this.living.splice(this.living.indexOf(player), 1);
    player.score.seconds = this.time; player.inventory.spill(); player.weapon.equip(null); player.cards = [];
    this.events.emit('eliminated', { player, by, how, distance, head, left: this.living.length });
  }
  placeTeam(team, place) { for (const o of this.players) if (o.team === team) { o.score.place = place; if (!o.out) o.score.seconds = this.time; } }

  #finish() {
    this.phase = 'over';
    const team = this.living[0]?.team ?? -1;
    for (const p of this.players) if (p.team === team) { p.score.place = 1; if (!p.out) p.score.seconds = this.time; }
    this.events.emit('matchOver', { team, winners: this.players.filter((p) => p.team === team) });
  }

  /** Put an item down near a point, on whatever floor is there. */
  #scatter(item, p, angle, out) {
    const x = p.x + Math.sin(angle) * out, z = p.z + Math.cos(angle) * out;
    const hit = this.players[0].body.floor(x, p.y + 0.9, z, 5);
    return this.ground.drop(item, x, hit ? p.y + 0.9 - hit.timeOfImpact : this.island.terrain.at(x, z), z);
  }

  /* ---- What a player can do. Each call checks that it is allowed. ---- */

  canAct(p) { return this.phase !== 'wait' && !p.out && !p.knocked && !p.aboard && !p.vehicle && p.state !== 'dive' && p.state !== 'glide'; }

  /** 0 is the pickaxe, 1 to 5 the slots. */
  select(p, i) {
    if (p.out || p.knocked || p.vehicle || i < 0 || i > items.slots) return;
    const same = p.inventory.active === i;
    this.stopUsing(p);
    p.inventory.active = i;
    const held = p.inventory.held, gun = held?.kind === 'gun' ? held : null;
    if (!same || p.weapon.item !== gun) { p.weapon.equip(gun); p.weapon.wait = Math.max(p.weapon.wait, 0.28); if (!same) this.events.emit('switched', { player: p, item: held }); }
  }

  #refresh(p) { const held = p.inventory.held, gun = held?.kind === 'gun' ? held : null; if (p.weapon.item !== gun) p.weapon.equip(gun); }

  take(p, drop) {
    if (this.mode.lockedInventory || !this.canAct(p) || !this.ground.all.has(drop.id)) return false;
    if (this.asks) { if (drop.asked > this.time || !['gun', 'heal'].includes(drop.item.kind) && !p.inventory.fits(drop.item)) return false; drop.asked = this.time + 1; this.asks('take', drop.id); return true; }
    const { taken, left, slot } = p.inventory.add(drop.item);
    if (!taken) return false;
    this.ground.take(drop);
    if (left) this.ground.drop(left, drop.x, drop.y, drop.z).until = drop.until;
    this.#refresh(p);
    this.events.emit('pickedUp', { player: p, item: drop.item, slot });
    return true;
  }

  /** The host gave a guest something from the floor. */
  receive(p, item) {
    if (this.mode.lockedInventory) return;
    const { taken, left, slot } = p.inventory.add(item);
    if (!taken || left) this.asks('put', { item: left ?? item, out: 0.3, cool: 1 });
    if (taken) { this.#refresh(p); this.events.emit('pickedUp', { player: p, item, slot }); }
  }

  /** Put something down in front of a player. */
  put(p, item, out, cool) { if (this.mode.lockedInventory) return; if (this.asks) this.asks('put', { item, out, cool }); else this.#scatter(item, p.position, p.lookYaw, out).cool = this.time + cool; }

  dropSlot(p, i) {
    if (this.mode.lockedInventory || !this.canAct(p) || !p.inventory.slots[i]) return;
    const item = p.inventory.remove(i);
    this.stopUsing(p); this.#refresh(p);
    this.put(p, item, 1.6, 1.2);
  }

  /** Drop part of a stack of ammo or materials. */
  dropStack(p, kind, type, count) {
    if (this.mode.lockedInventory) return;
    const store = kind === 'ammo' ? p.inventory.ammo : p.inventory.mats, n = Math.min(count, store[type]);
    if (!this.canAct(p) || n <= 0) return;
    store[type] -= n;
    this.put(p, { kind, type, count: n }, 1.8, 2);
  }

  swapSlots(p, a, b) { if (this.mode.lockedInventory) return; p.inventory.swap(a, b); this.stopUsing(p); this.#refresh(p); }

  openChest(p, c) {
    if (this.mode.lockedInventory || !this.canAct(p) || c.open) return;
    if (this.asks) { this.asks('open', c.id); return; }
    c.open = true;
    p.score.opened++;
    roll(c.kind, this.random).forEach((item, i, all) => this.#scatter(item, c, c.yaw + (i - (all.length - 1) / 2) * 0.5, 1.3));
    this.events.emit('chestOpened', { player: p, chest: c });
  }

  /** Bring eliminated teammates back over a tower, under a glider. */
  relaunch(p, tower) {
    for (const o of p.cards) this.comeBack(o, p, tower, [tower.x + (this.random() - 0.5) * 6, tower.y + 58, tower.z + (this.random() - 0.5) * 6], this.random() * 6);
    p.cards = []; tower.cool = this.time + royale.reboot.coolSeconds;
  }
  comeBack(o, p, tower, at, yaw) {
      if (!o.out) return;
      o.out = false; o.gone = 0; o.cards = [];
      o.refresh(); o.epoch = ((o.epoch ?? 0) + 1) % 8;
      o.lastHitBy = o.knockedBy = null;
      o.skydive(at, yaw, 0, 0);
      // Bots come back with empty hands and have to find a weapon, as on the first drop.
      if (!o.brain) { o.inventory.add({ kind: 'gun', type: 'pistol', rarity: 1, ammo: 16 }); o.inventory.add({ kind: 'ammo', type: 'light', count: 48 }); }
      if (o.brain?.command) { o.brain.target = { x: tower.x, z: tower.z }; o.brain.known = o.brain.foe = null; }
      this.living.push(o);
      this.events.emit('relaunched', { player: o, by: p, tower, at, yaw });
  }

  /** What E would do for this player now. */
  reachFor(p) {
    if (!this.canAct(p)) return null;
    const at = p.position, fx = Math.sin(p.lookYaw), fz = Math.cos(p.lookYaw);
    let best = null, score = -Infinity;
    const offer = (kind, target, seconds, reach) => {
      const dx = target.x - at.x, dz = target.z - at.z, d = Math.hypot(dx, dz), up = Math.abs(target.y - at.y);
      if (d > reach || up > (kind === 'vehicle' ? 2.6 : 1.9)) return;
      const s = (d > 0.3 ? (dx * fx + dz * fz) / d : 1) * 1.2 - d * 0.5 + (kind === 'item' ? 0 : kind === 'vehicle' ? -0.5 : 0.7);
      if (s > score) { score = s; best = { kind, target, seconds }; }
    };
    if (!this.mode.lockedInventory) {
      for (const o of this.living) if (o !== p && o.team === p.team && o.knocked) offer('revive', { x: o.position.x, y: o.position.y, z: o.position.z, player: o }, royale.knock.reviveSeconds, 2.2);
      for (const c of this.chests) if (!c.open && Math.abs(c.x - at.x) < 3 && Math.abs(c.z - at.z) < 3) offer('chest', c, c.kind === 'supply' ? 2 : 0.45, 2.4);
      for (const c of this.cards) if (c.team === p.team) offer('card', c, 1.2, 2.4);
      if (p.cards?.length) for (const t of this.towers) if (!(t.cool > this.time)) offer('tower', t, royale.reboot.holdSeconds, 3.4);
      for (const d of this.ground.near(at.x, at.z, 2.3)) offer('item', d, 0, 2.3);
    }
    if (!p.brain) for (const v of this.vehicles.all) if (!v.broken && Math.abs(v.speed) < 4 && v.riders.length < v.rules.seats.length) offer('vehicle', v, 0, v.rules.half[2] + 1.3);
    return best;
  }

  /** Hold E. Instant for items, a moment for chests, longer for a teammate. */
  #hold(p, held, dt) {
    if (!held) { p.holdE = null; p.heldE = false; return; }
    if (p.heldE && !p.holdE) return; // One press, one item.
    const found = this.reachFor(p), key = found && (found.target.player ?? found.target);
    if (!found) { p.holdE = null; return; }
    if (!p.holdE || p.holdE.key !== key) p.holdE = { key, kind: found.kind, time: 0, seconds: found.seconds, target: found.target };
    p.heldE = true;
    p.holdE.time += dt;
    if (p.holdE.time < p.holdE.seconds) return;
    const { kind, target } = p.holdE;
    p.holdE = null;
    this.finishHold(p, kind, target);
  }

  finishHold(p, kind, target) {
    if (this.asks && ['card', 'tower', 'revive', 'vehicle'].includes(kind)) { this.asks(kind, kind === 'tower' ? target.id : kind === 'vehicle' ? this.vehicles.all.indexOf(target) : this.players.indexOf(target.player)); if (kind === 'revive') p.score.revives++; return; }
    if (kind === 'item') this.take(p, target);
    else if (kind === 'chest') this.openChest(p, target);
    else if (kind === 'vehicle') this.vehicles.enter(p, target);
    else if (kind === 'card') { if (!this.cards.includes(target)) return; this.cards.splice(this.cards.indexOf(target), 1); (p.cards ??= []).push(target.player); this.events.emit('cardTaken', { player: p, of: target.player }); }
    else if (kind === 'tower') this.relaunch(p, target);
    else { target.player.revive(); p.score.revives++; }
  }

  stopUsing(p) { if (p.using) { p.using = null; this.events.emit('useStopped', { player: p }); } }

  /** Fire while holding something to drink or bandage with. */
  #use(p, cmd, dt) {
    const held = p.inventory.held;
    if (held?.kind !== 'heal') { p.using = null; return; }
    const heal = items.heals[held.type];
    if (!p.using) {
      if (!cmd.fire || p.fireHeld || !this.canAct(p) || p.state === 'swim') return;
      if (!p.health.helps(heal)) { p.fireHeld = true; this.events.emit('useRefused', { player: p, item: held }); return; }
      p.using = { type: held.type, time: 0, seconds: heal.seconds };
      this.events.emit('useStarted', { player: p, item: held });
    }
    if (p.sprinting || p.state === 'slide' || p.state === 'swim') return this.stopUsing(p);
    p.using.time += dt;
    if (p.using.time < p.using.seconds) return;
    p.using = null;
    p.health.heal(heal); this.asks?.('heal', held.type);
    if (--held.count <= 0) p.inventory.remove(p.inventory.active - 1);
    this.events.emit('used', { player: p, type: held.type });
  }

  /** The pickaxe: swing on a rhythm, hit half way through. */
  #swing(p, cmd, dt) {
    const before = p.swing;
    if (p.swing > 0) p.swing = Math.max(0, p.swing - dt * tool.perSecond);
    if (before > 0.5 && p.swing <= 0.5) this.#strike(p, cmd);
    if (cmd.fire && p.swing <= 0 && p.inventory.active === 0 && this.canAct(p) && !p.building && p.state !== 'swim' && p.state !== 'mantle') { p.swing = 1; this.events.emit('swung', { player: p }); }
  }

  #strike(p, cmd) {
    const dir = Weapon.direction(p, cmd.shootAt), hit = p.weapon.trace(p, dir, tool.reach);
    if (!hit) return;
    const o = p.weapon.ray.origin, t = hit.timeOfImpact, at = { x: o.x + dir.x * t, y: o.y + dir.y * t, z: o.z + dir.z * t }, owner = hit.owner ?? p.others(hit.collider.handle);
    if (owner?.health) { if (owner.team !== p.team) owner.hurt(tool.damage, { from: p, how: 'pickaxe' }); this.events.emit('struck', { player: p, at, normal: hit.normal, what: 'player' }); return; }
    // Every few hits a bright spot appears; hitting it does double.
    let weak = false;
    if (owner && !owner.piece && owner.hp < 1e8) {
      if (p.weak?.thing === owner && Math.hypot(at.x - p.weak.x, at.y - p.weak.y, at.z - p.weak.z) < 0.45) weak = true;
      const a = this.random() * 6.28, side = { x: hit.normal.z, z: -hit.normal.x };
      p.weak = { thing: owner, x: at.x + side.x * Math.cos(a) * 0.45, y: at.y + Math.sin(a) * 0.35, z: at.z + side.z * Math.cos(a) * 0.45, until: this.time + 2.5 };
      const gain = Math.round(tool.harvest * (weak ? tool.weakShare : 1)), { taken } = p.inventory.add({ kind: 'mat', type: owner.mat, count: gain });
      if (taken) { p.score.mats += gain; this.events.emit('harvested', { player: p, mat: owner.mat, count: gain, weak }); }
    } else p.weak = null;
    this.events.emit('struck', { player: p, at, normal: hit.normal, what: owner?.mat ?? 'ground', weak });
    if (owner) this.hurtThing(owner, tool.structure * (weak ? tool.weakShare : 1), p);
  }

  hurtThing(thing, amount, by) {
    if (this.asks && by !== this.me) return;
    if (thing.vehicle) return this.vehicles.hurt(thing, amount, by);
    if (thing.piece && this.asks) { if (thing.gone) return; thing.hp = Math.max(1, thing.hp - amount); this.building.version++; this.asks('thing', ['p', thing.key, amount]); this.events.emit('pieceHurt', { piece: thing, amount, by }); return; }
    if (thing.piece) return this.building.hurt(thing, amount, by);
    if (thing.broken || thing.most > 5000) return;
    // Every hit a guest makes also counts on the host, so what breaks here breaks there.
    this.asks?.('thing', ['t', thing.index, amount]);
    thing.hp -= amount;
    this.events.emit('thingHurt', { thing, by });
    if (thing.hp <= 0) this.breakThing(thing);
  }
  breakThing(thing) {
    if (thing.broken) return;
    thing.broken = true;
    for (const c of thing.colliders) { this.owners.delete(c.handle); this.sim.world.removeCollider(c, false); }
    for (const i of this.island.things[thing.index].parts) if (this.island.parts[i].solid) this.nav.mark(this.island.parts[i], -1);
    this.events.emit('thingBroke', { thing });
  }

  build(p, kind, view, mat) {
    if (!this.mode.build || !this.canAct(p) || p.state === 'swim') return null;
    const piece = this.building.place(p, this.building.plan(p, kind, view), mat);
    if (piece) this.asks?.('build', { kind: piece.kind, i: piece.i, j: piece.j, q: piece.q, turn: piece.turn, mat });
    return piece;
  }
  edit(p, piece, mask) { if (!this.building.edit(p, piece, mask)) return false; this.asks?.('edit', { key: piece.key, mask: piece.mask, turn: piece.turn }); return true; }

  explode(x, y, z, r, damage, structure, from) {
    if (this.asks) { this.events.emit('exploded', { x, y, z, r }); return; }
    for (const p of [...this.living]) {
      const q = p.position, d = Math.hypot(q.x - x, q.y + 0.9 - y, q.z - z);
      if (d < r && (p.team !== from.team || p === from)) p.hurt(damage * (1 - (d / r) * 0.65) * (p === from ? 0.5 : 1), { from, how: 'rocket', distance: Math.hypot(from.position.x - x, from.position.z - z) });
    }
    for (const b of [...this.building.near(x, z, r + 2)]) if (Math.hypot((b.i + 0.5) * 4 - x, b.q * 0.8 + 1.6 - y, (b.j + 0.5) * 4 - z) < r + 1.5) this.building.hurt(b, structure, from);
    for (const t of this.things) if (!t.broken && Math.abs(t.x - x) < r && Math.abs(t.z - z) < r && Math.abs(t.y - y) < r) this.hurtThing(t, structure, from);
    for (const v of this.vehicles.all) if (!v.broken && Math.hypot(v.x - x, v.y + 0.6 - y, v.z - z) < r + 1) this.vehicles.hurt(v, structure, from);
    this.events.emit('exploded', { x, y, z, r });
  }

  #rockets(dt) {
    this.rockets = this.rockets.filter((k) => {
      const d = k.spec.projectile.speed * dt, ray = k.player.weapon.ray;
      ray.origin = k; ray.dir = { x: k.dx, y: k.dy, z: k.dz };
      const solid = this.sim.world.castRay(ray, d + 0.1, true, undefined, undefined, k.player.body.collider), hit = this.cover.ray(ray.origin, ray.dir, solid ? solid.timeOfImpact : d + 0.1) ?? solid;
      const go = hit ? hit.timeOfImpact : d;
      k.x += k.dx * go; k.y += k.dy * go; k.z += k.dz * go; k.dy -= 0.06 * dt; k.life -= dt;
      if (!hit && k.life > 0) return true;
      const { splash, structure } = k.spec.projectile;
      this.explode(k.x, k.y, k.z, splash, k.spec.damage, structure, k.player);
      return false;
    });
  }

  /* ---- The match clock ---- */

  /** Where the airship is: straight across the island, never the same line twice. */
  shipAt(t) { const s = this.ship, d = t * royale.drop.speed - s.length / 2; return { x: s.x + s.dx * d, y: royale.drop.height, z: s.z + s.dz * d, yaw: Math.atan2(s.dx, s.dz) }; }

  #depart(ship = null) {
    if (this.mode.groundStart) {
      this.phase = 'play'; this.time = 0;
      for (const p of this.living) { p.aboard = false; p.safe = this.mode.objective ? this.mode.safe === true : false; p.refresh(); p.body.collider.setEnabled(true); }
      this.events.emit('modeStarted', { mode: this.modeId });
      return;
    }
    const a = this.random() * Math.PI * 2, side = (this.random() - 0.5) * 600, length = SIZE + 40;
    this.ship = ship ?? { dx: Math.sin(a), dz: Math.cos(a), x: Math.cos(a) * side, z: -Math.sin(a) * side, length, time: 0, seconds: length / royale.drop.speed };
    this.phase = 'fly'; this.time = 0;
    for (const p of this.living) { p.aboard = true; p.safe = false; p.refresh(); p.body.collider.setEnabled(false); p.velocity.x = p.velocity.z = 0; }
    this.storm.start();
    this.events.emit('shipLeft', this.ship);
  }

  /** Told by the host that the airship leaves now. */
  depart(ship) { if (this.phase === 'wait') this.#depart(ship); }

  jump(p) {
    if (!p.aboard || this.ship.time < 2) return false;
    const s = this.shipAt(this.ship.time);
    p.aboard = false; p.jumpHeld = true; // The press that leaves the ship must not open the glider as well.
    p.body.collider.setEnabled(true);
    p.skydive([s.x + (this.random() - 0.5) * 8, s.y - 9, s.z + (this.random() - 0.5) * 8], s.yaw, this.ship.dx * 14, this.ship.dz * 14);
    if (p === this.me) this.asks?.('jump', { at: [p.position.x, p.position.y, p.position.z], v: [p.velocity.x, p.velocity.z], yaw: p.yaw });
    this.events.emit('jumped', { player: p });
    return true;
  }

  #fly(dt) {
    const s = this.ship;
    s.time += dt;
    const at = this.shipAt(s.time);
    for (const p of this.living) if (p.aboard) { Object.assign(p.position, { x: at.x, y: at.y, z: at.z }); if (s.time > s.seconds - 1.5 && (this.asks ? p === this.me : p.remote === undefined || s.time > s.seconds + 4)) this.jump(p); }
    if (s.time > s.seconds + 6) { s.gone = true; if (this.phase === 'fly') this.phase = 'play'; }
  }

  #supply() {
    if (!this.supplyAt.length || this.time < this.supplyAt[0]) return;
    this.supplyAt.shift();
    const { next } = this.storm, a = this.random() * 6.28, r = Math.sqrt(this.random()) * Math.max(next.radius, 12) * 0.8, spot = this.nav.nearest(next.x + Math.cos(a) * r, next.z + Math.sin(a) * r, 25);
    if (!spot) return;
    const crate = { id: `supply${this.supplies.length}`, kind: 'supply', x: spot.x, y: 110, z: spot.z, floor: this.nav.height(spot.x, spot.z), yaw: a, open: true, falling: true };
    this.supplies.push(crate); this.chests.push(crate);
    this.events.emit('supplyComing', { crate });
  }

  /** Everyone still in gets one Shield Tonic. Drinking it is up to them. */
  #gift() {
    this.gifted = true;
    // Each computer looks after its own player's pockets.
    for (const p of this.living) { if (p.remote !== undefined) continue; const item = { kind: 'heal', type: 'shield', count: 1 }; if (p.inventory.fits(item)) p.inventory.add(item); else this.put(p, item, 0.8, 0); }
    this.events.emit('potionsGiven', {});
  }

  /** One simulation step. */
  step() {
    const dt = STEP;
    if (!this.hold) this.clock = Math.max(0, this.clock - dt);
    if (this.phase === 'wait' && this.clock <= 0 && !this.asks) this.#depart();
    if (this.phase !== 'wait') this.time += dt;
    if (!this.asks && this.phase !== 'over' && this.mode.objective) {
      this.objective?.step(dt);
      for (const p of this.players) if (p.out && p.objective?.respawnAt > 0 && p.objective.respawnAt <= this.time) this.respawn(p);
    }
    if (this.ship && !this.ship.gone) this.#fly(dt);
    if (!this.mode.objective) this.storm.step(dt);
    this.pace.step(dt);
    this.sim.world.step();
    this.sim.ticks++;
    if (this.cards.length) this.cards = this.cards.filter((c) => c.until > this.time && this.living.some((p) => p.team === c.team));
    this.#rockets(dt);
    this.building.step(dt);
    if (!this.asks) { if (this.sim.ticks % 15 === 0) this.ground.expire(this.time); if (!this.mode.objective) this.#supply(); }
    if (!this.mode.objective && !this.gifted && this.phase !== 'wait' && this.time >= royale.potionSeconds) this.#gift();
    for (const c of this.supplies) if (c.falling) { c.y -= 7 * dt; if (c.y <= c.floor) { c.y = c.floor; c.falling = false; c.open = false; this.events.emit('supplyLanded', { crate: c }); } }
    if (!this.mode.objective && this.sim.ticks % 30 === 0 && this.phase !== 'wait') for (const p of [...this.living]) if (!p.aboard && this.storm.beyond(p.position) > 0) { p.inStorm = true; if (!this.asks) p.hurt(this.storm.damage * 0.5, { pierce: true, how: 'storm' }); } else p.inStorm = false;
  }

  /** Everything about one player that is not movement. */
  act(p, cmd, dt) {
    if (p.vehicle) { if (cmd.use && !p.heldE) this.vehicles.leave(p); p.heldE = cmd.use; return; }
    p.buildWait = Math.max(0, p.buildWait - dt);
    this.#hold(p, cmd.use, dt);
    this.#swing(p, cmd, dt);
    this.#use(p, cmd, dt);
    p.fireHeld = cmd.fire;
    // Walking over ammo and materials picks them up.
    if (!this.mode.lockedInventory && (this.sim.ticks + p.team) % 10 === 0 && this.canAct(p)) for (const d of [...this.ground.near(p.position.x, p.position.z, 1.6)]) {
      const auto = d.item.kind === 'ammo' || d.item.kind === 'mat' || (d.item.kind === 'heal' && p.inventory.slots.some((s) => s?.kind === 'heal' && s.type === d.item.type && s.count < items.heals[s.type].stack));
      if (auto && Math.abs(d.y - p.position.y) < 1.6 && !(d.cool > this.time) && p.inventory.fits(d.item)) this.take(p, d);
    }
  }

  static face(p, x, z) { return angleTo(p.lookYaw, Math.atan2(x - p.position.x, z - p.position.z)); }
}
