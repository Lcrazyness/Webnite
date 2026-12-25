// The lobby backdrop: your character on a headland above the island, with your party beside you.
import * as THREE from 'three';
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
const SPOTS = [[0, 0], [-1.32, -1.1], [1.6, -1.0], [2.95, -1.9]], LOOKS = ['juno', 'tobin', 'bartholomew'];

export class LobbyScene {
  look = 'dusk';

  constructor(app, view, water) {
    this.app = app;
    this.view = view; this.water = water;
    this.root = new THREE.Group(); app.stage.scene.add(this.root);
    this.at = { x: 0, y: 0, z: 0 }; this.yaw = 0;
    const s = 0, c = 1, { x, y, z } = this.at;
    // Wet paving: the set again, upside down, seen through a dark see-through floor.
    const set = new THREE.Mesh(shapeOf('prop', 'plaza'), gearMaterial()), mirror = new THREE.Mesh(set.geometry, set.material), floor = new THREE.Mesh(new THREE.PlaneGeometry(140, 90).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#4A3B74', transparent: true, opacity: 0.88 }));
    set.scale.setScalar(0.62); mirror.scale.set(0.62, -0.62, 0.62); set.position.z = mirror.position.z = -5.5; floor.position.set(0, -0.02, -20); floor.renderOrder = 1;
    const sun = new THREE.Mesh(new THREE.CircleGeometry(3.1, 48), new THREE.MeshBasicMaterial({ color: '#FFF3DC', fog: false })), halo = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 at; void main() { float d = 1.0 - min(1.0, length(at - 0.5) * 2.0); gl_FragColor = vec4(1.0, 0.86, 0.72, d * d * 0.75); }' }));
    sun.position.set(14.5, 13.2, -62); halo.position.set(14.5, 13.2, -61.8);
    this.root.add(set, mirror, floor, sun, halo);
    // One pad each for you and three teammates. Pads in use glow.
    this.pads = SPOTS.map(([a, b], i) => {
      const g = new THREE.Group(), big = i ? 0.62 : 0.85, plate = new THREE.Mesh(new THREE.CylinderGeometry(big, big * 1.04, 0.07, 48), new THREE.MeshToonMaterial({ color: '#8E84B8' })), face = new THREE.Mesh(new THREE.CircleGeometry(big * 0.94, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#29E3EE' })), glow = new THREE.Mesh(new THREE.CylinderGeometry(big * 0.96, big * 0.96, 1.5, 48, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { k: { value: 0 } }, vertexShader: 'varying float h; void main() { h = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float h; uniform float k; void main() { gl_FragColor = vec4(0.35, 0.75, 1.0, pow(1.0 - h, 2.0) * 0.55 * k); }' }));
      plate.position.y = -0.045; face.position.y = -0.005; glow.position.y = 0.75; face.receiveShadow = true; for (const m of [plate, face, glow]) m.renderOrder = 2;
      g.add(plate, face, glow); g.position.set(a, 0, b); g.userData = { face, glow }; this.root.add(g);
      return g;
    });
    this.anchors = new THREE.Vector3();
    this.seats = SPOTS.map(([a, b], i) => {
      const p = stand(x + c * a + s * b, z - s * a + c * b, y, this.yaw + [0, 0.12, -0.12, -0.2][i]);
      const kit = i ? { who: LOOKS[i - 1] } : kitOf(store.profile.equipped), actor = new Actor(p, kit.who, i * 3, kit); p.position.y += 0.01;
      this.root.add(actor.salvager.model);
      return actor;
    });
    this.camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 1500);
    this.extra = new THREE.Mesh(shapeOf('glider', 'tarp'), gearMaterial()); this.extra.visible = false; this.root.add(this.extra);
    this.trails = new Trails(); this.root.add(this.trails.mesh);
    this.turn = 0; this.time = 0; this.party = 1; this.focus = 0; this.shift = 0;
    this.dressed = store.profile.equipped;
    store.on((p) => { if (p.equipped !== this.dressed) { this.dressed = p.equipped; this.wear(kitOf(p.equipped)); } });
    this.kit = kitOf(store.profile.equipped);
  }

  /** Try something on. Buying and equipping are separate. */
  wear(kit) { this.kit = kit; this.seats[0].wear(kit.who, kit); this.extraShape = null; }

  /** Dress the party beside you. */
  gather(kits) { this.party = 1 + kits.length; kits.forEach((kit, i) => { const key = JSON.stringify(kit), seat = this.seats[i + 1]; if (seat && seat.worn !== key) { seat.worn = key; seat.wear(kit.who, kit); } }); }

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

  /** Play the first emote on your wheel. */
  dance() { const me = this.seats[0].player, item = itemOf(store.profile.equipped.emotes[0]); if (me.emote) { me.emote = null; return; } if (item) { me.emote = item.move; this.emoteFrom = this.time; } }

  /** Where something above seat `i` lands on screen, in CSS pixels. */
  screen(i, high) { const [a, b] = SPOTS[i], v = this.anchors.set(a, high, b).project(this.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }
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
    const f = this.focus, a = 0, wide = Math.min(1, camera.aspect / 1.7), far = 5.9 + 0.5 * f, side = (0.42 * (1 - f) + (this.place === 'shop' ? -1.8 : -1.25) * f) * wide, high = 1.12;
    camera.position.set(side + Math.sin(a) * far, high + 0.22, Math.cos(a) * far);
    camera.lookAt(side, high - 0.1, 0);
    this.pads.forEach((g, i) => { const on = i < this.party, { face, glow } = g.userData; g.visible = !close || !i; face.material.color.set(on ? (i ? '#8FE8FF' : '#29E3EE') : '#8D83B0'); glow.material.uniforms.k.value = on ? 0.8 + 0.2 * Math.sin(this.time * 2 + i) : 0; glow.visible = on; });
    this.view.group.visible = this.water.group.visible = false;
    this.onFrame?.();
    stage.dive(false);
    stage.follow(at);
    stage.render(camera);
  }
}
