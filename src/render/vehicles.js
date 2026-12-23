// The buggy, hauler and skiff. Origin on the ground between the wheels, front along +Z. Wheels are separate so they can roll and steer.
import * as THREE from 'three';

const Q = Math.PI / 2, IRON = '#3A434D', DARK = '#20262C', STEEL = '#A9B6C2', CHROME = '#DCE5EC', GLASS = '#8FE3F2', LAMP = '#FFF6C8', RED = '#F0402E', AMBER = '#FFA62B', SEAT = '#6B4430', SEAT2 = '#8A5A3E', RUBBER = '#262B31';
const shade = (color, k) => `#${new THREE.Color(color).lerp(new THREE.Color(k > 0 ? '#FFFFFF' : '#10141C'), Math.abs(k)).getHexString()}`;

/** A side view, given as [z, y] points, made `w` wide with rounded edges. */
function slab(s, points, w, color, x = 0, round = 0.05) {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: w - round * 2, bevelEnabled: round > 0, bevelThickness: round, bevelSize: round, bevelOffset: -round, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -w / 2 + round).rotateY(-Q);
  return s.add(g, color, x, 0, 0);
}
/** A round bar between two points. */
function rod(s, a, b, r, color, sides = 7) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), d = to.clone().sub(from), l = d.length();
  const g = new THREE.CylinderGeometry(r, r, l + r, sides);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return s.add(g, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}
const bars = (s, r, color, ...points) => { for (let i = 1; i < points.length; i++) rod(s, points[i - 1], points[i], r, color); return s; };
/** A mudguard: part of a ring over a wheel. */
function guard(s, x, y, z, r, w, color, from = 0.05, to = 0.95, thick = 0.07) {
  const points = [], n = 9;
  for (let i = 0; i <= n; i++) { const a = Math.PI * (from + ((to - from) * i) / n); points.push([z + Math.cos(a) * (r + thick), y + Math.sin(a) * (r + thick)]); }
  for (let i = n; i >= 0; i--) { const a = Math.PI * (from + ((to - from) * i) / n); points.push([z + Math.cos(a) * r, y + Math.sin(a) * r]); }
  return slab(s, points, w, color, x, 0.025);
}
function lamp(s, x, y, z, r, back = 1) { return s.tube(r * 1.22, 0.1, CHROME, x, y, z - 0.03 * back, r * 1.22, 14).tube(r, 0.03, back > 0 ? LAMP : RED, x, y, z + 0.035 * back, r * 0.86, 14); }
function seat(s, x, y, z, w = 0.52) {
  slab(s, [[z - 0.28, y], [z + 0.27, y + 0.03], [z + 0.27, y + 0.15], [z - 0.28, y + 0.12]], w, SEAT, x, 0.045);
  slab(s, [[z - 0.3, y + 0.05], [z - 0.17, y + 0.08], [z - 0.3, y + 0.66], [z - 0.42, y + 0.62]], w, SEAT, x, 0.045);
  slab(s, [[z - 0.265, y + 0.14], [z - 0.15, y + 0.16], [z - 0.25, y + 0.56], [z - 0.33, y + 0.54]], w * 0.56, SEAT2, x, 0.03);
  return slab(s, [[z - 0.33, y + 0.68], [z - 0.23, y + 0.7], [z - 0.28, y + 0.88], [z - 0.38, y + 0.86]], w * 0.5, SEAT, x, 0.035);
}
const helm = (s, x, y, z, r = 0.17) => { s.ring(r, 0.024, DARK, x, y, z, -0.55); rod(s, [x, y, z], [x, y - 0.12, z + 0.2], 0.022, IRON); return s.box(r * 1.8, 0.03, 0.03, IRON, x, y, z, -0.55).ball(0.045, CHROME, x, y, z, 1, 1, 1); };

/** @type {Record<string, {r: number, w: number, at: number[][]}>} */
export const WHEELS = {
  car: { r: 0.44, w: 0.32, at: [[0.85, 1.17], [-0.85, 1.17], [0.85, -1.13], [-0.85, -1.13]] },
  truck: { r: 0.52, w: 0.36, at: [[0.95, 1.62], [-0.95, 1.62], [0.95, -1.55], [-0.95, -1.55]] },
};

