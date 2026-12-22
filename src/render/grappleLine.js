// The wrist launcher, rope and hook.
import * as THREE from 'three';
import { toonMaterial } from './toon.js';

const UP = new THREE.Vector3(0, 1, 0);
const shared = {};

function paint(geometry, colour) {
  const c = new THREE.Color(colour), n = geometry.attributes.position.count, tint = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i += 3) c.toArray(tint, i);
  return geometry.setAttribute('color', new THREE.BufferAttribute(tint, 3));
}

function parts() {
  if (shared.toon) return shared;
  shared.toon = toonMaterial();
  shared.drum = paint(new THREE.CylinderGeometry(0.032, 0.032, 0.075, 12).rotateZ(Math.PI / 2), '#C08A2E');
  shared.barrel = paint(new THREE.CylinderGeometry(0.015, 0.019, 0.15, 8), '#3A4246');
  shared.rope = paint(new THREE.CylinderGeometry(0.017, 0.017, 1, 5, 1, true).translate(0, 0.5, 0), '#5B4630');
  shared.shank = paint(new THREE.CylinderGeometry(0.02, 0.028, 0.24, 6).translate(0, -0.1, 0), '#3A4246');
  shared.claw = paint(new THREE.TorusGeometry(0.075, 0.017, 5, 8, Math.PI * 0.8), '#C08A2E');
  return shared;
}

export class GrappleLine {
  constructor() {
    const s = parts();
    this.group = new THREE.Group();
    this.rope = new THREE.Mesh(s.rope, s.toon);
    this.hook = new THREE.Group();
    this.hook.add(new THREE.Mesh(s.shank, s.toon));
    for (let i = 0; i < 3; i++) {
      const claw = new THREE.Mesh(s.claw, s.toon), arm = new THREE.Group();
      claw.position.set(0.075, -0.02, 0);
      arm.add(claw);
      arm.rotation.y = (i * Math.PI * 2) / 3;
      this.hook.add(arm);
    }
    this.group.add(this.rope, this.hook);
    this.group.visible = false;
    this.tip = new THREE.Vector3();
    this.hand = new THREE.Vector3();
    this.along = new THREE.Vector3();
    this.out = 0;
  }

  /** Strap the launcher to a fresh model's right forearm. The model must still be in its bind pose. */
  wear(model) {
    const s = parts(), launcher = new THREE.Group();
    const elbow = model.getObjectByName('foreArmR').getWorldPosition(new THREE.Vector3()), wrist = model.getObjectByName('handR').getWorldPosition(new THREE.Vector3());
    const drum = new THREE.Mesh(s.drum, s.toon), barrel = new THREE.Mesh(s.barrel, s.toon);
    drum.position.set(0, -0.06, 0); barrel.position.set(0, 0.03, 0.012);
    drum.castShadow = true;
    launcher.add(drum, barrel);
    launcher.quaternion.setFromUnitVectors(UP, this.along.subVectors(wrist, elbow).normalize());
    launcher.position.copy(elbow).lerp(wrist, 0.68).add(new THREE.Vector3(0, 0.005, 0.052).applyQuaternion(launcher.quaternion));
    model.add(launcher);
    model.updateMatrixWorld(true);
    model.getObjectByName('foreArmR').attach(launcher);
    this.wrist = model.getObjectByName('handR');
  }

  draw(dt, grapple) {
    const busy = grapple.phase !== 'idle';
    this.out = busy ? 1 : Math.max(0, this.out - dt * 6); // Reeled back in after letting go.
    this.group.visible = this.out > 0;
    if (!this.group.visible) return;
    if (busy) this.tip.copy(grapple.hook);
    this.wrist.updateWorldMatrix(true, false);
    this.hand.setFromMatrixPosition(this.wrist.matrixWorld);
    this.hook.position.lerpVectors(this.hand, this.tip, this.out);
    this.along.subVectors(this.hook.position, this.hand);
    const length = Math.max(this.along.length(), 0.01);
    this.rope.quaternion.setFromUnitVectors(UP, this.along.divideScalar(length));
    this.rope.position.copy(this.hand);
    this.rope.scale.set(1, length, 1);
    this.hook.quaternion.copy(this.rope.quaternion);
  }
}
