// The shape of the island: one height grid that physics, drawing, bots and the map all share.
// North is +Z and east is -X, because yaw 0 looks along +Z with -X on the right.
import { clamp, lerp, smooth } from '../../sim/math.js';
import { createRandom } from '../../sim/random.js';

export const SIZE = 2488, CELL = 4, N = SIZE / CELL, HALF = SIZE / 2;

const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = smooth(x - i), v = smooth(z - j);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
const rough = (x, z) => noise(x / 90, z / 90) * 0.6 + noise(x / 38 + 9, z / 38) * 0.28 + noise(x / 16, z / 16 + 5) * 0.12;

/** Named places. `y` is the level ground they stand on, `r` its radius. */
export const PLACES = [
  { id: 'clockwork', name: 'Clockwork Square', x: 0, z: 28, r: 58, y: 9 },
  { id: 'gutter', name: 'Gutter Market', x: 418, z: 167, r: 42, y: 7 },
  { id: 'docks', name: 'Copper Docks', x: 612, z: -284, r: 38, y: 3 },
  { id: 'ribs', name: 'Rib Yard', x: -139, z: -632, r: 46, y: 4 },
  { id: 'glass', name: 'Glasshouses', x: -445, z: -209, r: 42, y: 8 },
  { id: 'cliff', name: 'Candle Cliff', x: -489, z: 475, r: 26, y: 38, fall: 72 },
  { id: 'ruins', name: 'Sunken Athenaeum', x: 171, z: 621, r: 40, y: 5 },
  { id: 'pines', name: 'Pinefall', x: 237, z: -251, r: 30, y: 12 },
  { id: 'barrow', name: 'Barrow Farm', x: -181, z: 292, r: 32, y: 10 },
  { id: 'row', name: 'Kelp Row', x: -640, z: 94, r: 34, y: 5 },
  { id: 'wheel', name: 'Lantern Pier', x: 665, z: 38, r: 36, y: 4 },
  { id: 'fort', name: 'Foghorn Fort', x: 466, z: 466, r: 38, y: 11 },
  { id: 'mill', name: 'Windmill Rise', x: 136, z: 334, r: 32, y: 15 },
  { id: 'quarry', name: 'Slate Quarry', x: 411, z: -501, r: 38, y: 5 },
  { id: 'salt', name: 'Saltworks', x: 146, z: -543, r: 34, y: 6 },
  { id: 'orchard', name: 'Amber Orchard', x: -379, z: -438, r: 40, y: 9 },
  { id: 'star', name: 'Stargazer Hill', x: -306, z: 38, r: 25, y: 27, fall: 58 },
  { id: 'motel', name: 'Tidewater Motel', x: -108, z: 581, r: 34, y: 6 },
  { id: 'depot', name: 'Junction Depot', x: -73, z: -264, r: 38, y: 8 },
  { id: 'camp', name: 'Driftwood Camp', x: -372, z: 261, r: 26, y: 12 },
  { id: 'arena', name: 'Brass Colosseum', x: 432, z: -96, r: 40, y: 9 },
  { id: 'steam', name: 'Steamworks', x: 240, z: 12, r: 36, y: 10 },
  { id: 'lodge', name: 'Frostpeak Lodge', x: -288, z: 474, r: 34, y: 19, fall: 52 },
  { id: 'lane', name: 'Maple Lane', x: -240, z: -144, r: 40, y: 9 },
  { id: 'echo', name: 'Echo Dishes', x: -30, z: -456, r: 34, y: 14 },
  { id: 'crane', name: 'Skyline Yard', x: -480, z: -12, r: 34, y: 8 },
  { id: 'gulch', name: 'Dusty Gulch', x: 414, z: -306, r: 38, y: 8 },
  { id: 'keep', name: 'Crown Keep', x: -36, z: 408, r: 42, y: 12 },
  { id: 'field', name: 'Gull Airfield', x: 276, z: 456, r: 50, y: 7 },
  { id: 'wreck', name: 'Broken Galleon', x: -546, z: 252, r: 34, y: 4 },
  { id: 'reed', name: 'Reed Hollow', x: 84, z: -162, r: 30, y: 6 },
  { id: 'track', name: 'Thunder Track', x: -18, z: 228, r: 48, y: 10 },
  { id: 'garden', name: 'Lantern Garden', x: -204, z: -390, r: 36, y: 11 },
  { id: 'titan', name: "Titan's Rest", x: 234, z: 192, r: 28, y: 14 },
  { id: 'village', name: 'Cobble End', x: -742, z: -222, r: 36, y: 7 },
  { id: 'mall', name: 'Arcade Mall', x: 723, z: 316, r: 38, y: 7 },
  { id: 'igloo', name: 'Snowglobe Village', x: -335, z: 730, r: 36, y: 9 },
  { id: 'logging', name: 'Sawdust Mill', x: -640, z: -483, r: 36, y: 9 },
  { id: 'farm', name: 'Sunflower Acres', x: -411, z: -695, r: 38, y: 8 },
  { id: 'gas', name: 'Last Stop', x: 307, z: -740, r: 34, y: 7 },
  { id: 'port', name: 'Cargo Point', x: 63, z: -808, r: 36, y: 4 },
  { id: 'light', name: 'Gullwatch Light', x: -7, z: 808, r: 36, y: 6 },
  { id: 'temple', name: 'Blossom Steps', x: 423, z: 693, r: 36, y: 8 },
  { id: 'solar', name: 'Sunray Fields', x: 805, z: -153, r: 38, y: 7 },
  { id: 'mine', name: 'Coldcut Mine', x: -699, z: 421, r: 36, y: 12 },
  { id: 'oasis', name: 'Mirage Oasis', x: 637, z: -523, r: 36, y: 7 },
  { id: 'huts', name: 'Palm Shacks', x: -815, z: -21, r: 34, y: 4 },
  { id: 'cove', name: "Smuggler's Cove", x: -800, z: 219, r: 34, y: 4 },
  { id: 'petal', name: 'Petal Village', x: 664, z: 509, r: 36, y: 8 },
  { id: 'ski', name: 'Slalom Slopes', x: -528, z: 656, r: 36, y: 14 },
  { id: 'school', name: 'Inkwell Academy', x: 189, z: 822, r: 36, y: 6 },
  { id: 'pyramid', name: 'The Sandglass', x: 495, z: -677, r: 40, y: 8 },
  { id: 'turbine', name: 'Turbine Point', x: -240, z: -810, r: 34, y: 7 },
  { id: 'resort', name: 'Coral Resort', x: 829, z: 157, r: 36, y: 5 },
  { id: 'bones', name: 'The Boneyard', x: 786, z: -330, r: 36, y: 7 },
  { id: 'suburb', name: 'Pepper Park', x: -188, z: 832, r: 36, y: 6 },
  // A new outer ring, connected to the old roads and to one another.
  { id: 'glasswing', name: 'Glasswing Point', x: 900, z: 0, r: 38, y: 7 },
  { id: 'sunspire', name: 'Sunspire Heights', x: 450, z: 779, r: 38, y: 10 },
  { id: 'frostreach', name: 'Frostreach Camp', x: -450, z: 779, r: 38, y: 10 },
  { id: 'westwatch', name: 'Westwatch Ruins', x: -900, z: 0, r: 38, y: 8 },
  { id: 'ironwood', name: 'Ironwood Crossing', x: -450, z: -779, r: 38, y: 8 },
  { id: 'redrock', name: 'Redrock Basin', x: 450, z: -779, r: 38, y: 7 },
];
const at = (id) => PLACES.find((p) => p.id === id);
const LAKE = { x: 172, z: -78, r: 58 }, COAST = 1048;
const ROADS = [['clockwork', 'gutter'], ['gutter', 'wheel'], ['wheel', 'docks'], ['clockwork', 'pines'], ['pines', 'docks'], ['pines', 'depot'], ['clockwork', 'depot'], ['depot', 'ribs'], ['depot', 'glass'], ['depot', 'salt'], ['salt', 'quarry'], ['quarry', 'docks'], ['salt', 'ribs'], ['ribs', 'orchard'], ['orchard', 'glass'], ['glass', 'row'], ['clockwork', 'star'], ['star', 'row'], ['clockwork', 'barrow'], ['clockwork', 'mill'], ['barrow', 'camp'], ['camp', 'cliff'], ['barrow', 'motel'], ['motel', 'ruins'], ['mill', 'ruins'], ['mill', 'fort'], ['fort', 'gutter'], ['row', 'camp'], ['wheel', 'arena'], ['arena', 'gulch'], ['gulch', 'docks'], ['gulch', 'quarry'], ['arena', 'steam'], ['steam', 'clockwork'], ['steam', 'titan'], ['titan', 'fort'], ['titan', 'mill'], ['mill', 'field'], ['field', 'fort'], ['field', 'ruins'], ['keep', 'motel'], ['keep', 'barrow'], ['keep', 'lodge'], ['lodge', 'cliff'], ['track', 'clockwork'], ['track', 'mill'], ['track', 'barrow'], ['wreck', 'row'], ['wreck', 'camp'], ['crane', 'row'], ['crane', 'star'], ['crane', 'glass'], ['lane', 'star'], ['lane', 'depot'], ['lane', 'glass'], ['garden', 'orchard'], ['garden', 'echo'], ['garden', 'lane'], ['echo', 'salt'], ['echo', 'depot'], ['reed', 'pines'], ['reed', 'depot'], ['reed', 'clockwork'], ['village', 'glass'], ['village', 'huts'], ['village', 'logging'], ['huts', 'row'], ['huts', 'cove'], ['cove', 'wreck'], ['cove', 'mine'], ['mine', 'cliff'], ['mine', 'ski'], ['ski', 'igloo'], ['ski', 'cliff'], ['igloo', 'lodge'], ['igloo', 'suburb'], ['suburb', 'motel'], ['suburb', 'light'], ['light', 'school'], ['school', 'ruins'], ['school', 'temple'], ['temple', 'field'], ['temple', 'petal'], ['petal', 'fort'], ['petal', 'mall'], ['mall', 'gutter'], ['mall', 'resort'], ['resort', 'wheel'], ['resort', 'solar'], ['solar', 'arena'], ['solar', 'bones'], ['bones', 'docks'], ['bones', 'oasis'], ['oasis', 'quarry'], ['oasis', 'pyramid'], ['pyramid', 'gas'], ['pyramid', 'quarry'], ['gas', 'salt'], ['gas', 'port'], ['port', 'ribs'], ['port', 'turbine'], ['turbine', 'farm'], ['turbine', 'ribs'], ['farm', 'orchard'], ['farm', 'logging'], ['logging', 'orchard'],
  ['glasswing', 'resort'], ['glasswing', 'solar'], ['glasswing', 'sunspire'], ['sunspire', 'school'], ['sunspire', 'temple'], ['sunspire', 'frostreach'],
  ['frostreach', 'igloo'], ['frostreach', 'suburb'], ['frostreach', 'westwatch'], ['westwatch', 'huts'], ['westwatch', 'cove'], ['westwatch', 'ironwood'],
  ['ironwood', 'farm'], ['ironwood', 'turbine'], ['ironwood', 'redrock'], ['redrock', 'gas'], ['redrock', 'pyramid'], ['redrock', 'glasswing']]
  .map((ids) => ids.map(at));

