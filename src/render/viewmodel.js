// First person: your own arms and whatever they hold, fixed to the eye and drawn over the world with a lens of their own,
// so a gun never pokes into a wall and never stretches when the field of view changes.
// Eye space here is +X left, +Y up, +Z ahead, in metres.
import * as THREE from 'three';
import { angleTo, clamp, damp, lerp, smooth } from '../../shared/sim/math.js';
import { muzzleOf, shapeOf } from './gear.js';
import { Rig } from './rig.js';
import { createArms } from './salvager.js';
import { outlineMaterial, toonMaterial } from './toon.js';

const LENS = 56, TAN = Math.tan((LENS * Math.PI) / 360), TAU = Math.PI * 2, NAMES = ['L', 'R'];
const V = (x, y, z) => new THREE.Vector3(x, y, z), HOME = new THREE.Quaternion(), ABOUT = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI);
const q = new THREE.Quaternion(), turn = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = V(0, 0, 0), pole = V(0, 0, 0), BEND = V(0, 0, -1);
const euler = (x, y, z) => q.setFromEuler(e.set(x, y, z));
const RESTING = { at: V(-0.1, -0.7, 0.2), turn: [0, 0, 0] };

/** How each gun sits: hip position, and where the left hand holds it, in the gun's own space. Short guns are held in both hands. */
const GRIPS = {
  usual: { hip: [-0.135, -0.175, 0.43], left: [0.03, -0.055, 0.2] },
  pistol: { hip: [-0.11, -0.145, 0.48], left: [0.045, -0.075, -0.035], sight: 0.4 }, magnum: { hip: [-0.11, -0.145, 0.48], left: [0.045, -0.075, -0.035], sight: 0.4 },
  rocket: { hip: [-0.2, -0.17, 0.42], left: [0.04, -0.07, 0.2] },
};
/** Empty hands, by what the body is doing: left hand (mirrored for the right), fist, and which way the elbow points. */
const HANDS = {
  mantle: (t) => [[0.2, lerp(0.05, -0.3, t.climb), 0.44], 0.35],
  swim: (t) => { const a = (t.time * 0.8) % 1, out = smooth(clamp((a - 0.35) * 2.2, 0, 1)) * (1 - smooth(clamp((a - 0.85) * 6.6, 0, 1))); return [[lerp(0.07, 0.42, out), lerp(-0.1, -0.24, out), lerp(0.52, 0.26, out)], 0.08]; },
  glide: (t) => [[0.27 + Math.sin(t.time * 1.3) * 0.006, 0.19 + Math.sin(t.time * 2.1) * 0.006, 0.42], 1],
  dive: (t) => [[0.36 + Math.sin(t.time * 17) * 0.004, -0.13 + Math.sin(t.time * 13) * 0.007, 0.46], 0.1],
};

