import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildHuman, buildSuit, buildTank, buildDrone, buildMissile, SUITS, nameSprite } from './models.js';
import { buildWorld, heightAt, LOCATIONS, INTERIOR_Y, CAVE_CENTER, LIVING_CENTER, WORKSHOP_CENTER } from './world.js';
import { sound } from './audio.js';
import './style.css';

const $ = id => document.getElementById(id);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const rand = (a, b) => a + Math.random() * (b - a);
const dist2d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/* =============== SETTINGS + SAVE =============== */
const SAVE_KEY = 'stark-flight-save-v1';
const defaultSettings = { quality: 'medium', bloom: true, volume: 0.8, sens: 1.0, invert: false, subs: true, shake: false };
let save = { completed: [], current: 0, maxUnlocked: 0, settings: { ...defaultSettings } };
try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (s && s.settings) save = { ...save, ...s, settings: { ...defaultSettings, ...s.settings } }; } catch (e) { /* fresh */ }
const SET = save.settings;
function persist() {
  save.settings = SET;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* private mode */ }
}

/* =============== RENDERER / SCENE =============== */
const app = $('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fc6e2);
scene.fog = new THREE.Fog(0xd8c4a0, 260, 1150);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.06).texture;
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 3000);
camera.position.set(330, 30, 230);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.65, 0.82);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* lights */
const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x8a6f4a, 0.75); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe8c0, 2.9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -160; sun.shadow.camera.right = 160;
sun.shadow.camera.top = 160; sun.shadow.camera.bottom = -160;
sun.shadow.camera.near = 10; sun.shadow.camera.far = 700;
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6;
scene.add(sun); scene.add(sun.target);
/* sky dome gradient */
{
  const skyGeo = new THREE.SphereGeometry(1800, 24, 14);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x4a90c4) }, mid: { value: new THREE.Color(0xa8cfe4) }, bot: { value: new THREE.Color(0xe8d3a8) } },
    vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot; void main(){ float h=normalize(vP).y; vec3 c = h>0.12 ? mix(mid,top,smoothstep(0.12,0.65,h)) : mix(bot,mid,smoothstep(-0.08,0.12,h)); gl_FragColor=vec4(c,1.0); }'
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));
  const sunBall = new THREE.Mesh(new THREE.SphereGeometry(26, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff2cf, fog: false }));
  sunBall.position.set(-700, 520, -900); scene.add(sunBall);
}
const W = buildWorld(scene);

/* =============== GAME STATE =============== */
const G = {
  booted: false, inMenu: true, playing: false, paused: false, dead: false,
  cinematic: null, dialogue: null, crafting: false, bigMapOpen: false,
  missionIdx: save.current || 0, stage: 0, counters: {},
  mode: 'human', suitId: null,
  zone: 'surface',
  health: 100, maxHealth: 100, energy: 100, missiles: 0,
  vel: new THREE.Vector3(), yaw: 0, camYaw: 0.6, camPitch: 0.18,
  grounded: true, airTime: 0, walkPhase: 0, lastDamageT: -9, time: 0,
  lockTarget: null, waypoint: null, waypointLabel: '',
  suppressUnlockPause: false, dragging: false, startedOnce: false,
  boss: null, bossPhase: 1, icing: false, icingTime: 0, slowWalk: false,
  currentInteract: null, holdProgress: 0, objectiveText: '', objectiveTitle: '',
  completePendingNext: false, freeRoam: false, convoyAnim: 0, demoMissile: null,
  suitUpAnim: null, flashLight: null, muzzleLight: null,
  mapCenter: new THREE.Vector2(0, 0), mapZoom: 1, mapSelected: null, mapDragged: false,
  lastInteractKey: false, meleeCd: 0, chestCd: 0, fireCd: 0, missileCd: 0, flameOn: false,
  hammerGroup: null
};
const keys = {};
const player = { rig: null, group: null, thrusters: [] };

const ZONES = {
  surface: null,
  cave: { c: CAVE_CENTER, hx: 38, hz: 17 },
  living: { c: LIVING_CENTER, hx: 17, hz: 12 },
  workshop: { c: WORKSHOP_CENTER, hx: 18, hz: 13 }
};
function groundAt(x, z, zone = G.zone) {
  if (zone === 'cave' || zone === 'living' || zone === 'workshop') return INTERIOR_Y;
  return heightAt(x, z);
}
function surfacePos(x, z, yOff = 0) { return V3(x, heightAt(x, z) + yOff, z); }
function interiorPos(center, dx, dz, yOff = 0) { return V3(center.x + dx, INTERIOR_Y + yOff, center.z + dz); }

const OBSTACLES = [
  { x: 320, z: 170, r: 10, h: 9 }, { x: 294, z: 184, r: 6, h: 4 },
  { x: 156, z: -328, r: 11, h: 34 }, { x: 220, z: -336, r: 10, h: 44 },
  { x: 146, z: -294, r: 9, h: 22 }, { x: 232, z: -290, r: 11, h: 26 },
  { x: 198, z: -354, r: 12, h: 30 }, { x: 190, z: -322, r: 13, h: 52 },
  { x: 190, z: -344, r: 11, h: 12 },
  { x: -256, z: -244, r: 17, h: 24 }, { x: -26, z: 252, r: 5.5, h: 4 },
  { x: -290, z: 60, r: 2.4, h: 3 }, { x: 130, z: 316, r: 3, h: 7 }
];

/* =============== PLAYER RIG MANAGEMENT =============== */
function clearThrusters() { player.thrusters.forEach(t => { if (t.parent) t.parent.remove(t); }); player.thrusters = []; }
function addThrusterFX(rig) {
  clearThrusters();
  if (!rig.isSuit) return;
  const s = rig.scale;
  const mk = (parent, x, y, z, len) => {
    const geo = new THREE.ConeGeometry(0.11 * s, len, 12, 1, true);
    const m = new THREE.MeshBasicMaterial({ color: 0x9fe4ff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const cone = new THREE.Mesh(geo, m);
    cone.position.set(x, y, z); cone.rotation.x = Math.PI; // point down
    cone.scale.setScalar(0.001); cone.visible = false;
    parent.add(cone); player.thrusters.push(cone); return cone;
  };
  mk(rig.parts.kneeL, 0, -0.62 * s, -0.08 * s, 0.9 * s);
  mk(rig.parts.kneeR, 0, -0.62 * s, -0.08 * s, 0.9 * s);
  mk(rig.parts.handL, 0, -0.18 * s, 0.05 * s, 0.55 * s);
  mk(rig.parts.handR, 0, -0.18 * s, 0.05 * s, 0.55 * s);
}
function swapRig(kind, suitId = null, shirtColor = null) {
  const pos = player.group ? player.group.position.clone() : V3(320, heightAt(320, 196), 196);
  const rotY = player.group ? player.group.rotation.y : 0;
  if (player.group) scene.remove(player.group);
  let rig;
  if (kind === 'suit') { rig = buildSuit(suitId); G.mode = 'suit'; G.suitId = suitId; }
  else {
    rig = buildHuman({ goatee: true, shirt: shirtColor ?? 0x333a42, pants: 0x2c3138, skin: 0xd9a878, hair: 0x2b2119 });
    G.mode = 'human'; G.suitId = null;
  }
  player.rig = rig; player.group = rig.group;
  player.group.position.copy(pos); player.group.rotation.y = rotY;
  scene.add(player.group);
  addThrusterFX(rig);
  // suit-up assembly animation data
  if (kind === 'suit') {
    const meshes = [];
    rig.group.traverse(o => { if (o.isMesh) { o.userData.origScale = o.scale.clone(); meshes.push(o); } });
    G.suitUpAnim = { t: 0, dur: 2.6, meshes };
    meshes.forEach(m => m.scale.setScalar(0.05));
    sound.setHum(true, 0.05);
  } else sound.setHum(false);
  return rig;
}
function setPlayerPose(x, y, z, rotY = 0, zone = 'surface') {
  G.zone = zone;
  player.group.position.set(x, y, z);
  player.group.rotation.set(0, rotY, 0);
  G.yaw = rotY; G.camYaw = rotY + Math.PI; G.camPitch = 0.16;
  G.vel.set(0, 0, 0); G.grounded = true; G.airTime = 0;
}
function resetPlayerStats(suitId = null) {
  if (suitId) {
    const cfg = SUITS[suitId];
    G.maxHealth = cfg.health; G.missiles = cfg.missiles;
  } else G.maxHealth = 100;
  G.health = G.maxHealth; G.energy = 100; G.dead = false; G.lastDamageT = -9;
  G.lockTarget = null; G.slowWalk = false;
}
/* reusable flash light for explosions */
G.flashLight = new THREE.PointLight(0xffa050, 0, 60, 1.8); scene.add(G.flashLight);
G.muzzleLight = new THREE.PointLight(0x9fe4ff, 0, 18, 2); scene.add(G.muzzleLight);

/* =============== PARTICLES =============== */
const bursts = [];
function spawnBurst(pos, opts = {}) {
  const count = opts.count || 40;
  const positions = new Float32Array(count * 3), colors = new Float32Array(count * 3);
  const vels = [];
  const base = new THREE.Color(opts.color ?? 0xffa050);
  const c2 = new THREE.Color(opts.color2 ?? 0xff5a26);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = pos.x + rand(-0.2, 0.2); positions[i * 3 + 1] = pos.y + rand(-0.2, 0.2); positions[i * 3 + 2] = pos.z + rand(-0.2, 0.2);
    const th = rand(0, Math.PI * 2), ph = Math.acos(rand(-1, 1)), sp = rand(0.3, 1) * (opts.speed || 8);
    vels.push(V3(Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp + (opts.up || 2), Math.sin(ph) * Math.sin(th) * sp));
    const c = base.clone().lerp(c2, Math.random()); c.multiplyScalar(rand(0.7, 1.5));
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({ size: opts.size || 0.32, vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  scene.add(pts);
  bursts.push({ pts, vels, life: 0, maxLife: opts.life || 0.8, gravity: opts.gravity ?? -6, drag: opts.drag ?? 1.6, grow: opts.grow || 0 });
}
function updateBursts(dt) {
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i]; b.life += dt;
    const p = b.pts.geometry.attributes.position;
    const damp = Math.max(0, 1 - b.drag * dt);
    for (let j = 0; j < b.vels.length; j++) {
      const v = b.vels[j];
      v.y += b.gravity * dt; v.multiplyScalar(damp);
      p.setXYZ(j, p.getX(j) + v.x * dt, p.getY(j) + v.y * dt, p.getZ(j) + v.z * dt);
    }
    p.needsUpdate = true;
    const k = 1 - b.life / b.maxLife;
    b.pts.material.opacity = Math.max(0, k) * 0.95;
    if (b.grow) b.pts.material.size += b.grow * dt;
    if (b.life >= b.maxLife) {
      scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose();
      bursts.splice(i, 1);
    }
  }
}
function explosionFX(pos, big = false) {
  spawnBurst(pos, { count: big ? 90 : 45, color: 0xffd27a, color2: 0xff4a1e, speed: big ? 16 : 10, life: big ? 1.3 : 0.8, size: big ? 0.55 : 0.38, gravity: -3, up: 5 });
  spawnBurst(pos, { count: big ? 40 : 18, color: 0x8a7a68, color2: 0x4a4238, speed: big ? 7 : 4.5, life: big ? 2.2 : 1.4, size: big ? 0.9 : 0.6, gravity: 2.2, up: 3.5, drag: 2.4 });
  spawnBurst(pos, { count: 20, color: 0xbfefff, color2: 0x6fd8ff, speed: 3, life: 0.4, size: 0.3, gravity: 0, up: 1 });
  G.flashLight.position.copy(pos); G.flashLight.color.set(0xffa050);
  G.flashLight.intensity = big ? 900 : 380;
}

/* =============== ENTITIES (NPC / ENEMY / CIVILIAN) =============== */
const entities = []; // {kind, rig, group, hp, maxHp, alive, name, home, wanderR, shootCd, speed, zone, dish?...}
function spawnPerson(opts) {
  const y = opts.pos.y !== undefined ? opts.pos.y : groundAt(opts.pos.x, opts.pos.z, opts.zone || G.zone);
  let rig;
  if (opts.suit) rig = buildSuit(opts.suit);
  else rig = buildHuman(opts.humanOpts || {});
  rig.group.position.set(opts.pos.x, y, opts.pos.z);
  rig.group.rotation.y = opts.rotY || 0;
  if (opts.lying) { rig.group.rotation.x = -Math.PI / 2 + 0.08; rig.group.position.y = y + 0.32; }
  scene.add(rig.group);
  if (opts.name) {
    const spr = nameSprite(opts.name, opts.nameColor || '#bfefff');
    spr.position.set(0, (rig.scale ? 2.15 * rig.scale : 2.15), 0);
    rig.group.add(spr);
  }
  const e = {
    kind: opts.kind || 'npc', rig, group: rig.group,
    hp: opts.hp ?? 60, maxHp: opts.hp ?? 60, alive: true,
    name: opts.name || '', home: rig.group.position.clone(),
    wanderR: opts.wanderR || 0, speed: opts.speed || 1.6,
    shootCd: rand(0.6, 1.8), muzzleCd: 0, phase: rand(0, 6),
    zone: opts.zone || G.zone, hostile: !!opts.hostile,
    walkPhase: 0, deathT: 0, hitFlash: 0, targetPos: null, fireRate: opts.fireRate || rand(1.4, 2.4),
    scale: rig.scale || opts.scale || 1, vehicle: !!opts.vehicle, turret: null, barrelTip: null,
    flying: !!opts.flying, hoverBase: y, radius: opts.radius || (rig.isSuit ? 1.05 * (rig.scale || 1) : 0.75),
    onDeath: opts.onDeath || null, talkId: opts.talkId || null, isBoss: !!opts.boss,
    civilian: !!opts.civilian, elder: !!opts.elder
  };
  entities.push(e);
  return e;
}
function clearEntities() {
  for (const e of entities) { if (e.rig && e.rig.group.parent) scene.remove(e.rig.group); }
  entities.length = 0;
  projectiles.length = 0; lockMissiles.length = 0;
  G.boss = null; G.lockTarget = null;
  $('bossBar').classList.add('hidden');
}
function aliveEntities(kind) { return entities.filter(e => e.alive && (!kind || e.kind === kind)); }

function entityCenter(e) {
  const p = e.group.position;
  if (e.flying) return V3(p.x, p.y, p.z);
  return V3(p.x, p.y + 1.05 * (e.scale || 1), p.z);
}
function playerCenter() { const p = player.group.position; return V3(p.x, p.y + 1.15 * (player.rig.scale || 1), p.z); }

function damageEntity(e, dmg, hitPos = null, opts = {}) {
  if (!e.alive) return;
  e.hp -= dmg; e.hitFlash = 0.12;
  if (e.kind === 'enemy' || e.isBoss) {
    spawnBurst(hitPos || entityCenter(e), { count: 10, color: 0xffd27a, color2: 0xff8a3a, speed: 5, life: 0.35, size: 0.22, gravity: -4 });
  }
  if (e.hp <= 0) {
    e.alive = false; e.deathT = 0;
    if (e.vehicle) {
      explosionFX(entityCenter(e), true); sound.explosion(true); addShake(0.7);
      e.group.traverse(o => { if (o.isMesh && o.material && o.material.color) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.35); o.material.emissiveIntensity = 0; } });
    } else if (e.flying) {
      explosionFX(entityCenter(e), false); sound.explosion(false);
      e.fallVel = V3(rand(-2, 2), 0, rand(-2, 2));
    } else {
      e.group.rotation.x = -Math.PI / 2 + 0.05;
      e.group.position.y = e.home.y + 0.34 * (e.scale || 1);
      spawnBurst(entityCenter(e), { count: 8, color: 0x9a8a70, color2: 0x6d5c44, speed: 3, life: 0.5, size: 0.3, gravity: -2 });
    }
    if (G.lockTarget === e) G.lockTarget = null;
    if (typeof onEntityKilled === 'function') onEntityKilled(e, opts);
    if (e.onDeath) e.onDeath(e);
  }
}
function damagePlayer(dmg, fromPos = null) {
  if (G.dead || G.inMenu || G.paused || G.cinematic) return;
  G.health -= dmg; G.lastDamageT = G.time;
  $('damageVignette').style.opacity = clamp(0.35 + (1 - G.health / G.maxHealth) * 0.55, 0, 0.9);
  sound.hit(); addShake(G.settingsShake ? 0.08 : 0.22);
  if (hitPosFlash) { /* noop */ }
  if (G.health <= 0) {
    G.health = 0;
    onPlayerDeath(fromPos);
  }
}
let hitPosFlash = false;
let shakeAmt = 0;
function addShake(a) { if (!SET.shake) shakeAmt = Math.min(1.2, shakeAmt + a); }

/* =============== PROJECTILES =============== */
const projectiles = []; // {mesh, vel, life, fromPlayer, dmg, splash, radius}
const lockMissiles = [];
const tracerGeo = new THREE.BoxGeometry(0.07, 0.07, 1.5);
const tracerMatP = new THREE.MeshBasicMaterial({ color: 0xbfefff });
const tracerMatE = new THREE.MeshBasicMaterial({ color: 0xffb03a });
const shellGeo = new THREE.SphereGeometry(0.16, 10, 8);
const shellMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
function spawnTracer(from, dir, speed, fromPlayer, dmg) {
  const isShell = dmg >= 30;
  const m = new THREE.Mesh(isShell ? shellGeo : tracerGeo, fromPlayer ? tracerMatP : tracerMatE);
  m.position.copy(from);
  m.lookAt(from.clone().add(dir));
  scene.add(m);
  projectiles.push({ mesh: m, vel: dir.clone().normalize().multiplyScalar(speed), life: isShell ? 4 : 1.6, fromPlayer, dmg, splash: isShell ? 4.5 : 0 });
}
function spawnMissile(from, target) {
  const mesh = buildMissile(); mesh.scale.setScalar(0.9);
  mesh.position.copy(from); scene.add(mesh);
  const dir = camera.getWorldDirection(new THREE.Vector3());
  lockMissiles.push({ mesh, vel: dir.multiplyScalar(18), target: target && target.alive ? target : null, life: 6, cd: 0 });
  sound.missile();
  spawnBurst(from, { count: 14, color: 0xffc98a, color2: 0xff8a3a, speed: 3, life: 0.4, size: 0.3, gravity: 2 });
}
function explodeAt(pos, radius, dmg, fromPlayer) {
  explosionFX(pos, radius > 5);
  sound.explosion(radius > 5);
  const dp = player.group.position.distanceTo(pos);
  if (dp < radius + 3) damagePlayer(Math.round(dmg * 0.55 * (1 - dp / (radius + 3)) + 3), pos);
  addShake(clamp(1 - dp / 60, 0, 1) * 0.8);
  for (const e of [...entities]) {
    if (!e.alive) continue;
    const d = entityCenter(e).distanceTo(pos);
    if (d < radius + e.radius) {
      const mul = 1 - d / (radius + e.radius) * 0.55;
      damageEntity(e, dmg * mul, entityCenter(e), { fromPlayer });
      if (!e.vehicle && !e.flying && e.kind === 'enemy') { e.group.position.x += rand(-1, 1); }
    }
  }
  // destructible props: barrels + Jericho crates
  for (const b of destructibles) {
    if (b.userData.dead) continue;
    const bp = b.position.clone(); bp.y += 0.8;
    if (bp.distanceTo(pos) < radius + (b.userData.radius || 1)) {
      b.userData.hp -= dmg;
      if (b.userData.hp <= 0) {
        b.userData.dead = true;
        const wp = b.getWorldPosition(new THREE.Vector3()); wp.y += 0.8;
        // hide after impact burst (delayed via queue to avoid recursion blowups)
        setTimeout(() => { b.visible = false; }, 60);
        explodeQueue.push({ pos: wp, radius: b.userData.isJericho ? 7 : 8, dmg: 70, fromPlayer });
        if (typeof missionPropDestroyed === 'function') missionPropDestroyed(b);
      }
    }
  }
}
const explodeQueue = [];
const destructibles = [...W.barrels, ...W.village.jerichoCrates];
function resetDestructibles() {
  for (const b of destructibles) {
    b.userData.dead = false;
    b.userData.hp = b.userData.explosive ? 12 : (b.userData.isJericho ? 20 : 999);
    b.visible = true;
  }
}
function updateProjectiles(dt) {
  while (explodeQueue.length) {
    const q = explodeQueue.shift();
    explodeAt(q.pos, q.radius, q.dmg, q.fromPlayer);
  }
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    const pos = p.mesh.position;
    let hit = false;
    if (p.life <= 0) hit = true;
    if (!hit && pos.y < groundAt(pos.x, pos.z, G.zone) - 0.5) hit = true;
    if (!hit && p.fromPlayer) {
      for (const e of entities) {
        if (!e.alive || e.kind === 'npc' || e.civilian) continue;
        if (entityCenter(e).distanceTo(pos) < e.radius + 0.55) {
          if (p.splash > 0) explodeAt(pos.clone(), p.splash, p.dmg + 40, true);
          else damageEntity(e, p.dmg, pos.clone(), { fromPlayer: true });
          hit = true; break;
        }
      }
      if (!hit) for (const b of destructibles) {
        if (b.userData.dead || !b.userData.explosive && !b.userData.isJericho) continue;
        const bp = b.getWorldPosition(new THREE.Vector3()); bp.y += 0.8;
        if (bp.distanceTo(pos) < (b.userData.radius || 1) + 0.4) {
          b.userData.hp -= p.dmg;
          spawnBurst(pos.clone(), { count: 8, color: 0xffd27a, color2: 0xff8a3a, speed: 4, life: 0.3, size: 0.2 });
          if (b.userData.hp <= 0) {
            b.userData.dead = true; b.visible = false;
            explodeQueue.push({ pos: bp, radius: b.userData.isJericho ? 7 : 8, dmg: 75, fromPlayer: true });
            if (typeof missionPropDestroyed === 'function') missionPropDestroyed(b);
          }
          hit = true; break;
        }
      }
    } else if (!hit && !p.fromPlayer) {
      if (playerCenter().distanceTo(pos) < 1.15) {
        if (p.splash > 0) explodeAt(pos.clone(), p.splash, p.dmg + 30, false);
        else damagePlayer(p.dmg, pos);
        hit = true;
      }
    }
    if (hit) {
      if (p.splash > 0 && p.life > 0) explodeAt(pos.clone(), p.splash, p.dmg + 40, p.fromPlayer);
      else spawnBurst(pos.clone(), { count: 6, color: 0xffd27a, color2: 0xffffff, speed: 3, life: 0.25, size: 0.16, gravity: -2 });
      scene.remove(p.mesh); projectiles.splice(i, 1);
    }
  }
  for (let i = lockMissiles.length - 1; i >= 0; i--) {
    const m = lockMissiles[i];
    m.life -= dt; m.cd += dt;
    let desired;
    if (m.target && m.target.alive) {
      desired = entityCenter(m.target).sub(m.mesh.position).normalize().multiplyScalar(58);
    } else {
      desired = m.vel.clone().normalize().multiplyScalar(58);
      if (m.target && !m.target.alive) m.target = null;
    }
    m.vel.lerp(desired, clamp(dt * 3.2, 0, 1));
    m.mesh.position.addScaledVector(m.vel, dt);
    m.mesh.lookAt(m.mesh.position.clone().add(m.vel));
    if (Math.random() < 0.6) spawnBurst(m.mesh.position.clone(), { count: 2, color: 0xffc98a, color2: 0x9a8a70, speed: 0.6, life: 0.5, size: 0.28, gravity: 1.5, up: 0.5 });
    let boom = m.life <= 0;
    if (!boom) for (const e of entities) {
      if (!e.alive || e.kind === 'npc' || e.civilian) continue;
      if (entityCenter(e).distanceTo(m.mesh.position) < e.radius + 0.8) { boom = true; break; }
    }
    if (!boom && m.mesh.position.y < groundAt(m.mesh.position.x, m.mesh.position.z, G.zone)) boom = true;
    if (boom) {
      explodeAt(m.mesh.position.clone(), 6, 95, true);
      scene.remove(m.mesh); lockMissiles.splice(i, 1);
    }
  }
}

