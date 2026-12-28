import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildSuit, buildHumvee, buildTank, buildMissile, canvasTexture, metalMat } from './models.js';
import { SUITS } from './models.js';

const RB = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 3, r);
function M(color, metal = 0.1, rough = 0.8, extra = {}) { return new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, ...extra }); }
function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true; return m;
}
// deterministic rng
let seed = 1337;
function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
function rr(a, b) { return a + rnd() * (b - a); }

/* ---------------- TERRAIN HEIGHT ---------------- */
const FLATTENS = [
  { x: 0, z: 250, r: 90, h: 2 }, { x: -250, z: -230, r: 85, h: 9 },
  { x: -290, z: 60, r: 95, h: 3 }, { x: 320, z: 170, r: 95, h: 10 },
  { x: 190, z: -310, r: 110, h: 4 }, { x: -40, z: 120, r: 70, h: 2 },
  { x: 130, z: 330, r: 60, h: 3 }
];
const MOUNTAINS = [
  { x: -330, z: -300, r: 260, h: 95 }, { x: -180, z: -360, r: 220, h: 80 },
  { x: -420, z: -120, r: 210, h: 70 }, { x: -60, z: -430, r: 240, h: 75 },
  { x: -380, z: 220, r: 200, h: 55 }, { x: 260, z: -420, r: 200, h: 60 },
  { x: 60, z: 430, r: 190, h: 45 }
];
export function heightAt(x, z) {
  let h = 2.2 + Math.sin(x * 0.012 + z * 0.006) * 1.6 + Math.cos(z * 0.017 - x * 0.004) * 1.2
    + Math.sin((x + z) * 0.045) * 0.35;
  for (const m of MOUNTAINS) {
    const d = Math.hypot(x - m.x, z - m.z);
    if (d < m.r) { const t = 1 - d / m.r; h += m.h * t * t * (0.75 + 0.25 * Math.sin(Math.atan2(z - m.z, x - m.x) * 3 + m.x)); }
  }
  // eastern sea drop
  if (x > 400) h = THREE.MathUtils.lerp(h, -7, THREE.MathUtils.clamp((x - 400) / 90, 0, 1));
  if (x < -470) h = THREE.MathUtils.lerp(h, 8, THREE.MathUtils.clamp((-470 - x) / 80, 0, 1));
  for (const f of FLATTENS) {
    const d = Math.hypot(x - f.x, z - f.z);
    if (d < f.r) {
      const t = THREE.MathUtils.clamp(1 - d / f.r, 0, 1);
      const s = t * t * (3 - 2 * t);
      h = THREE.MathUtils.lerp(h, f.h, s * 0.96);
    }
  }
  return h;
}
export const LOCATIONS = [
  { id: 'convoy', name: 'Convoy Road', sub: 'Afghanistan · Jericho demo route', x: 0, z: 250, icon: '🚛', build: { w: 30, d: 26, h: 10, c: '#8a7a5a' } },
  { id: 'cave', name: 'Ten Rings Cave', sub: 'Where it all began', x: -250, z: -230, icon: '⛰', build: { w: 34, d: 24, h: 22, c: '#6b6259' } },
  { id: 'range', name: 'Desert Test Range', sub: 'Weapons proving ground', x: -40, z: 120, icon: '◎', build: { w: 24, d: 18, h: 6, c: '#a08b62' } },
  { id: 'village', name: 'Gulmira Village', sub: "Yinsen's home village", x: -290, z: 60, icon: '⌂', build: { w: 44, d: 38, h: 12, c: '#b0925e' } },
  { id: 'mansion', name: 'Stark Mansion', sub: 'Malibu · workshop below', x: 320, z: 170, icon: '⌂', build: { w: 42, d: 30, h: 14, c: '#c8ccd2' } },
  { id: 'hq', name: 'Stark Industries HQ', sub: 'Arc reactor facility', x: 190, z: -310, icon: '▲', build: { w: 40, d: 36, h: 46, c: '#7e93a8' } },
  { id: 'camp', name: 'Forward Rescue Camp', sub: 'Desert highway south', x: 130, z: 330, icon: '✚', build: { w: 28, d: 22, h: 9, c: '#9a8a68' } }
];
export const INTERIOR_Y = -28;
export const CAVE_CENTER = new THREE.Vector3(-250, INTERIOR_Y, -230);
export const LIVING_CENTER = new THREE.Vector3(300, INTERIOR_Y, 170);
export const WORKSHOP_CENTER = new THREE.Vector3(386, INTERIOR_Y, 170);

function ribbon(points, width, material, yOff = 0.12) {
  const pos = [], idx = [], uvs = [];
  points.forEach((p, i) => {
    const q = points[Math.min(i + 1, points.length - 1)], pr = points[Math.max(i - 1, 0)];
    const dx = q.x - pr.x, dz = q.z - pr.z, len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len, nz = dx / len;
    for (const s of [-1, 1]) {
      const x = p.x + nx * width / 2 * s, z = p.z + nz * width / 2 * s;
      pos.push(x, heightAt(x, z) + yOff, z); uvs.push(s * 0.5 + 0.5, i * 0.4);
    }
    if (i > 0) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, material); m.receiveShadow = true; return m;
}
function rockTexture(base = '#6e6257', dark = '#4a4239') {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = rnd() > 0.5 ? dark : '#8a7a68';
      g.globalAlpha = rr(0.15, 0.5);
      g.fillRect(rnd() * w, rnd() * h, rr(2, 9), rr(2, 7));
    }
    g.globalAlpha = 0.25; g.strokeStyle = dark;
    for (let i = 0; i < 26; i++) { g.beginPath(); const x = rnd() * w, y = rnd() * h; g.moveTo(x, y); g.lineTo(x + rr(-40, 40), y + rr(-30, 30)); g.stroke(); }
    g.globalAlpha = 1;
  });
}

export function buildWorld(scene) {
  seed = 1337;
  const world = new THREE.Group(); scene.add(world);
  const refs = { barrels: [], rings: [], clouds: null, cave: {}, workshop: {}, living: {}, hq: {}, village: {}, convoy: {} };

  /* terrain */
  const SIZE = 1500, SEG = 150;
  const terrGeo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  terrGeo.rotateX(-Math.PI / 2);
  const tp = terrGeo.attributes.position;
  const colors = new Float32Array(tp.count * 3);
  const cSand = new THREE.Color(0xc2a06b), cSand2 = new THREE.Color(0xa9824e), cRock = new THREE.Color(0x7d7060),
    cRockD = new THREE.Color(0x59504a), cScrub = new THREE.Color(0x8a7d4a), cShore = new THREE.Color(0xd9bd85), tmp = new THREE.Color();
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i), z = tp.getZ(i), h = heightAt(x, z);
    tp.setY(i, h);
    const slope = Math.abs(heightAt(x + 3, z) - h) + Math.abs(heightAt(x, z + 3) - h);
    tmp.copy(cSand).lerp(cSand2, 0.5 + 0.5 * Math.sin(x * 0.05 + z * 0.07));
    if (h > 22) tmp.lerp(cRock, Math.min(1, (h - 22) / 40));
    if (h > 48) tmp.lerp(cRockD, Math.min(1, (h - 48) / 45));
    if (slope > 2.2) tmp.lerp(cRock, 0.55);
    if (h < 3.5 && x > 380) tmp.lerp(cShore, 0.6);
    if (rnd() > 0.93) tmp.lerp(cScrub, 0.35);
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
  }
  terrGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(terrGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0.02 }));
  terrain.receiveShadow = true; world.add(terrain);
  // sea (east)
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(700, 1600), new THREE.MeshStandardMaterial({ color: 0x14608c, metalness: 0.55, roughness: 0.18, transparent: true, opacity: 0.88 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(700, 0.4, 0); world.add(sea);

  /* roads */
  const roadMat = M(0x4d463c, 0.05, 1);
  const convoyPts = []; for (let z = 400; z >= -60; z -= 18) convoyPts.push(new THREE.Vector3(0, 0, z));
  world.add(ribbon(convoyPts, 10, roadMat));
  const villaPts = []; for (let i = 0; i <= 10; i++) villaPts.push(new THREE.Vector3(-40 - i * 25, 0, 150 - i * 9));
  world.add(ribbon(villaPts, 6, M(0x9a7f55, 0, 1), 0.1));
  const hqPts = []; for (let i = 0; i <= 10; i++) hqPts.push(new THREE.Vector3(60 + i * 13, 0, -60 - i * 25));
  world.add(ribbon(hqPts, 9, M(0x55504a, 0.05, 1), 0.11));

  /* scattered rocks + scrub */
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = M(0x7a6e5f, 0.05, 1);
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 420);
  const bushGeo = new THREE.SphereGeometry(0.7, 8, 6);
  const bushMat = M(0x6d6b3a, 0, 1);
  const bushes = new THREE.InstancedMesh(bushGeo, bushMat, 260);
  const dummy = new THREE.Object3D();
  let ri = 0, bi = 0, guard = 0;
  while ((ri < 420 || bi < 260) && guard++ < 6000) {
    const x = rr(-560, 560), z = rr(-560, 560), h = heightAt(x, z);
    if (h < 1) continue;
    let nearLoc = false;
    for (const L of LOCATIONS) if (Math.hypot(x - L.x, z - L.z) < 34) nearLoc = true;
    if (nearLoc) continue;
    if (ri < 420 && h > 10) {
      const sc = rr(0.6, h > 40 ? 5 : 2.2);
      dummy.position.set(x, h + sc * 0.2, z);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); dummy.scale.set(sc, sc * rr(0.5, 0.9), sc);
      dummy.updateMatrix(); rocks.setMatrixAt(ri++, dummy.matrix);
    } else if (bi < 260 && h < 26) {
      const sc = rr(0.5, 1.5);
      dummy.position.set(x, h + 0.35 * sc, z);
      dummy.rotation.set(0, rnd() * 3, 0); dummy.scale.set(sc, sc * 0.62, sc);
      dummy.updateMatrix(); bushes.setMatrixAt(bi++, dummy.matrix);
    }
  }
  rocks.count = ri; bushes.count = bi;
  rocks.castShadow = rocks.receiveShadow = true; bushes.castShadow = true;
  world.add(rocks, bushes);

  /* clouds */
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, roughness: 1, flatShading: true });
  for (let i = 0; i < 26; i++) {
    const cl = new THREE.Group();
    const n = 3 + Math.floor(rnd() * 4);
    for (let j = 0; j < n; j++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(rr(6, 15), 10, 8), cloudMat);
      puff.position.set(j * rr(6, 11), rr(-2, 2), rr(-4, 4)); puff.scale.y = 0.45; cl.add(puff);
    }
    cl.position.set(rr(-650, 650), rr(130, 210), rr(-650, 650));
    clouds.add(cl);
  }
  world.add(clouds); refs.clouds = clouds;

  buildConvoy(world, refs);
  buildCaveExterior(world, refs);
  buildCaveInterior(world, refs);
  buildVillage(world, refs);
  buildMansion(world, refs);
  buildLivingInterior(world, refs);
  buildWorkshop(world, refs);
  buildHQ(world, refs);
  buildCampAndRange(world, refs);
  return refs;
}

