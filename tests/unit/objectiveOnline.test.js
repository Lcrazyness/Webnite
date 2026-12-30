// Objective modes over the same host/guest replication path as battle royale.
import { beforeAll, describe, expect, test } from 'vitest';
import { initNav } from '../../shared/ai/nav.js';
import { fillWithBots } from '../../shared/royale/fill.js';
import { Match } from '../../shared/royale/match.js';
import { emptyCommand } from '../../shared/rules/player.js';
import { STEP } from '../../shared/sim/simulation.js';
import { initPhysics } from '../../shared/world/physics.js';
import { OnlineRoyale } from '../../src/net/royale.js';

function objectiveGames(mode) {
  let now = 0;
  const flying = [], stopped = [], sides = [0, 1];
  const games = sides.map((_, seat) => {
    const command = { ...emptyCommand(), use: false }, match = new Match({ mode, seed: 7, players: 4 }), seats = new Map();
    let me = null;
    const place = new Map(sides.map((side, who) => [side, who]));
    fillWithBots(match, 0.2, (n) => {
      const who = place.get(n); if (who === undefined) return null;
      const p = match.join(who === seat ? 'you' : `person${who}`, `P${who}`, () => who === seat ? command : emptyCommand());
      if (who === seat) me = p; else seats.set(who, p);
      return p;
    });
    match.pace.focus = me;
    const post = (kind, d, to = null) => sides.forEach((_side, other) => { if (other !== seat && (to === null || to === other)) flying.push({ at: now + 70 + (kind === 'state' ? Math.random() * 20 : 0), to: other, from: seat, kind, d: JSON.parse(JSON.stringify(d)) }); });
    const room = { open: true, judge: 0, judging: seat === 0, seat, matches: 1, match: null, finished() {}, app: { stopped: (why) => stopped.push([seat, why]) }, link: { sent: 0, send: (k, d, to) => post('event', [k, d], to), shout: (k, d) => post('shout', [k, d]), shoutTo: (to, k, d) => post('shout', [k, d], to), state: (l) => post('state', [l]), stateTo: (to, l) => { room.link.sent += JSON.stringify(l).length; post('state', [l], to); } } };
    const g = { seat, match, me, command, room, said: [], log: [] };
    for (const e of ['eliminated', 'respawned', 'modeStarted', 'matchOver', 'objectiveChanged', 'rallyCheckpoint']) match.events.on(e, (d) => g.log.push([e, d]));
    g.open = () => { g.online = new OnlineRoyale({ match, me, room, seats, id: 1, say: (t) => g.said.push(t), watching: () => null, now: () => now + seat * 98765 }); };
    return g;
  });
  for (const g of games) g.open();
  const step = () => {
    now += STEP * 1000;
    for (const m of flying.filter((f) => f.at <= now)) { flying.splice(flying.indexOf(m), 1); games[m.to].room.match?.[m.kind](...m.d, m.from); }
    for (const g of games) if (g.online && !g.online.over) { g.match.step(); g.online.step(); }
  };
  const run = (seconds) => { for (let i = 0; i < seconds / STEP; i++) step(); };
  const start = () => { run(3); expect(games.map((g) => g.match.phase)).toEqual(['play', 'play']); };
  return { games, run, start, stopped };
}

describe('online objective modes', () => {
  beforeAll(async () => { await initPhysics(); await initNav(); });

  test('Gun Game replicates unlocks and host-authoritative respawns', () => {
    const t = objectiveGames('gunGame'), [a, b] = t.games; t.start();
    const killer = a.match.players[0], victim = a.match.players[1];
    victim.hurt(10000, { from: killer, how: 'pistol' });
    t.run(1);
    expect(killer.objective.stage).toBe(1);
    expect(t.games.map((g) => g.match.players[0].objective.stage)).toEqual([1, 1]);
    expect(t.games.map((g) => g.match.players[0].weapon.item.type)).toEqual(['smg', 'smg']);
    t.run(4);
    expect(t.games.map((g) => g.match.players[1].out)).toEqual([false, false]);
    expect(t.games.map((g) => g.match.players[1].weapon.item.type)).toEqual(['pistol', 'pistol']);
    expect(t.stopped).toEqual([]);
    for (const g of t.games) g.match.sim.world.free();
  }, 60000);

  test('Capture state and Rally checkpoint progress replicate to guests', () => {
    const capture = objectiveGames('beacon'), [a] = capture.games; capture.start();
    const beacon = a.match.objective.beacons[0];
    a.me.teleport([beacon.x, beacon.y + 0.1, beacon.z], 0); a.me.state = 'ground';
    a.match.objective.step(2.1); capture.run(0.6);
    expect(capture.games.map((g) => g.match.objective.beacons[0].owner)).toEqual([0, 0]);
    expect(capture.games.map((g) => g.match.players[0].objective.captures)).toEqual([1, 1]);
    for (const g of capture.games) g.match.sim.world.free();

    const rally = objectiveGames('rally'), [r] = rally.games; rally.start();
    const driver = r.match.players[0], vehicle = driver.vehicle, checkpoint = r.match.objective.course[0];
    expect(vehicle).toBeTruthy();
    vehicle.x = checkpoint.x; vehicle.z = checkpoint.z;
    r.match.objective.step(0.1); rally.run(0.6);
    expect(rally.games.map((g) => g.match.players[0].objective.next)).toEqual([1, 1]);
    for (const g of rally.games) g.match.sim.world.free();
  }, 60000);

  test('final objective rankings and scores replicate with the result', () => {
    const t = objectiveGames('beacon'), [a] = t.games; t.start();
    [10, 30, 20, 0].forEach((score, i) => { a.match.players[i].objective.score = score; });
    a.match.finishObjective([a.match.players[1]], 'test');
    t.run(1);
    const places = t.games.map((g) => g.match.players.map((p) => p.score.place));
    expect(places[0]).toEqual([3, 1, 2, 4]);
    expect(places[1]).toEqual(places[0]);
    expect(t.games.map((g) => g.match.players[0].objective.score)).toEqual([10, 10]);
    expect(t.stopped).toEqual([]);
    for (const g of t.games) g.match.sim.world.free();
  }, 60000);
});