/* =============== WEAPONS (PLAYER) =============== */
function aimDirection() { return camera.getWorldDirection(new THREE.Vector3()); }
function handWorld(side) {
  const rig = player.rig;
  const o = side === 'L' ? rig.parts.handL : rig.parts.handR;
  return o.getWorldPosition(new THREE.Vector3());
}
function fireWeapon(dt) {
  G.fireCd -= dt; G.missileCd -= dt; G.meleeCd -= dt; G.chestCd -= dt;
  if (G.dialogue || G.paused || G.cinematic || G.dead) { if (G.flameOn) { G.flameOn = false; sound.setFlame(false); } return; }
  const cfg = SUITS[G.suitId];
  // flamethrower (Mark I, hold LMB)
  if (G.mode === 'suit' && cfg && cfg.flame && mouseDown[0] && !G.cinematic && G.energy > 2) {
    G.flameOn = true; sound.setFlame(true);
    G.energy = Math.max(0, G.energy - 9 * dt);
    const dir = aimDirection(); const fwd = V3(Math.sin(player.group.rotation.y), 0, Math.cos(player.group.rotation.y));
    for (const tip of [player.rig.parts.handL, player.rig.parts.handR]) {
      const from = tip.getWorldPosition(new THREE.Vector3());
      const origin = from.clone().add(V3(0, -0.05, 0));
      spawnBurst(origin.clone().add(dir2FromPlayer(dir).multiplyScalar(0.8)), { count: 3, color: 0xffd27a, color2: 0xff5a1e, speed: 2.5, life: 0.42, size: 0.34, gravity: 1.2, up: 0.4 });
      // damage cone
      for (const e of entities) {
        if (!e.alive || e.kind === 'npc' || e.civilian) continue;
        const c = entityCenter(e); const to = c.clone().sub(origin);
        const d = to.length();
        if (d < 10 && to.normalize().dot(dir) > 0.72) {
          e.hp -= 55 * dt; e.hitFlash = 0.1;
          if (Math.random() < 0.3) spawnBurst(c, { count: 2, color: 0xff8a3a, color2: 0xffd27a, speed: 2, life: 0.3, size: 0.22 });
          if (e.hp <= 0 && e.alive) damageEntity(e, 0.001, c, { fromPlayer: true });
        }
      }
      for (const b of destructibles) {
        if (b.userData.dead || (!b.userData.explosive && !b.userData.isJericho)) continue;
        const bp = b.getWorldPosition(new THREE.Vector3()); bp.y += 0.8;
        const to = bp.clone().sub(origin); const d = to.length();
        if (d < 10 && to.normalize().dot(dir) > 0.7) {
          b.userData.hp -= 45 * dt;
          if (b.userData.hp <= 0 && !b.userData.dead) {
            b.userData.dead = true; b.visible = false;
            explodeQueue.push({ pos: bp, radius: 8, dmg: 75, fromPlayer: true });
            if (typeof missionPropDestroyed === 'function') missionPropDestroyed(b);
          }
        }
      }
    }
    return;
  }
  if (G.flameOn) { G.flameOn = false; sound.setFlame(false); }
  if (!mouseDown[0] || G.fireCd > 0 || G.cinematic || !G.playing) return;
  if (G.mode === 'suit' && G.energy < 4) return;
  const dir = aimDirection();
  const from = handWorld(Math.random() > 0.5 ? 'R' : 'L');
  // arm aim pose handled in animation; fire tracer from hand toward camera ray point
  const aimPoint = camera.position.clone().add(dir.clone().multiplyScalar(60));
  const shotDir = aimPoint.sub(from).normalize();
  if (G.mode === 'human') {
    G.fireCd = 0.24;
    spawnTracer(from, shotDir, 130, true, 13);
    sound.gunshot();
    spawnBurst(from, { count: 3, color: 0xffd27a, color2: 0xffffff, speed: 1.5, life: 0.15, size: 0.18, gravity: 0 });
    addShake(0.03);
  } else {
    G.fireCd = 0.13;
    G.energy = Math.max(0, G.energy - 1.4);
    spawnTracer(from, shotDir, 160, true, 20);
    sound.repulsor();
    G.muzzleLight.position.copy(from); G.muzzleLight.intensity = 60;
    spawnBurst(from, { count: 4, color: 0xbfefff, color2: 0xffffff, speed: 2, life: 0.18, size: 0.2, gravity: 0 });
    if (SUITS[G.suitId] && G.suitId !== 'mark1') addShake(0.02);
    // alternating arm recoil
    if (player.rig.parts) player.rig.parts._recoil = 1;
  }
}
function dir2FromPlayer(dir) { return dir.clone(); }
function tryMissile() {
  if (!G.playing || G.cinematic || G.paused || G.missileCd > 0) return;
  if (G.mode !== 'suit') return;
  if (G.missiles <= 0) { toast('NO MISSILES REMAINING'); sound.warning(); return; }
  if (G.energy < 5) return;
  G.missileCd = 0.85; G.missiles--; G.energy = Math.max(0, G.energy - 4);
  const from = handWorld('R');
  spawnMissile(from, G.lockTarget && G.lockTarget.alive ? G.lockTarget : nearestLockCandidate());
  updateHUDText(true);
}
function tryMelee() {
  if (!G.playing || G.cinematic || G.meleeCd > 0 || G.mode !== 'suit') return;
  G.meleeCd = 0.55;
  sound.melee();
  const center = playerCenter().add(aimDirection().multiplyScalar(1.6));
  spawnBurst(center, { count: 16, color: 0xbfefff, color2: 0xffffff, speed: 6, life: 0.3, size: 0.26, gravity: 0 });
  addShake(0.15);
  for (const e of entities) {
    if (!e.alive || e.kind === 'npc' || e.civilian) continue;
    if (entityCenter(e).distanceTo(center) < 3.4) {
      damageEntity(e, 42, entityCenter(e), { fromPlayer: true });
      const dir = entityCenter(e).sub(player.group.position); dir.y = 0; dir.normalize();
      if (!e.vehicle && !e.flying) { e.group.position.addScaledVector(dir, 2.2); e.group.position.y += 0.4; }
    }
  }
  if (G.rigMeleeSwing !== undefined) G.rigMeleeSwing = 1;
  G.rigMeleeSwing = 1;
}
function tryChestPulse() {
  if (!G.playing || G.cinematic || G.mode !== 'suit' || G.chestCd > 0) return;
  if (G.suitId === 'mark1') { toast('MARK I HAS NO CHEST REPULSOR — USE THE FLAMETHROWERS'); return; }
  if (G.energy < 25) { toast('INSUFFICIENT REACTOR ENERGY'); sound.warning(); return; }
  G.chestCd = 1.1; G.energy -= 22;
  sound.chestPulse();
  const from = player.rig.parts.torsoG.getWorldPosition(new THREE.Vector3()).add(V3(0, 0.35, 0));
  const dir = aimDirection();
  const aimPoint = camera.position.clone().add(dir.clone().multiplyScalar(80));
  const shotDir = aimPoint.sub(from).normalize();
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(tracerGeo, tracerMatP); m.scale.set(3.2, 3.2, 2.2);
    m.position.copy(from).addScaledVector(shotDir, i * 0.8);
    m.lookAt(from.clone().add(shotDir)); scene.add(m);
    projectiles.push({ mesh: m, vel: shotDir.clone().multiplyScalar(150), life: 1.2, fromPlayer: true, dmg: 55, splash: 2.5 });
  }
  explosionFX(from.clone().addScaledVector(shotDir, 1), false);
  addShake(0.3);
}
function nearestLockCandidate() {
  let best = null, bestScore = 1e9;
  const dir = aimDirection();
  const cp = camera.position;
  for (const e of entities) {
    if (!e.alive || e.kind === 'npc' || e.civilian) continue;
    const to = entityCenter(e).sub(cp); const d = to.length();
    if (d > 160) continue;
    const dot = to.normalize().dot(dir);
    const score = d * (1.2 - dot);
    if (score < bestScore) { bestScore = score; best = e; }
  }
  return best;
}
function updateLock() {
  if (G.mode !== 'suit' || !G.playing) { $('lockBox').classList.add('hidden'); return; }
  if (!G.lockTarget || !G.lockTarget.alive) G.lockTarget = nearestLockCandidate();
  const lb = $('lockBox');
  if (G.lockTarget && G.lockTarget.alive) {
    const to = entityCenter(G.lockTarget).sub(camera.position);
    const dir = aimDirection();
    const dot = to.normalize().dot(dir);
    if (dot > 0.55 && to.length() < 170) {
      lb.classList.remove('hidden');
      lb.querySelector('span').style.borderColor = dot > 0.92 ? '#ff5a4e' : 'rgba(255,170,120,.8)';
    } else lb.classList.add('hidden');
  } else lb.classList.add('hidden');
}

/* =============== INPUT =============== */
const mouseDown = { 0: false, 1: false, 2: false };
let pointerLocked = false;
document.addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  sound.init();
  if (e.code === 'KeyM' && G.playing && !G.cinematic && !G.dialogue && !G.crafting) toggleBigMap();
  if (e.code === 'KeyQ') { const t = nearestLockCandidate(); G.lockTarget = t && t.alive ? t : null; if (t) sound.click(); }
  if (e.code === 'KeyF') tryMelee();
  if (e.code === 'KeyV') tryChestPulse();
  if (e.code === 'KeyE') {
    if (G.dialogue) advanceDialogue();
    else if (G.cinematic && G.cinematic.canSkip) endCinematic();
    else tryInteractPress();
  }
  if (e.code === 'Enter' && G.dialogue) advanceDialogue();
  if (e.code === 'Escape') {
    if (G.bigMapOpen) closeBigMap();
    else if (G.crafting) closeCraft();
    else if (G.playing && !G.paused && !G.cinematic) openPause();
  }
});
document.addEventListener('keyup', e => { keys[e.code] = false; });
document.addEventListener('contextmenu', e => e.preventDefault());
renderer.domElement.addEventListener('mousedown', e => {
  sound.init();
  mouseDown[e.button] = true;
  if (e.button === 2) tryMissile();
  if (e.button === 0) {
    G.dragging = true;
    if (G.dialogue) advanceDialogue();
    else if (G.playing && !pointerLocked && !uiBlocking() && !G.inMenu) lockPointer();
  }
});
document.addEventListener('mouseup', e => { mouseDown[e.button] = false; if (e.button === 0) G.dragging = false; });
document.addEventListener('mousemove', e => {
  if (!G.playing || G.paused || G.cinematic || G.dialogue || G.crafting || G.bigMapOpen || G.inMenu) return;
  const sens = 0.0021 * SET.sens;
  if (pointerLocked || (G.dragging && mouseDown[0])) {
    G.camYaw -= e.movementX * sens;
    G.camPitch += (SET.invert ? e.movementY : -e.movementY) * sens;
    G.camPitch = clamp(G.camPitch, -0.35, 1.25);
  }
});
function lockPointer() {
  try { const p = renderer.domElement.requestPointerLock && renderer.domElement.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(() => renderer.domElement.requestPointerLock()); }
  catch (err) { try { renderer.domElement.requestPointerLock(); } catch (e2) { /* drag-look fallback */ } }
}
function unlockPointer() {
  G.suppressUnlockPause = true;
  if (document.pointerLockElement) document.exitPointerLock();
  setTimeout(() => { G.suppressUnlockPause = false; }, 350);
}
document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === renderer.domElement;
  updateClickToPlay();
  if (!pointerLocked && G.playing && !G.paused && !G.suppressUnlockPause && !G.inMenu && !G.crafting && !G.bigMapOpen && !G.dialogue && !G.cinematic && !G.dead) {
    setTimeout(() => {
      if (!pointerLocked && G.playing && !G.paused && !G.suppressUnlockPause && !uiBlocking() && !G.cinematic && !G.dialogue) openPause();
    }, 60);
  }
});
function uiBlocking() {
  return G.paused || G.crafting || G.bigMapOpen || G.dead ||
    !$('pauseMenu').classList.contains('hidden') || !$('completePanel').classList.contains('hidden') ||
    !$('gameOverPanel').classList.contains('hidden') || !$('endingPanel').classList.contains('hidden') ||
    !$('missionSelect').classList.contains('hidden') || !$('settingsPanel').classList.contains('hidden') ||
    !$('controlsPanel').classList.contains('hidden') || (G.inMenu && !$('mainMenu').classList.contains('hidden'));
}
function updateClickToPlay() {
  const show = G.playing && !pointerLocked && !uiBlocking() && !G.cinematic && !G.dialogue && !G.inMenu && !G.paused && !G.dead && !G.bigMapOpen && !G.crafting;
  $('clickToPlay').classList.toggle('hidden', !show);
  $('controlsHintBar').style.opacity = G.inMenu ? 0 : 1;
}
$('clickToPlay').addEventListener('click', () => { sound.init(); lockPointer(); });

/* =============== PLAYER MOVEMENT / FLIGHT =============== */
function camForwardFlat() { return V3(-Math.sin(G.camYaw), 0, -Math.cos(G.camYaw)); }
function camRightFlat() { const f = camForwardFlat(); return V3(-f.z, 0, f.x); }
function updatePlayer(dt) {
  const rig = player.rig, grp = player.group;
  const cfg = SUITS[G.suitId];
  const isSuit = G.mode === 'suit';
  const canControl = G.playing && !G.paused && !G.cinematic && !G.dialogue && !G.dead && !G.crafting && !G.bigMapOpen && !uiBlocking();
  if (keys.ArrowLeft) G.camYaw += 1.9 * dt;
  if (keys.ArrowRight) G.camYaw -= 1.9 * dt;
  if (keys.ArrowUp) G.camPitch = clamp(G.camPitch - 1.4 * dt, -0.35, 1.25);
  if (keys.ArrowDown) G.camPitch = clamp(G.camPitch + 1.4 * dt, -0.35, 1.25);

  const fwd = camForwardFlat(), right = camRightFlat();
  const move = V3(0, 0, 0);
  if (canControl) {
    if (keys.KeyW) move.add(fwd);
    if (keys.KeyS) move.sub(fwd);
    if (keys.KeyD) move.add(right);
    if (keys.KeyA) move.sub(right);
  }
  if (move.lengthSq() > 0) move.normalize();
  const boosting = canControl && (keys.ShiftLeft || keys.ShiftRight);
  const groundY = groundAt(grp.position.x, grp.position.z);
  const wasGrounded = G.grounded;

  if (!isSuit) {
    const speed = (boosting ? 8.2 : 5.2) * (G.slowWalk ? 0.35 : 1);
    G.vel.x = move.x * speed; G.vel.z = move.z * speed;
    if (canControl && keys.Space && G.grounded) { G.vel.y = 6.2; G.grounded = false; sound.click(); }
    G.vel.y -= 20 * dt;
  } else if (cfg.flight) {
    const baseSpeed = cfg.flySpeed * (boosting ? 1.85 : 1);
    const accel = cfg.accel * (boosting ? 1.5 : 1);
    const horiz = move.clone().multiplyScalar(accel);
    G.vel.x += horiz.x * dt; G.vel.z += horiz.z * dt;
    const upIn = canControl ? (keys.Space ? 1 : 0) - ((keys.ControlLeft || keys.ControlRight || keys.KeyC) ? 1 : 0) : 0;
    G.vel.y += upIn * accel * 0.95 * dt;
    if (upIn === 0) G.vel.y -= 9 * dt;
    const alt = grp.position.y - groundY;
    if (G.suitId === 'mark2' && alt > 190 && !G.cinematic && G.missionIdx === 7) {
      G.energy = Math.max(0, G.energy - 9 * dt);
      if (!G.icing) { G.icing = true; $('icingOverlay').classList.remove('hidden'); sound.warning(); }
      G.vel.y -= 22 * dt;
      if (Math.random() < 0.3) spawnBurst(grp.position.clone().add(V3(0, 2, 0)), { count: 2, color: 0xdff6ff, color2: 0xffffff, speed: 1, life: 0.5, size: 0.3, gravity: -3 });
    }
    const dampF = Math.exp(-1.5 * dt), dampY = Math.exp(-2.4 * dt);
    G.vel.x *= dampF; G.vel.z *= dampF; G.vel.y *= dampY;
    const hs = Math.hypot(G.vel.x, G.vel.z);
    if (hs > baseSpeed) { const k = baseSpeed / hs; G.vel.x *= k; G.vel.z *= k; }
    G.vel.y = clamp(G.vel.y, -38, boosting ? 30 : 21);
    const thrusting = canControl && (keys.Space || move.lengthSq() > 0 || boosting);
    if (thrusting && !G.grounded) G.energy = Math.max(0, G.energy - (boosting ? 6.5 : 2.6) * dt);
    G._thrusting = thrusting;
  } else {
    const speed = cfg.walkSpeed * (boosting ? 1.25 : 1);
    if (G.grounded) { G.vel.x = move.x * speed; G.vel.z = move.z * speed; }
    else { G.vel.x *= Math.exp(-0.6 * dt); G.vel.z *= Math.exp(-0.6 * dt); }
    if (canControl && keys.Space && G.grounded) {
      G.vel.y = 10.5; G.grounded = false;
      sound.rocketLaunch();
      spawnBurst(grp.position.clone().add(V3(0, 0.3, 0)), { count: 26, color: 0xffd27a, color2: 0xff5a1e, speed: 6, life: 0.7, size: 0.4, gravity: 3, up: -2 });
      G._mark1Burst = 0.5;
    }
    G.vel.y -= 17 * dt;
    G._thrusting = !!G._mark1Burst;
  }
  if (isSuit && G.grounded && !mouseDown[0]) G.energy = Math.min(100, G.energy + (G.suitId === 'mark1' ? 7 : 11) * dt);
  if (isSuit && G.energy <= 0 && cfg.flight && !G.grounded) {
    G.vel.y -= 30 * dt; G.vel.x *= Math.exp(-0.5 * dt); G.vel.z *= Math.exp(-0.5 * dt);
    if (Math.random() < 0.02 && !G._energyWarned) { G._energyWarned = true; toast('⚠ REACTOR ENERGY DEPLETED — LANDING'); sound.alarm(); }
  }
  if (G.energy > 25) G._energyWarned = false;

  grp.position.addScaledVector(G.vel, dt);
  const R = 720;
  grp.position.x = clamp(grp.position.x, -R, R);
  grp.position.z = clamp(grp.position.z, -R, R);
  grp.position.y = Math.min(grp.position.y, 400);
  if (G.zone !== 'surface' && ZONES[G.zone]) {
    const Z = ZONES[G.zone];
    grp.position.x = clamp(grp.position.x, Z.c.x - Z.hx, Z.c.x + Z.hx);
    grp.position.z = clamp(grp.position.z, Z.c.z - Z.hz, Z.c.z + Z.hz);
    grp.position.y = Math.min(grp.position.y, INTERIOR_Y + 7.2);
  }
  if (G.zone === 'surface' && grp.position.y < groundY + 30) {
    for (const o of OBSTACLES) {
      const dx = grp.position.x - o.x, dz = grp.position.z - o.z;
      const d = Math.hypot(dx, dz);
      const topY = heightAt(o.x, o.z) + o.h;
      if (d < o.r && d > 0.001 && grp.position.y < topY) {
        const push = (o.r - d);
        grp.position.x += dx / d * push; grp.position.z += dz / d * push;
      }
    }
  }
  const gy = groundAt(grp.position.x, grp.position.z);
  if (grp.position.y <= gy) {
    const fallSpeed = -G.vel.y;
    grp.position.y = gy;
    if (!wasGrounded && fallSpeed > 13 && isSuit) {
      addShake(clamp(fallSpeed / 60, 0.1, 0.55));
      sound.melee();
      spawnBurst(grp.position.clone().add(V3(0, 0.4, 0)), { count: 18, color: 0xc2a06b, color2: 0x8a7355, speed: 5, life: 0.5, size: 0.35, gravity: -4 });
      if (fallSpeed > 26) damagePlayer(Math.round((fallSpeed - 26) * 1.1), grp.position);
    }
    G.vel.y = 0; G.grounded = true; G.airTime = 0;
  } else { G.grounded = false; G.airTime += dt; }

  const horizSpeed = Math.hypot(G.vel.x, G.vel.z);
  let targetYaw = grp.rotation.y;
  if (move.lengthSq() > 0.01) targetYaw = Math.atan2(move.x, move.z);
  else if (isSuit && !G.grounded) targetYaw = Math.atan2(G.vel.x, G.vel.z);
  else if (mouseDown[0] && isSuit) targetYaw = Math.atan2(aimDirection().x, aimDirection().z);
  let dy = targetYaw - grp.rotation.y;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  grp.rotation.y += dy * clamp(dt * 10, 0, 1);

  const moving = horizSpeed > 0.6 && G.grounded;
  if (moving) G.walkPhase += dt * horizSpeed * 1.55;
  animateRig(rig, dt, { moving, flying: isSuit && !G.grounded, speed: horizSpeed, vy: G.vel.y, aiming: isSuit && mouseDown[0] });

  const thrustOn = isSuit && (G._thrusting || (!G.grounded && cfg.flight && horizSpeed > 2));
  for (let i = 0; i < player.thrusters.length; i++) {
    const t = player.thrusters[i];
    const base = i < 2 ? 1 : 0.55;
    const target = thrustOn ? base * rand(0.8, 1.25) * (boosting ? 1.5 : 1) : 0.001;
    t.visible = target > 0.01;
    t.scale.setScalar(Math.max(0.001, lerp(t.scale.x, target, clamp(dt * 14, 0, 1))));
  }
  if (G._mark1Burst) { G._mark1Burst -= dt; if (Math.random() < 0.5) spawnBurst(grp.position.clone().add(V3(0, 0.25, 0)), { count: 2, color: 0xffd27a, color2: 0xff5a1e, speed: 2, life: 0.35, size: 0.3, gravity: 2 }); }
  if (sound.ctx) {
    const lvl = isSuit && !G.grounded ? clamp(horizSpeed / 40 + Math.abs(G.vel.y) / 60, 0, 1) : (thrustOn ? 0.25 : 0);
    sound.setThruster(lvl);
    sound.setWind(isSuit ? clamp(horizSpeed / 55, 0, 1) : 0);
  }
  if (G.grounded) sound.setThruster(0);
}

function animateRig(rig, dt, o) {
  const P = rig.parts; if (!P) return;
  const ph = rig._phase || 0;
  const t = G.time + ph;
  const breathe = Math.sin(t * 1.7) * 0.02;
  P.torsoG.rotation.set(0, 0, 0);
  P.hips.rotation.x = 0;
  if (o.flying) {
    const pitchF = clamp(o.speed * 0.011, 0, 0.85) + clamp(-o.vy * 0.006, -0.25, 0.4);
    P.torsoG.rotation.x = pitchF * 0.85;
    P.hips.rotation.x = pitchF * 0.3;
    P.shoulderL.rotation.set(0.5, 0, 0.5); P.shoulderR.rotation.set(0.5, 0, -0.5);
    P.elbowL.rotation.x = -0.25; P.elbowR.rotation.x = -0.25;
    P.hipL.rotation.set(-0.12, 0, 0.06); P.hipR.rotation.set(-0.12, 0, -0.06);
    P.kneeL.rotation.x = 0.1; P.kneeR.rotation.x = 0.1;
  } else if (o.moving) {
    const s = Math.sin(G.walkPhase + ph);
    const amp = clamp(o.speed * 0.09, 0.25, 0.85);
    P.hipL.rotation.x = s * amp; P.hipR.rotation.x = -s * amp;
    P.kneeL.rotation.x = Math.max(0, -s) * amp * 1.1 + 0.06;
    P.kneeR.rotation.x = Math.max(0, s) * amp * 1.1 + 0.06;
    P.torsoG.rotation.x = 0.08 + breathe;
    P.torsoG.rotation.y = s * 0.08;
  } else {
    P.hipL.rotation.x *= 0.8; P.hipR.rotation.x *= 0.8;
    P.kneeL.rotation.x *= 0.8; P.kneeR.rotation.x *= 0.8;
    P.torsoG.rotation.x = breathe * 0.6; P.torsoG.rotation.y *= 0.8;
  }
  if (o.aiming && P.shoulderR) {
    P.shoulderR.rotation.set(-1.35, 0, -0.12);
    P.elbowR.rotation.x = -0.12;
    P.shoulderL.rotation.set(-1.2, 0, 0.85);
    P.elbowL.rotation.x = -0.7;
  } else if (o.flying) {
    /* set above */
  } else if (o.moving) {
    const s = Math.sin(G.walkPhase + ph);
    const amp = clamp(o.speed * 0.07, 0.2, 0.7);
    P.shoulderL.rotation.set(s * amp, 0, 0.14); P.shoulderR.rotation.set(-s * amp, 0, -0.14);
    P.elbowL.rotation.x = -0.35 - Math.max(0, s) * 0.25;
    P.elbowR.rotation.x = -0.35 - Math.max(0, -s) * 0.25;
  } else {
    P.shoulderL.rotation.set(Math.sin(t * 1.3) * 0.05, 0, 0.12);
    P.shoulderR.rotation.set(-Math.sin(t * 1.3) * 0.05, 0, -0.12);
    P.elbowL.rotation.x = -0.18; P.elbowR.rotation.x = -0.18;
  }
  if (P._recoil) {
    P.shoulderR.rotation.x += P._recoil * 0.18;
    P._recoil = Math.max(0, P._recoil - dt * 7);
  }
  if (rig === player.rig && G.rigMeleeSwing > 0) {
    P.shoulderR.rotation.set(-2.2, 0, -0.6); P.elbowR.rotation.x = -0.4;
    G.rigMeleeSwing = Math.max(0, G.rigMeleeSwing - dt * 3.2);
  }
  if (P.headG) P.headG.rotation.y = clamp(Math.sin(t * 0.4) * 0.08, -0.15, 0.15) * (o.moving || o.flying ? 0.3 : 1);
}

function updateSuitUp(dt) {
  const a = G.suitUpAnim; if (!a) return;
  a.t += dt;
  const meshes = a.meshes;
  meshes.forEach((m, i) => {
    const local = clamp((a.t - i * 0.012) / 0.7, 0, 1);
    const e = 1 - Math.pow(1 - local, 3);
    const orig = m.userData.origScale || { x: 1, y: 1, z: 1 };
    m.scale.set(orig.x * (0.05 + 0.95 * e), orig.y * (0.05 + 0.95 * e), orig.z * (0.05 + 0.95 * e));
  });
  if (player.rig.materials && player.rig.materials.reactor) {
    player.rig.materials.reactor.emissiveIntensity = lerp(0.3, SUITS[G.suitId].reactorI, clamp(a.t / 2.2, 0, 1));
    player.rig.materials.repulsor.emissiveIntensity = lerp(0.1, 1.6, clamp((a.t - 1) / 1.4, 0, 1));
  }
  if (a.t > a.dur) { meshes.forEach(m => { const o2 = m.userData.origScale; if (o2) m.scale.copy(o2); }); G.suitUpAnim = null; }
}