/* ---------- generic prop helpers ---------- */
function crate(x, y, z, s = 1.6, ry = 0, mat = null) {
  const c = mesh(RB(s, s, s, 0.05), mat || M(0x6e5c3d, 0.15, 0.9), x, y + s / 2, z);
  c.rotation.y = ry; return c;
}
function barrelProp(refs, x, y, z, explosive = true) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  g.add(mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.15, 14), metalMat(explosive ? 0x9c3226 : 0x5d6a72, 0.5, 0.55), 0, 0.58, 0));
  g.add(mesh(new THREE.TorusGeometry(0.43, 0.035, 8, 18), M(0x2c2c2c, 0.5, 0.5), 0, 0.95, 0)).children;
  g.children[g.children.length - 1].rotation.x = Math.PI / 2;
  g.add(mesh(new THREE.TorusGeometry(0.43, 0.035, 8, 18), M(0x2c2c2c, 0.5, 0.5), 0, 0.25, 0)).children;
  g.children[g.children.length - 1].rotation.x = Math.PI / 2;
  g.userData.explosive = explosive; g.userData.hp = explosive ? 12 : 999; g.userData.radius = 0.9;
  refs.barrels.push(g);
  return g;
}
function sandbagLine(x, y, z, ry, n = 7) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
  const m = M(0x8a7a55, 0, 1);
  for (let i = 0; i < n; i++) for (let lvl = 0; lvl < 2; lvl++) {
    const b = mesh(RB(1.15, 0.32, 0.55, 0.14), m, (i - n / 2) * 0.75 + (lvl ? 0.3 : 0), 0.18 + lvl * 0.3, rr(-0.06, 0.06));
    b.rotation.y = rr(-0.15, 0.15); g.add(b);
  }
  return g;
}

/* ---------- convoy site ---------- */
function buildConvoy(world, refs) {
  const g = new THREE.Group(); world.add(g);
  const Y = heightAt(0, 250);
  const h1 = buildHumvee(); h1.position.set(-2.5, heightAt(-2.5, 262), 262); h1.rotation.y = 0.12; g.add(h1);
  const h2 = buildHumvee(0x66684f); h2.position.set(2.8, heightAt(2.8, 244), 244); h2.rotation.y = Math.PI - 0.2; g.add(h2);
  const truck = buildHumvee(0x565a63); truck.scale.set(1.15, 1.15, 1.5); truck.position.set(1.5, heightAt(1.5, 282), 282); truck.rotation.y = -0.06; g.add(truck);
  refs.convoy.vehicles = [h1, h2, truck];
  // Jericho launcher on a flatbed west of the road
  const launcher = new THREE.Group(); launcher.position.set(-26, heightAt(-26, 252), 252); launcher.rotation.y = 0.5;
  launcher.add(mesh(RB(3.2, 0.7, 7.5, 0.08), metalMat(0x4c5257, 0.5, 0.5), 0, 1.3, 0));
  for (const [x, z] of [[-1.5, 2.6], [1.5, 2.6], [-1.5, -2.6], [1.5, -2.6]]) {
    const w = mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 16), M(0x1c1e20, 0.3, 0.6), x, 0.55, z);
    w.rotation.z = Math.PI / 2; launcher.add(w);
  }
  const tubes = new THREE.Group(); tubes.position.set(0, 2.2, 0.4); tubes.rotation.x = -0.32; launcher.add(tubes);
  for (let i = 0; i < 4; i++) {
    const tube = mesh(new THREE.CylinderGeometry(0.42, 0.42, 3.6, 14), metalMat(0x707880, 0.4, 0.45), -0.95 + (i % 2) * 1.9, Math.floor(i / 2) * 0.95, 0.6);
    tube.rotation.x = Math.PI / 2; tubes.add(tube);
    tube.add(mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 14), M(0x14161a, 0.4, 0.4), 0, 1.82, 0)).children;
  }
  const jerichoLabel = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.7), new THREE.MeshBasicMaterial({
    map: canvasTexture(512, 128, (ctx, w, h) => {
      ctx.fillStyle = '#39424a'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff'; ctx.font = '900 62px Arial'; ctx.textAlign = 'center';
      ctx.fillText('JERICHO', w / 2, 64); ctx.font = '700 30px Arial'; ctx.fillStyle = '#ffb03a';
      ctx.fillText('STARK INDUSTRIES', w / 2, 104);
    })
  }));
  jerichoLabel.position.set(0, 1.1, 3.78); launcher.add(jerichoLabel);
  g.add(launcher); refs.convoy.launcher = launcher; refs.convoy.tubes = tubes;
  // demo target hillock with target boards + a displayed missile
  const demoMissile = buildMissile(); demoMissile.scale.setScalar(2.2);
  demoMissile.position.set(-20, heightAt(-20, 252) + 1.2, 252); demoMissile.rotation.y = 0.5; demoMissile.rotation.x = 0.1;
  g.add(demoMissile);
  for (let i = 0; i < 3; i++) {
    const bx = -46 - i * 9, bz = 238 + i * 13;
    const board = mesh(RB(2.6, 2.2, 0.18, 0.03), M(0xd8cfb8, 0, 0.9), bx, heightAt(bx, bz) + 1.3, bz);
    board.rotation.y = 0.9; g.add(board);
    g.add(mesh(new THREE.SphereGeometry(0.4, 12, 10), M(0xb51d23, 0.2, 0.5), bx, heightAt(bx, bz) + 1.3, bz + 0.3));
  }
  g.add(sandbagLine(-8, heightAt(-8, 268), 268, 0.3, 8));
  g.add(sandbagLine(7, heightAt(7, 230), 230, -0.4, 7));
  g.add(crate(-7, heightAt(-7, 256), 256, 1.5, 0.4)); g.add(crate(-5.4, heightAt(-5.4, 257.5), 257.5, 1.2, -0.2));
  g.add(barrelProp(refs, 6.5, heightAt(6.5, 250), 250, false));
  // Stark Industries sign at demo site
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), new THREE.MeshBasicMaterial({
    map: canvasTexture(1024, 256, (ctx, w, h) => {
      ctx.fillStyle = '#10161c'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#6fd8ff'; ctx.lineWidth = 6; ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.fillStyle = '#fff'; ctx.font = '900 92px Arial'; ctx.textAlign = 'center';
      ctx.fillText('STARK INDUSTRIES', w / 2, 118);
      ctx.fillStyle = '#ffb03a'; ctx.font = '700 44px Arial'; ctx.fillText('JERICHO  ·  LIVE DEMONSTRATION', w / 2, 192);
    })
  }));
  sign.position.set(-18, heightAt(-18, 232) + 3.4, 232); sign.rotation.y = 0.65; g.add(sign);
  g.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.4, 8), M(0x333333, 0.6, 0.4), -20.5, heightAt(-18, 232) + 1.7, 233.5));
  g.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.4, 8), M(0x333333, 0.6, 0.4), -15.5, heightAt(-18, 232) + 1.7, 230.5));
  refs.convoy.demoTargetPos = new THREE.Vector3(-52, heightAt(-52, 248) + 1, 248);
  refs.convoy.Y = Y;
}

