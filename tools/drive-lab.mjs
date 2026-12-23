// Drives every vehicle around the island at random and reports anything that goes wrong: node tools/drive-lab.mjs [seconds] [seed]
import { initPhysics } from '../shared/world/physics.js';
import { Match } from '../shared/royale/match.js';
import { createRandom } from '../shared/sim/random.js';

export async function drive({ seconds = 60, seed = 1 } = {}) {
  await initPhysics();
  const match = new Match({ seed, players: 2 }), { vehicles, island: { terrain } } = match, random = createRandom(seed + 5), report = { rides: 0, stuck: 0, sunk: 0, jumps: 0, spins: 0, worst: 0, metres: 0, bad: [] };
  match.join('a', 'A', () => ({})); match.join('b', 'B', () => ({}));
  for (const v of vehicles.all) {
    const rider = { id: 'd', team: 0, position: { x: 0, y: 0, z: 0 }, velocity: {}, yaw: 0, body: { place() {}, collider: { handle: -1 } }, brain: {} };
    v.hp = v.most = 1e9; v.riders.push(rider); report.rides++;
    let cmd = { moveX: 0, moveZ: 1, jump: false }, turn = 0, slow = 0, tries = 0, wasX = v.x, wasZ = v.z, wasY = v.y, back = 0;
    for (let i = 0; i < seconds * 60; i++) {
      if ((turn -= 1 / 60) < 0) { turn = 0.4 + random() * 2; cmd = { moveX: random() < 0.4 ? 0 : random() * 2 - 1, moveZ: 1, jump: false }; }
      // Drive like a person: after a stop, reverse and turn away.
      if (back > 0) { back -= 1 / 60; cmd = { moveX: tries % 2 ? 1 : -1, moveZ: -1, jump: false }; if (back <= 0) turn = 0; }
      const t = performance.now(); vehicles.step(1 / 60, () => cmd); report.worst = Math.max(report.worst, performance.now() - t);
      match.time += 1 / 60;
      if (i % 4 === 0) match.sim.world.step();
      const moved = Math.hypot(v.x - wasX, v.z - wasZ);
      report.metres += moved;
      if (moved < 0.01) { if ((slow += 1 / 60) > 0.5 && back <= 0) { back = 1; slow = 0; tries++; } if (tries > 8) { report.stuck++; report.bad.push([v.kind, +v.x.toFixed(1), +v.y.toFixed(1), +v.z.toFixed(1)]); break; } } else { slow = 0; if (moved > 0.08) tries = 0; }
      if (moved > 0.7) report.jumps++;
      if (Math.abs(v.y - wasY) > 0.6) report.spins++;
      if (!v.rules.water && v.y < terrain.at(v.x, v.z) - 0.4) report.sunk++;
      if (![v.x, v.y, v.z, v.yaw, v.pitch, v.speed].every(Number.isFinite)) throw new Error('not a number');
      wasX = v.x; wasZ = v.z; wasY = v.y;
    }
    v.riders.length = 0; v.speed = 0;
  }
  return report;
}
if (import.meta.url === `file://${process.argv[1]}`) console.log(await drive({ seconds: +(process.argv[2] ?? 60), seed: +(process.argv[3] ?? 1) }));
