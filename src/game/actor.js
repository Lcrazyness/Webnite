// Joins a simulated player to its drawn model, smoothing between simulation steps.
import * as THREE from 'three';
import { angleTo, clamp, lerp } from '../../shared/sim/math.js';
import { Animator } from '../render/animator.js';
import { createGun, MUZZLE } from '../render/gun.js';
import { GrappleLine } from '../render/grappleLine.js';
import { createSalvager } from '../render/salvager.js';

export class Actor {
  /** @param {import('../../shared/rules/player.js').Player} player */
  constructor(player, who, seed = 0) {
    this.player = player;
    this.who = who;
    this.seed = seed;
    this.from = { x: 0, y: 0, z: 0, yaw: 0 };
    this.drawn = new THREE.Vector3();
    this.stepOffset = 0;
    this.lastY = null;
    this.line = new GrappleLine();
    this.gun = createGun();
    this.muzzle = new THREE.Vector3();
    this.capture();
    this.wear(who);
  }

  /** Swap the model, keeping the player. */
  wear(who) {
    const parent = this.salvager?.model.parent;
    this.salvager?.model.removeFromParent();
    this.who = who;
    this.salvager = createSalvager(who);
    this.animator = new Animator(this.salvager.model, who, this.seed);
    this.line.wear(this.salvager.model);
    this.salvager.model.add(this.gun);
    parent?.add(this.salvager.model);
  }

  /** Remember where the player was before a simulation step. */
  capture() {
    const { position: p, yaw } = this.player;
    Object.assign(this.from, { x: p.x, y: p.y, z: p.z, yaw });
  }

  floorAt = (x, y, z) => {
    const hit = this.player.body.floor(x, y + 0.6, z, 1.15);
    return hit && hit.timeOfImpact > 0 ? { height: y + 0.6 - hit.timeOfImpact, normal: hit.normal } : null;
  };

  /** Show or hide everything belonging to this player. */
  show(on) { this.salvager.model.visible = on; this.line.group.visible &&= on; }

  /** World position of the end of the barrel. */
  barrel() {
    this.gun.updateWorldMatrix(true, false);
    return this.muzzle.set(0, 0.066, MUZZLE).applyMatrix4(this.gun.matrixWorld);
  }

  /** @param {number} alpha How far we are between the last two steps, 0 to 1. */
  draw(dt, alpha) {
    const { player, from, drawn } = this, p = player.position, { model } = this.salvager;
    drawn.set(lerp(from.x, p.x, alpha), lerp(from.y, p.y, alpha), lerp(from.z, p.z, alpha));
    const yaw = from.yaw + angleTo(from.yaw, player.yaw) * alpha;

    // Curbs and stairs move the body in little jumps; spread them over a few frames.
    const stepping = (player.state === 'ground' || player.state === 'slide') && player.floorNormal.y > 0.99;
    if (stepping && this.lastY !== null) this.stepOffset = clamp(this.stepOffset + this.lastY - drawn.y, -0.4, 0.4);
    this.lastY = drawn.y;
    this.stepOffset *= Math.exp(-18 * dt);
    drawn.y += this.stepOffset - 0.012;

    model.position.copy(drawn);
    model.rotation.y = yaw;
    this.animator.update(dt, {
      state: player.state, yaw, lookYaw: player.lookYaw, pitch: player.pitch, velocity: player.velocity,
      crouched: player.crouched, aiming: player.aiming || player.weapon?.hot > 0,
      gun: player.weapon ? { reload: player.weapon.reloaded } : null, climb: player.climb,
      diving: player.state === 'swim' && player.swimming.diving, rope: player.grapple.phase === 'idle' ? null : player.grapple.hook, position: drawn, floorAt: this.floorAt,
    });
    this.gun.visible = !!player.weapon;
    this.gun.position.copy(this.animator.gun.at);
    this.gun.quaternion.copy(this.animator.gun.turn);
    this.line.draw(dt, player.grapple, this.salvager.model);
  }
}
