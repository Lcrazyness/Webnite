// A duel against a friend. Each computer moves its own player and decides what its own shots meet, so nothing you do waits
// for the internet. The host's computer keeps the health, the rounds and the score, and checks every hit before it counts.
import online from '../../config/online.json' with { type: 'json' };
import { gunItem } from '../../shared/rules/customDuel.js';
import { Duel } from '../../shared/rules/duel.js';
import { Player } from '../../shared/rules/player.js';
import { applyCustom } from '../../shared/rules/progress.js';
import { clamp } from '../../shared/sim/math.js';
import { STEP } from '../../shared/sim/simulation.js';
import { yard } from '../../shared/world/yard.js';
import { pack, Puppet, unpack } from './puppet.js';

const EVERY = Math.max(1, Math.round(1 / STEP / online.statesPerSecond)), short = (v) => Math.round(v * 100) / 100;
/** Moments the other computer should also see and hear. */
const SHOWN = { playerJumped: [], playerLanded: ['height', 'hard'], playerSplashed: ['speed'], playerSurfaced: ['breath'] };
const point = (p) => (Array.isArray(p) && p.length === 3 && p.every((n) => Number.isFinite(n) && Math.abs(n) < 5000) ? { x: p[0], y: p[1], z: p[2] } : null);
const wait = () => ({ phase: 'wait', clock: 0, score: [0, 0], round: 0, seconds: 0, frozen: true });

