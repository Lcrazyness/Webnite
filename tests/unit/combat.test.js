import { beforeAll, describe, expect, it } from 'vitest';
import guns from '../../config/weapons.json' with { type: 'json' };
import { Health } from '../../shared/rules/health.js';
import { emptyCommand } from '../../shared/rules/player.js';
import { Duel } from '../../shared/rules/duel.js';
import { Simulation, STEP } from '../../shared/sim/simulation.js';
import { initPhysics } from '../../shared/world/physics.js';
import { yard } from '../../shared/world/yard.js';

beforeAll(() => initPhysics());

/** Two armed players facing each other on open floor. */
function range(distance = 8) {
  const sim = new Simulation({ boxes: yard.boxes, water: -1 }, 3), a = { ...emptyCommand(), yaw: Math.PI }, b = emptyCommand();
  const one = sim.add('a', { position: [101, 0, 17], yaw: Math.PI }, () => a), two = sim.add('b', { position: [101, 0, 17 - distance], yaw: 0 }, () => b);
  sim.arm(one); sim.arm(two);
  const run = (s) => { for (let i = 0; i < Math.round(s / STEP); i++) sim.step(); };
  run(0.3);
  return { sim, a, b, one, two, run };
}

describe('health', () => {
  it('armor takes damage first and the rest carries over', () => {
    const h = new Health();
    expect(h.hurt(70)).toEqual({ taken: 70, broke: false });
    expect(h.hurt(14)).toEqual({ taken: 14, broke: true });
    expect([h.armor, h.now]).toEqual([0, 91]);
  });
  it('piercing damage skips armor, and nothing goes below zero', () => {
    const h = new Health();
    expect(h.hurt(500, true).taken).toBe(100);
    expect([h.armor, h.now, h.alive]).toEqual([75, 0, false]);
    expect(h.hurt(10).taken).toBe(0);
  });
});

describe('rivet gun', () => {
  it('fires 8 a second, empties after 30 and reloads itself in 2.4 s', () => {
    const { a, one, run } = range();
    a.fire = true; a.yaw = 0;
    run(1);
    expect(one.weapon.shots).toBeGreaterThanOrEqual(8);
    expect(one.weapon.shots).toBeLessThanOrEqual(9);
    run(3);
    expect(one.weapon.ammo).toBe(0);
    expect(one.weapon.reloading).toBe(true);
    a.fire = false;
    run(guns.types.rivet.reloadSeconds);
    expect(one.weapon.ammo).toBe(30);
  });
  it('hits where it is aimed, and heads take half as much again', () => {
    for (const [height, damage] of [[1, 14], [1.6, 21]]) {
      const { sim, a, two, run } = range(), taken = [];
      sim.events.on('playerHurt', (e) => taken.push(e.taken));
      a.aim = true; a.shootAt = { x: 101, y: height, z: 9 };
      run(0.3); a.fire = true; run(0.05);
      expect(taken).toEqual([damage]);
      expect(two.health.armor).toBe(75 - damage);
    }
  });
  it('drops someone in 1 to 2.5 s of steady body shots', () => {
    const { a, two, run } = range();
    a.aim = true; a.shootAt = { x: 101, y: 1, z: 9 }; a.fire = true;
    let t = 0;
    while (two.alive && t < 5) { run(0.1); t += 0.1; }
    expect(t).toBeGreaterThan(1);
    expect(t).toBeLessThan(2.5);
    expect(two.state).toBe('down');
  });
  it('does not shoot through walls', () => {
    const { a, one, two, run } = range();
    one.teleport([105, 0, 15], Math.PI); two.teleport([105, 0, 7], 0);
    a.shootAt = { x: 105, y: 1, z: 7 }; a.fire = true;
    run(3);
    expect(two.health.share).toBe(1);
  });
});

describe('duel', () => {
  const begin = () => { const r = range(), log = []; r.sim.events.on('roundOver', (e) => log.push(e)); r.duel = new Duel(r.sim, [r.one, r.two], yard); r.log = log; r.go = (s) => { for (let i = 0; i < s / STEP; i++) { r.sim.step(); r.duel.step(); } }; return r; };
  it('first to two rounds wins, with health and ammo back each round', () => {
    const { duel, two, go } = begin();
    expect(duel.frozen).toBe(true);
    go(3.1); expect(duel.phase).toBe('fight');
    two.hurt(999); go(0.1);
    expect(duel.score).toEqual([1, 0]);
    go(3); expect(two.health.share).toBe(1);
    go(3.1); two.hurt(999); go(3.2);
    expect(duel.phase).toBe('over');
    expect(duel.score).toEqual([2, 0]);
  });
  it('time running out favours whoever is healthier, and equal health is a draw', () => {
    const { one, log, go } = begin();
    go(3.1); one.hurt(50); go(90.1);
    expect(log[0]).toEqual({ winner: 1, reason: 'time' });
    go(3 + 3 + 90.2);
    expect(log[1].winner).toBe(-1);
  });
  it('leaving the yard for 5 s loses the round', () => {
    const { one, log, go } = begin();
    go(3.1); one.teleport([0, 0, 0], 0); go(4.5);
    expect(log).toEqual([]);
    go(0.8);
    expect(log[0].winner).toBe(1);
  });
});
