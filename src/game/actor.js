// Joins a simulated player to its drawn model, smoothing between simulation steps.
import * as THREE from 'three';
import { angleTo, clamp, lerp } from '../../shared/sim/math.js';
import { Animator } from '../render/animator.js';
import { gearMaterial, Held, inkMaterial, muzzleOf, shapeOf } from '../render/gear.js';
import { GrappleLine } from '../render/grappleLine.js';
import { BACK_ROOM, createSalvager } from '../render/salvager.js';
import { Viewmodel } from '../render/viewmodel.js';

export class Actor {
  /** @param {import('../../shared/rules/player.js').Player} player */
  constructor(player, who, seed = 0, kit = null) {
    /** What this player wears besides the model: {style, back, glider, pick, wrap}. */
    this.kit = kit ?? {};
    this.held = new Held();
    this.held.set('gun', 'rivet');
    this.player = player;
    this.who = who;
    this.seed = seed;
    this.from = { x: 0, y: 0, z: 0, yaw: 0 };
    this.drawn = new THREE.Vector3();
    this.stepOffset = 0;
    this.lastY = null;
    this.line = new GrappleLine();
    this.gun = this.held.group;
    this.muzzle = new THREE.Vector3();
    this.firstPerson = false;
    this.capture();
    this.wear(who);
  }

  /** Swap the model, keeping the player. */
  wear(who, kit = this.kit) {
    this.kit = kit;
    const parent = this.salvager?.model.parent;
    if (this.salvager) { this.salvager.model.removeFromParent(); this.salvager.model.traverse((o) => o.skeleton?.dispose()); }
    this.who = who;
    this.salvager = createSalvager(who, kit.style);
    this.animator = new Animator(this.salvager.model, who, this.seed);
    this.line.wear(this.salvager.model);
    this.salvager.model.add(this.gun);
    this.view?.dispose(); this.view = null;
    this.glider = null;
    if (kit.back) {
      const j = this.animator.rig.joints.upperChest, back = new THREE.Group();
      back.add(new THREE.Mesh(shapeOf('back', kit.back), gearMaterial()), new THREE.Mesh(shapeOf('back', kit.back), inkMaterial()));
      const model = this.salvager.model; model.updateMatrixWorld(true);
      const inside = new THREE.Matrix4().makeTranslation(j.bindP.x, j.bindP.y + 0.02, j.bindP.z - 0.08 - (BACK_ROOM[who] ?? 0)).premultiply(model.matrixWorld).premultiply(new THREE.Matrix4().copy(j.bone.matrixWorld).invert());
      inside.decompose(back.position, back.quaternion, back.scale);
      j.bone.add(back);
    }
    parent?.add(this.salvager.model);
    this.salvager.setFirstPerson(this.firstPerson);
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

  /** Swap the whole body for arms and a weapon in front of the eye. */
  setFirstPerson(on = false) {
    if (this.firstPerson === !!on) return;
    this.firstPerson = !!on;
    this.salvager.setFirstPerson(this.firstPerson);
    if (!on) { this.view?.dispose(); this.view = null; }
  }

  /** Move the first person arms. Call after the camera has moved; returns what to draw over the world. */
  look(dt, eye, light) {
    if (!this.firstPerson) return null;
    this.view ??= new Viewmodel(this.who, this.kit.style);
    this.view.point(eye.camera, this.player.grapple.phase === 'idle' ? null : this.player.grapple.hook);
    this.view.update(dt, this, eye); this.view.light(light.fill, light.sun);
    return this.view;
  }

  /** World position of the end of the barrel. */
  barrel() {
    if (this.firstPerson && this.view?.ready) return this.view.muzzle;
    this.gun.updateWorldMatrix(true, false);
    return this.muzzle.set(0, 0.066, muzzleOf(this.held.name)).applyMatrix4(this.gun.matrixWorld);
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
    const { inventory, weapon } = player, item = inventory?.held, gun = weapon?.item, tool = weapon && !gun;
    if (gun) this.held.set('gun', gun.type, this.kit.wrap ?? null); else if (tool) this.held.set(...(item?.kind === 'heal' ? ['heal', item.type] : ['pick', this.kit.pick ?? 'salvage']));
    this.animator.update(dt, {
      emote: player.emote ?? null, emoteTime: player.emoteTime, tool: tool ? { swing: player.swing ?? 0, item: item?.kind === 'heal', using: !!player.using } : null,
      state: player.state, yaw, lookYaw: player.lookYaw, pitch: player.pitch, velocity: player.velocity,
      crouched: player.crouched || player.knocked, aiming: player.aiming || player.weapon?.hot > 0,
      gun: gun ? { reload: weapon.reloaded } : null, climb: player.climb,
      diving: player.state === 'swim' && player.swimming.diving, rope: player.grapple.phase === 'idle' ? null : player.grapple.hook, position: drawn, floorAt: this.floorAt,
    });
    this.gun.visible = !!weapon && !player.emote && player.state !== 'ride' && (gun ? player.state !== 'dive' : !['swim', 'mantle', 'dive', 'glide', 'down'].includes(player.state));
    const under = player.state === 'glide';
    if (under && !this.glider) { this.glider = new THREE.Group(); const g = shapeOf('glider', this.kit.glider ?? 'tarp'), m = new THREE.Mesh(g, gearMaterial()); m.castShadow = true; this.glider.add(m, new THREE.Mesh(g, inkMaterial())); for (const o of this.glider.children) o.userData.stays = true; model.add(this.glider); this.open = 0; }
    if (this.glider) { this.open = under ? Math.min(1, this.open + dt * 5) : 0; this.glider.visible = under; this.glider.scale.set(this.open, 0.6 + 0.4 * this.open, this.open); this.glider.position.y = 2.9 * (1 - this.open) - 0.62; }
    this.gun.position.copy(this.animator.gun.at);
    this.gun.quaternion.copy(this.animator.gun.turn);
    this.line.draw(dt, player.grapple, this.salvager.model);
  }
}
