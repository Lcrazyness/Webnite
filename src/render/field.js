// Everything in a match that is not the island or a person near you: builds, loot, chests, the airship, storm, rockets and distant players.
import * as THREE from 'three';
import items from '../../config/items.json' with { type: 'json' };
import royale from '../../config/royale.json' with { type: 'json' };
import guns from '../../config/weapons.json' with { type: 'json' };
import { describe } from '../../shared/rules/inventory.js';
import { PIECES, shapes } from '../../shared/rules/building.js';
import { lite, onLite } from './lite.js';
import { gearMaterial, inkMaterial, shapeOf } from './gear.js';
import { toonMaterial } from './toon.js';
import { WHEELS } from './vehicles.js';

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
const MOST = 700;

/** Painted build materials: planks, bricks and riveted plate. */
function skin(kind) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d'), fill = (color, ...r) => { g.fillStyle = color; g.fillRect(...r); };
  if (kind === 'wood') { fill('#E9C08A', 0, 0, 128, 128); for (let i = 0; i < 4; i++) { fill(i % 2 ? '#DDB07A' : '#F0CB98', 0, i * 32 + 2, 128, 29); fill('#8E6236', 0, i * 32, 128, 3); fill('#C79660', 12 + i * 17, i * 32 + 12, 50, 2); } fill('#A97A48', 0, 0, 9, 128); fill('#A97A48', 119, 0, 9, 128); } else if (kind === 'stone') { fill('#8F8A88', 0, 0, 128, 128); for (let j = 0; j < 5; j++) for (let i = -1; i < 4; i++) fill(['#D8CFC8', '#C9BFB8', '#E2DAD3'][(i + j * 2 + 3) % 3], i * 43 + (j % 2) * 21 + 2, j * 26 + 2, 39, 22); } else { fill('#B9CBDA', 0, 0, 128, 128); fill('#D2E0EB', 8, 8, 112, 112); g.strokeStyle = '#7C93A8'; g.lineWidth = 5; g.beginPath(); g.moveTo(8, 8); g.lineTo(120, 120); g.moveTo(120, 8); g.lineTo(8, 120); g.stroke(); for (const [x, y] of [[14, 14], [114, 14], [14, 114], [114, 114], [64, 14], [64, 114]]) { g.fillStyle = '#60788E'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } }
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const white = (g) => { g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; };

/** Build materials without their pictures. */
const PLAIN = { wood: '#DDB07A', stone: '#C4BBB4', metal: '#C6D6E3' };
const PAINT = ['#E8502F', '#2F86E8', '#F2B632', '#3FAE5A', '#9A4FD8', '#F4F1E6'];

export class Field {
  constructor() {
    this.group = new THREE.Group();
    const box = white(new THREE.BoxGeometry(1, 1, 1)), tip = white(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4));
    this.builds = Object.fromEntries(['wood', 'stone', 'metal'].map((mat) => {
      const material = toonMaterial(), map = skin(mat); onLite(material, (low) => { material.map = low ? null : map; material.color.set(low ? PLAIN[mat] : '#FFFFFF'); }); material.userData.skin = map;
      return [mat, [box, tip].map((g) => { const mesh = new THREE.InstancedMesh(g, material, MOST); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0; mesh.setColorAt(0, c.set('#fff')); this.group.add(mesh); return mesh; })];
    }));
    this.ghostMaterial = new THREE.MeshBasicMaterial({ color: '#4FC3FF', transparent: true, opacity: 0.42, depthWrite: false });
    this.ghosts = Array.from({ length: 9 }, () => { const g = new THREE.Mesh(box, this.ghostMaterial); g.visible = false; g.renderOrder = 7; this.group.add(g); return g; });
    this.ghostTip = new THREE.Mesh(tip, this.ghostMaterial); this.ghostTip.visible = false; this.ghostTip.renderOrder = 7; this.group.add(this.ghostTip);

