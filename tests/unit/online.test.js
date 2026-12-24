// Online duels without a browser: the room server over real sockets, and two whole games joined by a slow line.
import http from 'node:http';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import WebSocket from 'ws';
import { attachRooms, LENGTH } from '../../server/rooms.js';
import { Player } from '../../shared/rules/player.js';
import { emptyCommand } from '../../shared/rules/player.js';
import { freshProfile } from '../../shared/rules/profile.js';
import { Simulation, STEP } from '../../shared/sim/simulation.js';
import { testGrounds } from '../../shared/world/grounds.js';
import { initPhysics } from '../../shared/world/physics.js';
import { yard } from '../../shared/world/yard.js';
import { OnlineDuel } from '../../src/net/duel.js';
import { Link } from '../../src/net/link.js';
import { pack, unpack } from '../../src/net/puppet.js';

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const until = async (f, ms = 4000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error('Took too long'); await pause(10); } };

describe('the room server', () => {
  const open = [];
  afterEach(() => { for (const f of open.splice(0)) f(); });
  async function serve(limits) {
    const server = http.createServer(), rooms = attachRooms(server, limits);
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    open.push(() => { rooms.close(); server.close(); });
    const url = `ws://127.0.0.1:${server.address().port}/online`;
    const link = (o) => { const heard = [], l = new Link({ version: '1', url, Socket: WebSocket, Peer: null, tell: (what, d) => heard.push([what, d]), ...o }); l.heard = heard; l.has = (w) => heard.some(([x]) => x === w); l.events = () => heard.filter(([w]) => w === 'event').map(([, d]) => d.d); open.push(() => l.close()); return l; };
    return { rooms, link, url };
  }
  const pair = async (s) => { const a = s.link({ make: true }); await until(() => a.code); const b = s.link({ code: a.code.toLowerCase() }); await until(() => a.has('joined') && b.code); return [a, b]; };

  test('two players meet by code, and a third is turned away', async () => {
    const s = await serve(), [a, b] = await pair(s);
    expect(a.code).toMatch(new RegExp(`^[A-Z2-9]{${LENGTH}}$`));
    expect([a.seat, b.seat]).toEqual([0, 1]);
    a.send('hi', 1); b.send('hi', 2); b.state([5, 6]);
    await until(() => a.has('event') && b.has('event') && a.has('state'));
    expect(a.heard.find(([w]) => w === 'state')[1]).toEqual([1, 5, 6]);
    const c = s.link({ code: a.code }), d = s.link({ code: 'ZZZZZ' }), e = s.link({ code: a.code, version: '2' });
    await until(() => c.ended && d.ended && e.ended);
    expect([c, d].map((l) => l.heard.at(-1))).toEqual([['refused', 'full'], ['refused', 'missing']]);
  });

  test('a dropped player comes back and misses nothing', async () => {
    const s = await serve(), [a, b] = await pair(s);
    b.ws.close(); // As if the network went away.
    await until(() => a.has('lost'));
    for (let i = 0; i < 5; i++) a.send('n', i);
    await until(() => b.has('up') && b.events().length === 5);
    a.send('n', 5); b.send('m', 'x');
    await until(() => b.events().length === 6 && a.events().length === 1 && !a.waiting.length);
    expect(b.events()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  test('leaving frees the seat, and the host leaving closes the room', async () => {
    const s = await serve(), [a, b] = await pair(s);
    b.close();
    await until(() => a.has('left'));
    const c = s.link({ code: a.code });
    await until(() => c.code);
    a.close();
    await until(() => c.ended);
    expect(c.heard.at(-1)).toEqual(['closed', 'left']);
    expect(s.rooms.rooms.size).toBe(0);
  });

  test('guessing codes, flooding and huge messages are stopped', async () => {
    const s = await serve({ tries: 3, perSecond: 20 });
    for (let i = 0; i < 3; i++) { const l = s.link({ code: 'QQQQQ' }); await until(() => l.ended); }
    const late = s.link({ code: 'QQQQQ' });
    await until(() => late.ended);
    expect(late.heard.at(-1)).toEqual(['refused', 'slow']);
    const raw = (fill) => new Promise((done) => { const ws = new WebSocket(s.url); ws.on('open', () => fill(ws)); ws.on('close', done); ws.on('error', () => {}); });
    expect(await raw((ws) => { for (let i = 0; i < 100; i++) ws.send('{"t":"beat"}'); })).toBe(1008);
    expect(await raw((ws) => ws.send('x'.repeat(20000)))).toBe(1009);
    expect(await raw((ws) => ws.send('not json'))).toBe(1008);
  });
});

describe('an online duel', () => {
  beforeAll(initPhysics);

  /** Two games, each with its own world, and a line between them that takes `ms` each way. */
  function table({ ms = 60, rounds = 1, gun = 'rivet' } = {}) {
    let now = 0;
    const flying = [], games = [0, 1].map((seat) => {
      const sim = new Simulation(testGrounds, 5 + seat), command = emptyCommand();
      const you = sim.add('you', yard.spawns[0], () => (online.frozen ? emptyCommand() : command)), foe = sim.add('friend', yard.spawns[1], () => null);
      sim.arm(you); sim.arm(foe);
      const post = (kind, d, late = 0) => flying.push({ at: now + ms + late, to: 1 - seat, kind, d: structuredClone(d) });
      let n = 0;
      const room = { host: seat === 0, ready: true, mate: { name: `P${1 - seat}` }, match: null, app: {}, link: { send: (k, d) => post('event', [k, d]), state: (list) => post('state', [++n, ...list], Math.random() * 20) } };
      const game = { sim, you, foe, command, room, results: [], records: [], log: [] };
      const online = game.online = new OnlineDuel({ sim, you: { player: you }, foe: { player: foe }, room, hud: { banner() {}, say() {} }, now: () => now + seat * 98765, profile: freshProfile, save() {}, record: (r) => game.records.push(r) });
      online.onDone = (r) => game.results.push(r);
      for (const e of ['roundReady', 'roundStarted', 'roundOver', 'weaponFired', 'playerHurt', 'playerFell', 'playerJumped']) sim.events.on(e, (d) => game.log.push([e, d]));
      return game;
    });
    const step = () => {
      now += STEP * 1000;
      for (const m of flying.filter((f) => f.at <= now)) { flying.splice(flying.indexOf(m), 1); const { match } = games[m.to].room; if (m.kind === 'event') match?.event(...m.d); else match?.state(m.d); }
      for (const g of games) { g.online.before(); g.sim.step(); g.online.step(); }
    };
    const run = (seconds, each) => { for (let i = 0; i < seconds / STEP; i++) { each?.(); step(); } };
    const start = (id = 1) => { for (const g of games) g.online.start({ gun, rounds, seconds: 90 }, id); };
    start();
    return { games, run, start, count: (i, e) => games[i].log.filter(([x]) => x === e).length };
  }
  const aim = (g) => { const p = g.foe.position; g.command.shootAt = { x: p.x, y: p.y + 1, z: p.z }; const q = g.you.position; g.command.yaw = Math.atan2(p.x - q.x, p.z - q.z); };
  /** Stand them on open ground, facing each other. */
  const meet = ({ games: [a, b] }) => { a.you.teleport([95 + 8, 0, 18], 0); b.you.teleport([95 - 2, 0, 18], 0); };

  test('packing a player and back keeps what is drawn', () => {
    const { games: [a] } = table(), s = unpack(pack(a.you, 101, 5));
    expect(s).toMatchObject({ round: 101, time: 5, state: 'air', rope: 'idle', height: a.you.body.height, climb: null });
    expect(unpack([1, 2, NaN])).toBe(null);
    expect(unpack(pack(a.you, 1, 1).map((v, i) => (i === 2 ? 1e9 : v)))).toBe(null);
    expect(unpack('x')).toBe(null);
  });

  test('both start opposite each other and see each other move', () => {
    const t = table(), [a, b] = t.games;
    t.run(0.4);
    for (const [g, o] of [[a, b], [b, a]]) { expect(g.foe.position.x).toBeCloseTo(o.you.position.x, 1); expect(g.foe.position.z).toBeCloseTo(o.you.position.z, 1); }
    expect(a.you.position.z).toBeCloseTo(-b.you.position.z, 1);
    t.run(5);
    expect([a.online.duel.phase, b.online.duel.phase]).toEqual(['fight', 'fight']);
    b.command.moveZ = 1; b.command.yaw = 0; b.command.jump = true;
    let worst = 0, before = a.foe.position.z;
    t.run(1, () => { worst = Math.max(worst, Math.abs(a.foe.position.z - before)); before = a.foe.position.z; });
    expect(b.you.position.z).toBeGreaterThan(-16);
    expect(b.you.position.z - a.foe.position.z).toBeLessThan(1.6); // The delay, and no more.
    expect(worst).toBeLessThan(0.3); // No jumps.
    expect(t.count(0, 'playerJumped')).toBeGreaterThan(0);
  });

  test.each([['host', 0], ['guest', 1]])('the %s can win, and both computers agree on everything', (_, who) => {
    const t = table({ rounds: 2 }), me = t.games[who], them = t.games[1 - who];
    for (let round = 1; round <= 2; round++) {
      let guard = 0;
      while (me.online.duel.phase !== 'fight' || them.online.duel.phase !== 'fight') { t.run(0.1); if (++guard > 100) throw new Error('No fight'); }
      meet(t); t.run(0.5);
      me.command.fire = true;
      guard = 0;
      while (them.you.alive || me.foe.alive) { t.run(0.05, () => aim(me)); expect(++guard).toBeLessThan(200); }
      me.command.fire = false;
      t.run(0.3);
      expect(me.you.health.now).toBe(100);
      expect(t.games[0].foe.health.now).toBe(t.games[1].you.health.now);
      expect(me.online.duel.score[0]).toBe(round);
      expect(them.online.duel.score[1]).toBe(round);
      if (round < 2) t.run(4);
    }
    t.run(6);
    expect(me.results).toHaveLength(1); expect(them.results).toHaveLength(1);
    expect([me.results[0].won, them.results[0].won]).toEqual([true, false]);
    expect(me.results[0].score).toEqual([2, 0]); expect(them.results[0].score).toEqual([0, 2]);
    expect(me.records[0]).toMatchObject({ mode: 'online', elims: 2, won: true });
    expect(me.records[0].damage).toBeGreaterThan(200);
    expect(me.records[0].shots).toBeGreaterThan(5);
    expect(me.records[0].hits).toBeGreaterThan(0);
    expect(t.count(1 - who, 'weaponFired')).toBeGreaterThan(5);
    expect(me.online.active).toBe(false);
    expect(Object.hasOwn(me.you, 'hurt')).toBe(false);
    expect(me.you.hurt).toBe(Player.prototype.hurt);
    t.start(2); t.run(5); // A rematch.
    expect([me.online.duel.phase, me.online.duel.score, them.online.duel.phase]).toEqual(['fight', [0, 0], 'fight']);
  });

  test('a fall hurts the guest on both computers, and invented hits do not count', () => {
    const t = table(), [a, b] = t.games;
    t.run(5);
    b.you.teleport([95 + 8, 14, 18]);
    t.run(2.5);
    expect(b.you.health.now).toBeLessThan(100);
    expect(a.foe.health.now).toBe(b.you.health.now);
    const full = a.you.health.share, hit = (amount) => a.online.event('hit', { m: a.online.mark, amount, head: false });
    hit(9999); hit(-5); hit('x'); a.online.event('hit', { m: 7, amount: 10 });
    expect(a.you.health.share).toBe(full);
    for (let i = 0; i < 50; i++) hit(1); // Far faster than the gun fires.
    expect((full - a.you.health.share) * 200).toBeLessThan(6);
  });

  test('strange messages never break a match', () => {
    const t = table(), [a, b] = t.games;
    t.run(5);
    for (const g of [a, b]) for (const k of ['shot', 'do', 'hit', 'hurt', 'ouch', 'roundReady', 'roundOver', 'roundStarted', 'nonsense', 'loaded']) for (const d of [null, 5, {}, { m: g.online.mark }, { m: g.online.mark, r: [[null], 5, [[1, 2, 'x']]], e: 'playerLanded', height: 'x' }]) expect(() => g.online.event(k, d)).not.toThrow();
    expect(() => t.run(1)).not.toThrow();
  });
});
