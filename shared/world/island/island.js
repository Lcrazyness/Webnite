// Puts the island together: terrain, places, trees and rocks, loot spots, collision and the bots' map.
import { createRandom } from '../../sim/random.js';
import { RAPIER } from '../physics.js';
import { NavGrid } from './navGrid.js';
import { Kit } from './kit.js';
import { buildPlaces } from './places.js';
import { finds } from './places2.js';
import { CELL, climate, FINDS, HALF, HOMES, N, noise, PLACES, SIZE, Terrain } from './terrain.js';

const BLOSSOM = ['#F59AB8', '#FFB6CC', '#FFD3E0'], FROSTED = ['#2F6B62', '#38786C', '#468A7A'];
const LEAVES = [['#4FA83D', '#63BC4A', '#7CCB58'], ['#3F9A46', '#58B052', '#74C464'], ['#E0A53A', '#EDBB4E', '#F4CB68']], PINES = [['#2F8052', '#3A925F', '#48A46D'], ['#2B7560', '#37876D', '#47997D']];
function cactus(kit, x, y, z, h) { const C = '#4E9A5A', no = { solid: false }; kit.at(x, y, z).begin('wood', 80, 'cactus').part('cylinder', [0.8, h, 0.8], 0, -0.3, 0, C).part('cylinder', [0.5, h * 0.4, 0.5], 1, h * 0.4, 0, C, no).part('box', [1.1, 0.45, 0.45], 0.55, h * 0.38, 0, C, no).part('cylinder', [0.5, h * 0.3, 0.5], -1, h * 0.55, 0, C, no).part('box', [1.1, 0.45, 0.45], -0.55, h * 0.53, 0, C, no); }
export const PIER = { x: 0, y: 3, z: -(HALF + 20), w: 44, d: 30 };

const PLOTS = [...HOMES, ...FINDS];
let cached;
/** The same island every match. Breaking and loot are per match. */
export function createIsland() {
  if (cached) return cached;
  const terrain = new Terrain(), kit = new Kit(), random = createRandom(77);
  buildPlaces(kit);
  FINDS.forEach((p, i) => { kit.at(p.x, p.y, p.z, i % 4); finds[i % finds.length](kit, createRandom(6100 + i * 7)); });
  const clear = (x, z, r) => PLACES.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + r) && PLOTS.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + r), wood = PLACES.find((p) => p.id === 'pines');
  const grid = 10.4;
  for (let x = -HALF + 20; x < HALF - 20; x += grid) for (let z = -HALF + 20; z < HALF - 20; z += grid) {
    const a = x + (random() - 0.5) * 6, b = z + (random() - 0.5) * 6, y = terrain.at(a, b), forest = noise(a / 60 + 20, b / 60), near = Math.hypot(a - wood.x, b - wood.z) < 80;
    if (y < 1.6 || !clear(a, b, 1) || terrain.slope(a, b) > 0.75 || terrain.road(a, b) > 0) continue;
    const roll = random(), { snow, dry, gold, bloom } = climate(a, b);
    if (dry > 0.5) {
      if (roll < 0.05) cactus(kit, a, y, b, 2.6 + random() * 2); else if (roll > 0.955) kit.rock(a, y, b, 0.8 + random() * 1.3, random() * 6, '#C98A5E', '#B5764C');
      if (roll > 0.94 && roll < 0.955) { kit.at(a, y, b); kit.spot('floor', 0, 0, 0); }
      continue;
    }
    if (roll < (near ? 0.62 : forest > 0.58 ? 0.42 : 0.07)) {
      const white = snow > 0.5, pine = white || (bloom < 0.5 && (near || y > 17 || noise(a / 40, b / 40 + 50) > 0.6)), tone = white ? FROSTED : bloom > 0.5 && random() < 0.8 ? BLOSSOM : pine ? PINES[Math.floor(random() * 2)] : LEAVES[random() < (gold > 0.5 ? 0.75 : 0.08) ? 2 : Math.floor(random() * 2)];
      kit.tree(pine ? 'pine' : 'oak', a, y, b, 0.85 + random() * 0.55, tone, white);
    } else if (roll > 0.972) kit.rock(a, y, b, 0.7 + random() * 0.9, random() * 6, undefined, undefined, snow > 0.5);
    else if (roll > 0.966) { kit.at(a, y, b); kit.spot('chest', 0, 0, 0, random() * 6); kit.crate(1.6, 0.4); } else if (roll > 0.95) { kit.at(a, y, b); kit.spot('floor', 0, 0, 0); }
  }
  kit.at(PIER.x, PIER.y, PIER.z);
  kit.begin('wood', 1e9, 'floor').part('box', [PIER.w, 0.6, PIER.d], 0, -0.6, 0, '#B98A55');
  for (const s of [-1, 1]) kit.begin('wood', 1e9, 'rail').part('box', [PIER.w, 1.1, 0.3], 0, 0, (s * PIER.d) / 2, '#7A5634').part('box', [0.3, 1.1, PIER.d], (s * PIER.w) / 2, 0, 0, '#7A5634');
  for (let i = 0; i < 6; i++) kit.begin('wood', 1e9, 'post').part('box', [0.8, 14, 0.8], -20 + i * 8, -14.6, -13, '#7A5634').part('box', [0.8, 14, 0.8], -20 + i * 8, -14.6, 13, '#7A5634');
  kit.crate(-15, 8); kit.crate(-13.6, 8); kit.crate(14, -8);

  const nav = new NavGrid(terrain, kit.parts);
  cached = { terrain, parts: kit.parts, things: kit.things, spots: kit.spots, places: PLACES, nav, water: 0, boxes: [] };
  return cached;
}