function angleDiff(a, b) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
function updateEntities(dt) {
  const pc = player.group.position;
  for (const e of entities) {
    e.rig._phase = e.phase;
    if (!e.alive) {
      e.deathT += dt;
      if (e.flying && e.fallVel) {
        e.fallVel.y -= 18 * dt;
        e.group.position.addScaledVector(e.fallVel, dt);
        e.group.rotation.z += dt * 4;
        const gy = groundAt(e.group.position.x, e.group.position.z, e.zone);
        if (e.group.position.y <= gy + 0.3) { e.group.position.y = gy + 0.3; e.fallVel.set(0, 0, 0); spawnBurst(e.group.position.clone(), { count: 10, color: 0xff8a3a, color2: 0x555555, speed: 3, life: 0.5, size: 0.3 }); }
      } else if (!e.vehicle && e.deathT > 5) {
        e.group.position.y -= dt * 0.35;
        if (e.deathT > 7) e.group.visible = false;
      }
      continue;
    }
    const grp = e.group;
    const distP = dist2d(grp.position, pc);
    const sameZone = e.zone === G.zone;
    let moving = false, speedNow = 0;
    if (e.vehicle) {
      if (e.turret) {
        const targetYaw = Math.atan2(pc.x - grp.position.x, pc.z - grp.position.z) - grp.rotation.y;
        e.turret.rotation.y += angleDiff(0, targetYaw) * clamp(dt * 1.6, 0, 1);
      }
      e.shootCd -= dt;
      if (e.hostile && sameZone && distP < 95 && e.shootCd <= 0 && !G.dead) {
        e.shootCd = rand(2.2, 3.2);
        fireEnemy(e, true);
      }
    } else if (e.flying) {
      const t = G.time * 0.5 + e.phase;
      const desired = V3(pc.x + Math.cos(t) * 13, pc.y + 6.5 + Math.sin(G.time * 1.7 + e.phase) * 1.2, pc.z + Math.sin(t) * 13);
      grp.position.lerp(desired, clamp(dt * 0.9, 0, 1));
      grp.rotation.y += angleDiff(grp.rotation.y, Math.atan2(pc.x - grp.position.x, pc.z - grp.position.z)) * clamp(dt * 1.5, 0, 1);
      grp.rotation.z = Math.sin(G.time * 2 + e.phase) * 0.18;
      e.shootCd -= dt;
      if (e.hostile && sameZone && distP < 70 && e.shootCd <= 0 && !G.dead) { e.shootCd = e.fireRate; fireEnemy(e, false); }
      grp.traverse(o2 => { if (o2.isMesh && o2.geometry && o2.geometry.type === 'CylinderGeometry' && o2.material && o2.material.transparent) o2.rotation.y += dt * 22; });
    } else {
      let target = null, targetSpeed = 0;
      if (e.hostile && sameZone && !G.dead && G.playing) {
        target = pc; targetSpeed = e.speed || 2.6;
        if (distP < 9) targetSpeed = 0;
        else if (distP < 22) targetSpeed *= 0.35;
      } else if (e.civilian) {
        const nearThreat = entities.some(x => x.alive && x.hostile && dist2d(x.group.position, grp.position) < 26);
        if (nearThreat) {
          const away = grp.position.clone().sub(pc); away.y = 0; away.normalize().multiplyScalar(30);
          target = grp.position.clone().add(away); targetSpeed = 4.2;
        } else if (e.wanderR > 0) {
          if (!e.targetPos || dist2d(grp.position, e.targetPos) < 1.4 || Math.random() < dt * 0.05) {
            const a = rand(0, Math.PI * 2), r = rand(2, e.wanderR);
            e.targetPos = V3(e.home.x + Math.cos(a) * r, 0, e.home.z + Math.sin(a) * r);
          }
          target = e.targetPos; targetSpeed = e.speed || 1.3;
        }
      } else if (e.wanderR > 0 && !e.hostile) {
        if (!e.targetPos || dist2d(grp.position, e.targetPos) < 1.2) {
          const a = rand(0, Math.PI * 2), r = rand(1, e.wanderR);
          e.targetPos = V3(e.home.x + Math.cos(a) * r, 0, e.home.z + Math.sin(a) * r);
        }
        target = e.targetPos; targetSpeed = e.speed || 1.2;
      }
      if (target && targetSpeed > 0) {
        const to = V3(target.x - grp.position.x, 0, target.z - grp.position.z);
        const d = to.length();
        if (d > 0.3) {
          to.normalize();
          grp.position.addScaledVector(to, Math.min(d, targetSpeed * dt));
          grp.rotation.y += angleDiff(grp.rotation.y, Math.atan2(to.x, to.z)) * clamp(dt * 7, 0, 1);
          moving = true; speedNow = targetSpeed;
        }
      } else if (e.hostile || e.talkId || e.name) {
        if (distP < 30) grp.rotation.y += angleDiff(grp.rotation.y, Math.atan2(pc.x - grp.position.x, pc.z - grp.position.z)) * clamp(dt * 4, 0, 1);
      }
      if (!e.rig.group.userData.lying) grp.position.y = groundAt(grp.position.x, grp.position.z, e.zone);
      if (moving) e.walkPhase += dt * speedNow * 1.6;
      if (e.hostile && sameZone && distP < 75 && !G.dead && G.playing && !G.cinematic) {
        e.shootCd -= dt;
        if (e.shootCd <= 0) { e.shootCd = e.fireRate * rand(0.8, 1.3); fireEnemy(e, false); }
      }
      const savedPhase = G.walkPhase;
      G.walkPhase = e.walkPhase;
      animateRig(e.rig, dt, { moving, flying: false, speed: speedNow, aiming: e.hostile && !moving && distP < 75, vy: 0 });
      G.walkPhase = savedPhase;
    }
  }
}
function fireEnemy(e, tankShell) {
  const from = new THREE.Vector3();
  if (tankShell && e.barrelTip) e.barrelTip.getWorldPosition(from);
  else if (e.flying) from.copy(e.group.position).add(V3(0, -0.2, 0));
  else from.copy(e.group.position).add(V3(0, 1.35 * (e.scale || 1), 0)).add(V3(Math.sin(e.group.rotation.y), 0, Math.cos(e.group.rotation.y)).multiplyScalar(0.7));
  const target = playerCenter();
  const lead = G.mode === 'suit' && !G.grounded ? G.vel.clone().multiplyScalar(0.35) : V3(0, 0, 0);
  const aim = target.clone().add(lead);
  aim.x += rand(-1, 1) * (tankShell ? 1.2 : 2.2); aim.y += rand(-0.5, 0.8); aim.z += rand(-1, 1) * (tankShell ? 1.2 : 2.2);
  const dir = aim.sub(from).normalize();
  if (tankShell) { spawnTracer(from, dir, 85, false, 34); }
  else { spawnTracer(from, dir, 110, false, e.isBoss ? 11 : 8); if (dist2d(from, player.group.position) < 60) sound.gunshot(); }
  spawnBurst(from, { count: 3, color: 0xffd27a, color2: 0xffb03a, speed: 1.5, life: 0.15, size: 0.2, gravity: 0 });
}

/* =============== CAMERA =============== */
let menuAngle = 0;
function updateCamera(dt) {
  if (G.cinematic) {
    const c = G.cinematic;
    const shot = c.shots[c.shotIdx];
    if (!shot) return;
    c.shotT += dt;
    const k = clamp(c.shotT / shot.dur, 0, 1);
    const e = k * k * (3 - 2 * k);
    const from = resolveShotPoint(shot.from), to = resolveShotPoint(shot.to);
    const lookA = resolveShotPoint(shot.lookFrom || shot.from), lookB = resolveShotPoint(shot.lookTo || shot.to);
    camera.position.lerpVectors(from, to, e);
    const look = lookA.lerp(lookB, e);
    if (shot.shake) { camera.position.x += rand(-1, 1) * shot.shake * (1 - k); camera.position.y += rand(-1, 1) * shot.shake * (1 - k); }
    camera.lookAt(look);
    // subtitle lines for this shot
    if (shot.lines && SET.subs) {
      const active = shot.lines.find(l => c.shotT >= l.t && (l.until === undefined || c.shotT < l.until));
      if (active) showSubtitle(active.speaker, active.text);
      else hideSubtitle();
    }
    if (c.shotT >= shot.dur) {
      c.shotIdx++; c.shotT = 0;
      if (c.shotIdx >= c.shots.length) endCinematic();
    }
    return;
  }
  if (G.inMenu) {
    menuAngle += dt * 0.07;
    const p = player.group.position;
    const dist = 9.5;
    camera.position.set(p.x + Math.sin(menuAngle) * dist, p.y + 2.6 + Math.sin(menuAngle * 0.7) * 0.8, p.z + Math.cos(menuAngle) * dist);
    camera.lookAt(p.x, p.y + 1.5, p.z);
    return;
  }
  if (G.dialogue && G.dialogue.camTarget) {
    const target = G.dialogue.camTarget;
    const a = player.group.position, b = target.group ? target.group.position : target;
    const mid = a.clone().lerp(b, 0.5);
    const dir = b.clone().sub(a); dir.y = 0; dir.normalize();
    const perp = V3(-dir.z, 0, dir.x);
    const desired = mid.clone().add(perp.multiplyScalar(5.2)).add(V3(0, 2.0, 0));
    camera.position.lerp(desired, clamp(dt * 3.2, 0, 1));
    camera.lookAt(mid.x, mid.y + 1.3, mid.z);
    return;
  }
  // third person orbit
  const close = G.zone !== 'surface';
  const dist = G.mode === 'suit' && !G.grounded ? 8.5 : (close ? 5.2 : 7);
  const p = player.group.position;
  const target = V3(p.x, p.y + 1.7 * (player.rig.scale || 1), p.z);
  const cp = Math.cos(G.camPitch), sp = Math.sin(G.camPitch);
  const desired = V3(
    target.x + Math.sin(G.camYaw) * cp * dist,
    target.y + sp * dist,
    target.z + Math.cos(G.camYaw) * cp * dist
  );
  // keep camera above ground
  const minY = groundAt(desired.x, desired.z, G.zone) + 0.5;
  if (desired.y < minY) desired.y = minY;
  camera.position.lerp(desired, clamp(dt * 16, 0, 1));
  if (shakeAmt > 0.001) {
    camera.position.x += rand(-1, 1) * shakeAmt * 0.35;
    camera.position.y += rand(-1, 1) * shakeAmt * 0.35;
    shakeAmt = Math.max(0, shakeAmt - dt * 2.6);
  }
  camera.lookAt(target.x + aimDirectionSmooth().x * 2, target.y + aimDirectionSmooth().y * 2, target.z + aimDirectionSmooth().z * 2);
}
function aimDirectionSmooth() {
  // camera look direction derived from orbit angles (avoids recursion with camera quaternion)
  const cp = Math.cos(G.camPitch);
  return V3(-Math.sin(G.camYaw) * cp, -Math.sin(G.camPitch), -Math.cos(G.camYaw) * cp);
}
function resolveShotPoint(p) {
  if (!p) return V3(0, 0, 0);
  if (p.isVector3) return p.clone();
  if (p.follow) {
    const base = p.follow.group ? p.follow.group.position : p.follow.position;
    return base.clone().add(p.offset || V3(0, 1.4, 0));
  }
  return p.clone();
}

/* =============== CINEMATICS / DIALOGUE / SUBTITLES =============== */
function relCam(pos, dist, height, angleDeg = 0) {
  const a = angleDeg * Math.PI / 180;
  const base = pos.clone ? pos.clone() : V3(pos.x, pos.y, pos.z);
  const dir = V3(Math.sin(a), 0, Math.cos(a));
  return base.clone().add(dir.multiplyScalar(dist)).add(V3(0, height, 0));
}
function playCinematic(shots, onDone = null, opts = {}) {
  G.cinematic = { shots, shotIdx: 0, shotT: 0, onDone, canSkip: opts.canSkip !== false };
  document.body.classList.add('cinematic');
  $('skipCine').classList.toggle('hidden', !G.cinematic.canSkip);
  unlockPointer();
  $('hud').classList.add('hidden');
  updateClickToPlay();
}
function endCinematic() {
  const c = G.cinematic; if (!c) return;
  G.cinematic = null;
  document.body.classList.remove('cinematic');
  $('skipCine').classList.add('hidden');
  hideSubtitle();
  if (G.playing) $('hud').classList.remove('hidden');
  // sync orbit camera behind player facing
  G.camYaw = player.group.rotation.y + Math.PI;
  G.camPitch = 0.2;
  const cb = c.onDone;
  updateClickToPlay();
  if (cb) cb();
}
$('skipCine').addEventListener('click', () => endCinematic());
let subtitleTimer = null;
function showSubtitle(speaker, text) {
  if (!SET.subs) return;
  $('subtitleSpeaker').textContent = speaker || '';
  $('subtitleText').textContent = text || '';
  $('subtitle').classList.remove('hidden');
}
function hideSubtitle() { $('subtitle').classList.add('hidden'); }
function say(speaker, text, dur = 4.2) {
  showSubtitle(speaker, text);
  clearTimeout(subtitleTimer);
  subtitleTimer = setTimeout(hideSubtitle, dur * 1000);
}
function startDialogue(lines, onDone = null, camTarget = null) {
  G.dialogue = { lines, idx: 0, onDone, camTarget };
  unlockPointer();
  $('dialogue').classList.remove('hidden');
  showDialogueLine();
  updateClickToPlay();
}
function showDialogueLine() {
  const d = G.dialogue; if (!d) return;
  const line = d.lines[d.idx];
  $('dialogueSpeaker').textContent = line.speaker || '';
  $('dialogueText').textContent = line.text || '';
  sound.click();
}
function advanceDialogue() {
  const d = G.dialogue; if (!d) return;
  d.idx++;
  if (d.idx >= d.lines.length) {
    const cb = d.onDone;
    G.dialogue = null;
    $('dialogue').classList.add('hidden');
    updateClickToPlay();
    if (cb) cb();
  } else showDialogueLine();
}
$('dialogue').addEventListener('click', () => advanceDialogue());

let toastTimer = null;
function toast(text, dur = 3.4) {
  const t = $('toast'); t.textContent = text; t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), dur * 1000);
}
let centerTimer = null;
function centerMessage(text, dur = 2.2) {
  const c = $('centerMsg'); c.textContent = text; c.classList.remove('hidden');
  clearTimeout(centerTimer);
  centerTimer = setTimeout(() => c.classList.add('hidden'), dur * 1000);
}

/* =============== OBJECTIVES / INTERACTS / TELEPORT =============== */
function setObjective(title, text, hint = '', waypointPos = null, waypointLabel = '') {
  G.objectiveTitle = title; G.objectiveText = text;
  $('objectiveTitle').textContent = title;
  $('objectiveText').textContent = text;
  $('objectiveHint').textContent = hint;
  G.waypoint = waypointPos ? waypointPos.clone() : null;
  G.waypointLabel = waypointLabel || '';
  const panel = $('objectivePanel');
  panel.style.display = '';
}
function setObjectiveText(text, hint) {
  G.objectiveText = text;
  $('objectiveText').textContent = text;
  if (hint !== undefined) $('objectiveHint').textContent = hint;
}
const interacts = [];
function addInteract(o) { interacts.push({ radius: 4.2, hold: 0, done: false, cond: () => true, ...o }); }
function clearInteracts() { interacts.length = 0; G.currentInteract = null; G.holdProgress = 0; $('interactionPrompt').classList.add('hidden'); $('holdHint').classList.add('hidden'); }
function updateInteracts(dt) {
  const prompt = $('interactionPrompt');
  if (!G.playing || G.cinematic || G.dialogue || G.crafting || G.bigMapOpen || G.paused || G.dead || G.inMenu) {
    prompt.classList.add('hidden'); $('holdHint').classList.add('hidden'); G.currentInteract = null; return;
  }
  const pp = player.group.position;
  let best = null, bestD = 1e9;
  for (const it of interacts) {
    if (it.done || !it.cond()) continue;
    const d = Math.hypot(pp.x - it.pos.x, pp.z - it.pos.z) + Math.abs(pp.y - it.pos.y) * 0.4;
    if (d < it.radius && d < bestD) { best = it; bestD = d; }
  }
  G.currentInteract = best;
  if (!best) {
    prompt.classList.add('hidden'); $('holdHint').classList.add('hidden');
    if (G.holdProgress > 0 && G.holdSound) { sound.setFlame(false); }
    G.holdProgress = 0; mouseDownStateResetHold();
    return;
  }
  if (best.hold > 0) {
    prompt.classList.remove('hidden');
    $('interactionText').textContent = best.label;
    if (keys.KeyE) {
      $('holdHint').classList.add('hidden');
      G.holdProgress += dt / best.hold;
      if (Math.random() < dt * 14) { sound.weld(); const wp = best.pos.clone(); wp.y += 1.3; spawnBurst(wp, { count: 4, color: 0xffd27a, color2: 0xffffff, speed: 3, life: 0.3, size: 0.18, gravity: -5 }); }
      if (best.whileHold) best.whileHold(G.holdProgress);
      if (G.holdProgress >= 1) {
        best.done = true; G.holdProgress = 0;
        prompt.classList.add('hidden');
        sound.success();
        if (best.action) best.action();
      }
    } else {
      $('holdHint').classList.remove('hidden');
      G.holdProgress = Math.max(0, G.holdProgress - dt * 0.8);
    }
    $('workFill').style.width = (G.holdProgress * 100).toFixed(0) + '%';
    $('workRing').style.display = '';
  } else {
    $('holdHint').classList.add('hidden');
    prompt.classList.remove('hidden');
    $('interactionText').textContent = best.label;
    $('workRing').style.display = 'none';
    G.holdProgress = 0;
  }
}
function mouseDownStateResetHold() { /* welding sound is transient bursts */ }
function tryInteractPress() {
  const it = G.currentInteract;
  if (it && !it.done && it.hold === 0) {
    it.done = true;
    sound.open();
    if (it.action) it.action();
  }
}
function fadeTeleport(pos, rotY, zone, after = null, fadeMs = 480) {
  const f = $('fade'); f.style.opacity = 1;
  unlockPointer();
  setTimeout(() => {
    setPlayerPose(pos.x, pos.y, pos.z, rotY || 0, zone || 'surface');
    if (after) after();
    setTimeout(() => { f.style.opacity = 0; }, 60);
  }, fadeMs);
}
let fading = false;
function quickFade(mid, ms = 420) {
  return new Promise(res => {
    const f = $('fade'); f.style.opacity = 1;
    setTimeout(() => { if (mid) mid(); setTimeout(() => { f.style.opacity = 0; res(); }, 80); }, ms);
  });
}

/* =============== ARC REACTOR CRAFTING =============== */
const CRAFT_STEPS = [
  { id: 'palladium', label: '⚙ Palladium Core', inWorld: 'Extracted from a dismantled Jericho missile casing.' },
  { id: 'coils', label: '🧲 Copper Coils', inWorld: 'Wound tight around the core matrix.' },
  { id: 'wiring', label: '🔌 Harness Wiring', inWorld: 'Yinsen threads the leads with a surgeon’s patience.' },
  { id: 'regulator', label: '🎛 Regulator Ring', inWorld: 'Keeps the output steady — long enough to power the suit.' },
  { id: 'power', label: '⚡ Power-On Test', inWorld: 'Hold your breath, Tony.' }
];
let craftState = null; // {order:[ids shuffled], idx, onDone}
function openCraft(onDone) {
  G.crafting = true; craftState = { order: [...CRAFT_STEPS].sort(() => Math.random() - 0.5), idx: 0, onDone };
  unlockPointer();
  $('craftModal').classList.remove('hidden');
  $('reactorVisual').classList.remove('powered');
  $('craftMsg').textContent = 'Select a component…';
  renderCraftSteps();
  updateClickToPlay();
}
function renderCraftSteps() {
  const wrap = $('craftSteps'); wrap.innerHTML = '';
  craftState.order.forEach(step => {
    const b = document.createElement('button');
    b.className = 'craft-step'; b.textContent = step.label; b.dataset.id = step.id;
    b.addEventListener('click', () => craftPick(step, b));
    wrap.appendChild(b);
  });
}
function craftPick(step, btn) {
  if (!craftState) return;
  const expected = CRAFT_STEPS[craftState.idx];
  if (step.id === expected.id) {
    btn.disabled = true; btn.classList.add('done');
    $('craftMsg').textContent = '✓ ' + expected.inWorld;
    sound.clank(); if (step.id === 'power') sound.powerUp();
    craftState.idx++;
    if (step.id === 'power') {
      $('reactorVisual').classList.add('powered');
      $('craftMsg').textContent = '⚡ IT LIVES. The cave lights surge — enough power for fifty lifetimes… or one escape.';
    }
    if (craftState.idx >= CRAFT_STEPS.length) {
      const cb = craftState.onDone;
      setTimeout(() => closeCraft(true, cb), 1100);
    }
  } else {
    btn.classList.remove('shake'); void btn.offsetWidth; btn.classList.add('shake');
    $('craftMsg').textContent = '✗ Wrong order — sparks fly! Yinsen: “Follow the circuit, Tony.”';
    sound.weld();
  }
}
function closeCraft(finished = false, onDone = null) {
  $('craftModal').classList.add('hidden');
  G.crafting = false; craftState = null;
  updateClickToPlay();
  if (finished && onDone) onDone();
}
$('craftClose').addEventListener('click', () => { sound.click(); closeCraft(); });

/* =============== HUD =============== */
let hudTimer = 0;
function updateHUDText(force = false) {
  if (G.mode === 'suit') {
    $('hudHealth').style.width = clamp(G.health / G.maxHealth * 100, 0, 100) + '%';
    $('hudHealthTxt').textContent = Math.round(G.health / G.maxHealth * 100) + '%';
    $('hudEnergy').style.width = clamp(G.energy, 0, 100) + '%';
    $('hudEnergyTxt').textContent = Math.round(G.energy) + '%';
    $('hudMissiles').textContent = 'MISSILES ' + (G.missiles > 0 ? G.missiles : '—');
    $('hudSuit').textContent = SUITS[G.suitId] ? SUITS[G.suitId].name : '';
    $('hudWeapon').textContent = G.suitId === 'mark1' ? 'FLAMETHROWERS · F MELEE' : (G.lockTarget && G.lockTarget.alive ? 'LOCKED — RMB MISSILE' : 'REPULSORS READY · Q LOCK');
  }
  if (G.boss && G.boss.alive) {
    $('bossFill').style.width = clamp(G.boss.hp / G.boss.maxHp * 100, 0, 100) + '%';
  }
}
function updateHUD(dt) {
  hudTimer -= dt;
  // compass
  const deg = ((G.camYaw * 180 / Math.PI) % 360 + 360) % 360;
  $('compassStrip').style.transform = `translateX(${(-deg * 0.9 + 340) % 680 - 170}px)`;
  const speed = G.mode === 'suit' ? Math.hypot(G.vel.x, G.vel.z) * 3.6 : Math.hypot(G.vel.x, G.vel.z) * 3.6;
  const alt = Math.max(0, player.group.position.y - groundAt(player.group.position.x, player.group.position.z));
  if (hudTimer <= 0) {
    hudTimer = 0.12;
    $('hudSpeed').textContent = Math.round(speed) + ' KM/H';
    $('hudAlt').textContent = 'ALT ' + Math.round(alt) + ' M';
    updateHUDText();
    // low health vignette maintenance
    if (G.health > G.maxHealth * 0.5) $('damageVignette').style.opacity = 0;
    else if (!G.dead) $('damageVignette').style.opacity = clamp(0.25 + (1 - G.health / G.maxHealth) * 0.5, 0, 0.8);
  }
  // waypoint projection
  const wt = $('waypointTag');
  if (G.waypoint && G.playing) {
    const wp = G.waypoint.clone(); wp.y += (G.mode === 'suit' ? 4 : 3);
    const dist = wp.distanceTo(player.group.position);
    const proj = wp.clone().project(camera);
    if (proj.z < 1 && Math.abs(proj.x) < 0.92 && Math.abs(proj.y) < 0.9) {
      wt.classList.remove('hidden');
      wt.style.left = ((proj.x * 0.5 + 0.5) * innerWidth) + 'px';
      wt.style.top = ((-proj.y * 0.5 + 0.5) * innerHeight) + 'px';
      wt.textContent = '◆ ' + (G.waypointLabel || 'OBJECTIVE') + ' · ' + Math.round(dist) + 'M';
    } else {
      // edge indicator: clamp to screen edge toward direction
      const x = clamp((proj.x * 0.5 + 0.5) * innerWidth, 70, innerWidth - 160);
      const y = clamp((-proj.y * 0.5 + 0.5) * innerHeight, 80, innerHeight - 120);
      wt.classList.remove('hidden');
      wt.style.left = x + 'px'; wt.style.top = y + 'px';
      wt.textContent = '◆ ' + Math.round(dist) + 'M';
    }
  } else wt.classList.add('hidden');
  updateLock();
}

