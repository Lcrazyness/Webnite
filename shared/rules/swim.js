// Swimming on the surface, diving, and holding your breath.
import config from '../../config/movement.json' with { type: 'json' };
import { clamp } from '../sim/math.js';

const rules = config.swim, size = config.body;

export class Swimming {
  constructor() { this.reset(); }

  reset() { this.sink = 0; this.diving = this.plunged = false; this.breath = rules.breathSeconds; }

  enter(player) {
    const speed = -player.velocity.y;
    player.state = 'swim';
    player.crouched = player.sprinting = false;
    this.diving = player.depth > rules.floatDepth + 0.3 || speed > 6;
    this.plunged = this.diving; // A fall into the water bobs back up unless the player chooses to dive.
    player.body.resize(player.position, this.diving ? size.crouchHeight : player.body.height);
    player.events.emit('playerSplashed', { player, speed });
  }

  breathe(player, dt) {
    if (this.diving && player.state === 'swim') {
      const before = this.breath;
      this.breath = Math.max(0, before - dt);
      if (before > 0 && this.breath === 0) player.events.emit('playerOutOfBreath', { player });
    } else {
      this.diving = false;
      this.breath = Math.min(rules.breathSeconds, this.breath + (rules.breathSeconds / rules.refillSeconds) * dt);
    }
  }

  step(player, cmd, wx, wz, amount, dt) {
    const v = player.velocity, p = player.position;
    this.breathe(player, dt);
    const float = player.water.height - rules.floatDepth;
    let tx, ty, tz;
    if (this.diving) {
      // Swim where the camera looks; jump rises, crouch sinks.
      const tilt = cmd.moveZ * player.pitch, c = Math.cos(tilt);
      tx = wx * amount * c; tz = wz * amount * c;
      ty = amount * Math.sin(tilt) + (cmd.jump ? 1 : 0) - (cmd.crouch ? 1 : 0);
      this.sink -= dt;
      if (this.sink > 0) ty = -1; // Even a tap of the key takes you properly under.
      if (cmd.crouch) this.plunged = false;
      if (this.breath <= 0 || (this.plunged && Math.abs(ty) < 0.3)) ty = 1; // Empty lungs head for the surface.
      const l = Math.max(1, Math.hypot(tx, ty, tz));
      tx *= rules.diveSpeed / l; tz *= rules.diveSpeed / l;
      ty = Math.abs(ty) < 0.05 ? rules.driftUp : (ty * rules.diveSpeed) / l;
      if (p.y > float) ty = Math.min(ty, 0);
    } else {
      tx = wx * amount * rules.speed; tz = wz * amount * rules.speed;
      ty = clamp((float - p.y) * 6, -3, 3);
      if (cmd.crouch) {
        this.diving = true;
        this.plunged = false;
        this.sink = 0.45;
        player.body.resize(p, size.crouchHeight);
        player.events.emit('playerDived', { player });
      }
    }
    const fast = Math.hypot(v.x, v.y, v.z), step = (rules.acceleration + rules.drag * fast * fast) * dt;
    const dx = tx - v.x, dy = ty - v.y, dz = tz - v.z, d = Math.hypot(dx, dy, dz), k = d > step ? step / d : 1;
    v.x += dx * k; v.y += dy * k; v.z += dz * k;

    const moved = player.body.fly(p, v.x * dt, v.y * dt, v.z * dt);
    if (Math.hypot(moved.x, moved.y, moved.z) < Math.hypot(v.x, v.y, v.z) * dt * 0.97) { v.x = moved.x / dt; v.y = moved.y / dt; v.z = moved.z / dt; }
    player.peakY = player.takeoffY = p.y;

    if (this.diving && !cmd.crouch && this.sink <= 0 && p.y >= float - 0.08 && v.y > -0.5 && player.body.fits(p, size.standHeight)) {
      this.diving = false;
      player.body.resize(p, size.standHeight);
      player.events.emit('playerSurfaced', { player, breath: this.breath });
    }
    // Feet on the bottom in shallow water: stand up and wade.
    if (player.depth < rules.leaveDepth && player.body.fits(p, size.standHeight)) {
      const floor = player.body.floor(p.x, p.y + 0.4, p.z, 0.5);
      this.diving = false;
      player.body.resize(p, size.standHeight);
      player.state = floor && floor.normal.y > 0.7 ? 'ground' : 'air';
      player.jumped = player.state === 'air';
      player.sinceGround = 0;
    }
  }
}
