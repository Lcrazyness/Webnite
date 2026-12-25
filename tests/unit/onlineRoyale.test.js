// Battle royale over the network: several whole matches in one process, joined by a pretend line.
import { beforeAll, describe, expect, test } from 'vitest';
import { initNav } from '../../shared/ai/nav.js';
import { fillWithBots } from '../../shared/royale/fill.js';
import { Match } from '../../shared/royale/match.js';
import { emptyCommand } from '../../shared/rules/player.js';
import { STEP } from '../../shared/sim/simulation.js';
import { initPhysics } from '../../shared/world/physics.js';
import { BYTES, packCrowd, Track, Clock, unpackCrowd } from '../../src/net/crowd.js';
import { cleanItem, layoutOf, OnlineRoyale } from '../../src/net/royale.js';

/** `sides` is the squad of each person; bots fill the rest. */
function island({ sides = [0, 0, 1], mode = 'squads', players = 16, ms = 70, seed = 7, late = [] } = {}) {
  let now = 0;
  const flying = [], stopped = [];
  const games = sides.map((_, seat) => {
    const command = { ...emptyCommand(), use: false }, match = new Match({ mode, seed, players }), seats = new Map(), size = match.mode.team, used = sides.map(() => 0);
    let me = null;
    const place = new Map(sides.map((s, who) => [s * size + used[s]++, who]));
    fillWithBots(match, 0.3, (n) => { const who = place.get(n); if (who === undefined) return null; const p = match.join(who === seat ? 'you' : `person${who}`, `P${who}`, () => (who === seat ? command : emptyCommand())); if (who === seat) me = p; else seats.set(who, p); return p; });
    match.pace.focus = me;
    const post = (kind, d, to = null) => sides.forEach((_s, other) => { if (other !== seat && (to === null || to === other)) flying.push({ at: now + ms + (kind === 'state' ? Math.random() * 20 : 0), to: other, from: seat, kind, d: JSON.parse(JSON.stringify(d)) }); });
    const room = { open: true, judge: 0, judging: seat === 0, seat, matches: 1, match: null, finished() {}, app: { stopped: (why) => stopped.push([seat, why]) }, link: { sent: 0, send: (k, d, to) => post('event', [k, d], to), shout: (k, d) => post('shout', [k, d]), shoutTo: (to, k, d) => post('shout', [k, d], to), state: (l) => post('state', [l]), stateTo: (to, l) => { room.link.sent += JSON.stringify(l).length; post('state', [l], to); } } };
    const g = { seat, match, me, command, room, said: [], log: [], alive: !late.includes(seat) };
    for (const e of ['eliminated', 'playerKnocked', 'playerRevived', 'chestOpened', 'pickedUp', 'built', 'pieceBroke', 'thingBroke', 'matchOver', 'teamOut', 'relaunched', 'weaponFired', 'vehicleEntered', 'vehicleLeft', 'exploded', 'jumped', 'playerTouchedDown']) match.events.on(e, (d) => g.log.push([e, d]));
    g.open = () => { g.online = new OnlineRoyale({ match, me, room, seats, id: 1, say: (t) => g.said.push(t), watching: () => g.watch ?? null, now: () => now + seat * 98765 }); };
    g.count = (e) => g.log.filter(([x]) => x === e).length;
    return g;
  });
  for (const g of games) if (g.alive) g.open();
  const step = () => {
    now += STEP * 1000;
    for (const m of flying.filter((f) => f.at <= now)) { flying.splice(flying.indexOf(m), 1); games[m.to].room.match?.[m.kind](...m.d, m.from); }
    for (const g of games) if (g.online && !g.online.over) { g.match.step(); g.online.step(); }
  };
  const run = (seconds, each) => { for (let i = 0; i < seconds / STEP; i++) { each?.(); step(); } };
  /** Everyone on the ground at one spot, with the ship gone. */
  const land = () => {
    run(11.5); expect(games.map((g) => g.match.phase)).toEqual(games.map(() => 'fly'));
    run(2.4);
    for (const g of games) g.command.jump = true;
    run(0.2);
    for (const g of games) g.command.jump = false;
    expect(games.map((g) => g.me.aboard)).toEqual(games.map(() => false));
  };
  /** Put a person somewhere on their own computer. */
  const at = (g, x, z, yaw = 0) => { const { nav } = g.match, s = nav.nearest(x, z, 40); g.me.teleport([s.x, nav.height(s.x, s.z) + 0.05, s.z], yaw); g.command.yaw = yaw; return s; };
  const same = (i) => games.map((g) => g.match.players[i]);
  const calm = () => { for (const p of games[0].match.living.slice()) if (p.brain) { p.position.x += 0; games[0].match.sim.actors.get(p.id).think = () => emptyCommand(); p.brain.ride = () => {}; } };
  return { games, run, land, at, same, calm, stopped, index: (g) => g.match.players.indexOf(g.me) };
}

