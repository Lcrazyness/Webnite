// Draws the island: painted ground, thousands of parts in a handful of draw calls, and what breaks.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { climate, noise, SIZE, N, CELL, HALF } from '../../shared/world/island/terrain.js';
import { createRandom } from '../../shared/sim/random.js';
import { shapeOf } from './gear.js';
import { Meadow } from './meadow.js';
import { LAYER } from './surfaces.js';
import { toonMaterial } from './toon.js';
import { handheld } from '../core/device.js';

const PX = handheld ? 1536 : 2304, C = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const GRASS = [C('#6FBF4B'), C('#5FB045'), C('#83CC58')], SAND = C('#EBD9A0'), WET = C('#CDBB86'), ROCK = C('#9A9C98'), CLIFF = C('#7F8486'), ROAD = C('#C9AE84'), EDGE = C('#A98F68'), PAVE = C('#B9BDBC'), DIRT = C('#B4935E'), SNOW = C('#CDDCF0'), DUNE = C('#E3A765'), MESA = C('#C27A4C'), GOLD = [C('#C9B04A'), C('#B8A040'), C('#DCC25C')], DEEP = C('#2C86B5'), SHALLOW = C('#56BFD6'), SEA = C('#1F6A9A');
const REGION = 128;
const C2 = C('#F0C184'), PAVED = new Set(['clockwork', 'gutter', 'docks', 'ruins', 'wheel', 'fort', 'motel', 'depot', 'steam', 'crane', 'keep', 'echo', 'mall', 'gas', 'port', 'temple', 'solar', 'school', 'turbine', 'suburb']), SANDY = new Set(['ribs', 'salt', 'arena', 'gulch', 'wreck', 'oasis', 'huts', 'cove', 'pyramid', 'resort', 'bones']), EARTHY = new Set(['barrow', 'mill', 'camp', 'track', 'reed', 'village', 'logging', 'farm', 'mine', 'light']);
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/**
 * One painting of the ground. The terrain wears it, and the map is made from it.
 * `kinds` says what each spot is made of: dirt, sand or snow, rock, paving; what is left is grass.
 */
function paintGround(terrain, places) {
  const out = new Uint8Array(PX * PX * 4), kinds = new Uint8Array(PX * PX * 4), step = SIZE / PX;
  // Roads are slow to measure, so do it on a coarser grid and blend.
  const R = PX / 2, road = new Float32Array(R * R), LOT = 64, lots = Math.ceil(SIZE / LOT);
  for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) { const x = (i + 0.5) * (SIZE / R) - HALF, z = (j + 0.5) * (SIZE / R) - HALF; road[j * R + i] = terrain.at(x, z) > 0.5 ? terrain.road(x, z) : 0; }
  const near = Array.from({ length: lots * lots }, (_, o) => { const x = ((o % lots) + 0.5) * LOT - HALF, z = (Math.floor(o / lots) + 0.5) * LOT - HALF; return places.filter((p) => Math.hypot(x - p.x, z - p.z) < p.r + 56); });
  for (let j = 0; j < PX; j++) for (let i = 0; i < PX; i++) {
    const x = (i + 0.5) * step - HALF, z = (j + 0.5) * step - HALF, y = terrain.at(x, z), k = (j * PX + i) * 4;
    if (y < -1) { out[k] = WET[0]; out[k + 1] = WET[1]; out[k + 2] = WET[2]; out[k + 3] = 255; kinds[k + 1] = 255; continue; }
    const slope = y > 0 ? terrain.slope(x, z) : 0, n = noise(x / 22, z / 22), big = noise(x / 74 + 8, z / 74), fine = noise(x / 3.1 + 40, z / 3.1), tone = n * 0.45 + fine * 0.25 + big * 0.3, { snow, dry, gold, bloom } = climate(x, z);
    const greens = gold > 0.5 ? GOLD : GRASS;
    let c = tone < 0.42 ? mix(greens[1], greens[0], tone / 0.42 * 0.8) : mix(greens[0], greens[2], Math.min(1, (tone - 0.42) / 0.26)), kind = -1;
    // Worn, earthy patches keep meadows from looking like carpet.
    const bare = noise(x / 13 + 70, z / 13 + 20) * 0.7 + fine * 0.3; if (bare > 0.77) { c = mix(c, DIRT, 0.72); kind = 0; }
    if (bloom > 0.5) { if (fine > 0.6) c = mix(c, [250, 176, 200], n > 0.5 ? 0.75 : 0.35); }
    if (dry > 0.5) { c = mix(DUNE, C2, n * 0.8); kind = 1; }
    if (snow > 0.5 || y > 33 + fine * 4) { c = mix(SNOW, [174, 196, 226], n * 0.7); kind = 1; }
    if (slope > 0.62) { c = dry > 0.5 ? (fine > 0.5 ? MESA : mix(MESA, [255, 220, 180], 0.25)) : fine > 0.5 ? ROCK : CLIFF; kind = 2; }
    if (y < 2.2 + fine * 0.9) { c = y < 0.35 ? WET : SAND; kind = 1; }
    for (const p of near[Math.floor(j * step / LOT) * lots + Math.floor(i * step / LOT)]) {
      if (Math.hypot(x - p.x, z - p.z) > p.r - 3 + fine * 6 || slope > 0.5 || y < 1.4) continue;
      if (PAVED.has(p.id)) { c = mix(PAVE, [226, 222, 212], n * 0.7); kind = 3; } else if (SANDY.has(p.id)) { c = mix(SAND, DUNE, n * 0.35); kind = 1; } else if (EARTHY.has(p.id) && fine + n > 0.85) { c = mix(DIRT, ROAD, n * 0.6); kind = 0; } else if (p.id === 'quarry') { c = fine > 0.5 ? ROCK : DIRT; kind = fine > 0.5 ? 2 : 0; }
    }
    const u = Math.min(R - 1.001, Math.max(0, (i + 0.5) / 2 - 0.5)), v = Math.min(R - 1.001, Math.max(0, (j + 0.5) / 2 - 0.5)), a = Math.floor(u), b = Math.floor(v), fu = u - a, fv = v - b, o = b * R + a;
    const w = (road[o] * (1 - fu) + road[o + 1] * fu) * (1 - fv) + (road[o + R] * (1 - fu) + road[o + R + 1] * fu) * fv;
    if (w > 0.3 && y > 0.8) { c = w > 0.55 ? ROAD : EDGE; kind = 0; }
    out[k] = c[0]; out[k + 1] = c[1]; out[k + 2] = c[2]; out[k + 3] = 255;
    if (kind >= 0) kinds[k + kind] = 255;
  }
  return { out, kinds };
}

