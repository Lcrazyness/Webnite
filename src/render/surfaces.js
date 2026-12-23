// Painted surfaces: small repeating pictures that give the ground and every building part its grain. They only lighten and darken
// the colour underneath, and each averages to "no change", so far away everything keeps its plain colour.
import * as THREE from 'three';
import { createRandom } from '../../shared/sim/random.js';

const S = 512;
export const LAYER = { grass: 0, dirt: 1, sand: 2, rock: 3, pave: 4, plank: 5, brick: 6, metal: 7, shingle: 8, leaf: 9, bark: 10, plaster: 11 };
const grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`;

/** Draw something so that it carries over the edges. */
const wrapped = (g, x, y, r, draw) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) if (x + dx > -r && x + dx < S + r && y + dy > -r && y + dy < S + r) { g.save(); g.translate(x + dx, y + dy); draw(); g.restore(); } };
/** Soft light and dark clouds under the detail. */
const clouds = (g, random, n, size, a) => { for (let i = 0; i < n; i++) { const r = size * (0.5 + random()), v = random() < 0.5 ? 40 : 215; wrapped(g, random() * S, random() * S, r, () => { const c = g.createRadialGradient(0, 0, 0, 0, 0, r); c.addColorStop(0, grey(v, a)); c.addColorStop(1, grey(v, 0)); g.fillStyle = c; g.fillRect(-r, -r, r * 2, r * 2); }); } };
const specks = (g, random, n, size, lo, hi, a = 1) => { for (let i = 0; i < n; i++) { const r = size * (0.5 + random()), v = Math.round(lo + (hi - lo) * random()); wrapped(g, random() * S, random() * S, r, () => { g.fillStyle = grey(v, a); g.beginPath(); g.ellipse(0, 0, r, r * (0.6 + random() * 0.0 + 0.2), 0.4, 0, 7); g.fill(); }); } };
function crack(g, random, x, y, long, v = 60) { let a = random() * 6.28; const pts = [[0, 0]]; for (let i = 0; i < long; i++) { a += (random() - 0.5) * 1.3; const [px, py] = pts.at(-1); pts.push([px + Math.cos(a) * 13, py + Math.sin(a) * 13]); } wrapped(g, x, y, long * 13, () => { g.strokeStyle = grey(v, 0.8); g.lineWidth = 2.2; g.lineCap = 'round'; g.beginPath(); pts.forEach(([p, q], i) => (i ? g.lineTo(p, q) : g.moveTo(p, q))); g.stroke(); }); }

const paint = {
  grass(g, r) {
    clouds(g, r, 26, 90, 0.16);
    // Tufts of brush strokes that lean the same way, dark first and light on top.
    for (let i = 0; i < 1500; i++) { const t = i / 1500, v = Math.round(78 + t * 92 + r() * 26), x = r() * S, y = r() * S, lean = (r() - 0.35) * 0.9, l = 13 + r() * 15, w = 2.4 + r() * 2.6; wrapped(g, x, y, 34, () => { g.fillStyle = grey(v, 0.72); for (const k of [-1, 0, 1]) { const a = lean + k * 0.45, tx = Math.sin(a) * l, ty = -Math.cos(a) * l; g.beginPath(); g.moveTo(k * w - w / 2, 0); g.quadraticCurveTo(k * w + tx * 0.3, ty * 0.6, k * w + tx, ty); g.quadraticCurveTo(k * w + w + tx * 0.3, ty * 0.5, k * w + w / 2, 0); g.fill(); } }); }
    specks(g, r, 70, 3, 205, 245, 0.9);
  },
  dirt(g, r) {
    clouds(g, r, 30, 80, 0.2); specks(g, r, 700, 3, 90, 170, 0.6);
    for (let i = 0; i < 120; i++) { const q = 4 + r() * 11, v = Math.round(130 + r() * 60), a = r() * 3; wrapped(g, r() * S, r() * S, q * 2, () => { g.rotate(a); g.fillStyle = grey(62, 0.7); g.beginPath(); g.ellipse(1.5, 2.5, q, q * 0.72, 0, 0, 7); g.fill(); g.fillStyle = grey(v); g.beginPath(); g.ellipse(0, 0, q * 0.93, q * 0.66, 0, 0, 7); g.fill(); g.fillStyle = grey(Math.min(255, v + 34), 0.8); g.beginPath(); g.ellipse(-q * 0.25, -q * 0.2, q * 0.4, q * 0.24, 0, 0, 7); g.fill(); }); }
    for (let i = 0; i < 9; i++) crack(g, r, r() * S, r() * S, 7, 74);
  },
  sand(g, r) {
    clouds(g, r, 18, 110, 0.1);
    for (let j = 0; j < 16; j++) { const y = (j + 0.5) * (S / 16), p = r() * 6; for (const [d, v, a] of [[0, 98, 0.34], [-5, 176, 0.4]]) { g.strokeStyle = grey(v, a); g.lineWidth = 5; g.beginPath(); for (let x = -8; x <= S + 8; x += 8) { const q = y + d + Math.sin((x / S) * 12.566 + p) * 9 + Math.sin((x / S) * 25.13 + p * 2) * 3; x < 0 ? g.moveTo(x, q) : g.lineTo(x, q); } g.stroke(); } }
    specks(g, r, 900, 1.6, 70, 210, 0.5);
  },
  rock(g, r) {
    // Slabs and ledges.
    for (let i = 0; i < 210; i++) { const w = 26 + r() * 70, h = 10 + r() * 26, v = Math.round(92 + r() * 84), a = (r() - 0.5) * 0.5; wrapped(g, r() * S, r() * S, 100, () => { g.rotate(a); g.fillStyle = grey(52, 0.75); g.beginPath(); g.moveTo(-w / 2, h * 0.5 + 4); g.lineTo(w / 2, h * 0.5 + 4); g.lineTo(w / 2 + 3, -h * 0.2); g.lineTo(-w / 2, 0); g.fill(); g.fillStyle = grey(v); g.beginPath(); g.moveTo(-w / 2, -h * 0.2); g.lineTo(-w * 0.2, -h / 2); g.lineTo(w * 0.35, -h * 0.44); g.lineTo(w / 2, 0); g.lineTo(w * 0.36, h / 2); g.lineTo(-w * 0.4, h * 0.45); g.fill(); g.fillStyle = grey(Math.min(235, v + 38), 0.75); g.beginPath(); g.moveTo(-w / 2, -h * 0.2); g.lineTo(-w * 0.2, -h / 2); g.lineTo(w * 0.35, -h * 0.44); g.lineTo(w * 0.2, -h * 0.2); g.fill(); }); }
    for (let i = 0; i < 10; i++) crack(g, r, r() * S, r() * S, 8, 40);
  },
  pave(g, r) {
    g.fillStyle = grey(66); g.fillRect(0, 0, S, S);
    const n = 4, c = S / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = Math.round(122 + r() * 32), off = j % 2 ? c / 2 : 0; for (const dx of [0, -S]) { const x = i * c + off + dx + 4, y = j * c + 4; g.fillStyle = grey(v); g.beginPath(); g.roundRect(x, y, c - 8, c - 8, 9); g.fill(); g.strokeStyle = grey(190, 0.6); g.lineWidth = 3; g.beginPath(); g.moveTo(x + 6, y + c - 14); g.lineTo(x + 6, y + 6); g.lineTo(x + c - 16, y + 6); g.stroke(); } }
    specks(g, r, 420, 2.4, 84, 180, 0.45); for (let i = 0; i < 6; i++) crack(g, r, r() * S, r() * S, 6, 70);
  },
  plank(g, r) {
    const n = 8, h = S / n;
    for (let j = 0; j < n; j++) { const v = Math.round(118 + r() * 34); g.fillStyle = grey(v); g.fillRect(0, j * h, S, h); for (let i = 0; i < 9; i++) { g.strokeStyle = grey(v - 26 + r() * 48, 0.55); g.lineWidth = 1.5 + r() * 2; const y = j * h + 8 + r() * (h - 16), p = r() * 6, a = 1 + r() * 3; g.beginPath(); for (let x = 0; x <= S; x += 16) g.lineTo(x, y + Math.sin((x / S) * 6.283 + p) * a); g.stroke(); } if (r() < 0.7) { const x = 60 + r() * 390, y = j * h + h / 2; g.strokeStyle = grey(74, 0.7); g.lineWidth = 2; for (const q of [4, 9, 14]) { g.beginPath(); g.ellipse(x, y, q * 1.6, q * 0.8, 0, 0, 7); g.stroke(); } } g.fillStyle = grey(48, 0.9); g.fillRect(0, j * h, S, 4); g.fillStyle = grey(190, 0.5); g.fillRect(0, j * h + 4, S, 3); const e = r() * S; g.fillStyle = grey(52, 0.85); g.fillRect(e, j * h, 4, h); for (const d of [-10, 14]) { g.beginPath(); g.arc((e + d + S) % S, j * h + 16, 3, 0, 7); g.arc((e + d + S) % S, j * h + h - 14, 3, 0, 7); g.fill(); } }
  },
  brick(g, r) {
    g.fillStyle = grey(168); g.fillRect(0, 0, S, S);
    const rows = 10, h = S / rows, w = S / 5;
    for (let j = 0; j < rows; j++) for (let i = -1; i < 5; i++) { const seed = (j * 7 + ((i + 5) % 5) * 13) % 9, v = 102 + seed * 6, x = i * w + (j % 2) * (w / 2), y = j * h; g.fillStyle = grey(v); g.beginPath(); g.roundRect(x + 3, y + 3, w - 6, h - 6, 4); g.fill(); g.fillStyle = grey(v + 34, 0.6); g.fillRect(x + 6, y + 5, w - 14, 4); g.fillStyle = grey(v - 34, 0.6); g.fillRect(x + 6, y + h - 9, w - 14, 4); }
    specks(g, r, 260, 2.2, 70, 170, 0.45); clouds(g, r, 8, 90, 0.1);
  },
  metal(g, r) {
    const n = 16, w = S / n;
    for (let i = 0; i < n; i++) { const c = g.createLinearGradient(i * w, 0, (i + 1) * w, 0); c.addColorStop(0, grey(84)); c.addColorStop(0.3, grey(150)); c.addColorStop(0.55, grey(168)); c.addColorStop(1, grey(96)); g.fillStyle = c; g.fillRect(i * w, 0, w + 1, S); }
    for (const y of [0, S / 2]) { g.fillStyle = grey(66, 0.8); g.fillRect(0, y, S, 5); g.fillStyle = grey(200, 0.5); g.fillRect(0, y + 5, S, 3); for (let i = 0; i < n; i += 2) { g.fillStyle = grey(60); g.beginPath(); g.arc(i * w + w / 2, y + 20, 5, 0, 7); g.fill(); g.fillStyle = grey(210); g.beginPath(); g.arc(i * w + w / 2 - 1, y + 18, 2.6, 0, 7); g.fill(); } }
    for (let i = 0; i < 26; i++) { const x = r() * S, y = r() * S, l = 30 + r() * 90; wrapped(g, x, y, 130, () => { const c = g.createLinearGradient(0, 0, 0, l); c.addColorStop(0, grey(62, 0.4)); c.addColorStop(1, grey(62, 0)); g.fillStyle = c; g.fillRect(0, 0, 4 + (i % 4) * 3, l); }); }
  },
  shingle(g, r) {
    g.fillStyle = grey(70); g.fillRect(0, 0, S, S);
    const rows = 8, h = S / rows, w = S / 8;
    for (let j = rows; j >= -1; j--) for (let i = -1; i <= 8; i++) { const v = 112 + ((((i + 8) % 8) * 5 + ((j + rows) % rows) * 11) % 8) * 7, x = i * w + (j & 1) * (w / 2), y = j * h; g.fillStyle = grey(58, 0.8); g.beginPath(); g.roundRect(x + 1, y, w - 2, h * 1.34, [0, 0, 22, 22]); g.fill(); g.fillStyle = grey(v); g.beginPath(); g.roundRect(x + 3, y, w - 6, h * 1.25, [0, 0, 20, 20]); g.fill(); g.fillStyle = grey(v + 30, 0.5); g.fillRect(x + 8, y + h * 0.34, 5, h * 0.62); }
    specks(g, r, 120, 2, 80, 170, 0.4);
  },
  leaf(g, r) {
    g.fillStyle = grey(84); g.fillRect(0, 0, S, S);
    for (let i = 0; i < 950; i++) { const t = i / 950, v = Math.round(76 + t * 110 + r() * 24), a = r() * 6.28, l = 13 + r() * 13; wrapped(g, r() * S, r() * S, 40, () => { g.rotate(a); g.fillStyle = grey(v); g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * 0.62, l, 0); g.quadraticCurveTo(0, l * 0.62, -l, 0); g.fill(); g.strokeStyle = grey(v - 34, 0.7); g.lineWidth = 1.4; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); }); }
  },
  bark(g, r) { g.fillStyle = grey(112); g.fillRect(0, 0, S, S); for (let i = 0; i < 260; i++) { const v = Math.round(62 + r() * 125), w = 5 + r() * 15, l = 60 + r() * 150; wrapped(g, r() * S, r() * S, 220, () => { g.fillStyle = grey(v, 0.75); g.beginPath(); g.moveTo(0, -l / 2); g.quadraticCurveTo(w, 0, 0, l / 2); g.quadraticCurveTo(-w * 0.5, 0, 0, -l / 2); g.fill(); }); } },
  plaster(g, r) { clouds(g, r, 34, 90, 0.16); specks(g, r, 500, 2.4, 95, 165, 0.35); for (let i = 0; i < 5; i++) crack(g, r, r() * S, r() * S, 7, 84); for (let i = 0; i < 3; i++) wrapped(g, r() * S, r() * S, 90, () => { for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { if (Math.abs(j) + Math.abs(k) > 1) continue; g.fillStyle = grey(88 + ((j + k + 4) % 3) * 12, 0.85); g.fillRect(k * 44 + (j & 1) * 20 - 19, j * 22 - 9, 39, 18); } }); },
};

let shared;
/** @returns {THREE.DataArrayTexture} every surface, one per layer */
export function surfaces() {
  if (shared) return shared;
  const names = Object.keys(LAYER), out = new Uint8Array(S * S * 4 * names.length), canvas = document.createElement('canvas'); canvas.width = canvas.height = S;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  names.forEach((name, n) => {
    g.fillStyle = grey(128); g.fillRect(0, 0, S, S); paint[name](g, createRandom(301 + n));
    const { data } = g.getImageData(0, 0, S, S); let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += data[i];
    const k = 127.5 / (sum / (S * S));
    for (let i = 0; i < data.length; i += 4) { const v = Math.min(255, data[i] * k), o = n * S * S * 4 + i; out[o] = out[o + 1] = out[o + 2] = v; out[o + 3] = 255; }
  });
  shared = new THREE.DataArrayTexture(out, S, S, names.length);
  shared.wrapS = shared.wrapT = THREE.RepeatWrapping; shared.minFilter = THREE.LinearMipmapLinearFilter; shared.magFilter = THREE.LinearFilter; shared.generateMipmaps = true; shared.anisotropy = 8; shared.needsUpdate = true;
  return shared;
}

/** Shader pieces. `ground` mixes surfaces by the painted map; `parts` picks one per building part. */
export const WORLD = /* glsl */`
#ifdef USE_INSTANCING
  vec4 atWorld = instanceMatrix * vec4(transformed, 1.0); vec3 sizes = vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz));
  vFace = mat3(instanceMatrix) * (normal / max(sizes, vec3(1e-6)));
