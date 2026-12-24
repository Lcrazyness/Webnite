// Watches a player's movement state and poses its model to match.
import * as THREE from 'three';
import { angleTo, clamp, damp, lerp, smooth } from '../../shared/sim/math.js';
import { FOREGRIP } from './gear.js';
import { Rig } from './rig.js';
import { Springs } from './springs.js';
import * as pose from './poses.js';

const { HIP, HIP_TURN, CHEST, HEAD, FOOT, HAND, ELBOW } = pose;
const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
const v = new THREE.Vector3(), pole = new THREE.Vector3();
const KNEE = new THREE.Vector3(0, 0, 1), ELBOW_BIND = new THREE.Vector3(0, 0, -1);
const euler = (x, y, z) => q.setFromEuler(e.set(x, y, z));
const NAMES = ['L', 'R'], UP = new THREE.Vector3(0, 1, 0), ORIGIN = new THREE.Vector3();
const turnTo = new THREE.Matrix4(), reachFor = new THREE.Vector3(), belt = new THREE.Vector3(), drum = new THREE.Vector3();

export class Animator {
  /** @param {THREE.Object3D} model @param {string} who @param {number} seed Desynchronises idles. */
  constructor(model, who, seed = 0) {
    this.rig = new Rig(model);
    this.who = who;
    this.seed = seed;
    this.time = 0;
    this.phase = 0;
    this.pose = pose.createPose();
    this.layer = pose.createPose();
    this.weights = { idle: 1, stride: 0, slide: 0, air: 0, mantle: 0, swim: 0, swing: 0, down: 0, dive: 0, glide: 0, ride: 0, emote: 0 };
    this.tooled = this.sip = this.steep = this.sweep = 0;
    this.armed = this.kick = this.kickSpeed = this.shots = 0;
    /** Where the gun is, in model space. */
    this.gun = { at: new THREE.Vector3(), turn: new THREE.Quaternion(), grip: new THREE.Vector3() };
    this.stroke = this.go = this.deep = this.climbAngle = this.rope = 0;
    this.hang = { pitch: 0, roll: 0 };
    this.ropeAt = new THREE.Vector3();
    this.crouch = this.aim = this.lean = 0;
    this.squash = this.squashSpeed = 0;
    this.lead = 1;
    this.lastYaw = null;
    this.turnRate = 0;
    this.speed = 0;
    this.velocity = { x: 0, y: 0, z: 0 };
    this.pull = { x: 0, y: 0, z: 0 };
    this.springs = new Springs();
    this.footLift = [0, 0];
    this.footTilt = [0, 0];
    this.hipDrop = 0;
    this.blink = 0;
    this.nextBlink = 1 + seed % 3;
    this.look = { yaw: 0, pitch: 0 };
    this.climbEdge = null;
    this.gripped = 0;
  }

  fired() { this.kickSpeed += 1.1; this.shots++; }

  jumped() { this.lead = this.phase < 0.5 ? -1 : 1; }

  landed(height, hard) { this.squashSpeed += hard ? 9.5 : clamp(1.5 + height * 1.6, 0, 6); }