/* =============== MINIMAP + BIG MAP =============== */
const WORLD_SPAN = 1500;
let baseMapCanvas = null;
function worldToMap(x, z, size = 1024) { return [ (x + WORLD_SPAN / 2) / WORLD_SPAN * size, (z + WORLD_SPAN / 2) / WORLD_SPAN * size ]; }
function buildBaseMap() {
  if (baseMapCanvas) return baseMapCanvas;
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 1024, 1024);
  grad.addColorStop(0, '#c8ab76'); grad.addColorStop(0.6, '#b08d57'); grad.addColorStop(1, '#9a7c4f');
  g.fillStyle = grad; g.fillRect(0, 0, 1024, 1024);
  // sea east
  const [seaX] = worldToMap(400, 0);
  const seaGrad = g.createLinearGradient(seaX, 0, 1024, 0);
  seaGrad.addColorStop(0, '#2a7fae'); seaGrad.addColorStop(1, '#0d4d6e');
  g.fillStyle = seaGrad; g.fillRect(seaX, 0, 1024 - seaX, 1024);
  // mountains NW / north
  g.fillStyle = 'rgba(112,100,88,.85)';
  const blobs = [[-330, -300, 200], [-180, -360, 170], [-420, -120, 160], [-60, -430, 180], [-380, 220, 150], [260, -420, 150], [60, 430, 140]];
  for (const [x, z, r] of blobs) {
    const [mx, my] = worldToMap(x, z); const mr = r / WORLD_SPAN * 1024;
    for (let i = 0; i < 22; i++) {
      g.beginPath();
      g.arc(mx + (Math.random() - 0.5) * mr * 1.6, my + (Math.random() - 0.5) * mr * 1.6, mr * (0.25 + Math.random() * 0.4), 0, Math.PI * 2);
      g.fill();
    }
  }
  // roads
  g.strokeStyle = 'rgba(70,64,54,.9)'; g.lineWidth = 5;
  const road = pts => { g.beginPath(); pts.forEach(([x, z], i) => { const [mx, my] = worldToMap(x, z); i ? g.lineTo(mx, my) : g.moveTo(mx, my); }); g.stroke(); };
  road([[0, 420], [0, 0], [-20, -120]]);
  road([[-40, 150], [-150, 100], [-290, 60]]);
  road([[60, -60], [130, -180], [190, -310]]);
  road([[190, -310], [260, -60], [320, 170]]);
  road([[0, 250], [130, 330]]);
  // texture speckle
  g.fillStyle = 'rgba(90,70,40,.18)';
  for (let i = 0; i < 1600; i++) g.fillRect(Math.random() * 1024, Math.random() * 1024, 3, 3);
  g.fillStyle = 'rgba(255,255,255,.06)';
  for (let i = 0; i < 700; i++) g.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2);
  baseMapCanvas = c;
  return c;
}
const LOC_SPAWN = {
  convoy: { x: -8, z: 262, y: 0 },
  cave: { x: -238, z: -214, y: 0 },
  range: { x: -40, z: 132, y: 0 },
  village: { x: -272, z: 78, y: 0 },
  mansion: { x: 328, z: 196, y: 0 },
  hq: { x: 190, z: -292, y: 0 },
  camp: { x: 130, z: 342, y: 0 }
};
function unlockedLocationIds() {
  const u = new Set(['convoy']);
  if (save.completed.includes(0) || G.missionIdx >= 1) u.add('cave');
  if (save.completed.includes(3) || G.missionIdx >= 4) u.add('camp');
  if (save.completed.includes(4) || G.missionIdx >= 5) u.add('mansion');
  if (save.completed.includes(7) || G.missionIdx >= 8) u.add('range');
  if (save.completed.includes(8) || G.missionIdx >= 9) u.add('village');
  if (save.completed.includes(9) || G.missionIdx >= 10) u.add('hq');
  return u;
}
let minimapTimer = 0;
function drawMinimap(dt) {
  minimapTimer -= dt;
  if (minimapTimer > 0) return;
  minimapTimer = 0.12;
  const cvs = $('minimapCanvas'); const g = cvs.getContext('2d');
  const S = 360, base = buildBaseMap();
  g.clearRect(0, 0, S, S);
  let cx = player.group.position.x, cz = player.group.position.z;
  if (G.zone === 'cave') { cx = CAVE_CENTER.x; cz = CAVE_CENTER.z; }
  if (G.zone === 'living') { cx = LIVING_CENTER.x; cz = LIVING_CENTER.z; }
  if (G.zone === 'workshop') { cx = WORKSHOP_CENTER.x; cz = WORKSHOP_CENTER.z; }
  const viewM = 300; // metres across
  const [mx, my] = worldToMap(cx, cz);
  const srcSize = viewM / WORLD_SPAN * 1024;
  g.drawImage(base, mx - srcSize / 2, my - srcSize / 2, srcSize, srcSize, 0, 0, S, S);
  const toScreen = (x, z) => [ (x - (cx - viewM / 2)) / viewM * S, (z - (cz - viewM / 2)) / viewM * S ];
  // locations
  const unlocked = unlockedLocationIds();
  g.textAlign = 'center'; g.font = '700 17px Segoe UI';
  for (const L of LOCATIONS) {
    const [sx, sy] = toScreen(L.x, L.z);
    if (sx < -20 || sx > S + 20 || sy < -20 || sy > S + 20) continue;
    g.fillStyle = unlocked.has(L.id) ? 'rgba(111,216,255,.95)' : 'rgba(160,160,160,.5)';
    g.beginPath(); g.arc(sx, sy, 4.5, 0, Math.PI * 2); g.fill();
  }
  // NPCs cyan, enemies red
  for (const e of entities) {
    if (!e.alive || e.zone !== G.zone) continue;
    const [sx, sy] = toScreen(e.group.position.x, e.group.position.z);
    if (sx < 0 || sx > S || sy < 0 || sy > S) continue;
    g.fillStyle = e.hostile ? '#ff5a4e' : (e.civilian ? '#ffd27a' : '#6fd8ff');
    g.beginPath(); g.arc(sx, sy, e.isBoss ? 7 : 4, 0, Math.PI * 2); g.fill();
  }
  // objective
  if (G.waypoint) {
    const [sx, sy] = toScreen(G.waypoint.x, G.waypoint.z);
    const pulse = 6 + Math.sin(G.time * 5) * 2;
    if (sx > -20 && sx < S + 20 && sy > -20 && sy < S + 20) {
      g.save(); g.translate(sx, sy); g.rotate(Math.PI / 4);
      g.fillStyle = '#ffb03a'; g.fillRect(-pulse / 2, -pulse / 2, pulse, pulse);
      g.restore();
    } else {
      // edge arrow
      const ang = Math.atan2(sy - S / 2, sx - S / 2);
      const ex = S / 2 + Math.cos(ang) * (S / 2 - 16), ey = S / 2 + Math.sin(ang) * (S / 2 - 16);
      g.save(); g.translate(ex, ey); g.rotate(ang);
      g.fillStyle = '#ffb03a'; g.beginPath(); g.moveTo(10, 0); g.lineTo(-6, -7); g.lineTo(-6, 7); g.closePath(); g.fill();
      g.restore();
    }
  }
  // player arrow (rotate by facing)
  g.save(); g.translate(S / 2, S / 2);
  g.rotate(Math.atan2(Math.sin(player.group.rotation.y), Math.cos(player.group.rotation.y)) * -1 + Math.PI / 2);
  // facing arrow drawn pointing up at rot 0; orient: world -z is up on map
  g.restore();
  g.save(); g.translate(S / 2, S / 2);
  const facing = Math.atan2(Math.sin(player.group.rotation.y), Math.cos(player.group.rotation.y));
  // map: +x right, +z down. facing vector (sinY, cosY) in xz.
  g.rotate(Math.atan2(Math.sin(facing), -Math.cos(facing)));
  g.fillStyle = '#ffffff';
  g.beginPath(); g.moveTo(0, -13); g.lineTo(8, 9); g.lineTo(0, 4); g.lineTo(-8, 9); g.closePath(); g.fill();
  g.strokeStyle = '#36c8ff'; g.lineWidth = 2; g.stroke();
  g.restore();
  // N indicator
  g.fillStyle = '#fff'; g.font = '800 18px Segoe UI'; g.fillText('N', S / 2, 20);
  // sweep ring
  g.strokeStyle = 'rgba(111,216,255,.5)'; g.lineWidth = 2;
  g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 3, 0, Math.PI * 2); g.stroke();
  const sweep = (G.time * 0.9) % (Math.PI * 2);
  g.strokeStyle = 'rgba(111,216,255,.85)';
  g.beginPath(); g.moveTo(S / 2, S / 2); g.lineTo(S / 2 + Math.cos(sweep) * S / 2, S / 2 + Math.sin(sweep) * S / 2); g.stroke();
}
$('minimapWrap').addEventListener('click', e => { e.stopPropagation(); if (G.playing && !G.cinematic && !G.dialogue) toggleBigMap(true); });

function mapTiltDeg() {
  const z = G.mapZoom;
  if (z < 2.2) return 0;
  return clamp((z - 2.2) / 4.5, 0, 1) * 56;
}
function mapPxPerM() { return (1700 / WORLD_SPAN) * G.mapZoom * 0.92; }
function toggleBigMap(open = null) {
  const shouldOpen = open !== null ? open : !G.bigMapOpen;
  if (shouldOpen) openBigMap(); else closeBigMap();
}
function openBigMap() {
  G.bigMapOpen = true;
  unlockPointer();
  const pp = player.group.position;
  let cx = pp.x, cz = pp.z;
  if (G.zone === 'cave') { cx = CAVE_CENTER.x; cz = CAVE_CENTER.z; }
  if (G.zone === 'living') { cx = LIVING_CENTER.x; cz = LIVING_CENTER.z; }
  if (G.zone === 'workshop') { cx = WORKSHOP_CENTER.x; cz = WORKSHOP_CENTER.z; }
  G.mapCenter.set(cx, cz);
  if (G.mapZoom < 1.6) G.mapZoom = 1.6;
  $('bigMap').classList.remove('hidden');
  buildMapSidebar();
  drawBigMap();
  updateClickToPlay();
}
function closeBigMap() {
  G.bigMapOpen = false;
  $('bigMap').classList.add('hidden');
  updateClickToPlay();
}
function worldToBigCanvas(x, z) {
  const ppm = mapPxPerM();
  return [ 850 + (x - G.mapCenter.x) * ppm, 550 + (z - G.mapCenter.y) * ppm ];
}
function bigCanvasToWorld(px, py) {
  const ppm = mapPxPerM();
  return [ G.mapCenter.x + (px - 850) / ppm, G.mapCenter.y + (py - 550) / ppm ];
}
function drawBigMap() {
  const cvs = $('mapCanvas'); const g = cvs.getContext('2d');
  const Wd = 1700, Ht = 1100;
  const base = buildBaseMap();
  g.clearRect(0, 0, Wd, Ht);
  const bg = g.createLinearGradient(0, 0, 0, Ht);
  bg.addColorStop(0, '#0d3249'); bg.addColorStop(1, '#071a28');
  g.fillStyle = bg; g.fillRect(0, 0, Wd, Ht);
  const ppm = mapPxPerM();
  const [cx0, cy0] = worldToBigCanvas(-WORLD_SPAN / 2, -WORLD_SPAN / 2);
  const worldPx = WORLD_SPAN * ppm;
  g.drawImage(base, cx0, cy0, worldPx, worldPx);
  // grid
  g.strokeStyle = 'rgba(111,216,255,.12)'; g.lineWidth = 1;
  for (let wx = -500; wx <= 500; wx += 100) {
    const [x1] = worldToBigCanvas(wx, 0); const [, y1] = worldToBigCanvas(0, -500); const [, y2] = worldToBigCanvas(0, 500);
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1, y2); g.stroke();
  }
  for (let wz = -500; wz <= 500; wz += 100) {
    const [, y1] = worldToBigCanvas(0, wz); const [x1] = worldToBigCanvas(-700, 0); const [x2] = worldToBigCanvas(700, 0);
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y1); g.stroke();
  }
  // extruded buildings (fake 3D — stronger as you zoom in)
  const tilt = mapTiltDeg() / 56; // 0..1
  const unlocked = unlockedLocationIds();
  const sorted = [...LOCATIONS].sort((a, b) => a.build.h - b.build.h);
  for (const L of sorted) {
    const [sx, sy] = worldToBigCanvas(L.x, L.z);
    const bw = L.build.w * ppm, bd = L.build.d * ppm;
    if (sx < -300 || sx > Wd + 300 || sy < -300 - L.build.h * ppm || sy > Ht + 300) continue;
    const bh = L.build.h * ppm * (0.25 + tilt * 1.15);
    const offX = -bh * 0.42, offY = -bh;
    const isSel = G.mapSelected === L.id;
    const isUnlocked = unlocked.has(L.id);
    const col = L.build.c;
    // shadow
    g.fillStyle = 'rgba(0,0,0,.35)';
    g.beginPath(); g.ellipse(sx + 8, sy + bd / 2 + 6, bw * 0.62, bd * 0.3, 0, 0, Math.PI * 2); g.fill();
    if (bh > 3) {
      // sides
      g.fillStyle = shade(col, -38);
      g.beginPath();
      g.moveTo(sx - bw / 2, sy - bd / 2); g.lineTo(sx - bw / 2 + offX, sy - bd / 2 + offY);
      g.lineTo(sx + bw / 2 + offX, sy - bd / 2 + offY); g.lineTo(sx + bw / 2, sy - bd / 2);
      g.closePath(); g.fill();
      g.fillStyle = shade(col, -58);
      g.beginPath();
      g.moveTo(sx + bw / 2, sy - bd / 2); g.lineTo(sx + bw / 2 + offX, sy - bd / 2 + offY);
      g.lineTo(sx + bw / 2 + offX, sy + bd / 2 + offY); g.lineTo(sx + bw / 2, sy + bd / 2);
      g.closePath(); g.fill();
      // top
      g.fillStyle = shade(col, isSel ? 24 : 8);
      g.fillRect(sx - bw / 2 + offX, sy - bd / 2 + offY, bw, bd);
      g.strokeStyle = isUnlocked ? 'rgba(160,230,255,.9)' : 'rgba(255,255,255,.35)';
      g.lineWidth = isSel ? 3.5 : 1.5;
      g.strokeRect(sx - bw / 2 + offX, sy - bd / 2 + offY, bw, bd);
    }
    // base footprint
    g.strokeStyle = isUnlocked ? 'rgba(111,216,255,.55)' : 'rgba(255,255,255,.25)';
    g.lineWidth = 1.2;
    g.strokeRect(sx - bw / 2, sy - bd / 2, bw, bd);
    // marker + label
    const my = sy - bd / 2 + offY - 14;
    g.font = '700 ' + clamp(15 * G.mapZoom * 0.55, 13, 30) + 'px Segoe UI'; g.textAlign = 'center';
    g.fillStyle = isSel ? '#ffb03a' : (isUnlocked ? '#dff3ff' : 'rgba(220,220,220,.55)');
    g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 6;
    const label = isUnlocked ? L.name : '🔒 ' + L.name;
    const labelW = g.measureText(label).width;
    if (G.mapZoom > 1.5) {
      g.fillStyle = 'rgba(4,16,30,.72)';
      g.fillRect(sx - labelW / 2 - 8, my - 24, labelW + 16, 32);
      g.fillStyle = isSel ? '#ffb03a' : (isUnlocked ? '#dff3ff' : 'rgba(220,220,220,.6)');
      g.fillText(label, sx, my);
    }
    g.shadowBlur = 0;
    // pin
    g.fillStyle = isSel ? '#ffb03a' : (isUnlocked ? '#6fd8ff' : '#888888');
    g.beginPath(); g.arc(sx + offX * 0.3, sy - bd / 2 + offY * 0.3 - 6, isSel ? 8 : 5.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#04101e'; g.font = '800 11px Segoe UI';
    g.fillText(L.icon.replace(/[^A-Za-z0-9]/g, '') || '•', sx + offX * 0.3, sy - bd / 2 + offY * 0.3 - 2);
  }
  // entities
  for (const e of entities) {
    if (!e.alive) continue;
    const [sx, sy] = worldToBigCanvas(e.group.position.x, e.group.position.z);
    if (sx < 0 || sx > Wd || sy < 0 || sy > Ht) continue;
    g.fillStyle = e.hostile ? '#ff5a4e' : (e.civilian ? '#ffd27a' : '#6fd8ff');
    g.beginPath(); g.arc(sx, sy, e.isBoss ? 11 : 6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
  }
  // objective
  if (G.waypoint) {
    const [sx, sy] = worldToBigCanvas(G.waypoint.x, G.waypoint.z);
    const pulse = 12 + Math.sin(G.time * 5) * 4;
    g.save(); g.translate(sx, sy); g.rotate(Math.PI / 4);
    g.fillStyle = '#ffb03a'; g.fillRect(-pulse / 2, -pulse / 2, pulse, pulse);
    g.strokeStyle = '#fff'; g.strokeRect(-pulse / 2, -pulse / 2, pulse, pulse);
    g.restore();
  }
  // player arrow
  const [px, py] = worldToBigCanvas(player.group.position.x, player.group.position.z);
  g.save(); g.translate(px, py);
  const facing = player.group.rotation.y;
  g.rotate(Math.atan2(Math.sin(facing), -Math.cos(facing)));
  g.fillStyle = '#ffffff';
  g.beginPath(); g.moveTo(0, -18); g.lineTo(11, 13); g.lineTo(0, 6); g.lineTo(-11, 13); g.closePath(); g.fill();
  g.strokeStyle = '#36c8ff'; g.lineWidth = 2.5; g.stroke();
  g.restore();
  // tilt the whole canvas plane — this is what makes zooming feel like Google Earth 3D
  const tiltDeg = mapTiltDeg();
  cvs.style.transform = `translate(-50%,-50%) rotateX(${tiltDeg}deg) translateY(${tiltDeg * 0.55}px)`;
  $('zoomLabel').textContent = tiltDeg < 2 ? '2D · FAR — SCROLL TO ZOOM' : (tiltDeg < 38 ? 'TILTING INTO 3D…' : '3D TERRAIN VIEW');
  const metersAcross = Wd / ppm;
  $('mapScale').textContent = '≈ ' + Math.round(metersAcross) + ' M ACROSS · ZOOM ' + G.mapZoom.toFixed(1) + '×';
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) + amt, g = ((n >> 8) & 255) + amt, b = (n & 255) + amt;
  r = clamp(r, 0, 255); g = clamp(g, 0, 255); b = clamp(b, 0, 255);
  return `rgb(${r},${g},${b})`;
}
function buildMapSidebar() {
  const wrap = $('mapPlaces'); wrap.innerHTML = '';
  const unlocked = unlockedLocationIds();
  for (const L of LOCATIONS) {
    const b = document.createElement('button');
    b.className = 'map-place' + (G.mapSelected === L.id ? ' sel' : '');
    const isU = unlocked.has(L.id);
    b.disabled = !isU;
    b.innerHTML = (isU ? '' : '🔒 ') + L.name + '<small>' + L.sub + '</small>';
    b.addEventListener('click', () => {
      G.mapSelected = L.id; sound.click();
      G.mapCenter.set(L.x, L.z);
      if (G.mapZoom < 3) G.mapZoom = 3;
      buildMapSidebar(); drawBigMap(); updateMapInfo();
    });
    wrap.appendChild(b);
  }
  updateMapInfo();
}
function updateMapInfo() {
  const L = LOCATIONS.find(x => x.id === G.mapSelected);
  const info = $('mapInfo');
  const btn = $('mapTravelBtn');
  if (!L) { info.textContent = 'Select a location…'; btn.disabled = true; return; }
  const d = Math.hypot(player.group.position.x - L.x, player.group.position.z - L.z);
  info.innerHTML = '<b style="color:#fff">' + L.name + '</b><br>' + L.sub + '<br>Distance: ' + Math.round(d) + ' m' + (G.waypoint && Math.hypot(G.waypoint.x - L.x, G.waypoint.z - L.z) < 30 ? '<br>★ Current objective' : '');
  btn.disabled = !unlockedLocationIds().has(L.id);
  btn.textContent = 'TRAVEL TO ' + L.name.toUpperCase();
}
$('mapTravelBtn').addEventListener('click', async () => {
  const L = LOCATIONS.find(x => x.id === G.mapSelected);
  if (!L || !unlockedLocationIds().has(L.id)) return;
  closeBigMap();
  const sp = LOC_SPAWN[L.id] || L;
  await quickFade(() => {
    G.zone = 'surface';
    setPlayerPose(sp.x, heightAt(sp.x, sp.z), sp.z, Math.PI, 'surface');
    if (G.mode === 'suit' && !G.grounded) { /* land */ }
    G.vel.set(0, 0, 0);
  });
  toast('Arrived: ' + L.name);
  sound.open();
});
$('bigMapClose').addEventListener('click', () => closeBigMap());
$('zoomIn').addEventListener('click', () => { G.mapZoom = clamp(G.mapZoom * 1.35, 1, 9); drawBigMap(); });
$('zoomOut').addEventListener('click', () => { G.mapZoom = clamp(G.mapZoom / 1.35, 1, 9); drawBigMap(); });
{
  const vp = $('mapViewport'), cvs = $('mapCanvas');
  let drag = null;
  vp.addEventListener('pointerdown', e => {
    drag = { x: e.clientX, y: e.clientY, cx: G.mapCenter.x, cy: G.mapCenter.y, moved: false };
    vp.setPointerCapture(e.pointerId);
  });
  vp.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 5) drag.moved = true;
    const ppm = mapPxPerM();
    const rect = cvs.getBoundingClientRect();
    const scaleX = 1700 / rect.width;
    G.mapCenter.x = drag.cx - dx * scaleX / ppm;
    G.mapCenter.y = drag.cy - dy * scaleX / ppm;
    drawBigMap();
  });
  vp.addEventListener('pointerup', e => {
    if (drag && !drag.moved) {
      // click-to-select nearest location
      const rect = cvs.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width, ny = (e.clientY - rect.top) / rect.height;
      const cpx = nx * 1700, cpy = ny * 1100;
      const [wx, wz] = bigCanvasToWorld(cpx, cpy);
      let best = null, bd = 1e9;
      for (const L of LOCATIONS) { const d = Math.hypot(wx - L.x, wz - L.z); if (d < bd) { bd = d; best = L; } }
      if (best && bd < 90 / Math.max(1, G.mapZoom) + 26) {
        G.mapSelected = best.id; sound.click();
        buildMapSidebar(); drawBigMap();
      }
    }
    drag = null;
  });
  vp.addEventListener('wheel', e => {
    e.preventDefault();
    const factor = Math.exp(-e.deltaY * 0.0012);
    G.mapZoom = clamp(G.mapZoom * factor, 1, 9);
    drawBigMap();
  }, { passive: false });
  cvs.addEventListener('dblclick', () => { G.mapZoom = clamp(G.mapZoom * 1.5, 1, 9); drawBigMap(); });
}