/* ---------- cave exterior ---------- */
function buildCaveExterior(world, refs) {
  const g = new THREE.Group(); world.add(g);
  const cx = -250, cz = -230, Y = heightAt(cx, cz);
  // rocky face with a dark mouth facing south-east
  const rockTex = rockTexture();
  const rockMat = new THREE.MeshStandardMaterial({ map: rockTex, roughness: 1, metalness: 0.02 });
  const face = mesh(RB(46, 26, 12, 1.2), rockMat, cx - 6, Y + 9, cz - 14); face.rotation.y = 0.35; g.add(face);
  for (let i = 0; i < 14; i++) {
    const r = mesh(new THREE.DodecahedronGeometry(rr(2.5, 6.5), 0), rockMat, cx + rr(-30, 18), Y + rr(1, 15), cz + rr(-24, -6));
    r.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); r.scale.y = 0.7; g.add(r);
  }
  // mouth: dark recessed tunnel box + arch stones
  const mouth = new THREE.Group(); mouth.position.set(cx + 2, Y, cz - 4); mouth.rotation.y = 0.35; g.add(mouth);
  const dark = new THREE.MeshBasicMaterial({ color: 0x050403 });
  const tunnel = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 6), dark); tunnel.position.set(0, 3, -2); mouth.add(tunnel);
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * Math.PI;
    mouth.add(mesh(new THREE.DodecahedronGeometry(rr(1.1, 1.9), 0), rockMat, Math.cos(a) * 4.6, 3.2 + Math.sin(a) * 3.4, 0.4));
  }
  mouth.add(mesh(RB(1.6, 2.6, 1.4, 0.3), rockMat, -4.6, 1.3, 0.4));
  mouth.add(mesh(RB(1.6, 2.6, 1.4, 0.3), rockMat, 4.6, 1.3, 0.4));
  refs.cave.mouthPos = new THREE.Vector3(cx + 2, Y, cz - 2);
  // camp clutter: crates, barrels, antenna, banner, jeep-ish humvee
  g.add(crate(cx + 12, heightAt(cx + 12, cz + 8), cz + 8, 1.8, 0.3));
  g.add(crate(cx + 14, heightAt(cx + 14, cz + 9.5), cz + 9.5, 1.5, -0.4));
  g.add(crate(cx + 12.6, heightAt(cx + 12, cz + 8) + 1.8, cz + 8.4, 1.4, 0.9));
  g.add(barrelProp(refs, cx - 10, heightAt(cx - 10, cz + 6), cz + 6, true));
  g.add(barrelProp(refs, cx - 11.4, heightAt(cx - 11.4, cz + 7), cz + 7, true));
  g.add(sandbagLine(cx + 6, heightAt(cx + 6, cz + 12), cz + 12, 0.5, 9));
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.4), new THREE.MeshStandardMaterial({
    map: canvasTexture(512, 280, (ctx, w, h) => {
      ctx.fillStyle = '#20262b'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#c9a13b'; ctx.lineWidth = 8; ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.beginPath(); ctx.arc(w / 2, 108, 62, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#e8d9a8'; ctx.font = '900 44px Arial'; ctx.textAlign = 'center';
      ctx.fillText('TEN RINGS', w / 2, 216);
      ctx.font = '700 25px Arial'; ctx.fillStyle = '#9db4c4'; ctx.fillText('CELLS · WEAPONS · CONTROL', w / 2, 252);
    }), roughness: 0.9
  }));
  banner.position.set(cx - 13, Y + 4.6, cz + 4); banner.rotation.y = 0.7; g.add(banner);
  g.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, 5, 8), M(0x333333, 0.6, 0.4), cx - 15.2, Y + 2.5, cz + 5));
  g.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, 5, 8), M(0x333333, 0.6, 0.4), cx - 10.8, Y + 2.5, cz + 3));
  const jeep = buildHumvee(0x4a4d42); jeep.position.set(cx + 18, heightAt(cx + 18, cz + 14), cz + 14); jeep.rotation.y = -0.8; g.add(jeep);
  // camera tripod + dish
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 6.5, 8), M(0x2c2c2c, 0.6, 0.4), cx - 20, Y + 3.2, cz - 2));
  const dish = mesh(new THREE.SphereGeometry(1.4, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.35), metalMat(0xb9c2ca, 0.4, 0.6), cx - 20, Y + 6.6, cz - 2);
  dish.rotation.x = Math.PI * 0.75; g.add(dish);
}