  /**
   * @param {object} s What the body is doing: state, yaw, lookYaw, pitch, velocity (world), crouched, aiming,
   * climb, diving, rope (hook position or null), gun ({reload: 0..1} or null), position (drawn feet), floorAt(x, y, z) -> {height, slope} | null
   */
  update(dt, s) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    this.#sense(dt, s);
    this.#blend(dt, s);
    this.#feelGround(dt, s);
    this.#apply(s);
    this.#gear(dt);
    this.#face(dt, s);
  }

  #sense(dt, s) {
    const sin = Math.sin(s.yaw), cos = Math.cos(s.yaw), w = s.velocity, was = this.velocity;
    const now = { x: w.x * cos - w.z * sin, y: w.y, z: w.x * sin + w.z * cos };
    const k = damp(12, dt);
    for (const a of ['x', 'y', 'z']) this.pull[a] += (clamp((now[a] - was[a]) / Math.max(dt, 0.004), -40, 40) - this.pull[a]) * k;
    this.velocity = now;
    this.speed = Math.hypot(now.x, now.z);
    const turned = this.lastYaw === null ? 0 : angleTo(this.lastYaw, s.yaw) / Math.max(dt, 0.004);
    this.lastYaw = s.yaw;
    this.turnRate += (clamp(turned, -12, 12) - this.turnRate) * damp(10, dt);

    const moving = s.state === 'ground' && this.speed > 0.25;
    const goal = s.emote ? 'emote' : s.state === 'ground' ? (moving ? 'stride' : 'idle') : s.state;
    const rate = { idle: 11, stride: 14, slide: 16, air: 13, mantle: 18, swim: 9, swing: 14, down: 8, dive: 7, glide: 8, ride: 12, emote: 10 }[goal];
    for (const name in this.weights) this.weights[name] += ((name === goal ? 1 : 0) - this.weights[name]) * damp(rate, dt);
    this.crouch += ((s.crouched && s.state === 'ground' ? 1 : 0) - this.crouch) * damp(13, dt);
    this.aim += ((s.aiming && ['ground', 'air', 'swing', 'slide'].includes(s.state) ? 1 : 0) - this.aim) * damp(14, dt);
    this.lean += (clamp(this.turnRate * this.speed * 0.011, -0.3, 0.3) - this.lean) * damp(9, dt);

    // Quick steps in place while turning on the spot, true strides otherwise.
    const pace = moving ? this.speed / pose.strideLength(this.speed) : Math.abs(this.turnRate) > 1 && s.state === 'ground' ? 1.6 : 0;
    this.phase = (this.phase + pace * dt) % 1;

    this.go += ((clamp(this.speed / 1.6 + (s.diving ? Math.abs(now.y) / 2 : 0), 0, 1)) - this.go) * damp(6, dt);
    this.deep += ((s.diving ? 1 : 0) - this.deep) * damp(6, dt);
    this.climbAngle += (clamp(Math.atan2(now.y, Math.max(this.speed, 0.4)), -1.35, 1.35) - this.climbAngle) * damp(6, dt);
    this.stroke = (this.stroke + dt * lerp(0.75, 0.62, this.deep)) % 1;
    this.rope += ((s.rope ? 1 : 0) - this.rope) * damp(20, dt);
    if (s.rope) {
      const dx = s.rope.x - s.position.x, dy = s.rope.y - s.position.y - 1.3, dz = s.rope.z - s.position.z;
      this.ropeAt.set(dx * cos - dz * sin, dy, dx * sin + dz * cos).normalize();
      const up = Math.max(this.ropeAt.y, 0.35), k = damp(10, dt);
      this.hang.pitch += (clamp(Math.atan2(this.ropeAt.z, up), -0.9, 0.9) - this.hang.pitch) * k;
      this.hang.roll += (clamp(Math.atan2(-this.ropeAt.x, up), -0.8, 0.8) - this.hang.roll) * k;
    }

    const free = !s.emote && !['swim', 'mantle', 'down', 'dive', 'glide', 'ride'].includes(s.state);
    this.tooled += ((s.tool && free ? 1 : 0) - this.tooled) * damp(14, dt);
    if (s.tool) this.tool = s.tool;
    this.sip += ((s.tool?.using ? 1 : 0) - this.sip) * damp(6, dt);
    this.steep += ((s.state === 'dive' ? clamp(-now.y / 30 - 0.7, 0, 1) * 1.6 : 0) - this.steep) * damp(4, dt);
    this.sweep += (clamp(this.turnRate * 0.25, -0.5, 0.5) - this.sweep) * damp(5, dt);
    this.armed += ((s.gun && free ? 1 : 0) - this.armed) * damp(13, dt);

    const h = dt / 2;
    for (let i = 0; i < 2; i++) {
      this.squashSpeed += (-this.squash * 190 - this.squashSpeed * 17) * h;
      this.squash += this.squashSpeed * h;
      this.kickSpeed += (-this.kick * 420 - this.kickSpeed * 30) * h;
      this.kick += this.kickSpeed * h;
    }
  }

  #blend(dt, s) {
    const { layer, weights } = this, out = this.pose;
    const total = Object.values(weights).reduce((a, b) => a + b, 0);
    out.fill(0);
    const add = (name, build) => {
      const w = weights[name] / total;
      if (w < 0.002) return;
      build();
      for (let i = 0; i < out.length; i++) out[i] += layer[i] * w;
    };
    const speed = Math.max(this.speed, 0.001), slow = clamp(speed / 0.6, 0, 1);
    add('idle', () => {
      pose.idle(layer, { time: this.time, who: this.who, offset: this.seed * 7.3 });
      const shuffle = clamp((Math.abs(this.turnRate) - 1) / 3, 0, 1);
      for (const i of [0, 1]) layer[FOOT[i] + 1] += shuffle * 0.07 * Math.max(0, Math.sin((this.phase + i * 0.5) * Math.PI * 2));
      pose.crouch(layer, this.crouch, 0);
    });
    add('stride', () => {
      pose.stride(layer, { phase: this.phase, speed, dirX: (this.velocity.x / speed) * slow, dirZ: (this.velocity.z / speed) * slow });
      pose.crouch(layer, this.crouch, speed);
    });
    add('ride', () => pose.ride(layer, { time: this.time, turn: clamp(this.turnRate * 0.4, -1, 1) }));
    add('slide', () => pose.slide(layer, { time: this.time }));
    add('air', () => pose.air(layer, { rise: s.velocity.y, time: this.time, lead: this.lead }));
    add('down', () => pose.down(layer));
    add('swim', () => pose.swim(layer, { phase: this.stroke, time: this.time + this.seed, go: this.go, deep: this.deep, climb: this.climbAngle }));
    add('swing', () => pose.swing(layer, { ...this.hang, rush: clamp(this.velocity.z / 12, -1, 1), time: this.time }));
    add('dive', () => pose.dive(layer, { time: this.time, steep: clamp(this.steep, 0, 1), lean: this.sweep }));
    add('glide', () => pose.glide(layer, { time: this.time + this.seed, rush: clamp(this.velocity.z / 12, -0.3, 1), lean: this.sweep }));
    if (s.emote) { this.emote = s.emote; this.emoteTime = s.emoteTime ?? this.time; }
    add('emote', () => (pose.EMOTES[this.emote] ?? pose.EMOTES.wave)(layer, this.emoteTime ?? 0));
    if (s.climb) this.climbTime = s.climb.time / s.climb.seconds;
    add('mantle', () => pose.mantle(layer, { t: this.climbTime ?? 1 }));
    pose.aim(out, this.aim * (1 - this.armed) * (1 - this.tooled));
    pose.armed(out, this.armed, this.aim);
    if (this.tool) pose.tool(out, this.tooled, { swing: this.tool.swing, item: this.tool.item, sip: this.sip });

    out[HIP_TURN + 2] -= this.lean;
    out[CHEST + 2] -= this.lean * 0.4;
    out[HEAD + 2] += this.lean * 0.9;
    const c = clamp(this.squash, -0.15, 1);
    out[HIP + 1] -= c * 0.4;
    out[HIP_TURN] += c * 0.4; out[CHEST] += c * 0.3; out[HEAD] -= c * 0.35;
    for (const i of [0, 1]) { out[HAND[i]] += (i ? -1 : 1) * c * 0.2; out[HAND[i] + 1] += c * 0.12; }
  }

  /** Fit feet to stairs and slopes, and drop the hips so the lower foot still reaches. */
  #feelGround(dt, s) {
    const grounded = s.state === 'ground', sin = Math.sin(s.yaw), cos = Math.cos(s.yaw), p = this.pose;
    let lowest = 0;
    for (const i of [0, 1]) {
      let lift = 0, tilt = 0;
      if (grounded) {
        const x = p[FOOT[i]], z = p[FOOT[i] + 2];
        const floor = s.floorAt(s.position.x + x * cos + z * sin, s.position.y, s.position.z - x * sin + z * cos);
        if (floor) { lift = clamp(floor.height - s.position.y, -0.35, 0.42); tilt = Math.atan2(floor.normal.x * sin + floor.normal.z * cos, floor.normal.y); }
      }
      this.footLift[i] += (lift - this.footLift[i]) * damp(22, dt);
      this.footTilt[i] += (clamp(tilt, -0.8, 0.8) - this.footTilt[i]) * damp(16, dt);
      lowest = Math.min(lowest, this.footLift[i]);
    }
    this.hipDrop += (lowest - this.hipDrop) * damp(14, dt);
  }

  #apply(s) {
    const { rig, pose: p } = this;
    rig.turn('root', euler(0, 0, 0));
    rig.shift('hips', v.set(p[HIP], p[HIP + 1] + this.hipDrop, p[HIP + 2]));
    rig.joints.hips.turn.copy(euler(p[HIP_TURN], p[HIP_TURN + 1], p[HIP_TURN + 2]));
    this.#turnHips();

    // The upper body follows the camera's pitch when aiming; the head always glances that way.
    const twist = this.aim * angleTo(s.yaw, s.lookYaw), tip = this.aim * -s.pitch;
    for (const bone of ['spine', 'chest', 'upperChest']) {
      rig.turn(bone, euler((p[CHEST] + tip) / 3, (p[CHEST + 1] + twist) / 3, p[CHEST + 2] / 3));
    }
    const free = 1 - this.aim, side = angleTo(s.yaw, s.lookYaw);
    const lookTo = Math.abs(side) < 2.1 && s.state !== 'mantle' ? clamp(side, -1.05, 1.05) * free : 0;
    this.look.yaw += (lookTo - this.look.yaw) * 0.12;
    this.look.pitch += (clamp(-s.pitch, -0.5, 0.5) * 0.6 * free - this.look.pitch) * 0.12;
    const nod = p[HEAD] + this.look.pitch, shake = p[HEAD + 1] + this.look.yaw;
    rig.turn('neck', euler(nod * 0.4, shake * 0.4, p[HEAD + 2] * 0.4));
    rig.turn('head', euler(nod * 0.6, shake * 0.6, p[HEAD + 2] * 0.6));

    this.gripped = lerp(this.gripped, s.climb && this.climbTime < 0.72 ? 1 : 0, 0.3);
    if (s.climb) this.climbEdge = s.climb.edge;
    // The right hand places the gun; the left hand then reaches for it.
    for (const i of [1, 0]) { this.#arm(i, s, tip, twist); this.#leg(i); }
  }

  #turnHips() {
    const j = this.rig.joints.hips;
    j.bone.quaternion.multiplyQuaternions(j.parentInv, j.turn).multiply(j.bindQ);
  }

  #arm(i, s, tip, twist) {
    const { rig, pose: p } = this, n = NAMES[i], side = i ? -1 : 1, h = HAND[i];
    const raise = clamp((p[h + 1] + 0.2) * 0.7, 0, 0.35);
    rig.turn('clavicle' + n, euler(0, 0, side * raise));
    const chest = rig.joints.upperChest.turn, shoulder = rig.joints['upperArm' + n];
    v.copy(shoulder.offset).applyQuaternion(shoulder.parent.turn).add(shoulder.parent.at);
    const from = v.clone();
    v.set(p[h], p[h + 1], p[h + 2]).applyQuaternion(chest).add(from);
    if (this.gripped > 0.01 && this.climbEdge) {
      const g = this.climbEdge, sin = Math.sin(s.yaw), cos = Math.cos(s.yaw), dx = g.x - s.position.x, dz = g.z - s.position.z;
      const x = dx * cos - dz * sin + side * 0.21, z = dx * sin + dz * cos + 0.05, y = g.y - s.position.y + 0.035;
      v.lerp(from.set(x, y, z), smooth(this.gripped));
    }
    if (!i && this.armed > 0.01) v.lerp(this.#frontHand(s), this.armed);
    // The left arm points along the rope while it is out.
    if (!i && this.rope > 0.01) v.lerp(from.addScaledVector(this.ropeAt, 0.56), this.rope);
    pole.set(p[ELBOW[i]], p[ELBOW[i] + 1], p[ELBOW[i] + 2]).applyQuaternion(chest).normalize();
    rig.reach('upperArm' + n, 'foreArm' + n, 'hand' + n, v, pole, ELBOW_BIND);
    rig.turn('hand' + n, euler(-0.15 - this.gripped * 0.9, 0, 0));
    if (i) this.#placeGun(chest, tip, twist);
    const curl = -side * lerp(lerp(p[h + 3], 0.35, this.gripped), 1, i ? 0 : this.rope);
    for (const f of ['index', 'fingers']) {
      rig.turn(f + '1' + n, euler(0, 0, curl * 1.25 * (f === 'index' ? 0.85 : 1)));
      rig.turn(f + '2' + n, euler(0, 0, curl * 1.35));
    }
    // The thumb folds across the palm, turning about the line of the arm.
    const fold = Math.abs(curl) * side;
    pole.set(side * 0.643, -0.766, 0);
    rig.turn('thumb1' + n, q.setFromAxisAngle(pole, fold * 0.9));
    rig.turn('thumb2' + n, q.setFromAxisAngle(pole, fold * 1.0));
  }

  /** Hold the gun level along the aim, or slung low across the body. */
  #placeGun(chest, tip, twist) {
    const { gun, rig } = this, k = smooth(this.aim);
    const aimed = v.set(0, 0, 1).applyQuaternion(euler(tip / Math.max(this.aim, 0.05), twist / Math.max(this.aim, 0.05), 0)).clone();
    const slung = v.set(0.62, 0.42, 0.66).normalize().applyQuaternion(chest).clone();
    if (this.tooled > 0.5) {
      // Along the forearm's swing: over the shoulder, then down in front.
      const t = this.tool, w = t.swing, a = t.item ? 1.35 + this.sip * 0.5 : w > 0.5 ? lerp(1.0, 2.5, smooth((1 - w) * 3)) : w > 0 ? lerp(-0.45, 2.3, smooth(clamp((w - 0.25) * 4, 0, 1))) + (w < 0.25 ? (1 - w * 4) * 1.45 : 0) : 1.0;
      aimed.set(0, Math.sin(a), Math.cos(a)).applyQuaternion(chest).normalize();
      slung.set(1, 0, 0).applyQuaternion(chest).normalize();
      gun.at.copy(rig.joints.handR.at).addScaledVector(aimed, t.item ? 0.02 : 0.04).addScaledVector(slung, 0.012);
      if (t.item) { aimed.set(0, 0, 1).applyQuaternion(chest); gun.at.y += 0.02; gun.at.addScaledVector(aimed, 0.05); }
      gun.turn.setFromRotationMatrix(turnTo.makeBasis(slung, reachFor.crossVectors(aimed, slung), aimed));
    } else if (this.armed > 0.5) {
      aimed.lerp(slung, 1 - k).normalize();
      aimed.y += this.kick * 0.9 * k;
      gun.at.copy(rig.joints.handR.at).addScaledVector(aimed, 0.05 - this.kick * 0.35);
      gun.at.y += 0.02;
      gun.turn.setFromRotationMatrix(turnTo.lookAt(aimed.normalize(), ORIGIN, UP));
    } else {
      // Slung across the back while both hands are busy.
      gun.at.set(0.1, -0.12, -0.2).applyQuaternion(chest).add(rig.joints.upperChest.at);
      slung.set(-0.55, 0.83, 0).applyQuaternion(chest);
      gun.turn.setFromRotationMatrix(turnTo.lookAt(slung, ORIGIN, aimed.set(0, 0, -1).applyQuaternion(chest)));
    }
    gun.grip.set(0, 0.005, FOREGRIP).applyQuaternion(gun.turn).add(gun.at);
  }

  /** Left hand: on the front grip, or fetching a fresh drum during a reload. */
  #frontHand(s) {
    const { gun, rig } = this, hand = reachFor.copy(gun.grip), t = s.gun?.reload ?? 1;
    if (t < 1) {
      belt.set(0.02, 0.02, 0.14).add(rig.joints.hips.at);
      drum.set(0.02, -0.04, 0.09).applyQuaternion(gun.turn).add(gun.at);
      if (t < 0.2) hand.lerp(drum, smooth(t / 0.2));
      else if (t < 0.45) hand.copy(drum).lerp(belt, smooth((t - 0.2) / 0.2));
      else if (t < 0.75) hand.copy(belt).lerp(drum, smooth((t - 0.5) / 0.2));
      else hand.copy(drum).lerp(gun.grip, smooth((t - 0.8) / 0.2));
    }
    return hand;
  }

  #leg(i) {
    const { rig, pose: p } = this, n = NAMES[i], side = i ? -1 : 1, f = FOOT[i];
    const ankle = rig.joints['foot' + n].bindP.y;
    v.set(p[f], p[f + 1] + ankle + this.footLift[i], p[f + 2]);
    euler(p[HIP_TURN] * clamp(this.weights.swim + this.weights.swing + this.weights.dive + this.weights.glide, 0, 1), p[HIP_TURN + 1] + side * 0.12, 0);
    pole.copy(KNEE).applyQuaternion(q);
    rig.reach('thigh' + n, 'shin' + n, 'foot' + n, v, pole, KNEE);
    const pitch = p[f + 3];
    rig.face('foot' + n, euler(pitch + this.footTilt[i], side * 0.12, 0));
    // Toes stay flat while the heel peels off the ground.
    rig.turn('toe' + n, euler(-clamp(pitch, 0, 0.7) * clamp(1 - (p[f + 1] - 0.1) * 9, 0, 1), 0, 0));
  }

  #gear(dt) {
    const { rig, springs, pose: p } = this;
    springs.step(dt, this.velocity, this.pull, p[HIP_TURN], this.time);
    for (const part of springs.parts) {
      let { x } = part;
      if (part.name.startsWith('coat')) {
        // Tails are pushed aside by the thighs, never through them.
        const n = part.name.at(-1), a = rig.joints['thigh' + n].at, b = rig.joints['shin' + n].at;
        const swing = -Math.atan2(b.z - a.z, Math.max(a.y - b.y, 0.05)) - p[HIP_TURN];
        x = part.name.startsWith('coatFront') ? Math.min(x, swing + 0.06) : Math.max(x, swing - 0.04);
      }
      rig.turn(part.name, euler(x, 0, part.z));
    }
  }

  #face(dt, s) {
    this.nextBlink -= dt;
    if (this.nextBlink < 0) { this.blink = 1; this.nextBlink = 1.6 + ((this.time * 7.13 + this.seed) % 1) * 3.6; }
    this.blink = Math.max(0, this.blink - dt * 7);
    const strain = clamp(this.weights.mantle + this.squash * 1.2 + this.weights.slide * 0.5, 0, 1);
    const shut = clamp(Math.sin(this.blink * Math.PI) + strain * 0.25, 0, 1) * 1.02;
    for (const i of [0, 1]) {
      this.rig.turn('lid' + NAMES[i], euler(shut, 0, 0));
      this.rig.turn('brow' + NAMES[i], euler(strain * 0.1, 0, (i ? 1 : -1) * (-strain * 0.3)));
    }
    this.rig.turn('hat', euler(0, 0, 0));
  }
}
