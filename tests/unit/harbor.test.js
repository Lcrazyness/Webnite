import { beforeAll, describe, expect, it } from 'vitest';
import config from '../../config/movement.json' with { type: 'json' };
import { emptyCommand } from '../../shared/rules/player.js';
import { createRandom } from '../../shared/sim/random.js';
import { Simulation, STEP } from '../../shared/sim/simulation.js';
import { testGrounds } from '../../shared/world/grounds.js';
import { initPhysics } from '../../shared/world/physics.js';

beforeAll(() => initPhysics());

function visit(position, yaw = 0) {
  const sim = new Simulation(testGrounds), cmd = { ...emptyCommand(), yaw };
  const player = sim.add('p', { position, yaw }, () => cmd), log = [];
  for (const e of ['grappleFired', 'grappleCaught', 'grappleMissed', 'grappleReleased', 'playerSplashed', 'playerMantled', 'playerOutOfBreath', 'playerSurfaced', 'playerLanded']) sim.events.on(e, (d) => log.push([e, d]));
  const run = (seconds, each) => { for (let i = 0; i < Math.round(seconds / STEP); i++) { sim.step(); if (each?.(player) === false) return true; } return false; };
  run(0.3);
  return { sim, cmd, player, run, log, names: () => log.map(([n]) => n) };
}
const bar = (z, y, x = -12) => ({ x, y: y + 0.5, z });

/** Swing from a bar and leap once past it, rising. */
function swing({ cmd, player, run }, target, { past = 3, fire = true } = {}) {
  Object.assign(cmd, { moveZ: 1, sprint: true, aimAt: target, jump: false });
  if (fire) cmd.grapple = true;
  run(0.8, (p) => p.state !== 'swing');
  cmd.grapple = false;
  let fastest = 0;
  run(5, (p) => { fastest = Math.max(fastest, Math.hypot(p.velocity.x, p.velocity.y, p.velocity.z)); return p.state === 'swing' && !(p.position.z > target.z + past && p.velocity.y > 0); });
  cmd.jump = true; run(STEP); cmd.jump = false;
  return fastest;
}

describe('grapple', () => {
  it('hooks at 60 m/s, swings and leaps higher than it let go', () => {
    const v = visit([-12, 0, 40]);
    Object.assign(v.cmd, { grapple: true, aimAt: bar(55, 13) });
    v.run(1, () => !v.names().includes('grappleCaught'));
    expect(v.names()).toEqual(['grappleFired', 'grappleCaught']);
    v.cmd.grapple = false;
    const fastest = swing(v, bar(55, 13), { fire: false });
    expect(fastest).toBeGreaterThan(9);
    expect(fastest).toBeLessThan(config.grapple.maxSpeed + 0.01);
    expect(v.player.state).toBe('air');
    expect(v.player.velocity.y).toBeGreaterThan(5);
  });

  it('misses the sky, glass, water and anything past 28 m', () => {
    for (const [from, aimAt] of [[[-12, 0, 40], { x: -12, y: 60, z: 45 }], [[-28, 0, 40], { x: -28, y: 5, z: 58 }], [[-20, 0, 44], { x: -20, y: -3, z: 50 }], [[-12, 0, 44], bar(84, 15)]]) {
      const v = visit(from);
      Object.assign(v.cmd, { grapple: true, aimAt });
      v.run(1);
      expect(v.names()).toEqual(['grappleFired', 'grappleMissed']);
    }
  });

  it('keeps hold when the feet brush the quay on the way in', () => {
    for (const from of [38.5, 40, 42, 43.5]) for (const sprint of [false, true]) {
      const v = visit([-12, 0, from]);
      Object.assign(v.cmd, { moveZ: 1, sprint, grapple: true, aimAt: bar(55, 13) });
      v.run(5, (p) => p.position.z < 55 && p.state !== 'swim');
      expect(v.player.state, `from ${from}`).toBe('swing');
    }
  });

  it('waits out its cooldown', () => {
    const v = visit([-12, 0, 40]);
    const tap = () => { Object.assign(v.cmd, { grapple: true, aimAt: bar(55, 13) }); v.run(0.05); v.cmd.grapple = false; };
    tap(); v.run(1); tap(); // The second press lets go.
    v.run(0.5); tap(); v.run(0.2);
    expect(v.names().filter((n) => n === 'grappleFired')).toHaveLength(1);
    v.run(2.5); tap();
    expect(v.names().filter((n) => n === 'grappleFired')).toHaveLength(2);
  });

  it('can cross the whole swing course', () => {
    const v = visit([-12, 0, 40]);
    const land = (z, y) => {
      v.run(4, (p) => p.state !== 'ground' && p.position.y > -0.9);
      expect(v.player.position.y, `tower at ${z}`).toBeCloseTo(y, 0);
      const stand = z + 1.5;
      v.cmd.sprint = false;
      v.run(3, (p) => { const d = stand - p.position.z; v.cmd.moveZ = Math.sign(d) * Math.min(1, Math.abs(d)); return Math.abs(d) > 0.2; });
      v.cmd.moveZ = 0;
      v.run(3.5);
    };
    v.run(0.1);
    swing(v, bar(55, 13), { past: 1 }); land(69, 1.5);
    swing(v, bar(84, 15), { past: 1 }); land(98, 3);
    swing(v, bar(113, 17), { past: 1 }); land(127, 3);
    swing(v, bar(142, 16), { past: 1 }); land(157, 4);
  });

  it('never breaks: random firing for ten minutes keeps numbers sane and stays out of walls', () => {
    const v = visit([-12, 0, 40]), random = createRandom(9);
    for (let i = 0; i < 1200; i++) {
      const p = v.player.position;
      if (Math.abs(p.x) > 34 || p.z > 165 || p.z < 38) v.player.teleport([-12, 0, 40]);
      Object.assign(v.cmd, { yaw: random() * 7, pitch: random() * 2.4 - 1.1, aimAt: random() < 0.5 ? bar(55, 13) : null, moveX: random() * 2 - 1, moveZ: random() * 2 - 0.6, jump: random() < 0.4, crouch: random() < 0.3, sprint: true, grapple: random() < 0.6 });
      v.run(0.5);
      expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
      expect(p.y).toBeGreaterThan(-10.1);
      expect(v.player.body.fits(p, config.body.slideHeight)).toBe(true);
    }
  });
});