/** The map picture: the ground from above with shading, water and roofs. North (+Z) is up and east (-X) is right. */
function paintMap(island, ground) {
  const canvas = document.createElement('canvas'), S = handheld ? 1536 : 2048;
  canvas.width = canvas.height = S;
  const g = canvas.getContext('2d'), image = g.createImageData(S, S), { terrain } = island;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = HALF - (i + 0.5) * (SIZE / S), z = HALF - (j + 0.5) * (SIZE / S), y = terrain.at(x, z), k = (j * S + i) * 4;
    const px = Math.min(PX - 1, Math.floor(((x + HALF) / SIZE) * PX)), pz = Math.min(PX - 1, Math.floor(((z + HALF) / SIZE) * PX)), o = (pz * PX + px) * 4;
    const light = 1 + (terrain.at(x + 2, z - 2) - y) * 0.09;
    const c = y < 0 ? (y > -1.6 ? SHALLOW : y > -4.5 ? DEEP : SEA) : [ground[o] * light, ground[o + 1] * light, ground[o + 2] * light];
    image.data[k] = c[0]; image.data[k + 1] = c[1]; image.data[k + 2] = c[2]; image.data[k + 3] = 255;
  }
  g.putImageData(image, 0, 0);
  const s = S / SIZE;
  for (const p of island.parts) {
    if (p.shape === 'cone' || p.shape === 'blob') { g.fillStyle = p.color; g.beginPath(); g.arc((HALF - p.at[0]) * s, (HALF - p.at[2]) * s, p.size[0] * 0.42 * s, 0, 7); g.fill(); continue; }
    if (p.size[0] * p.size[2] < 9 || p.shape === 'trunk' || p.at[2] < -HALF) continue;
    g.save(); g.translate((HALF - p.at[0]) * s, (HALF - p.at[2]) * s); g.rotate(p.yaw); g.fillStyle = p.color; g.strokeStyle = 'rgba(15,30,45,.55)'; g.lineWidth = 0.8;
    g.fillRect((-p.size[0] / 2) * s, (-p.size[2] / 2) * s, p.size[0] * s, p.size[2] * s);
    if (p.shape === 'wedge') g.strokeRect((-p.size[0] / 2) * s, (-p.size[2] / 2) * s, p.size[0] * s, p.size[2] * s);
    g.restore();
  }
  return canvas;
}