/* ---------- cave interior (underground at INTERIOR_Y) ---------- */
function buildCaveInterior(world, refs) {
  const C = CAVE_CENTER;
  const g = new THREE.Group(); g.position.copy(C); world.add(g);
  const rockTex = rockTexture('#5e5347', '#3e362e'); rockTex.wrapS = rockTex.wrapT = THREE.RepeatWrapping;
  const wallMat = new THREE.MeshStandardMaterial({ map: rockTex, roughness: 1, metalness: 0.02 });
  const floorMat = new THREE.MeshStandardMaterial({ map: rockTexture('#6b5d4c', '#473d31'), roughness: 1 });
  const W = 52, D = 34, H = 10;
  const floor = mesh(new THREE.PlaneGeometry(W, D), floorMat, 0, 0, 0); floor.rotation.x = -Math.PI / 2; g.add(floor);
  const ceil = mesh(new THREE.PlaneGeometry(W, D), wallMat, 0, H, 0); ceil.rotation.x = Math.PI / 2; g.add(ceil);
  const mkWall = (w, h, d, x, y, z, ry = 0) => { const m = mesh(new THREE.BoxGeometry(w, h, d), wallMat, x, y, z); m.rotation.y = ry; g.add(m); return m; };
  mkWall(W, H, 2, 0, H / 2, -D / 2 - 1); mkWall(W, H, 2, 0, H / 2, D / 2 + 1);
  mkWall(2, H, D, -W / 2 - 1, H / 2, 0);
  mkWall(2, H, D, W / 2 + 1, H / 2, 0);
  // rocky pillars + stalactites
  for (const [x, z] of [[-18, -10], [-6, 10], [10, -11], [20, 8], [-20, 6], [4, 12]]) {
    const p = mesh(new THREE.CylinderGeometry(rr(1.2, 2), rr(1.8, 2.6), H, 7), wallMat, x, H / 2, z);
    p.rotation.y = rnd() * 3; g.add(p);
  }
  for (let i = 0; i < 26; i++) {
    const st = mesh(new THREE.ConeGeometry(rr(0.3, 0.8), rr(1.5, 3.6), 6), wallMat, rr(-24, 24), H - rr(0.8, 1.8), rr(-15, 15));
    st.rotation.x = Math.PI; g.add(st);
  }
  // entrance tunnel (west) + exit tunnel (east) as short corridors
  const corridor = (x0, dir) => {
    const cg = new THREE.Group(); cg.position.set(x0, 0, 0); g.add(cg);
    const fl = mesh(new THREE.PlaneGeometry(12, 8), floorMat, dir * 6, 0.01, 0); fl.rotation.x = -Math.PI / 2; cg.add(fl);
    cg.add(mesh(new THREE.BoxGeometry(12, 7.5, 1.2), wallMat, dir * 6, 3.75, -4.4));
    cg.add(mesh(new THREE.BoxGeometry(12, 7.5, 1.2), wallMat, dir * 6, 3.75, 4.4));
    cg.add(mesh(new THREE.BoxGeometry(12, 1.2, 9.6), wallMat, dir * 6, 7.4, 0));
    return cg;
  };
  corridor(-W / 2, -1); corridor(W / 2, 1);
  // daylight glow at exit end + dark at entrance end
  const exitGlow = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 6.6), new THREE.MeshBasicMaterial({ color: 0xffe9bd }));
  exitGlow.position.set(W / 2 + 12, 3.3, 0); exitGlow.rotation.y = -Math.PI / 2; g.add(exitGlow);
  refs.cave.exitGlow = exitGlow;
  const entranceDark = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 6.6), new THREE.MeshBasicMaterial({ color: 0x070605 }));
  entranceDark.position.set(-W / 2 - 11.5, 3.3, 0); entranceDark.rotation.y = Math.PI / 2; g.add(entranceDark);

  /* workbench (north side) */
  const bench = new THREE.Group(); bench.position.set(-4, 0, -11); g.add(bench);
  bench.add(mesh(RB(7, 0.25, 2.2, 0.05), M(0x4a3826, 0.3, 0.7), 0, 1.05, 0));
  for (const [x, z] of [[-3.2, -0.8], [3.2, -0.8], [-3.2, 0.8], [3.2, 0.8]])
    bench.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.05, 8), M(0x3a3a3a, 0.6, 0.4), x, 0.52, z));
  // tools glint
  for (let i = 0; i < 6; i++) bench.add(mesh(RB(0.5, 0.05, 0.09, 0.02), metalMat(0xb9c2ca, 0.3, 0.8), rr(-2.8, 2.8), 1.2, rr(-0.7, 0.7)));
  // electromagnet + car battery on bench
  const batt = mesh(RB(0.85, 0.55, 0.55, 0.04), M(0x24282e, 0.4, 0.5), -2.2, 1.45, 0.3); bench.add(batt);
  bench.add(mesh(RB(0.5, 0.12, 0.3, 0.03), M(0xb51d23, 0.3, 0.5), -2.2, 1.78, 0.3));
  const electro = new THREE.Group(); electro.position.set(-0.6, 1.3, 0.2); bench.add(electro);
  const coil = mesh(new THREE.TorusGeometry(0.22, 0.07, 10, 20), M(0x8a5a30, 0.7, 0.4), 0, 0.1, 0); electro.add(coil);
  const electroCoreMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x6fd8ff, emissiveIntensity: 0.8 });
  electro.add(mesh(new THREE.SphereGeometry(0.11, 14, 10), electroCoreMat, 0, 0.1, 0));
  refs.cave.electroCoreMat = electroCoreMat;
  refs.cave.benchPos = new THREE.Vector3(C.x - 4, C.y, C.z - 9.2);
  // arc reactor prop on bench (dark until crafted)
  const reactorProp = new THREE.Group(); reactorProp.position.set(1.6, 1.42, 0.1); reactorProp.rotation.x = -Math.PI / 2.6; bench.add(reactorProp);
  const rMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: 0xbfefff, emissiveIntensity: 0.05, metalness: 0.3, roughness: 0.4 });
  reactorProp.add(mesh(new THREE.TorusGeometry(0.3, 0.08, 10, 24), M(0x6d5a34, 0.8, 0.35), 0, 0, 0));
  reactorProp.add(mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 20), rMat, 0, 0, 0)).children;
  reactorProp.children[reactorProp.children.length - 1].rotation.x = Math.PI / 2;
  refs.cave.reactorMat = rMat; refs.cave.reactorPos = new THREE.Vector3(C.x - 2.4, C.y + 1.4, C.z - 10.9);
  // work lamp
  const lampArm = mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 8), M(0x2c2c2c, 0.6, 0.4), 2.9, 1.9, -0.7);
  lampArm.rotation.z = 0.5; bench.add(lampArm);
  const benchLight = new THREE.PointLight(0xffc98a, 60, 22, 1.8); benchLight.position.set(-4, 3.2, -9); g.add(benchLight);
  refs.cave.benchLight = benchLight;

  /* blueprint board with suit schematic */
  const bpTex = canvasTexture(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = '#d8cdb2'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#4a3d2a'; ctx.lineWidth = 3;
    ctx.strokeRect(30, 30, w - 60, h - 60);
    ctx.fillStyle = '#4a3d2a'; ctx.font = '900 44px Arial'; ctx.textAlign = 'center';
    ctx.fillText('PROJECT:  EXO-FRAME', w / 2, 86);
    ctx.font = '700 26px Arial'; ctx.fillText('“THEY WANT A MISSILE. WE BUILD A WAY OUT.”', w / 2, 122);
    // crude suit drawing
    ctx.lineWidth = 5; ctx.strokeStyle = '#3a3226';
    const cx = w / 2, cy = 300;
    ctx.beginPath(); ctx.arc(cx, cy - 105, 34, 0, Math.PI * 2); ctx.stroke(); // helmet
    ctx.strokeRect(cx - 16, cy - 92, 32, 10); // eye slit
    ctx.strokeRect(cx - 52, cy - 62, 104, 105); // torso
    ctx.beginPath(); ctx.arc(cx, cy - 12, 18, 0, Math.PI * 2); ctx.stroke(); // reactor circle
    ctx.strokeRect(cx - 92, cy - 58, 34, 95); ctx.strokeRect(cx + 58, cy - 58, 34, 95); // arms
    ctx.strokeRect(cx - 48, cy + 45, 38, 100); ctx.strokeRect(cx + 10, cy + 45, 38, 100); // legs
    ctx.font = '700 24px Arial'; ctx.textAlign = 'left';
    ctx.fillText('▸ PLATE FROM JERICHO CASINGS', 60, 200);
    ctx.fillText('▸ MINI ARC REACTOR = POWER', 60, 244);
    ctx.fillText('▸ FLAMETHROWER ×2 (ARMS)', 60, 288);
    ctx.fillText('▸ ROCKETS IN BOOTS — ROUGH', 60, 332);
    ctx.textAlign = 'right';
    ctx.fillText('1. CORE', w - 60, 200); ctx.fillText('2. FRAME', w - 60, 244);
    ctx.fillText('3. PLATE', w - 60, 288); ctx.fillText('4. FIRE', w - 60, 332);
    ctx.textAlign = 'center'; ctx.font = '700 22px Arial';
    ctx.fillText('— T.S. + H.Y.', w / 2, h - 52);
  });
  const bp = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 3.75), new THREE.MeshStandardMaterial({ map: bpTex, roughness: 0.9 }));
  bp.position.set(-4, 3.6, -D / 2 + 0.15); g.add(bp);
  refs.cave.blueprintPos = new THREE.Vector3(C.x - 4, C.y, C.z - 13.5);

  /* forge (SE) with fire light */
  const forge = new THREE.Group(); forge.position.set(13, 0, 9); g.add(forge);
  forge.add(mesh(RB(3.4, 1.1, 2.2, 0.1), M(0x4c443b, 0.2, 1), 0, 0.55, 0));
  forge.add(mesh(new THREE.CylinderGeometry(0.5, 0.65, 2.6, 10), M(0x3e3830, 0.2, 1), -1.1, 2.2, -0.4));
  const forgeGlowMat = new THREE.MeshStandardMaterial({ color: 0x201005, emissive: 0xff7a26, emissiveIntensity: 2.2 });
  forge.add(mesh(RB(2.4, 0.3, 1.4, 0.06), forgeGlowMat, 0.2, 1.18, 0));
  refs.cave.forgeGlowMat = forgeGlowMat;
  const forgeLight = new THREE.PointLight(0xff8a3a, 80, 26, 1.8); forgeLight.position.set(13, 2.4, 9); g.add(forgeLight);
  refs.cave.forgeLight = forgeLight;
  refs.cave.forgePos = new THREE.Vector3(C.x + 13, C.y, C.z + 10.8);

  /* Mark I stand (south-center): full suit prop, parts fly-attach handled by main via this group */
  const stand = new THREE.Group(); stand.position.set(3, 0.3, 10.5); stand.rotation.y = Math.PI; g.add(stand);
  stand.add(mesh(new THREE.CylinderGeometry(1.6, 1.9, 0.35, 20), metalMat(0x4a4238, 0.4, 0.6), 0, 0.17, 0));
  const standSuit = buildSuit('mark1'); standSuit.group.position.y = 0.35; stand.add(standSuit.group);
  refs.cave.mark1Stand = stand; refs.cave.standSuit = standSuit;
  refs.cave.standPos = new THREE.Vector3(C.x + 3, C.y, C.z + 12.3);
  // spare parts piles around cave (collect stations)
  const partsPile = (x, z, matColor) => {
    const pg = new THREE.Group(); pg.position.set(x, 0, z);
    for (let i = 0; i < 5; i++) {
      const p = mesh(RB(rr(0.5, 1.1), rr(0.2, 0.5), rr(0.4, 0.8), 0.05), metalMat(matColor, 0.55, 0.55), rr(-0.9, 0.9), 0.25 + (i > 2 ? 0.45 : 0), rr(-0.8, 0.8));
      p.rotation.set(rnd() * 0.6, rnd() * 3, rnd() * 0.4); pg.add(p);
    }
    g.add(pg); return pg;
  };
  refs.cave.partsA = partsPile(-19, -9, 0x8d8778); // missile casings (W)
  refs.cave.partsB = partsPile(19, -8, 0x7a6a52); // wiring + motors (E)
  refs.cave.partsC = partsPile(-16, 11, 0x9a8f7a); // plate steel (SW)
  refs.cave.P = C;
  // Yericho missile prop lying on crates (what the captors think they're building)
  const jer = buildMissile(); jer.scale.setScalar(2.6); jer.position.set(-14, 1.5, -12); jer.rotation.set(0, 0.4, 0); g.add(jer);
  g.add(crate(-11, 0, -12.5, 1.6, 0.2)); g.add(crate(-17, 0, -11.5, 1.6, -0.3));
  // weapon stockpile crates + explosive barrels (escape targets)
  for (let i = 0; i < 4; i++) g.add(crate(17 + (i % 2) * 2, Math.floor(i / 2) * 1.7, 12.5 - (i % 2), 1.6, rr(-0.2, 0.2), metalMat(0x565e46, 0.5, 0.6)));
  const b1 = barrelProp(refs, C.x + 15.5, C.y, C.z + 11, true); world.add(b1);
  const b2 = barrelProp(refs, C.x + 19.5, C.y, C.z + 13, true); world.add(b2);
  const b3 = barrelProp(refs, C.x - 8, C.y, C.z + 13.5, true); world.add(b3);
  refs.cave.stockpilePos = new THREE.Vector3(C.x + 17, C.y, C.z + 12);
  // CCTV monitor on wall
  const cctvTex = canvasTexture(256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#0a1410'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#39ff88'; ctx.font = '700 22px monospace';
    ctx.fillText('CAM 01 ● REC', 12, 28);
    ctx.strokeStyle = '#39ff88'; ctx.strokeRect(w * 0.35, h * 0.3, 70, 110);
    ctx.fillText('WORKSHOP', 12, h - 14);
    for (let i = 0; i < 200; i++) { ctx.fillStyle = `rgba(120,255,170,${rnd() * 0.15})`; ctx.fillRect(rnd() * w, rnd() * h, 2, 2); }
  });
  const cctv = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.5), new THREE.MeshBasicMaterial({ map: cctvTex }));
  cctv.position.set(W / 2 - 0.05, 3.4, -6); cctv.rotation.y = -Math.PI / 2; g.add(cctv);
  // hanging bulbs
  for (const [x, z] of [[-14, -4], [0, 4], [14, -3]]) {
    g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), M(0x1c1c1c, 0.5, 0.5), x, H - 1.1, z));
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0x221100, emissive: 0xffc98a, emissiveIntensity: 2.4 });
    g.add(mesh(new THREE.SphereGeometry(0.16, 10, 8), bulbMat, x, H - 2.3, z));
  }
  const caveAmb = new THREE.PointLight(0xffe0b8, 40, 60, 1.6); caveAmb.position.set(0, 7, 2); g.add(caveAmb);
  refs.cave.ambLight = caveAmb;
}