export class OnlineDuel {
  /** @param {{sim: object, you: object, foe: object, room: object, hud: object, record: (r: object) => void, save: (p: object) => void, now?: () => number}} parts */
  constructor(parts) {
    Object.assign(this, { now: () => performance.now(), duel: null, ranked: false, custom: null, skill: 0, id: 0 }, parts);
    const { sim, foe, you } = this, seat = sim.actors.get(foe.player.id);
    seat.active = false; foe.player.body.collider.setEnabled(false);
    this.puppet = new Puppet(foe.player);
    this.onDone = () => {};
    const own = (p) => this.active && p === you.player, { events } = sim;
    events.on('weaponFired', ({ player, rays }) => { if (own(player)) this.#send('shot', { r: rays.map(({ to, normal, target, head }) => [[short(to.x), short(to.y), short(to.z)], normal ? [short(normal.x), short(normal.y), short(normal.z)] : null, target ? (head ? 2 : 1) : 0]) }); });
    for (const [name, keys] of Object.entries(SHOWN)) events.on(name, (e) => { if (own(e.player)) this.#send('do', { e: name, ...Object.fromEntries(keys.map((k) => [k, e[k]])) }); });
    const tell = (name, more) => events.on(name, (e) => { if (this.active && this.host && this.duel instanceof Duel) this.#send(name, more(e)); });
    tell('roundReady', () => ({ round: this.duel.round, score: this.duel.score }));
    tell('roundStarted', () => ({}));
    tell('roundOver', ({ winner, reason }) => ({ winner, reason, score: this.duel.score }));
    events.on('duelOver', () => { if (!this.active || !this.host) return; const { score, stats, seconds } = this.duel; this.#send('duelOver', { score, stats, seconds }); this.#finish(); });
    events.on('roundReady', () => { if (this.active) this.puppet.clear(); });
  }

  get active() { return !!this.duel; }
  get frozen() { return !!this.duel?.frozen; }
  get actors() { return [this.you, this.foe]; }
  get mates() { return []; }
  get name() { return this.room.mate?.name ?? 'Friend'; }
  /** Rounds of different matches must never be mixed up. */
  get mark() { return this.id * 100 + (this.duel?.round ?? 0); }
  #send(k, d) { this.room.link?.send(k, { m: this.mark, ...d }); }

  start(plan, id) {
    this.stop();
    const { you, foe, room } = this;
    Object.assign(this, { plan, id, host: room.host, both: false, told: false, ticks: 0, troubled: 0, hits: 3, duel: wait() });
    for (const a of [you, foe]) { a.player.weapon.equip(gunItem(plan.gun)); a.player.refresh(); }
    you.player.team = 0; foe.player.team = 1;
    this.#place(1);
    this.#own();
    room.match = this;
    if (!room.ready) setTimeout(() => { if (this.id === id && this.active) room.app.stopped('Your friend left.'); });
  }

  /** Who may take health away. The host's word is final; the other computer only asks. */
  #own() {
    const { you, foe, host } = this;
    if (host) {
      const tell = (who) => function (amount, o = {}) { if (this.alive && amount > 0) who.#send('hurt', { who: this === you.player ? 0 : 1, amount, head: !!o.head, pierce: !!o.pierce, by: !!o.from, how: o.how ?? '' }); Player.prototype.hurt.call(this, amount, o); };
      you.player.hurt = foe.player.hurt = tell(this);
    } else {
      foe.player.hurt = (amount, o = {}) => this.#send('hit', { amount, head: !!o.head, how: o.how ?? '' });
      you.player.hurt = (amount, o = {}) => this.#send('ouch', { amount, how: o.how ?? '' });
    }
  }

  /** Both to their ends of the yard. The host starts at the first. */
  #place(round) { [this.you, this.foe].forEach((a, i) => { const end = ((this.host ? i : 1 - i) + round - 1) % 2, { position, yaw } = yard.spot(end, 0); a.player.teleport(position, yaw); }); }

  /** Move the friend. Runs before each simulation step. */
  before() { if (this.active) this.puppet.apply(this.now()); }

  step() {
    const { duel } = this;
    if (!duel) return;
    if (!this.told) { this.told = true; this.room.link?.send('loaded', { id: this.id }); }
    this.hits = Math.min(3, this.hits + STEP * this.you.player.weapon.spec.perSecond * 1.3);
    if (this.host) {
      if (duel instanceof Duel) duel.step();
      else if (this.both) { this.duel = { ...wait(), round: 1 }; this.duel = this.#open(); }
    } else if (['ready', 'fight', 'after'].includes(duel.phase)) { duel.clock = Math.max(0, duel.clock - STEP); duel.seconds += STEP; }
    if (this.active && ++this.ticks % EVERY === 0) this.room.link?.state(pack(this.you.player, this.mark, this.now()));
    if (duel.phase === 'wait' && this.ticks % 60 === 1) this.hud.banner(`Waiting for ${this.name}`, 1.5);
    if (this.troubled && this.ticks % 60 === 1) this.hud.say('The connection dropped. Trying again', 1.5);
  }

  #open() {
    const duel = new Duel(this.sim, [this.you.player, this.foe.player], yard, { roundsToWin: this.plan.rounds, roundSeconds: this.plan.seconds });
    // The first round began inside the constructor, before anyone could be told.
    this.duel = duel;
    this.#send('roundReady', { round: 1, score: [0, 0] });
    return duel;
  }

  trouble(on) { this.troubled = on; }

  state(list) {
    const s = unpack(list.slice(1));
    if (s && this.active && s.round === this.mark) this.puppet.add(s, this.now());
  }

  /** Something the other computer said. */
  event(k, d) {
    if (!this.active || !d) return;
    const { you, foe, duel, sim: { events } } = this;
    if (k === 'loaded') { if (d.id === this.id) this.both = true; return; }
    if (k === 'roundReady' && !this.host) return this.#round(d);
    if (d.m !== this.mark) return; // From a round that is over.
    if (k === 'shot') this.#shot(d);
    else if (k === 'do' && SHOWN[d.e]) events.emit(d.e, { player: foe.player, ...Object.fromEntries(SHOWN[d.e].map((n) => [n, n === 'hard' ? !!d[n] : clamp(Number(d[n]) || 0, 0, 100)])) });
    else if (this.host) {
      if (duel.phase !== 'fight' || !(d.amount > 0)) return;
      if (k === 'ouch') foe.player.hurt(d.amount, { pierce: true, how: 'fell' });
      else if (k === 'hit' && this.#fair(d)) { foe.player.weapon.hits++; if (d.head) foe.player.weapon.heads++; you.player.hurt(d.amount, { from: foe.player, head: !!d.head, how: foe.player.weapon.spec.type }); }
    } else if (k === 'hurt') {
      const mine = d.who === 1, p = mine ? you.player : foe.player;
      if (d.amount > 0) Player.prototype.hurt.call(p, d.amount, { from: d.by ? (mine ? foe : you).player : null, head: !!d.head, pierce: !!d.pierce, how: String(d.how) });
    } else if (k === 'roundStarted') { Object.assign(duel, { phase: 'fight', frozen: false, clock: this.plan.seconds }); events.emit('roundStarted', {}); }
    else if (k === 'roundOver') { duel.phase = 'after'; duel.score = this.#flip(d.score); events.emit('roundOver', { winner: d.winner < 0 ? -1 : 1 - d.winner, reason: d.reason }); }
    else if (k === 'duelOver') { duel.score = this.#flip(d.score); duel.stats = [this.#stats(d.stats?.[1]), this.#stats(d.stats?.[0])]; duel.seconds = clamp(Number(d.seconds) || 0, 0, 7200); this.#finish(); }
  }

  #flip(score) { const n = (v) => clamp(Math.round(Number(v) || 0), 0, 9); return [n(score?.[1]), n(score?.[0])]; }
  #stats(s) { return Object.fromEntries(['damage', 'shots', 'hits', 'heads', 'elims'].map((k) => [k, clamp(Number(s?.[k]) || 0, 0, 1e5)])); }

  /** Could the friend's gun have done this? */
  #fair({ amount }) {
    const { spec } = this.foe.player.weapon, a = this.you.player.position, b = this.foe.player.position;
    if (!this.foe.player.alive || this.hits < 1 || amount > spec.damage * spec.pellets * spec.headshot + 0.01 || Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > spec.range + 6) return false;
    this.hits--;
    return true;
  }

  #round(d) {
    const { you, foe } = this;
    if (!Number.isInteger(d.round) || d.m !== this.id * 100 + d.round) return;
    this.duel = { ...this.duel, round: d.round, phase: 'ready', frozen: true, clock: 0, score: this.#flip(d.score) };
    for (const a of [you, foe]) a.player.refresh();
    this.#place(d.round);
    this.sim.events.emit('roundReady', { round: d.round });
  }

  #shot({ r }) {
    const { foe, you } = this, { weapon } = foe.player;
    if (!Array.isArray(r) || r.length > 20) return;
    const rays = r.map((x) => ({ to: point(x?.[0]), normal: point(x?.[1]), target: x?.[2] ? you.player : null, head: x?.[2] === 2, thing: null, damage: 0 })).filter((x) => x.to);
    if (this.host && this.duel.phase === 'fight') weapon.shots++;
    weapon.hot = 0.7;
    this.sim.events.emit('weaponFired', { player: foe.player, spec: weapon.spec, rays, ...rays[0] });
  }

  #finish() {
    const { score, stats, seconds } = this.duel, won = score[0] > score[1], before = this.profile().progress, outcome = applyCustom(before, stats[0]);
    this.save(outcome.progress);
    this.record({ mode: 'online', won, score: [...score], sides: [1, 1], ...stats[0], seconds, xp: outcome.gained, at: Date.now() });
    this.onDone({ ...outcome, before, won, score: [...score], stats: stats[0], ranked: false, custom: false, friend: this.name, sides: [1, 1], tier: '', nextTier: '' });
    this.stop();
  }

  /** Leave before the end. Nothing is recorded for either player. */
  forfeit() { if (this.active) this.room.link?.send('quit'); this.stop(); }

  stop() {
    if (!this.active) return;
    if (this.duel instanceof Duel) this.duel.cancel();
    this.duel = null;
    if (this.room.match === this) this.room.match = null;
    const { you, foe } = this;
    delete you.player.hurt; delete foe.player.hurt;
    foe.player.body.collider.setEnabled(false); you.player.team = foe.player.team = -1;
    this.puppet.clear();
  }
}