/** A tyre with tread and a rim, rolling round X. */
export function wheel(s, { r, w }, color) {
  const h = w / 2, tyre = [[r * 0.56, -h * 0.82], [r * 0.8, -h], [r * 0.94, -h * 0.86], [r, -h * 0.5], [r, h * 0.5], [r * 0.94, h * 0.86], [r * 0.8, h], [r * 0.56, h * 0.82]].map(([a, b]) => new THREE.Vector2(a, b));
  s.add(new THREE.LatheGeometry(tyre, 20), RUBBER, 0, 0, 0, 0, 0, Q);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; for (const k of [-1, 1]) s.box(w * 0.4, 0.045, 0.07, DARK, k * w * 0.24, Math.cos(a + k * 0.11) * r, Math.sin(a + k * 0.11) * r, a + k * 0.11); }
  s.drum(r * 0.6, w * 0.7, STEEL, 0, 0, 0, 16).drum(r * 0.5, w * 0.76, IRON, 0, 0, 0, 16);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; s.box(w * 0.84, r * 0.46, r * 0.17, CHROME, 0, Math.cos(a) * r * 0.27, Math.sin(a) * r * 0.27, a); }
  return s.drum(r * 0.17, w * 0.98, color, 0, 0, 0, 10);
}

export const VEHICLES = {
  car(s, c) {
    const low = shade(c, -0.28), pale = shade(c, 0.3);
    // Tub, bonnet and tail in one sweep, with the cabin cut out.
    slab(s, [[-1.5, 0.46], [1.42, 0.46], [1.68, 0.6], [1.7, 0.84], [1.56, 0.98], [0.66, 1.14], [0.56, 1.1], [0.46, 0.7], [-0.56, 0.7], [-0.66, 1.02], [-1.5, 1.06], [-1.68, 0.96], [-1.7, 0.62]], 1.24, c, 0, 0.07);
    for (const k of [-1, 1]) {
      slab(s, [[-0.62, 0.42], [0.66, 0.42], [0.66, 0.94], [0.34, 0.82], [-0.34, 0.8], [-0.62, 0.98]], 0.13, c, k * 0.66, 0.035);
      slab(s, [[-0.56, 0.5], [0.6, 0.5], [0.6, 0.6], [-0.56, 0.6]], 0.05, pale, k * 0.73, 0.015);
      guard(s, k * 0.84, 0.46, 1.17, 0.53, 0.4, low); guard(s, k * 0.84, 0.46, -1.13, 0.53, 0.4, low);
      bars(s, 0.045, IRON, [k * 0.86, 0.4, 0.6], [k * 0.9, 0.36, 0.45], [k * 0.9, 0.36, -0.45], [k * 0.86, 0.4, -0.58]);
      // Roll cage.
      bars(s, 0.042, IRON, [k * 0.62, 1.02, 0.64], [k * 0.6, 1.86, 0.18], [k * 0.6, 1.9, -0.62], [k * 0.62, 1.0, -1.36]); rod(s, [k * 0.6, 1.9, -0.62], [k * 0.64, 0.74, -0.6], 0.042, IRON);
      lamp(s, k * 0.44, 0.86, 1.7, 0.13); s.box(0.2, 0.07, 0.05, AMBER, k * 0.44, 0.64, 1.71); s.box(0.12, 0.2, 0.05, RED, k * 0.5, 0.84, -1.7).box(0.12, 0.06, 0.055, AMBER, k * 0.5, 0.7, -1.7);
      rod(s, [k * 0.36, 0.5, -1.5], [k * 0.36, 0.56, -1.86], 0.05, STEEL); s.box(0.16, 0.1, 0.06, DARK, k * 0.74, 1.14, 0.62);
    }
    for (const z of [0.18, -0.62]) rod(s, [-0.6, z > 0 ? 1.86 : 1.9, z], [0.6, z > 0 ? 1.86 : 1.9, z], 0.042, IRON);
    slab(s, [[-0.6, 1.9], [0.16, 1.87], [0.18, 1.92], [-0.6, 1.96]], 1.1, c, 0, 0.02);
    s.box(0.98, 0.1, 0.1, DARK, 0, 1.99, 0.2); for (const x of [-0.36, -0.12, 0.12, 0.36]) s.tube(0.07, 0.06, LAMP, x, 1.99, 0.27, 0.06, 10);
    // Windscreen in a frame.
    s.box(1.16, 0.56, 0.03, GLASS, 0, 1.38, 0.49, -0.5).box(1.24, 0.06, 0.06, IRON, 0, 1.13, 0.63, -0.5);
    // Nose: slatted grille, tow bar, bonnet scoop.
    s.box(0.5, 0.24, 0.05, DARK, 0, 0.82, 1.7); for (let i = -2; i <= 2; i++) s.box(0.045, 0.22, 0.05, CHROME, i * 0.1, 0.82, 1.725);
    bars(s, 0.055, STEEL, [-0.78, 0.6, 1.72], [-0.6, 0.55, 1.88], [0.6, 0.55, 1.88], [0.78, 0.6, 1.72]); bars(s, 0.04, STEEL, [-0.34, 0.56, 1.88], [-0.34, 0.98, 1.84], [0.34, 0.98, 1.84], [0.34, 0.56, 1.88]);
    slab(s, [[0.78, 1.1], [1.3, 1.02], [1.34, 1.08], [0.84, 1.19]], 0.42, low, 0, 0.03);
    for (const x of [-0.18, 0.18]) s.box(0.09, 0.012, 0.9, pale, x * 2.4, 1.075, 1.14, 0.176);
    // Cabin and the spare on the back.
    s.box(1.2, 0.16, 0.16, DARK, 0, 1.03, 0.5).box(0.16, 0.08, 0.04, GLASS, 0.36, 1.07, 0.41); helm(s, 0.38, 1.1, 0.28); seat(s, 0.36, 0.68, -0.08); seat(s, -0.36, 0.68, -0.08); rod(s, [0, 0.7, 0.2], [0, 0.92, 0.12], 0.02, STEEL); s.ball(0.045, RED, 0, 0.94, 0.12);
    s.tube(0.36, 0.2, RUBBER, 0, 1.12, -1.76, 0.36, 18).tube(0.21, 0.23, STEEL, 0, 1.12, -1.76, 0.21, 14).tube(0.07, 0.27, c, 0, 1.12, -1.76, 0.07, 8);
    s.box(0.24, 0.34, 0.18, '#C9432F', -0.44, 1.22, -1.2).box(0.1, 0.05, 0.08, DARK, -0.44, 1.41, -1.2).box(0.52, 0.2, 0.34, '#8C7A56', 0.26, 1.14, -1.16).box(0.05, 0.21, 0.36, SEAT, 0.14, 1.14, -1.16).box(0.05, 0.21, 0.36, SEAT, 0.38, 1.14, -1.16);
    return s;
  },
  truck(s, c) {
    const low = shade(c, -0.3), pale = shade(c, 0.35);
    s.box(1.3, 0.22, 4.7, DARK, 0, 0.62, -0.02);
    // Rounded bonnet and cab lower half.
    slab(s, [[1.16, 0.62], [2.34, 0.62], [2.44, 0.8], [2.42, 1.3], [2.24, 1.46], [1.22, 1.58], [1.12, 1.5]], 1.44, c, 0, 0.1);
    slab(s, [[-0.18, 0.62], [1.24, 0.62], [1.28, 1.52], [0.9, 1.46], [-0.18, 1.46]], 0.12, c, 1.0, 0.04); slab(s, [[-0.18, 0.62], [1.24, 0.62], [1.28, 1.52], [0.9, 1.46], [-0.18, 1.46]], 0.12, c, -1.0, 0.04);
    slab(s, [[-0.24, 0.62], [-0.12, 0.62], [-0.12, 1.5], [-0.24, 1.5]], 2.06, c, 0, 0.03); s.box(1.9, 0.1, 1.4, IRON, 0, 0.7, 0.5);
    for (const k of [-1, 1]) {
      guard(s, k * 0.96, 0.54, 1.62, 0.61, 0.44, low, 0.02, 0.98, 0.09); guard(s, k * 0.96, 0.54, -1.55, 0.61, 0.44, low, 0.1, 0.9, 0.08);
      slab(s, [[0.96, 0.44], [0.96, 0.56], [-0.86, 0.56], [-0.86, 0.44]], 0.3, IRON, k * 1.0, 0.03); s.box(0.04, 0.07, 1.36, pale, k * 1.065, 1.08, 0.5).box(0.04, 0.05, 0.18, CHROME, k * 1.075, 1.24, 0.06);
      // Pillars, mirrors, stacks and lamps.
      bars(s, 0.05, c, [k * 0.98, 1.48, 1.18], [k * 0.9, 2.26, 0.84]); bars(s, 0.055, c, [k * 0.98, 1.46, -0.16], [k * 0.92, 2.26, -0.12]);
      s.box(0.05, 0.28, 0.16, DARK, k * 1.2, 1.72, 1.02); rod(s, [k * 1.0, 1.66, 1.04], [k * 1.18, 1.7, 1.02], 0.02, STEEL);
      rod(s, [k * 0.9, 0.8, -0.36], [k * 0.9, 2.5, -0.36], 0.065, CHROME, 10); s.post(0.085, 0.6, STEEL, k * 0.9, 1.5, -0.36);
      lamp(s, k * 0.6, 1.08, 2.44, 0.15); s.box(0.12, 0.12, 0.05, AMBER, k * 0.6, 0.82, 2.45); s.box(0.2, 0.14, 0.05, RED, k * 0.86, 0.9, -2.5);
    }
    slab(s, [[-0.26, 2.22], [0.82, 2.22], [0.94, 2.28], [0.76, 2.4], [-0.16, 2.4], [-0.28, 2.32]], 1.98, c, 0, 0.05); slab(s, [[0.8, 2.24], [1.1, 2.18], [1.1, 2.23], [0.8, 2.3]], 1.9, low, 0, 0.015); for (const x of [-0.6, -0.3, 0, 0.3, 0.6]) s.ball(0.055, AMBER, x, 2.43, 0.62, 1, 0.8, 1.2);
    s.box(1.74, 0.76, 0.035, GLASS, 0, 1.87, 1.03, -0.42).box(1.5, 0.5, 0.03, GLASS, 0, 1.86, -0.17); rod(s, [0, 1.5, 1.2], [0, 2.24, 0.87], 0.025, c);
    // Tall chrome grille and a heavy bumper.
    s.box(0.72, 0.62, 0.06, CHROME, 0, 1.12, 2.43).box(0.6, 0.5, 0.06, DARK, 0, 1.12, 2.45); for (let i = -3; i <= 3; i++) s.box(0.035, 0.5, 0.05, CHROME, i * 0.085, 1.12, 2.475);
    slab(s, [[2.4, 0.5], [2.6, 0.5], [2.6, 0.74], [2.4, 0.78]], 2.16, STEEL, 0, 0.04); for (const x of [-0.5, 0.5]) s.box(0.1, 0.36, 0.1, IRON, x, 0.72, 2.62); slab(s, [[1.3, 1.55], [2.2, 1.45], [2.22, 1.5], [1.34, 1.62]], 0.4, low, 0, 0.02);
    // Plank bed with stake sides and cargo.
    for (let i = 0; i < 7; i++) s.box(0.28, 0.1, 2.16, i % 2 ? '#A9683A' : '#96592F', (i - 3) * 0.3, 0.86, -1.42);
    for (const k of [-1, 1]) { for (const y of [1.08, 1.32]) s.box(0.06, 0.16, 2.16, '#B9783F', k * 1.04, y, -1.42); for (const z of [-2.42, -1.75, -1.08, -0.42]) s.box(0.09, 0.62, 0.09, IRON, k * 1.05, 1.14, z); }
    for (const y of [1.08, 1.32]) s.box(2.08, 0.16, 0.06, '#B9783F', 0, y, -2.48); slab(s, [[-2.56, 0.6], [-2.44, 0.6], [-2.44, 0.78], [-2.56, 0.78]], 2.1, STEEL, 0, 0.02);
    helm(s, 0.48, 1.5, 0.94, 0.2); s.box(1.8, 0.18, 0.18, DARK, 0, 1.46, 1.14); seat(s, 0.48, 0.92, 0.42, 0.7); seat(s, -0.48, 0.92, 0.42, 0.7);
    return s;
  },
  boat(s, c) {
    const low = shade(c, -0.3), pale = '#F7F4EA';
    // Hull ribs from stern to bow: [z, half width, keel, chine, rail].
    const ribs = [[-2.2, 0.9, -0.22, -0.04, 0.5], [-1.2, 0.98, -0.28, -0.05, 0.5], [0, 1, -0.3, -0.03, 0.53], [1, 0.86, -0.27, 0.04, 0.6], [1.75, 0.52, -0.12, 0.2, 0.7], [2.35, 0.05, 0.3, 0.45, 0.82]];
    const skin = (rows, color, flip = false) => { const at = []; for (let i = 1; i < rows.length; i++) for (let j = 1; j < rows[0].length; j++) { const a = rows[i - 1][j - 1], b = rows[i - 1][j], d = rows[i][j - 1], e = rows[i][j]; at.push(...(flip ? [a, b, d, b, e, d] : [a, d, b, b, d, e]).flat()); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.computeVertexNormals(); return s.add(g, color); };
    for (const k of [-1, 1]) {
      const f = k > 0;
      skin(ribs.map(([z, w, q, y]) => [[0, q, z], [k * w * 0.8, y, z]]), low, f); skin(ribs.map(([z, w, , y, t]) => [[k * w * 0.8, y, z], [k * w * 0.95, y + (t - y) * 0.55, z]]), c, f); skin(ribs.map(([z, w, , y, t]) => [[k * w * 0.95, y + (t - y) * 0.55, z], [k * w, t, z]]), pale, f);
      skin(ribs.map(([z, w, , , t]) => [[k * w * 0.86, 0.26, z], [k * w * 0.9, t, z]]), '#C98C54', !f); skin(ribs.map(([z, w, , , t]) => [[k * w * 0.9, t, z], [k * w, t, z]]), '#A8673A', !f);
      bars(s, 0.028, CHROME, ...ribs.slice(3).map(([z, w, , , t]) => [k * w * 0.92, t + 0.24, z - 0.04])); for (const [z, w, , , t] of ribs.slice(3, 5)) rod(s, [k * w * 0.94, t, z], [k * w * 0.92, t + 0.24, z - 0.04], 0.022, CHROME);
      s.ball(0.12, '#F2F6FA', k * 1.04, 0.24, -1.5, 0.8, 1.5, 0.8).ball(0.12, '#F2F6FA', k * 1.06, 0.26, 0.2, 0.8, 1.5, 0.8);
    }
    s.box(1.76, 0.72, 0.1, low, 0, 0.14, -2.18).box(1.66, 0.06, 3.3, '#D9A36A', 0, 0.26, -0.55); for (let i = -3; i <= 3; i++) s.box(0.02, 0.064, 3.3, '#A8673A', i * 0.23, 0.262, -0.55);
    // Fore deck, screen and console.
    skin(ribs.slice(3).map(([z, w, , , t]) => [[-w * 0.9, t - 0.01, z], [0, t + 0.05, z], [w * 0.9, t - 0.01, z]]), pale); s.box(1.5, 0.36, 0.06, low, 0, 0.44, 1.0);
    slab(s, [[-0.02, 0.28], [0.5, 0.28], [0.42, 0.86], [0.1, 0.94], [-0.02, 0.8]], 0.86, pale, 0, 0.05); s.box(0.5, 0.18, 0.04, DARK, 0, 0.84, -0.01, 0.3).box(0.92, 0.42, 0.03, GLASS, 0, 1.12, 0.3, -0.5); helm(s, 0, 0.94, -0.12, 0.17); seat(s, 0, 0.36, -0.72, 0.62);
    slab(s, [[-1.95, 0.28], [-1.5, 0.28], [-1.5, 0.52], [-1.95, 0.52]], 1.4, SEAT2, 0, 0.05); for (const x of [-0.45, 0.45]) slab(s, [[0.5, 0.3], [0.9, 0.3], [0.9, 0.52], [0.5, 0.52]], 0.5, SEAT2, x, 0.04);
    // Outboard motor and lamps.
    slab(s, [[-2.72, 0.62], [-2.28, 0.62], [-2.24, 0.96], [-2.36, 1.1], [-2.66, 1.08], [-2.76, 0.92]], 0.42, DARK, 0, 0.06); s.box(0.44, 0.07, 0.42, RED, 0, 0.76, -2.5).box(0.16, 0.9, 0.24, IRON, 0, 0.2, -2.46).box(0.07, 0.36, 0.34, IRON, 0, -0.3, -2.5).tube(0.07, 0.3, STEEL, 0, -0.26, -2.5); for (let i = 0; i < 3; i++) s.box(0.07, 0.34, 0.03, STEEL, Math.sin(i * 2.1) * 0.14, -0.26 + Math.cos(i * 2.1) * 0.14, -2.7, 0, 0, -i * 2.1);
    lamp(s, 0.3, 0.72, 2.06, 0.07); lamp(s, -0.3, 0.72, 2.06, 0.07); rod(s, [0.74, 0.5, -2.05], [0.74, 1.3, -2.05], 0.02, CHROME); s.ball(0.06, AMBER, 0.74, 1.34, -2.05);
    return s;
  },
  /** A parked family car. Scenery only, so it looks nothing like the open buggies you can drive. */
  sedan(s, c) {
    const low = shade(c, -0.25);
    slab(s, [[-2, 0.36], [1.95, 0.36], [2.05, 0.52], [2.02, 0.84], [1.8, 0.95], [0.86, 1.06], [-1.32, 1.08], [-1.95, 1.02], [-2.05, 0.86], [-2.05, 0.5]], 1.78, c, 0, 0.08);
    slab(s, [[-1.24, 1.04], [0.88, 1.02], [0.34, 1.5], [0.1, 1.54], [-0.72, 1.54], [-0.92, 1.5]], 1.52, GLASS, 0, 0.06);
    slab(s, [[-0.92, 1.5], [0.32, 1.5], [0.2, 1.62], [-0.78, 1.62]], 1.56, c, 0, 0.05);
    for (const k of [-1, 1]) {
      bars(s, 0.05, c, [k * 0.76, 1.04, 0.86], [k * 0.72, 1.55, 0.26]); bars(s, 0.055, c, [k * 0.76, 1.06, -1.2], [k * 0.72, 1.55, -0.84]); rod(s, [k * 0.78, 1.05, -0.22], [k * 0.74, 1.54, -0.26], 0.045, c);
      s.box(0.03, 0.05, 3.3, CHROME, k * 0.905, 0.74, 0).box(0.03, 0.05, 0.16, CHROME, k * 0.91, 0.9, 0.06).box(0.03, 0.05, 0.16, CHROME, k * 0.91, 0.9, -0.92).box(0.16, 0.12, 0.08, low, k * 0.95, 1.1, 0.62);
      s.box(0.025, 0.5, 0.025, low, k * 0.9, 0.76, -0.24); lamp(s, k * 0.64, 0.74, 2.03, 0.14); s.box(0.32, 0.16, 0.06, RED, k * 0.62, 0.8, -2.04).box(0.1, 0.16, 0.065, AMBER, k * 0.42, 0.8, -2.04);
      for (const z of [1.25, -1.25]) { guard(s, k * 0.86, 0.36, z, 0.4, 0.14, low, 0, 1, 0.06); s.drum(0.36, 0.24, RUBBER, k * 0.82, 0.36, z, 16).drum(0.22, 0.27, CHROME, k * 0.82, 0.36, z, 12).drum(0.09, 0.3, c, k * 0.82, 0.36, z, 8); }
    }
    s.box(0.72, 0.18, 0.05, DARK, 0, 0.72, 2.05); for (let i = -3; i <= 3; i++) s.box(0.03, 0.16, 0.04, CHROME, i * 0.095, 0.72, 2.075);
    slab(s, [[1.98, 0.36], [2.14, 0.36], [2.14, 0.52], [1.98, 0.54]], 1.84, CHROME, 0, 0.03); slab(s, [[-2.14, 0.36], [-1.98, 0.36], [-1.98, 0.54], [-2.14, 0.52]], 1.84, CHROME, 0, 0.03);
    return s.box(0.4, 0.13, 0.03, '#F4F1E6', 0, 0.62, -2.09);
  },
};