/* ---------- village (Gulmira) ---------- */
function buildVillage(world, refs) {
  const g = new THREE.Group(); world.add(g);
  const cx = -290, cz = 60;
  const wallM = M(0xb59a68, 0, 0.95), roofM = M(0x8a6f47, 0, 1), woodM = M(0x6e5136, 0.1, 0.9);
  const houseSpots = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + rr(-0.15, 0.15);
    const rad = rr(10, 34);
    const x = cx + Math.cos(a) * rad, z = cz + Math.sin(a) * rad * 0.8;
    houseSpots.push(new THREE.Vector3(x, heightAt(x, z), z));
  }
  houseSpots.forEach((p, i) => {
    const w = rr(5, 8), d = rr(4.5, 7), h = rr(2.6, 4.2);
    const house = new THREE.Group(); house.position.copy(p); house.rotation.y = rr(0, 3.14);
    house.add(mesh(RB(w, h, d, 0.12), wallM, 0, h / 2, 0));
    if (i % 3 === 0) { // dome
      const dome = mesh(new THREE.SphereGeometry(Math.min(w, d) * 0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), M(0xc2a878, 0.1, 0.85), 0, h, 0);
      house.add(dome);
    } else {
      house.add(mesh(RB(w + 0.4, 0.25, d + 0.4, 0.06), roofM, 0, h + 0.12, 0));
    }
    house.add(mesh(RB(0.9, 1.9, 0.12, 0.03), woodM, rr(-w / 4, w / 4), 0.95, d / 2 + 0.03));
    const win = new THREE.MeshStandardMaterial({ color: 0x2a1c08, emissive: 0xffb03a, emissiveIntensity: i % 4 === 0 ? 1.4 : 0.15 });
    house.add(mesh(RB(0.7, 0.8, 0.1, 0.03), win, rr(-1.5, 1.5), 1.9, d / 2 + 0.03));
    g.add(house);
  });
  // well + market stalls + minaret-like tower
  const well = new THREE.Group(); well.position.set(cx, heightAt(cx, cz), cz);
  well.add(mesh(new THREE.CylinderGeometry(1.1, 1.2, 1, 12), M(0x9a8a70, 0, 1), 0, 0.5, 0));
  for (const sx of [-1, 1]) well.add(mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 8), woodM, sx * 1.1, 1.6, 0));
  well.add(mesh(RB(2.8, 0.15, 1.6, 0.04), roofM, 0, 2.85, 0));
  g.add(well);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + 0.6, x = cx + Math.cos(a) * 12, z = cz + Math.sin(a) * 10;
    const stall = new THREE.Group(); stall.position.set(x, heightAt(x, z), z); stall.rotation.y = -a + Math.PI / 2;
    stall.add(mesh(RB(3, 0.15, 1.6, 0.04), woodM, 0, 1, 0));
    for (const [px, pz] of [[-1.4, -0.7], [1.4, -0.7], [-1.4, 0.7], [1.4, 0.7]])
      stall.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8), woodM, px, 1.1, pz));
    const canopy = mesh(RB(3.4, 0.08, 2.2, 0.03), M([0xb51d23, 0x2a6ea3, 0xd9a441, 0x5a7a3a][i], 0, 0.9), 0, 2.25, 0);
    canopy.rotation.x = 0.16; stall.add(canopy);
    for (let j = 0; j < 4; j++) stall.add(mesh(new THREE.SphereGeometry(0.22, 10, 8), M([0xe07b2a, 0xb51d23, 0xd9a441, 0x7a9a3a][j], 0.1, 0.6), -1 + j * 0.65, 1.28, rr(-0.4, 0.4)));
    g.add(stall);
  }
  const tower = new THREE.Group(); tower.position.set(cx - 26, heightAt(cx - 26, cz - 20), cz - 20);
  tower.add(mesh(new THREE.CylinderGeometry(1.3, 1.7, 11, 12), wallM, 0, 5.5, 0));
  tower.add(mesh(new THREE.ConeGeometry(1.9, 2.2, 12), M(0x2a6ea3, 0.3, 0.6), 0, 12.1, 0));
  g.add(tower);
  // enemy tank + Jericho crates (mission props)
  const tank = buildTank(); tank.position.set(cx + 20, heightAt(cx + 20, cz - 14), cz - 14); tank.rotation.y = -0.7; g.add(tank);
  refs.village.tank = tank;
  refs.village.jerichoCrates = [];
  for (let i = 0; i < 3; i++) {
    const x = cx - 12 + i * 3.4, z = cz + 16 + (i % 2) * 2;
    const cr = crate(x, heightAt(x, z), z, 1.9, rr(-0.3, 0.3), metalMat(0x5d6650, 0.45, 0.6));
    cr.userData.hp = 20; cr.userData.radius = 1.6; cr.userData.isJericho = true;
    refs.village.jerichoCrates.push(cr); g.add(cr);
    const jm = buildMissile(); jm.scale.setScalar(1.5); jm.position.set(x, heightAt(x, z) + 2.1, z); jm.rotation.y = rr(0, 3); g.add(jm);
  }
  refs.village.center = new THREE.Vector3(cx, heightAt(cx, cz), cz);
  const vb = barrelProp(refs, cx + 8, heightAt(cx + 8, cz + 10), cz + 10, true); g.add(vb);
  g.add(sandbagLine(cx + 14, heightAt(cx + 14, cz - 8), cz - 8, 0.8, 8));
}

/* ---------- mansion exterior ---------- */
function buildMansion(world, refs) {
  const g = new THREE.Group(); world.add(g);
  const cx = 320, cz = 170, Y = heightAt(cx, cz);
  const stone = M(0xd9d5cc, 0.1, 0.6), darkWood = M(0x4a3a28, 0.2, 0.6);
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd4ee, metalness: 0.7, roughness: 0.08, transparent: true, opacity: 0.38, envMapIntensity: 1.6 });
  const house = new THREE.Group(); house.position.set(cx, Y, cz); house.rotation.y = -0.5; g.add(house);
  house.add(mesh(RB(26, 1, 15, 0.1), stone, 0, 0.5, 0)); // podium
  // main block + wing (glass fronts)
  house.add(mesh(RB(16, 6.5, 11, 0.12), stone, -3.5, 4.2, -1));
  house.add(mesh(RB(16.4, 5.6, 0.25, 0.02), glass, -3.5, 4.1, 4.6));
  house.add(mesh(RB(18, 0.5, 13, 0.08), darkWood, -3.5, 7.7, -1)); // roof slab
  house.add(mesh(RB(7, 4.2, 9, 0.12), stone, 8.5, 3.1, -2));
  house.add(mesh(RB(7.3, 3.6, 0.25, 0.02), glass, 8.5, 3.1, 2.6));
  house.add(mesh(RB(8, 0.45, 10.5, 0.08), darkWood, 8.5, 5.4, -2));
  // warm interior glow planes (visible through glass)
  const glowMat = new THREE.MeshStandardMaterial({ color: 0x2a1c08, emissive: 0xffb45e, emissiveIntensity: 0.9 });
  house.add(mesh(new THREE.PlaneGeometry(14, 4.6), glowMat, -3.5, 4.1, 4.3));
  // vertical fins
  for (let i = 0; i < 7; i++) house.add(mesh(RB(0.35, 6.4, 0.3, 0.05), darkWood, -10.5 + i * 2.35, 4.2, 4.85));
  refs.mansionHouse = house;
  // guest house block
  const guest = new THREE.Group(); guest.position.set(cx - 26, heightAt(cx - 26, cz + 14), cz + 14); guest.rotation.y = 0.4;
  guest.add(mesh(RB(9, 3.6, 6, 0.1), stone, 0, 1.8, 0));
  guest.add(mesh(RB(9.4, 0.4, 6.8, 0.06), darkWood, 0, 3.8, 0));
  g.add(guest);
  // pool + deck + palms facing the sea (east)
  const pool = new THREE.Group(); pool.position.set(cx + 20, Y, cz + 6); pool.rotation.y = -0.5; g.add(pool);
  pool.add(mesh(RB(13, 0.7, 6, 0.08), stone, 0, 0.35, 0));
  const water = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 4.8), new THREE.MeshStandardMaterial({ color: 0x1b8fc4, metalness: 0.4, roughness: 0.12, transparent: true, opacity: 0.9 }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.72; pool.add(water);
  const palm = (x, z) => {
    const p = new THREE.Group(); p.position.set(x, heightAt(x, z), z);
    const trunk = mesh(new THREE.CylinderGeometry(0.16, 0.26, 5.2, 8), M(0x8a7355, 0, 1), 0, 2.6, 0);
    trunk.rotation.z = rr(-0.12, 0.12); p.add(trunk);
    for (let i = 0; i < 7; i++) {
      const frond = mesh(RB(2.6, 0.05, 0.5, 0.02), M(0x4a7a3a, 0, 1), Math.cos(i * 0.9) * 1.3, 5.3, Math.sin(i * 0.9) * 1.3);
      frond.rotation.set(0.5, -i * 0.9, 0.25); p.add(frond);
    }
    g.add(p);
  };
  palm(cx + 16, cz + 14); palm(cx + 26, cz - 4); palm(cx - 14, cz - 14); palm(cx + 30, cz + 18);
  // driveway + landing pad
  const pad = mesh(new THREE.CylinderGeometry(5, 5, 0.25, 24), M(0x3c4148, 0.4, 0.6), cx + 8, Y + 0.12, cz + 26);
  g.add(pad);
  const padRing = mesh(new THREE.TorusGeometry(4.2, 0.12, 8, 40), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffb03a, emissiveIntensity: 1.6 }), cx + 8, Y + 0.3, cz + 26);
  padRing.rotation.x = Math.PI / 2; g.add(padRing);
  refs.mansionPad = new THREE.Vector3(cx + 8, Y, cz + 26);
  refs.mansionDoor = new THREE.Vector3(cx + Math.sin(-0.5) * 0 + 4, Y, cz + 7);
  // sports car (crash-test victim easter egg)
  const car = new THREE.Group(); car.position.set(cx - 12, heightAt(cx - 12, cz + 20), cz + 20); car.rotation.y = 0.9;
  const carM = metalMat(0x22262c, 0.25, 0.85);
  car.add(mesh(RB(1.9, 0.55, 4.3, 0.12), carM, 0, 0.55, 0));
  car.add(mesh(RB(1.6, 0.45, 2, 0.1), carM, 0, 1.0, -0.2));
  for (const [x, z] of [[-0.9, 1.4], [0.9, 1.4], [-0.9, -1.4], [0.9, -1.4]]) {
    const w = mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14), M(0x14161a, 0.3, 0.5), x, 0.34, z);
    w.rotation.z = Math.PI / 2; car.add(w);
  }
  g.add(car);
  // flight-test rings around the mansion
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x08202e, emissive: 0x36c8ff, emissiveIntensity: 2.2, transparent: true, opacity: 0.95 });
  const ringSpots = [
    [372, 226, 0.4], [340, 262, -0.4], [284, 250, 2.8], [258, 196, 1.2], [300, 128, 0.9], [356, 116, 0.2]
  ];
  ringSpots.forEach(([x, z, ry], i) => {
    const ring = mesh(new THREE.TorusGeometry(4.4, 0.22, 10, 40), ringMat.clone(), x, heightAt(x, z) + 13, z);
    ring.rotation.y = ry; g.add(ring);
    refs.rings.push(ring);
  });
  refs.mansionCenter = new THREE.Vector3(cx, Y, cz);
}

