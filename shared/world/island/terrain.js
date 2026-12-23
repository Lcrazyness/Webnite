// The shape of the island: one height grid that physics, drawing, bots and the map all share.
// North is +Z and east is -X, because yaw 0 looks along +Z with -X on the right.
import { clamp, lerp, smooth } from '../../sim/math.js';
import { createRandom } from '../../sim/random.js';

export const SIZE = 1024, CELL = 4, N = SIZE / CELL, HALF = SIZE / 2;

const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = smooth(x - i), v = smooth(z - j);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
const rough = (x, z) => noise(x / 90, z / 90) * 0.6 + noise(x / 38 + 9, z / 38) * 0.28 + noise(x / 16, z / 16 + 5) * 0.12;

/** Named places. `y` is the level ground they stand on, `r` its radius. */
export const PLACES = [
  { id: 'clockwork', name: 'Clockwork Square', x: 0, z: 16, r: 58, y: 9 },
  { id: 'gutter', name: 'Gutter Market', x: 240, z: 96, r: 42, y: 7 },
  { id: 'docks', name: 'Copper Docks', x: 352, z: -163, r: 38, y: 3 },
  { id: 'ribs', name: 'Rib Yard', x: -80, z: -363, r: 46, y: 4 },
  { id: 'glass', name: 'Glasshouses', x: -256, z: -120, r: 42, y: 8 },
  { id: 'cliff', name: 'Candle Cliff', x: -281, z: 273, r: 26, y: 38, fall: 72 },
  { id: 'ruins', name: 'Sunken Athenaeum', x: 98, z: 357, r: 40, y: 5 },
  { id: 'pines', name: 'Pinefall', x: 136, z: -144, r: 30, y: 12 },
  { id: 'barrow', name: 'Barrow Farm', x: -104, z: 168, r: 32, y: 10 },
  { id: 'row', name: 'Kelp Row', x: -368, z: 54, r: 34, y: 5 },
  { id: 'wheel', name: 'Lantern Pier', x: 382, z: 22, r: 36, y: 4 },
  { id: 'fort', name: 'Foghorn Fort', x: 268, z: 268, r: 38, y: 11 },
  { id: 'mill', name: 'Windmill Rise', x: 78, z: 192, r: 32, y: 15 },
  { id: 'quarry', name: 'Slate Quarry', x: 236, z: -288, r: 38, y: 5 },
  { id: 'salt', name: 'Saltworks', x: 84, z: -312, r: 34, y: 6 },
  { id: 'orchard', name: 'Amber Orchard', x: -218, z: -252, r: 40, y: 9 },
  { id: 'star', name: 'Stargazer Hill', x: -176, z: 22, r: 25, y: 27, fall: 58 },
  { id: 'motel', name: 'Tidewater Motel', x: -62, z: 334, r: 34, y: 6 },
  { id: 'depot', name: 'Junction Depot', x: -42, z: -152, r: 38, y: 8 },
  { id: 'camp', name: 'Driftwood Camp', x: -214, z: 150, r: 26, y: 12 },
];
const at = (id) => PLACES.find((p) => p.id === id);
const LAKE = { x: 99, z: -45, r: 40 }, COAST = 430;
const ROADS = [['clockwork', 'gutter'], ['gutter', 'wheel'], ['wheel', 'docks'], ['clockwork', 'pines'], ['pines', 'docks'], ['pines', 'depot'], ['clockwork', 'depot'], ['depot', 'ribs'], ['depot', 'glass'], ['depot', 'salt'], ['salt', 'quarry'], ['quarry', 'docks'], ['salt', 'ribs'], ['ribs', 'orchard'], ['orchard', 'glass'], ['glass', 'row'], ['clockwork', 'star'], ['star', 'row'], ['clockwork', 'barrow'], ['clockwork', 'mill'], ['barrow', 'camp'], ['camp', 'cliff'], ['barrow', 'motel'], ['motel', 'ruins'], ['mill', 'ruins'], ['mill', 'fort'], ['fort', 'gutter'], ['row', 'camp']]
  .map((ids) => ids.map(at));

/** Distance to a line between two points. */
function toLine(x, z, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
  // Roads wander a little.
  const bend = Math.sin(t * Math.PI) * Math.sin(t * 9 + a.x) * 7, l = Math.hypot(dx, dz);
  return Math.hypot(x - a.x - dx * t - (dz / l) * bend, z - a.z - dz * t + (dx / l) * bend);
}

function wild(x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x), coast = COAST + (noise(Math.cos(a) * 2.6 + 7, Math.sin(a) * 2.6 + 3) - 0.5) * 70;
  const inland = clamp((coast - r) / 70, -1, 1);
  let y = inland > 0 ? 1.2 + inland * 4 + rough(x, z) * 17 * smooth(inland * 1.2) - 3 * smooth(inland) : 1.2 + inland * 26;
  // Candle Cliff's mountain, and two lower ridges.
  const cliff = PLACES[5], peak = Math.hypot(x - cliff.x, z - cliff.z);
  y += 32 * smooth(1 - peak / 118) * (0.85 + 0.3 * noise(x / 14, z / 14)) * smooth(inland * 3);
  y += 24 * smooth(1 - Math.hypot((x - 232) / 1.6, z + 28) / 44) * smooth(inland * 3);
  y += 18 * smooth(1 - Math.hypot(x + 128, (z + 262) / 1.5) / 40) * smooth(inland * 3);
  const lake = Math.hypot(x - LAKE.x, z - LAKE.z) / LAKE.r;
  if (lake < 1.5) y = lerp(-5, y, smooth(clamp((lake - 0.45) / 1.05, 0, 1)));
  for (const p of PLACES) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r + (p.fall ?? 34)) y = lerp(p.y, y, smooth((d - p.r) / (p.fall ?? 34)));
  }
  return y;
}

/** Lone houses between the named places, each on its own small level plot. */
export const HOMES = [];
{
  const random = createRandom(905), gap = (list, x, z, more) => list.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + more);
  for (let i = 0; i < 4000 && HOMES.length < 22; i++) {
    const a = random() * Math.PI * 2, r = Math.sqrt(random()) * 372, x = Math.round(Math.sin(a) * r), z = Math.round(Math.cos(a) * r), y = wild(x, z);
    if (y < 3.5 || y > 21 || !gap(PLACES, x, z, 26) || !gap(HOMES, x, z, 48) || Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 24) continue;
    const near = Math.min(...ROADS.map(([p, q]) => toLine(x, z, p, q)));
    if (near < 15 || near > 34 || Math.abs(wild(x + 8, z) - wild(x - 8, z)) + Math.abs(wild(x, z + 8) - wild(x, z - 8)) > 5) continue;
    HOMES.push({ x, z, y, r: 9 });
  }
}

function shape(x, z) {
  let y = wild(x, z);
  for (const p of HOMES) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx) < 23 && Math.abs(dz) < 23) { const d = Math.hypot(dx, dz); if (d < 23) y = lerp(p.y, y, smooth(Math.max(0, d - p.r) / 14)); } }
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
  road(x, z) { let d = 99; for (const [a, b] of ROADS) if (x > Math.min(a.x, b.x) - 14 && x < Math.max(a.x, b.x) + 14 && z > Math.min(a.z, b.z) - 14 && z < Math.max(a.z, b.z) + 14) d = Math.min(d, toLine(x, z, a, b)); return clamp(3.6 - d, 0, 1); }

  placeAt(x, z) { return PLACES.find((p) => Math.hypot(x - p.x, z - p.z) < p.r + 8) ?? null; }
}