describe('swimming', () => {
  it('floats with the head out and swims at 3 m/s', () => {
    const v = visit([-20, 0, 50]);
    v.run(3);
    expect(v.player.state).toBe('swim');
    expect(v.player.swimming.diving).toBe(false);
    expect(v.player.depth).toBeCloseTo(config.swim.floatDepth, 1);
    v.cmd.moveZ = 1; v.run(1);
    expect(v.player.flatSpeed).toBeCloseTo(3, 1);
    expect(v.names()).not.toContain('playerLanded');
  });

  it('dives, runs out of breath after 12 s and comes back up', () => {
    const v = visit([-20, 0, 50]);
    v.run(3);
    v.cmd.crouch = true;
    v.run(1);
    expect(Math.hypot(v.player.velocity.y)).toBeCloseTo(2.5, 1);
    v.run(10.7);
    expect(v.names()).not.toContain('playerOutOfBreath');
    v.run(0.6);
    expect(v.names()).toContain('playerOutOfBreath');
    v.cmd.crouch = false;
    v.run(5);
    expect(v.player.swimming.diving).toBe(false);
    v.run(3);
    expect(v.player.swimming.breath).toBeCloseTo(12, 1);
  });

  it('goes under on a quick tap and can level off', () => {
    const v = visit([-20, 0, 50]);
    v.run(3);
    v.cmd.crouch = true; v.run(STEP); v.cmd.crouch = false;
    v.run(0.6);
    expect(v.player.swimming.diving).toBe(true);
    expect(v.player.depth).toBeGreaterThan(config.swim.floatDepth + 0.5);
  });

  it('climbs out onto the quay and the raft by holding jump', () => {
    for (const [at, yaw, top] of [[[-20, 0, 47], Math.PI, 0], [[20, 0, 66], 0, -0.6]]) {
      const v = visit(at, yaw);
      v.run(2);
      Object.assign(v.cmd, { moveZ: 1, jump: true });
      v.run(3, (p) => p.state !== 'ground');
      expect(v.player.state).toBe('ground');
      expect(v.player.position.y).toBeCloseTo(top, 1);
    }
  });

  it('walks out of the water up the slipway, and back in', () => {
    const v = visit([4, 0, 53], Math.PI);
    v.run(2);
    v.cmd.moveZ = 1;
    v.run(6, (p) => p.position.z > 44);
    expect(v.player.state).toBe('ground');
    expect(v.player.position.y).toBeCloseTo(0, 1);
    v.cmd.yaw = 0;
    v.run(6, (p) => p.position.z < 52);
    expect(v.player.state).toBe('swim');
  });

  it('grapples out of the water', () => {
    const v = visit([-12, 0, 49]);
    v.run(2);
    Object.assign(v.cmd, { grapple: true, aimAt: bar(55, 13) });
    v.run(2);
    expect(v.player.state).toBe('swing');
    expect(v.player.position.y).toBeGreaterThan(-0.5);
  });

  it('can finish the sunken hull on one breath', () => {
    const v = visit([20, 0, 47]);
    v.run(3);
    const steer = (x, y, z) => { const p = v.player.position, d = Math.hypot(x - p.x, z - p.z); Object.assign(v.cmd, { moveZ: 1, yaw: Math.atan2(x - p.x, z - p.z), pitch: Math.atan2(y - p.y, d) }); return d > 0.4; };
    v.cmd.crouch = true; v.run(0.1); v.cmd.crouch = false;
    for (const at of [[20, -6.6, 54], [20, -6.6, 63], [20, -2.3, 68.5]]) expect(v.run(8, () => steer(...at))).toBe(true);
    expect(v.names()).not.toContain('playerOutOfBreath');
    expect(v.player.swimming.breath).toBeLessThan(7);
  });
});
