// A small modelling kit: bevelled blocks, side profiles, turned and bent parts, merged into one coloured shape.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const Q = Math.PI / 2;

/** A block with its edges cut off. */
function chamfer(w, h, d, c) {
  const X = w / 2, Y = h / 2, Z = d / 2, at = [], v = (sx, sy, sz, k) => [sx * (k === 0 ? X : X - c), sy * (k === 1 ? Y : Y - c), sz * (k === 2 ? Z : Z - c)];
  const face = (...p) => { // Turned to face outward, whatever order the corners came in.
    const [a, b, e] = p, n = [(b[1] - a[1]) * (e[2] - a[2]) - (b[2] - a[2]) * (e[1] - a[1]), (b[2] - a[2]) * (e[0] - a[0]) - (b[0] - a[0]) * (e[2] - a[2]), (b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0])];
    const o = p.reduce((s, q) => [s[0] + q[0], s[1] + q[1], s[2] + q[2]], [0, 0, 0]), r = n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0 ? [...p].reverse() : p;
    for (let i = 1; i < r.length - 1; i++) at.push(...r[0], ...r[i], ...r[i + 1]);
  };
  const S = [-1, 1];
  for (const s of S) { face(v(s, -1, -1, 0), v(s, 1, -1, 0), v(s, 1, 1, 0), v(s, -1, 1, 0)); face(v(-1, s, -1, 1), v(1, s, -1, 1), v(1, s, 1, 1), v(-1, s, 1, 1)); face(v(-1, -1, s, 2), v(1, -1, s, 2), v(1, 1, s, 2), v(-1, 1, s, 2)); }
  for (const a of S) for (const b of S) {
    face(v(a, b, -1, 0), v(a, b, 1, 0), v(a, b, 1, 1), v(a, b, -1, 1)); face(v(a, -1, b, 0), v(a, 1, b, 0), v(a, 1, b, 2), v(a, -1, b, 2)); face(v(-1, a, b, 1), v(1, a, b, 1), v(1, a, b, 2), v(-1, a, b, 2));
    for (const e of S) face(v(a, b, e, 0), v(a, b, e, 1), v(a, b, e, 2));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.computeVertexNormals();
  return g;
}

/** Collects coloured shapes, then merges them. Long things point along +Z. */
export class Shapes {
  constructor() { this.list = []; }
  add(geometry, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const n = g.attributes.position.count, c = new THREE.Color(color), tint = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i += 3) c.toArray(tint, i);
    g.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(1), 2));
    this.list.push(g);
    return this;
  }
  box(w, h, d, color, x, y, z, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  /** A block with cut edges. */
  block(w, h, d, color, x, y, z, rx = 0, ry = 0, rz = 0, c = Math.min(w, h, d) * 0.22) { return this.add(chamfer(w, h, d, c), color, x, y, z, rx, ry, rz); }
  /** Along Z. */
  tube(r, l, color, x, y, z, r2 = r, s = 10) { return this.add(new THREE.CylinderGeometry(r2, r, l, s), color, x, y, z, Q); }
  /** Upright. */
  post(r, h, color, x, y, z, r2 = r, s = 12) { return this.add(new THREE.CylinderGeometry(r2, r, h, s), color, x, y, z); }
  drum(r, w, color, x, y, z, s = 12) { return this.add(new THREE.CylinderGeometry(r, r, w, s), color, x, y, z, 0, 0, Q); }
  ball(r, color, x, y, z, sx = 1, sy = 1, sz = 1, d = 1) { return this.add(new THREE.IcosahedronGeometry(r, d).scale(sx, sy, sz), color, x, y, z); }
  cone(r, h, color, x, y, z, rx = 0, rz = 0, s = 8) { return this.add(new THREE.ConeGeometry(r, h, s), color, x, y, z, rx, 0, rz); }
  ring(r, t, color, x, y, z, rx = 0, ry = 0, s = 16) { return this.add(new THREE.TorusGeometry(r, t, 6, s), color, x, y, z, rx, ry); }
  /**
   * Cut from a side view. `points` are [z, y] pairs round the outline.
   * @param {{x?: number, y?: number, z?: number, bevel?: number, curve?: boolean, rx?: number, ry?: number, rz?: number, holes?: number[][][]}} o
   */
  plate(points, width, color, { x = 0, y = 0, z = 0, bevel = Math.min(0.006, width * 0.3), curve = false, rx = 0, ry = 0, rz = 0, holes = [], steps = 4 } = {}) {
    const line = (list, Kind) => { const s = new Kind(); if (curve) { const all = new THREE.CatmullRomCurve3(list.map(([a, b]) => new THREE.Vector3(a, b, 0)), true, 'centripetal').getPoints(list.length * steps); s.setFromPoints(all.slice(0, -1).map((p) => new THREE.Vector2(p.x, p.y))); } else s.setFromPoints(list.map(([a, b]) => new THREE.Vector2(a, b))); return s; };
    const shape = line(points, THREE.Shape);
    shape.holes = holes.map((h) => new THREE.Path(h.map(([a, b]) => new THREE.Vector2(a, b))));
    const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.0005, width - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 4 });
    g.translate(0, 0, -(width - bevel * 2) / 2).rotateY(-Q);
    return this.add(g, color, x, y, z, rx, ry, rz);
  }
  /** Turned on a lathe. `points` are [radius, height] pairs; lies along Z when `flat`. */
  lathe(points, color, x = 0, y = 0, z = 0, { flat = false, s = 14, rx = 0, rz = 0 } = {}) { if (points.at(-1)[1] < points[0][1]) points = [...points].reverse(); // Top-down lists would come out inside-out.
    return this.add(new THREE.LatheGeometry(points.map(([a, b]) => new THREE.Vector2(a, b)), s), color, x, y, z, flat ? Q : rx, 0, rz); }
  /** A pipe, strap or wire through some points. */
  bend(points, r, color, { s = 6, n = points.length * 4, closed = false } = {}) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed), n, r, s, closed), color); }
  /** Left and right copies. */
  both(fn) { fn(-1); fn(1); return this; }
  /** A row of the same thing. */
  row(n, fn) { for (let i = 0; i < n; i++) fn(i, n > 1 ? i / (n - 1) : 0); return this; }
  done() { return mergeGeometries(this.list.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k); g.morphAttributes = {}; return g; })); }
}