describe('online battle royale', () => {
  beforeAll(async () => { await initPhysics(); await initNav(); });

  test('packing fighters keeps what is drawn, and nonsense is ignored', () => {
    const { games: [a] } = island({ sides: [0], players: 8 }), p = a.match.players[3];
    p.position.x = -812.3; p.position.y = 251.2; p.yaw = -1; p.pitch = -0.7; p.velocity.x = 26;
    const text = packCrowd([[3, p]]), [s] = unpackCrowd(text);
    expect(text.length).toBeLessThan(BYTES * 1.5);
    expect(s).toMatchObject({ i: 3, state: 'air', vx: 26, hp: 100, armor: 0, held: 0 });
    expect(s.x).toBeCloseTo(-812.3, 1); expect(s.y).toBeCloseTo(251.2, 1); expect(Math.cos(s.yaw)).toBeCloseTo(Math.cos(1), 1); expect(s.pitch).toBeCloseTo(-0.7, 1);
    for (const bad of [null, 5, 'x', '****', {}, 'AAAA'.repeat(5000)]) expect(unpackCrowd(bad)).toEqual([]);
    for (const bad of [null, {}, { kind: 'gun', type: 'constructor', rarity: 1 }, { kind: 'gun', type: 'ar', rarity: 9 }, { kind: 'heal', type: 'nope', count: 1 }, { kind: 'mat', type: 'wood', count: -4 }]) expect(cleanItem(bad)).toBe(null);
    expect(cleanItem({ kind: 'mat', type: 'wood', count: 1e9 }).count).toBeLessThan(2000);
    expect(new Track({ now: () => 0, clock: new Clock() }).delay).toBeGreaterThan(59);
  });

  test('three computers build one island, wait for the slowest, and land with the same players', () => {
    const t = island({ late: [2] }), [a, b, c] = t.games;
    expect(new Set(t.games.map((g) => layoutOf(g.match))).size).toBe(1);
    expect(t.games.map((g) => [t.index(g), g.me.team])).toEqual([[0, 0], [1, 0], [4, 1]]);
    t.run(5);
    expect(a.match.clock).toBe(10);
    expect(a.said.at(-1)).toContain('Waiting for P2');
    c.open(); t.run(1);
    expect(a.match.hold).toBe(false);
    t.land();
    t.run(30);
    // Bots landed where the host says, on every computer.
    let worst = 0;
    a.match.players.forEach((p, i) => { if (!p.brain || p.out) return; for (const g of [b, c]) { const q = g.match.players[i]; expect(q.out).toBe(false); expect(q.aboard).toBe(false); if (p.state === 'ground') worst = Math.max(worst, Math.hypot(p.position.x - q.position.x, p.position.z - q.position.z)); } });
    expect(worst).toBeLessThan(25); // Far away, news comes every second and a half.
    for (const g of [b, c]) expect(Math.abs(g.match.time - a.match.time)).toBeLessThan(0.3);
    expect(a.room.link.sent / 45 / 2).toBeLessThan(9000); // Bytes a second for each guest.
    expect(b.count('jumped')).toBe(16);
  }, 60000);

  test('loot, chests, walls and trees are the same for everyone', () => {
    const t = island(), [a, b, c] = t.games;
    t.land(); t.calm(); t.run(1);
    const chest = b.match.chests.find((x) => x.kind === 'chest' && !x.open);
    b.me.teleport([chest.x + Math.sin(chest.yaw) * 1.3, chest.y + 0.05, chest.z + Math.cos(chest.yaw) * 1.3], chest.yaw + Math.PI); b.command.yaw = chest.yaw + Math.PI;
    t.run(1); // The host hears where they stand.
    const before = b.match.ground.all.size;
    b.match.openChest(b.me, chest); t.run(0.5);
    expect(t.games.map((g) => g.match.chests.find((x) => x.id === chest.id).open)).toEqual([true, true, true]);
    expect(b.match.ground.all.size).toBeGreaterThan(before);
    expect([...c.match.ground.all.keys()]).toEqual([...a.match.ground.all.keys()]);
    expect(b.me.score.opened).toBe(1);
    // Pick something up: it goes for everyone, and only once.
    const drop = [...b.match.ground.near(b.me.position.x, b.me.position.z, 4)].find((d) => d.item.kind === 'gun');
    expect(drop).toBeTruthy();
    b.match.take(b.me, drop); b.match.take(b.me, drop); t.run(0.5);
    expect(t.games.map((g) => g.match.ground.all.has(drop.id))).toEqual([false, false, false]);
    expect(b.me.inventory.slots.filter(Boolean)).toHaveLength(1);
    t.run(0.5);
    const type = b.me.inventory.slots[0].type;
    expect(t.same(1)[0].inventory.slots[0].type).toBe(type);
    b.match.dropSlot(b.me, 0); t.run(0.5);
    expect(b.me.inventory.slots.filter(Boolean)).toHaveLength(0);
    expect(new Set(t.games.map((g) => g.match.ground.all.size)).size).toBe(1);
    // Build, edit, break.
    t.at(b, 60, 40); t.run(0.5);
    b.me.inventory.mats.wood = 100;
    const piece = b.match.build(b.me, 'wall', { yaw: 0, pitch: 0 }, 'wood');
    expect(piece).toBeTruthy();
    t.run(0.4);
    const walls = t.games.map((g) => g.match.building.pieces.get(piece.key));
    expect(walls.every(Boolean)).toBe(true); expect(walls[0].team).toBe(0);
    b.match.edit(b.me, piece, 0b111101111); t.run(0.4);
    expect(t.games.map((g) => g.match.building.pieces.get(piece.key).mask)).toEqual([0b111101111, 0b111101111, 0b111101111]);
    t.at(c, 60, 46); t.run(0.5);
    c.match.hurtThing(c.match.building.pieces.get(piece.key), 500, c.me); t.run(0.4);
    expect(t.games.map((g) => g.match.building.pieces.size)).toEqual([0, 0, 0]);
    const tree = c.match.things.find((x) => x.most < 500 && !x.broken); t.at(c, tree.x + 2, tree.z); t.run(0.5);
    for (let i = 0; i < 20; i++) { c.match.hurtThing(c.match.things[tree.index], 50, c.me); }
    t.run(0.5);
    expect(t.games.map((g) => g.match.things[tree.index].broken)).toEqual([true, true, true]);
  }, 60000);

  test('squad against squad: hits, knocks, lifting up, going out, the card and the tower', () => {
    const t = island(), [a, b, c] = t.games;
    t.land(); t.calm(); t.run(0.5);
    const s = t.at(b, 60, 40); t.at(a, s.x + 2, s.z); t.at(c, s.x, s.z + 12, Math.PI); t.run(1);
    for (const g of [b, c]) { g.me.inventory.add({ kind: 'gun', type: 'ar', rarity: 3, ammo: 30 }); g.match.select(g.me, 1); }
    t.run(0.5);
    // Friends cannot hurt each other, and nobody can hurt more than their gun does.
    b.match.players[0].hurt(20, { from: b.me, how: 'ar' }); t.run(0.3); expect(a.me.health.now).toBe(100);
    c.match.players[1].hurt(5000, { from: c.me, how: 'ar' }); c.match.players[1].hurt(20, { from: c.me, how: 'sniper' }); t.run(0.3); expect(b.me.health.now).toBe(100);
    // Shoot for real.
    c.me.weapon.wait = 0; t.run(0.5);
    let guard = 0;
    while (b.me.health.now === 100) { const p = c.match.players[1].position; c.command.shootAt = { x: p.x, y: p.y + 1, z: p.z }; c.command.fire = true; t.run(0.05); if (++guard > 80) throw new Error('Never hit'); }
    c.command.fire = false; t.run(0.3);
    expect(a.match.players[1].health.now).toBeCloseTo(b.me.health.now, 0);
    expect(c.me.score.damage).toBeGreaterThan(10);
    expect(b.count('weaponFired')).toBeGreaterThan(0);
    // Knocked, then lifted by the host.
    guard = 0;
    while (!b.me.knocked) { c.match.players[1].hurt(20, { from: c.me, how: 'ar' }); t.run(0.2); if (++guard > 30) throw new Error('Never fell'); }
    t.run(0.3);
    expect(t.same(1).map((p) => p.knocked)).toEqual([true, true, true]);
    t.run(2); expect(b.me.health.now).toBeLessThan(98);
    a.match.finishHold(a.me, 'revive', { player: a.match.players[1] }); t.run(0.4);
    expect(t.same(1).map((p) => p.knocked)).toEqual([false, false, false]);
    expect(b.me.state).toBe('ground');
    // Out for good; the friend brings the card to a tower.
    guard = 0;
    while (!b.me.out) { c.match.players[1].hurt(20, { from: c.me, how: 'ar' }); t.run(0.2); if (++guard > 60) throw new Error('Never out'); }
    t.run(0.4);
    expect(t.same(1).map((p) => p.out)).toEqual([true, true, true]);
    expect(c.me.score.elims).toBe(1); expect(t.same(4)[0].score.elims).toBe(1);
    expect(t.games.map((g) => g.match.cards.length)).toEqual([1, 1, 1]);
    a.match.finishHold(a.me, 'card', a.match.cards[0]); t.run(0.3);
    expect(t.games.map((g) => g.match.cards.length)).toEqual([0, 0, 0]);
    const tower = a.match.towers[0]; a.match.finishHold(a.me, 'tower', tower); t.run(0.5);
    expect(t.same(1).map((p) => p.out)).toEqual([false, false, false]);
    expect(b.me.inventory.slots.filter(Boolean)).toHaveLength(1);
    expect(b.me.health.now).toBe(100);
    t.run(12);
    expect(['ground', 'glide']).toContain(b.me.state);
    const far = t.same(1).map((p) => p.position); expect(Math.hypot(far[0].x - far[1].x, far[0].z - far[1].z)).toBeLessThan(3);
  }, 90000);

  test('healing, falling, storm and vehicles', () => {
    const t = island(), [a, b, c] = t.games;
    t.land(); t.calm(); const s = t.at(b, 60, 40); t.run(1);
    b.me.teleport([s.x, s.y + 14 + b.match.nav.height(s.x, s.z) * 0, s.z]); t.run(2.5);
    b.me.teleport([s.x, b.match.nav.height(s.x, s.z) + 12, s.z]); t.run(3);
    expect(b.me.health.now).toBeLessThan(100); expect(b.me.health.now).toBeGreaterThan(0);
    expect(a.match.players[1].health.now).toBeCloseTo(b.me.health.now, 0);
    b.me.inventory.add({ kind: 'heal', type: 'medkit', count: 1 }); b.match.select(b.me, 1); t.run(0.5);
    b.command.fire = true; t.run(11); b.command.fire = false; t.run(1);
    expect(b.me.health.now).toBe(100); expect(a.match.players[1].health.now).toBe(100);
    // Drive: the others see it move, and a friend can ride along.
    const i = b.match.vehicles.all.findIndex((v) => !v.rules.water && v.rules.seats.length > 1), v = b.match.vehicles.all[i];
    t.at(b, v.x + 2, v.z); t.at(a, v.x - 2, v.z); t.run(1);
    b.match.finishHold(b.me, 'vehicle', v); t.run(0.5);
    expect(t.games.map((g) => g.match.vehicles.all[i].riders.map((p) => p.name))).toEqual([['P1'], ['P1'], ['P1']]);
    a.match.vehicles.enter(a.me, a.match.vehicles.all[i]); t.run(0.3);
    expect(c.match.vehicles.all[i].riders).toHaveLength(2);
    const from = { x: v.x, z: v.z };
    b.command.moveZ = 1; t.run(3); b.command.moveZ = 0;
    expect(Math.hypot(v.x - from.x, v.z - from.z)).toBeGreaterThan(5);
    t.run(3);
    for (const g of [a, c]) { const w = g.match.vehicles.all[i]; expect(Math.hypot(w.x - v.x, w.z - v.z)).toBeLessThan(2); }
    expect(Math.hypot(a.me.position.x - v.x, a.me.position.z - v.z)).toBeLessThan(3);
    b.match.vehicles.leave(b.me); t.run(0.6);
    expect(t.games.map((g) => g.match.vehicles.all[i].riders.length)).toEqual([0, 0, 0]);
    expect([a.me.vehicle, b.me.vehicle]).toEqual([null, null]);
    expect(b.me.state).toBe('ground');
    // The storm takes health from a guest, decided by the host.
    a.match.storm.x = 5000; a.match.storm.radius = 10; const was = b.me.health.now; t.run(2);
    expect(b.me.health.now).toBeLessThan(was);
  }, 90000);

  test('a guest who leaves becomes a bot, and the last squad wins on every computer', () => {
    const t = island(), [a, b, c] = t.games;
    t.land(); t.run(1);
    b.room.match = null; b.online.over = true; a.online.gone(1); t.run(3);
    expect(a.match.players[1].brain?.command).toBeTruthy(); expect(a.match.players[1].remote).toBe(undefined);
    expect(c.match.players[1].remote).toBe(-1);
    expect(c.said.at(-1)).toBe('P1 left. A bot plays on for them');
    t.run(5);
    for (const p of [...a.match.living]) if (p.team !== 1) p.hurt(1e4, { pierce: true, how: 'storm' });
    for (const p of [...a.match.living]) if (p.team !== 1) p.hurt(1e4, { pierce: true, how: 'storm' });
    t.run(0.5);
    expect([a.match.phase, c.match.phase]).toEqual(['over', 'over']);
    expect(c.me.score.place).toBe(1); expect(c.match.players.map((p) => p.score.place)).toEqual(a.match.players.map((p) => p.score.place));
    expect(t.stopped).toEqual([]);
  }, 60000);

  test('the host leaves: another computer runs the match, and nothing in the world is lost', () => {
    const t = island({ sides: [0, 0, 1], players: 24 }), [a, b, c] = t.games;
    t.land(); t.run(8);
    const s = t.at(b, 60, 40); t.at(c, s.x + 30, s.z); t.run(1);
    b.me.inventory.mats.wood = 500; b.me.pitch = 0;
    const piece = b.match.build(b.me, 'wall', { yaw: 0, pitch: 0, turn: 0 }, 'wood'); t.run(0.6);
    // Something the last host did reaches only one of the others.
    const lost = c.match.ground.all.keys().next().value; c.match.ground.take(c.match.ground.all.get(lost));
    const extra = b.match.ground.drop({ kind: 'ammo', type: 'light', count: 5 }, s.x + 40, 5, s.z);
    a.room.match = null; a.online.over = true;
    for (const g of [b, c]) { g.room.judge = 1; g.room.judging = g === b; g.online.lead(); g.online.gone(0); }
    t.run(1.5);
    const [, m, n] = t.games.map((g) => g.match);
    expect(m.asks).toBe(null); expect(b.online.host).toBe(true);
    expect(n.players[0].remote).toBe(-1); expect(m.players[0].brain?.command).toBeTruthy();
    expect(n.building.pieces.has(piece.key)).toBe(true); expect(n.ground.all.has(lost)).toBe(true); expect(n.ground.all.has(extra.id)).toBe(true);
    const from = m.living.filter((p) => p.brain).map((p) => [p, p.position.x, p.position.z]);
    t.run(25);
    expect(from.filter(([p, x, z]) => p.out || Math.hypot(p.position.x - x, p.position.z - z) > 5).length).toBeGreaterThan(from.length / 2);
    for (const p of m.living) if (p.brain && !['dive', 'glide'].includes(p.state)) { const q = n.players[m.players.indexOf(p)].position; expect(Math.hypot(q.x - p.position.x, q.z - p.position.z)).toBeLessThan(25); }
    // Hits, loot and the end still work, now decided by the new host.
    const hp = c.me.health.now; m.players[t.index(c)].hurt(20, { from: b.me, how: 'ar' }); t.run(0.4); expect(c.me.health.now).toBeLessThan(hp);
    for (let k = 0; k < 2; k++) for (const p of [...m.living]) if (p !== c.me && m.players.indexOf(p) !== t.index(c) && p.team !== c.me.team) p.hurt(1e4, { pierce: true, how: 'storm' });
    t.run(0.5);
    expect([m.phase, n.phase]).toEqual(['over', 'over']); expect(c.me.score.place).toBe(1);
    expect(n.players.map((p) => p.score.place)).toEqual(m.players.map((p) => p.score.place));
    expect(t.stopped).toEqual([]);
  }, 90000);

  test('the host leaves while everyone is on the airship, or still loading', () => {
    for (const wait of [0.2, 14]) {
      const t = island({ sides: [0, 1, 2], players: 16, late: wait < 1 ? [2] : [] }), [a, b, c] = t.games;
      t.run(wait);
      a.room.match = null; a.online.over = true;
      for (const g of [b, c]) { g.room.judge = 1; g.room.judging = g === b; g.online?.lead(); g.online?.gone(0); }
      if (wait < 1) { c.room.island = { left: new Set([0]) }; c.open(); }
      t.run(75);
      expect([b, c].map((g) => g.match.phase)).toEqual(['play', 'play']);
      expect(b.match.players.filter((p) => p.aboard)).toEqual([]); expect(c.match.players[0].remote).toBe(-1);
      expect(t.stopped).toEqual([]);
    }
  }, 120000);

  test('strange messages never break a match', () => {
    const t = island({ sides: [0, 1] }), [a, b] = t.games;
    t.land(); t.run(0.3);
    const kinds = ['take', 'put', 'open', 'card', 'tower', 'revive', 'vehicle', 'heal', 'jump', 'bag', 'build', 'edit', 'thing', 'rocket', 'ouch', 'hit', 'nope', 'leave', 'want'];
    for (const k of kinds) for (const d of [null, 5, -1, 'x', {}, [], [1, 2, 3], ['p', {}, 5], { slots: [null, 5, {}], ammo: 5 }, { kind: 'wall', i: 1e9, j: 0, q: 0, turn: 0, mat: 'wood' }, { i: 99, amount: 5 }, { i: 0, amount: 'x' }, { i: 0, amount: 5, how: 'constructor' }, { at: 'x', dir: [1, 2] }]) expect(() => a.online.event('ask', { id: 1, k, d }, 1), k).not.toThrow();
    for (const l of [[], [1], [1, 'x'], [1, 5, null, 5], [1, 5, 'AAAA', [[1]], 99], [1, 6, packCrowd([[0, a.me], [5, a.match.players[5]]]), [[0, 1, 2, 3, 4, 5, 6, 7, 8]]]]) expect(() => a.online.state(l, 1)).not.toThrow();
    for (const k of ['shot', 'ping', 'emote', 'x']) for (const d of [null, 5, {}, { id: 1, i: 1, g: 'ar', r: [null, [5], [[1, 2, 'x']]] }, { id: 1, at: [1] }]) expect(() => { a.online.shout(k, d, 1); b.online.shout(k, d, 0); }).not.toThrow();
    // Only the one who moves a player may say where they are.
    const x = a.match.players[5].position.x; t.run(1);
    expect(Math.abs(a.match.players[5].position.x - x)).toBeLessThan(60);
    expect(a.match.vehicles.all[0].far ?? null).toBe(null);
    expect(() => t.run(1)).not.toThrow();
  }, 60000);
});