/* =============== MISSION HELPERS =============== */
function applyModeUI() {
  const suit = G.mode === 'suit';
  $('helmetFrame').classList.toggle('hidden', !suit);
  if (!suit) {
    $('hudMissiles').textContent = 'ON FOOT';
    $('hudSuit').textContent = 'TONY STARK';
    $('hudWeapon').textContent = 'PISTOL READY (COMBAT)';
    $('hudEnergyTxt').textContent = '—';
    $('hudEnergy').style.width = '100%';
  }
}
function spawnTank(pos, rotY = 0, zone = 'surface', hp = 220) {
  const grp = buildTank();
  grp.position.set(pos.x, groundAt(pos.x, pos.z, zone), pos.z);
  grp.rotation.y = rotY;
  scene.add(grp);
  const e = {
    kind: 'enemy', vehicle: true, rig: { group: grp, parts: {}, isSuit: false, scale: 1 },
    group: grp, turret: grp.userData.turret, barrelTip: grp.userData.barrelTip,
    hp, maxHp: hp, alive: true, hostile: true, zone, radius: 3.1, scale: 1,
    shootCd: 2.2, phase: rand(0, 6), home: grp.position.clone(), speed: 0,
    walkPhase: 0, deathT: 0, flying: false, civilian: false, name: 'TANK'
  };
  entities.push(e);
  return e;
}
function spawnDrone(pos, zone = 'surface', hp = 34) {
  const grp = buildDrone();
  grp.position.copy(pos); scene.add(grp);
  const e = {
    kind: 'enemy', flying: true, rig: { group: grp, parts: {}, isSuit: false, scale: 1 },
    group: grp, hp, maxHp: hp, alive: true, hostile: true, zone, radius: 0.8, scale: 1,
    shootCd: rand(1, 2), fireRate: rand(1.8, 2.6), phase: rand(0, 6),
    home: grp.position.clone(), speed: 0, walkPhase: 0, deathT: 0, civilian: false, name: 'DRONE'
  };
  entities.push(e);
  return e;
}
const TERRORIST_STYLE = { shirt: 0x6b5d45, pants: 0x3d3830, skin: 0xb98a5e, hair: 0x1c1712 };
const SOLDIER_STYLE = { shirt: 0x5a6148, pants: 0x4a4d3a, skin: 0xd9a878, hair: 0x3a2c1c };
function spawnTerrorist(x, z, zone = 'surface', opts = {}) {
  return spawnPerson({
    kind: 'enemy', hostile: true, hp: opts.hp || 48, speed: opts.speed || 3.1, fireRate: opts.fireRate || rand(1.5, 2.3),
    zone, pos: V3(x, groundAt(x, z, zone), z), humanOpts: TERRORIST_STYLE, rotY: opts.rotY || rand(0, 6.28)
  });
}
function suitUpSequence(suitId, onDone, lines = null) {
  // hide the donor stand suit that is being "transferred" onto Tony
  if (suitId === 'mark1' && W.cave.standSuit) W.cave.standSuit.group.visible = false;
  if (suitId === 'mark2' && W.workshop.stand2) W.workshop.stand2.suit.group.visible = false;
  if (suitId === 'mark3' && W.workshop.stand3) W.workshop.stand3.suit.group.visible = false;
  swapRig('suit', suitId);
  resetPlayerStats(suitId);
  applyModeUI();
  const p = player.group.position.clone();
  const cfg = SUITS[suitId];
  sound.success();
  const shotLines = lines || [{ t: 0.6, speaker: 'J.A.R.V.I.S.', text: cfg.name + ' armor online. Systems nominal.' }];
  playCinematic([
    { dur: 3.4, from: relCam(p, 4.2, 1.6, 35), to: relCam(p, 3.2, 2.1, 150), lookFrom: p.clone().add(V3(0, 1.1, 0)), lookTo: p.clone().add(V3(0, 1.5, 0)), lines: shotLines },
    { dur: 2.2, from: relCam(p, 2.0, 2.4, 165), to: relCam(p, 5.5, 1.2, 320), lookFrom: p.clone().add(V3(0, 1.8, 0)), lookTo: p.clone().add(V3(0, 1.2, 0)) }
  ], () => {
    centerMessage(cfg.name + ' ONLINE', 2.4);
    sound.powerUp();
    if (onDone) onDone();
  });
}
function doorToCaveInterior() {
  fadeTeleport(interiorPos(CAVE_CENTER, -30, 1), Math.PI / 2, 'cave');
}
function doorToCaveExterior() {
  const m = W.cave.mouthPos;
  fadeTeleport(V3(m.x + 5, heightAt(m.x + 5, m.z + 7), m.z + 7), Math.PI, 'surface');
}
function doorToMansionExterior() {
  fadeTeleport(V3(313.6, heightAt(313.6, 178), 178), Math.PI * 1.15, 'surface');
}
function doorToLiving() {
  fadeTeleport(interiorPos(LIVING_CENTER, -11, 0), Math.PI / 2, 'living');
}
function doorToWorkshop() {
  fadeTeleport(interiorPos(WORKSHOP_CENTER, -14, 9), Math.PI / 2, 'workshop');
}
function doorToPadFromWorkshop() {
  const pad = W.mansionPad;
  fadeTeleport(V3(pad.x, pad.y, pad.z), Math.PI, 'surface');
}
function addCommonDoors() {
  // cave mouth <-> interior
  const m = W.cave.mouthPos;
  addInteract({ pos: V3(m.x + 4, m.y, m.z + 5), radius: 5, label: 'Enter the cave', cond: () => G.zone === 'surface', action: () => doorToCaveInterior() });
  addInteract({ pos: interiorPos(CAVE_CENTER, -34, 0), radius: 4.5, label: 'Exit to the cave mouth', cond: () => G.zone === 'cave', action: () => doorToCaveExterior() });
  // mansion front door <-> living
  addInteract({ pos: V3(313.6, heightAt(313.6, 178), 178), radius: 5, label: 'Enter Stark Mansion', cond: () => G.zone === 'surface', action: () => doorToLiving() });
  addInteract({ pos: interiorPos(LIVING_CENTER, -15, 0), radius: 4.5, label: 'Step outside', cond: () => G.zone === 'living', action: () => doorToMansionExterior() });
  // living <-> workshop
  addInteract({ pos: interiorPos(LIVING_CENTER, 15, 0), radius: 4.5, label: 'Workshop elevator ↓', cond: () => G.zone === 'living', action: () => doorToWorkshop() });
  addInteract({ pos: interiorPos(WORKSHOP_CENTER, -16, 9), radius: 4.5, label: 'Back to living room ↑', cond: () => G.zone === 'workshop', action: () => doorToLiving() });
  // workshop surface lift (when suited)
  addInteract({ pos: interiorPos(WORKSHOP_CENTER, 0, 6.5), radius: 4.5, label: 'Surface lift → landing pad', cond: () => G.zone === 'workshop' && G.mode === 'suit', action: () => doorToPadFromWorkshop() });
}
function captureTony() {
  if (G.counters.captured) return;
  G.counters.captured = true; G.stage = 99;
  explosionFX(player.group.position.clone().add(V3(0, 1.2, 0)), true);
  sound.explosion(true); addShake(1);
  const p = player.group.position.clone();
  playCinematic([
    { dur: 3.2, from: relCam(p, 7, 2.2, 20), to: relCam(p, 3.4, 0.7, 120), lookFrom: p.clone().add(V3(0, 1.2, 0)), lookTo: p.clone().add(V3(0, 0.5, 0)), shake: 0.25, lines: [
      { t: 0.3, speaker: 'TONY STARK', text: 'That shrapnel — it’s one of ours. Stark… missile. This is bad. This is really—' }
    ]},
    { dur: 2.6, from: relCam(p, 2.4, 0.5, 140), to: relCam(p, 4.5, 1.4, 260), lookFrom: p.clone().add(V3(0, 0.4, 0)), lookTo: p.clone().add(V3(0, 1, 0)), lines: [
      { t: 0.4, speaker: '—', text: 'Darkness. Then, hours later: a cave, a car battery… and a doctor who refused to let Tony die.' }
    ]}
  ], () => {
    G.health = G.maxHealth;
    completeMission('Wounded by a Stark Industries missile in the ambush, Tony wakes a prisoner of the Ten Rings — with a car battery wired to his heart. Dr. Yinsen has kept him alive. The cave is where the legend begins.');
  });
}
function launchEscapeSequence() {
  if (G.counters.launched) return;
  G.counters.launched = true; G.stage = 90;
  const start = V3(-242, heightAt(-242, -222) + 0.5, -222);
  const end = V3(-168, heightAt(-168, -150) + 0.4, -150);
  G.launch = { t: 0, dur: 4.6, start, end };
  fadeTeleport(start, Math.PI * 0.8, 'surface', () => {
    sound.rocketLaunch();
    const mouth = W.cave.mouthPos.clone();
    playCinematic([
      { dur: 5.2, from: V3(mouth.x + 16, mouth.y + 4, mouth.z + 22), to: V3(mouth.x + 30, mouth.y + 26, mouth.z + 30), lookFrom: mouth.clone().add(V3(0, 3, 0)), lookTo: end.clone().add(V3(0, 6, 0)), lines: [
        { t: 0.5, speaker: 'TONY STARK', text: 'Thrusters were never meant to be precise. Hold on— hold on—' },
        { t: 3.4, speaker: '—', text: 'The Mark I tears out of the valley in a pillar of fire… then gravity collects its debt in the desert.' }
      ]}
    ], () => {
      G.launch = null;
      fadeTeleport(V3(end.x, end.y, end.z), 0.7, 'surface', () => {
        player.group.rotation.x = -Math.PI / 2 + 0.12;
        player.group.position.y = heightAt(end.x, end.z) + 0.45;
        explosionFX(player.group.position.clone().add(V3(0, 1, 0)), false);
        say('RESCUE TEAM', 'Contact! We’ve got a survivor out here — get him home!', 4);
      }, 350);
      setTimeout(() => {
        completeMission('The Mark I burns the Ten Rings’ stockpile and launches Tony out of the valley — then crashes in the desert. The suit is destroyed, but Tony Stark walks away from his own weapon… and decides never to build another.');
      }, 1800);
    });
  }, 300);
}

