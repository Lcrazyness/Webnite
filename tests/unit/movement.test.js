import { beforeAll, describe, expect, it } from 'vitest';
import config from '../../config/movement.json' with { type: 'json' };
import { createPatrol } from '../../shared/ai/patrol.js';
import { emptyCommand } from '../../shared/rules/player.js';
import { createRandom } from '../../shared/sim/random.js';
import { Simulation, STEP } from '../../shared/sim/simulation.js';
import { initPhysics } from '../../shared/world/physics.js';
import { testRoom } from '../../shared/world/testRoom.js';

beforeAll(() => initPhysics());

/** Forward is +Z when yaw is 0. */
function setup(extra = [], at = [0, 0, 0], yaw = 0) {
  const floor = { size: [200, 1, 200], position: [0, -0.5, 0], rotation: [0, 0, 0] };
  const sim = new Simulation({ boxes: [floor, ...extra] });
  const cmd = { ...emptyCommand(), yaw };
  const player = sim.add('p', { position: at, yaw }, () => cmd);
  const run = (seconds, each) => { for (let i = 0; i < Math.round(seconds / STEP); i++) { sim.step(); each?.(player, i); } };
  run(0.2);
  const log = [];
  for (const e of ['playerLanded', 'playerJumped', 'playerMantled', 'playerSlid']) sim.events.on(e, (d) => log.push([e, d]));
  return { sim, cmd, player, run, log };
}
const block = (w, h, d, x, y, z) => ({ size: [w, h, d], position: [x, y + h / 2, z], rotation: [0, 0, 0] });

describe('running', () => {
  it.each([['walk', { walk: true }], ['run', {}], ['sprint', { sprint: true }], ['crouch', { crouch: true }]])('reaches %s speed within a quarter second', (name, keys) => {
    const { cmd, player, run } = setup();
    Object.assign(cmd, keys);
    run(0.1);
    cmd.moveZ = 1;
    run(0.25);
    expect(player.flatSpeed).toBeCloseTo(config.speed[name], 1);
    const z = player.position.z;
    run(1);
    expect(player.position.z - z).toBeCloseTo(config.speed[name], 1);
  });

  it('stops from a sprint in a few frames', () => {
    const { cmd, player, run } = setup();
    Object.assign(cmd, { moveZ: 1, sprint: true });
    run(1);
    cmd.moveZ = 0;
    run(0.2);
    expect(player.flatSpeed).toBeLessThan(0.05);
  });

  it('moves right when asked to move right', () => {
    const { cmd, player, run } = setup();
    cmd.moveX = 1;
    run(0.5);
    expect(player.position.x).toBeLessThan(-1); // Facing +Z, right is -X.
    expect(Math.abs(player.position.z)).toBeLessThan(0.1);
  });
});

describe('jumping', () => {
  it('rises 1.2 m', () => {
    const { cmd, player, run } = setup();
    const start = player.position.y;
    let peak = 0;
    cmd.jump = true;
    run(1, (p) => { peak = Math.max(peak, p.position.y - start); });
    expect(peak).toBeCloseTo(1.2, 1);
    expect(player.state).toBe('ground');
  });

  it('forgives a late press after leaving an edge, but not a very late one', () => {
    for (const [delay, works] of [[0.08, true], [0.2, false]]) {
      const { cmd, player, run, log } = setup([block(4, 5, 4, 0, 0, 0)], [0, 5, 1]);
      cmd.moveZ = 1;
      for (let i = 0; i < 120 && player.state !== 'air'; i++) run(STEP);
      expect(player.state).toBe('air');
      run(delay);
      cmd.jump = true;
      run(STEP * 2);
      expect(log.some(([e]) => e === 'playerJumped')).toBe(works);
    }
  });

  it('remembers a press made just before landing', () => {
    const { cmd, player, run, log } = setup();
    cmd.jump = true; run(STEP); cmd.jump = false;
    for (let i = 0; i < 90 && !(player.velocity.y < 0 && player.position.y < 0.6); i++) run(STEP);
    cmd.jump = true; run(STEP); cmd.jump = false;
    run(0.2);
    expect(log.filter(([e]) => e === 'playerJumped')).toHaveLength(2);
  });
});

describe('sliding', () => {
  it('bursts to 9 m/s, fits under a 1.2 m beam and ends in about 0.9 s', () => {
    const { cmd, player, run } = setup([block(6, 1, 0.5, 0, 1.2, 9)]);
    Object.assign(cmd, { moveZ: 1, sprint: true });
    run(0.6);
    cmd.crouch = true;
    run(STEP * 2);
    expect(player.state).toBe('slide');
    expect(player.flatSpeed).toBeGreaterThan(8.7);
    let time = 0;
    run(1.5, (p) => { if (p.state === 'slide') time += STEP; });
    expect(time).toBeGreaterThan(0.75);
    expect(time).toBeLessThan(1);
    expect(player.position.z).toBeGreaterThan(9.5);
  });

  it('keeps its speed when jumping out', () => {
    const { cmd, player, run } = setup();
    Object.assign(cmd, { moveZ: 1, sprint: true });
    run(0.5);
    cmd.crouch = true; run(0.1);
    const before = player.flatSpeed;
    cmd.jump = true; run(0.3);
    expect(player.state).toBe('air');
    expect(player.flatSpeed).toBeGreaterThan(before - 0.3);
  });

  it('lasts longer downhill', () => {
    const a = (18 * Math.PI) / 180;
    const { cmd, player, run } = setup([{ size: [6, 0.4, 40], position: [0, 6, 15], rotation: [a, 0, 0] }], [0, 11.5, 0]);
    run(0.5);
    Object.assign(cmd, { moveZ: 1, sprint: true });
    run(0.4);
    cmd.crouch = true;
    let time = 0;
    run(1.8, (p) => { if (p.state === 'slide') time += STEP; });
    expect(time).toBeGreaterThan(1.3);
    expect(player.flatSpeed).toBeGreaterThan(9);
  });
});

