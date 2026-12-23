// Third-person camera: over the shoulder, never inside walls.
import * as THREE from 'three';
import config from '../../config/camera.json' with { type: 'json' };
import { clamp, damp, lerp } from '../../shared/sim/math.js';
import { RAPIER } from '../../shared/world/physics.js';

const FLAT = { x: 0, y: 0, z: 0, w: 1 };
const rad = THREE.MathUtils.degToRad;

export class FollowCamera {
  constructor(world, aspect) {
    this.world = world;
    this.camera = new THREE.PerspectiveCamera(config.fieldOfView, aspect, 0.12, 1500);
    this.reach = 90;
    this.yaw = Math.PI;
    this.pitch = -0.12;
    this.side = this.sideNow = 1;
    this.distance = config.distance;
    this.aim = this.boost = this.dip = this.dipSpeed = 0;
    this.height = config.height;
    this.pivot = null;
    this.ball = new RAPIER.Ball(config.collisionRadius);
    this.forward = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.sight = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
    this.nudge = new THREE.Vector3();
    this.tried = new THREE.Vector3();
    this.under = false;
    this.firstPerson = false;
  }

  turn(dx, dy) {
    this.yaw = (this.yaw - dx) % (Math.PI * 2);
    this.pitch = clamp(this.pitch - dy, -rad(config.pitchDownDegrees), rad(config.pitchUpDegrees));
  }

  /** The point under the crosshair, never one behind the player. */
  aimPoint(feet, distance = 45, d = this.forward, shooter = null) {
    const from = this.camera.position;
    const skip = Math.max(0, (feet.x - from.x) * d.x + (feet.y + 1.2 - from.y) * d.y + (feet.z - from.z) * d.z) + 0.3;
    this.sight.origin = { x: from.x + d.x * skip, y: from.y + d.y * skip, z: from.z + d.z * skip };
    this.sight.dir = { x: d.x, y: d.y, z: d.z };
    const hit = this.world.castRay(this.sight, distance, true, shooter ? undefined : RAPIER.QueryFilterFlags.ONLY_FIXED, undefined, shooter?.body.collider), near = shooter?.weapon?.cover?.ray(this.sight.origin, this.sight.dir, hit ? hit.timeOfImpact : distance, true) ?? hit, t = skip + (near ? near.timeOfImpact : distance);
    return { x: from.x + d.x * t, y: from.y + d.y * t, z: from.z + d.z * t };
  }

  /** What a shot should aim at; other players count. */
  shotPoint(feet, player) { return this.aimPoint(feet, this.reach, this.forward, player); }