/* =============== MISSIONS =============== */
const MISSIONS = [
  {
    id: 'convoy', title: 'The Demonstration', chapter: 'CHAPTER 1 · AFGHANISTAN',
    brief: 'Roll out with the convoy. Show the Jericho. Then survive what comes next.',
    completeText: 'Wounded by a Stark Industries missile in the ambush, Tony wakes a prisoner of the Ten Rings — with a car battery wired to his heart.',
    start() {
      swapRig('human', null, 0x2c3138); resetPlayerStats(null); applyModeUI();
      const bases = W.convoy.vehicles.map((v, i) => {
        const base = [[-2.5, 262], [2.8, 244], [1.5, 282]][i];
        v.position.set(base[0], heightAt(base[0], base[1] + 20), base[1] + 20);
        return { v, x: base[0], z: base[1] };
      });
      G.counters.convoyBases = bases; G.counters.convoyT = 0; G.stage = 0;
      setPlayerPose(-7, heightAt(-7, 260), 260, 0.8, 'surface');
      const rhodey = spawnPerson({ kind: 'npc', name: 'RHODEY', pos: V3(-5.2, heightAt(-5.2, 264), 264), rotY: 2.6, humanOpts: { shirt: 0x5a6148, pants: 0x4a4d3a, skin: 0x6e4a30, hair: 0x14100c, glasses: true } });
      spawnPerson({ kind: 'npc', name: 'SOLDIER', pos: V3(4.5, heightAt(4.5, 252), 252), rotY: -2.2, humanOpts: SOLDIER_STYLE, wanderR: 5 });
      spawnPerson({ kind: 'npc', name: 'SOLDIER', pos: V3(-9, heightAt(-9, 246), 246), rotY: 0.8, humanOpts: SOLDIER_STYLE, wanderR: 5 });
      setObjective('THE DEMONSTRATION', 'Walk with Colonel Rhodes. The Jericho live-fire is about to begin.', 'Talk to Rhodey (E)', rhodey.group.position.clone(), 'RHODEY');
      addInteract({
        pos: rhodey.group.position.clone(), radius: 4.5, label: 'Talk to Rhodey',
        action: () => startDialogue([
          { speaker: 'RHODEY', text: 'Tony, stay close to the vehicles. This road has been… unfriendly lately.' },
          { speaker: 'TONY STARK', text: 'Relax, Rhodey. It’s a road trip with a missile show at the end. What could go wrong?' },
          { speaker: 'RHODEY', text: 'Famous last words. The launcher’s set up west of the road — go look at your Jericho.' }
        ], () => {
          G.stage = 1;
          setObjective('THE DEMONSTRATION', 'Inspect the Jericho launcher before the live-fire demo.', 'Press E at the launcher', V3(-26, heightAt(-26, 252), 252), 'JERICHO LAUNCHER');
        }, rhodey)
      });
      const p = player.group.position.clone();
      playCinematic([
        { dur: 4.4, from: V3(-14, heightAt(-14, 300), 300), to: V3(-10, heightAt(-10, 272), 272), lookFrom: V3(0, heightAt(0, 262) + 1.5, 262), lookTo: V3(0, heightAt(0, 262) + 1.5, 262), lines: [
          { t: 0.4, speaker: '—', text: 'Afghanistan. Stark Industries’ weapons division, on a sales tour.' },
          { t: 2.4, speaker: 'TONY STARK', text: 'In a related note: I’ve got a headline act. Let’s make an entrance.' }
        ]},
        { dur: 3.6, from: relCam(p, 5.5, 2.0, 30), to: relCam(p, 3.0, 1.9, 140), lookFrom: p.clone().add(V3(0, 1.4, 0)), lookTo: p.clone().add(V3(0, 1.5, 0)), lines: [
          { t: 0.4, speaker: 'RHODEY', text: 'Convoy’s rolling in behind you, Stark. Try to keep the sunglasses on the whole time.' }
        ]}
      ], () => {
        setObjective('THE DEMONSTRATION', 'Walk with Colonel Rhodes. The Jericho live-fire is about to begin.', 'Talk to Rhodey (E)', rhodey.group.position.clone(), 'RHODEY');
      });
    }
  },
  {
    id: 'cave_wake', title: 'Wake Up in the Cave', chapter: 'CHAPTER 2 · THE CAVE',
    brief: 'A car battery is wired to your chest and shrapnel is drifting toward your heart. Meet the man keeping you alive.',
    completeText: 'Yinsen explains the electromagnet holding the shrapnel back — and what the Ten Rings really want from Tony.',
    start() {
      swapRig('human', null, 0xcfc8b8); resetPlayerStats(null); applyModeUI();
      setPlayerPose(CAVE_CENTER.x - 21, INTERIOR_Y, CAVE_CENTER.z + 3, Math.PI / 2, 'cave');
      const yinsen = spawnPerson({
        kind: 'npc', name: 'DR. YINSEN', zone: 'cave', pos: interiorPos(CAVE_CENTER, -15, 4.5), rotY: Math.PI * 0.8,
        humanOpts: { shirt: 0xb8a888, pants: 0x5c5548, skin: 0xc9976f, hair: 0x2b2119 }
      });
      G.counters.yinsen = yinsen;
      setObjective('WAKE UP', 'You are a prisoner in a cave. A battery is keeping you alive', 'Talk to the prisoner beside you (E)', yinsen.group.position.clone(), 'YINSEN');
      addInteract({
        pos: yinsen.group.position.clone(), radius: 4.5, label: 'Talk to Yinsen',
        action: () => startDialogue([
          { speaker: 'YINSEN', text: 'Easy. Easy. You have been unconscious for some time. I am Ho Yinsen. Doctor. Fellow prisoner.' },
          { speaker: 'TONY STARK', text: 'What is… this thing in my chest?' },
          { speaker: 'YINSEN', text: 'An electromagnet. When your convoy was hit, shrapnel settled near your heart. I removed what I could. The rest… this keeps them where they are.' },
          { speaker: 'YINSEN', text: 'The battery gives us days, not years. The men who hold us — the Ten Rings — want you to build them a Jericho missile.' }
        ], () => {
          G.stage = 1;
          setObjective('WAKE UP', 'Examine the electromagnet keeping the shrapnel from your heart.', 'Inspect the workbench (E)', W.cave.benchPos.clone(), 'WORKBENCH');
        }, yinsen)
      });
      addInteract({
        pos: W.cave.benchPos.clone(), radius: 4.5, label: 'Inspect the electromagnet', cond: () => G.stage >= 1,
        action: () => {
          const bp = W.cave.benchPos.clone();
          playCinematic([
            { dur: 3.4, from: V3(bp.x - 1, INTERIOR_Y + 2.2, bp.z + 4.5), to: V3(bp.x + 1.5, INTERIOR_Y + 1.7, bp.z + 2.4), lookFrom: bp.clone().add(V3(0, 1.3, 0)), lookTo: bp.clone().add(V3(0, 1.2, 0)), lines: [
              { t: 0.4, speaker: 'YINSEN', text: 'I wired it to a car battery. Crude, but it holds. For now.' },
              { t: 1.9, speaker: 'TONY STARK', text: 'It hums against my ribs. A heart with a power cord. Charming.' }
            ]}
          ], () => {
            G.stage = 2;
            setObjective('WAKE UP', 'Look at the blueprint on the wall. Tony has another idea.', 'Inspect the blueprint (E)', W.cave.blueprintPos.clone(), 'BLUEPRINT');
          });
        }
      });
      addInteract({
        pos: W.cave.blueprintPos.clone(), radius: 5, label: 'Study the blueprint', cond: () => G.stage >= 2,
        action: () => startDialogue([
          { speaker: 'TONY STARK', text: 'They want a missile. I’m going to build them something else. Something that wears a person.' },
          { speaker: 'YINSEN', text: 'Armor? From their own weapons crates?' },
          { speaker: 'TONY STARK', text: 'Their weapons gave me this shrapnel. Fitting, don’t you think? First — a power source that lasts longer than that battery.' }
        ], () => completeMission())
      });
    }
  },
  {
    id: 'arc_reactor', title: 'Build the Arc Reactor', chapter: 'CHAPTER 2 · THE CAVE',
    brief: 'Palladium, copper, wire and nerve. Build the miniature reactor that replaces the car battery.',
    completeText: 'The miniature arc reactor hums to life — power for fifty lifetimes, or fifteen minutes at full blast. Enough for what comes next.',
    start() {
      swapRig('human', null, 0xcfc8b8); resetPlayerStats(null); applyModeUI();
      W.cave.reactorMat.emissiveIntensity = 0.05;
      setPlayerPose(CAVE_CENTER.x - 8, INTERIOR_Y, CAVE_CENTER.z - 5, Math.PI, 'cave');
      const yinsen = spawnPerson({
        kind: 'npc', name: 'DR. YINSEN', zone: 'cave', pos: interiorPos(CAVE_CENTER, -7.5, -7), rotY: Math.PI,
        humanOpts: { shirt: 0xb8a888, pants: 0x5c5548, skin: 0xc9976f, hair: 0x2b2119 }
      });
      setObjective('THE ARC REACTOR', 'At the workbench: build the miniature arc reactor, component by component.', 'Press E at the workbench', W.cave.benchPos.clone(), 'WORKBENCH');
      addInteract({
        pos: W.cave.benchPos.clone(), radius: 4.5, label: 'Build the arc reactor',
        action: () => openCraft(() => {
          W.cave.reactorMat.emissiveIntensity = 2.8;
          W.cave.electroCoreMat.emissiveIntensity = 2.4;
          W.cave.reactorMat.color.set(0x111111);
          explosionFX(W.cave.reactorPos.clone().add(V3(0, 0.2, 0)), false);
          sound.powerUp();
          G.flashLight.position.copy(W.cave.reactorPos); G.flashLight.color.set(0x9fe4ff); G.flashLight.intensity = 260;
          startDialogue([
            { speaker: 'TONY STARK', text: 'There it is… A reactor the size of a pocket watch. My father’s big one powers a factory. This? It powers me.' },
            { speaker: 'YINSEN', text: 'And the armor you are dreaming about. Tony — the captors will come to check your work soon. We must hurry.' },
            { speaker: 'TONY STARK', text: 'Then we build fast. Plate, rockets… and a way out of this mountain.' }
          ], () => completeMission(), yinsen);
        })
      });
    }
  },
  {
    id: 'mark1_build', title: 'Forge the Mark I', chapter: 'CHAPTER 2 · THE CAVE',
    brief: 'Raza comes to inspect the “missile”. Smile, show him the Jericho — then finish the armor.',
    completeText: 'Piece by piece, the cave suit comes together: welded plate, twin flamethrowers, rocket boots. Yinsen straps Tony in. Time to break out.',
    start() {
      swapRig('human', null, 0xcfc8b8); resetPlayerStats(null); applyModeUI();
      W.cave.reactorMat.emissiveIntensity = 2.8; W.cave.standSuit.group.visible = true;
      setPlayerPose(CAVE_CENTER.x - 6, INTERIOR_Y, CAVE_CENTER.z - 6, Math.PI, 'cave');
      const yinsen = spawnPerson({
        kind: 'npc', name: 'DR. YINSEN', zone: 'cave', pos: interiorPos(CAVE_CENTER, -2, -7), rotY: Math.PI,
        humanOpts: { shirt: 0xb8a888, pants: 0x5c5548, skin: 0xc9976f, hair: 0x2b2119 }
      });
      const raza = spawnPerson({
        kind: 'npc', name: 'RAZA', zone: 'cave', pos: interiorPos(CAVE_CENTER, 24, -2), rotY: -Math.PI / 2,
        humanOpts: { shirt: 0x3c3833, pants: 0x2c2822, skin: 0xa87850, hair: 0x181410 }
      });
      spawnPerson({ kind: 'npc', name: 'CAPTOR', zone: 'cave', pos: interiorPos(CAVE_CENTER, 25, 3), rotY: -Math.PI / 2, humanOpts: TERRORIST_STYLE });
      spawnPerson({ kind: 'npc', name: 'CAPTOR', zone: 'cave', pos: interiorPos(CAVE_CENTER, 25, -7), rotY: -Math.PI / 2, humanOpts: TERRORIST_STYLE });
      G.counters.stations = 0; G.stage = 0;
      const bp = W.cave.benchPos.clone();
      const rp = raza.group.position.clone();
      setObjective('INSPECTION', 'The captors have come to check the weapon. Play along.', 'Watch (cinematic playing)', rp, 'RAZA');
      playCinematic([
        { dur: 4.6, from: interiorPos(CAVE_CENTER, 26, 6, 2.6), to: interiorPos(CAVE_CENTER, 12, 3, 2.2), lookFrom: rp.clone().add(V3(0, 1.3, 0)), lookTo: bp.clone().add(V3(0, 1.4, 0)), lines: [
          { t: 0.4, speaker: 'RAZA', text: 'Stark. The missile. Show us your progress — or the doctor pays for your delays.' },
          { t: 2.5, speaker: 'TONY STARK', text: 'Progress? Take a look at the Jericho casing by the bench. It’s coming together beautifully.' }
        ]},
        { dur: 4.2, from: V3(bp.x + 3, INTERIOR_Y + 2.0, bp.z + 3.4), to: V3(bp.x - 2, INTERIOR_Y + 1.8, bp.z + 4.6), lookFrom: bp.clone().add(V3(0, 1.2, 0)), lookTo: bp.clone().add(V3(0, 1.4, 0)), lines: [
          { t: 0.4, speaker: 'RAZA', text: 'Hmph. Weapons are weapons. Finish it by morning — or Yinsen dies screaming.' },
          { t: 2.2, speaker: 'YINSEN', text: 'We will finish it. (quietly) Monsters wear blindfolds of their own greed.' }
        ]}
      ], () => {
        G.stage = 1;
        const remaining = () => {
          const names = [];
          if (!W.cave.partsA.visible) {} else names.push('Jericho casings (west)');
          if (!W.cave.partsB.visible) {} else names.push('wiring & motors (east)');
          if (!W.cave.partsC.visible) {} else names.push('plate steel (south-west)');
          if (G.counters.forgeDone) {} else names.push('forge the plate');
          return names;
        };
        window.__remaining = remaining;
        setObjective('FORGE THE MARK I', 'While the captors gloat over the wrong weapon, build the real one. Gather: ' + remaining().join(' · ') + '.', 'Hold E at each pile / the forge');
        stationInteract(W.cave.forgePos.clone(), 'Forge & weld the armor plate', () => { G.counters.forgeDone = true; stationDone(remaining); });
        stationInteract(interiorPos(CAVE_CENTER, -19, -9), 'Salvage Jericho missile casings', () => { W.cave.partsA.visible = false; stationDone(remaining); });
        stationInteract(interiorPos(CAVE_CENTER, 19, -8), 'Strip wiring & motors from weapons', () => { W.cave.partsB.visible = false; stationDone(remaining); });
        stationInteract(interiorPos(CAVE_CENTER, -16, 11), 'Cut plate steel from missile bodies', () => { W.cave.partsC.visible = false; stationDone(remaining); });
        function stationInteract(pos, label, done) {
          addInteract({
            pos, radius: 4.6, label, hold: 2.0,
            action: () => done()
          });
        }
        function stationDone(remainingFn) {
          G.counters.stations++;
          const sp = W.cave.standPos.clone(); sp.y += 1.4;
          explosionFX(sp, false); sound.clank();
          const rem = remainingFn();
          if (rem.length === 0) {
            G.stage = 2;
            setObjective('FORGE THE MARK I', 'All components are ready. Final assembly at the armor stand.', 'Go to the Mark I stand (south)', W.cave.standPos.clone(), 'MARK I STAND');
            addInteract({
              pos: interiorPos(CAVE_CENTER, 3, 7.6), radius: 5, label: 'Final assembly — weld the Mark I', hold: 2.6,
              action: () => {
                const sp2 = W.cave.standPos.clone(); sp2.y += 1.6;
                spawnBurst(sp2, { count: 50, color: 0xffd27a, color2: 0x6fd8ff, speed: 7, life: 0.9, size: 0.3 });
                sound.weld(); sound.success();
                setObjective('FORGE THE MARK I', 'The suit is complete. Step in.', 'Press E at the stand', W.cave.standPos.clone(), 'MARK I');
                addInteract({
                  pos: interiorPos(CAVE_CENTER, 3, 7.6), radius: 5, label: 'Step into the Mark I',
                  action: () => suitUpSequence('mark1', () => {
                    startDialogue([
                      { speaker: 'YINSEN', text: 'The suit is powered… barely. Fifteen minutes at full power, Tony. The east tunnel leads out.' },
                      { speaker: 'TONY STARK', text: 'Then we don’t waste a second of them. Yinsen — when that distraction goes off, you run the other way.' },
                      { speaker: 'YINSEN', text: 'Whatever happens… do not waste your life. Now go. I will buy you the time you need.' }
                    ], () => completeMission(), yinsen);
                  }, [
                    { t: 0.5, speaker: 'YINSEN', text: 'Breathe, Tony. I am sealing the plates…' },
                    { t: 2.2, speaker: 'TONY STARK', text: 'It’s… it’s heavy. Good. Let it be heavy. Let it be impossible to ignore.' }
                  ])
                });
              }
            });
          } else {
            toast('Component fitted (' + G.counters.stations + '/4). Still needed: ' + rem.join(' · '));
            setObjective('FORGE THE MARK I', 'Still needed: ' + rem.join(' · ') + '.', 'Hold E at each pile / the forge');
          }
        }
      });
    }
  },
  {
    id: 'cave_escape', title: 'Escape the Cave', chapter: 'CHAPTER 2 · THE CAVE',
    brief: 'Flamethrowers charged. The captors are coming through that door. Fight east, find Yinsen, burn the stockpile, fly.',
    completeText: 'The Mark I burns the Ten Rings’ stockpile and launches Tony out of the valley — then crashes in the desert. The suit is destroyed, but Tony Stark walks away from his own weapon… and decides never to build another.',
    start() {
      swapRig('suit', 'mark1'); resetPlayerStats('mark1'); applyModeUI();
      W.cave.standSuit.group.visible = false;
      setPlayerPose(CAVE_CENTER.x + 3, INTERIOR_Y, CAVE_CENTER.z - 2, 0, 'cave');
      const yinsen = spawnPerson({
        kind: 'npc', name: 'DR. YINSEN', zone: 'cave', pos: interiorPos(CAVE_CENTER, -8, -2), rotY: Math.PI / 2,
        humanOpts: { shirt: 0xb8a888, pants: 0x5c5548, skin: 0xc9976f, hair: 0x2b2119 }
      });
      const wounded = spawnPerson({
        kind: 'npc', name: 'DR. YINSEN', zone: 'cave', pos: V3(CAVE_CENTER.x + 31, INTERIOR_Y + 0.35, CAVE_CENTER.z + 1), rotY: 0.4,
        humanOpts: { shirt: 0x8a7a63, pants: 0x5c5548, skin: 0xc9976f, hair: 0x2b2119 }, lying: true
      });
      wounded.rig.group.userData.lying = true;
      G.counters.stock = 0; G.stage = 0;
      setObjective('ESCAPE THE CAVE', 'Yinsen is about to create a distraction. Listen.', 'Dialogue playing');
      startDialogue([
        { speaker: 'YINSEN', text: 'The bomb by the west door is set. When it goes off, every guard in the mountain will run toward the sound — away from you.' },
        { speaker: 'TONY STARK', text: 'Yinsen, that’s a one-way trip and you know it.' },
        { speaker: 'YINSEN', text: 'I have a family waiting on the other side, Tony. I will see them again. You — you go and live. Now!' }
      ], () => {
        const wp = interiorPos(CAVE_CENTER, -30, 0); wp.y += 1.5;
        explosionFX(wp, true); sound.explosion(true); addShake(0.9);
        say('YINSEN', 'NOW, TONY — GO!', 3);
        G.stage = 1;
        setObjective('ESCAPE THE CAVE', 'The distraction bomb has gone off. Fight east to the tunnel!', 'Hold LMB — flamethrowers · F melee', interiorPos(CAVE_CENTER, 30, 0), 'EAST TUNNEL');
        // wave 1
        spawnTerrorist(CAVE_CENTER.x + 16, CAVE_CENTER.z - 8, 'cave');
        spawnTerrorist(CAVE_CENTER.x + 20, CAVE_CENTER.z + 6, 'cave');
        spawnTerrorist(CAVE_CENTER.x + 8, CAVE_CENTER.z + 10, 'cave');
        spawnTerrorist(CAVE_CENTER.x + 24, CAVE_CENTER.z - 2, 'cave');
      }, yinsen);
      addInteract({
        pos: wounded.group.position.clone(), radius: 4.5, label: 'Reach Yinsen',
        cond: () => G.stage >= 2,
        action: () => startDialogue([
          { speaker: 'YINSEN', text: 'You made it further than the door… I knew you would.' },
          { speaker: 'TONY STARK', text: 'Yinsen — no. Stay with me. We’re getting you out of here. Both of us.' },
          { speaker: 'YINSEN', text: 'My family is gone, Tony. All that is left for me is here. For you — everything is still ahead. Don’t waste… your life.' },
          { speaker: 'TONY STARK', text: 'I won’t. I swear it. Thank you.' }
        ], () => {
          G.stage = 3;
          setObjective('ESCAPE THE CAVE', 'Enraged, Tony turns on the remaining terrorists. Destroy the weapons stockpile (south-east) — shoot the red barrels!', 'Flamethrower the barrels · wave incoming', W.cave.stockpilePos.clone(), 'STOCKPILE');
          spawnTerrorist(CAVE_CENTER.x + 18, CAVE_CENTER.z + 12, 'cave');
          spawnTerrorist(CAVE_CENTER.x + 22, CAVE_CENTER.z - 10, 'cave');
          spawnTerrorist(CAVE_CENTER.x + 6, CAVE_CENTER.z - 12, 'cave');
          spawnTerrorist(CAVE_CENTER.x + 26, CAVE_CENTER.z + 4, 'cave');
          spawnTerrorist(CAVE_CENTER.x - 18, CAVE_CENTER.z + 8, 'cave');
        }, wounded)
      });
    }
  },
  {
    id: 'return_home', title: 'Return Home', chapter: 'CHAPTER 3 · MALIBU',
    brief: 'Tony is home — and the whole weapons division is about to hear about it.',
    completeText: 'Tony announces Stark Industries is shutting down its weapons division. Obadiah Stane is… not pleased. Something is very wrong inside his own company.',
    start() {
      swapRig('human', null, 0x232830); resetPlayerStats(null); applyModeUI();
      const pad = W.mansionPad;
      setPlayerPose(pad.x, pad.y, pad.z - 6, Math.PI, 'surface');
      addCommonDoors();
      const pepper = spawnPerson({
        kind: 'npc', name: 'PEPPER POTTS', pos: V3(pad.x - 5, heightAt(pad.x - 5, pad.z - 10), pad.z - 10), rotY: 2.8,
        humanOpts: { shirt: 0x3c3f4a, pants: 0x24262e, skin: 0xe8bfa0, hair: 0x7a3b26 }
      });
      const rhodey = spawnPerson({
        kind: 'npc', name: 'RHODEY', pos: V3(312, heightAt(312, 188), 188), rotY: 0.6,
        humanOpts: { shirt: 0x5a6148, pants: 0x4a4d3a, skin: 0x6e4a30, hair: 0x14100c, glasses: true }
      });
      const obadiah = spawnPerson({
        kind: 'npc', name: 'OBADIAH STANE', zone: 'living', pos: interiorPos(LIVING_CENTER, 7, -4), rotY: -2.2,
        humanOpts: { shirt: 0x2c2f38, pants: 0x1e2026, skin: 0xd9a878, hair: 0x9a958c }
      });
      G.counters.pepper = pepper; G.stage = 0;
      setObjective('RETURN HOME', 'Tony is back in Malibu. Pepper is waiting by the landing pad.', 'Talk to Pepper (E)', pepper.group.position.clone(), 'PEPPER POTTS');
      addInteract({
        pos: pepper.group.position.clone(), radius: 4.5, label: 'Talk to Pepper',
        action: () => startDialogue([
          { speaker: 'PEPPER POTTS', text: 'Tony. You’re alive. I kept saying it until it sounded true.' },
          { speaker: 'TONY STARK', text: 'Pepper — I built something in that cave that saved my life, and something else that nearly ended it. My own company made both.' },
          { speaker: 'TONY STARK', text: 'There’s going to be a press statement. Clear your schedule.' },
          { speaker: 'PEPPER POTTS', text: '…I’ll bring the good suit. And coffee. The strong kind.' }
        ], () => {
          G.stage = 1;
          setObjective('RETURN HOME', 'Rhodey wants a word before the announcement.', 'Talk to Rhodey (E)', rhodey.group.position.clone(), 'RHODEY');
        }, pepper)
      });
      addInteract({
        pos: rhodey.group.position.clone(), radius: 4.5, label: 'Talk to Rhodey', cond: () => G.stage >= 1,
        action: () => startDialogue([
          { speaker: 'RHODEY', text: 'We pulled you out of that desert, Tony. I almost lost my best friend to his own merchandise.' },
          { speaker: 'TONY STARK', text: 'And I almost lost everything else too. That changes today, Rhodey.' },
          { speaker: 'RHODEY', text: 'Whatever you’re about to do — do it inside. The cameras will find this driveway in about an hour.' }
        ], () => {
          G.stage = 2;
          setObjective('RETURN HOME', 'Go inside the mansion for the press announcement.', 'Enter the mansion (E at front door)', V3(313.6, heightAt(313.6, 178), 178), 'MANSION');
        }, rhodey)
      });
      // press conference interact added for living interior
      addInteract({
        pos: interiorPos(LIVING_CENTER, -11, 0), radius: 5.5, label: 'Address the press',
        cond: () => G.zone === 'living' && G.stage >= 2,
        action: () => {
          if (G.stage < 3) G.stage = 3;
          W.living.redrawScreen('STARK INDUSTRIES', '“We are shutting down our weapons division.”', '#40140f');
          pepper.rig.group.position.copy(interiorPos(LIVING_CENTER, 6, 4)); pepper.zone = 'living';
          const lp = player.group.position.clone();
          playCinematic([
            { dur: 4.6, from: interiorPos(LIVING_CENTER, 11, 5, 2.4), to: interiorPos(LIVING_CENTER, -6, 3.4, 2.0), lookFrom: interiorPos(LIVING_CENTER, -16, 1.4, 0), lookTo: lp.clone().add(V3(0, 1.4, 0)), lines: [
              { t: 0.5, speaker: 'TONY STARK (ON SCREEN)', text: '“I’ve seen young Americans killed by the very weapons I created to defend them. Effective immediately — Stark Industries will no longer manufacture weapons.”' }
            ]},
            { dur: 3.8, from: relCam(lp, 4.4, 2.0, 40), to: relCam(lp, 2.6, 1.8, 130), lookFrom: lp.clone().add(V3(0, 1.4, 0)), lookTo: lp.clone().add(V3(0, 1.5, 0)), lines: [
              { t: 0.5, speaker: '—', text: 'The share price will crater. The board will riot. Somewhere in this house, phones are already ringing.' }
            ]}
          ], () => {
            G.stage = 4;
            setObjective('RETURN HOME', 'Obadiah Stane has questions. He’s waiting in the living room.', 'Talk to Obadiah (E)', obadiah.group.position.clone(), 'OBADIAH STANE');
            say('OBADIAH STANE', 'Tony. A word. In private.', 3.5);
          });
        }
      });
      addInteract({
        pos: obadiah.group.position.clone(), radius: 4.5, label: 'Talk to Obadiah Stane',
        cond: () => G.zone === 'living' && G.stage >= 4,
        action: () => startDialogue([
          { speaker: 'OBADIAH STANE', text: 'You shut down the weapons division on live television. The board is — appreciative. Of the drama.' },
          { speaker: 'TONY STARK', text: 'I saw where those weapons end up, Obadiah. So did the man who kept me alive with a car battery.' },
          { speaker: 'OBADIAH STANE', text: 'Careful, Tony. Men who build empires don’t get to walk away from them… without consequences.' },
          { speaker: 'TONY STARK', text: 'Was that a threat? …Good to know where I stand.' }
        ], () => completeMission(), obadiah)
      });
    }
  },
  {
    id: 'mark2_build', title: 'Build the Mark II', chapter: 'CHAPTER 4 · THE WORKSHOP',
    brief: 'Downstairs, the machines come alive. Frame, reactor, repulsors — then the first real flight.',
    completeText: 'The Mark II stands assembled: sleek, silver, and born to fly. Time to find out if genius can beat gravity.',
    start() {
      swapRig('human', null, 0x232830); resetPlayerStats(null); applyModeUI();
      setPlayerPose(LIVING_CENTER.x - 10, INTERIOR_Y, LIVING_CENTER.z, Math.PI / 2, 'living');
      addCommonDoors();
      W.workshop.stand2.suit.group.visible = true;
      G.stage = 0;
      setObjective('BUILD THE MARK II', 'Head down to the workshop. Dummy and the robotic arms are already waiting.', 'Workshop elevator (east side of living room)', interiorPos(LIVING_CENTER, 15, 0), 'WORKSHOP');
      addInteract({
        pos: interiorPos(WORKSHOP_CENTER, 0, 5.2), radius: 5, label: 'Study the flight hologram',
        cond: () => G.zone === 'workshop' && G.stage >= 1,
        action: () => startDialogue([
          { speaker: 'J.A.R.V.I.S.', text: 'Sir, the hologram outlines a stabilized flight profile. Shall I bore you with the mathematics?' },
          { speaker: 'TONY STARK', text: 'Summarize, Jarvis. Frame first, then the fun parts — palm repulsors and a reactor that keeps me from needing a car battery.' },
          { speaker: 'J.A.R.V.I.S.', text: 'Very good, sir. I shall pretend that is a compliment to my brevity.' }
        ], () => {
          G.stage = 2;
          setObjective('BUILD THE MARK II', 'Assemble the Mark II frame at its stand.', 'Hold E at the silver armor stand', W.workshop.station2Pos.clone(), 'MARK II STAND');
        }, null)
      });
      addInteract({
        pos: W.workshop.station2Pos.clone().add(V3(0, 0, 2)), radius: 5, label: 'Assemble the Mark II frame', hold: 2.2,
        cond: () => G.zone === 'workshop' && G.stage >= 2,
        action: () => {
          G.stage = 3;
          setObjective('BUILD THE MARK II', 'Frame built. Now fabricate the palm repulsors at the work table.', 'Hold E at the work table', interiorPos(WORKSHOP_CENTER, -7, 9.5), 'WORK TABLE');
        }
      });
      addInteract({
        pos: interiorPos(WORKSHOP_CENTER, -7, 9.5), radius: 5, label: 'Build the palm repulsors', hold: 2.2,
        cond: () => G.zone === 'workshop' && G.stage >= 3,
        action: () => {
          G.stage = 4;
          setObjective('BUILD THE MARK II', 'Repulsors ready. Final assembly — reactor and stabilizers.', 'Hold E at the Mark II stand', W.workshop.station2Pos.clone(), 'MARK II STAND');
        }
      });
      addInteract({
        pos: W.workshop.station2Pos.clone().add(V3(0, 0, 2)), radius: 5, label: 'Final assembly — reactor & stabilizers', hold: 2.6,
        cond: () => G.zone === 'workshop' && G.stage >= 4,
        action: () => {
          G.stage = 5;
          setObjective('BUILD THE MARK II', 'The Mark II is complete. Step in.', 'Press E at the stand', W.workshop.station2Pos.clone(), 'MARK II');
        }
      });
      addInteract({
        pos: W.workshop.station2Pos.clone().add(V3(0, 0, 2)), radius: 5, label: 'Step into the Mark II',
        cond: () => G.zone === 'workshop' && G.stage >= 5,
        action: () => suitUpSequence('mark2', () => {
          say('TONY STARK', 'Okay. Let’s see if this one flies better than the cave special…', 4);
          setTimeout(() => completeMission(), 1400);
        }, [
          { t: 0.5, speaker: 'J.A.R.V.I.S.', text: 'Armor plates locking… repulsors calibrated… welcome aboard, sir.' },
          { t: 2.4, speaker: 'TONY STARK', text: 'Now that — that feels like a machine built by me.' }
        ])
      });
    }
  },
  {
    id: 'flight_test', title: 'First Flight', chapter: 'CHAPTER 4 · THE WORKSHOP',
    brief: 'Six rings around the mansion. Then — how high can the Mark II climb before the sky fights back?',
    completeText: 'The Mark II flies beautifully… until the stratosphere coats it in ice and kills the engines. Tony cheats death, lands in one piece, and starts designing the suit that fixes everything.',
    start() {
      swapRig('suit', 'mark2'); resetPlayerStats('mark2'); applyModeUI();
      const pad = W.mansionPad;
      setPlayerPose(pad.x, pad.y, pad.z, Math.PI, 'surface');
      addCommonDoors();
      W.rings.forEach(r => { r.material.emissive.set(0x36c8ff); r.material.emissiveIntensity = 2.2; r.scale.setScalar(1); r.userData.passed = false; });
      G.counters.rings = 0; G.stage = 0;
      setObjective('FIRST FLIGHT', 'Take off and fly through the six cyan rings around the mansion.', 'SPACE up · WASD steer · SHIFT boost', W.rings[0].position.clone(), 'RING 1/6');
      const p = player.group.position.clone();
      playCinematic([
        { dur: 3.6, from: relCam(p, 6.5, 2.4, 25), to: relCam(p, 3.6, 1.9, 160), lookFrom: p.clone().add(V3(0, 1.4, 0)), lookTo: p.clone().add(V3(0, 1.5, 0)), lines: [
          { t: 0.5, speaker: 'J.A.R.V.I.S.', text: 'Sir, every safety simulation ends with “see? This is why we test.”' },
          { t: 2.1, speaker: 'TONY STARK', text: 'The rings, Jarvis. I’ll be careful. Mostly vertical.' }
        ]}
      ], () => { G.stage = 1; });
    }
  },
  {
    id: 'mark3', title: 'The Mark III', chapter: 'CHAPTER 5 · RED & GOLD',
    brief: 'Gold-titanium to beat the ice. Hot-rod red to beat… silver. Then prove the weapons at the desert range.',
    completeText: 'Red and gold, fully armed, utterly un-iceable. Now there are reports of Stark weapons in a village called Gulmira — Yinsen’s village.',
    start() {
      swapRig('human', null, 0x232830); resetPlayerStats(null); applyModeUI();
      setPlayerPose(LIVING_CENTER.x - 10, INTERIOR_Y, LIVING_CENTER.z, Math.PI / 2, 'living');
      addCommonDoors();
      W.workshop.stand3.suit.group.visible = true;
      G.stage = 0;
      setObjective('THE MARK III', 'The Mark II’s icing flaw nearly killed you. The workshop knows the cure: gold-titanium.', 'Workshop elevator (east side)', interiorPos(LIVING_CENTER, 15, 0), 'WORKSHOP');
      addInteract({
        pos: interiorPos(WORKSHOP_CENTER, 0, 5.2), radius: 5, label: 'Cast the gold-titanium plates', hold: 2.4,
        cond: () => G.zone === 'workshop' && G.stage >= 1,
        action: () => {
          G.stage = 2;
          setObjective('THE MARK III', 'Armor cast. Now the hot-rod red — a superhero deserves a paint job.', 'Hold E at the Mark III stand', W.workshop.station3Pos.clone(), 'MARK III STAND');
        }
      });
      addInteract({
        pos: W.workshop.station3Pos.clone().add(V3(0, 0, 2)), radius: 5, label: 'Paint it hot-rod red', hold: 2.4,
        cond: () => G.zone === 'workshop' && G.stage >= 2,
        action: () => {
          G.stage = 3;
          setObjective('THE MARK III', 'The Mark III is ready. Step in.', 'Press E at the stand', W.workshop.station3Pos.clone(), 'MARK III');
        }
      });
      addInteract({
        pos: W.workshop.station3Pos.clone().add(V3(0, 0, 2)), radius: 5, label: 'Step into the Mark III',
        cond: () => G.zone === 'workshop' && G.stage >= 3,
        action: () => suitUpSequence('mark3', () => {
          G.stage = 4;
          setObjective('THE MARK III', 'Weapons test at the Desert Test Range. Fly there (or open the map — M — and travel).', 'Fly / travel to the range · Q lock · RMB missile', W.rangePos.clone(), 'TEST RANGE');
          say('J.A.R.V.I.S.', 'The new suit handles like a dream, sir. Try not to dent the paint.', 4);
        }, [
          { t: 0.5, speaker: 'J.A.R.V.I.S.', text: 'Gold-titanium alloy fitted. Icing problem: solved. Paint:… audacious.' },
          { t: 2.4, speaker: 'TONY STARK', text: 'Audacious is the whole point, Jarvis. Let’s go scare some targets.' }
        ])
      });
    }
  },
  {
    id: 'village', title: 'Gulmira', chapter: 'CHAPTER 6 · THE VILLAGE',
    brief: 'Stark weapons are being used on Yinsen’s village. Fly there and fix it — the superhero way.',
    completeText: 'Gulmira is free, the Jericho stockpile burns, and the villagers finally have their answer to a man in armor. But back home, someone at Stark Industries wants Tony dead.',
    start() {
      swapRig('suit', 'mark3'); resetPlayerStats('mark3'); applyModeUI();
      const pad = W.mansionPad;
      setPlayerPose(pad.x, pad.y, pad.z, Math.PI, 'surface');
      addCommonDoors();
      // fresh village tank
      const oldTank = W.village.tank;
      const tPos = oldTank.position.clone(), tRot = oldTank.rotation.y;
      if (oldTank.parent) oldTank.parent.remove(oldTank);
      const tank = spawnTank(tPos, tRot, 'surface', 280);
      tank.hostile = false; // activates when you arrive
      G.counters.tank = tank;
      // civilians + elder
      const vc = W.village.center;
      const civStyles = [
        { shirt: 0xb8a888, pants: 0x5c5548, skin: 0xc9976f }, { shirt: 0x8a4a3a, pants: 0x4a3a32, skin: 0xa87850 },
        { shirt: 0x5a6d7a, pants: 0x3d3830, skin: 0xb98a5e }, { shirt: 0xd8cfb8, pants: 0x6e5c3d, skin: 0xc9976f },
        { shirt: 0x7a6a4a, pants: 0x4a4238, skin: 0xa87850 }, { shirt: 0x9a8a70, pants: 0x5c5548, skin: 0xb98a5e }
      ];
      civStyles.forEach((st, i) => {
        const a = i * 1.15 + 0.5, x = vc.x + Math.cos(a) * rand(6, 15), z = vc.z + Math.sin(a) * rand(5, 12);
        spawnPerson({ kind: 'npc', civilian: true, zone: 'surface', pos: V3(x, heightAt(x, z), z), rotY: rand(0, 6), wanderR: 9, speed: 1.3, humanOpts: st });
      });
      const elder = spawnPerson({
        kind: 'npc', name: 'VILLAGE ELDER', zone: 'surface', pos: V3(vc.x + 2, heightAt(vc.x + 2, vc.z + 3), vc.z + 3), rotY: 0.4,
        humanOpts: { shirt: 0xd8cfb8, pants: 0x8a7a5c, skin: 0xb98a5e, hair: 0xcfc8b8 }
      });
      G.counters.elder = elder; G.stage = 0;
      setObjective('GULMIRA', 'Fly to Gulmira village. Yinsen’s people need you.', 'SPACE up · SHIFT boost · or MAP (M) travel', vc.clone(), 'GULMIRA VILLAGE');
      addInteract({
        pos: elder.group.position.clone(), radius: 4.5, label: 'Talk to the village elder',
        cond: () => G.stage >= 3,
        action: () => startDialogue([
          { speaker: 'VILLAGE ELDER', text: 'You are the man Yinsen spoke of. He told us a good man would come… in iron.' },
          { speaker: 'TONY STARK', text: 'Yinsen saved my life in a cave. This — this is me paying a debt. Take your village back.' },
          { speaker: 'VILLAGE ELDER', text: 'Then fly home, Iron Man. And make sure no more of your weapons find this road.' }
        ], () => {
          G.stage = 4;
          setObjective('GULMIRA', 'Gulmira is free. Fly home to the mansion landing pad.', 'Land at the mansion pad', W.mansionPad.clone(), 'MANSION PAD');
        }, elder)
      });
    }
  },
  {
    id: 'investigate', title: 'Follow the Money', chapter: 'CHAPTER 7 · STARK INDUSTRIES',
    brief: 'Pepper digs into HQ systems. Obadiah smiles too widely. And someone helps themselves to Tony’s heart.',
    completeText: 'With shrapnel creeping toward his heart and his new reactor stolen, Tony crawls to the workshop and installs the one thing Stane never counted on: the original reactor — proof that Tony Stark has a heart.',
    start() {
      swapRig('human', null, 0x232830); resetPlayerStats(null); applyModeUI();
      setPlayerPose(LIVING_CENTER.x - 10, INTERIOR_Y, LIVING_CENTER.z, Math.PI / 2, 'living');
      addCommonDoors();
      const pepper = spawnPerson({
        kind: 'npc', name: 'PEPPER POTTS', zone: 'living', pos: interiorPos(LIVING_CENTER, 5, 4), rotY: -2.4,
        humanOpts: { shirt: 0x3c3f4a, pants: 0x24262e, skin: 0xe8bfa0, hair: 0x7a3b26 }
      });
      G.stage = 0;
      setObjective('FOLLOW THE MONEY', 'Stark weapons keep reaching the Ten Rings. Pepper has an idea about the company servers.', 'Talk to Pepper (E)', pepper.group.position.clone(), 'PEPPER POTTS');
      addInteract({
        pos: pepper.group.position.clone(), radius: 4.5, label: 'Talk to Pepper',
        action: () => startDialogue([
          { speaker: 'PEPPER POTTS', text: 'Sir. Tony. The Jericho shipments to Gulmira were signed off from inside Stark Industries. Terminal-level access.' },
          { speaker: 'TONY STARK', text: 'Someone on my own board is arming the people who caved my chest in. Charming.' },
          { speaker: 'PEPPER POTTS', text: 'The workshop terminal can reach the HQ archive. I’ll stay on the line. Be careful who watches you type.' }
        ], () => {
          G.stage = 1;
          setObjective('FOLLOW THE MONEY', 'Use the workshop terminal to pull the shipping records.', 'Workshop elevator → interact with the north wall screen', interiorPos(LIVING_CENTER, 15, 0), 'WORKSHOP');
        }, pepper)
      });
      addInteract({
        pos: interiorPos(WORKSHOP_CENTER, 0, -11), radius: 5.5, label: 'Access the Stark Industries archive',
        cond: () => G.zone === 'workshop' && G.stage >= 1,
        action: () => startDialogue([
          { speaker: 'PEPPER POTTS (PHONE)', text: '…There it is. The Gulmira shipment was authorized under an executive override. The signature— Tony, it’s Obadiah’s. He filed the injunction to sideline you, too.' },
          { speaker: 'TONY STARK', text: 'He hired the Ten Rings to kill me, Pepper. Then decided to keep me as his engineering department.' },
          { speaker: 'PEPPER POTTS (PHONE)', text: 'I’m sending agents. And Tony — come home. Now. Something feels wrong.' }
        ], () => {
          G.stage = 2;
          setObjective('FOLLOW THE MONEY', 'The evidence trail ends at Stark Industries HQ. Go there.', 'Travel (M) to Stark Industries HQ', W.hq.entrancePos.clone(), 'STARK HQ');
          toast('HQ location unlocked on the tactical map');
        })
      });
      addInteract({
        pos: V3(W.hq.entrancePos.x + 7, W.hq.Y, W.hq.entrancePos.z + 7), radius: 5, label: 'Pull the HQ shipping records',
        cond: () => G.zone === 'surface' && G.stage >= 2 && G.stage < 3,
        action: () => {
          G.stage = 3;
          const pp = player.group.position.clone();
          const ob = spawnPerson({
            kind: 'npc', name: 'OBADIAH STANE', pos: V3(pp.x - 3.5, heightAt(pp.x - 3.5, pp.z + 2), pp.z + 2), rotY: Math.atan2(pp.x - (pp.x - 3.5), pp.z - (pp.z + 2)),
            humanOpts: { shirt: 0x2c2f38, pants: 0x1e2026, skin: 0xd9a878, hair: 0x9a958c }
          });
          startDialogue([
            { speaker: 'OBADIAH STANE', text: 'Working late, Tony? Slumming through your own company’s records?' },
            { speaker: 'TONY STARK', text: 'I found your signature on a missile that nearly killed me, Obadiah. And more where that came from.' },
            { speaker: 'OBADIAH STANE', text: 'You always were dramatic. A shame. I built this company with your father… and I’ll bury you with it.' }
          ], () => {
            // sonic taser beat — cinematic then fade to the living-room floor
            playCinematic([
              { dur: 3.6, from: relCam(pp, 5, 2.0, 15), to: relCam(pp, 2.6, 1.2, 120), lookFrom: pp.clone().add(V3(0, 1.4, 0)), lookTo: pp.clone().add(V3(0, 1.2, 0)), shake: 0.3, lines: [
                { t: 0.5, speaker: 'OBADIAH STANE', text: 'You hear that hum, Tony? That’s your heart slowing down. I’m taking the reactor.' }
              ]}
            ], () => {
              centerMessage('ARC REACTOR STOLEN', 2.6);
              sound.alarm();
              quickFade(() => {
                G.health = 35; G.maxHealth = 100;
                setPlayerPose(LIVING_CENTER.x - 6, INTERIOR_Y, LIVING_CENTER.z + 2, Math.PI / 2, 'living');
                player.group.rotation.x = -1.25;
                G.slowWalk = true;
                G.stage = 4;
                setObjective('FOLLOW THE MONEY', 'Paralyzed. The shrapnel is moving again. Crawl to the workshop — the original reactor, in its glass case.', 'Drag yourself to the workshop elevator, then the pedestal', W.workshop.pedestalPos.clone(), 'ORIGINAL REACTOR');
                say('TONY STARK', 'Can’t… breathe… Dummy. Old man. Help me… get to the case…', 4);
              });
            });
          }, ob);
        }
      });
      addInteract({
        pos: W.workshop.pedestalPos.clone(), radius: 4.5, label: 'Install the original arc reactor', hold: 2.5,
        cond: () => G.zone === 'workshop' && G.stage >= 4,
        action: () => {
          G.slowWalk = false;
          player.group.rotation.x = 0;
          player.group.position.y = INTERIOR_Y;
          G.health = 80;
          sound.powerUp();
          explosionFX(W.workshop.pedestalPos.clone().add(V3(0, 1.5, 0)), false);
          const rp = W.workshop.pedestalPos.clone();
          const rhodey = spawnPerson({
            kind: 'npc', name: 'RHODEY', zone: 'workshop', pos: V3(rp.x - 4, INTERIOR_Y, rp.z - 2), rotY: 1.2,
            humanOpts: { shirt: 0x5a6148, pants: 0x4a4d3a, skin: 0x6e4a30, hair: 0x14100c, glasses: true }
          });
          startDialogue([
            { speaker: 'RHODEY', text: 'Tony! Pepper called. She said Stane— is that your chest glowing?' },
            { speaker: 'TONY STARK', text: 'Proof that Tony Stark has a heart, Rhodey. Now help me aim it at a giant.' },
            { speaker: 'RHODEY', text: '…Pepper’s taking agents to arrest Obadiah. Whatever you’re planning, go stop it before it starts.' }
          ], () => completeMission(), rhodey);
        }
      });
    }
  },
  {
    id: 'iron_monger', title: 'The Iron Monger', chapter: 'CHAPTER 8 · FINAL BATTLE',
    brief: 'Stane built himself a giant from the Mark I wreckage — powered by Tony’s stolen reactor. Bring him down.',
    completeText: 'Obadiah Stane falls into his own reactor’s heart. The suit, the company, and the secret are about to change forever…',
    start() {
      swapRig('suit', 'mark3'); resetPlayerStats('mark3'); applyModeUI();
      G.energy = 58; // older reactor can't sustain the Mark III
      G.counters.oldReactor = true;
      const Y = W.hq.Y;
      setPlayerPose(W.hq.plazaPos.x - 14, Y, W.hq.plazaPos.z + 14, -2.2, 'surface');
      addCommonDoors();
      const boss = spawnPerson({
        kind: 'enemy', hostile: true, isBoss: true, suit: 'monger', name: '', hp: 850, speed: 3.4, fireRate: 1.5,
        pos: V3(W.hq.plazaPos.x + 10, Y, W.hq.plazaPos.z - 16), rotY: 2.6, radius: 2.4
      });
      G.boss = boss; G.bossPhase = 1; G.stage = 0;
      boss.shootCd = 3.5; boss.salvoCd = 5; boss.slamCd = 3;
      $('bossBar').classList.remove('hidden');
      updateHUDText(true);
      const bp = boss.group.position.clone();
      const pp = player.group.position.clone();
      setObjective('THE IRON MONGER', 'Obadiah Stane is here — in a giant suit built from your Mark I.', 'Watch the intro', bp, 'IRON MONGER');
      setTimeout(() => { explosionFX(bp.clone().add(V3(0, 1, 0)), true); sound.explosion(true); addShake(0.9); }, 900);
      playCinematic([
        { dur: 4.6, from: V3(bp.x + 14, Y + 3, bp.z + 16), to: V3(bp.x + 6, Y + 2.2, bp.z + 9), lookFrom: bp.clone().add(V3(0, 1.8, 0)), lookTo: pp.clone().add(V3(0, 1.4, 0)), shake: 0.2, lines: [
          { t: 0.6, speaker: 'OBADIAH STANE', text: 'Tony. You look… underpowered. This is the flagship of a new era, boy. Built from your cave scrap.' },
          { t: 2.8, speaker: 'TONY STARK', text: 'You never could build a heart on your own, Obadiah. Let’s see how long yours lasts.' }
        ]},
        { dur: 3.2, from: relCam(pp, 6, 2.4, camDegFromYaw(pp, bp)), to: relCam(pp, 3.4, 1.8, camDegFromYaw(pp, bp) + 130), lookFrom: pp.clone().add(V3(0, 1.4, 0)), lookTo: bp.clone().add(V3(0, 1.6, 0)), lines: [
          { t: 0.5, speaker: 'J.A.R.V.I.S.', text: 'Sir — reactor output at half capacity with the older unit. Use flight and altitude. He has the same flaw you found.' }
        ]}
      ], () => {
        G.stage = 1;
        setObjective('THE IRON MONGER', 'Damage the Iron Monger. Repulsors (LMB), missiles (Q lock + RMB), melee (F), chest pulse (V).', 'Bring him below ⅔ armor', bp.clone(), 'IRON MONGER');
      });
    }
  }
];
function camDegFromYaw(fromPos, toPos) {
  return Math.atan2(toPos.x - fromPos.x, toPos.z - fromPos.z) * 180 / Math.PI;
}