/* ---------- living room interior (under mansion) ---------- */
function buildLivingInterior(world, refs) {
  const C = LIVING_CENTER;
  const g = new THREE.Group(); g.position.copy(C); world.add(g);
  const W = 34, D = 24, H = 7;
  const floorM = M(0x6e5a44, 0.25, 0.55);
  const floor = mesh(new THREE.PlaneGeometry(W, D), floorM, 0, 0, 0); floor.rotation.x = -Math.PI / 2; g.add(floor);
  const wallM = M(0xd8d2c4, 0.05, 0.9);
  const mkWall = (w, h, d, x, y, z) => g.add(mesh(new THREE.BoxGeometry(w, h, d), wallM, x, y, z));
  mkWall(W, H, 0.6, 0, H / 2, -D / 2); mkWall(W, H, 0.6, 0, H / 2, D / 2);
  mkWall(0.6, H, D, -W / 2, H / 2, 0); mkWall(0.6, H, D, W / 2, H / 2, 0);
  g.add(mesh(new THREE.BoxGeometry(W, 0.4, D), M(0xcdc6b8, 0.05, 0.9), 0, H, 0));
  // glass wall facing "sea" (painted backdrop) on east side
  const seaView = new THREE.Mesh(new THREE.PlaneGeometry(D, H), new THREE.MeshBasicMaterial({
    map: canvasTexture(1024, 512, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#7fb8dd'); grad.addColorStop(0.45, '#cfe9f5'); grad.addColorStop(0.55, '#c8a878'); grad.addColorStop(0.62, '#1b7fae'); grad.addColorStop(1, '#0d4d6e');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (let i = 0; i < 14; i++) { ctx.beginPath(); ctx.ellipse(rnd() * w, rr(30, 150), rr(30, 90), rr(8, 18), 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(w * 0.78, 80, 34, 0, Math.PI * 2); ctx.fill();
    })
  }));
  seaView.position.set(W / 2 - 0.35, H / 2, 0); seaView.rotation.y = -Math.PI / 2; g.add(seaView);
  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(D, H), new THREE.MeshStandardMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.12, metalness: 0.6, roughness: 0.1 }));
  glassPane.position.set(W / 2 - 0.7, H / 2, 0); glassPane.rotation.y = -Math.PI / 2; g.add(glassPane);
  // furniture: sofa, chairs, table, fireplace
  const sofaM = M(0x8a8f96, 0.05, 0.9), woodM = M(0x4a3a28, 0.2, 0.6);
  const sofa = new THREE.Group(); sofa.position.set(2, 0, 2); sofa.rotation.y = Math.PI / 2; g.add(sofa);
  sofa.add(mesh(RB(3.6, 0.7, 1.1, 0.12), sofaM, 0, 0.55, 0));
  sofa.add(mesh(RB(3.6, 0.9, 0.3, 0.12), sofaM, 0, 1.05, -0.45));
  for (const sx of [-1.7, 1.7]) sofa.add(mesh(RB(0.35, 0.7, 1.1, 0.1), sofaM, sx, 0.8, 0));
  const table = mesh(RB(2.6, 0.12, 1.2, 0.04), M(0x2c2c30, 0.6, 0.3), 4.6, 0.5, 2); g.add(table);
  for (const [x, z] of [[3.5, 1.5], [5.7, 1.5], [3.5, 2.5], [5.7, 2.5]])
    g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), M(0x222222, 0.6, 0.4), x, 0.25, z));
  const fire = new THREE.Group(); fire.position.set(-6, 0, -D / 2 + 1); g.add(fire);
  fire.add(mesh(RB(3.4, 2.6, 0.7, 0.08), M(0x8a7a68, 0.1, 0.9), 0, 1.3, 0));
  const fireMat = new THREE.MeshStandardMaterial({ color: 0x1a0d02, emissive: 0xff8a3a, emissiveIntensity: 2.4 });
  fire.add(mesh(RB(1.8, 1.1, 0.3, 0.06), fireMat, 0, 0.85, 0.4));
  const fireLight = new THREE.PointLight(0xff9a4a, 50, 22, 1.8); fireLight.position.set(-6, 2, -8); g.add(fireLight);
  refs.living.fireLight = fireLight; refs.living.fireMat = fireMat;
  // big screen (news / press conference)
  const screenCanvas = document.createElement('canvas'); screenCanvas.width = 1024; screenCanvas.height = 576;
  const screenTex = new THREE.CanvasTexture(screenCanvas); screenTex.colorSpace = THREE.SRGBColorSpace;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 4.8), new THREE.MeshBasicMaterial({ map: screenTex }));
  scr.position.set(-W / 2 + 0.36, 3.4, 0); scr.rotation.y = Math.PI / 2; g.add(scr);
  refs.living.redrawScreen = (big, small, bg = '#0d2c47') => {
    const ctx = screenCanvas.getContext('2d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 1024, 576);
    ctx.fillStyle = 'rgba(255,255,255,.07)';
    for (let x = 0; x < 1024; x += 64) ctx.fillRect(x, 0, 2, 576);
    ctx.fillStyle = '#ff5a4e'; ctx.fillRect(0, 24, 300, 54);
    ctx.fillStyle = '#fff'; ctx.font = '900 34px Arial'; ctx.fillText('  ● LIVE', 12, 64);
    ctx.textAlign = 'center'; ctx.font = '900 74px Arial';
    const words = (big || '').split('\n');
    words.forEach((ln, i) => ctx.fillText(ln, 512, 240 + i * 86));
    ctx.font = '600 34px Arial'; ctx.fillStyle = '#bfefff';
    ctx.fillText(small || '', 512, 500);
    screenTex.needsUpdate = true;
  };
  refs.living.redrawScreen('STARK INDUSTRIES', '“Effective immediately…”');
  const sunLight = new THREE.SpotLight(0xffe6c0, 120, 60, 0.9, 0.5, 1.2);
  sunLight.position.set(W / 2 - 2, H - 1, 0); sunLight.target.position.set(-4, 0.5, 0);
  g.add(sunLight, sunLight.target);
  const amb = new THREE.PointLight(0xfff1d8, 55, 40, 1.6); amb.position.set(0, 5.5, 0); g.add(amb);
  refs.living.screenPos = new THREE.Vector3(C.x - W / 2 + 2, C.y, C.z);
  refs.living.sofaPos = new THREE.Vector3(C.x + 2, C.y, C.z + 2);
}

