import { beforeAll, describe, expect, it } from 'vitest';
import { fillWithBots } from '../../shared/royale/fill.js';
import { Match } from '../../shared/royale/match.js';
import { emptyCommand } from '../../shared/rules/player.js';
import { initNav } from '../../shared/ai/nav.js';
import { initPhysics } from '../../shared/world/physics.js';

const still = (p) => ({ ...emptyCommand(), yaw: p.lookYaw ?? 0 });

function game(mode, count = 2) {
  const match = new Match({ mode, seed: 19, players: count });
  const players = Array.from({ length: count }, (_, i) => match.join(`p${i}`, `P${i}`, still));
  match.depart();
  return { match, players };
}

describe('island objective modes', () => {
  beforeAll(async () => { await initPhysics(); await initNav(); });

  it('Gun Game unlocks each weapon through an elimination and respawns without losing progress', () => {
    const { match, players: [a, b] } = game('gunGame');
    const seen = [a.weapon.item.type];
    expect(seen[0]).toBe('pistol');
    for (let n = 0; n < 5 && match.phase !== 'over'; n++) {
      b.hurt(10000, { from: a, how: 'pistol' });
      expect(b.out).toBe(true);
      seen.push(a.weapon.item.type);
      if (match.phase === 'over') break;
      match.time = b.objective.respawnAt;
      match.step();
      expect(b.out).toBe(false);
      expect(b.weapon.item.type).toBe('pistol');
    }
    expect(match.phase).toBe('over');
    expect(a.objective.stage).toBe(5);
    expect(seen).toEqual(['pistol', 'smg', 'ar', 'pump', 'sniper', 'sniper']);
    expect(match.objective.snapshot().players[0].stage).toBe(5);
    match.sim.world.free();
  });

  it('Capture the Beacon captures after the hold time and then scores while held', () => {
    const { match, players: [a, b] } = game('beacon'), beacon = match.objective.beacons[0];
    a.teleport([beacon.x, beacon.y + 0.1, beacon.z], 0); a.state = 'ground';
    b.teleport([beacon.x + 100, beacon.y + 0.1, beacon.z + 100], 0); b.state = 'ground';
    match.objective.step(1);
    expect(beacon.owner).toBe(-1);
    match.objective.step(1.1);
    expect(beacon.owner).toBe(0);
    expect(a.objective.captures).toBe(1);
    const score = a.objective.score;
    match.objective.step(1);
    expect(a.objective.score).toBeGreaterThan(score);
    expect(match.objective.status(a)).toContain('points');
    match.sim.world.free();
  });

  it('Vehicle Rally requires checkpoint order and finishes a complete course', () => {
    const { match, players: [a] } = game('rally'), vehicle = a.vehicle, course = match.objective.course, checkpoints = [];
    match.events.on('rallyCheckpoint', (event) => checkpoints.push([event.checkpoint, event.lap]));
    expect(vehicle).toBeTruthy();
    vehicle.x = course[1].x; vehicle.z = course[1].z;
    match.objective.step(0.1);
    expect(a.objective.next).toBe(0);
    for (let i = 0; i < course.length; i++) {
      const checkpoint = course[a.objective.next];
      vehicle.x = checkpoint.x; vehicle.z = checkpoint.z;
      match.objective.step(0.1);
    }
    expect(a.objective.finished).toBe(true);
    expect(a.objective.completed).toBe(course.length);
    expect(checkpoints).toEqual(course.map((_, i) => [i + 1, 0]));
    expect(match.phase).toBe('over');
    expect(match.objective.snapshot().players[0].finished).toBe(true);
    match.sim.world.free();
  });

  it('locked objective inventories cannot drop or pick up the only weapon', () => {
    const { match, players: [a] } = game('gunGame'), gun = a.weapon.item;
    match.dropSlot(a, 0);
    expect(a.inventory.slots[0]).toBe(gun);
    expect(a.weapon.item).toBe(gun);
    const drop = match.ground.drop({ kind: 'gun', type: 'ar', rarity: 1, ammo: 30 }, a.position.x + 1, a.position.y, a.position.z);
    expect(match.take(a, drop)).toBe(false);
    expect(a.inventory.slots[0]).toBe(gun);
    match.sim.world.free();
  });

  it('Capture bots hold an owned beacon and accumulate score', () => {
    const match = new Match({ mode: 'beacon', seed: 19, players: 4 });
    match.join('you', 'You', still); fillWithBots(match, 0.5); match.depart();
    for (let i = 0; i < 60 * 130 && match.phase !== 'over'; i++) match.step();
    expect(match.players.some((p) => p.brain && p.objective.captures > 0 && p.objective.score >= 50)).toBe(true);
    expect(match.phase).toBe('over');
    match.sim.world.free();
  }, 30000);

  it('Gun Game bots reload their locked weapons and make objective progress', () => {
    const match = new Match({ mode: 'gunGame', seed: 19, players: 4 });
    match.join('you', 'You', still); fillWithBots(match, 0.5); match.depart();
    let missingGun = false, reloaded = false, progressed = false;
    for (let i = 0; i < 60 * 100 && match.phase !== 'over'; i++) {
      match.step();
      for (const p of match.players) if (p.brain && !p.out) {
        if (!p.weapon.item) missingGun = true;
        if (p.weapon.reloading) reloaded = true;
        if (p.objective.stage > 0) progressed = true;
      }
    }
    expect(missingGun).toBe(false);
    expect(reloaded).toBe(true);
    expect(progressed).toBe(true);
    match.sim.world.free();
  }, 30000);

  it('bot-filled objective matches use objective drivers and goals', () => {
    const match = new Match({ mode: 'rally', seed: 19, players: 4 });
    match.join('you', 'You', still); fillWithBots(match, 0.5); match.depart();
    expect(match.players.filter((p) => p.brain).length).toBe(3);
    expect(match.players.filter((p) => p.brain).every((p) => p.vehicle)).toBe(true);
    for (let i = 0; i < 120; i++) match.step();
    expect(match.players.filter((p) => p.brain).every((p) => p.brain.goalKind === 'rally' || p.vehicle)).toBe(true);
    for (let i = 0; i < 60 * 240 && match.phase !== 'over'; i++) match.step();
    expect(match.phase).toBe('over');
    expect(match.players.some((p) => p.brain && p.objective.finished && p.objective.completed === match.objective.course.length)).toBe(true);
    match.sim.world.free();
  }, 30000);
});