/** The roads that come near a 64 m square, so each lookup checks two or three instead of sixty. */
const LOT = 64, lots = new Map();
function roadsNear(x, z) {
  const i = Math.floor(x / LOT), j = Math.floor(z / LOT), key = i * 1000 + j;
  if (!lots.has(key)) lots.set(key, ROADS.filter(([a, b]) => toLine((i + 0.5) * LOT, (j + 0.5) * LOT, a, b) < LOT * 0.71 + 40));
  return lots.get(key);
}

/** How snowy and how dry the ground is here, 0 to 1, with a ragged edge. */
export function climate(x, z) {
  const jag = (noise(x / 34 + 3, z / 34) - 0.5) * 70, k = (cx, cz, r) => clamp((r - Math.hypot(x - cx, z - cz) + jag) / 14, 0, 1);
  return { snow: k(-480, 600, 325), dry: k(570, -500, 325), gold: k(-350, -520, 300), bloom: k(610, 610, 265) };
}

/** Distance to a line between two points. */
function toLine(x, z, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
  // Roads wander a little.
  const bend = Math.sin(t * Math.PI) * Math.sin(t * 9 + a.x) * 7, l = Math.hypot(dx, dz);
  return Math.hypot(x - a.x - dx * t - (dz / l) * bend, z - a.z - dz * t + (dx / l) * bend);
}