/* ---------- workshop interior (under mansion, east of living) ---------- */
function buildWorkshop(world, refs) {
  const C = WORKSHOP_CENTER;
  const g = new THREE.Group(); g.position.copy(C); world.add(g);
  const W = 36, D = 26, H = 8;
  const floorTex = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#23282e'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(111,216,255,.35)'; ctx.lineWidth = 2;
    for (let i = 0; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(i * 64, 0); ctx.lineTo(i * 64, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i * 64); ctx.lineTo(w, i * 64); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 300; i++) ctx.fillRect(rnd() * w, rnd() * h, 3, 3);
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(4, 3);
  const floor = mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: floorTex, metalness: 0.5, roughness: 0.45 }), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2; g.add(floor);
  const wallTex = canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#39414a'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 3;
    for (let i = 0; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(i * 128, 0); ctx.lineTo(i * 128, h); ctx.stroke(); }
    ctx.strokeStyle = '#6fd8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, h * 0.3); ctx.lineTo(w, h * 0.3); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.08)'; for (let i = 0; i < 120; i++) ctx.fillRect(rnd() * w, rnd() * h, 4, 2);
  });
  wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping; wallTex.repeat.set(3, 1);
  const wallM = new THREE.MeshStandardMaterial({ map: wallTex, metalness: 0.55, roughness: 0.5 });
  const mkWall = (w, h, d, x, y, z) => g.add(mesh(new THREE.BoxGeometry(w, h, d), wallM, x, y, z));
  mkWall(W, H, 0.5, 0, H / 2, -D / 2); mkWall(W, H, 0.5, 0, H / 2, D / 2);
  mkWall(0.5, H, D, -W / 2, H / 2, 0); mkWall(0.5, H, D, W / 2, H / 2, 0);
  g.add(mesh(new THREE.BoxGeometry(W, 0.4, D), M(0x2b3038, 0.5, 0.6), 0, H, 0));
  // central circular platform with glowing ring
  const plat = mesh(new THREE.CylinderGeometry(4.6, 5, 0.5, 36), metalMat(0x565e66, 0.7, 0.35), 0, 0.25, 0); g.add(plat);
  const platRingMat = new THREE.MeshStandardMaterial({ color: 0x08202e, emissive: 0x36c8ff, emissiveIntensity: 2.4 });
  const platRing = mesh(new THREE.TorusGeometry(4.4, 0.09, 10, 60), platRingMat, 0, 0.52, 0);
  platRing.rotation.x = Math.PI / 2; g.add(platRing);
  // hologram suit above platform
  const holo = buildSuit('mark3');
  const holoMat = new THREE.MeshBasicMaterial({ color: 0x4fc4ff, wireframe: true, transparent: true, opacity: 0.4 });
  holo.group.traverse(o => { if (o.isMesh) { o.material = holoMat; o.castShadow = false; } });
  holo.group.position.set(0, 0.7, 0); g.add(holo.group);
  refs.workshop.holo = holo.group; refs.workshop.platRingMat = platRingMat;
  // suit stands: Mark II (east), Mark III (west) — visibility toggled by story
  const mkStand = (suitId, x, z, ry) => {
    const st = new THREE.Group(); st.position.set(x, 0, z); st.rotation.y = ry; g.add(st);
    st.add(mesh(new THREE.CylinderGeometry(1.5, 1.8, 0.4, 20), metalMat(0x4a5158, 0.6, 0.4), 0, 0.2, 0));
    const suit = buildSuit(suitId); suit.group.position.y = 0.4; st.add(suit.group);
    // gantry frame
    const frameM = metalMat(0x39414a, 0.6, 0.45);
    for (const sx of [-1, 1]) st.add(mesh(RB(0.18, 3.4, 0.18, 0.03), frameM, sx * 1.1, 1.9, -0.5));
    st.add(mesh(RB(2.6, 0.2, 0.2, 0.04), frameM, 0, 3.65, -0.5));
    return { group: st, suit };
  };
  const stand2 = mkStand('mark2', 11, -6, -0.5);
  const stand3 = mkStand('mark3', -11, -6, 0.5);
  refs.workshop.stand2 = stand2; refs.workshop.stand3 = stand3;
  // robotic arms flanking platform
  const robotArms = [];
  for (const sx of [-1, 1]) {
    const base = new THREE.Group(); base.position.set(sx * 8.5, 0, -3.5); g.add(base);
    base.add(mesh(new THREE.CylinderGeometry(0.7, 0.9, 1.1, 14), metalMat(0x39414a, 0.6, 0.45), 0, 0.55, 0));
    const shoulder = new THREE.Group(); shoulder.position.y = 1.3; base.add(shoulder);
    const up = mesh(RB(0.42, 2.4, 0.42, 0.06), metalMat(sx < 0 ? 0xb51d23 : 0xd8dee4, 0.4, 0.5), 0, 1.2, 0); shoulder.add(up);
    const elbow = new THREE.Group(); elbow.position.y = 2.4; shoulder.add(elbow);
    const fore = mesh(RB(0.34, 2.1, 0.34, 0.05), metalMat(0x8a939c, 0.5, 0.45), 0, 1.05, 0); elbow.add(fore);
    const wrist = mesh(new THREE.SphereGeometry(0.3, 12, 10), metalMat(0x39414a, 0.6, 0.4), 0, 2.2, 0); elbow.add(wrist);
    shoulder.rotation.z = sx * 0.5; elbow.rotation.z = -sx * 1.1;
    robotArms.push({ base, shoulder, elbow, sx });
  }
  refs.workshop.robotArms = robotArms;
  // wall screens with graphs
  const screenDraw = (title) => canvasTexture(512, 300, (ctx, w, h) => {
    ctx.fillStyle = '#06121e'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1b4b73'; ctx.lineWidth = 2; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#6fd8ff'; ctx.font = '800 30px monospace'; ctx.fillText(title, 24, 48);
    ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 4; ctx.beginPath();
    for (let x = 0; x < w - 60; x += 8) ctx.lineTo(30 + x, 170 + Math.sin(x * 0.04) * 44 + Math.sin(x * 0.11) * 16);
    ctx.stroke();
    ctx.strokeStyle = '#ffb03a'; ctx.beginPath();
    for (let x = 0; x < w - 60; x += 8) ctx.lineTo(30 + x, 230 + Math.cos(x * 0.03) * 26);
    ctx.stroke();
    ctx.fillStyle = '#9fc2da'; ctx.font = '700 20px monospace';
    ctx.fillText('ARC REACTOR OUTPUT  ·  GJ/s', 24, 92);
    ctx.fillText('SUIT INTEGRITY  ▓▓▓▓▓▓▓░░░  71%', 24, h - 20);
  });
  [['REPULSOR ARRAY', -W / 2 + 0.3, 3.8, 0, Math.PI / 2], ['FLIGHT STABILIZERS', 0, 3.8, -D / 2 + 0.3, 0], ['MARK IV — CONCEPT', W / 2 - 0.3, 3.8, 2, -Math.PI / 2]].forEach(([t, x, y, z, ry]) => {
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.75), new THREE.MeshBasicMaterial({ map: screenDraw(t) }));
    scr.position.set(x, y, z); scr.rotation.y = ry; g.add(scr);
  });
  // pedestal with the original reactor in a glass case ("proof that Tony Stark has a heart")
  const ped = new THREE.Group(); ped.position.set(6, 0, 9); g.add(ped);
  ped.add(mesh(new THREE.CylinderGeometry(0.7, 0.85, 1.15, 16), metalMat(0x39414a, 0.6, 0.4), 0, 0.57, 0));
  const caseReactorMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xbfefff, emissiveIntensity: 1.8 });
  const caseReactor = new THREE.Group(); caseReactor.position.y = 1.45; ped.add(caseReactor);
  caseReactor.add(mesh(new THREE.TorusGeometry(0.24, 0.07, 10, 24), metalMat(0x8a6a34, 0.8, 0.3), 0, 0, 0));
  const cr = mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.08, 20), caseReactorMat, 0, 0, 0); cr.rotation.x = Math.PI / 2; caseReactor.add(cr);
  const glassCase = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1, 18, 1, true), new THREE.MeshStandardMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.16, metalness: 0.4, roughness: 0.1, side: THREE.DoubleSide }));
  glassCase.position.y = 1.5; ped.add(glassCase);
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.5), new THREE.MeshBasicMaterial({
    map: canvasTexture(512, 150, (ctx, w, h) => {
      ctx.fillStyle = '#141a20'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#c8a13b'; ctx.lineWidth = 5; ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#ffe9bb'; ctx.font = '700 40px Georgia'; ctx.textAlign = 'center';
      ctx.fillText('“Proof that Tony Stark', w / 2, 62);
      ctx.fillText('has a heart.”', w / 2, 112);
    })
  }));
  plaque.position.set(0, 0.75, 0.85); ped.add(plaque);
  refs.workshop.pedestalPos = new THREE.Vector3(C.x + 6, C.y, C.z + 10.5);
  // tool cabinets + work tables
  for (let i = 0; i < 3; i++) {
    const cab = new THREE.Group(); cab.position.set(-14 + i * 3.2, 0, D / 2 - 2.2); g.add(cab);
    cab.add(mesh(RB(2.6, 2.2, 1, 0.05), metalMat(0x39414a, 0.55, 0.45), 0, 1.1, 0));
    for (let d = 0; d < 4; d++) cab.add(mesh(RB(2.2, 0.08, 0.06, 0.02), M(0x14181e, 0.5, 0.4), 0, 0.5 + d * 0.48, 0.53));
  }
  const table = new THREE.Group(); table.position.set(-7, 0, 8); g.add(table);
  table.add(mesh(RB(5, 0.18, 1.8, 0.04), metalMat(0x565e66, 0.6, 0.4), 0, 1, 0));
  for (const [x, z] of [[-2.3, -0.7], [2.3, -0.7], [-2.3, 0.7], [2.3, 0.7]])
    table.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 8), M(0x2c2c2c, 0.6, 0.4), x, 0.5, z));
  // spare armor parts on table (unpainted plates)
  for (let i = 0; i < 4; i++) {
    const p = mesh(RB(rr(0.7, 1.2), 0.14, rr(0.5, 0.9), 0.04), metalMat(i % 2 ? 0xd8dee4 : 0xb51d23, 0.3, 0.5), -1.8 + i * 1.2, 1.16, rr(-0.5, 0.5));
    p.rotation.y = rnd() * 3; table.add(p);
  }
  // overhead lights
  const labLight = new THREE.PointLight(0xbfe8ff, 90, 55, 1.7); labLight.position.set(0, 6.5, 0); g.add(labLight);
  const labLight2 = new THREE.PointLight(0xffe9c4, 40, 30, 1.8); labLight2.position.set(10, 5, 8); g.add(labLight2);
  refs.workshop.station2Pos = new THREE.Vector3(C.x + 11, C.y, C.z - 4.2);
  refs.workshop.station3Pos = new THREE.Vector3(C.x - 11, C.y, C.z - 4.2);
  refs.workshop.platformPos = new THREE.Vector3(C.x, C.y, C.z + 5.5);
}

