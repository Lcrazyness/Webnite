// A run through lanterns in order, against the clock.
import * as THREE from 'three';
import { saveSettings, settings } from '../core/settings.js';
import { STEP } from '../../shared/sim/simulation.js';

const NEXT = new THREE.MeshBasicMaterial({ color: '#F2A93B' });
const LATER = new THREE.MeshBasicMaterial({ color: '#B9B3A2' });
const INK = new THREE.MeshBasicMaterial({ color: '#14181C', side: THREE.BackSide });
const REACH = 2.1;

export class Course {
  /** @param {{id: string, name: string, points: number[][]}} plan */
  constructor(plan) {
    this.plan = plan;
    this.key = `best${plan.id[0].toUpperCase()}${plan.id.slice(1)}`;
    this.group = new THREE.Group();
    const ball = new THREE.OctahedronGeometry(0.34, 1), rim = new THREE.OctahedronGeometry(0.385, 1);
    this.lamps = plan.points.map(([x, y, z]) => {
      const lamp = new THREE.Group(), core = new THREE.Mesh(ball, LATER);
      lamp.add(core, new THREE.Mesh(rim, INK));
      lamp.position.set(x, y + 0.6, z);
      lamp.userData.core = core;
      this.group.add(lamp);
      return lamp;
    });
    this.reset();
  }

  reset() { this.next = 0; this.steps = 0; this.#light(); }

  get running() { return this.next > 0; }
  get seconds() { return this.steps * STEP; }
  get status() { return `${this.plan.name}  ${this.next} of ${this.lamps.length}   ${this.seconds.toFixed(1)} s`; }

  #light() {
    this.lamps.forEach((l, i) => { l.visible = i >= this.next; l.userData.core.material = i === this.next ? NEXT : LATER; });
  }

  /** One simulation step. Returns a message when something worth saying happened. */
  step(player) {
    if (this.running) this.steps++;
    const p = player.position, l = this.lamps[this.next].position;
    // Measured to the nearest part of the body.
    const dy = l.y - Math.min(Math.max(l.y, p.y), p.y + player.body.height);
    if (Math.hypot(p.x - l.x, dy, p.z - l.z) > REACH) return null;
    this.next++;
    if (this.next < this.lamps.length) { this.#light(); return this.next === 1 ? `${this.plan.name}: go!` : null; }
    const time = this.seconds, best = settings[this.key], record = !best || time < best;
    if (record) { settings[this.key] = Math.round(time * 100) / 100; saveSettings(); }
    this.reset();
    return `${this.plan.name} done in ${time.toFixed(1)} s${record ? ', your best yet' : `. Best ${best.toFixed(1)} s`}`;
  }

  draw(time) { for (const l of this.lamps) { l.rotation.y = time * 1.2; l.scale.setScalar(l.userData.core.material === NEXT ? 1.15 + Math.sin(time * 4) * 0.12 : 0.8); } }
}
