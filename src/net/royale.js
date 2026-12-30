// A battle royale on several computers. One computer, the host, runs the whole match: bots, loot, storm, health and who is out.
// Everyone else has a copy of the island that only changes when the host says so. Each computer moves its own player and
// decides what its own shots meet; the host checks every hit before it counts. If the host leaves, another computer takes over.
import items from '../../config/items.json' with { type: 'json' };
import online from '../../config/online.json' with { type: 'json' };
import royale from '../../config/royale.json' with { type: 'json' };
import guns from '../../config/weapons.json' with { type: 'json' };
import { createAbility, createPersona, PEOPLE } from '../../shared/ai/persona.js';
import { Bot } from '../../shared/royale/bot.js';
import { PIECES, WHOLE } from '../../shared/rules/building.js';
import { itemOf } from '../../shared/rules/profile.js';
import { specOf } from '../../shared/rules/weapon.js';
import { clamp } from '../../shared/sim/math.js';
import { createRandom } from '../../shared/sim/random.js';
import { Clock, packCrowd, Track, unpackCrowd } from './crowd.js';

const PATIENCE = 45, SEND = Math.max(1, Math.round(60 / online.royaleStatesPerSecond)), LETTER = 11000; // Characters in one message; the server takes 16 KB.
const short = (v) => Math.round(v * 100) / 100, num = (v, most = 5000) => (Number.isFinite(v) && Math.abs(v) <= most ? v : 0), point = (a) => (Array.isArray(a) && a.length === 3 && a.every((n) => Number.isFinite(n) && Math.abs(n) < 5000) ? a : null);
const IDLE = { moveX: 0, moveZ: 0, yaw: 0, pitch: 0, jump: false, sprint: false, crouch: false, aim: false, fire: false, reload: false, use: false, aimAt: null, shootAt: null };
const MOST_HELD = { ammo: (t) => guns.ammo[t]?.most, mat: (t) => items.mats[t] && items.matMost };

/** An item from another computer, or null when there is no such thing. */
export function cleanItem(d) {
  if (d?.kind === 'gun') { const g = guns.types[d.type]; return g && Object.hasOwn(guns.types, d.type) && g.rarities.includes(d.rarity) ? { kind: 'gun', type: d.type, rarity: d.rarity, ammo: clamp(Math.floor(num(d.ammo)), 0, g.magazine) } : null; }
  const most = d?.kind === 'heal' ? (Object.hasOwn(items.heals, d.type) ? items.heals[d.type].stack : 0) : typeof d?.type === 'string' ? MOST_HELD[d?.kind]?.(d.type) : 0;
  return most && d.count > 0 ? { kind: d.kind, type: d.type, count: clamp(Math.floor(num(d.count)), 1, most) } : null;
}

/** One number for how an island was laid out. Two computers that disagree cannot play together. */
export function layoutOf(match) {
  let n = 7;
  const mix = (v) => { n = (Math.imul(n, 31) + Math.round(v * 20)) | 0; };
  for (const d of match.ground.all.values()) { mix(d.x); mix(d.z); mix(d.item.type.length); }
  for (const c of match.chests) { mix(c.x); mix(c.z); }
  for (const v of match.vehicles.all) { mix(v.x); mix(v.z); mix(v.yaw); }
  for (const c of match.storm.plan) { mix(c.x); mix(c.z); }
  for (const p of match.players) if (p.brain) mix(p.name.length);
  return n;
}