function terrainMesh(terrain, texture, kinds) {
  const group = new THREE.Group(), material = toonMaterial({ surface: 'ground', kinds }), K = 32; // 18 x 18 pieces of one region each, so what is behind you is skipped.
  material.map = texture;
  for (let cj = 0; cj < N; cj += K) for (let ci = 0; ci < N; ci += K) {
    const at = [], uv = [], normal = [], index = [], V = K + 1;
    for (let j = 0; j <= K; j++) for (let i = 0; i <= K; i++) {
      const x = (ci + i) * CELL - HALF, z = (cj + j) * CELL - HALF, y = terrain.at(x, z), a = terrain.at(x + 2, z) - terrain.at(x - 2, z), b = terrain.at(x, z + 2) - terrain.at(x, z - 2), l = Math.hypot(a, 4, b);
      at.push(x, y, z); uv.push((ci + i) / N, (cj + j) / N); normal.push(-a / l, 4 / l, -b / l);
      if (i < K && j < K) { const o = j * V + i; index.push(o, o + V, o + 1, o + 1, o + V, o + V + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(at.length).fill(1), 3)); g.setIndex(index);
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = true;
    mesh.userData.region = `${ci / K} ${cj / K}`;
    group.add(mesh);
  }
  return group;
}

/** Unit shapes, a little darker at the foot so things sit on the ground. */
function unit(shape, rough = false) {
  if (shape.startsWith('sedan')) return shapeOf('vehicle', 'sedan', shape.slice(5)).clone().translate(0, -0.81, 0).scale(1 / 1.9, 1 / 1.62, 1 / 4.2);
  let g;
  if (shape === 'box') g = new THREE.BoxGeometry(1, 1, 1);
  else if (shape === 'cylinder') g = new THREE.CylinderGeometry(0.5, 0.5, 1, rough ? 8 : 14);
  else if (shape === 'trunk') g = new THREE.CylinderGeometry(0.36, 0.5, 1, rough ? 4 : 7, 1, true);
  else if (shape === 'cone') g = new THREE.ConeGeometry(0.5, 1, rough ? 5 : 9);
  else if (shape === 'spire') g = new THREE.ConeGeometry(0.5, 1, 12);
  else if (shape === 'blob') { g = mergeVertices(new THREE.IcosahedronGeometry(rough ? 0.54 : 0.5, rough ? 0 : 1).deleteAttribute('uv').deleteAttribute('normal')); g.computeVertexNormals(); } else if (shape === 'rock') { g = new THREE.IcosahedronGeometry(0.5, rough ? 0 : 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.82 + 0.3 * Math.abs(Math.sin(p.getX(i) * 9 + p.getY(i) * 13 + p.getZ(i) * 7)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } g.computeVertexNormals(); } else if (shape === 'wedge') {
    const v = [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0, 0.5, -0.5], [0, 0.5, 0.5]], f = [[0, 2, 5], [0, 5, 4], [1, 4, 5], [1, 5, 3], [0, 4, 1], [2, 3, 5], [0, 1, 3], [0, 3, 2]];
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(f.flat().flatMap((i) => v[i]), 3)); g.computeVertexNormals();
  }
  const p = g.attributes.position, tint = new Float32Array(p.count * 3), low = shape === 'blob' || shape === 'cone' ? 0.72 : shape === 'box' ? 0.86 : 0.78;
  for (let i = 0; i < p.count; i++) tint.fill(low + (1 - low) * (p.getY(i) + 0.5) + (shape === 'blob' || shape === 'cone' ? 0.08 : 0), i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  return g;
}

/** What a part looks like close up, or -1 for smooth. */
const SMOOTH = new Set(['glass', 'cart', 'lamp', 'pool', 'pond', 'snowman', 'cactus', 'reed', 'dish', 'lantern', 'scarecrow', 'drift', 'palm', 'fire', 'shade', 'sofa', 'pot', 'kitchen', 'icicle', 'sign', 'booth', 'rail', 'belt', 'chair', 'balloon', 'light', 'plane', 'tyres', 'horn', 'mast']);
function kindOf({ shape, size, color }, thing) {
  if (shape === 'blob' || shape === 'cone') return thing.kind === 'tree' ? LAYER.leaf : -1;
  if (shape === 'trunk') return thing.mat === 'wood' ? LAYER.bark : LAYER.plaster;
  if (shape === 'rock') return LAYER.rock;
  if (shape.startsWith('sedan') || SMOOTH.has(thing.kind) || Math.max(...size) < 0.7) return -1;
  if (shape === 'wedge' || shape === 'spire') return LAYER.shingle;
  if (thing.mat === 'wood') return LAYER.plank;
  if (thing.mat === 'metal') return thing.kind === 'floor' ? LAYER.pave : LAYER.metal;
  if (thing.kind === 'slab' || thing.kind === 'head' || thing.kind === 'hand' || thing.kind === 'knee') return LAYER.rock;
  if (thing.kind === 'floor' || thing.kind === 'pillar') return LAYER.pave;
  const n = parseInt(color.slice(1), 16), light = ((n >> 16) + ((n >> 8) & 255) + (n & 255)) / 765;
  return light > 0.86 ? LAYER.plaster : LAYER.brick;
}

/** Heaps of white puffs high over the sea and the island. */
function clouds() {
  const random = createRandom(411), bits = [], g = new THREE.IcosahedronGeometry(1, 2), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + random() * 0.4, r = 480 + random() * 900, y = 345 + random() * 120, w = 30 + random() * 46;
    for (let k = 0; k < 6; k++) { const s = w * (0.45 + random() * 0.5); bits.push([Math.sin(a) * r + (k - 2.5) * w * 0.62, y + random() * w * 0.2, Math.cos(a) * r + (random() - 0.5) * w, s]); }
  }
  const mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ fog: false, vertexShader: 'varying float h; void main() { h = normalize(mat3(instanceMatrix) * normal).y; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float h; void main() { gl_FragColor = vec4(mix(vec3(0.62, 0.8, 0.95), vec3(1.0), smoothstep(-0.7, 0.35, h)), 1.0);\n#include <colorspace_fragment>\n}' }), bits.length);
  bits.forEach(([x, y, z, s], i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s * 0.5, s * 0.8))));
  mesh.frustumCulled = false;
  return mesh;
}