describe('mantling', () => {
  it.each([1.0, 1.6, 2.3])('climbs a %s m ledge', (h) => {
    const { cmd, player, run, log } = setup([block(6, h, 6, 0, 0, 5)], [0, 0, 1.5]);
    cmd.moveZ = 1; cmd.jump = true;
    run(1.05);
    expect(log.some(([e]) => e === 'playerMantled')).toBe(true);
    expect(player.position.y).toBeCloseTo(h, 1);
  });

  it('refuses a 2.7 m ledge and a ledge with no room on top', () => {
    const tall = setup([block(6, 2.7, 6, 0, 0, 5)]);
    Object.assign(tall.cmd, { moveZ: 1, jump: true });
    tall.run(2);
    expect(tall.player.position.y).toBeLessThan(2);
    const low = setup([block(6, 1.6, 6, 0, 0, 5), block(6, 3, 6, 0, 2.2, 5)]);
    Object.assign(low.cmd, { moveZ: 1, jump: true });
    low.run(2);
    expect(low.log.some(([e]) => e === 'playerMantled')).toBe(false);
  });
});

describe('ground shapes', () => {
  const slope = (deg) => { const a = (deg * Math.PI) / 180; return { size: [6, 0.4, 14], position: [0, 7 * Math.sin(a) - 0.2 * Math.cos(a), 2 + 7 * Math.cos(a)], rotation: [-a, 0, 0] }; };
  it('walks up 45 degrees but not 52', () => {
    for (const [deg, climbs] of [[45, true], [52, false]]) {
      const { cmd, player, run } = setup([slope(deg)]);
      cmd.moveZ = 1;
      run(1.6);
      if (climbs) expect(player.position.y).toBeGreaterThan(2.5);
      else expect(player.position.y).toBeLessThan(0.8);
    }
  });

  it('runs up and down 0.2 m stairs without leaving the ground', () => {
    const steps = Array.from({ length: 10 }, (_, i) => block(4, 0.2 * (i + 1), 0.36, 0, 0, 3 + i * 0.36));
    const { cmd, player, run } = setup([...steps, block(4, 2, 4, 0, 0, 8.4)]);
    cmd.moveZ = 1;
    let airborne = 0;
    run(1.2, (p) => { if (p.state === 'air') airborne++; });
    expect(player.position.y).toBeGreaterThan(1.9);
    cmd.yaw = Math.PI;
    run(1.2, (p) => { if (p.state === 'air') airborne++; });
    expect(player.position.y).toBeLessThan(0.1);
    expect(airborne).toBe(0);
  });

  it('passes a 1 m doorway while brushing the frame', () => {
    const { cmd, player, run } = setup([block(3, 3, 0.3, 2.0, 0, 4), block(3, 3, 0.3, -2.0, 0, 4)], [0.35, 0, 0]);
    cmd.moveZ = 1;
    run(1.5);
    expect(player.position.z).toBeGreaterThan(6);
  });
});

describe('landing', () => {
  it.each([[2, false, false], [6, true, false], [9, true, true]])('from %s m: hard %s, hurts %s', (h, hard, hurts) => {
    const { run, log } = setup([], [0, h, 0]);
    run(1.2);
    const [, data] = log.find(([e]) => e === 'playerLanded');
    expect(data.height).toBeCloseTo(h, 0);
    expect([data.hard, data.hurts]).toEqual([hard, hurts]);
  });
});

describe('test room', () => {
  it('keeps patrols walking and everyone inside for two minutes', () => {
    const sim = new Simulation(testRoom);
    const seen = [];
    for (const [i, route] of testRoom.patrols.entries()) {
      const think = createPatrol(route, createRandom(i + 1));
      const visited = new Set();
      const p = sim.add(route.salvager, { position: [route.points[0][0], 0, route.points[0][1]], yaw: 0 }, () => think(p, STEP));
      seen.push({ p, visited, route });
    }
    for (let i = 0; i < 7200; i++) {
      sim.step();
      for (const { p, visited, route } of seen) route.points.forEach(([x, z], k) => { if (Math.hypot(x - p.position.x, z - p.position.z) < 1) visited.add(k); });
    }
    for (const { p, visited } of seen) { expect(visited.size).toBe(4); expect(p.position.y).toBeLessThan(0.1); }
  });

  it('replays identically from the same inputs', () => {
    const play = () => {
      const sim = new Simulation(testRoom), random = createRandom(7), cmd = emptyCommand();
      const p = sim.add('p', testRoom.spawn, () => cmd);
      for (let i = 0; i < 3600; i++) {
        if (i % 20 === 0) Object.assign(cmd, { moveX: random() * 2 - 1, moveZ: random() * 2 - 0.6, yaw: random() * 6, jump: random() < 0.4, sprint: random() < 0.6, crouch: random() < 0.25 });
        sim.step();
        expect(p.position.y).toBeGreaterThan(-0.1);
        expect(Math.max(Math.abs(p.position.x), Math.abs(p.position.z))).toBeLessThan(36);
      }
      return p.position;
    };
    expect(play()).toEqual(play());
  });
});