const spin = (yaw, pitch) => { const a = pitch / 2, b = yaw / 2; return { x: Math.sin(a) * Math.cos(b), y: Math.cos(a) * Math.sin(b), z: -Math.sin(a) * Math.sin(b), w: Math.cos(a) * Math.cos(b) }; };

/** A ball of 42 corners, and the drawn rock (render/island.js bends it the same way), so shots stop where the stone is. */
const BALL = (() => {
  const t = (1 + Math.sqrt(5)) / 2, v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]], all = [...v];
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) if (Math.hypot(...v[i].map((x, k) => x - v[j][k])) < 2.01) all.push(v[i].map((x, k) => (x + v[j][k]) / 2));
  return all.flatMap((p) => { const l = Math.hypot(...p) * 2; return p.map((n) => n / l); });
})();
const BOULDER = BALL.map((v, i) => { const [x, y, z] = BALL.slice(i - (i % 3), i - (i % 3) + 3); return v * (0.82 + 0.3 * Math.abs(Math.sin(x * 9 + y * 13 + z * 7))); });

function solid({ shape, size: [w, h, d] }) {
  const C = RAPIER.ColliderDesc;
  if (shape === 'cylinder' || shape === 'trunk') return C.cylinder(h / 2, w / 2);
  if (shape === 'wedge') return C.convexHull(new Float32Array([-w / 2, -h / 2, -d / 2, w / 2, -h / 2, -d / 2, -w / 2, -h / 2, d / 2, w / 2, -h / 2, d / 2, 0, h / 2, -d / 2, 0, h / 2, d / 2]));
  if (shape === 'spire') return C.cone(h / 2, w / 2);
  if (shape === 'blob') return C.convexHull(Float32Array.from(BALL, (v, i) => v * [w, h, d][i % 3]));
  if (shape === 'rock') return C.convexHull(Float32Array.from(BOULDER, (v, i) => v * [w, h, d][i % 3]));
  return C.cuboid(w / 2, h / 2, d / 2);
}

/**
 * Add the island to a physics world.
 * @param {Map<number, object>} owners Filled with collider handle to thing, so shots know what they hit.
 * @returns {{index: number, hp: number, most: number, mat: string, kind: string, colliders: object[], x: number, y: number, z: number}[]} this match's breakable things
 */
export function addIsland(world, island, owners) {
  const flipped = new Float32Array((N + 1) * (N + 1));
  // Rapier stores columns along X and rows along Z.
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) flipped[i * (N + 1) + j] = island.terrain.heights[j * (N + 1) + i];
  world.createCollider(RAPIER.ColliderDesc.heightfield(N, N, flipped, { x: SIZE, y: 1, z: SIZE }));
  const things = island.things.map((t, index) => ({ index, hp: t.hp, most: t.hp, mat: t.mat, kind: t.kind, colliders: [], x: t.x, y: t.y, z: t.z, broken: false }));
  for (const part of island.parts) {
    if (!part.solid) continue;
    const c = world.createCollider(solid(part).setTranslation(...part.at).setRotation(spin(part.yaw, part.pitch)));
    things[part.thing].colliders.push(c);
    owners.set(c.handle, things[part.thing]);
  }
  world.step();
  return things;
}
export { CELL, HALF, N, SIZE };