/* =============== MISSION UPDATES / HOOKS =============== */
function onEntityKilled(e, opts) {
  if (e.isBoss && G.missionIdx === 11 && !G.counters.won) {
    // killed before the reactor overload could finish him — still end at the reactor
    setTimeout(() => overloadWin(), 600);
  }
}
function missionPropDestroyed(b) {
  if (G.missionIdx === 4 && b.userData.explosive) {
    const wp = b.getWorldPosition(new THREE.Vector3());
    if (wp.y < 0 && wp.distanceTo(CAVE_CENTER) < 50) {
      G.counters.stock = (G.counters.stock || 0) + 1;
      if (G.counters.stock >= 2) toast('🔥 Stockpile ignited! (' + G.counters.stock + ')');
    }
  }
  if (G.missionIdx === 9 && b.userData.isJericho) toast('Jericho stock destroyed!');
}
function onPlayerDeath(fromPos) {
  if (G.missionIdx === 0) { G.health = 30; captureTony(); return; }
  if (G.dead) return;
  G.dead = true;
  player.group.rotation.x = -Math.PI / 2 + 0.1;
  sound.fail(); sound.setThruster(0); sound.setFlame(false);
  $('damageVignette').style.opacity = 0.85;
  G.bigMapOpen = false; $('bigMap').classList.add('hidden');
  if (G.dialogue) { G.dialogue = null; $('dialogue').classList.add('hidden'); }
  unlockPointer();
  $('gameOverTitle').textContent = G.mode === 'suit' ? SUITS[G.suitId].name + ' DOWN' : 'TONY IS DOWN';
  $('gameOverText').textContent = 'Suit systems critical. JARVIS is restoring Tony to the start of “' + (MISSIONS[G.missionIdx] ? MISSIONS[G.missionIdx].title : 'this mission') + '”.';
  $('gameOverPanel').classList.remove('hidden');
  updateClickToPlay();
}
function overloadWin() {
  if (G.counters.won) return;
  G.counters.won = true; G.stage = 99;
  const boss = G.boss;
  if (boss) { boss.alive = false; boss.deathT = 0; }
  G.counters.bossFall = { t: 0, from: boss ? boss.group.position.clone() : W.hq.reactorPos.clone() };
  $('bossBar').classList.add('hidden');
  sound.powerUp(); sound.alarm();
  centerMessage('REACTOR OVERLOAD!', 2.2);
  say('PEPPER POTTS', 'Tony — the reactor’s at critical. Get clear of the ring!', 4);
}
function endingSequence() {
  // mark campaign complete
  if (!save.completed.includes(11)) save.completed.push(11);
  save.maxUnlocked = Math.max(save.maxUnlocked, 11);
  save.current = 11; persist();
  quickFade(() => {
    clearEntities();
    $('bossBar').classList.add('hidden');
    W.hq.reactorCoreMat.emissiveIntensity = 0.5;
    W.hq.reactorRingMat.emissiveIntensity = 0.5;
    swapRig('human', null, 0x1c1e24);
    resetPlayerStats(null); applyModeUI();
    setPlayerPose(LIVING_CENTER.x - 9, INTERIOR_Y, LIVING_CENTER.z, Math.PI / 2, 'living');
    spawnPerson({ kind: 'npc', name: 'PEPPER POTTS', zone: 'living', pos: interiorPos(LIVING_CENTER, -2, 4), rotY: -2.6, humanOpts: { shirt: 0x3c3f4a, pants: 0x24262e, skin: 0xe8bfa0, hair: 0x7a3b26 } });
    spawnPerson({ kind: 'npc', name: 'RHODEY', zone: 'living', pos: interiorPos(LIVING_CENTER, -2, -3), rotY: -2.2, humanOpts: { shirt: 0x5a6148, pants: 0x4a4d3a, skin: 0x6e4a30, hair: 0x14100c, glasses: true } });
    W.living.redrawScreen('I AM\nIRON MAN', 'Tony Stark reveals his secret identity — live.', '#5a1408');
  }, 500).then(() => {
    const lp = player.group.position.clone();
    playCinematic([
      { dur: 4.4, from: interiorPos(LIVING_CENTER, 10, 4, 2.6), to: interiorPos(LIVING_CENTER, -5, 2.6, 2.0), lookFrom: interiorPos(LIVING_CENTER, -16, 0, 2.4), lookTo: lp.clone().add(V3(0, 1.4, 0)), lines: [
        { t: 0.5, speaker: 'REPORTER (ON SCREEN)', text: '“Mr. Stark, were you involved in the… incident at le— the sky over the city?”' }
      ]},
      { dur: 4.2, from: relCam(lp, 4.2, 1.9, 35), to: relCam(lp, 2.4, 1.7, 150), lookFrom: lp.clone().add(V3(0, 1.4, 0)), lookTo: lp.clone().add(V3(0, 1.5, 0)), lines: [
        { t: 0.6, speaker: 'TONY STARK', text: 'Yeah. I am…’ — the truth is, I am Iron Man.' }
      ]}
    ], () => {
      $('hud').classList.add('hidden');
      $('endingPanel').classList.remove('hidden');
      unlockPointer();
      sound.success();
    });
  });
}
function completeMission(textOverride = null) {
  if (G.counters.completedFired) return;
  G.counters.completedFired = true;
  const idx = G.missionIdx;
  const meta = MISSIONS[idx];
  if (meta && !save.completed.includes(idx)) save.completed.push(idx);
  if (idx >= 0 && idx < MISSIONS.length) {
    save.maxUnlocked = Math.max(save.maxUnlocked, idx + 1);
    save.current = Math.min(idx + 1, MISSIONS.length - 1);
  }
  persist();
  updateMenuSaveInfo();
  $('completeTitle').textContent = meta ? meta.title : 'Mission Complete';
  $('completeText').textContent = textOverride || (meta ? meta.completeText : '');
  G.completePendingNext = idx + 1;
  G.bigMapOpen = false; $('bigMap').classList.add('hidden');
  if (G.dialogue) { G.dialogue = null; $('dialogue').classList.add('hidden'); }
  unlockPointer();
  sound.success();
  setTimeout(() => {
    if (G.cinematic) endCinematic();
    $('hud').classList.add('hidden');
    $('minimapWrap').classList.add('hidden');
    $('completePanel').classList.remove('hidden');
    updateClickToPlay();
  }, G.cinematic ? 50 : 600);
}

function updateMission(dt) {
  if (!G.playing) return;
  const idx = G.missionIdx;
  const pp = player.group.position;
  if (idx === 0) {
    // convoy roll-in animation
    if (G.counters.convoyBases && G.counters.convoyT < 1) {
      G.counters.convoyT = Math.min(1, G.counters.convoyT + dt / 6.5);
      const t = G.counters.convoyT, e = 1 - Math.pow(1 - t, 2);
      for (const b of G.counters.convoyBases) {
        const z = b.z + 20 * (1 - e);
        b.v.position.set(b.x, heightAt(b.x, z) + Math.abs(Math.sin(G.time * 7 + b.z)) * 0.03 * (t < 1 ? 1 : 0), z);
      }
    }
    if (G.stage === 1 && !G.counters.launcherAdded) {
      G.counters.launcherAdded = true;
      addInteract({
        pos: V3(-26, heightAt(-26, 252), 252), radius: 6.5, label: 'Inspect the Jericho launcher',
        action: () => {
          G.stage = 2;
          const mesh = buildMissile(); mesh.scale.setScalar(1.9);
          const from = V3(-24.5, heightAt(-26, 252) + 4.2, 250);
          mesh.position.copy(from); scene.add(mesh);
          G.demoMissile = { mesh, from, to: W.convoy.demoTargetPos.clone(), t: 0 };
          sound.rocketLaunch();
          setObjective('THE DEMONSTRATION', 'Live-fire: the Jericho away!', 'Watch the demo');
          toast('🚀 Jericho live-fire!');
        }
      });
    }
    if (G.stage === 2 && G.demoMissile) {
      const d = G.demoMissile; d.t += dt / 2.1;
      const k = clamp(d.t, 0, 1);
      d.mesh.position.lerpVectors(d.from, d.to, k);
      d.mesh.position.y += Math.sin(k * Math.PI) * 7;
      d.mesh.lookAt(d.to.x, d.to.y + Math.sin((1 - k) * Math.PI) * 2, d.to.z);
      if (Math.random() < 0.7) spawnBurst(d.mesh.position.clone(), { count: 2, color: 0xffc98a, color2: 0x9a8a70, speed: 0.8, life: 0.5, size: 0.4, gravity: 1 });
      if (d.t >= 1) {
        explosionFX(d.to.clone(), true); sound.explosion(true); addShake(0.5);
        scene.remove(d.mesh); G.demoMissile = null;
        G.stage = 3; G.counters.ambushTimer = 70;
        setObjective('AMBUSH!', 'Attack! Ten Rings fighters are hitting the convoy. Fight them off — or run for the Humvee.', 'LMB pistol · reach the west Humvee to escape', V3(-2.5, heightAt(-2.5, 262), 262), 'HUMVEE');
        const spots = [[-22, 236], [18, 240], [-16, 276], [22, 272], [-28, 258], [14, 258]];
        for (const [x, z] of spots) spawnTerrorist(x, z, 'surface', { hp: 40 });
        addInteract({
          pos: V3(-2.5, heightAt(-2.5, 262), 262), radius: 5.5, label: 'Get to the Humvee',
          cond: () => G.stage === 3,
          action: () => captureTony()
        });
        say('RHODEY', 'AMBUSH! Tony — get down! Get to the vehicles!', 3.5);
      }
    }
    if (G.stage === 3) {
      G.counters.ambushTimer -= dt;
      if (G.counters.ambushTimer <= 0) captureTony();
      else if (aliveEntities('enemy').length === 0 && !G.cinematic) captureTony();
    }
  }
  else if (idx === 4) {
    if (G.stage === 1 && aliveEntities('enemy').length === 0 && !G.cinematic) {
      G.stage = 2;
      setObjective('ESCAPE THE CAVE', 'The cave is clear — for a second. Find Yinsen in the east corridor.', 'Head east', interiorPos(CAVE_CENTER, 31, 1), 'YINSEN');
    }
    if (G.stage === 3) {
      const stock = G.counters.stock || 0;
      if (stock !== G.counters.lastStock) {
        G.counters.lastStock = stock;
        const left = aliveEntities('enemy').length;
        setObjectiveText(stock >= 2 ? 'Stockpile burning! Finish the last fighters.' : 'Destroy the weapons stockpile — shoot the red barrels (' + stock + '/2). Fighters left: ' + left + '.', 'Flamethrower the barrels');
      }
      if (stock >= 2 && aliveEntities('enemy').length === 0) {
        G.stage = 4;
        setObjective('ESCAPE THE CAVE', 'The stockpile is burning. Get out the east tunnel — now!', 'Run east, out of the cave', interiorPos(CAVE_CENTER, 36, 0), 'EXIT');
      }
    }
    if (G.stage === 4 && G.zone === 'cave' && pp.x > CAVE_CENTER.x + 33) launchEscapeSequence();
  }
  else if (idx === 5) {
    if (G.stage === 2 && G.zone === 'living' && !G.counters.pressHinted) {
      G.counters.pressHinted = true;
      setObjective('RETURN HOME', 'The press statement is ready. Stand before the big screen.', 'Press E at the screen', interiorPos(LIVING_CENTER, -11, 0), 'PRESS SCREEN');
    }
  }
  else if (idx === 6) {
    if (G.stage === 0 && G.zone === 'workshop') {
      G.stage = 1;
      setObjective('BUILD THE MARK II', 'Study the flight-stabilizer hologram above the platform.', 'Press E at the platform', interiorPos(WORKSHOP_CENTER, 0, 5.2), 'HOLOGRAM');
    }
  }
  else if (idx === 7) {
    if (G.stage >= 1 && G.stage <= 2) {
      for (const ring of W.rings) {
        if (ring.userData.passed) continue;
        if (pp.distanceTo(ring.position) < 5.6) {
          ring.userData.passed = true;
          ring.material.emissive.set(0x4ade80);
          G.counters.rings++;
          sound.success();
          toast('Ring ' + G.counters.rings + '/6 ✓');
          spawnBurst(ring.position.clone(), { count: 22, color: 0x4ade80, color2: 0xbfefff, speed: 5, life: 0.6, size: 0.28, gravity: 0 });
          const next = W.rings.find(r => !r.userData.passed);
          if (next) setObjective('FIRST FLIGHT', 'Fly through the rings. ' + G.counters.rings + '/6 complete.', 'SPACE up · WASD steer · SHIFT boost', next.position.clone(), 'RING ' + (G.counters.rings + 1) + '/6');
          break;
        }
      }
      if (G.counters.rings >= 6 && G.stage === 1) {
        G.stage = 2;
        setObjective('FIRST FLIGHT', 'All rings clear! Now the real test — climb above the mansion into the stratosphere.', 'Climb: hold SPACE + SHIFT', V3(W.mansionCenter.x, W.mansionPad.y + 235, W.mansionCenter.z), 'STRATOSPHERE');
        say('J.A.R.V.I.S.', 'Sir — one does hope you are not about to chase an altitude record. Again.', 4);
      }
      if (G.stage === 2) {
        const alt = pp.y - groundAt(pp.x, pp.z);
        if (alt > 185) {
          G.stage = 3;
          G.icing = true;
          $('icingOverlay').classList.remove('hidden');
          sound.alarm(); addShake(0.7);
          playCinematic([
            { dur: 4.8, from: { follow: player, offset: V3(7, 3, 7) }, to: { follow: player, offset: V3(-6, 1.5, 6) }, lookFrom: { follow: player, offset: V3(0, 1.5, 0) }, lookTo: { follow: player, offset: V3(0, 0.5, 0) }, lines: [
              { t: 0.4, speaker: 'J.A.R.V.I.S.', text: 'WARNING. Ice accretion on all surfaces. Repulsor output failing!' },
              { t: 2.2, speaker: 'TONY STARK', text: 'I can’t feel the controls— the suit is a frozen brick. Come on, come on— THRUSTERS!' }
            ]}
          ], () => {
            $('icingOverlay').classList.add('hidden');
            G.icing = false;
            G.energy = Math.max(G.energy, 45);
            G.vel.y = -5;
            G.stage = 4;
            setObjective('FIRST FLIGHT', 'Engines sputtering back! Ride it down and land on the mansion pad.', 'Descend gently · land on the pad', W.mansionPad.clone(), 'LANDING PAD');
          });
        }
      }
    }
    if (G.stage === 4 && G.grounded && dist2d(pp, W.mansionPad) < 24 && !G.cinematic) {
      completeMission();
    }
  }
  else if (idx === 8) {
    if (G.stage === 0 && G.zone === 'workshop') {
      G.stage = 1;
      setObjective('THE MARK III', 'Cast the gold-titanium plates at the platform.', 'Hold E at the platform', interiorPos(WORKSHOP_CENTER, 0, 5.2), 'PLATFORM');
    }
    if (G.stage === 4 && !G.counters.testSpawned && dist2d(pp, W.rangePos) < 50) {
      G.counters.testSpawned = true; G.stage = 5;
      spawnTank(V3(W.rangePos.x - 20, 0, W.rangePos.z - 12), 0.9, 'surface', 170);
      spawnDrone(V3(W.rangePos.x, W.rangePos.y + 18, W.rangePos.z - 10));
      spawnDrone(V3(W.rangePos.x + 12, W.rangePos.y + 22, W.rangePos.z + 8));
      spawnTerrorist(W.rangePos.x - 8, W.rangePos.z + 6, 'surface');
      spawnTerrorist(W.rangePos.x + 10, W.rangePos.z - 14, 'surface');
      spawnTerrorist(W.rangePos.x + 2, W.rangePos.z + 16, 'surface');
      setObjective('THE MARK III', 'Weapons test: destroy every target. Q to lock, RMB for missiles.', 'Targets: 6 remaining');
      toast('🎯 Weapons test — clear the range!');
    }
    if (G.stage === 5) {
      const left = aliveEntities('enemy').length;
      if (left !== G.counters.lastLeft) {
        G.counters.lastLeft = left;
        setObjectiveText('Weapons test: targets remaining: ' + left + '.', 'Q lock · RMB missile · V chest pulse');
      }
      if (left === 0) completeMission('Test passed with style. Red, gold, and suddenly very lethal. Time to use it where it matters…');
    }
  }
  else if (idx === 9) {
    const vc = W.village.center;
    if (G.stage === 0 && dist2d(pp, vc) < 58) {
      G.stage = 1;
      if (G.counters.tank) G.counters.tank.hostile = true;
      const ringSpots = [[-268, 78], [-312, 84], [-278, 40], [-304, 32], [-262, 96], [-320, 66], [-288, 18]];
      for (const [x, z] of ringSpots) spawnTerrorist(x, z, 'surface', { hp: 55 });
      setObjective('GULMIRA', 'The village is under attack! Destroy the tank, the Jericho stockpile and the fighters. Protect the civilians.', 'LMB repulsors · Q lock + RMB missile');
      say('VILLAGER', 'Iron Man! Please — they’re rounding everyone up by the well!', 4);
    }
    if (G.stage === 1) {
      const tankAlive = G.counters.tank && G.counters.tank.alive;
      const jerLeft = destructibles.filter(b => b.userData.isJericho && !b.userData.dead).length;
      const foes = entities.filter(e => e.alive && e.hostile && e.kind === 'enemy' && !e.vehicle).length;
      const key = (tankAlive ? 'T' : '-') + jerLeft + '/' + foes;
      if (key !== G.counters.lastKey) {
        G.counters.lastKey = key;
        const parts = [];
        if (tankAlive) parts.push('destroy the TANK');
        if (jerLeft > 0) parts.push('burn the Jericho stock (' + jerLeft + ' left)');
        if (foes > 0) parts.push('clear the fighters (' + foes + ' left)');
        setObjectiveText('Gulmira: ' + parts.join(' · ') + '.', 'Civilians will scatter — keep them out of it');
      }
      if (!tankAlive && jerLeft === 0 && foes === 0) {
        G.stage = 3;
        const elder = G.counters.elder;
        setObjective('GULMIRA', 'The village is safe. Speak with the elder by the well.', 'Talk to the elder (E)', elder ? elder.group.position.clone() : vc.clone(), 'VILLAGE ELDER');
        say('VILLAGE ELDER', 'The iron man! Heaven sent…', 3.5);
      }
    }
    if (G.stage === 4 && G.grounded && dist2d(pp, W.mansionPad) < 22) completeMission();
  }
  else if (idx === 10) {
    if (G.stage === 2 && G.zone === 'surface' && dist2d(pp, W.hq.entrancePos) < 55 && !G.counters.hqHinted) {
      G.counters.hqHinted = true;
      setObjective('FOLLOW THE MONEY', 'Almost there. Pull the shipping records at the HQ plaza terminal.', 'Press E at the plaza (east side)', V3(W.hq.entrancePos.x + 7, W.hq.Y, W.hq.entrancePos.z + 7), 'HQ TERMINAL');
    }
  }
  else if (idx === 11) {
    updateBoss(dt);
  }
  // cave launch animation (mission 4)
  if (G.launch) {
    const L = G.launch; L.t += dt / L.dur;
    const k = clamp(L.t, 0, 1);
    const e = k * k * (3 - 2 * k);
    player.group.position.lerpVectors(L.start, L.end, e);
    player.group.position.y += Math.sin(k * Math.PI) * 42;
    player.group.rotation.set(Math.sin(k * 9) * 0.2, Math.PI * 0.8 + k * 2.2, Math.sin(k * 7) * 0.3);
    G._mark1Burst = 0.3;
    if (Math.random() < 0.75) spawnBurst(player.group.position.clone().add(V3(0, -0.4, 0)), { count: 3, color: 0xffd27a, color2: 0xff5a1e, speed: 2, life: 0.5, size: 0.42, gravity: 2 });
    // keep G.vel synced so physics doesn't fight the arc
    G.vel.set(0, 0, 0);
  }
}
function updateBoss(dt) {
  const boss = G.boss;
  if (!boss) return;
  // reactor-overload fall cinematic animation
  if (G.stage === 99 && G.counters.bossFall) {
    const F = G.counters.bossFall; F.t += dt / 3.2;
    const k = clamp(F.t, 0, 1), e = k * k * (3 - 2 * k);
    const rp = W.hq.reactorPos.clone(); rp.y += 8;
    boss.group.position.lerpVectors(F.from, rp, e);
    boss.group.position.y -= e * e * 5;
    boss.group.rotation.x = -0.5 * e; boss.group.rotation.z += dt * 1.4 * (1 - k);
    if (Math.random() < 0.6) spawnBurst(boss.group.position.clone().add(V3(0, 1.5, 0)), { count: 3, color: 0xffd27a, color2: 0x6fd8ff, speed: 2, life: 0.5, size: 0.35, gravity: 1 });
    W.hq.reactorLight.intensity = 220 + k * 900;
    if (k >= 1 && !G.counters.bossBoom) {
      G.counters.bossBoom = true;
      const bp = W.hq.reactorPos.clone(); bp.y += 6;
      explosionFX(bp, true); sound.explosion(true); addShake(1.2);
      boss.group.visible = false;
      const ppc = player.group.position.clone();
      playCinematic([
        { dur: 4.6, from: V3(W.hq.plazaPos.x + 30, W.hq.Y + 9, W.hq.plazaPos.z - 10), to: V3(W.hq.reactorPos.x + 12, W.hq.Y + 12, W.hq.reactorPos.z + 16), lookFrom: W.hq.reactorPos.clone().add(V3(0, 5, 0)), lookTo: W.hq.reactorPos.clone().add(V3(0, 4, 0)), shake: 0.5, lines: [
          { t: 0.5, speaker: 'PEPPER POTTS', text: 'Tony — the reactor just went supernova. Tell me you’re clear of that ring—' },
          { t: 2.6, speaker: 'TONY STARK', text: 'I’m clear, Pep. He never did fix the icing problem. Or the losing problem.' }
        ]}
      ], () => endingSequence());
    }
    return;
  }
  if (!boss.alive || G.stage < 1 || G.cinematic) return;
  const bp = boss.group.position;
  const pc = player.group.position;
  const frac = boss.hp / boss.maxHp;
  // old reactor drains faster in flight
  if (G.counters.oldReactor && !G.grounded) G.energy = Math.max(0, G.energy - 1.6 * dt);
  // hover override during the lure phase
  if (G.bossPhase === 2) {
    const t = G.time * 0.45 + boss.phase;
    const desired = V3(pc.x + Math.cos(t) * 9, pc.y + 5.5, pc.z + Math.sin(t) * 9);
    bp.lerp(desired, clamp(dt * 1.5, 0, 1));
    boss.group.rotation.y += angleDiff(boss.group.rotation.y, Math.atan2(pc.x - bp.x, pc.z - bp.z)) * clamp(dt * 3, 0, 1);
    if (boss.rig.parts && boss.rig.parts.shoulderL) {
      boss.rig.parts.shoulderL.rotation.set(0.7, 0, 0.7);
      boss.rig.parts.shoulderR.rotation.set(0.7, 0, -0.7);
      boss.rig.parts.hipL.rotation.set(-0.15, 0, 0.08);
      boss.rig.parts.hipR.rotation.set(-0.15, 0, -0.08);
    }
    if (Math.random() < 0.35) spawnBurst(bp.clone().add(V3(0, 0.3, 0)), { count: 2, color: 0x9fe4ff, color2: 0xffffff, speed: 1.2, life: 0.3, size: 0.25, gravity: 1 });
  } else if (G.bossPhase === 3) {
    boss.group.rotation.y += angleDiff(boss.group.rotation.y, Math.atan2(pc.x - bp.x, pc.z - bp.z)) * clamp(dt * 3, 0, 1);
  }
  // slam attack
  boss.slamCd = (boss.slamCd || 3) - dt;
  const centerD = entityCenter(boss).distanceTo(playerCenter());
  if (centerD < 5 && boss.slamCd <= 0 && G.bossPhase !== 2) {
    boss.slamCd = 2.4;
    const gp = bp.clone(); gp.y += 0.5;
    explosionFX(gp, false); sound.explosion(false); sound.melee(); addShake(0.8);
    damagePlayer(20, bp);
    const away = pc.clone().sub(bp); away.y = 0; away.normalize();
    G.vel.addScaledVector(away, 9); G.vel.y = Math.max(G.vel.y, 6);
  }
  // rocket salvo
  boss.salvoCd = (boss.salvoCd || 5) - dt;
  if (boss.salvoCd <= 0 && dist2d(bp, pc) < 95) {
    boss.salvoCd = G.bossPhase === 3 ? 3.2 : 4.6;
    sound.missile();
    for (let i = 0; i < 3; i++) {
      const from = entityCenter(boss).add(V3(rand(-1, 1), rand(0.5, 1.5), rand(-1, 1)));
      const aim = playerCenter().add(V3(rand(-3, 3), rand(-1, 1), rand(-3, 3)));
      spawnTracer(from, aim.sub(from).normalize(), 52, false, 26);
    }
    spawnBurst(entityCenter(boss), { count: 12, color: 0xffc98a, color2: 0xff8a3a, speed: 3, life: 0.4, size: 0.35 });
  }
  // phase transitions
  if (G.bossPhase === 1 && frac <= 0.66) {
    G.bossPhase = 2; G.stage = 2; G.counters.ice = 0;
    boss.flying = true;
    const top = V3(W.hq.plazaPos.x, W.hq.Y + 238, W.hq.plazaPos.z);
    setObjective('THE IRON MONGER', 'Armor cracked! Lure him into the stratosphere — his stolen design never fixed the icing flaw.', 'Climb high (SPACE+SHIFT) and stay up there', top, 'STRATOSPHERE');
    say('J.A.R.V.I.S.', 'Sir — draw him upward. His suit will freeze where yours did not.', 4.5);
    sound.alarm();
  } else if (G.bossPhase === 2) {
    const alt = pc.y - groundAt(pc.x, pc.z);
    if (alt > 192) G.counters.ice = (G.counters.ice || 0) + dt;
    else G.counters.ice = Math.max(0, (G.counters.ice || 0) - dt * 0.5);
    if (G.counters.ice > 2.2) {
      G.bossPhase = 25; G.stage = 25;
      boss.flying = false; G.counters.fallY = bp.y;
      damageEntity(boss, 130, entityCenter(boss), { fromPlayer: true });
      say('OBADIAH STANE', 'No— no! My systems— Tony, what did you do to the a—', 4);
      sound.alarm();
    }
  } else if (G.bossPhase === 25) {
    if (G.counters.fallY === undefined) G.counters.fallY = bp.y;
    G.counters.fallY -= 36 * dt;
    bp.y = G.counters.fallY;
    boss.group.rotation.x += dt * 1.6;
    if (Math.random() < 0.6) spawnBurst(bp.clone().add(V3(0, 2, 0)), { count: 2, color: 0xdff6ff, color2: 0xffffff, speed: 1, life: 0.5, size: 0.3, gravity: -2 });
    const gy = groundAt(bp.x, bp.z);
    if (bp.y <= gy + 0.4) {
      bp.y = gy + 0.4;
      boss.group.rotation.x = 0.15;
      G.bossPhase = 3; G.stage = 3;
      explosionFX(bp.clone().add(V3(0, 1, 0)), true); sound.explosion(true); addShake(0.9);
      if (dist2d(pc, bp) < 13) damagePlayer(14, bp);
      setObjective('THE IRON MONGER', 'He’s frozen solid — finish this at the reactor! Pepper is standing by the console controls.', 'Interact with the reactor console (hold E)', W.hq.consolePos.clone(), 'REACTOR CONSOLE');
      addInteract({
        pos: W.hq.consolePos.clone(), radius: 5, label: 'OVERLOAD THE ARC REACTOR', hold: 3,
        cond: () => G.stage === 3 && G.bossPhase === 3,
        action: () => overloadWin()
      });
    }
  } else if (G.bossPhase === 3) {
    // don't let raw DPS skip the reactor finale
    const floorHp = boss.maxHp * 0.3;
    if (boss.hp < floorHp && boss.alive) {
      boss.hp = floorHp;
      if (!G.counters.floorToast) {
        G.counters.floorToast = true;
        toast('Cracked, but still standing! Finish it at the reactor console!');
      }
    }
  }
}