/* ---------- Stark Industries HQ ---------- */
function buildHQ(world, refs) {
  const g = new THREE.Group(); world.add(g);
  const cx = 190, cz = -310, Y = heightAt(cx, cz);
  const towerM = metalMat(0x7e93a8, 0.35, 0.7);
  const glassM = new THREE.MeshStandardMaterial({ color: 0x2a4d68, metalness: 0.8, roughness: 0.18, transparent: true, opacity: 0.8, envMapIntensity: 1.3 });
  const mkTower = (x, z, w, d, hgt, m) => {
    const t = new THREE.Group(); t.position.set(x, heightAt(x, z), z);
    t.add(mesh(RB(w, hgt, d, 0.15), m, 0, hgt / 2, 0));
    t.add(mesh(RB(w + 0.8, 0.6, d + 0.8, 0.05), M(0x2c343c, 0.5, 0.5), 0, hgt + 0.3, 0));
    g.add(t); return t;
  };
  mkTower(cx - 34, cz - 18, 14, 14, 34, towerM);
  mkTower(cx + 30, cz - 26, 12, 12, 44, glassM);
  mkTower(cx - 44, cz + 16, 10, 12, 22, glassM);
  mkTower(cx + 42, cz + 20, 16, 12, 26, towerM);
  mkTower(cx + 8, cz - 44, 18, 10, 30, towerM);
  // main HQ tower with sign
  const main = mkTower(cx, cz - 12, 20, 16, 52, towerM);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(16, 3.4), new THREE.MeshBasicMaterial({
    map: canvasTexture(1024, 220, (ctx, w, h) => {
      ctx.fillStyle = '#10161c'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#6fd8ff'; ctx.lineWidth = 5; ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#ffffff'; ctx.font = '900 96px Arial'; ctx.textAlign = 'center';
      ctx.fillText('STARK INDUSTRIES', w / 2, 128);
      ctx.fillStyle = '#6fd8ff'; ctx.font = '700 36px Arial'; ctx.fillText('A R C   R E A C T O R   F A C I L I T Y', w / 2, 184);
    })
  }));
  sign.position.set(0, 44, 8.15); main.add(sign);
  // entrance canopy + plaza
  const plaza = mesh(new THREE.CylinderGeometry(26, 27, 0.4, 36), M(0x565e66, 0.5, 0.6), cx, Y + 0.2, cz + 18);
  g.add(plaza);
  // THE big arc reactor behind the main tower (final arena)
  const reactor = new THREE.Group(); reactor.position.set(cx, Y, cz - 34); g.add(reactor);
  reactor.add(mesh(new THREE.CylinderGeometry(7.5, 8.5, 2, 28), M(0x39414a, 0.5, 0.5), 0, 1, 0));
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x0a141c, emissive: 0x9fe4ff, emissiveIntensity: 2.6, roughness: 0.3 });
  const core = mesh(new THREE.CylinderGeometry(3.4, 3.4, 7, 28), coreMat, 0, 5.2, 0); reactor.add(core);
  const ringTop = mesh(new THREE.TorusGeometry(4.6, 0.45, 12, 40), metalMat(0x8a939c, 0.45, 0.7), 0, 8.6, 0);
  ringTop.rotation.x = Math.PI / 2; reactor.add(ringTop);
  const ringGlowMat = new THREE.MeshStandardMaterial({ color: 0x08202e, emissive: 0x6fd8ff, emissiveIntensity: 2.8 });
  for (const y of [2.4, 5.2, 8]) {
    const r = mesh(new THREE.TorusGeometry(3.62, 0.16, 10, 40), ringGlowMat, 0, y, 0);
    r.rotation.x = Math.PI / 2; reactor.add(r);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    reactor.add(mesh(RB(0.7, 7.5, 0.7, 0.08), M(0x4a5158, 0.5, 0.5), Math.cos(a) * 5.6, 4.6, Math.sin(a) * 5.6));
  }
  const reactorLight = new THREE.PointLight(0x9fe4ff, 220, 90, 1.7); reactorLight.position.set(cx, Y + 7, cz - 34); g.add(reactorLight);
  refs.hq.reactorCoreMat = coreMat; refs.hq.reactorRingMat = ringGlowMat; refs.hq.reactorLight = reactorLight;
  refs.hq.reactorPos = new THREE.Vector3(cx, Y, cz - 34);
  // control console in front of reactor (Pepper overloads this)
  const console_ = new THREE.Group(); console_.position.set(cx + 13, Y, cz - 20); console_.rotation.y = -2.4; g.add(console_);
  console_.add(mesh(RB(3.2, 1.1, 1.1, 0.06), metalMat(0x39414a, 0.55, 0.45), 0, 0.55, 0));
  const conMat = new THREE.MeshStandardMaterial({ color: 0x0a1a08, emissive: 0x4ade80, emissiveIntensity: 1.6 });
  const conScreen = mesh(RB(2.8, 0.08, 0.85, 0.02), conMat, 0, 1.15, 0); conScreen.rotation.x = -0.4; console_.add(conScreen);
  refs.hq.consolePos = new THREE.Vector3(cx + 13, Y, cz - 20);
  refs.hq.plazaPos = new THREE.Vector3(cx, Y, cz + 18);
  refs.hq.entrancePos = new THREE.Vector3(cx, Y, cz + 2);
  refs.hq.Y = Y;
  const hb = barrelProp(refs, cx - 16, Y, cz + 26, true); g.add(hb);
  const hb2 = barrelProp(refs, cx + 20, Y, cz + 8, true); g.add(hb2);
}

/* ---------- rescue camp + test range ---------- */
function buildCampAndRange(world, refs) {
  const g = new THREE.Group(); world.add(g);
  // camp (south-east flat spot)
  const cx = 130, cz = 330;
  const tentM = M(0x6d6a4e, 0.05, 1);
  for (let i = 0; i < 5; i++) {
    const x = cx + rr(-22, 22), z = cz + rr(-18, 18);
    const tent = new THREE.Group(); tent.position.set(x, heightAt(x, z), z); tent.rotation.y = rr(0, 3);
    const body = mesh(new THREE.CylinderGeometry(0.01, 2.4, 2.6, 4, 1), tentM, 0, 1.3, 0);
    body.rotation.y = Math.PI / 4; body.scale.set(1.4, 1, 1); tent.add(body);
    g.add(tent);
  }
  const watch = new THREE.Group(); watch.position.set(cx - 18, heightAt(cx - 18, cz - 14), cz - 14);
  for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]])
    watch.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 6, 8), M(0x5a4a36, 0.2, 0.9), x, 3, z));
  watch.add(mesh(RB(4, 0.25, 4, 0.05), M(0x6e5c3d, 0.1, 0.9), 0, 6.1, 0));
  watch.add(mesh(RB(3.4, 1.1, 3.4, 0.05), tentM, 0, 6.8, 0));
  g.add(watch);
  const flagPole = mesh(new THREE.CylinderGeometry(0.07, 0.07, 7, 8), M(0x8a939c, 0.7, 0.4), cx + 6, heightAt(cx + 6, cz) + 3.5, cz);
  g.add(flagPole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.2), new THREE.MeshBasicMaterial({
    map: canvasTexture(256, 144, (ctx, w, h) => {
      ctx.fillStyle = '#b51d23'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(w / 2, h / 2, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6fd8ff'; ctx.beginPath(); ctx.arc(w / 2, h / 2, 13, 0, Math.PI * 2); ctx.fill();
    }), side: THREE.DoubleSide
  }));
  flag.position.set(cx + 7.2, heightAt(cx + 6, cz) + 6.2, cz); g.add(flag);
  refs.campFlag = flag; refs.campPos = new THREE.Vector3(cx, heightAt(cx, cz), cz);
  // test range target boards
  const rx = -40, rz = 120;
  for (let i = 0; i < 4; i++) {
    const x = rx - 18 + i * 12, z = rz - 8 + (i % 2) * 14;
    const board = new THREE.Group(); board.position.set(x, heightAt(x, z), z); board.rotation.y = rr(-0.4, 0.4);
    board.add(mesh(RB(0.25, 3.2, 0.25, 0.04), M(0x5a4a36, 0.2, 0.9), 0, 1.6, 0));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshStandardMaterial({
      map: canvasTexture(256, 256, (ctx, w, h) => {
        ctx.fillStyle = '#e8e0cc'; ctx.fillRect(0, 0, w, h);
        const rings = ['#20262b', '#e8e8e8', '#b51d23', '#e8e8e8', '#b51d23'];
        rings.forEach((c, i2) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(128, 128, 118 - i2 * 24, 0, Math.PI * 2); ctx.fill(); });
      }), roughness: 0.9
    }));
    face.position.set(0, 2.6, 0.2); board.add(face);
    board.add(mesh(new THREE.BoxGeometry(2.5, 2.5, 0.08), M(0x6e5c3d, 0.1, 0.9), 0, 2.6, 0.14));
    g.add(board);
  }
  refs.rangePos = new THREE.Vector3(rx, heightAt(rx, rz), rz);
}
export { SUITS };