export class Viewmodel {
  constructor(who, style = null) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(LENS, 1, 0.02, 12);
    this.fill = new THREE.HemisphereLight(); this.sun = new THREE.DirectionalLight();
    this.root = new THREE.Group();
    this.scene.add(this.fill, this.sun, this.sun.target, this.root);
    this.arms = createArms(who, style);
    this.rig = new Rig(this.arms.model);
    const solid = toonMaterial(), ink = outlineMaterial({ width: 0.0021 });
    this.held = new THREE.Group(); this.solid = new THREE.Mesh(undefined, solid); this.line = new THREE.Mesh(undefined, ink);
    for (const m of [this.solid, this.line]) m.frustumCulled = false;
    this.held.add(this.solid, this.line);
    this.root.add(this.arms.model, this.held);
    this.at = RESTING.at.clone(); this.turn = new THREE.Quaternion();
    this.hands = [V(0.2, -0.7, 0.1), V(-0.2, -0.7, 0.1)]; this.curl = [0.6, 0.6];
    this.time = 0; this.key = ''; this.out = 1; this.shots = 0;
    this.kick = this.kickSpeed = this.swayX = this.swayY = this.run = this.lift = this.move = 0;
    this.yaw = this.pitch = null;
    this.muzzle = V(0, 0, 0); this.ready = false;
  }

  dispose() { this.arms.dispose(); this.solid.material.dispose(); this.line.material.dispose(); }

  /**
   * @param {import('../game/actor.js').Actor} actor
   * @param {{camera: THREE.PerspectiveCamera, yaw: number, pitch: number, aim: number, shake: number}} eye
   */
  update(dt, actor, eye) {
    const { player, animator, held } = actor, { weapon, state } = player, gun = weapon?.item, item = player.inventory?.held;
    this.time += dt;
    const free = !['swim', 'mantle', 'down', 'dive', 'glide', 'ride'].includes(state), shown = !!weapon && free && !player.emote;
    const key = shown ? held.key : '';
    if (key !== this.key) { this.key = key; if (key) { this.solid.geometry = this.line.geometry = held.solid.geometry; this.out = 1; this.top = null; } }
    this.held.visible = !!key;
    this.solid.rotation.y = this.line.rotation.y = held.kind === 'heal' ? Math.PI : 0; // Labels face you.
    this.out = Math.max(0, this.out - dt * 3.4);

    // The hands trail behind quick looks, bob with the steps and jump at every shot.
    if (this.yaw === null) { this.yaw = eye.yaw; this.pitch = eye.pitch; }
    const h = Math.max(dt, 0.004);
    this.swayX += (clamp(angleTo(this.yaw, eye.yaw) / h, -7, 7) * 0.011 - this.swayX) * damp(11, dt);
    this.swayY += (clamp((eye.pitch - this.pitch) / h, -7, 7) * 0.010 - this.swayY) * damp(11, dt);
    this.yaw = eye.yaw; this.pitch = eye.pitch;
    const power = clamp((weapon?.spec?.kick?.[0] ?? 0.4) * 0.8 + 0.6, 0.7, 2.6);
    if (animator.shots !== this.shots) { if (animator.shots > this.shots) this.kickSpeed += 15 * power; this.shots = animator.shots; }
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) { const s = Math.min(left, 1 / 120); this.kickSpeed += (-this.kick * 420 - this.kickSpeed * 30) * s; this.kick += this.kickSpeed * s; }
    const pace = player.flatSpeed ?? 0, ground = state === 'ground', aim = shown && gun ? smooth(clamp(eye.aim, 0, 1)) : 0;
    this.move += ((ground ? clamp(pace / 5.5, 0, 1.2) : 0) - this.move) * damp(9, dt);
    this.run += ((ground && pace > 6 && !player.aiming && !(weapon?.hot > 0) && !player.crouched ? 1 : 0) - this.run) * damp(10, dt);
    this.lift += (clamp(state === 'air' ? -player.velocity.y * 0.006 : 0, -0.05, 0.06) - this.lift) * damp(9, dt);
    const calm = lerp(1, 0.12, aim), step = animator.phase * TAU, shake = 0.35 + 0.65 * eye.shake;
    const bobX = Math.sin(step) * 0.013 * this.move * calm * shake, bobY = -Math.abs(Math.cos(step)) * 0.016 * this.move * calm * shake + Math.sin(this.time * 1.6) * 0.0022 * calm;

    // Where the held thing wants to be.
    const at = v, k = smooth(1 - this.out);
    let tilt = [0, 0, 0], quick = 20;
    const reload = gun ? weapon.reloaded ?? 1 : 1, busy = reload < 1 ? smooth(clamp(reload * 7, 0, 1)) * smooth(clamp((1 - reload) * 7, 0, 1)) : 0;
    const grip = GRIPS[held.name] ?? GRIPS.usual;
    if (!key) at.copy(RESTING.at);
    else if (gun) {
      this.top ??= (this.solid.geometry.boundingBox ?? (this.solid.geometry.computeBoundingBox(), this.solid.geometry.boundingBox)).max.y;
      at.set(...grip.hip).lerp(pole.set(0, -this.top - 0.014, grip.sight ?? 0.36), aim);
      const r = this.run * (1 - busy), low = 1 - aim;
      at.x += (0.02 * r + 0.02 * busy) * low; at.y -= (0.045 * r + 0.015 * busy) * low + 0.03 * busy;
      tilt = [lerp(-0.035, 0, aim) + 0.3 * r - 0.2 * busy, lerp(0.045, 0, aim) + 0.62 * r + 0.3 * busy, lerp(0.05, 0, aim) - 0.18 * r - 0.42 * busy];
    } else if (held.kind === 'heal' || item?.kind === 'heal') {
      const sip = player.using ? smooth(clamp(this.sip = Math.min(1, (this.sip ?? 0) + dt * 3), 0, 1)) : (this.sip = 0);
      at.set(lerp(-0.19, -0.05, sip), lerp(-0.25, -0.19, sip) + Math.sin(this.time * 9) * 0.004 * sip, lerp(0.6, 0.48, sip));
      tilt = [-0.55 * sip, 0.25, 0.12];
    } else {
      // The pickaxe: over the shoulder, then down through the middle of the view.
      const w = player.swing ?? 0, back = w > 0.5 ? clamp(smooth((1 - w) * 4) * smooth((w - 0.5) * 4) + smooth((1 - w) * 3) * 0.2, 0, 1) : 0, hit = w > 0 && w <= 0.62 ? Math.sin(Math.PI * clamp((0.62 - w) / 0.62, 0, 1)) : 0;
      const mix = (a, b, c) => lerp(lerp(a, b, back), c, hit);
      at.set(mix(-0.21, -0.24, -0.06), mix(-0.29, -0.02, -0.2), mix(0.48, 0.34, 0.5));
      at.x += 0.03 * this.run; at.y -= 0.03 * this.run;
      tilt = [mix(-0.88, -1.75, 0.3), mix(-0.1, 0.0, 0.5), mix(0.25, 0.0, 0.35)]; quick = w > 0 ? 34 : 16;
    }
    if (dt > 0) { this.at.lerp(at, damp(quick, dt)); this.turn.slerp(euler(...tilt), damp(quick, dt)); }

    const kick = this.kick, drop = clamp(animator.squash, -0.1, 0.6) * 0.1;
    this.held.position.copy(this.at);
    this.held.position.x += bobX - this.swayX * calm; this.held.position.y += bobY - this.swayY * calm - drop + this.lift * calm - (1 - k) * 0.26; this.held.position.z -= kick * 0.085;
    this.held.quaternion.copy(euler(-kick * lerp(0.17, 0.05, aim) + (1 - k) * 0.7 - this.swayY * 0.9 * calm, this.swayX * 1.1 * calm, -this.swayX * 1.4 * calm)).multiply(this.turn);

    this.#arms(dt, { player, animator, gun: key && gun, tool: key && !gun, grip, reload, state, bobX, bobY, heal: held.kind === 'heal' });
    this.ready = true;
    this.#place(eye.camera, held);
  }

  #arms(dt, s) {
    const { rig, held } = this, along = (x, y, z, out) => out.set(x, y, z).applyQuaternion(held.quaternion).add(held.position);
    // The shoulders hang out of sight below the eye, with the left one turned toward the front hand.
    rig.turn('root', HOME); rig.shift('hips', v.set(0, -1.66, s.gun ? 0.2 : s.tool ? 0.12 : 0.06)); rig.joints.hips.turn.copy(HOME);
    rig.joints.hips.bone.quaternion.multiplyQuaternions(rig.joints.hips.parentInv, HOME).multiply(rig.joints.hips.bindQ);
    rig.turn('spine', HOME); rig.turn('chest', HOME); rig.turn('upperChest', euler(0, s.gun ? -0.42 : 0, 0));
    const pose = !s.gun && !s.tool ? HANDS[s.state]?.({ time: this.time, climb: s.player.climb ? s.player.climb.time / s.player.climb.seconds : 1 }) : null, rope = s.animator.rope;
    for (const i of [1, 0]) {
      const n = NAMES[i], side = i ? -1 : 1, want = pole; let fist = 0.6, stick = false;
      if (s.gun) {
        stick = true; fist = i ? 1 : 0.82;
        if (i) along(-0.006, -0.05, -0.062, want);
        else {
          const [x, y, z] = s.grip.left, t = s.reload; along(x, y, z, want);
          if (t < 1) { // Drop the empty magazine, fetch a new one from the belt, and push it home.
            const drum = along(0.03, -0.13, 0.08, this.muzzle).clone(), belt = V(0.16, -0.46, 0.2);
            if (t < 0.18) want.lerp(drum, smooth(t / 0.18)); else if (t < 0.42) want.copy(drum).lerp(belt, smooth((t - 0.18) / 0.2)); else if (t < 0.74) want.copy(belt).lerp(drum, smooth((t - 0.48) / 0.22)); else want.copy(drum).lerp(along(x, y, z, this.muzzle), smooth((t - 0.8) / 0.18));
          }
        }
      } else if (s.tool && i) { stick = true; fist = s.heal ? 0.7 : 1; if (s.heal) along(-0.02, -0.02, -0.075, want); else along(-0.01, -0.045, 0.0, want); }
      else if (pose) { want.set(side * pose[0][0], pose[0][1], pose[0][2]); fist = pose[1]; }
      else want.set(side * 0.24, -0.62, 0.16);
      const hand = this.hands[i];
      if (stick) hand.copy(want); else hand.lerp(want, damp(14, dt));
      if (!i && rope > 0.01) { const r = s.player.grapple.hook, f = this.toHook; if (r && f) hand.lerp(pole.copy(f).multiplyScalar(0.5).add(v.set(0.1, -0.12, 0.05)), rope); fist = lerp(fist, 1, rope); }
      this.curl[i] += (fist - this.curl[i]) * damp(18, dt);

      rig.turn('clavicle' + n, HOME);
      if (s.gun) pole.set(i ? -0.7 : 0.75, -1, i ? -0.25 : -0.1); else if (s.tool) pole.set(side * 0.7, -1, -0.3); else pole.set(side, s.state === 'glide' ? -0.3 : -0.8, -0.2);
      rig.reach('upperArm' + n, 'foreArm' + n, 'hand' + n, v.copy(hand), pole.normalize(), BEND);
      if (stick && !(s.gun && !i && s.reload < 1)) this.#hold(n, i, s); else rig.turn('hand' + n, euler(-0.15, 0, 0));
      const c = -side * this.curl[i];
      for (const f of ['index', 'fingers']) { rig.turn(f + '1' + n, euler(0, 0, c * 1.25 * (f === 'index' && i && s.gun ? 0.7 : 1))); rig.turn(f + '2' + n, euler(0, 0, c * 1.35)); }
      pole.set(side * 0.643, -0.766, 0);
      rig.turn('thumb1' + n, q.setFromAxisAngle(pole, Math.abs(c) * side * 0.8)); rig.turn('thumb2' + n, q.setFromAxisAngle(pole, Math.abs(c) * side * 0.9));
    }
  }

  /** Close the hand round the grip: fingers across it, palm against it. */
  #hold(n, i, s) {
    const side = i ? -1 : 1, bind = ARM[i], palm = PALM[i], m = this.basis ??= new THREE.Matrix4(), w = this.basis2 ??= new THREE.Matrix4();
    // Fingers point along `out` and the palm faces `face`, both in the held thing's space.
    const [out, face] = s.gun ? (i ? [OUT.trigger, FACE.trigger] : [OUT.front, FACE.front]) : s.heal ? [OUT.item, FACE.item] : [OUT.handle, FACE.handle];
    const z = v.copy(out).normalize().clone(), x = face.clone().addScaledVector(z, -face.dot(z)).normalize(), y = V(0, 0, 0).crossVectors(z, x); m.makeBasis(x, y, z);
    const bz = bind.clone(), bx = palm.clone().addScaledVector(bz, -palm.dot(bz)).normalize(), by = V(0, 0, 0).crossVectors(bz, bx); w.makeBasis(bx, by, bz).transpose();
    turn.setFromRotationMatrix(m.multiply(w)).premultiply(this.held.quaternion);
    this.rig.face('hand' + n, turn); void side;
  }

  /** Follow the real camera, borrow the world's light, and work out where the barrel ends out there. */
  #place(camera, held) {
    this.camera.quaternion.copy(camera.quaternion); if (this.camera.aspect !== camera.aspect) { this.camera.aspect = camera.aspect; this.camera.updateProjectionMatrix(); }
    this.root.quaternion.copy(camera.quaternion).multiply(ABOUT);
    const wide = Math.tan((camera.fov * Math.PI) / 360) / TAN;
    this.muzzle.set(0, 0.066, muzzleOf(held.name)).applyQuaternion(this.held.quaternion).add(this.held.position);
    this.muzzle.set(-this.muzzle.x * wide, this.muzzle.y * wide, -this.muzzle.z).applyQuaternion(camera.quaternion).add(camera.position);
  }

  /** Direction from the eye to the grapple hook, in eye space. */
  point(camera, hook) { this.toHook = hook ? (this.toHook ?? V(0, 0, 0)).set(hook.x, hook.y, hook.z).sub(camera.position).normalize().applyQuaternion(turn.copy(camera.quaternion).multiply(ABOUT).invert()) : null; }

  light(fill, sun) {
    this.fill.color.copy(fill.color); this.fill.groundColor.copy(fill.groundColor); this.fill.intensity = fill.intensity;
    this.sun.color.copy(sun.color); this.sun.intensity = sun.intensity; this.sun.position.copy(sun.position).sub(sun.target.position).normalize();
  }
}

// Bind pose of the hands: the arms hang 50 degrees out, palms toward the thighs.
const A = (50 * Math.PI) / 180;
const ARM = [V(Math.cos(A), -Math.sin(A), 0), V(-Math.cos(A), -Math.sin(A), 0)], PALM = [V(-0.643, -0.766, 0), V(0.643, -0.766, 0)];
const OUT = { trigger: V(0.12, -0.1, 1), front: V(-0.75, 0.35, 0.75), handle: V(0.75, 0.55, 0.35), item: V(0.5, 0.1, 0.9) };
const FACE = { trigger: V(1, 0.05, 0), front: V(-0.35, 0.95, 0), handle: V(0.1, 0.4, -1), item: V(1, 0, -0.4) };