/* =============== STARTING MISSIONS / FREE ROAM =============== */
function startMission(idx) {
  // tear down transient state
  for (const p of projectiles) scene.remove(p.mesh);
  projectiles.length = 0;
  for (const m of lockMissiles) scene.remove(m.mesh);
  lockMissiles.length = 0;
  clearEntities();
  clearInteracts();
  if (G.cinematic) { G.cinematic = null; document.body.classList.remove('cinematic'); hideSubtitle(); $('skipCine').classList.add('hidden'); }
  if (G.dialogue) { G.dialogue = null; $('dialogue').classList.add('hidden'); }
  G.crafting = false; $('craftModal').classList.add('hidden');
  G.bigMapOpen = false; $('bigMap').classList.add('hidden');
  for (const id of ['completePanel', 'gameOverPanel', 'endingPanel', 'pauseMenu', 'missionSelect', 'settingsPanel', 'controlsPanel', 'mainMenu']) $(id).classList.add('hidden');
  resetDestructibles();
  G.missionIdx = idx; G.stage = 0; G.counters = {};
  G.dead = false; G.paused = false; G.inMenu = false; G.playing = true; G.freeRoam = idx === 12;
  G.icing = false; $('icingOverlay').classList.add('hidden');
  G.slowWalk = false; G.bossPhase = 1; G.boss = null; G.launch = null; G.demoMissile = null;
  G.rigMeleeSwing = 0; G.holdProgress = 0;
  for (const k in keys) keys[k] = false;
  mouseDown[0] = mouseDown[1] = mouseDown[2] = false;
  $('damageVignette').style.opacity = 0;
  $('hud').classList.remove('hidden');
  $('minimapWrap').classList.remove('hidden');
  if (idx < MISSIONS.length) { save.current = idx; G.completePendingNext = idx; }
  else save.current = MISSIONS.length - 1;
  persist();
  // world prop defaults per progression
  if (W.workshop.stand2) W.workshop.stand2.suit.group.visible = idx >= 6;
  if (W.workshop.stand3) W.workshop.stand3.suit.group.visible = idx >= 8;
  if (W.cave.standSuit) W.cave.standSuit.group.visible = idx <= 3;
  if (W.cave.partsA) { W.cave.partsA.visible = true; W.cave.partsB.visible = true; W.cave.partsC.visible = true; }
  if (W.cave.reactorMat) W.cave.reactorMat.emissiveIntensity = idx >= 3 ? 2.8 : 0.05;
  if (W.cave.electroCoreMat) W.cave.electroCoreMat.emissiveIntensity = idx >= 2 ? 1.6 : 0.8;
  if (W.living.redrawScreen) W.living.redrawScreen('STARK INDUSTRIES', '“Effective immediately…”', '#0d2c47');
  if (idx === 12) freeRoamStart();
  else MISSIONS[idx].start();
  updateHUDText(true);
  updateClickToPlay();
}
function freeRoamStart() {
  swapRig('suit', 'mark3'); resetPlayerStats('mark3'); applyModeUI();
  const pad = W.mansionPad;
  setPlayerPose(pad.x, pad.y, pad.z, Math.PI, 'surface');
  addCommonDoors();
  // a little life: villagers + camp soldiers
  const vc = W.village.center;
  for (let i = 0; i < 5; i++) {
    const x = vc.x + rand(-16, 16), z = vc.z + rand(-12, 12);
    spawnPerson({ kind: 'npc', civilian: true, pos: V3(x, heightAt(x, z), z), rotY: rand(0, 6), wanderR: 10, speed: 1.3, humanOpts: { shirt: 0xb8a888, pants: 0x5c5548, skin: 0xc9976f } });
  }
  for (let i = 0; i < 3; i++) {
    const x = 130 + rand(-18, 18), z = 330 + rand(-14, 14);
    spawnPerson({ kind: 'npc', pos: V3(x, heightAt(x, z), z), rotY: rand(0, 6), wanderR: 8, humanOpts: SOLDIER_STYLE });
  }
  setObjective('FREE ROAM', 'Campaign complete. The Mark III is yours — explore Malibu, Gulmira, the cave, HQ…', 'M — tactical map · visit any unlocked place');
  centerMessage('FREE ROAM', 2.2);
}

/* =============== MENUS / SETTINGS / PAUSE =============== */
function updateMenuSaveInfo() {
  const info = $('menuSaveInfo');
  const has = save.completed.length > 0 || save.maxUnlocked > 0;
  $('btnContinue').disabled = !has;
  if (has) {
    const cur = MISSIONS[save.current];
    info.textContent = 'Saved: ' + save.completed.length + '/12 missions complete' + (cur ? ' · Continue → ' + cur.chapter + ' — ' + cur.title : '');
  } else info.textContent = 'No saved game yet. New Game starts Chapter 1.';
}
function buildMissionList() {
  const wrap = $('missionList'); wrap.innerHTML = '';
  MISSIONS.forEach((m, i) => {
    const done = save.completed.includes(i);
    const unlocked = i <= save.maxUnlocked;
    const b = document.createElement('button');
    b.className = 'mission-item' + (done ? ' done' : '');
    b.disabled = !unlocked;
    b.innerHTML = '<span class="num">' + (done ? '✓' : (i + 1)) + '</span><span><b>' + m.chapter + ' — ' + m.title + '</b><span>' + m.brief + '</span></span><span class="state">' + (done ? 'COMPLETED' : unlocked ? 'PLAY' : '🔒 LOCKED') + '</span>';
    b.addEventListener('click', () => { sound.init(); sound.open(); startMission(i); });
    wrap.appendChild(b);
  });
}
const CONTROL_ROWS = [
  ['Move', 'WASD'], ['Look / camera', 'Mouse (click game)'], ['Jump / take off', 'SPACE'], ['Descend', 'CTRL or C'],
  ['Boost', 'SHIFT'], ['Fire repulsor / pistol / flamethrower', 'Left Mouse'], ['Missile (needs lock)', 'Right Mouse'],
  ['Target lock', 'Q'], ['Melee / power strike', 'F'], ['Chest pulse', 'V'],
  ['Interact / advance dialogue', 'E'], ['Tactical map', 'M'], ['Pause', 'ESC'],
  ['Camera (no mouse)', 'Arrow keys']
];
function fillControls() {
  const g = $('controlsGrid'); g.innerHTML = '';
  for (const [a, b] of CONTROL_ROWS) {
    const d = document.createElement('div');
    d.innerHTML = '<span>' + a + '</span><span class="ck">' + b + '</span>';
    g.appendChild(d);
  }
}
let settingsReturn = 'menu';
function fillSettingsUI() {
  $('setQuality').value = SET.quality;
  $('setBloom').checked = SET.bloom;
  $('setVolume').value = Math.round(SET.volume * 100);
  $('setSens').value = Math.round(SET.sens * 100);
  $('setInvert').checked = SET.invert;
  $('setSubs').checked = SET.subs;
  $('setShake').checked = SET.shake;
}
function applySettings() {
  sound.setVolume(SET.volume);
  const dpr = window.devicePixelRatio || 1;
  if (SET.quality === 'low') { renderer.setPixelRatio(1); bloom.enabled = false; setShadowSize(1024); }
  else if (SET.quality === 'medium') { renderer.setPixelRatio(Math.min(dpr, 1.75)); bloom.enabled = SET.bloom; setShadowSize(2048); }
  else { renderer.setPixelRatio(Math.min(dpr, 2)); bloom.enabled = SET.bloom; setShadowSize(2048); }
  onResize();
}
function setShadowSize(sz) {
  if (sun.shadow.mapSize.x !== sz) {
    sun.shadow.mapSize.set(sz, sz);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
}
function openPause() {
  if (G.paused || G.inMenu || !G.playing || G.dead) return;
  G.paused = true;
  unlockPointer();
  const meta = MISSIONS[G.missionIdx];
  $('pauseMissionName').textContent = G.freeRoam ? 'FREE ROAM' : (meta ? meta.chapter + ' — ' + meta.title : '');
  $('pauseMenu').classList.remove('hidden');
  sound.setThruster(0); sound.setFlame(false);
  updateClickToPlay();
}
function closePause() {
  G.paused = false;
  $('pauseMenu').classList.add('hidden');
  updateClickToPlay();
  if (G.playing) lockPointer();
}
function toMenu() {
  G.inMenu = true; G.playing = false; G.paused = false;
  G.cinematic = null; G.dialogue = null; G.crafting = false;
  document.body.classList.remove('cinematic'); hideSubtitle();
  G.bigMapOpen = false; $('bigMap').classList.add('hidden');
  clearEntities(); clearInteracts();
  for (const id of ['pauseMenu', 'completePanel', 'gameOverPanel', 'endingPanel', 'missionSelect', 'settingsPanel', 'controlsPanel', 'dialogue']) $(id).classList.add('hidden');
  $('hud').classList.add('hidden');
  $('minimapWrap').classList.add('hidden');
  $('helmetFrame').classList.add('hidden');
  unlockPointer();
  // hero backdrop: Mark III on the mansion pad
  swapRig('suit', 'mark3'); resetPlayerStats('mark3');
  const pad = W.mansionPad;
  setPlayerPose(pad.x, pad.y, pad.z, 2.6, 'surface');
  G.yaw = 2.6;
  $('mainMenu').classList.remove('hidden');
  updateMenuSaveInfo(); buildMissionList();
  updateClickToPlay();
}
function wireUI() {
  document.addEventListener('click', () => sound.init(), { once: true });
  $('btnNew').addEventListener('click', () => {
    sound.init(); sound.open();
    save.completed = []; save.current = 0; save.maxUnlocked = 0; persist();
    buildMissionList(); updateMenuSaveInfo();
    startMission(0);
  });
  $('btnContinue').addEventListener('click', () => { sound.init(); sound.open(); startMission(save.current || 0); });
  $('btnMissions').addEventListener('click', () => { sound.click(); buildMissionList(); $('missionSelect').classList.remove('hidden'); });
  $('btnControls').addEventListener('click', () => { sound.click(); $('controlsPanel').classList.remove('hidden'); });
  $('btnSettings').addEventListener('click', () => { sound.click(); settingsReturn = 'menu'; fillSettingsUI(); $('settingsPanel').classList.remove('hidden'); });
  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => {
      sound.click();
      $(btn.dataset.close).classList.add('hidden');
      if (btn.dataset.close === 'settingsPanel' && settingsReturn === 'pause' && G.paused) $('pauseMenu').classList.remove('hidden');
      updateClickToPlay();
    });
  });
  $('btnSaveSettings').addEventListener('click', () => {
    SET.quality = $('setQuality').value;
    SET.bloom = $('setBloom').checked;
    SET.volume = $('setVolume').value / 100;
    SET.sens = $('setSens').value / 100;
    SET.invert = $('setInvert').checked;
    SET.subs = $('setSubs').checked;
    SET.shake = $('setShake').checked;
    persist(); applySettings();
    $('settingsPanel').classList.add('hidden');
    if (settingsReturn === 'pause' && G.paused) $('pauseMenu').classList.remove('hidden');
    toast('Settings saved');
    sound.open();
    updateClickToPlay();
  });
  $('btnWipeSave').addEventListener('click', () => {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* noop */ }
    save.completed = []; save.current = 0; save.maxUnlocked = 0;
    Object.assign(SET, defaultSettings); persist(); applySettings();
    buildMissionList(); updateMenuSaveInfo(); fillSettingsUI();
    $('menuSaveInfo').textContent = 'Save data deleted.';
  });
  $('btnResume').addEventListener('click', () => { sound.click(); closePause(); });
  $('btnRestartMission').addEventListener('click', () => { sound.click(); startMission(G.missionIdx); });
  $('btnPauseSettings').addEventListener('click', () => { sound.click(); settingsReturn = 'pause'; fillSettingsUI(); $('pauseMenu').classList.add('hidden'); $('settingsPanel').classList.remove('hidden'); });
  $('btnQuitMenu').addEventListener('click', () => { sound.click(); persist(); toMenu(); });
  $('btnNextMission').addEventListener('click', () => { sound.init(); sound.open(); startMission(G.completePendingNext || 0); });
  $('btnRetryMission').addEventListener('click', () => { sound.open(); startMission(G.missionIdx); });
  $('btnFreeRoam').addEventListener('click', () => { sound.open(); startMission(12); });
  $('btnEndingMenu').addEventListener('click', () => { sound.click(); toMenu(); });
}

/* =============== AMBIENT WORLD ANIMATION =============== */
function animateAmbient(dt) {
  const t = G.time;
  if (W.cave.forgeLight) W.cave.forgeLight.intensity = 70 + Math.sin(t * 11) * 9 + Math.sin(t * 23) * 6;
  if (W.cave.forgeGlowMat) W.cave.forgeGlowMat.emissiveIntensity = 2.1 + Math.sin(t * 9) * 0.35;
  if (W.cave.benchLight) W.cave.benchLight.intensity = 55 + Math.sin(t * 3.1) * 4;
  if (W.living.fireLight) W.living.fireLight.intensity = 45 + Math.sin(t * 9.3) * 8;
  if (W.living.fireMat) W.living.fireMat.emissiveIntensity = 2.2 + Math.sin(t * 8.1) * 0.4;
  if (W.workshop.holo) {
    W.workshop.holo.rotation.y += dt * 0.55;
    W.workshop.holo.position.y = 0.7 + Math.sin(t * 0.9) * 0.12;
  }
  if (W.workshop.platRingMat) W.workshop.platRingMat.emissiveIntensity = 2.1 + Math.sin(t * 1.8) * 0.5;
  if (W.workshop.robotArms) {
    for (const arm of W.workshop.robotArms) {
      arm.shoulder.rotation.z = arm.sx * (0.5 + Math.sin(t * 0.7 + arm.sx * 2) * 0.09);
      arm.elbow.rotation.z = -arm.sx * (1.1 + Math.sin(t * 0.9 + arm.sx) * 0.14);
    }
  }
  if (W.cave.standSuit && W.cave.standSuit.group.visible) {
    W.cave.standSuit.group.rotation.y = Math.sin(t * 0.4) * 0.16;
  }
  if (!(G.missionIdx === 11 && G.stage === 99)) {
    if (W.hq.reactorCoreMat) W.hq.reactorCoreMat.emissiveIntensity = 2.5 + Math.sin(t * 2) * 0.35;
    if (W.hq.reactorRingMat) W.hq.reactorRingMat.emissiveIntensity = 2.7 + Math.sin(t * 2 + 1) * 0.4;
    if (W.hq.reactorLight && !(G.missionIdx === 11 && G.bossPhase >= 3)) W.hq.reactorLight.intensity = 210 + Math.sin(t * 2) * 25;
  }
  if (W.clouds) {
    for (const cl of W.clouds.children) {
      cl.position.x += dt * 2.2;
      if (cl.position.x > 760) cl.position.x = -760;
    }
  }
  if (W.campFlag) W.campFlag.rotation.y = Math.sin(t * 1.4) * 0.28;
  if (G.missionIdx === 7 && G.stage >= 1 && G.stage <= 2) {
    W.rings.forEach((r, i) => { if (!r.userData.passed) r.scale.setScalar(1 + Math.sin(t * 2.2 + i) * 0.045); });
  }
  if (G.flashLight && G.flashLight.intensity > 0) G.flashLight.intensity = Math.max(0, G.flashLight.intensity - dt * 1400);
  if (G.muzzleLight && G.muzzleLight.intensity > 0) G.muzzleLight.intensity = Math.max(0, G.muzzleLight.intensity - dt * 700);
}

/* =============== MAIN LOOP =============== */
const clock = new THREE.Clock();
let bigMapDrawTimer = 0;
function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);
  G.time += dt;
  animateAmbient(dt);
  if (G.inMenu) {
    updateSuitUp(dt);
    updateBursts(dt);
    updateCamera(dt);
    if (player.rig && player.rig.materials) {
      player.rig.materials.reactor.emissiveIntensity = 2.4 + Math.sin(G.time * 2) * 0.5;
    }
    render();
    return;
  }
  if (!G.paused) {
    if (!G.dead) {
      updatePlayer(dt);
      fireWeapon(dt);
    } else {
      sound.setThruster(0); sound.setFlame(false);
    }
    updateEntities(dt);
    updateMission(dt);
    updateProjectiles(dt);
    updateBursts(dt);
    updateSuitUp(dt);
    updateInteracts(dt);
    // gentle health regeneration (not while crawling wounded in M10)
    if (!G.dead && G.health > 0 && G.time - G.lastDamageT > 6 && !(G.missionIdx === 10 && G.stage >= 4)) {
      G.health = Math.min(G.maxHealth, G.health + (G.mode === 'suit' ? 2.4 : 1.4) * dt);
    }
    drawMinimap(dt);
    if (G.bigMapOpen) {
      bigMapDrawTimer -= dt;
      if (bigMapDrawTimer <= 0) { bigMapDrawTimer = 0.09; drawBigMap(); }
    }
    if (!G.cinematic) updateHUD(dt);
    else { $('waypointTag').classList.add('hidden'); }
    // shadow follow
    const pp = player.group.position;
    const sx = Math.round(pp.x / 20) * 20, sz = Math.round(pp.z / 20) * 20;
    sun.position.set(sx - 180, 260, sz - 140);
    sun.target.position.set(sx, 0, sz);
  }
  updateCamera(dt);
  render();
}
function render() {
  if (bloom.enabled) composer.render();
  else renderer.render(scene, camera);
}
function onResize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
}
window.addEventListener('resize', onResize);

/* =============== BOOT =============== */
buildBaseMap();
fillControls();
fillSettingsUI();
applySettings();
wireUI();
swapRig('suit', 'mark3');
resetPlayerStats('mark3');
{
  const pad = W.mansionPad;
  setPlayerPose(pad.x, pad.y, pad.z, 2.6, 'surface');
}
$('helmetFrame').classList.add('hidden');
updateMenuSaveInfo();
buildMissionList();
onResize();
G.booted = true;
tick();
requestAnimationFrame(() => requestAnimationFrame(() => {
  const l = $('loading');
  if (l) l.style.display = 'none';
}));
