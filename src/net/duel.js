// Online duels, from one against one to four against four. Each computer moves its own player and decides what its own shots
// meet, so nothing you do waits for the internet. The host's computer also plays the bots, keeps the health, the rounds and
// the score, and checks every hit before it counts.
import online from '../../config/online.json' with { type: 'json' };
import { Fighter } from '../../shared/ai/fighter.js';
import { createAbility, createPersona, PEOPLE } from '../../shared/ai/persona.js';
import { gunItem, skillOf } from '../../shared/rules/customDuel.js';
import { Duel } from '../../shared/rules/duel.js';
import { emptyCommand, Player } from '../../shared/rules/player.js';
import { itemOf } from '../../shared/rules/profile.js';
import { applyCustom } from '../../shared/rules/progress.js';
import { clamp } from '../../shared/sim/math.js';
import { createRandom } from '../../shared/sim/random.js';
import { STEP } from '../../shared/sim/simulation.js';
import { yard } from '../../shared/world/yard.js';
import { pack, Puppet, unpack } from './puppet.js';

const short = (v) => Math.round(v * 100) / 100, STILL = emptyCommand(), PATIENCE = 90; // Seconds to wait for a slow computer to load.
/** Moments the other computers should also see and hear. */
const SHOWN = { playerJumped: [], playerLanded: ['height', 'hard'], playerSplashed: ['speed'], playerSurfaced: ['breath'] };
const point = (p) => (Array.isArray(p) && p.length === 3 && p.every((n) => Number.isFinite(n) && Math.abs(n) < 5000) ? { x: p[0], y: p[1], z: p[2] } : null);
const wait = () => ({ phase: 'wait', clock: 0, score: [0, 0], round: 0, seconds: 0, frozen: true, sides: [[], []] });

