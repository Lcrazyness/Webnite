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
import { initNav, Nav } from '../../shared/ai/nav.js';
import { initPhysics } from '../../shared/world/physics.js';
import { CENTER, HALF, yard } from '../../shared/world/yard.js';
import { OnlineDuel } from '../../src/net/duel.js';
import { Link } from '../../src/net/link.js';
import { cleanSaying, Pace, PHRASES } from '../../src/net/chat.js';
import { cleanPlan, cleanRoster, rosterOf, sizeOf } from '../../src/net/plan.js';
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

  test('four players meet by code, talk to one or all, and a fifth is turned away', async () => {
    const s = await serve(), [a, b] = await pair(s);
    expect(a.code).toMatch(new RegExp(`^[A-Z2-9]{${LENGTH}}$`));
    expect([a.seat, b.seat]).toEqual([0, 1]);
    a.send('hi', 1); b.send('hi', 2); b.state([5, 6]);
    await until(() => a.has('event') && b.has('event') && a.has('state'));
    expect(a.heard.find(([w]) => w === 'state')[1]).toEqual({ seat: 1, list: [5, 6] });
    const c = s.link({ code: a.code }); await until(() => c.code);
    const d = s.link({ code: a.code }); await until(() => d.code && a.lines.size === 3);
    d.send('only', 'b', 1); d.send('every', 'one');
    await until(() => [a, b, c].every((l) => l.events().includes('one')));
    expect(b.events()).toContain('b'); expect([...a.events(), ...c.events()]).not.toContain('b');
    const e = s.link({ code: a.code }), f = s.link({ code: 'ZZZZZ' }), g = s.link({ code: a.code, version: '2' });
    await until(() => e.ended && f.ended && g.ended);
    expect([e, f, g].map((l) => l.heard.at(-1))).toEqual([['refused', 'full'], ['refused', 'missing'], ['refused', 'version']]);
  });

  const party = async (s, n, o = {}) => { const list = [s.link({ make: true, ...o })]; await until(() => list[0].code); while (list.length < n) { const l = s.link({ code: list[0].code, ...o }); await until(() => l.code); list.push(l); } return list; };
  const play = (l, mode, more = {}) => l.ask({ t: 'find', on: true, kind: 'royale', mode, noBuild: false, ...more });
  const got = (l, w) => l.heard.filter(([x]) => x === w).at(-1)?.[1];

  test('each mode has its own queue, parties stay together, and small ones are put on one team', async () => {
    const s = await serve({ gatherMs: 500 }), [a, b] = await party(s, 2), [c] = await party(s, 1), [d] = await party(s, 1), [solo] = await party(s, 1), [bare] = await party(s, 1), [old] = await party(s, 1, { version: '0' });
    play(b, 'trios'); play(a, 'trios'); play(c, 'trios'); play(d, 'trios'); play(solo, 'solo'); play(bare, 'trios', { noBuild: true }); play(old, 'trios');
    await until(() => got(b, 'queue')?.n === 4);
    expect(got(a, 'queue')).toMatchObject({ mode: 'trios', noBuild: false }); expect(got(a, 'queue').left).toBeGreaterThan(0);
    await until(() => [a, b, c, d].every((l) => l.has('match')) && [solo, bare, old].every((l) => l.has('alone')));
    const m = got(a, 'match'), at = (l) => got(l, 'match').people.find((p) => p.seat === l.seat).place;
    expect([a, b, c, d].map(at)).toEqual([0, 1, 2, 3]);
    expect(new Set([a, b, c, d].map((l) => got(l, 'match').seed)).size).toBe(1);
    expect(m.people.map((p) => p.seat)).toEqual([0, 1, 6, 7]);
    expect([a, c].map((l) => [...l.lines.keys()].sort())).toEqual([[1, 6, 7], [4, 5, 7]]);
    a.send('x', 'to d', 7); d.send('x', 'to all');
    await until(() => d.events().includes('to d') && [a, b, c].every((l) => l.events().includes('to all')));
    expect(c.heard.find(([w]) => w === 'event')[1].seat).toBe(7);
  });

  test('a queue starts at once when it is full, and leaving it works', async () => {
    const s = await serve({ gatherMs: 60000, people: 3 }), [a, b] = await party(s, 2), [c] = await party(s, 1), [d, e] = await party(s, 2), [big] = await party(s, 3);
    play(big, 'duos'); play(d, 'duos'); await until(() => got(e, 'queue')?.n === 2); expect(big.has('queue')).toBe(false);
    d.ask({ t: 'find', on: false, kind: 'royale' }); await until(() => got(e, 'queue').n === 0);
    play(c, 'duos'); play(a, 'duos');
    await until(() => [a, b, c].every((l) => l.has('match')));
    expect(d.has('match')).toBe(false); expect(s.rooms.lines.size).toBe(0);
  });

  test('when whoever runs a match leaves or drops, the strongest other computer goes on', async () => {
    const s = await serve({ gatherMs: 100, judgeMs: 150 }), [a, b] = await party(s, 2), [c] = await party(s, 1), [d] = await party(s, 1), all = [a, b, c, d];
    all.forEach((l, i) => l.ask({ t: 'power', n: [9, 1, 5, 7][i] })); for (const l of [a, c, d]) play(l, 'squads');
    await until(() => all.every((l) => l.has('match')));
    expect(all.map((l) => l.judge)).toEqual([0, 0, 4, 4]);
    a.quit(); // Back in the lobby; still in the party.
    await until(() => [b, c, d].every((l) => l.has('judge')) && b.has('gone') && c.has('left'));
    expect([b, c, d].map((l) => l.judge)).toEqual([7, 7, d.seat]);
    expect([a, b].map((l) => l.lines.size)).toEqual([1, 3]);
    const was = d.ws; d.Socket = class { constructor() { throw new Error('offline'); } }; was.close();
    await until(() => c.judge === c.seat);
    expect(got(b, 'judge').seat).toBe(6);
    b.quit(); c.quit(); await until(() => s.rooms.matches.size === 1); // d is still away
  });

  test('two pairs that search find each other, and part again', async () => {
    const s = await serve(), [a, b] = await pair(s), [c, d] = await pair(s), all = [a, b, c, d];
    b.ask({ t: 'find', on: true }); // Only the one who made the room decides.
    a.ask({ t: 'find', on: true });
    await until(() => b.has('finding'));
    expect(a.has('matched')).toBe(false);
    c.ask({ t: 'find', on: true });
    await until(() => all.every((l) => l.has('matched')));
    expect(all.map((l) => l.pair.first)).toEqual([true, true, false, false]);
    expect(all.map((l) => [...l.lines.keys()].sort())).toEqual([[1, 4, 5], [0, 4, 5], [1, 4, 5], [0, 4, 5]]);
    a.send('x', 'far', 5); c.send('x', 'back', 4);
    await until(() => d.events().includes('far') && a.events().includes('back'));
    expect(d.heard.find(([w]) => w === 'event')[1].seat).toBe(4);
    const late = s.link({ code: a.code }); await until(() => late.ended);
    expect(late.heard.at(-1)).toEqual(['refused', 'playing']);
    a.ask({ t: 'part' });
    await until(() => all.every((l) => l.has('parted')));
    expect(all.map((l) => l.lines.size)).toEqual([1, 1, 1, 1]);
  });

  test('a search stops when a player drops, and needs exactly two', async () => {
    const s = await serve(), [a, b] = await pair(s), lone = s.link({ make: true });
    await until(() => lone.code);
    lone.ask({ t: 'find', on: true }); a.ask({ t: 'find', on: true });
    await until(() => a.has('finding'));
    b.ws.close();
    await until(() => a.heard.filter(([w]) => w === 'finding').length === 2);
    expect(a.heard.filter(([w]) => w === 'finding').at(-1)[1].on).toBe(false);
    expect(a.has('matched')).toBe(false); expect(lone.has('finding')).toBe(false);
  });

  test('a dropped player comes back and misses nothing', async () => {
    const s = await serve(), [a, b] = await pair(s);
    b.ws.close(); // As if the network went away.
    await until(() => a.has('lost'));
    for (let i = 0; i < 5; i++) a.send('n', i);
    await until(() => b.has('up') && b.events().length === 5);
    a.send('n', 5); b.send('m', 'x');
    await until(() => b.events().length === 6 && a.events().length === 1 && !a.lines.get(1).waiting.length);
    expect(b.events()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  test('leaving frees the seat, and when the leader leaves the next one leads', async () => {
    const s = await serve(), [a, b] = await pair(s);
    b.close();
    await until(() => a.has('left'));
    const c = s.link({ code: a.code });
    await until(() => c.code);
    expect(a.lead).toBe(0); a.close();
    await until(() => c.lead === 1);
    expect([c.ended, c.lines.size]).toEqual([false, 0]);
    c.close(); await until(() => s.rooms.rooms.size === 0);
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

describe('plans and chat', () => {
  test('sides hold four, people push bots out, and bad rosters are refused', () => {
    let plan = cleanPlan({ gun: 'x', rounds: 10, sides: { 0: 0, 9: 1 }, bots: Array(20).fill({ side: 1, skill: 'q' }) });
    expect(plan).toMatchObject({ gun: 'rivet', rounds: 10, sides: { 0: 0 } });
    expect(plan.bots).toHaveLength(4);
    expect(sizeOf(plan)).toBe('1 v 4');
    plan = cleanPlan({ ...plan, sides: { 0: 0, 1: 1 } });
    expect([plan.bots.length, sizeOf(plan)]).toEqual([3, '1 v 4']);
    expect(cleanRoster(rosterOf(plan))).toHaveLength(5);
    expect(cleanRoster([{ seat: 0, side: 0 }, { seat: 4, side: 1 }], true)).toEqual([{ seat: 4, side: 0 }, { seat: 0, side: 1 }]);
    for (const bad of [null, [], [{ seat: 0, side: 0 }], [{ seat: 0, side: 0 }, { seat: 0, side: 1 }], [{ seat: 0, side: 0 }, { seat: 1, side: 0 }], [{ seat: 0, side: 0 }, { seat: 1.5, side: 1 }]]) expect(cleanRoster(bad)).toBe(null);
  });

  test('strangers cannot send words of their own, and nobody can flood', () => {
    expect(cleanSaying({ text: ' hi\u202e\n there ' }, false)).toEqual({ text: 'hi there' });
    expect(cleanSaying({ text: 'hi' }, true)).toBe(null);
    expect(cleanSaying({ phrase: 0 }, true)).toEqual({ text: PHRASES[0] });
    for (const bad of [null, 5, {}, { phrase: 99 }, { phrase: 'length' }, { emote: 'nope' }, { text: {} }]) expect(cleanSaying(bad, false)).toBe(null);
    const pace = new Pace();
    expect(Array.from({ length: 8 }, () => pace.ok(1000)).filter(Boolean)).toHaveLength(6);
    expect(pace.ok(7000)).toBe(true);
  });
});

describe('an online duel', () => {
  beforeAll(async () => { await initPhysics(); await initNav(); });

  /** One game for each person, each with its own world, and lines between them that take `ms` each way. `sides` is who plays where. */
  function table({ ms = 60, rounds = 1, gun = 'rivet', sides = [0, 1], bots = [] } = {}) {
    let now = 0;
    const flying = [], stopped = [], games = sides.map((_, seat) => {
      const sim = new Simulation(testGrounds, 5 + seat), command = emptyCommand();
      const you = sim.add('you', yard.spawns[0], () => (online.frozen ? emptyCommand() : command));
      sim.arm(you);
      const post = (kind, d, to = null, late = 0) => sides.forEach((_s, other) => { if (other !== seat && (to === null || to === other)) flying.push({ at: now + ms + late, to: other, from: seat, kind, d: structuredClone(d) }); });
      const room = { open: true, judge: 0, judging: seat === 0, seat, match: null, finished() {}, app: { stopped: (why) => { stopped.push([seat, why]); online.stop(); } }, link: { send: (k, d, to) => post('event', [k, d], to), shout: (k, d) => post('shout', [k, d]), state: (list) => post('state', [list], null, Math.random() * 20) } };
      const game = { seat, sim, you, command, room, results: [], records: [], log: [], get foe() { return online.rivals[0].player; } };
      const add = (n) => { const p = sim.add(`online${n}`, yard.spawns[1], () => null); sim.arm(p); return { player: p }; };
      const online = game.online = new OnlineDuel({ sim, you: { player: you }, add, nav: bots.length || sides.length > 2 ? new Nav(yard, CENTER, HALF) : null, room, hud: { banner() {}, say() {} }, now: () => now + seat * 98765, profile: freshProfile, save() {}, record: (r) => game.records.push(r) });
      online.onDone = (r) => game.results.push(r);
      for (const e of ['roundReady', 'roundStarted', 'roundOver', 'weaponFired', 'playerHurt', 'playerFell', 'playerJumped']) sim.events.on(e, (d) => game.log.push([e, d]));
      return game;
    });
    const step = () => {
      now += STEP * 1000;
      for (const m of flying.filter((f) => f.at <= now)) { flying.splice(flying.indexOf(m), 1); games[m.to].room.match?.[m.kind](...m.d, m.from); }
      for (const g of games) { g.online.before(); g.sim.step(); g.online.step(); }
    };
    const run = (seconds, each) => { for (let i = 0; i < seconds / STEP; i++) { each?.(); step(); } };
    const start = (id = 1) => { for (const g of games) g.online.start({ gun, rounds, seconds: 90, id, fighters: [...sides.map((side, seat) => ({ seat, side, name: `P${seat}`, mine: seat === g.seat })), ...bots.map((b) => ({ seat: -1, bot: true, skill: 'normal', who: 'wren', ...b }))] }); };
    start();
    return { games, run, start, stopped, count: (i, e) => games[i].log.filter(([x]) => x === e).length };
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
    const full = a.you.health.share, hit = (amount) => a.online.event('hit', { m: a.online.mark, i: 0, amount, head: false }, 1);
    hit(9999); hit(-5); hit('x'); a.online.event('hit', { m: 7, i: 0, amount: 10 }, 1); a.online.event('hit', { m: a.online.mark, i: 1, amount: 10 }, 1); a.online.event('hit', { m: a.online.mark, i: 0, amount: 10 }, 3);
    expect(a.you.health.share).toBe(full);
    for (let i = 0; i < 50; i++) hit(1); // Far faster than the gun fires.
    expect((full - a.you.health.share) * 200).toBeLessThan(6);
  });

  test('strange messages never break a match', () => {
    const t = table(), [a, b] = t.games;
    t.run(5);
    for (const g of [a, b]) for (const k of ['shot', 'do', 'hit', 'hurt', 'ouch', 'roundReady', 'roundOver', 'roundStarted', 'nonsense', 'loaded', 'over', 'emote']) for (const d of [null, 5, {}, { m: g.online.mark }, { m: g.online.mark, r: [[null], 5, [[1, 2, 'x']]], e: 'playerLanded', height: 'x' }]) expect(() => { g.online.event(k, d, 1 - g.seat); g.online.shout(k, d, 1 - g.seat); }).not.toThrow();
    for (const l of [[], [null], [[9, 1]], [[0]], ['x']]) expect(() => a.online.state(l, 1)).not.toThrow();
    expect(() => t.run(1)).not.toThrow();
  });

  test('two against two: teammates cannot be hurt, and all four agree on the score', () => {
    const t = table({ sides: [0, 1, 0, 1], rounds: 1 }), [a, b, c, d] = t.games;
    t.run(6);
    expect(t.games.map((g) => g.online.duel.phase)).toEqual(Array(4).fill('fight'));
    expect(c.online.mates.map((m) => m.label)).toEqual(['P0']);
    expect(b.online.rivals.map((r) => r.name)).toEqual(['P0', 'P2']);
    a.online.event('hit', { m: a.online.mark, i: 0, amount: 20 }, 2);
    expect(a.you.health.now).toBe(100);
    const kill = (g, i) => { let guard = 0; while (g.online.cast[i].player.alive) { g.online.cast[i].player.hurt(20, { from: g.you }); t.run(0.3); if (++guard > 40) throw new Error('Never fell'); } };
    kill(d, 0);
    expect(t.games.map((g) => [g.online.cast[0].player.alive, g.online.duel.phase])).toEqual(Array(4).fill([false, 'fight']));
    kill(b, 2);
    t.run(8);
    expect(t.games.map((g) => [g.results[0]?.won, g.results[0]?.score, g.results[0]?.sides])).toEqual([[false, [0, 1], [2, 2]], [true, [1, 0], [2, 2]], [false, [0, 1], [2, 2]], [true, [1, 0], [2, 2]]]);
    expect([b.records[0].elims, d.records[0].elims]).toEqual([1, 1]);
  });

  test('two friends against a bot see the same bot, and it fights', () => {
    const t = table({ sides: [0, 0], bots: [{ side: 1, skill: 'hard' }] }), [a, b] = t.games;
    t.run(5);
    // Use open ground so yard cover cannot leave the bot searching instead of fighting.
    meet(t); a.online.cast[2].player.teleport([95, 0, 18], Math.PI / 2); t.run(0.5);
    const from = { ...a.online.cast[2].player.position };
    let moved = 0, apart = 0;
    t.run(12, () => { const p = a.online.cast[2].player.position, q = b.online.cast[2].player.position; if (a.online.duel.phase !== 'fight') return; moved = Math.max(moved, Math.hypot(p.x - from.x, p.z - from.z)); apart = Math.max(apart, Math.hypot(p.x - q.x, p.z - q.z)); });
    expect(moved).toBeGreaterThan(2);
    expect(apart).toBeLessThan(3);
    expect(t.count(1, 'weaponFired')).toBeGreaterThan(0);
    expect(b.you.health.now).toBe(a.online.cast[1].player.health.now);
  });

  test('when one of a team leaves a bot plays on, and when the last one leaves the match stops', () => {
    const t = table({ sides: [0, 1, 1] }), [a, b, c] = t.games;
    t.run(5);
    c.room.match = null; c.online.stop(); a.online.gone(2); b.online.gone(2);
    t.run(1);
    expect(a.online.cast[2]).toMatchObject({ human: false, owner: 0 });
    expect(b.online.cast[2]).toMatchObject({ human: false, owner: 0, name: 'P2 (bot)' });
    expect(t.stopped).toEqual([]);
    a.online.gone(1);
    expect(t.stopped).toEqual([[0, 'P1 left the match.']]);
    expect(a.records).toEqual([]);
  });
});