/** Ridges and peaks between the places: middle, half widths, height. */
const HILLS = [[380, 40, 70, 46, 30], [-190, -300, 48, 70, 26], [-150, 545, 80, 60, 44], [-420, 370, 60, 60, 34], [330, -400, 60, 44, 24], [110, 440, 50, 70, 26], [-360, -250, 60, 60, 28], [530, 230, 50, 70, 26], [-560, -170, 56, 60, 30], [90, -330, 60, 40, 22], [-130, 120, 46, 40, 20], [380, 330, 44, 40, 24], [-600, 40, 50, 80, 30], [-690, -350, 60, 60, 32], [-530, -590, 60, 50, 26], [-90, -720, 60, 40, 22], [190, -660, 60, 50, 26], [400, -620, 50, 40, 28], [700, -420, 60, 50, 30], [690, -40, 46, 80, 26], [610, 410, 60, 44, 28], [540, 600, 70, 60, 36], [300, 740, 60, 50, 24], [90, 730, 50, 40, 20], [-250, 640, 60, 60, 38], [-620, 540, 60, 60, 46], [-600, 330, 50, 40, 26], [-430, 620, 50, 60, 40]];

function wild(x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x), coast = COAST + (noise(Math.cos(a) * 3.2 + 7, Math.sin(a) * 3.2 + 3) - 0.5) * 120;
  const inland = clamp((coast - r) / 70, -1, 1);
  let y = inland > 0 ? 1.2 + inland * 4 + rough(x, z) * 17 * smooth(inland * 1.2) - 3 * smooth(inland) : 1.2 + inland * 26;
  // Candle Cliff's mountain, and two lower ridges.
  const cliff = PLACES[5], peak = Math.hypot(x - cliff.x, z - cliff.z);
  y += 32 * smooth(1 - peak / 150) * (0.85 + 0.3 * noise(x / 14, z / 14)) * smooth(inland * 3);
  let pass = null; // Roads cut a pass through a hill.
  for (const [cx, cz, rx, rz, h] of HILLS) { const d = Math.hypot((x - cx) / rx, (z - cz) / rz); if (d < 1) { pass ??= 0.22 + 0.78 * smooth((Math.min(99, ...roadsNear(x, z).map(([a, b]) => toLine(x, z, a, b))) - 5) / 34); y += h * pass * smooth(1 - d) * (0.8 + 0.4 * noise(x / 18, z / 18)) * smooth(inland * 3); } }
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
  for (let i = 0; i < 16000 && HOMES.length < 100; i++) {
    const a = random() * Math.PI * 2, r = Math.sqrt(random()) * (COAST - 50), x = Math.round(Math.sin(a) * r), z = Math.round(Math.cos(a) * r), y = wild(x, z);
    if (y < 3.5 || y > 21 || !gap(PLACES, x, z, 26) || !gap(HOMES, x, z, 48) || Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 24) continue;
    const near = Math.min(...[...roadsNear(x, z), [PLACES[0], PLACES[1]]].map(([p, q]) => toLine(x, z, p, q)));
    if (near < 15 || near > 34 || Math.abs(wild(x + 8, z) - wild(x - 8, z)) + Math.abs(wild(x, z + 8) - wild(x, z - 8)) > 5) continue;
    HOMES.push({ x, z, y, r: 9 });
  }
}

