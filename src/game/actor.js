// Joins a simulated player to its drawn model, smoothing between simulation steps.
import * as THREE from 'three';
import { angleTo, clamp, lerp } from '../../shared/sim/math.js';
import { Animator } from '../render/animator.js';
import { gearMaterial, Held, inkMaterial, muzzleOf, shapeOf } from '../render/gear.js';
import { GrappleLine } from '../render/grappleLine.js';
import { createSalvager } from '../render/salvager.js';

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
    this.worldVisible = true;
    this.viewCamera = null;
    this.viewmodelRoot = null;
    this.viewSalvager = null;
    this.viewAnimator = null;
    this.viewHeld = null;
    this.capture();
    this.wear(who);
  }

  /** Swap the model, keeping the player and rebuilding its camera viewmodel. */
  wear(who, kit = this.kit) {
    const parent = this.salvager?.model.parent;
    if (this.viewmodelRoot) {
      this.viewmodelRoot.removeFromParent();
      this.viewSalvager?.model.traverse((o) => o.skeleton?.dispose());
      this.viewmodelRoot = this.viewSalvager = this.viewAnimator = this.viewHeld = null;
    }
    if (this.salvager) { this.salvager.model.removeFromParent(); this.salvager.model.traverse((o) => o.skeleton?.dispose()); }
    this.kit = kit;
    this.who = who;
    this.salvager = createSalvager(who, kit.style);
    this.animator = new Animator(this.salvager.model, who, this.seed);
    this.line.wear(this.salvager.model);
    this.salvager.model.add(this.gun);
    this.#addBack(this.salvager.model, this.animator, kit.back);
    parent?.add(this.salvager.model);
    if (this.viewCamera) this.#buildViewmodel(this.viewCamera);
    this.#syncVisibility();
    this.glider = null;
  }

  /** Attach the full character as a camera-space viewmodel. */
  mountViewmodel(camera) {
    if (!camera) return;
    this.viewCamera = camera;
    this.#buildViewmodel(camera);
    this.#syncVisibility();
  }

  #addBack(model, animator, name) {
    if (!name) return;
    const j = animator.rig.joints.upperChest, back = new THREE.Group();
    const shape = shapeOf('back', name);
    back.add(new THREE.Mesh(shape, gearMaterial()), new THREE.Mesh(shape, inkMaterial()));
    model.updateMatrixWorld(true);
    const inside = new THREE.Matrix4().makeTranslation(j.bindP.x, j.bindP.y + 0.02, j.bindP.z - 0.08).premultiply(model.matrixWorld).premultiply(new THREE.Matrix4().copy(j.bone.matrixWorld).invert());
    inside.decompose(back.position, back.quaternion, back.scale);
    j.bone.add(back);
  }

  #buildViewmodel(camera) {
    this.viewmodelRoot?.removeFromParent();
    this.viewSalvager?.model.traverse((o) => o.skeleton?.dispose());

    const root = this.viewmodelRoot = new THREE.Group();
    root.name = 'Webnite full-body viewmodel';
    // Camera-space placement keeps the full character centered and visible on screen.
    root.position.set(0, -0.98, -2.0);
    root.scale.setScalar(1.15);

    const view = this.viewSalvager = createSalvager(this.who, this.kit.style);
    // The exported GLB faces +Z, toward the camera from this position.
    view.bodyMeshes.forEach((mesh, index) => {
      mesh.castShadow = mesh.receiveShadow = false;
      mesh.renderOrder = 1000 + index;
      mesh.frustumCulled = false;
    });
    this.viewAnimator = new Animator(view.model, this.who, this.seed);
    this.viewHeld = new Held();
    this.viewHeld.solid.material = gearMaterial().clone();
    this.viewHeld.line.material = inkMaterial().clone();
    this.viewHeld.solid.renderOrder = 1002;
    this.viewHeld.line.renderOrder = 1003;
    view.model.add(this.viewHeld.group);
    this.#addBack(view.model, this.viewAnimator, this.kit.back);
    root.add(view.model);
    camera.add(root);
    this.#syncVisibility();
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

  /** Keep world visibility and the camera viewmodel in sync. */
  #syncVisibility() {
    if (this.salvager) this.salvager.model.visible = this.worldVisible && !this.firstPerson;
    if (this.viewmodelRoot) this.viewmodelRoot.visible = this.worldVisible && this.firstPerson;
  }

  /** Show or hide this actor in the active mode. */
  show(on) {
    this.worldVisible = !!on;
    this.line.group.visible = !!on;
    this.#syncVisibility();
  }

  setWorldVisible(on) {
    this.worldVisible = !!on;
    this.#syncVisibility();
  }

  /** Switch between the world character and the complete camera-space body. */
  setFirstPerson(on = false) {
    this.firstPerson = !!on;
    this.#syncVisibility();
  }

  /** World position of the end of the barrel. */
  barrel() {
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
    if (gun) {
      this.held.set('gun', gun.type, this.kit.wrap ?? null);
      this.viewHeld?.set('gun', gun.type, this.kit.wrap ?? null);
    } else if (tool) {
      const held = item?.kind === 'heal' ? ['heal', item.type] : ['pick', this.kit.pick ?? 'salvage'];
      this.held.set(...held);
      this.viewHeld?.set(...held);
    }
    const animation = {
      emote: player.emote ?? null, emoteTime: player.emoteTime, tool: tool ? { swing: player.swing ?? 0, item: item?.kind === 'heal', using: !!player.using } : null,
      state: player.state, yaw, lookYaw: player.lookYaw, pitch: player.pitch, velocity: player.velocity,
      crouched: player.crouched || player.knocked, aiming: player.aiming || player.weapon?.hot > 0,
      gun: gun ? { reload: weapon.reloaded } : null, climb: player.climb,
      diving: player.state === 'swim' && player.swimming.diving, rope: player.grapple.phase === 'idle' ? null : player.grapple.hook, position: drawn, floorAt: this.floorAt,
    };
    this.animator.update(dt, animation);
    if (this.viewmodelRoot?.visible) this.viewAnimator.update(dt, animation);
    this.gun.visible = !!weapon && !player.emote && player.state !== 'ride' && (gun ? player.state !== 'dive' : !['swim', 'mantle', 'dive', 'glide', 'down'].includes(player.state));
    const under = player.state === 'glide';
    if (under && !this.glider) { this.glider = new THREE.Group(); const g = shapeOf('glider', this.kit.glider ?? 'tarp'), m = new THREE.Mesh(g, gearMaterial()); m.castShadow = true; this.glider.add(m, new THREE.Mesh(g, inkMaterial())); model.add(this.glider); this.open = 0; }
    if (this.glider) { this.open = under ? Math.min(1, this.open + dt * 5) : 0; this.glider.visible = under; this.glider.scale.set(this.open, 0.6 + 0.4 * this.open, this.open); this.glider.position.y = 2.9 * (1 - this.open) - 0.62; }
    this.gun.position.copy(this.animator.gun.at);
    this.gun.quaternion.copy(this.animator.gun.turn);
    if (this.viewHeld) {
      this.viewHeld.group.visible = this.gun.visible && !!this.viewmodelRoot?.visible;
      this.viewHeld.group.position.copy(this.viewAnimator.gun.at);
      this.viewHeld.group.quaternion.copy(this.viewAnimator.gun.turn);
    }
    this.line.draw(dt, player.grapple, this.salvager.model);
  }
}