    this.pools = new Map();
    const glow = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.26, 0.4, 20).rotateX(-Math.PI / 2), glow, 260);
    this.beams = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.16, 1.5, 8, 1, true).translate(0, 0.75, 0), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), 260);
    for (const g of [this.rings, this.beams]) { g.frustumCulled = false; g.renderOrder = 6; g.count = 0; g.setColorAt(0, c); this.group.add(g); }

    this.ship = new THREE.Mesh(shapeOf('prop', 'airship'), gearMaterial()); this.ship.visible = false; this.group.add(this.ship);
    this.storm = stormWall(); this.group.add(this.storm);
    this.crowd = this.#pool('prop', 'figure', 110); this.crowdGuns = this.#pool('prop', 'figureGun', 110); this.chutes = this.#pool('glider', 'tarp', 110);
    this.weak = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.13, 20), new THREE.MeshBasicMaterial({ color: '#66E0FF', transparent: true, opacity: 0.95, depthTest: false, side: THREE.DoubleSide })); this.weak.renderOrder = 9; this.weak.visible = false; this.group.add(this.weak);
    this.pin = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 260, 8, 1, true), new THREE.MeshBasicMaterial({ color: '#FFE14D', transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, fog: false })); this.pin.visible = false; this.group.add(this.pin);
    this.time = 0; this.sort = 0; this.near = [];
    this.version = -1;
  }

  /** Give the graphics memory back. Shapes shared with other matches stay. */
  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
    for (const [mesh] of Object.values(this.builds)) { mesh.material.userData.skin.dispose(); mesh.material.dispose(); }
    for (const o of [this.rings, this.beams, this.storm, this.weak, this.pin]) { o.geometry.dispose(); o.material.dispose(); }
    this.ghostMaterial.dispose(); this.builds.wood[0].geometry.dispose(); this.builds.wood[1].geometry.dispose();
  }

  #pool(set, name, most = 60) {
    const key = `${set}.${name}`;
    if (!this.pools.has(key)) { const mesh = new THREE.InstancedMesh(shapeOf(set, name), gearMaterial(), most); mesh.frustumCulled = false; mesh.count = 0; mesh.castShadow = set === 'prop'; mesh.setColorAt(0, c.set('#fff')); this.group.add(mesh); this.pools.set(key, mesh); }
    return this.pools.get(key);
  }

  #put(mesh, x, y, z, yaw = 0, scale = 1, pitch = 0, tint = null) {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    m.compose(v.set(x, y, z), q.setFromEuler(e.set(pitch, yaw, 0)), typeof scale === 'number' ? s.setScalar(scale) : scale);
    mesh.setMatrixAt(mesh.count, m);
    mesh.setColorAt(mesh.count, tint ? c.set(tint) : c.setRGB(1, 1, 1));
    mesh.count++;
  }

  /** Copy the match's builds into the picture when something changed. Growing pieces rise into place. */
  #drawBuilds(building) {
    const growing = [...building.pieces.values()].some((p) => p.age < 0.4);
    if (building.version === this.version && !growing && !this.grew) return;
    this.version = building.version; this.grew = growing;
    for (const [a, b] of Object.values(this.builds)) a.count = b.count = 0;
    for (const p of building.pieces.values()) {
      const share = p.hp / p.most, k = 0.45 + 0.55 * Math.min(1, share * 1.3), rise = Math.min(1, 0.25 + p.age * 3);
      for (const part of p.shapes) {
        const mesh = this.builds[p.mat][part.shape ? 1 : 0];
        if (mesh.count >= MOST) continue;
        const [w, h, d] = part.size;
        m.compose(v.set(part.at[0], part.at[1] - (1 - rise) * h * 0.5, part.at[2]), q.setFromEuler(e.set(part.pitch, part.yaw, 0)), s.set(w, h * rise, d));
        mesh.setMatrixAt(mesh.count, m);
        mesh.setColorAt(mesh.count++, c.setRGB(k, k * (0.6 + 0.4 * share), k * (0.55 + 0.45 * share)));
      }
    }
    for (const pair of Object.values(this.builds)) for (const mesh of pair) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
  }

  /** Bodies, and wheels that roll and steer. Drawn part way between two steps, exactly like the people inside. */
  #drawVehicles(all, dt, eye, alpha) {
    this.rides ??= all.map((v, i) => {
      const paint = PAINT[i % PAINT.length], g = new THREE.Group(), body = new THREE.Mesh(shapeOf('vehicle', v.kind, paint), gearMaterial()), ink = new THREE.Mesh(body.geometry, inkMaterial()), wheels = [];
      body.castShadow = true; g.add(body, ink); g.rotation.order = 'YXZ';
      for (const [x, z] of WHEELS[v.kind]?.at ?? []) { const w = new THREE.Mesh(shapeOf('vehicle', `${v.kind}Wheel`, paint), gearMaterial()); w.position.set(x, WHEELS[v.kind].r, z); w.rotation.order = 'YXZ'; w.castShadow = true; g.add(w); wheels.push(w); }
      this.group.add(g);
      return { g, ink, wheels, roll: 0, steer: 0 };
    });
    all.forEach((v, i) => {
      const r = this.rides[i], { g } = r, far = Math.hypot(v.x - eye.x, v.z - eye.z);
      g.visible = !v.broken && far < 380;
      if (!g.visible) return;
      const o = v.last ?? v, mix = (k) => o[k] + (v[k] - o[k]) * alpha;
      g.position.set(mix('x'), mix('y'), mix('z')); g.rotation.set(mix('pitch'), mix('yaw'), mix('roll'));
      r.ink.visible = far < 45;
      if (!r.wheels.length || far > 120) return;
      r.roll += (v.speed * dt) / WHEELS[v.kind].r; r.steer += ((v.steer ?? 0) * -0.5 - r.steer) * Math.min(1, dt * 10);
      r.wheels.forEach((w, n) => w.rotation.set(r.roll, n < 2 ? r.steer : 0, 0));
    });
  }

  /** The see-through piece you are about to place. */
  ghost(plan, afford) {
    for (const g of this.ghosts) g.visible = false;
    this.ghostTip.visible = false;
    if (!plan) return;
    this.ghostMaterial.color.set(plan.ok && afford ? '#4FC3FF' : '#FF5555');
    shapes(plan).forEach((part, i) => { const g = part.shape ? this.ghostTip : this.ghosts[i]; g.visible = true; g.position.set(...part.at); g.rotation.set(part.pitch, part.yaw, 0, 'YXZ'); g.scale.set(...part.size); });
  }

  /** @param {object} o match, viewer position, and the players drawn as real models */
  update(dt, { match, eye, detailed, camera, alpha = 1, playerDistance = 420 }) {
    this.time += dt; this.sort -= dt;
    this.#drawBuilds(match.building);
    if (this.sort <= 0 || match.ground.version !== this.groundVersion) { this.sort = 0.3; this.groundVersion = match.ground.version; this.near = [...match.ground.near(eye.x, eye.z, lite.on ? 38 : 60)].slice(0, 250); }
    for (const mesh of this.pools.values()) mesh.count = 0;
    this.rings.count = this.beams.count = 0;
    for (const d of this.near) {
      const { item } = d, float = d.y + 0.42 + Math.sin(this.time * 2 + d.id) * 0.06, turn = this.time * 0.9 + d.id, { rarity } = describe(item);
      const color = item.kind === 'ammo' ? guns.ammo[item.type].color : item.kind === 'mat' ? items.mats[item.type].color : guns.rarities[rarity].color;
      if (item.kind === 'gun') this.#put(this.#pool('gun', item.type), d.x, float, d.z, turn, 1.45); else if (item.kind === 'heal') this.#put(this.#pool('heal', item.type), d.x, float - 0.1, d.z, turn, 1.6); else if (item.kind === 'ammo') this.#put(this.#pool('prop', `ammo_${item.type}`), d.x, float - 0.3, d.z, turn, 1.5); else this.#put(this.#pool('prop', item.type), d.x, float - 0.3, d.z, turn, 0.8);
      this.#put(this.rings, d.x, d.y + 0.05, d.z, 0, 1, 0, color);
      if (item.kind === 'gun' || item.kind === 'heal') this.#put(this.beams, d.x, d.y + 0.04, d.z, 0, rarity > 2 ? 1.5 : 1, 0, color);
    }
    for (const b of match.chests) {
      if (Math.abs(b.x - eye.x) > 110 || Math.abs(b.z - eye.z) > 110) if (!b.falling) continue;
      const name = b.kind === 'chest' ? 'chest' : b.kind === 'supply' ? 'supply' : 'ammobox';
      this.#put(this.#pool('prop', b.open && !b.falling ? `${name}Open` : name, 110), b.x, b.y, b.z, b.yaw);
      if (b.falling) this.#put(this.#pool('prop', 'balloon', 4), b.x, b.y, b.z);
      if (!b.open) this.#put(this.beams, b.x, b.y + 0.1, b.z, 0, s.set(3.4, 0.9 + Math.sin(this.time * 3) * 0.12, 2.6), 0, name === 'ammobox' ? '#5C8A3C' : '#FFC93C');
      if (b.kind === 'supply' && b.falling) this.#put(this.beams, b.x, b.floor, b.z, 0, s.set(5, 40, 5), 0, '#66B8FF');
    }
    const { seen } = match.cover; seen.length = 0;
    for (const p of match.living) {
      if (p.aboard || detailed.has(p)) continue;
      // Far players are simulated a few times a second; glide between those steps.
      const w = (p.view ??= { x: p.position.x, y: p.position.y, z: p.position.z, player: p }), k = Math.hypot(w.x - p.position.x, w.z - p.position.z) > 8 ? 1 : Math.min(1, dt * 9);
      w.x += (p.position.x - w.x) * k; w.y += (p.position.y - w.y) * k; w.z += (p.position.z - w.z) * k;
      const { x, y, z } = w, far = Math.hypot(x - eye.x, z - eye.z);
      if (far > 420) continue;
      seen.push(w); // Preserve the existing hit-test range even when this proxy is not drawn.
      if (far > playerDistance) continue;
      const bob = p.flatSpeed > 1 ? Math.abs(Math.sin(this.time * 9 + p.team)) * 0.08 : 0;
      this.#put(this.crowd, x, p.knocked ? y - 0.5 : y + bob, z, p.yaw, 1, p.state === 'dive' ? 1.2 : 0, `hsl(${(p.look ?? 0) % 360},55%,62%)`);
      if (p.weapon.item && !p.knocked && p.state !== 'dive' && p.state !== 'glide') this.#put(this.crowdGuns, x, y + bob, z, p.yaw);
      if (p.state === 'glide') this.#put(this.chutes, x, y - 0.6, z, p.yaw, 1);
    }
    for (const r of match.rockets) this.#put(this.#pool('prop', 'charge'), r.x, r.y, r.z, Math.atan2(r.dx, r.dz), 1.5, -Math.asin(r.dy / (Math.hypot(r.dx, r.dy, r.dz) || 1)));
    for (const mesh of [...this.pools.values(), this.rings, this.beams]) { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }

    for (const t of match.towers) { this.#put(this.#pool('prop', 'tower', 12), t.x, t.y, t.z, 0); if (!(t.cool > match.time)) this.#put(this.beams, t.x, t.y, t.z, 0, s.set(4, 12, 4), 0, '#7FE0F2'); }
    for (const k of match.cards) { this.#put(this.#pool('prop', 'card', 12), k.x, k.y + 0.3, k.z, this.time * 1.6, 1.2); this.#put(this.beams, k.x, k.y, k.z, 0, s.set(2, 5, 2), 0, '#FFD23C'); }
    for (const mesh of [this.pools.get('prop.tower'), this.pools.get('prop.card'), this.beams]) if (mesh) { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    this.#drawVehicles(match.vehicles.all, dt, eye, alpha);
    const flying = match.ship && !match.ship.gone;
    this.ship.visible = !!flying;
    if (flying) { const at = match.shipAt(match.ship.time); this.ship.position.set(at.x, at.y, at.z); this.ship.rotation.y = at.yaw; }
    const { storm } = match;
    this.storm.visible = match.phase !== 'wait' && storm.radius < royale.storm.first - 0.1;
    this.storm.position.set(storm.x, 0, storm.z); this.storm.scale.set(Math.max(0.05, storm.radius), 1, Math.max(0.05, storm.radius));
    this.storm.material.uniforms.uTime.value = this.time; this.storm.material.uniforms.uRadius.value = storm.radius;
    this.weak.quaternion.copy(camera.quaternion);
  }
}

function stormWall() {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { uTime: { value: 0 }, uRadius: { value: 100 } },
    vertexShader: 'varying vec2 vAt; varying float vY; uniform float uRadius; void main() { vAt = vec2(uv.x * 6.2832 * uRadius, position.y); vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vAt; varying float vY; uniform float uTime;
      float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        #ifdef LOW
        float cloud = 0.5;
        #else
        float a = n(vAt * vec2(0.045, 0.02) + vec2(uTime * 0.25, -uTime * 0.12)), b = n(vAt * vec2(0.12, 0.05) - vec2(uTime * 0.3, uTime * 0.2));
        float cloud = a * 0.65 + b * 0.35;
        #endif
        vec3 c = cloud < 0.42 ? vec3(0.17, 0.05, 0.38) : cloud < 0.6 ? vec3(0.30, 0.09, 0.60) : vec3(0.52, 0.22, 0.90);
        float foot = smoothstep(14.0, 0.0, vY);
        gl_FragColor = vec4(c + foot * vec3(0.25, 0.12, 0.3), mix(0.55, 0.86, foot) * smoothstep(190.0, 90.0, vY));
        #include <colorspace_fragment>
      }`,
  });
  onLite(material, (low) => { material.defines = low ? { LOW: 1 } : {}; });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 200, 96, 1, true).translate(0, 90, 0), material);
  wall.renderOrder = 8; wall.frustumCulled = false; wall.visible = false;
  return wall;
}
export { PIECES };