/** Small finds (a well, a camp, a ruin) that fill the open ground between places and homes. */
export const FINDS = [];
{
  const random = createRandom(331), gap = (list, x, z, more) => list.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + more);
  for (let i = 0; i < 9000 && FINDS.length < 120; i++) {
    const a = random() * Math.PI * 2, r = Math.sqrt(random()) * (COAST - 30), x = Math.round(Math.sin(a) * r), z = Math.round(Math.cos(a) * r), y = wild(x, z);
    if (y < 2.6 || y > 26 || !gap(PLACES, x, z, 34) || !gap(HOMES, x, z, 34) || !gap(FINDS, x, z, 52) || Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 16) continue;
    if (Math.min(99, ...roadsNear(x, z).map(([p, q]) => toLine(x, z, p, q))) < 14 || Math.abs(wild(x + 6, z) - wild(x - 6, z)) + Math.abs(wild(x, z + 6) - wild(x, z - 6)) > 4.5) continue;
    FINDS.push({ x, z, y, r: 7 });
  }
}
const PLOTS = [...HOMES, ...FINDS];

const plots = new Map();
for (const p of PLOTS) for (let i = Math.floor((p.x - 23) / LOT); i <= Math.floor((p.x + 23) / LOT); i++) for (let j = Math.floor((p.z - 23) / LOT); j <= Math.floor((p.z + 23) / LOT); j++) { const key = i * 1000 + j; if (!plots.has(key)) plots.set(key, []); plots.get(key).push(p); }
const NONE = [], plotsNear = (x, z) => plots.get(Math.floor(x / LOT) * 1000 + Math.floor(z / LOT)) ?? NONE;

function shape(x, z) {
  let y = wild(x, z);
  for (const p of plotsNear(x, z)) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx) < 23 && Math.abs(dz) < 23) { const d = Math.hypot(dx, dz); if (d < 23) y = lerp(p.y, y, smooth(Math.max(0, d - p.r) / 14)); } }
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
  road(x, z) { let d = 99; for (const [a, b] of roadsNear(x, z)) if (x > Math.min(a.x, b.x) - 14 && x < Math.max(a.x, b.x) + 14 && z > Math.min(a.z, b.z) - 14 && z < Math.max(a.z, b.z) + 14) d = Math.min(d, toLine(x, z, a, b)); return clamp(3.6 - d, 0, 1); }

  placeAt(x, z) { return PLACES.find((p) => Math.hypot(x - p.x, z - p.z) < p.r + 8) ?? null; }
}
