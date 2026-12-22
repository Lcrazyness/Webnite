// Poses a skeleton with rotations given in model space (+Y up, +Z forward, +X the
// character's left), so animation code never deals with per-bone axes.
import * as THREE from 'three';

const q = new THREE.Quaternion();
const m = new THREE.Matrix4();
const v = new THREE.Vector3();
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
const mid = new THREE.Vector3(), dir = new THREE.Vector3(), bend = new THREE.Vector3();

/** Rotation whose Y axis follows `along` and whose Z axis leans toward `pole`. */
function basis(along, pole, out) {
  Y.copy(along).normalize();
  X.crossVectors(Y, pole).normalize();
  Z.crossVectors(X, Y);
  return out.setFromRotationMatrix(m.makeBasis(X, Y, Z));
}

export class Rig {
  /** @param {THREE.Object3D} model Loaded model, still in its bind pose. */
  constructor(model) {
    model.updateMatrixWorld(true);
    const inverse = new THREE.Matrix4().copy(model.matrixWorld).invert();
    this.joints = {};
    model.traverse((bone) => {
      if (!bone.isBone) return;
      const parent = bone.parent?.isBone ? this.joints[bone.parent.name] : null;
      const world = new THREE.Matrix4().multiplyMatrices(inverse, bone.matrixWorld);
      const bindQ = new THREE.Quaternion(), bindP = new THREE.Vector3();
      world.decompose(bindP, bindQ, v);
      this.joints[bone.name] = {
        bone, parent, bindP, bindQ,
        parentInv: new THREE.Quaternion().setFromRotationMatrix(m.multiplyMatrices(inverse, bone.parent.matrixWorld)).invert(),
        offset: parent ? bindP.clone().sub(parent.bindP) : bindP.clone(),
        turn: new THREE.Quaternion(), at: bindP.clone(), bindLocalP: bone.position.clone(),
      };
    });
  }

  /** Turn a bone by `turn` relative to its parent. Parents must be set first. */
  turn(name, turn) {
    const j = this.joints[name];
    if (j.parent) {
      j.turn.multiplyQuaternions(j.parent.turn, turn);
      j.at.copy(j.offset).applyQuaternion(j.parent.turn).add(j.parent.at);
    } else j.turn.copy(turn);
    j.bone.quaternion.multiplyQuaternions(j.parentInv, turn).multiply(j.bindQ);
  }

  /** Give a bone an absolute model-space rotation. */
  face(name, turn) {
    const j = this.joints[name];
    q.copy(j.parent.turn).invert().multiply(turn);
    this.turn(name, q);
  }

  /** Move the hips by a model-space offset. */
  shift(name, offset) {
    const j = this.joints[name];
    j.at.copy(j.bindP).add(offset);
    v.copy(offset).applyQuaternion(j.parentInv);
    j.bone.position.copy(j.bindLocalP).add(v);
  }

  /** Bend a two-bone limb so its end reaches `target`, with the middle joint toward `pole`. */
  reach(upper, lower, end, target, pole, bindPole) {
    const a = this.joints[upper], b = this.joints[lower], c = this.joints[end];
    a.at.copy(a.offset).applyQuaternion(a.parent.turn).add(a.parent.at);
    const l1 = b.offset.length(), l2 = c.offset.length();
    dir.subVectors(target, a.at);
    const d = THREE.MathUtils.clamp(dir.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.995);
    dir.normalize();
    bend.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    mid.copy(dir).multiplyScalar(along).addScaledVector(bend, Math.sqrt(Math.max(l1 * l1 - along * along, 0)));
    this.#swing(upper, mid, bend, b.offset, bindPole);
    mid.multiplyScalar(-1).addScaledVector(dir, d);
    this.#swing(lower, mid, bend, c.offset, bindPole);
  }

  #swing(name, along, pole, bindAlong, bindPole) {
    const now = this._now ??= new THREE.Quaternion(), bind = this._bind ??= new THREE.Quaternion();
    basis(along, pole, now);
    basis(bindAlong, bindPole, bind);
    this.face(name, now.multiply(bind.invert()));
  }
}
