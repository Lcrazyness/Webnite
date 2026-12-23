// Real grass near the camera: a carpet of tufts and flowers that moves along with you and bends in the wind.
import * as THREE from 'three';
import { toonMaterial } from './toon.js';

const REACH = 36, CELL = 0.78, MOST = 6400;
const hash = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };

function tuft() {
  const at = [], tone = [], normal = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + (i % 2) * 0.4, out = 0.1 + (i % 3) * 0.06, h = 0.34 + ((i * 5) % 4) * 0.07, lean = 0.13 + (i % 2) * 0.08, w = 0.045, s = Math.sin(a), c = Math.cos(a), x = s * out, z = c * out;
    at.push(x - c * w, 0, z + s * w, x + c * w, 0, z - s * w, x + s * lean, h, z + c * lean);
    tone.push(0.66, 0.66, 0.66, 0.66, 0.66, 0.66, 1.22, 1.22, 1.22);
    for (let k = 0; k < 3; k++) normal.push(0, 1, 0);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3));
  return g;
}
/** Stems apart from petals: a flower's own colour must not stain its stem. */
function flower(stem) {
  const at = [], tone = [], normal = [], tri = (c, ...p) => { at.push(...p); for (let k = 0; k < 3; k++) { tone.push(...c); normal.push(0, 1, 0); } };
  if (stem) for (const [x, z] of [[0.016, 0], [0, 0.016]]) { tri([0.3, 0.62, 0.2], -x, 0, -z, x, 0, z, 0, 0.3, 0); tri([0.36, 0.74, 0.24], 0, 0.06, 0, x * 7, 0.17, z * 7 + 0.02, x * 7, 0.15, z * 7 - 0.02); }
  else for (let i = 0; i < 5; i++) { const a = i * 1.2566, b = a + 0.62; tri([1, 1, 1], 0, 0.3, 0, Math.sin(a) * 0.1, 0.335, Math.cos(a) * 0.1, Math.sin(b) * 0.1, 0.335, Math.cos(b) * 0.1); }
  if (!stem) tri([1, 0.78, 0.2], -0.032, 0.345, -0.03, 0.032, 0.345, -0.03, 0, 0.345, 0.036);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3));
  return g;
}
const PETALS = ['#FFFFFF', '#FFE05A', '#FF8FB8', '#9FC4FF', '#FF6F61'].map((c) => new THREE.Color(c));

export class Meadow {
  /** @param {{island: object, ground: (x: number, z: number, out: THREE.Color) => number}} parts `ground` gives the colour under a point and how grassy it is, 0 to 1 */
  constructor({ island, ground }) {
    Object.assign(this, { island, ground });
    this.time = { value: 0 }; this.eye = { value: new THREE.Vector3() };
    const material = toonMaterial({ blades: { time: this.time, eye: this.eye, reach: REACH } }); material.side = THREE.DoubleSide;
    this.group = new THREE.Group();
    [this.grass, this.flowers, this.stems] = [[tuft(), MOST], [flower(false), 500], [flower(true), 500]].map(([g, n]) => { const mesh = new THREE.InstancedMesh(g, material, n); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.count = 0; mesh.setColorAt(0, PETALS[0]); this.group.add(mesh); return mesh; });
    this.stems.instanceMatrix = this.flowers.instanceMatrix; this.stems.instanceColor = null;
    this.last = null; this.on = true; this.thick = 1;
  }

  update(dt, eye) {
    this.time.value += dt; this.eye.value.set(eye.x, eye.y ?? 0, eye.z);
    this.group.visible = this.on && (eye.y ?? 0) - this.island.terrain.at(eye.x, eye.z) < 45;
    if (!this.group.visible || (this.last && Math.hypot(this.last.x - eye.x, this.last.z - eye.z) < 3)) return;
    this.last = { x: eye.x, z: eye.z };
    const { terrain, nav } = this.island, m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), I = Math.floor(eye.x / CELL), J = Math.floor(eye.z / CELL), R = Math.ceil((REACH + 3) / CELL);
    let n = 0, f = 0;
    for (let j = J - R; j <= J + R; j++) for (let i = I - R; i <= I + R; i++) {
      const x = (i + hash(i, j, 1)) * CELL, z = (j + hash(i, j, 2)) * CELL;
      if ((x - eye.x) ** 2 + (z - eye.z) ** 2 > (REACH + 3) ** 2) continue;
      const much = this.ground(x, z, c), dice = hash(i, j, 3);
      if (much < 0.55 || dice > much * this.thick) continue;
      const y = terrain.at(x, z);
      if (nav.height(x, z) > y + 0.04) continue; // A floor or a path of planks covers it.
      m.compose(at.set(x, y - 0.03, z), q.setFromAxisAngle(up, dice * 40), s.setScalar(0.75 + hash(i, j, 4) * 0.7));
      if (hash(i, j, 5) < 0.022 + (hash(Math.floor(i / 9), Math.floor(j / 9), 6) > 0.8 ? 0.13 : 0) && f < 500) { this.flowers.setMatrixAt(f, m); this.flowers.setColorAt(f++, PETALS[Math.floor(hash(Math.floor(i / 9), Math.floor(j / 9), 7) * 5)]); } else if (n < MOST) { this.grass.setMatrixAt(n, m); this.grass.setColorAt(n++, c); }
    }
    this.grass.count = n; this.flowers.count = this.stems.count = f;
    for (const mesh of [this.grass, this.flowers]) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
  }
}
