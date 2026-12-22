// The shape of the island: one height grid that physics, drawing, bots and the map all share.
// North is +Z and east is -X, because yaw 0 looks along +Z with -X on the right.
import { clamp, lerp, smooth } from '../../sim/math.js';

export const SIZE = 640, CELL = 4, N = SIZE / CELL, HALF = SIZE / 2;

const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = smooth(x - i), v = smooth(z - j);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
const rough = (x, z) => noise(x / 90, z / 90) * 0.6 + noise(x / 38 + 9, z / 38) * 0.28 + noise(x / 16, z / 16 + 5) * 0.12;

/** Named places. `y` is the level ground they stand on, `r` its radius. */
export const PLACES = [
  { id: 'clockwork', name: 'Clockwork Square', x: 0, z: 10, r: 58, y: 9 },
  { id: 'gutter', name: 'Gutter Market', x: 150, z: 60, r: 42, y: 7 },
  { id: 'docks', name: 'Copper Docks', x: 205, z: -95, r: 38, y: 3 },
  { id: 'ribs', name: 'Rib Yard', x: -45, z: -205, r: 46, y: 4 },
  { id: 'glass', name: 'Glasshouses', x: -160, z: -75, r: 42, y: 8 },
  { id: 'cliff', name: 'Candle Cliff', x: -165, z: 160, r: 26, y: 38, fall: 72 },
  { id: 'ruins', name: 'Sunken Athenaeum', x: 55, z: 200, r: 40, y: 5 },
  { id: 'pines', name: 'Pinefall', x: 85, z: -90, r: 30, y: 12 },
  { id: 'barrow', name: 'Barrow Farm', x: -65, z: 105, r: 32, y: 10 },
  { id: 'row', name: 'Kelp Row', x: -205, z: 30, r: 34, y: 5 },
];
const LAKE = { x: 62, z: -28, r: 30 };
const ROADS = [['clockwork', 'gutter'], ['gutter', 'docks'], ['clockwork', 'pines'], ['pines', 'docks'], ['pines', 'ribs'], ['clockwork', 'glass'], ['glass', 'ribs'], ['glass', 'row'], ['clockwork', 'barrow'], ['barrow', 'ruins'], ['barrow', 'cliff'], ['row', 'cliff'], ['gutter', 'ruins']]
  .map((ids) => ids.map((id) => PLACES.find((p) => p.id === id)));

/** Distance to a line between two points. */
function toLine(x, z, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
  // Roads wander a little.
  const bend = Math.sin(t * Math.PI) * Math.sin(t * 9 + a.x) * 7, l = Math.hypot(dx, dz);
  return Math.hypot(x - a.x - dx * t - (dz / l) * bend, z - a.z - dz * t + (dx / l) * bend);
}

function shape(x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x), coast = 268 + (noise(Math.cos(a) * 2.2 + 7, Math.sin(a) * 2.2 + 3) - 0.5) * 60;
  const inland = clamp((coast - r) / 70, -1, 1);
  let y = inland > 0 ? 1.2 + inland * 4 + rough(x, z) * 17 * smooth(inland * 1.2) - 3 * smooth(inland) : 1.2 + inland * 26;
  // Candle Cliff's mountain, and a lower ridge in the south west.
  const peak = Math.hypot(x + 165, z - 160);
  y += 32 * smooth(1 - peak / 118) * (0.85 + 0.3 * noise(x / 14, z / 14)) * smooth(inland * 3);
  y += 20 * smooth(1 - Math.hypot((x - 140) / 1.5, z + 15) / 34) * smooth(inland * 3);
  const lake = Math.hypot(x - LAKE.x, z - LAKE.z) / LAKE.r;
  if (lake < 1.5) y = lerp(-5, y, smooth(clamp((lake - 0.45) / 1.05, 0, 1)));
  for (const p of PLACES) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r + (p.fall ?? 34)) y = lerp(p.y, y, smooth((d - p.r) / (p.fall ?? 34)));
  }
  return y;
}

export class Terrain {
  constructor() {
    this.heights = new Float32Array((N + 1) * (N + 1));
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) this.heights[j * (N + 1) + i] = shape(i * CELL - HALF, j * CELL - HALF);
  }

  /** Ground height, on the same triangles physics uses. */
  at(x, z) {
    const u = clamp((x + HALF) / CELL, 0, N - 0.0001), v = clamp((z + HALF) / CELL, 0, N - 0.0001), i = Math.floor(u), j = Math.floor(v), h = this.heights, o = j * (N + 1) + i;
    const fx = u - i, fz = v - j, a = h[o], b = h[o + 1], c = h[o + N + 1], d = h[o + N + 2];
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }

  /** Rise over run. */
  slope(x, z) { return Math.hypot(this.at(x + 1.5, z) - this.at(x - 1.5, z), this.at(x, z + 1.5) - this.at(x, z - 1.5)) / 3; }

  /** 0 off the road, up to 1 on it. */
  road(x, z) { let d = 99; for (const [a, b] of ROADS) d = Math.min(d, toLine(x, z, a, b)); return clamp(3.6 - d, 0, 1); }

  placeAt(x, z) { return PLACES.find((p) => Math.hypot(x - p.x, z - p.z) < p.r + 8) ?? null; }
}
