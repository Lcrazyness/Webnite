import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { FollowCamera } from '../../src/game/camera.js';
import { emptyCommand } from '../../shared/rules/player.js';
import { createRandom } from '../../shared/sim/random.js';
import { Simulation, STEP } from '../../shared/sim/simulation.js';
import { initPhysics } from '../../shared/world/physics.js';
import { testRoom } from '../../shared/world/testRoom.js';

beforeAll(() => initPhysics());

function visit(position, yaw) {
  const sim = new Simulation(testRoom), cmd = { ...emptyCommand(), yaw };
  const player = sim.add('p', { position, yaw }, () => cmd);
  const run = (seconds, each) => { for (let i = 0; i < Math.round(seconds / STEP); i++) { sim.step(); if (each?.(player) === false) return; } };
  run(0.3);
  return { sim, cmd, player, run };
}
const EAST = Math.PI / 2, NORTH = Math.PI;

describe('the room itself', () => {
  it('has a run gap, a sprint gap and a slide-jump gap that each need that move', () => {
    const leap = (from, edge, land, keys) => {
      const { cmd, player, run } = visit([from, 1.1, 24], EAST);
      Object.assign(cmd, { moveZ: 1, ...keys });
      // Arrive with the speed carried from the previous pad.
      player.velocity.x = keys.slide ? 7.5 : keys.sprint ? 7.5 : 5.5;
      if (keys.slide) cmd.crouch = true;
      let tapped = false;
      run(2, (p) => {
        // A tap, not a hold: holding would climb the next pad instead of clearing the gap.
        cmd.jump = !tapped && p.position.x > edge - 0.12;
        if (cmd.jump) { tapped = true; cmd.crouch = false; }
        return p.position.x < land;
      });
      return player.position.y > 1.0;
    };
    expect(leap(-12.5, -10.5, -7.4, {})).toBe(true);
    expect(leap(-7.0, -5.2, -0.7, {})).toBe(false);
    expect(leap(-7.0, -5.2, -0.7, { sprint: true })).toBe(true);
    expect(leap(-0.2, 1.5, 7.5, { sprint: true })).toBe(false);
    expect(leap(0.7, 1.5, 7.5, { sprint: true, slide: true })).toBe(true);
  });

  it('never snags a weaving sprint through the door corridor', () => {
    for (let seed = 0; seed < 25; seed++) {
      const random = createRandom(seed), { cmd, player, run } = visit([29 + (random() - 0.5) * 0.5, 0, -0.5], NORTH);
      Object.assign(cmd, { moveZ: 1, sprint: true });
      let slowest = 99;
      run(4, (p) => {
        // Steer like a person: roughly at the next door, with some wobble.
        cmd.yaw = Math.atan2(29 - p.position.x + (random() - 0.5) * 0.8, -1.6);
        if (p.position.z < -1.5 && p.position.z > -14.5) slowest = Math.min(slowest, p.flatSpeed);
        return p.position.z > -15;
      });
      expect(player.position.z).toBeLessThan(-14.9);
      expect(slowest).toBeGreaterThan(3);
    }
  });

  it('lets a player climb to the top of the drop tower', () => {
    const { cmd, player, run } = visit([-21.5, 0, -16.4], NORTH);
    cmd.moveZ = 1;
    for (const [height, yaw] of [[2, NORTH], [4, NORTH], [6, -EAST]]) {
      Object.assign(cmd, { yaw, jump: false });
      run(0.25);
      cmd.jump = true;
      run(1.5, (p) => p.position.y < height - 0.05 || p.state !== 'ground');
      expect(player.position.y).toBeCloseTo(height, 1);
    }
  });

  it('carries a slide down the ramp and under all three beams', () => {
    const { cmd, player, run } = visit([18, 3.4, 7], 0);
    Object.assign(cmd, { moveZ: 1, sprint: true });
    run(0.45);
    cmd.crouch = true;
    let fastest = 0;
    run(4, (p) => { fastest = Math.max(fastest, p.flatSpeed); return p.position.z < 29.5; });
    expect(player.position.z).toBeGreaterThan(29);
    expect(fastest).toBeGreaterThan(10);
  });
});

describe('camera', () => {
  it('stays with the player on a computer that only draws four frames a second', () => {
    const { sim, player } = visit([0, 0, 12], 0), follow = new FollowCamera(sim.world, 1.6), feet = new THREE.Vector3().copy(player.position);
    follow.landed(true, 5, 1);
    for (let i = 0; i < 400; i++) follow.update(0.25, feet, player, { fieldOfView: 80, cameraShake: 1 });
    expect(follow.camera.position.distanceTo(feet)).toBeLessThan(8);
  });

  it('never enters a wall during ten minutes of wild play', () => {
    const { sim, cmd, player } = visit([0, 0, 12], 0), random = createRandom(42);
    const follow = new FollowCamera(sim.world, 1.6), feet = new THREE.Vector3(), settings = { fieldOfView: 70, cameraShake: 1 };
    const boxes = testRoom.boxes.map((b) => ({ half: new THREE.Vector3(...b.size).multiplyScalar(0.5), into: new THREE.Matrix4().compose(new THREE.Vector3(...b.position), new THREE.Quaternion().setFromEuler(new THREE.Euler(...b.rotation, 'YXZ')), new THREE.Vector3(1, 1, 1)).invert() }));
    const at = new THREE.Vector3();
    let inside = 0, turn = 0, tilt = 0;
    for (let i = 0; i < 36000; i++) {
      if (i % 30 === 0) {
        Object.assign(cmd, { moveX: random() * 2 - 1, moveZ: random() * 2 - 0.5, jump: random() < 0.5, sprint: random() < 0.5, crouch: random() < 0.2, aim: random() < 0.2 });
        turn = (random() - 0.5) * 0.12; tilt = (random() - 0.5) * 0.04;
        if (random() < 0.1) follow.swapShoulder();
      }
      follow.turn(turn, tilt);
      cmd.yaw = follow.yaw; cmd.pitch = follow.pitch;
      sim.step();
      feet.copy(player.position);
      follow.update(STEP, feet, player, settings);
      for (const b of boxes) {
        at.copy(follow.camera.position).applyMatrix4(b.into);
        if (Math.abs(at.x) < b.half.x && Math.abs(at.y) < b.half.y && Math.abs(at.z) < b.half.z) { inside++; break; }
      }
    }
    expect(inside).toBe(0);
  });
});
