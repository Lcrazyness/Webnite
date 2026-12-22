// The lobby backdrop: your character on a headland above the island, with your party beside you.
import * as THREE from 'three';
import { createIsland } from '../../shared/world/island/island.js';
import { itemOf, kitOf } from '../../shared/rules/profile.js';
import { store } from '../core/store.js';
import { Actor } from '../game/actor.js';
import { gearMaterial, shapeOf } from '../render/gear.js';
import { Trails } from '../render/trails.js';

/** Enough of a player for an Actor to draw. */
function stand(x, z, y, yaw) {
  return {
    position: { x, y, z }, velocity: { x: 0, y: 0, z: 0 }, yaw, lookYaw: yaw, pitch: 0, state: 'ground', floorNormal: { x: 0, y: 1, z: 0 }, crouched: false, aiming: false, climb: null, weapon: null, swing: 0,
    swimming: { diving: false }, grapple: { phase: 'idle', hook: null }, body: { floor: () => null }, inventory: null, emote: null, emoteTime: 0,
  };
}
const SPOTS = [[0, 0], [-1.35, -0.85], [1.35, -0.85], [2.55, -1.7]], LOOKS = ['juno', 'tobin', 'bartholomew'];

export class LobbyScene {
  look = 'island';

  constructor(app, view, water) {
    this.app = app;
    this.view = view; this.water = water;
    this.root = new THREE.Group(); app.stage.scene.add(this.root);
    const { terrain } = createIsland();
    // A grassy shoulder of Candle Cliff looking south over the island.
    this.at = { x: -118, z: 122 }; this.at.y = terrain.at(this.at.x, this.at.z) + 3;
    this.yaw = Math.atan2(-0.62, 0.78);
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), { x, y, z } = this.at;
    const base = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 3.4, 1.1, 40), new THREE.MeshToonMaterial({ color: '#2E6FC4' })), top = new THREE.Mesh(new THREE.CylinderGeometry(4.15, 4.3, 0.1, 40), new THREE.MeshToonMaterial({ color: '#2F74C8' })), rim = new THREE.Mesh(new THREE.TorusGeometry(4.25, 0.07, 8, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#C9F1FF' }));
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 1.2, 9, 24), new THREE.MeshToonMaterial({ color: '#1F4E90' })); stem.position.y = -5.6;
    disc.position.y = -0.65; top.position.y = -0.05; top.receiveShadow = disc.receiveShadow = true;
    base.add(disc, top, rim, stem); base.position.set(x - s * 0.7, y, z - c * 0.7);
    this.root.add(base);
    this.seats = SPOTS.map(([a, b], i) => {
      const p = stand(x + c * a + s * b, z - s * a + c * b, y, this.yaw + [0, 0.12, -0.12, -0.2][i]);
      const kit = i ? { who: LOOKS[i - 1] } : kitOf(store.profile.equipped), actor = new Actor(p, kit.who, i * 3, kit);
      this.root.add(actor.salvager.model);
      return actor;
    });
    this.camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 1100);
    this.extra = new THREE.Mesh(shapeOf('glider', 'tarp'), gearMaterial()); this.extra.visible = false; this.root.add(this.extra);
    this.trails = new Trails(); this.root.add(this.trails.mesh);
    this.turn = 0; this.time = 0; this.party = 1; this.focus = 0; this.shift = 0;
    this.dressed = store.profile.equipped;
    store.on((p) => { if (p.equipped !== this.dressed) { this.dressed = p.equipped; this.wear(kitOf(p.equipped)); } });
    this.kit = kitOf(store.profile.equipped);
  }

  /** Try something on. Buying and equipping are separate. */
  wear(kit) { this.kit = kit; this.seats[0].wear(kit.who, kit); this.extraShape = null; }

  /** Show one catalog item in the middle of the stage; null goes back to what you wear. */
  preview(id) {
    const item = id && itemOf(id), kit = kitOf(store.profile.equipped), me = this.seats[0].player;
    me.emote = null; me.weapon = null; this.showcase = null;
    if (!item) return this.wear(kit);
    if (item.type === 'outfit') return this.wear({ ...kit, who: item.who, style: item.style ?? null });
    if (item.type === 'back') return this.wear({ ...kit, back: item.shape });
    this.wear(kit);
    if (item.type === 'pick') { this.wear({ ...kit, pick: item.shape }); me.weapon = { item: null }; }
    if (item.type === 'wrap') { this.wear({ ...kit, wrap: item.color }); me.weapon = { item: { type: 'ar' }, reloaded: 1, hot: 0 }; }
    if (item.type === 'emote') { me.emote = item.move; this.emoteFrom = this.time; }
    if (item.type === 'glider') this.showcase = item.shape;
    if (item.type === 'contrail') this.showTrail = item.colors; else this.showTrail = null;
  }

  spin(dx) { this.turn += dx * 0.008; }
  /** @param {'lobby' | 'locker' | 'shop' | 'hide'} place Where the camera stands. */
  frame(place) { this.place = place; if (place === 'lobby') { this.turn = 0; this.preview(null); } }
  start() { this.root.visible = true; this.seats[0].player.emote = null; }
  leave() { this.root.visible = false; }
  step() {}

  draw(dt) {
    const { stage } = this.app, { camera, at, yaw } = this;
    this.time += dt;
    const close = this.place === 'locker' || this.place === 'shop';
    this.focus += ((close ? 1 : 0) - this.focus) * Math.min(1, dt * 5);
    this.seats.forEach((a, i) => {
      const on = i === 0 || (i < this.party && !close);
      a.salvager.model.visible = on;
      if (!on) return;
      a.player.yaw = a.player.lookYaw = yaw + [0, 0.12, -0.12, -0.2][i] + (i ? 0 : this.turn);
      if (a.player.emote) a.player.emoteTime = this.time - (this.emoteFrom ?? 0);
      a.player.swing = a.player.weapon && !a.player.weapon.item ? Math.max(0, 1 - ((this.time * 0.8) % 2)) : 0;
      a.draw(dt, 1);
    });
    this.extra.visible = !!this.showcase;
    if (this.showcase) { if (this.shown !== this.showcase) { this.shown = this.showcase; this.extra.geometry = shapeOf('glider', this.showcase); } const s = Math.sin(yaw), c = Math.cos(yaw); this.extra.position.set(at.x + c * -0.2 - s * 0.9, at.y - 0.75, at.z + s * 0.2 - c * 0.9); this.extra.rotation.y = yaw + this.turn + 0.3; this.extra.scale.setScalar(0.86); }
    if (this.showTrail && Math.random() < dt * 40) { const a = this.time * 3; this.trails.add(at.x + Math.cos(a) * 0.7, at.y + ((this.time * 0.9) % 2.1), at.z + Math.sin(a) * 0.7, { color: this.showTrail[Math.floor(Math.random() * this.showTrail.length)], size: 0.09, life: 1.1 }); }
    this.trails.update(dt);
    // The camera stands in front, drifts a little, and leaves room for the panels.
    const f = this.focus, sway = Math.sin(this.time * 0.22) * 0.05, wide = Math.min(1, camera.aspect / 1.7), far = (5.3 + (this.party > 2 ? 1.6 : this.party > 1 ? 0.7 : 0)) * (1 - f) + 6.0 * f, a = yaw + sway, s = Math.sin(a), c = Math.cos(a);
    const side = (this.party > 1 ? 0 : 0.15) * (1 - f) + (this.place === 'shop' ? -1.8 : -1.25) * f * wide, high = 1.18 + 0.05 * Math.sin(this.time * 0.31);
    const lx = at.x + c * side, lz = at.z - s * side;
    camera.position.set(lx + s * far, at.y + high + 0.32, lz + c * far);
    camera.lookAt(lx, at.y + high - 0.12, lz);
    this.view.update(dt);
    this.water.update(dt, []);
    stage.dive(false);
    stage.follow(at);
    stage.render(camera);
  }
}
