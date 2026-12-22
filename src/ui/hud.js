// In-match readouts and the F3 debug panel.
import movement from '../../config/movement.json' with { type: 'json' };

const $ = (id) => document.getElementById(id);
const BREATH = movement.swim.breathSeconds;
const NAMES = { ground: '', air: 'in the air', slide: 'sliding', mantle: 'climbing', swing: 'swinging' };

export class Hud {
  constructor() {
    this.debugOn = false;
    this.note = 0;
    this.clock = 0;
  }

  toggleDebug() { this.debugOn = !this.debugOn; $('debug').hidden = !this.debugOn; }

  /** A short line under the speed readout. */
  say(text, seconds = 2.2) { $('event').textContent = text; this.note = seconds; }

  update(dt, player, aimAt, course, stats) {
    if (this.note > 0 && (this.note -= dt) <= 0) $('event').textContent = '';
    if ((this.clock += dt) < 0.08) return;
    this.clock = 0;
    const { x, y, z } = player.velocity, wet = player.state === 'swim', { grapple, swimming } = player;
    const speed = player.state === 'mantle' ? 0 : player.state === 'swing' || wet ? Math.hypot(x, y, z) : player.flatSpeed;
    $('speed').textContent = speed.toFixed(1);
    const doing = wet ? (swimming.diving ? 'diving' : speed < 0.5 ? 'treading water' : 'swimming') : NAMES[player.state] || (speed < 0.2 ? (player.crouched ? 'crouching' : 'standing') : player.crouched ? 'crouch walking' : player.sprinting ? 'sprinting' : speed < 3.6 ? 'walking' : 'running');
    $('state').textContent = doing;

    $('dot').className = grapple.ready && aimAt && grapple.sight(player, aimAt).catches ? 'holds' : '';
    $('grapple-state').textContent = grapple.phase === 'hold' ? 'Space to leap' : grapple.phase === 'fly' ? 'Fired' : grapple.ready ? 'Grapple ready' : `Ready in ${grapple.cooldown.toFixed(1)} s`;
    $('grapple-bar').style.transform = `scaleX(${1 - grapple.waiting})`;
    const air = swimming.breath / BREATH;
    $('breath').hidden = air > 0.995;
    $('breath').className = air < 0.3 ? 'low' : '';
    $('breath-bar').style.transform = `scaleX(${air})`;
    $('course').hidden = !course;
    if (course) $('course').textContent = course.status;
    if (this.debugOn) $('debug').textContent = stats();
  }
}