export class OnlineRoyale {
  /** @param {{match: object, me: object, room: object, seats: Map<number, object>, id: number, say: (text: string) => void, watching: () => object | null, now?: () => number}} parts `seats` holds the other people by seat. */
  constructor(parts) {
    Object.assign(this, { now: () => performance.now(), over: false, ticks: 0, waited: 0, troubled: false }, parts);
    const { match, me, room } = this;
    this.judging = room.judging; this.judge = room.judge;
    match.me = me; match.hold = true;
    this.clocks = new Map([...this.seats.keys()].map((s) => [s, new Clock()]));
    this.numbers = new Map(match.players.map((p, i) => [p, i]));
    this.ready = new Set(); this.letters = new Map(); this.budgets = new Map(); this.watched = new Map(); this.unsubscribe = [];
    for (const [seat, p] of this.seats) { p.remote = seat; p.track = new Track({ now: this.now, clock: this.clocks.get(seat), judge: this.judging }); }
    match.events.on('weaponFired', (e) => this.#shot(e));
    if (this.judging) this.#lead(); else this.#copy();
    room.match = this; this.missed = new Set();
    for (const seat of room.island?.left ?? []) this.gone(seat);
    if (!room.open) setTimeout(() => { if (!this.over && !this.ended) room.app.stopped('The room closed.'); });
  }

  get host() { return this.judging; }
  #i(p) { return this.numbers.get(p) ?? -1; }
  #p(i) { return Number.isInteger(i) ? this.match.players[i] : undefined; }
  get late() { return Math.round(Math.max(0, ...[...this.seats.values()].map((p) => p.track?.delay ?? 0))); }
  /** People besides you who are still in. */
  get others() { return [...this.seats.values()].filter((p) => p.remote !== undefined && !p.out); }

  /* ======== The host ======== */

  #lead() {
    const { match } = this, { events, ground } = match, i = (p) => this.#i(p), all = (...m) => { for (const seat of this.seats.keys()) this.#write(seat, m); };
    this.all = all;
    for (const seat of this.seats.keys()) { this.letters.set(seat, []); this.budgets.set(seat, { hits: 4, things: 30 }); }
    const { drop, take } = ground;
    ground.drop = (...a) => { const d = drop.apply(ground, a); all('d', d); return d; };
    ground.take = (d) => { all('g', d.id); return take.call(ground, d); };
    events.on('chestOpened', ({ player, chest }) => all('o', chest.id, i(player)));
    events.on('thingBroke', ({ thing }) => all('x', thing.index));
    events.on('built', ({ player, piece }) => all('b', i(player), piece));
    events.on('edited', ({ piece }) => all('e', piece.key, piece.mask, piece.turn));
    events.on('pieceBroke', ({ piece }) => all('r', piece.key));
    events.on('pieceHurt', ({ piece }) => { piece.told ??= 0; if (match.time - piece.told > 0.4 && piece.hp > 0) { piece.told = match.time; all('h', piece.key, Math.round(piece.hp)); } });
    events.on('supplyComing', ({ crate }) => all('s', crate));
    events.on('supplyLanded', ({ crate }) => all('l', crate.id));
    events.on('shipLeft', (ship) => all('ship', ship));
    events.on('modeStarted', () => all('mode', match.modeId));
    events.on('respawned', ({ player }) => all('respawn', i(player)));
    events.on('objectiveChanged', () => all('objective', match.objective.snapshot()));
    events.on('jumped', ({ player }) => all('j', i(player), [short(player.position.x), short(player.position.y), short(player.position.z)]));
    events.on('playerHurt', ({ player, from, head, taken, broke, how }) => { if (how !== 'bled out') for (const p of new Set([player, from])) if (p?.remote !== undefined) this.#write(p.remote, ['hurt', i(player), i(from), Math.round(taken * 10) / 10, head ? 1 : 0, broke ? 1 : 0, how, player.health.now, player.health.armor]); });
    events.on('playerKnocked', ({ player, from, head, how }) => all('k', i(player), i(from), head ? 1 : 0, how));
    events.on('playerRevived', ({ player }) => all('up', i(player)));
    events.on('eliminated', ({ player, by, how, distance, head, objective = false, respawnAt }) => all('out', i(player), i(by), how, Math.round(distance ?? 0), head ? 1 : 0, objective ? 1 : 0, respawnAt ?? 0));
    events.on('teamOut', ({ team, place }) => all('team', team, place));
    events.on('matchOver', ({ team, winners, reason }) => { all('over', team, winners?.map((p) => i(p)) ?? null, reason ?? '', match.players.map((p) => p.score.place), match.objective?.snapshot() ?? null); this.#post(); this.ended = true; });
    events.on('cardDropped', ({ card }) => all('card', i(card.player), short(card.x), short(card.y), short(card.z), card.until));
    events.on('cardTaken', ({ player, of }) => all('took', i(player), i(of)));
    events.on('relaunched', ({ player, by, tower, at, yaw }) => all('back', i(player), i(by), tower.id, at.map(short), short(yaw)));
    for (const name of ['vehicleEntered', 'vehicleLeft']) events.on(name, ({ vehicle }) => all('v', match.vehicles.all.indexOf(vehicle), vehicle));
    events.on('vehicleBroke', ({ vehicle }) => all('w', match.vehicles.all.indexOf(vehicle), i(vehicle.lastBy)));
    events.on('rocketFired', ({ player, dir, spec }) => { const p = player.position; for (const [seat] of this.seats) if (seat !== player.remote) this.#write(seat, ['z', i(player), [p.x, p.y, p.z].map(short), [dir.x, dir.y, dir.z], spec.rarity]); });
    events.on('shared', ({ player, to, item }) => { if (to?.remote !== undefined) this.#write(to.remote, ['gift', i(player), item]); });
    events.on('spotted', ({ player, at }) => { for (const [seat, p] of this.seats) if (p.team === player.team) this.#write(seat, ['spot', i(player), [short(at.x), short(at.y), short(at.z)]]); });
  }

  #write(seat, m) { this.letters.get(seat)?.push(m); }
  /** Send what has happened, in order. Long lists go out in several parts. */
  #post() {
    for (const [seat, letter] of this.letters) {
      if (!letter.length || !this.ready.has(seat)) continue;
      let part = [], size = 0;
      const send = () => { if (part.length) this.room.link?.send('w', part, seat); part = []; size = 0; };
      for (const m of letter) { const plain = this.#plain(m), n = JSON.stringify(plain).length; if (size + n > LETTER) send(); part.push(plain); size += n + 1; }
      letter.length = 0; send();
    }
  }
  #plain([k, a, b]) {
    const m = arguments[0];
    if (k === 'd') return ['d', a.id, short(a.x), short(a.y), short(a.z), a.item, a.until ?? 0, a.cool ?? 0];
    if (k === 'b') { const { kind, i, j, q, turn, mask, mat, hp, team, growLeft } = b; return ['b', a, { kind, i, j, q, turn, mask, mat, hp: Math.round(hp), team, growLeft: Math.round(growLeft) }]; }
    if (k === 's') { const { id, x, y, z, floor, yaw } = a; return ['s', { id, x, y, z, floor, yaw }]; }
    if (k === 'v') return ['v', a, b.riders.map((p) => this.#i(p))];
    return m;
  }

  /** What one guest gets to see: everyone near often, everyone far now and then. */
  #tell(seat, me, n) {
    const { match } = this, eye = (me.out && this.watched.get(seat)) || me, at = eye.position, list = [];
    match.players.forEach((p, i) => {
      if (p === me || p.out || p.aboard || p.remote !== undefined || p === this.me) return;
      const d = Math.hypot(p.position.x - at.x, p.position.z - at.z), every = match.phase === 'wait' ? 5 : p.team === me.team ? 2 : d < 70 ? 1 : d < 180 ? 3 : 18;
      if ((n + i) % every === 0) list.push([d, i, p]);
    });
    if (!this.me.out && !this.me.aboard) list.push([0, this.#i(this.me), this.me]);
    list.sort((a, b) => a[0] - b[0]);
    const rides = [];
    match.vehicles.all.forEach((v, i) => { if (v.broken) return; const moving = v.riders.length || Math.abs(v.speed) > 0.05 || v.fall; if (moving) v.told = 6; if (v.told > 0 && !(v.riders[0]?.remote >= 0)) rides.push(ride(v, i)); });
    this.room.link?.stateTo(seat, [this.id, Math.round(this.now()), packCrowd(list.slice(0, 34).map(([, i, p]) => [i, p])), rides, [me.health.now, me.health.armor].map((v) => Math.round(v * 10) / 10)]);
  }

  /** A guest wants to do something. Everything is checked before it happens. */
  #ask(seat, k, d) {
    const { match } = this, p = this.seats.get(seat);
    if (k === 'want' && p) return this.#want(seat, d);
    if (!p || p.remote === undefined || p.out) return;
    const near = (o, r) => Math.hypot(o.x - p.position.x, o.z - p.position.z) < r, budget = this.budgets.get(seat);
    if (match.mode.lockedInventory && ['take', 'put', 'open', 'bag', 'heal'].includes(k)) return;
    if (k === 'take') { const drop = match.ground.all.get(d); if (!drop || !match.canAct(p) || !near(drop, 5)) return; match.ground.take(drop); this.#write(seat, ['got', drop.item]); }
    else if (k === 'put') { const item = cleanItem(d?.item); if (item && !p.aboard) match.put(p, item, clamp(num(d.out), 0, 2.5), clamp(num(d.cool), 0, 3)); }
    else if (k === 'open') { const c = match.chests.find((x) => x.id === d); if (c && near(c, 6)) match.openChest(p, c); }
    else if (k === 'card') { const c = match.cards.find((x) => this.#i(x.player) === d); if (c && c.team === p.team && near(c, 6)) match.finishHold(p, 'card', c); }
    else if (k === 'tower') { const t = match.towers.find((x) => x.id === d); if (t && near(t, 7) && p.cards?.length && !(t.cool > match.time)) match.finishHold(p, 'tower', t); }
    else if (k === 'revive') { const o = this.#p(d); if (o?.knocked && o.team === p.team && near(o.position, 6)) o.revive(); }
    else if (k === 'vehicle') { const v = match.vehicles.all[d]; if (v && near(v, 9) && match.canAct(p)) match.vehicles.enter(p, v); }
    else if (k === 'leave') { if (p.vehicle) match.vehicles.leave(p); }
    else if (k === 'heal') { if (Object.hasOwn(items.heals, d) && match.time - (p.healedAt ?? -9) > items.heals[d].seconds * 0.6) { p.healedAt = match.time; p.health.heal(items.heals[d]); } }
    else if (k === 'jump') {
      if (p.aboard && match.jump(p)) { const at = point(d?.at); if (at && near({ x: at[0], z: at[2] }, 90)) p.position = Object.assign(p.position, { x: at[0], y: at[1], z: at[2] }); p.track.clear(); }
    }
    else if (k === 'bag') this.#bag(p, d);
    else if (k === 'build') {
      const plan = d && PIECES.includes(d.kind) && items.mats[d.mat] && [d.i, d.j, d.q, d.turn].every(Number.isInteger) ? { kind: d.kind, i: d.i, j: d.j, q: d.q, turn: ((d.turn % 4) + 4) % 4 } : null;
      if (!plan) return;
      const spec = items.mats[d.mat], old = match.building.pieces.get(match.building.keyOf(plan));
      if (match.mode.build && match.canAct(p) && near({ x: (d.i + 0.5) * 4, z: (d.j + 0.5) * 4 }, 14) && match.building.allows(plan)) match.building.put({ ...plan, mat: d.mat, hp: spec.hp * spec.start, growLeft: spec.hp * (1 - spec.start), owner: p.id, team: p.team }, p); else if (old) this.#write(seat, ['b', this.#i(p), old]); else this.#write(seat, ['r', match.building.keyOf(plan)]);
    }
    else if (k === 'edit') { const piece = match.building.pieces.get(d?.key); if (!piece || piece.team !== p.team || !Number.isInteger(d.mask)) return; if (piece.kind === 'ramp') match.building.reshape(piece.key, WHOLE, ((d.turn % 4) + 4) % 4 || 0); else match.building.edit(p, piece, d.mask); }
    else if (k === 'thing') this.#thing(p, d, budget);
    else if (k === 'rocket') { const dir = point(d?.dir), spec = specOf('rocket', guns.types.rocket.rarities.includes(d?.rarity) ? d.rarity : guns.types.rocket.rarities[0]); if (dir && Math.abs(Math.hypot(...dir) - 1) < 0.05 && budget.hits >= 1) { budget.hits--; match.events.emit('rocketFired', { player: p, spec, dir: { x: dir[0], y: dir[1], z: dir[2] } }); } }
    else if (k === 'ouch') { if (d?.amount > 0) p.hurt(Math.min(d.amount, 300), { pierce: true, how: d.how === 'fell' ? 'fell' : '' }); }
    else if (k === 'hit') { const to = this.#p(d?.i); if (to && this.#fair(p, to, d, budget)) { budget.hits--; to.hurt(d.amount, { from: p, head: !!d.head, how: d.how, distance: Math.hypot(to.position.x - p.position.x, to.position.z - p.position.z) }); } }
  }

  #bag(p, d) {
    if (!d || !Array.isArray(d.slots)) return;
    const { inventory: v, weapon: w } = p;
    v.slots = Array.from({ length: items.slots }, (_, i) => { const s = cleanItem(d.slots[i]); return s && ['gun', 'heal'].includes(s.kind) ? s : null; });
    for (const t in v.ammo) v.ammo[t] = clamp(Math.floor(num(d.ammo?.[t])), 0, guns.ammo[t].most);
    for (const t in v.mats) v.mats[t] = clamp(Math.floor(num(d.mats?.[t])), 0, items.matMost);
    v.active = Number.isInteger(d.active) && d.active >= 0 && d.active <= items.slots ? d.active : 0;
    const { held } = v, gun = held?.kind === 'gun' ? held : null;
    if (w.item?.type !== gun?.type || w.item?.rarity !== gun?.rarity) w.equip(gun); else if (gun) w.item = gun;
  }

  #thing(p, d, budget) {
    if (!Array.isArray(d) || !(d[2] > 0) || budget.things < 1) return;
    const { match } = this, amount = Math.min(d[2], 700), near = (o, r) => Math.hypot(o.x - p.position.x, o.z - p.position.z) < r;
    budget.things--;
    if (d[0] === 't') { const t = match.things[d[1]]; if (t && near(t, 420)) match.hurtThing(t, amount, p); } else if (d[0] === 'p') { const b = match.building.pieces.get(d[1]); if (b && near({ x: b.i * 4, z: b.j * 4 }, 420)) match.building.hurt(b, amount, p); } else if (d[0] === 'v') { const v = match.vehicles.all[d[1]]; if (v && near(v, 420)) match.vehicles.hurt(v, amount, d[3] ? p : null); }
  }

  /** Could they have done this? Some room is left for the time the message took. */
  #fair(p, to, { amount, how }, budget) {
    if (!(amount > 0) || p.knocked || p.aboard || to.out || to.safe || to.aboard || to.team === p.team || budget.hits < 1) return false;
    const a = p.position, b = to.position, d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    if (how === 'pickaxe') return amount <= guns.tool.damage + 0.01 && d < 7;
    if (how === 'vehicle') return !!p.vehicle && p.vehicle.riders[0] === p && amount <= 130 && d < 12;
    if (!p.inventory.slots.some((s) => s?.type === how)) return false;
    const g = Object.hasOwn(guns.types, how) ? specOf(how, Math.max(...guns.types[how].rarities, 1)) : null;
    return !!g && !g.projectile && amount <= g.damage * g.pellets * g.headshot + 0.01 && d < g.range + 15;
  }

  /** Someone left for good. A bot plays on for them. */
  gone(seat) {
    const p = this.seats.get(seat);
    if (!p || this.over) return;
    if (!this.judging) { this.missed.add(seat); return; } // The host says what happens.
    this.seats.delete(seat); this.letters.delete(seat); this.ready.delete(seat); this.watched.delete(seat);
    this.#lone(p);
    this.all('bot', this.#i(p));
    this.say(leftText(p));
    if (!this.ended) this.#animate(p);
  }
  /** Give a player a bot's mind. */
  #animate(p) {
    const { match } = this, random = createRandom((match.seed + this.#i(p) * 97) >>> 0), who = Object.keys(PEOPLE).find((k) => !PEOPLE[k].hero), bot = new Bot({ match, player: p, skill: 0.8, ability: createAbility(0.8), persona: createPersona(who, random), random });
    p.persona ??= who; match.sim.actors.get(p.id).think = (_p, dt) => bot.step(p, dt);
    if (p.state === 'ride') p.state = 'ground'; else if (!p.aboard && !p.knocked && p.state !== 'dive' && p.state !== 'glide') p.state = 'air';
  }
  /** The server chose another computer to run the match, because the last one left. */
  lead() {
    const { room, match, me } = this;
    if (this.over || this.judge === room.judge) return;
    this.judge = room.judge; this.bag = null;
    if (this.ended) return;
    if (!room.judging) { for (const p of match.players) if (p !== me && p.remote === -1) p.track = new Track({ now: this.now, clock: this.clocks.get(this.judge) }); return; }
    this.judging = true; match.asks = null;
    delete match.pace.step; delete match.pace.noise;
    for (const p of match.players) {
      delete p.hurt;
      if (p.remote >= 0) { p.track.judge = true; continue; }
      if (p === me) continue;
      this.#lone(p);
      if (p.out) continue;
      if (!p.brain?.command) this.#animate(p); else if (!p.aboard) { p.brain.target = { x: p.position.x, z: p.position.z }; p.brain.yaw = p.lookYaw; if (!p.knocked && !['dive', 'glide', 'swim'].includes(p.state)) p.state = 'ground'; }
      // What bots carried was never sent; what they held was seen.
      const { ammo, mats } = p.inventory;
      for (const t in ammo) ammo[t] = Math.max(ammo[t], Math.round(guns.ammo[t].most * 0.2));
      for (const t in mats) mats[t] = Math.max(mats[t], 60);
    }
    match.supplyAt = match.supplyAt.filter((t) => t > match.time + 5);
    this.#lead();
    if (!match.hold) { for (const seat of this.seats.keys()) this.ready.add(seat); this.#sync(); }
    this.led = match.time;
    for (const seat of this.missed) this.gone(seat);
    this.missed.clear();
  }
  /** The last host's final words may not have reached everyone: make all copies like this one. */
  #sync() {
    const { ground, building, chests, things, players } = this.match, part = (list, n) => { const out = []; for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n)); return out.length ? out : [[]]; };
    const drops = part([...ground.all.keys()].sort((a, b) => a - b), 1200);
    drops.forEach((ids, i) => this.all('sync', 'd', i ? ids[0] : 0, drops[i + 1]?.[0] ?? ground.next, ids));
    const keys = part([...building.pieces.keys()], 400);
    keys.forEach((k, i) => this.all('sync', 'p', i, keys.length, k));
    this.all('sync', 'c', 0, 0, chests.filter((c) => c.open && !c.falling).map((c) => c.id));
    this.all('sync', 'x', 0, 0, things.filter((t) => t.broken).map((t) => t.index));
    this.all('sync', 'o', 0, 0, players.flatMap((p, i) => (p.out ? [i] : [])));
  }
  /** A guest compares its copy with the new host's. */
  #compare(what, a, b, list) {
    const { match } = this, has = new Set(list), { ground, building } = match;
    if (what === 'd') { for (const d of [...ground.all.values()]) if (d.id >= a && d.id < b && !has.has(d.id)) ground.take(d); const d = list.filter((id) => !ground.all.has(id)); if (d.length) this.#request('want', { d }); }
    else if (what === 'p') { this.known = a ? this.known ?? new Set() : new Set(); for (const k of list) this.known.add(k); if (a < b - 1) return; for (const k of [...building.pieces.keys()]) if (!this.known.has(k)) building.lose(k); const p = [...this.known].filter((k) => !building.pieces.has(k)); if (p.length) this.#request('want', { p }); }
    else if (what === 'c') { for (const c of match.chests) if (has.has(c.id)) c.open = true; }
    else if (what === 'x') { for (const i of list) if (match.things[i]) match.breakThing(match.things[i]); }
    else if (what === 'o') { for (const i of list) { const p = this.#p(i); if (p && !p.out) match.strikeOut(p, null, { how: '' }); } const o = match.players.flatMap((p, i) => (p.out && !has.has(i) ? [i] : [])); if (o.length) this.#request('want', { o }); }
  }
  #want(seat, d) {
    const { match } = this, list = (l) => (Array.isArray(l) ? l.slice(0, 400) : []);
    for (const id of list(d?.d)) { const drop = match.ground.all.get(id); if (drop) this.#write(seat, ['d', drop]); }
    for (const k of list(d?.p)) { const piece = match.building.pieces.get(k); if (piece) this.#write(seat, ['b', Math.max(0, match.players.findIndex((p) => p.id === piece.owner)), piece]); }
    // Someone the last host had put out, just before it left.
    if (match.time - (this.led ?? -99) < 12) for (const i of list(d?.o)) { const p = this.#p(i); if (p?.brain && !p.out) { p.hurt(1e4, { pierce: true, how: 'storm' }); if (!p.out) p.hurt(1e4, { pierce: true, how: 'storm' }); } }
  }
  #lone(p) { p.person = false; p.remote = undefined; p.track = null; p.using = null; p.swing = 0; p.emote = null; }

  /* ======== A guest ======== */

  #copy() {
    const { match, me } = this, self = this;
    match.asks = (k, d) => this.#request(k, d);
    match.pace.step = (dt) => this.#walk(dt); match.pace.noise = () => {};
    const clock = this.clocks.get(this.judge);
    for (const p of match.players) {
      if (p === me) continue;
      if (p.brain) { p.remote = -1; p.track = new Track({ now: this.now, clock }); }
      p.hurt = (amount, o = {}) => { if (o.from === me && amount > 0) this.#request('hit', { i: this.#i(p), amount: Math.round(amount * 100) / 100, head: !!o.head, how: o.how ?? '' }); };
    }
    this.pains = new Map();
    me.hurt = function (amount, { how = '' } = {}) { if (!this.safe && this.alive && amount > 0 && how !== 'bled out') { const key = this.state === 'ground' || this.state === 'slide' ? 'fell' : ''; self.pains.set(key, (self.pains.get(key) ?? 0) + amount); } };
    match.events.on('rocketFired', ({ player, dir, spec }) => { if (player === me && !this.judging) this.#request('rocket', { dir: [dir.x, dir.y, dir.z], rarity: spec.rarity }); });
  }
  #request(k, d) {
    if (k === 'heal') this.me.healed = this.match.time;
    if (k === 'hit' || k === 'rocket') this.#tellBag(); // The host must know what they hold.
    this.room.link?.send('ask', { id: this.id, k, d }, this.judge);
  }
  #tellBag() {
    const { slots, ammo, mats, active } = this.me.inventory, bag = JSON.stringify([slots, ammo, mats, active]);
    if (bag === this.bag || this.me.out) return;
    this.bag = bag;
    this.#request('bag', { slots, ammo, mats, active });
  }

  /** Everyone is moved by their news; only you are simulated here. */
  #walk(dt) {
    const { match, me } = this, { pace, sim: { ticks } } = match;
    if (ticks % 20 === 0) {
      const at = (this.watching() ?? me).position, near = [];
      for (const p of match.living) if (p === me || p.remote >= 0) near.push([0, p]); else { const d = Math.hypot(p.position.x - at.x, p.position.z - at.z); if (d < royale.bots.nearMeters + 25 && match.phase !== 'wait') near.push([d, p]); }
      near.sort((a, b) => a[0] - b[0]);
      const keep = new Set(near.slice(0, royale.bots.nearMost + 8).map(([, p]) => p));
      for (const p of match.players) if (!p.out) if (keep.has(p)) pace.full.add(p); else pace.full.delete(p);
    }
    let mine = null;
    match.vehicles.step(dt, (p) => (p === me ? (mine = match.sim.actors.get(me.id).think(me, dt)) : IDLE));
    match.living.forEach((p, i) => { if (p !== me) { if (pace.full.has(p) || p.vehicle) p.track?.step(p, dt); else if ((ticks + i) % 4 === 0) p.track?.step(p, dt * 4); } });
    if (!me.out) {
      if (me.aboard) { if (match.sim.actors.get(me.id).think(me).jump) match.jump(me); } else if (me.vehicle) { const cmd = mine ?? match.sim.actors.get(me.id).think(me, dt); me.lookYaw = cmd.yaw; me.pitch = cmd.pitch; me.jumpHeld = cmd.jump; match.act(me, cmd, dt); } else { const cmd = match.sim.actors.get(me.id).think(me, dt); me.step(cmd, dt); match.act(me, cmd, dt); }
    }
    for (const p of match.players) if (p.out && pace.full.has(p) && (p.gone = (p.gone ?? 0) + dt) < 2) p.step({ ...IDLE, yaw: p.lookYaw }, dt);
  }

  /** The host changed the world. */
  #hear(m) {
    const { match, me } = this, { events } = match, [k, a, b, c, d, e, f, g] = m, p = () => this.#p(a);
    if (k === 'd') { const n = match.ground.next; match.ground.next = a; const drop = match.ground.drop(e, b, c, d); match.ground.next = Math.max(n, a + 1); if (f) drop.until = f; if (g) drop.cool = g; }
    else if (k === 'g') { const drop = match.ground.all.get(a); if (drop) match.ground.take(drop); }
    else if (k === 'got') match.receive(me, a);
    else if (k === 'o') { const chest = match.chests.find((x) => x.id === a), who = this.#p(b); if (!chest || chest.open) return; chest.open = true; if (who) who.score.opened++; events.emit('chestOpened', { player: who, chest }); }
    else if (k === 'x') { const t = match.things[a]; if (t) match.breakThing(t); }
    else if (k === 'b') match.building.put({ ...b, owner: this.#p(a)?.id ?? null }, p());
    else if (k === 'e') match.building.reshape(a, b, c);
    else if (k === 'r') match.building.lose(a);
    else if (k === 'h') { const piece = match.building.pieces.get(a); if (piece) { piece.hp = Math.min(b, piece.most); match.building.version++; } }
    else if (k === 's') { const crate = { ...a, kind: 'supply', open: true, falling: true }; match.supplies.push(crate); match.chests.push(crate); events.emit('supplyComing', { crate }); }
    else if (k === 'l') { const crate = match.supplies.find((x) => x.id === a); if (crate?.falling) { crate.y = crate.floor; crate.falling = false; crate.open = false; } }
    else if (k === 'ship') match.depart(a);
    else if (k === 'mode') { if (match.phase === 'wait') match.depart(); }
    else if (k === 'respawn') { const o = p(); if (o?.out) match.respawn(o); }
    else if (k === 'objective') match.objective?.apply(a);
    else if (k === 'j') { const o = p(); if (o && o !== me && o.aboard) { o.aboard = false; o.body.collider.setEnabled(true); o.skydive(b, o.yaw, 0, 0); o.track?.clear(); events.emit('jumped', { player: o }); } }
    else if (k === 'hurt') {
      const o = p(), from = this.#p(b) ?? null;
      if (!o || o.out) return;
      o.health.now = Math.max(0, num(g)); o.health.armor = Math.max(0, num(m[8]));
      events.emit('playerHurt', { player: o, from, head: !!d, taken: c, broke: !!e, how: f });
    }
    else if (k === 'k') { const o = p(); if (!o || o.out) return; Object.assign(o, { knocked: true, state: 'down', climb: null, aiming: false, sprinting: false }); o.health.now = royale.knock.health; o.body.resize(o.position, 0.9); o.grapple.drop(); events.emit('playerKnocked', { player: o, from: this.#p(b) ?? null, head: !!c, how: d }); }
    else if (k === 'up') p()?.revive();
    else if (k === 'out') { const o = p(); if (o) match.strikeOut(o, this.#p(b) ?? null, { how: c, distance: d, head: !!e, objective: !!f, respawnAt: g }); }
    else if (k === 'team') { match.placeTeam(a, b); events.emit('teamOut', { team: a, place: b }); }
    else if (k === 'over') {
      if (m[5]) match.objective?.apply(m[5]);
      match.phase = 'over';
      const winners = Array.isArray(b) ? b.map((i) => this.#p(i)).filter(Boolean) : match.players.filter((o) => o.team === a);
      match.players.forEach((o, i) => { o.score.place = Number.isFinite(d?.[i]) ? d[i] : winners.includes(o) ? 1 : Math.max(2, o.score.place || 2); });
      this.ended = true; events.emit('matchOver', { team: a, winners, reason: c }); if (this.room.match === this) this.room.match = null;
    }
    else if (k === 'card') { const o = p(); if (o) match.cards.push({ player: o, team: o.team, x: b, y: c, z: d, until: e }); }
    else if (k === 'took') { const o = p(), of = this.#p(b); match.cards = match.cards.filter((x) => x.player !== of); if (o && of) { (o.cards ??= []).push(of); events.emit('cardTaken', { player: o, of }); } }
    else if (k === 'back') { const o = p(), by = this.#p(b), tower = match.towers.find((t) => t.id === c); if (!o || !by || !tower) return; match.comeBack(o, by, tower, d, e); o.track?.clear(); by.cards = []; tower.cool = match.time + royale.reboot.coolSeconds; }
    else if (k === 'v') { const v = match.vehicles.all[a]; if (v) match.vehicles.seats(v, b.map((i) => this.#p(i)).filter(Boolean)); }
    else if (k === 'w') { const v = match.vehicles.all[a]; if (v) { v.lastBy = this.#p(b); match.vehicles.wreck(v); } }
    else if (k === 'z') this.#rocket(p(), b, c, d);
    else if (k === 'gift') events.emit('shared', { player: p(), to: me, item: b });
    else if (k === 'spot') events.emit('spotted', { player: p(), at: { x: b[0], y: b[1], z: b[2] } });
    else if (k === 'bot') { const o = p(); if (!o) return; for (const [seat, q] of this.seats) if (q === o) this.seats.delete(seat); o.remote = -1; o.brain ??= {}; o.emote = null; o.person = false; o.track = new Track({ now: this.now, clock: this.clocks.get(this.judge) }); this.say(leftText(o)); }
    else if (k === 'sync') { if (Array.isArray(d)) this.#compare(a, b, c, d); }
    else if (k === 'c') this.#time(a, b, c, d, e);
  }
  #rocket(p, at, dir, rarity) { if (!p) return; const spec = specOf('rocket', rarity); if (p.track) Object.assign(p.position, { x: at[0], y: at[1], z: at[2] }); this.match.events.emit('rocketFired', { player: p, spec, dir: { x: dir[0], y: dir[1], z: dir[2] } }); }

  #time(phase, clock, time, storm, left) {
    const { match } = this, s = match.storm;
    match.hold = false;
    if (phase === 'wait') { if (match.phase === 'wait') match.clock = clock; return; }
    if (match.phase === 'wait') { if (match.mode.groundStart) match.depart(); else return; }
    if (Math.abs(match.time - time) > 0.25) { const by = time - match.time; match.time = time; if (match.ship) match.ship.time += by; }
    if (match.mode.objective) return;
    const [n, state] = [storm >> 1, storm & 1 ? 'shrink' : 'wait'];
    if (s.phase === n && s.state === state) { if (Math.abs(s.clock - left) > 0.25) s.clock = left; return; }
    if (s.clock < 1.5 || left < 1.5) return; // One of the two is about to change by itself.
    s.phase = n; s.state = state; s.clock = left; s.from = n ? { ...s.plan[n - 1] } : { x: 0, z: 0, radius: royale.storm.first };
    if (state === 'wait') Object.assign(s, s.from);
  }

  /* ======== Everyone ======== */

  #shot({ player: p, spec, rays }) {
    if (this.over || p.remote !== undefined) return;
    const { link } = this.room, d = { id: this.id, i: this.#i(p), g: spec.type, r: rays.map(({ to, normal, target, head }) => [[short(to.x), short(to.y), short(to.z)], normal ? [normal.x, normal.y, normal.z].map(short) : 0, target ? (head ? 2 : 1) : 0]) };
    for (const [seat, q] of this.seats) { if (!this.judging && seat === this.judge) { link?.shoutTo(seat, 'shot', d); continue; } const eye = (q.out && this.watched.get(seat)) || q, far = Math.hypot(eye.position.x - p.position.x, eye.position.z - p.position.z); if (far < 170 || rays.some((r) => r.target === q)) link?.shoutTo(seat, 'shot', d); }
  }

  step() {
    const { match, me, room } = this, { link } = room;
    if (this.over) return;
    this.ticks++;
    for (const b of this.budgets.values()) { b.hits = Math.min(5, b.hits + 14 / 60); b.things = Math.min(60, b.things + 40 / 60); }
    for (const p of this.seats.values()) if (p.emote) { p.emoteTime += 1 / 60; if (p.flatSpeed > 0.6 || p.state !== 'ground' || p.weapon.hot > 0 || p.out) p.emote = null; }
    if (this.ticks % 60 === 0 && this.troubled) this.say('The connection dropped. Trying again');
    if (this.judging) {
      if (match.hold) this.#gather();
      if (this.ticks % 60 === 0 && !match.hold) this.all('c', match.phase, short(match.clock), short(match.time), match.storm.phase * 2 + (match.storm.state === 'shrink' ? 1 : 0), short(match.storm.clock));
      if (match.objective && this.ticks % 6 === 0) this.all('objective', match.objective.snapshot());
      if (this.ticks % 3 === 0) this.#post();
      if (this.ticks % 20 === 0) match.pace.others = [...this.seats].map(([seat, p]) => (p.out ? this.watched.get(seat) : p)).filter((p) => p && !p.out);
      if (this.ticks % SEND === 0) { const n = this.ticks / SEND; for (const [seat, p] of this.seats) if (this.ready.has(seat)) this.#tell(seat, p, n); for (const v of match.vehicles.all) if (v.told > 0) v.told--; for (const p of this.seats.values()) if (!p.out && p.landedAt === undefined && p.state === 'ground' && !p.aboard && match.phase !== 'wait') p.landedAt = match.time; this.watched.forEach((p, seat) => { if (p.out) this.watched.delete(seat); }); }
      return;
    }
    if (match.hold && this.ticks % 60 === 1) { this.#request('ready', { layout: this.layout() }); this.say('Waiting for the others'); if ((this.waited += 1) > PATIENCE + 15) room.app.stopped('The host did not start the match.'); }
    if (this.ticks % 12 === 0) for (const [how, amount] of this.pains) { this.pains.delete(how); if (amount > 0.01) this.#request('ouch', { amount, how }); }
    if (this.ticks % 20 === 0) this.#tellBag();
    if (this.ticks % SEND === 0) { const w = this.watching(), v = me.vehicle, i = v?.riders[0] === me ? match.vehicles.all.indexOf(v) : -1, news = [this.id, Math.round(this.now()), packCrowd(me.out || me.aboard ? [] : [[this.#i(me), me]]), i >= 0 ? [ride(v, i)] : [], w ? this.#i(w) : -1], slow = Math.floor(this.ticks / SEND) % 12 === 0;
      // The host and whoever is near or watching hears often, the rest once a second.
      for (const [seat, p] of this.seats) { const eye = (p.out && this.watched.get(seat)) || p; if (seat === this.judge || slow || p.team === me.team || eye === me || Math.hypot(eye.position.x - me.position.x, eye.position.z - me.position.z) < 200) link?.stateTo(seat, news); } }
  }

  /** Wait until every island is loaded, but not for ever. */
  #gather() {
    this.waited += 1 / 60;
    const late = [...this.seats].filter(([seat]) => !this.ready.has(seat));
    if (!late.length) { this.match.hold = false; this.all('c', 'wait', short(this.match.clock), 0, 0, 0); } else if (this.waited > PATIENCE) for (const [seat] of late) this.gone(seat); else if (this.ticks % 60 === 1) this.say(`Waiting for ${late.length === 1 ? late[0][1].name : 'the others'}`);
  }

  /* ---- What the room calls ---- */

  trouble(on) { this.troubled = on; }

  state([id, time, crowd, rides, last], seat) {
    const { match } = this, from = this.seats.get(seat);
    if (this.over || id !== this.id || !Number.isFinite(time) || !this.clocks.has(seat)) return;
    const at = this.clocks.get(seat).hear(time, this.now()), chief = seat === this.judge && !this.judging;
    for (const s of unpackCrowd(crowd)) { const p = match.players[s.i]; if (p && p !== this.me && (chief ? p === from || p.remote === -1 : p === from)) p.track?.add(s, at); }
    if (Array.isArray(rides)) for (const r of rides.slice(0, 60)) {
      const v = Array.isArray(r) && r.length === 9 && r.every(Number.isFinite) ? match.vehicles.all[r[0]] : null;
      if (!v || v.broken || v.riders[0] === this.me || (chief ? false : v.riders[0] !== from)) continue;
      if (chief && v.riders[0]?.remote >= 0 && v.riders[0] !== from) continue; // Their driver tells us.
      v.far = { x: r[1], y: r[2], z: r[3], yaw: r[4], pitch: r[5], roll: r[6], speed: clamp(r[7], -60, 60), steer: r[8], age: 0 };
    }
    if (chief) { if (point([...(Array.isArray(last) ? last : []), 0]) && !(match.time - (this.me.healed ?? -9) < 0.6) && !this.me.out && this.me.alive) { if (last[0] > 0) this.me.health.now = last[0]; this.me.health.armor = Math.max(0, last[1]); } } else if (this.judging) { this.#watches(seat, last); } else this.#watches(seat, last);
  }

  #watches(seat, i) { const w = this.#p(i); if (w && !w.out) this.watched.set(seat, w); else this.watched.delete(seat); }

  shout(k, d, seat) {
    if (this.over || !d) return;
    const { match } = this, who = this.seats.get(seat);
    if (k === 'emote') { const item = itemOf(d.emote); if (who && item?.type === 'emote' && !who.out && who.state === 'ground') { who.emote = item.move; who.emoteTime = 0; } return; }
    if (k === 'ping') { const at = point(d.at); if (at && who && d.id === this.id && who.team === this.me.team) { this.pinged?.({ x: at[0], y: at[1], z: at[2] }, who); } if (at && who && this.judging) match.order = { team: who.team, x: at[0], z: at[2], until: match.time + 14 }; return; }
    if (k !== 'shot' || d.id !== this.id || !Array.isArray(d.r) || d.r.length > 20 || !Object.hasOwn(guns.types, d.g)) return;
    const p = this.#p(d.i);
    if (!p || p === this.me || !(p === who || (seat === this.judge && p.remote === -1)) || p.out) return;
    const rays = d.r.map((r) => ({ to: point(r?.[0]), normal: point(r?.[1]), hit: r?.[2] })).filter((r) => r.to).map(({ to, normal, hit }) => { const at = { x: to[0], y: to[1], z: to[2] }; return { to: at, normal: normal && { x: normal[0], y: normal[1], z: normal[2] }, target: hit ? this.#closest(at) : null, head: hit === 2, thing: null, damage: 0 }; });
    p.weapon.hot = 0.7;
    match.events.emit('weaponFired', { player: p, spec: specOf(d.g, p.weapon.item?.rarity ?? 1), rays, ...rays[0] });
  }
  #closest(at) { let best = this.me, near = Infinity; for (const p of this.match.pace.full) { const d = Math.hypot(p.position.x - at.x, p.position.y + 1 - at.y, p.position.z - at.z); if (d < near) { near = d; best = p; } } return best; }

  event(k, d, seat) {
    if (this.over || !d) return;
    if (k === 'w') { if (seat === this.judge && Array.isArray(d)) for (const m of d) this.#hear(m); return; }
    if (k !== 'ask' || !this.judging || d.id !== this.id) return;
    if (!this.seats.has(seat)) { if (d.k === 'ready') this.room.link?.send('stop', 'The match started without you, because loading took too long.', seat); return; }
    if (d.k === 'ready') { if (d.d?.layout !== this.layout()) { this.room.link?.send('stop', 'One of the browsers builds the island differently. Use the same browser, such as Chrome, on every computer.', seat); this.gone(seat); return; } this.ready.add(seat); return; }
    this.#ask(seat, d.k, d.d);
  }
  layout() { return this.laid ??= layoutOf(this.match); }

  /** Your teammates see where you point, and bots on your team go there. */
  ping(at) { this.room.link?.shout('ping', { id: this.id, at: [short(at.x), short(at.y), short(at.z)] }); }

  stop() {
    if (this.over) return;
    const { room } = this, last = room.matches === this.id; // Or has the next match begun?
    if (this.judging && last) this.#post(); // So nothing that happened here is lost.
    this.over = true;
    if (room.match === this) room.match = null;
    this.match.asks = null;
    if (last) room.finished();
  }
}
const leftText = (p) => (p.out ? `${p.name} left` : `${p.name} left. A bot plays on for them`);
const ride = (v, i) => [i, short(v.x), short(v.y), short(v.z), short(v.yaw), short(v.pitch), short(v.roll), short(v.speed), short(v.steer ?? 0)];
