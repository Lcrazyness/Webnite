// In-match readouts and the F3 debug panel.
import * as THREE from 'three';
import { device } from '../core/device.js';
import { SALVAGERS } from '../render/salvager.js';
import combat from '../../config/combat.json' with { type: 'json' };
import movement from '../../config/movement.json' with { type: 'json' };
import { angleTo } from '../../shared/sim/math.js';
import { Weapon } from '../../shared/rules/weapon.js';

const v = new THREE.Vector3();
const $ = (id) => document.getElementById(id);
const BREATH = movement.swim.breathSeconds, RAD = Math.PI / 180;
const NAMES = { ground: '', air: 'in the air', slide: 'sliding', mantle: 'climbing', swing: 'swinging', down: 'knocked out' };

export class Hud {
  constructor() {
    this.debugOn = false;
    this.note = this.clock = this.bannerTime = 0;
    this.arrows = []; this.numbers = []; this.time = 0; this.tags = [];
  }

  /** Damage dealt, floating off whoever took it. Quick hits add up. Yellow for the head, blue while armor holds. */
  number(p, amount, head, armor) {
    let n = this.numbers.find((x) => x.p === p && this.time - x.at < 0.7);
    if (!n) { n = { p, sum: 0, el: document.createElement('span') }; $('floats').append(n.el); this.numbers.push(n); }
    n.sum += amount; Object.assign(n, { at: this.time, x: p.position.x, y: p.position.y + p.body.height + 0.25, z: p.position.z });
    n.el.textContent = Math.round(n.sum); n.el.className = `dmg${head ? ' head' : armor ? ' blue' : ''}`;
    n.el.getAnimations().forEach((a) => a.cancel()); n.el.animate([{ scale: 1.5 }, { scale: 1 }], 140);
  }

  #screen(x, y, z, camera) { v.set(x, y, z).project(camera); return v.z > 1 ? null : [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight]; }

  /** Numbers, and names over your teammates. */
  #world({ camera, mates = [] }) {
    if (!camera) return;
    this.numbers = this.numbers.filter((n) => { const age = this.time - n.at, at = this.#screen(n.x, n.y + age * 0.5, n.z, camera); if (age > 1 || !at) { n.el.remove(); return false; } n.el.style.transform = `translate(${at[0]}px,${at[1]}px)`; n.el.style.opacity = Math.min(1, (1 - age) * 2.5); return true; });
    while (this.tags.length < mates.length) { const el = document.createElement('span'); el.className = 'mate'; $('tags').append(el); this.tags.push(el); }
    this.tags.forEach((el, i) => { const a = mates[i], at = a?.player.alive && this.#screen(a.drawn.x, a.drawn.y + 2.2, a.drawn.z, camera); el.hidden = !at; if (at) { el.textContent = a.label ?? SALVAGERS[a.who]; el.style.transform = `translate(${at[0]}px,${at[1]}px) translate(-50%,-100%)`; } });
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

  clear() { for (const n of this.numbers) n.el.remove(); this.numbers = []; this.banner(''); this.say('', 0); for (const a of this.arrows) a.life = 0; }

  /** Every frame. */
  #quick(dt, player, view) {
    this.time += dt; this.#world(view);
    if (this.note > 0 && (this.note -= dt) <= 0) $('event').textContent = '';
    if (this.bannerTime > 0 && (this.bannerTime -= dt) <= 0) $('banner').hidden = true;
    for (const a of this.arrows) {
      a.life -= dt;
      a.el.style.opacity = Math.max(0, Math.min(1, a.life * 2));
      a.el.style.transform = `rotate(${-angleTo(view.yaw, Math.atan2(a.x - player.position.x, a.z - player.position.z))}rad)`;
    }
    const armed = player.weapon && Weapon.canUse(player);
    $('cross').classList.toggle('none', !armed);
    if (player.weapon?.spec && $('cross').dataset.kind !== player.weapon.spec.class) $('cross').dataset.kind = player.weapon.spec.class;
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
      $('gun-state').textContent = weapon.reloading ? 'Reloading' : weapon.ammo <= weapon.spec.magazine * 0.27 ? 'R to reload' : weapon.spec.name;
      $('gun').className = weapon.ammo <= weapon.spec.magazine * 0.27 ? 'empty' : '';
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
