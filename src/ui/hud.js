// In-match readouts and the F3 debug panel.
import { device } from '../core/device.js';
import combat from '../../config/combat.json' with { type: 'json' };
import movement from '../../config/movement.json' with { type: 'json' };
import { angleTo } from '../../shared/sim/math.js';
import { Weapon } from '../../shared/rules/weapon.js';

const $ = (id) => document.getElementById(id);
const BREATH = movement.swim.breathSeconds, RAD = Math.PI / 180;
const NAMES = { ground: '', air: 'in the air', slide: 'sliding', mantle: 'climbing', swing: 'swinging', down: 'knocked out' };

export class Hud {
  constructor() {
    this.debugOn = false;
    this.note = this.clock = this.bannerTime = 0;
    this.arrows = [];
  }

  toggleDebug() { this.debugOn = !this.debugOn; $('debug').hidden = !this.debugOn; }

  /** A short line above the readout. */
  say(text, seconds = 2.2) { $('event').textContent = text; this.note = seconds; }

  /** Large words in the middle. */
  banner(text, seconds = 1.6) { $('banner').textContent = text; $('banner').hidden = !text; this.bannerTime = seconds; }

  /** You hit someone: 'body', 'head' or 'fell'. */
  mark(kind) {
    const m = $('mark');
    m.className = kind;
    m.getAnimations().forEach((a) => a.cancel());
    m.animate([{ opacity: 1, scale: 1.25 }, { opacity: 1, scale: 1, offset: 0.3 }, { opacity: 0, scale: 1 }], kind === 'fell' ? 600 : 260);
  }

  /** You were hit from this place. */
  struck(from) {
    let a = this.arrows.find((x) => x.life <= 0);
    if (!a && this.arrows.length < 4) { a = { el: document.createElement('i') }; $('arrows').append(a.el); this.arrows.push(a); }
    a ??= this.arrows[0];
    Object.assign(a, { x: from.x, z: from.z, life: 1.2 });
  }

  clear() { this.banner(''); this.say('', 0); for (const a of this.arrows) a.life = 0; }

  /** Every frame. */
  #quick(dt, player, view) {
    if (this.note > 0 && (this.note -= dt) <= 0) $('event').textContent = '';
    if (this.bannerTime > 0 && (this.bannerTime -= dt) <= 0) $('banner').hidden = true;
    for (const a of this.arrows) {
      a.life -= dt;
      a.el.style.opacity = Math.max(0, Math.min(1, a.life * 2));
      a.el.style.transform = `rotate(${-angleTo(view.yaw, Math.atan2(a.x - player.position.x, a.z - player.position.z))}rad)`;
    }
    const armed = player.weapon && Weapon.canUse(player);
    $('cross').classList.toggle('none', !armed);
    if (armed) $('cross').style.setProperty('--gap', `${(8 + (Math.tan(player.weapon.spreadOf(player) * RAD) / Math.tan((view.fov / 2) * RAD)) * (innerHeight / 2)).toFixed(1)}px`);
  }

  /** @param {{yaw: number, fov: number, aimAt: object | null, blocked: boolean, course?: object, score?: {you: string, now: string, foe: string}, stats: () => string}} view */
  update(dt, player, view) {
    this.#quick(dt, player, view);
    if ((this.clock += dt) < 0.08) return;
    this.clock = 0;
    const { x, y, z } = player.velocity, wet = player.state === 'swim', { grapple, swimming, health, weapon } = player;
    const speed = player.state === 'mantle' ? 0 : player.state === 'swing' || wet ? Math.hypot(x, y, z) : player.flatSpeed;
    $('speed').textContent = speed.toFixed(1);
    $('state').textContent = wet ? (swimming.diving ? 'diving' : speed < 0.5 ? 'treading water' : 'swimming') : NAMES[player.state] || (speed < 0.2 ? (player.crouched ? 'crouching' : 'standing') : player.crouched ? 'crouch walking' : player.sprinting ? 'sprinting' : speed < 3.6 ? 'walking' : 'running');

    $('health-now').textContent = Math.ceil(health.now);
    $('health-bar').style.transform = `scaleX(${health.now / combat.health})`;
    [...$('plates').children].forEach((el, i) => el.style.setProperty('--full', `${Math.max(0, Math.min(1, health.armor / combat.plateHealth - i)) * 100}%`));
    $('gun').hidden = !weapon;
    if (weapon) {
      $('ammo').textContent = weapon.ammo;
      $('gun-state').textContent = weapon.reloading ? 'Reloading' : weapon.ammo <= 8 ? 'R to reload' : weapon.spec.name;
      $('gun').className = weapon.ammo <= 8 ? 'empty' : '';
      $('gun-bar').style.transform = `scaleX(${weapon.reloading ? weapon.reloaded : 0})`;
    }
    $('cross').classList.toggle('blocked', view.blocked);
    $('dot').className = grapple.ready && view.aimAt && grapple.sight(player, view.aimAt).catches ? 'holds' : '';
    $('grapple-state').textContent = grapple.phase === 'hold' ? (device.touch ? 'Jump to leap' : 'Space to leap') : grapple.phase === 'fly' ? 'Fired' : grapple.ready ? 'Grapple ready' : `Ready in ${grapple.cooldown.toFixed(1)} s`;
    $('grapple-bar').style.transform = `scaleX(${1 - grapple.waiting})`;
    const air = swimming.breath / BREATH;
    $('breath').hidden = air > 0.995;
    $('breath').className = air < 0.3 ? 'low' : '';
    $('breath-bar').style.transform = `scaleX(${air})`;
    $('course').hidden = !view.course;
    if (view.course) $('course').textContent = view.course.status;
    $('score').hidden = !view.score;
    if (view.score) for (const k of ['you', 'now', 'foe']) $(`score-${k}`).textContent = view.score[k];
    if (this.debugOn) $('debug').textContent = view.stats();
  }
}