  /** Like aimPoint, but nudged onto a nearby hold when the exact shot would miss. */
  hookPoint(feet, player) {
    const exact = this.aimPoint(feet);
    if (!player.grapple.ready || player.grapple.sight(player, exact).catches) return exact;
    const up = this.nudge.crossVectors(this.right, this.forward);
    for (const angle of config.hookHelpDegrees) {
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4, k = Math.tan(rad(angle));
        this.tried.copy(this.forward).addScaledVector(this.right, Math.sin(a) * k).addScaledVector(up, Math.cos(a) * k).normalize();
        const point = this.aimPoint(feet, 45, this.tried);
        if (player.grapple.sight(player, point).catches) return point;
      }
    }
    return exact;
  }

  swapShoulder() { this.side = -this.side; }

  landed(hard, height, shake) { this.dipSpeed -= (hard ? 2.6 : clamp(height * 0.35, 0, 1)) * shake * (config.landingDip / 0.16); }

  /** Distance a camera-sized ball can travel before touching scenery. */
  #clear(from, dir, distance) {
    const hit = this.world.castShape(from, FLAT, dir, this.ball, 0.02, distance, false, RAPIER.QueryFilterFlags.ONLY_FIXED);
    return hit ? Math.max(hit.time_of_impact - 0.01, 0) : distance;
  }

  /** @returns {number} how solid the followed character should look, 0 to 1 */
  update(dt, feet, player, settings) {
    const low = !player.vehicle && player.state === 'slide' || player.state === 'down' || player.crouched, swims = player.state === 'swim';
    this.aim += ((player.aiming ? 1 : 0) - this.aim) * damp(config.aimRate, dt);
    this.boost += ((Math.hypot(player.flatSpeed, player.state === 'swing' ? player.velocity.y : 0) > 7 && !player.aiming ? 1 : 0) - this.boost) * damp(5, dt);
    this.sideNow += (this.side - this.sideNow) * damp(config.shoulderSwapRate, dt);
    this.height += ((low ? config.crouchHeight : swims && player.swimming.diving ? 0.95 : swims ? 1.75 : config.height) - this.height) * damp(9, dt);
    // Small steps: one big one on a slow frame would make the spring explode.
    for (let left = Math.min(dt, 0.25); left > 0; left -= 1 / 60) { const h = Math.min(left, 1 / 60); this.dipSpeed += (-this.dip * 160 - this.dipSpeed * 18) * h; this.dip += this.dipSpeed * h; }

    this.pivot ??= feet.clone();
    this.pivot.x += (feet.x - this.pivot.x) * damp(config.followRate * 2.5, dt);
    this.pivot.z += (feet.z - this.pivot.z) * damp(config.followRate * 2.5, dt);
    this.pivot.y += (feet.y - this.pivot.y) * damp(player.state === 'air' || player.state === 'swing' ? config.followRate * 2 : config.verticalFollowRate, dt);
    if (Math.abs(this.pivot.y - feet.y) > 1.2) this.pivot.y = feet.y + Math.sign(this.pivot.y - feet.y) * 1.2;

    const { forward, right, camera } = this, cp = Math.cos(this.pitch);
    forward.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    right.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw));

    if (this.firstPerson) {
      // Lower the first-person camera slightly; the full-body viewmodel is centered separately.
      const eye = { x: this.pivot.x, y: this.pivot.y + Math.max(0.65, this.height - 0.2) + this.dip, z: this.pivot.z };
      const clear = this.#clear(eye, forward, 0.22);
      camera.position.set(eye.x + forward.x * clear, eye.y + forward.y * clear, eye.z + forward.z * clear);
    } else {
      // Out to the shoulder first, then back; both legs stop at walls.
      const from = { x: this.pivot.x, y: this.pivot.y + this.height + this.dip, z: this.pivot.z };
      const out = config.shoulder * this.sideNow, sign = Math.sign(out) || 1;
      const reach = this.#clear(from, { x: right.x * sign, y: 0, z: right.z * sign }, Math.abs(out)) * sign;
      const base = { x: from.x + right.x * reach, y: from.y, z: from.z + right.z * reach };
      const sky = player.state === 'dive' || player.state === 'glide', ride = player.state === 'ride', want = ride ? 7.5 : sky ? 6.5 : lerp(config.distance, config.aimDistance, this.aim);
      const open = this.#clear(base, { x: -forward.x, y: -forward.y, z: -forward.z }, want);
      if (open < this.distance) this.distance = Math.max(open, lerp(this.distance, open, damp(config.pullInRate, dt)));
      else this.distance += (open - this.distance) * damp(config.pushOutRate, dt);
      this.distance = Math.min(this.distance, open + 0.12); // Eased, but never past the wall.
      camera.position.set(base.x - forward.x * this.distance, base.y - forward.y * this.distance, base.z - forward.z * this.distance);
    }
    // Stay clearly above or below the surface, never sliced by it.
    const above = camera.position.y - player.water.height;
    this.under = above < (this.under ? 0.12 : -0.12);
    if (Math.abs(above) < 0.16) camera.position.y = player.water.height + (this.under ? -0.16 : 0.16);
    camera.lookAt(camera.position.x + forward.x, camera.position.y + forward.y, camera.position.z + forward.z);
    const wide = settings.fieldOfView, narrow = Math.min(player.weapon?.spec?.aimFieldOfView ?? config.aimFieldOfView, wide);
    const fov = lerp(wide + this.boost * config.sprintFieldOfViewBoost * settings.cameraShake, narrow, this.aim);
    if (Math.abs(fov - camera.fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    const near = camera.position.distanceTo(this.pivot.clone().setY(clamp(camera.position.y, this.pivot.y + 0.2, this.pivot.y + 1.6)));
    return this.firstPerson ? 0 : clamp((near - config.fadeEnd) / (config.fadeStart - config.fadeEnd), 0, 1);
  }
}