/** Map.groupBy, which iPhones only have since iOS 17.4. */
function groupBy(list, key) { const out = new Map(); for (const x of list) { const k = key(x); if (out.has(k)) out.get(k).push(x); else out.set(k, [x]); } return out; }

/** Too small to make out from a distance. */
const tiny = ({ size, shape }) => shape !== 'trunk' && Math.max(...size) < 1.5 && size[0] * size[1] * size[2] < 0.9;

export class IslandView {
  near = 1;
  culling = true;
  high = false;
  constructor(island) {
    this.island = island;
    this.group = new THREE.Group();
    const { out: ground, kinds } = paintGround(island.terrain, island.places), what = new THREE.DataTexture(kinds, PX, PX, THREE.RGBAFormat), texture = new THREE.DataTexture(ground, PX, PX, THREE.RGBAFormat);
    texture.colorSpace = THREE.SRGBColorSpace; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter; texture.generateMipmaps = true; texture.anisotropy = 4; texture.needsUpdate = true;
    what.minFilter = THREE.LinearMipmapLinearFilter; what.magFilter = THREE.LinearFilter; what.generateMipmaps = true; what.needsUpdate = true;
    this.map = paintMap(island, ground);
    this.group.add(this.land = terrainMesh(island.terrain, texture, what));
    this.meadow = new Meadow({ island, ground: (x, z, c) => { const i = Math.floor(((x + HALF) / SIZE) * PX), j = Math.floor(((z + HALF) / SIZE) * PX), o = (j * PX + i) * 4; if (i < 0 || j < 0 || i >= PX || j >= PX) return 0; c.setRGB(ground[o] / 255, ground[o + 1] / 255, ground[o + 2] / 255, THREE.SRGBColorSpace); return 1 - Math.max(kinds[o], kinds[o + 1], kinds[o + 2], kinds[o + 3]) / 255; } });
    this.group.add(this.meadow.group);
    const material = toonMaterial({ surface: 'parts' }), leaves = toonMaterial({ leaves: true, surface: 'parts' }), m = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), color = new THREE.Color();
    this.sway = { value: 0 };
    this.slots = [];
    // Split by shape and by region, so whatever is behind you or lost in the haze costs nothing.
    const by = groupBy(island.parts.map((p, i) => [p, i]), ([p]) => `${p.shape}${p.shape === 'sedan' ? p.color : ''} ${Math.floor((p.at[0] + HALF) / REGION)} ${Math.floor((p.at[2] + HALF) / REGION)} ${tiny(p) ? 'tiny' : ''}`), units = new Map();
    // Trim along the walls goes last in each list, so low detail can leave it out by drawing fewer.
    const trim = (p) => { const t = island.things[p.thing]; return t.kind === 'wall' && t.parts.length > 1 && p.size[1] < 0.23 && Math.min(p.size[0], p.size[2]) < 0.45; };
    this.meshes = [...by].map(([key, all]) => {
      const list = [...all.filter(([p]) => !trim(p)), ...all.filter(([p]) => trim(p))];
      const [shape, ri, rj, small] = key.split(' '), painted = shape.startsWith('sedan'); if (!units.has(shape)) units.set(shape, [unit(shape), unit(shape, true)]);
      const soft = shape === 'blob' || shape === 'cone', g = new THREE.BufferGeometry(), what = new Float32Array(list.length), [base, rough] = units.get(shape), g2 = new THREE.BufferGeometry();
      // The same shape, with a list of what each copy is made of.
      g.index = base.index; Object.assign(g.attributes, base.attributes); list.forEach(([p], n) => { what[n] = kindOf(p, island.things[p.thing]); }); g2.index = rough.index; Object.assign(g2.attributes, rough.attributes); for (const x of [g, g2]) x.setAttribute('aKind', new THREE.InstancedBufferAttribute(what, 1));
      const mesh = new THREE.InstancedMesh(g, soft ? leaves : material, list.length);
      list.forEach(([p, i], n) => {
        const lift = p.shape === 'box' ? 1.0004 + (i % 7) * 0.0006 : 1; // A hair of difference stops coplanar faces from flickering.
        m.compose(new THREE.Vector3(...p.at), q.setFromEuler(e.set(p.pitch, p.yaw, 0)), new THREE.Vector3(p.size[0] * lift, p.size[1] * lift, p.size[2] * lift));
        mesh.setMatrixAt(n, m); mesh.setColorAt(n, color.set(painted ? '#FFFFFF' : p.color));
        this.slots[i] = [mesh, n, m.clone()];
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 1;
      mesh.userData = { shapes: [g, g2], counts: [list.length, all.filter(([p]) => !trim(p)).length], region: `${ri} ${rj}`, tiny: small === 'tiny', soft: soft || shape === 'rock', now: 0 };
      this.group.add(mesh);
      return mesh;
    });
    this.#regions();
    this.shaking = [];
    this.group.add(this.clouds = clouds());
  }

  /** Simpler trees and rocks, no wall trim, no clouds. */
  simplify(low, high = false) { this.low = low; this.high = high; for (const mesh of this.meshes) { mesh.userData.now = +low; mesh.geometry = mesh.userData.shapes[+low]; mesh.count = mesh.userData.counts[+low]; } this.clouds.visible = !low && !high; }

  /** The box around everything in each 128 m square, to work out later whether a hill hides all of it. */
  #regions() {
    const { terrain, parts } = this.island, of = new Map(), get = (key) => { if (!of.has(key)) of.set(key, { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, top: 0, hidden: false }); return of.get(key); };
    for (const land of this.land.children) { const [i, j] = land.userData.region.split(' ').map(Number), r = get(land.userData.region); r.x0 = i * REGION - HALF; r.x1 = r.x0 + REGION; r.z0 = j * REGION - HALF; r.z1 = r.z0 + REGION; for (let a = 0; a <= REGION; a += CELL) for (let b = 0; b <= REGION; b += CELL) r.top = Math.max(r.top, terrain.at(r.x0 + a, r.z0 + b)); }
    for (const p of parts) { const r = get(`${Math.floor((p.at[0] + HALF) / REGION)} ${Math.floor((p.at[2] + HALF) / REGION)}`), k = Math.hypot(...p.size) / 2; r.x0 = Math.min(r.x0, p.at[0] - k); r.x1 = Math.max(r.x1, p.at[0] + k); r.z0 = Math.min(r.z0, p.at[2] - k); r.z1 = Math.max(r.z1, p.at[2] + k); r.top = Math.max(r.top, p.at[1] + k); }
    this.regions = of; this.squares = [...of.values()]; this.turn = 0;
  }