export class OnlineDuel {
  /**
   * @param {{sim: object, you: object, add: () => object, dress: (actor: object, fighter: object) => void, nav: object, room: object, hud: object, profile: () => object, record: (r: object) => void, save: (p: object) => void, now?: () => number}} parts
   * `nameOf` names a bot. `add` makes another actor for the pool, and `dress` gives it the looks of a fighter.
   */
  constructor(parts) {
    Object.assign(this, { now: () => performance.now(), dress() {}, nameOf: (who) => who, duel: null, ranked: false, custom: null, skill: 0, id: 0, pool: [], cast: [] }, parts);
    this.onDone = () => {};
    const { events } = this.sim, ours = (p) => (this.active ? this.cast.find((c) => c.player === p && c.owner === this.room.seat) : null), judge = () => this.active && this.judging && this.duel instanceof Duel;
    events.on('weaponFired', ({ player, rays }) => { const c = ours(player); if (c) this.room.link?.shout('shot', { m: this.mark, i: c.i, r: rays.map(({ to, normal, target, head }) => [[short(to.x), short(to.y), short(to.z)], normal ? [short(normal.x), short(normal.y), short(normal.z)] : 0, target ? (head ? 2 : 1) : 0]) }); });
    for (const [name, keys] of Object.entries(SHOWN)) events.on(name, (e) => { const c = ours(e.player); if (c) this.room.link?.shout('do', { m: this.mark, i: c.i, e: name, ...Object.fromEntries(keys.map((k) => [k, e[k]])) }); });
    events.on('roundReady', () => { if (!this.active) return; for (const c of this.cast) { c.puppet.clear(); c.brain?.reset(); c.player.emote = null; } });
    const tell = (name, more) => events.on(name, (e) => { if (judge()) this.#send(name, more(e)); });
    tell('roundReady', () => ({ round: this.duel.round, score: this.duel.score }));
    tell('roundStarted', () => ({}));
    tell('roundOver', ({ winner, reason }) => ({ winner, reason, score: this.duel.score }));
    events.on('duelOver', () => { if (!judge()) return; const { score, seconds } = this.duel; this.stats = this.cast.map((c) => this.duel.stats[this.duel.players.indexOf(c.player)]); this.#send('duelOver', { score, stats: this.stats, seconds }); this.#finish(); });
    events.on('playerFell', ({ player, from }) => { if (this.active && this.custom) { const a = this.cast.find((c) => c.player === from), b = this.cast.find((c) => c.player === player); if (b) this.hud.say(a && a !== b ? `${a.name} knocked out ${b.name}` : `${b.name} is out`, 2.4); } });
  }

  get active() { return !!this.duel; }
  get frozen() { return !!this.duel?.frozen; }
  /** Everyone drawn, you first. */
  get actors() { return [this.you, ...this.cast.filter((c) => !c.mine).map((c) => c.actor)]; }
  get mates() { return this.cast.filter((c) => !c.mine && c.side === this.mine?.side).map((c) => c.actor); }
  get rivals() { return this.cast.filter((c) => c.side !== this.mine?.side); }
  /** The one opponent, or the other team. */
  get name() { return this.rivals.length === 1 ? this.rivals[0].name : 'Other team'; }
  get late() { return Math.max(0, ...this.cast.filter((c) => c.owner !== this.room.seat).map((c) => c.puppet.delay)); }
  /** Rounds of different matches must never be mixed up. */
  get mark() { return this.id * 1000 + (this.duel?.round ?? 0); }
  #send(k, d, to = null) { this.room.link?.send(k, { m: this.mark, ...d }, to); }

  /** @param {{gun: string, rounds: number, seconds: number, id: number, fighters: Array<{seat: number, side: number, name?: string, worn?: object, who?: string, skill?: string, bot?: boolean, mine?: boolean}>}} plan */
  start(plan) {
    this.stop();
    const { you, room } = this;
    this.judge = room.judge; this.judging = room.judging;
    // The host's side is the first on every computer.
    const lead = plan.fighters.find((f) => f.seat === this.judge)?.side ?? 0;
    let used = 0;
    const seen = {};
    this.cast = plan.fighters.map((f, i) => {
      const spare = f.mine ? null : (this.pool[used++] ??= this.#recruit(used)), actor = f.mine ? you : spare.actor;
      const plain = f.name ?? this.nameOf(f.who), n = seen[plain] = (seen[plain] ?? 0) + 1;
      return { i, f, spare, actor, player: actor.player, mine: !!f.mine, side: f.side === lead ? 0 : 1, owner: f.bot ? this.judge : f.seat, human: !f.bot, name: `${plain}${f.bot ? ' (bot)' : n > 1 ? ` ${n}` : ''}`, puppet: spare?.puppet ?? new Puppet(actor.player), brain: null, loaded: !!f.mine || !!f.bot, hits: 3 };
    });
    this.mine = this.cast.find((c) => c.mine);
    this.sides = [0, 1].map((s) => this.cast.filter((c) => c.side === s));
    Object.assign(this, { plan, id: plan.id, told: false, ticks: 0, waited: 0, troubled: false, stats: null, custom: this.cast.length > 2, every: Math.max(1, Math.round(1 / STEP / (this.cast.length > 2 ? online.crowdStatesPerSecond : online.statesPerSecond))), duel: wait() });
    this.random = createRandom((Date.now() ^ plan.id) >>> 0);
    for (const c of this.cast) {
      c.player.weapon.equip(gunItem(plan.gun)); c.player.refresh(); c.player.emote = null;
      c.player.team = c.side === this.mine.side ? 0 : 1;
      c.puppet.clear();
      if (!c.mine) this.dress(c.actor, c.f);
      c.actor.label = c.name;
    }
    if (this.judging) for (const c of this.cast) if (c.f.bot) this.#wake(c);
    this.#place(1); this.#own();
    this.duel.sides = this.#mirror();
    room.match = this;
    if (!room.open) setTimeout(() => { if (this.id === plan.id && this.active) room.app.stopped('The room closed.'); });
  }

  #recruit(n) {
    const actor = this.add(n), seat = this.sim.actors.get(actor.player.id), spare = { actor, seat, puppet: new Puppet(actor.player), brain: null };
    seat.active = false; seat.think = () => spare.brain?.step(this.frozen) ?? STILL;
    actor.player.body.collider.setEnabled(false);
    return spare;
  }

  /** This computer plays the bot from now on. */
  #wake(c) {
    const who = c.f.who ?? Object.keys(PEOPLE)[c.i % Object.keys(PEOPLE).length], persona = createPersona(who, this.random);
    if (['shotgun', 'smg'].includes(c.player.weapon.spec.class)) persona.range *= 0.55; // Short guns go in close.
    c.owner = this.room.seat;
    c.brain = c.spare.brain = new Fighter({ player: c.player, foes: this.cast.filter((o) => o.side !== c.side).map((o) => o.player), nav: this.nav, events: this.sim.events, ability: createAbility(skillOf({ skill: c.f.skill ?? 'normal' }, 0.35)), persona, random: this.random });
    c.spare.seat.active = true;
  }

  /** Your side first. */
  #mirror() { const s = this.sides.map((side) => side.map((c) => c.player)); return this.mine.side ? s.reverse() : s; }
  get flips() { return this.mine.side === 1; }

  /** Who may take health away. The host's word is final; the other computers only ask. */
  #own() {
    const self = this;
    for (const c of this.cast) {
      if (this.judging) c.player.hurt = function (amount, o = {}) { if (this.alive && amount > 0) self.#send('hurt', { i: c.i, amount, head: !!o.head, pierce: !!o.pierce, by: o.from ? self.cast.findIndex((x) => x.player === o.from) : -1, how: o.how ?? '' }); Player.prototype.hurt.call(this, amount, o); };
      else if (c.mine) c.player.hurt = (amount) => this.#send('ouch', { amount }, this.judge);
      else c.player.hurt = (amount, o = {}) => { if (o.from === this.you.player) this.#send('hit', { i: c.i, amount, head: !!o.head }, this.judge); };
    }
  }

  #place(round) { this.sides.forEach((side, s) => side.forEach((c, n) => { const { position, yaw } = yard.spot((s + round - 1) % 2, n); c.player.teleport(position, yaw); })); }

  /** Move everyone who is played elsewhere. Runs before each simulation step. */
  before() { if (this.active) for (const c of this.cast) if (c.owner !== this.room.seat) c.puppet.apply(this.now()); }

  step() {
    const { duel } = this;
    if (!duel) return;
    if (!this.told) { this.told = true; this.room.link?.send('loaded', { id: this.id }, this.judging ? null : this.judge); }
    const refill = STEP * this.you.player.weapon.spec.perSecond * 1.3;
    for (const c of this.cast) { c.hits = Math.min(3, c.hits + refill); this.#dance(c.player); }
    if (this.judging) {
      if (duel instanceof Duel) duel.step();
      else if (this.cast.every((c) => c.loaded)) this.#open();
      else if ((this.waited += STEP) > PATIENCE) for (const c of this.cast) if (!c.loaded) this.gone(c.owner);
    } else if (['ready', 'fight', 'after'].includes(duel.phase)) { duel.clock = Math.max(0, duel.clock - STEP); duel.seconds += STEP; }
    if (!this.active) return;
    if (++this.ticks % this.every === 0) { const now = this.now(); this.room.link?.state(this.cast.filter((c) => c.owner === this.room.seat).map((c) => [c.i, ...pack(c.player, this.mark, now)])); }
    if (this.ticks % 60 !== 1) return;
    if (this.duel.phase === 'wait') { const late = this.cast.filter((c) => !c.loaded); this.hud.banner(`Waiting for ${late.length === 1 ? late[0].name : 'the others'}`, 1.5); }
    if (this.troubled) this.hud.say('The connection dropped. Trying again', 1.5);
  }

  #dance(p) { if (!p.emote) return; p.emoteTime += STEP; if (p.flatSpeed > 0.6 || p.state !== 'ground' || p.weapon.hot > 0 || p.aiming || !p.alive) p.emote = null; }

  #open() {
    // The first round begins inside the constructor, before anyone can be told.
    this.duel = { ...wait(), round: 1 };
    this.duel = new Duel(this.sim, this.sides.map((s) => s.map((c) => c.player)), yard, { roundsToWin: this.plan.rounds, roundSeconds: this.plan.seconds });
    this.#send('roundReady', { round: 1, score: [0, 0] });
  }

  trouble(on) { this.troubled = on; }

  /** Someone left for good. The host's computer plays on for them, unless no person is left on that side. */
  gone(seat) {
    if (!this.active) return;
    const lost = this.cast.filter((c) => c.human && c.owner === seat);
    if (!lost.length) return;
    if (!this.judging) return; // The host decides, and says so.
    for (const c of lost) c.human = false;
    if (!this.cast.some((c) => c.human && c.side === 1) && this.cast.some((c) => c.side === 1 && !c.f.bot)) {
      const why = `${lost[0].name} left the match.`;
      this.room.link?.send('stop', why);
      this.room.app.stopped(why);
      return;
    }
    for (const c of lost) { this.#takeOver(c); this.#wake(c); c.loaded = true; this.room.link?.send('over', { id: this.id, i: c.i }); }
  }
  #takeOver(c) { this.hud.say(`${c.name} left. A bot plays on for them`, 4); c.name = c.actor.label = `${c.name} (bot)`; c.puppet.clear(); c.player.climb = null; if (c.player.alive) c.player.state = 'air'; c.player.grapple.reset(); }

  state(list, seat) {
    if (!this.active) return;
    for (const l of list.slice(0, 8)) {
      const c = Array.isArray(l) ? this.cast[l[0]] : null, s = c && c.owner === seat && !c.mine ? unpack(l.slice(1)) : null;
      if (s && s.round === this.mark) c.puppet.add(s, this.now());
    }
  }

  /** Things to see and hear, from whoever plays that fighter. */
  shout(k, d, seat) {
    if (!this.active || !d) return;
    if (k === 'emote') { const c = this.cast.find((x) => x.f.seat === seat && x.human); if (c) this.#emote(c, d.emote); return; }
    const c = this.cast[d.i];
    if (d.m !== this.mark || !c || c.owner !== seat || c.mine) return;
    if (k === 'shot') this.#shot(c, d);
    else if (k === 'do' && Object.hasOwn(SHOWN, d.e)) this.sim.events.emit(d.e, { player: c.player, ...Object.fromEntries(SHOWN[d.e].map((n) => [n, n === 'hard' ? !!d[n] : clamp(Number(d[n]) || 0, 0, 100)])) });
  }
  #emote(c, id) { const item = itemOf(id); if (item?.type === 'emote' && c.player.alive && c.player.state === 'ground') { c.player.emote = item.move; c.player.emoteTime = 0; } }
  /** Your own emote. */
  emote(id) { if (this.active) this.#emote(this.mine, id); }

  /** Something another computer said, in order. */
  event(k, d, seat) {
    if (!this.active || !d) return;
    const { duel, sim: { events } } = this;
    if (k === 'loaded') { if (d.id === this.id) for (const c of this.cast) if (c.owner === seat) c.loaded = true; return; }
    if (this.judging) {
      const from = this.cast.find((c) => c.human && c.owner === seat && !c.mine);
      if (!from || d.m !== this.mark || duel.phase !== 'fight' || !(d.amount > 0)) return;
      if (k === 'ouch') from.player.hurt(d.amount, { pierce: true, how: 'fell' });
      else if (k === 'hit') { const to = this.cast[d.i]; if (!to || to.side === from.side || !this.#fair(from, to, d.amount)) return; from.player.weapon.hits++; if (d.head) from.player.weapon.heads++; to.player.hurt(d.amount, { from: from.player, head: !!d.head, how: from.player.weapon.spec.type }); }
      return;
    }
    if (seat !== this.judge) return;
    if (k === 'over') { const c = this.cast[d.i]; if (d.id === this.id && c && !c.mine) { this.#takeOver(c); c.owner = this.judge; c.human = false; } return; }
    if (k === 'roundReady') return this.#round(d);
    if (d.m !== this.mark) return; // From a round that is over.
    if (k === 'hurt') { const c = this.cast[d.i]; if (c && d.amount > 0) Player.prototype.hurt.call(c.player, d.amount, { from: this.cast[d.by]?.player ?? null, head: !!d.head, pierce: !!d.pierce, how: String(d.how) }); } else if (k === 'roundStarted') { Object.assign(duel, { phase: 'fight', frozen: false, clock: this.plan.seconds }); events.emit('roundStarted', {}); } else if (k === 'roundOver') { duel.phase = 'after'; duel.score = this.#flip(d.score); events.emit('roundOver', { winner: d.winner !== 0 && d.winner !== 1 ? -1 : this.flips ? 1 - d.winner : d.winner, reason: d.reason }); } else if (k === 'duelOver') { duel.score = this.#flip(d.score); this.stats = this.cast.map((c) => this.#clean(d.stats?.[c.i])); duel.seconds = clamp(Number(d.seconds) || 0, 0, 14400); this.#finish(); }
  }

  #flip(score) { const n = (v) => clamp(Math.round(Number(v) || 0), 0, 99), s = [n(score?.[0]), n(score?.[1])]; return this.flips ? s.reverse() : s; }
  #clean(s) { return Object.fromEntries(['damage', 'shots', 'hits', 'heads', 'elims'].map((k) => [k, clamp(Number(s?.[k]) || 0, 0, 1e5)])); }

  /** Could that gun have done this? */
  #fair(from, to, amount) {
    const { spec } = from.player.weapon, a = to.player.position, b = from.player.position;
    if (!from.player.alive || from.hits < 1 || amount > spec.damage * spec.pellets * spec.headshot + 0.01 || Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > spec.range + 6) return false;
    from.hits--;
    return true;
  }

  #round(d) {
    if (!Number.isInteger(d.round) || d.m !== this.id * 1000 + d.round) return;
    this.duel = { ...this.duel, round: d.round, phase: 'ready', frozen: true, clock: 0, score: this.#flip(d.score) };
    for (const c of this.cast) c.player.refresh();
    this.#place(d.round);
    this.sim.events.emit('roundReady', { round: d.round });
  }

  #shot(c, { r }) {
    const { weapon } = c.player;
    if (!Array.isArray(r) || r.length > 20) return;
    // Only the colour of the spark depends on who was hit; the hit itself comes from the host.
    const near = (to) => this.cast.filter((x) => x.side !== c.side).sort((a, b) => Math.hypot(a.player.position.x - to.x, a.player.position.z - to.z) - Math.hypot(b.player.position.x - to.x, b.player.position.z - to.z))[0].player;
    const rays = r.map((x) => ({ to: point(x?.[0]), normal: point(x?.[1]), hit: x?.[2], thing: null, damage: 0 })).filter((x) => x.to).map(({ hit, ...x }) => ({ ...x, target: hit ? near(x.to) : null, head: hit === 2 }));
    if (this.judging && this.duel.phase === 'fight') weapon.shots++;
    weapon.hot = 0.7;
    this.sim.events.emit('weaponFired', { player: c.player, spec: weapon.spec, rays, ...rays[0] });
  }

  #finish() {
    const { seconds } = this.duel, score = [...this.duel.score]; if (this.judging && this.flips) score.reverse();
    const mine = this.stats[this.mine.i], won = score[0] > score[1], before = this.profile().progress, outcome = applyCustom(before, mine), sides = this.duel.sides.map((s) => s.length), found = !!this.plan.found, { name, custom } = this;
    this.save(outcome.progress);
    this.record({ mode: 'online', won, score, sides, ...mine, seconds, xp: outcome.gained, at: Date.now() });
    this.stop();
    this.room.finished();
    this.onDone({ ...outcome, before, won, score, stats: mine, ranked: false, custom, friend: name, sides, found, tier: '', nextTier: '' });
  }

  /** Leave before the end. Nothing is recorded. */
  forfeit() { if (!this.active) return; this.room.link?.send('quit'); this.stop(); this.room.finished(); }

  stop() {
    if (!this.active) return;
    if (this.duel instanceof Duel) this.duel.cancel();
    this.duel = null;
    if (this.room.match === this) this.room.match = null;
    for (const c of this.cast) {
      delete c.player.hurt; c.player.team = -1; c.player.emote = null;
      if (!c.spare) continue;
      c.brain?.dispose(); c.spare.brain = null; c.spare.seat.active = false;
      c.player.body.collider.setEnabled(false); c.puppet.clear();
    }
  }
}