#else
  vec4 atWorld = vec4(transformed, 1.0); vFace = normal;
#endif
vWorld = (modelMatrix * atWorld).xyz;`;
export const GROUND = /* glsl */`
{
  vec2 p = vWorld.xz; vec3 f = normalize(vFace);
  float jag = texture(uSurfaces, vec3(p / 9.0, 1.0)).r - 0.5;
  vec4 k = texture(uKinds, vMapUv + jag * 0.0016);
  float steep = smoothstep(0.80, 0.68, f.y), wide = texture(uSurfaces, vec3(p / 47.0, 0.0)).r;
  k *= 1.0 - steep; k.b += steep; float rest = max(0.0, 1.0 - k.r - k.g - k.b - k.a);
  vec2 side = abs(f.x) > abs(f.z) ? vec2(p.y, vWorld.y) : vec2(p.x, vWorld.y);
  float d = rest * texture(uSurfaces, vec3(p / 3.4, 0.0)).r + k.r * texture(uSurfaces, vec3(p / 3.6, 1.0)).r + k.g * texture(uSurfaces, vec3(p.yx / 5.0, 2.0)).r + k.b * texture(uSurfaces, vec3((steep > 0.5 ? side : p) / 6.0, 3.0)).r + k.a * texture(uSurfaces, vec3(p / 5.0, 4.0)).r;
  d /= max(0.01, rest + k.r + k.g + k.b + k.a);
  float deep = mix(1.0, 1.45, rest);
  diffuseColor.rgb *= (1.0 + (d - 0.5) * 2.0 * deep * 0.62) * (1.0 + (wide - 0.5) * 0.9);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.16, 1.06, 0.72), rest * smoothstep(0.62, 0.86, d));
}`;
export const PARTS = /* glsl */`
if (vKind > -0.5) {
  vec3 f = abs(normalize(vFace)), w = vWorld; vec2 at = f.y > 0.72 && f.y > max(f.x, f.z) ? w.xz : f.x > f.z ? w.zy : w.xy;
  float layer = floor(vKind + 0.5), far = layer == 9.0 ? 2.6 : layer == 3.0 ? 3.2 : layer == 8.0 ? 3.0 : layer == 11.0 ? 4.0 : 2.4;
  if (layer == 8.0) at = f.x > f.z ? w.zy : w.xy;
  float d = texture(uSurfaces, vec3(at.x / far, (layer == 5.0 || layer == 6.0 || layer == 8.0 ? -at.y : at.y) / far, layer)).r;
  diffuseColor.rgb *= 1.0 + (d - 0.5) * (layer == 11.0 ? 1.1 : 1.35);
}`;