  /** True when the land between the eye and a square is higher than every line of sight to its top edge. */
  #behindHill(r, eye) {
    const { terrain } = this.island, y = r.top + 1.5, cx = Math.max(r.x0, Math.min(eye.x, r.x1)), cz = Math.max(r.z0, Math.min(eye.z, r.z1));
    if (Math.hypot(cx - eye.x, cz - eye.z) < 50 || eye.y > 90) return false;
    for (let n = 0; n < 16; n++) {
      const e = n % 4, k = (n >> 2) / 4, x = e === 0 ? r.x0 + (r.x1 - r.x0) * k : e === 1 ? r.x1 : e === 2 ? r.x1 - (r.x1 - r.x0) * k : r.x0, z = e === 0 ? r.z0 : e === 1 ? r.z0 + (r.z1 - r.z0) * k : e === 2 ? r.z1 : r.z1 - (r.z1 - r.z0) * k;
      const d = Math.hypot(x - eye.x, z - eye.z); let blocked = false;
      for (let s = 8; s < d - 4 && !blocked; s += 9) { const t = s / d; blocked = terrain.at(eye.x + (x - eye.x) * t, eye.z + (z - eye.z) * t) > eye.y + (y - eye.y) * t + 0.4; }
      if (!blocked) return false;
    }
    return true;
  }

  /** Hide scenery beyond the selected render radius, behind hills, or too small to make out. */
  #cull(eye) {
    const { squares, culling } = this, far = 540 * this.near;
    if (culling) for (let n = Math.ceil(squares.length / 10); n > 0; n--) { const r = squares[this.turn++ % squares.length], d = Math.hypot(Math.max(r.x0 - eye.x, 0, eye.x - r.x1), Math.max(r.z0 - eye.z, 0, eye.z - r.z1)); r.hidden = d < far && this.#behindHill(r, eye); }
    for (const land of this.land.children) {
      const r = this.regions.get(land.userData.region), d = Math.hypot(Math.max(r.x0 - eye.x, 0, eye.x - r.x1), Math.max(r.z0 - eye.z, 0, eye.z - r.z1));
      land.visible = d < far && (!culling || !r.hidden);
    }
    for (const mesh of this.meshes) {
      const s = mesh.boundingSphere, u = mesh.userData, d = Math.hypot(s.center.x - eye.x, s.center.z - eye.z) - s.radius, limit = culling && u.tiny ? (this.high ? 150 : 85) : far;
      mesh.visible = d < far && d < limit && !(culling && this.regions.get(u.region).hidden);
      // Far trees and rocks use their simpler shape. The gap between the two limits stops them from flickering.
      if (u.soft && !this.low) { const want = !culling ? 0 : d > (this.high ? 260 : 130) ? 1 : d < (this.high ? 240 : 112) ? 0 : u.now; if (want !== u.now) { u.now = want; mesh.geometry = u.shapes[want]; } }
    }
  }

  /** 0 low, 1 medium, 2 high: how much grass there is, and how far away things are still drawn. */
  detail(level, near) { this.near = near; this.meadow.on = level > 0; this.meadow.thick = level === 1 ? 0.5 : 1; this.meadow.last = null; }

  /** Put everything back for a new match. */
  reset() { this.shaking = []; for (const [mesh, n, m] of this.slots) mesh.setMatrixAt(n, m); for (const mesh of this.meshes) mesh.instanceMatrix.needsUpdate = true; }

  /** A hit: the whole object wobbles. */
  shake(thing) { const s = this.shaking.find((x) => x.thing === thing); if (s) s.life = 0.25; else if (this.shaking.length < 12) this.shaking.push({ thing, life: 0.25 }); }

  remove(thing) {
    this.shaking = this.shaking.filter((s) => s.thing !== thing);
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const i of this.island.things[thing.index].parts) { const [mesh, n] = this.slots[i]; mesh.setMatrixAt(n, none); mesh.instanceMatrix.needsUpdate = true; }
  }

  /** @param {{x: number, z: number}} eye */
  update(dt, eye) {
    if (eye) this.#cull(eye);
    if (eye) this.meadow.update(dt, eye);
    this.clouds.rotation.y += dt * 0.0025;
    const m = new THREE.Matrix4(), t = new THREE.Matrix4();
    this.shaking = this.shaking.filter((s) => {
      s.life -= dt;
      const k = Math.max(0, s.life) * 0.35, a = Math.sin(s.life * 70) * k;
      t.makeTranslation(a, 0, a * 0.6);
      for (const i of this.island.things[s.thing.index].parts) { const [mesh, n, base] = this.slots[i]; mesh.setMatrixAt(n, m.multiplyMatrices(t, base)); mesh.instanceMatrix.needsUpdate = true; }
      return s.life > 0;
    });
  }
}
