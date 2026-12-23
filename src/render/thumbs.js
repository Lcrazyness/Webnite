// Icons for the menus and HUD, photographed from the game's own 3D models the first time each is needed.
import * as THREE from 'three';
import { Animator } from './animator.js';
import { gearMaterial, inkMaterial, shapeOf } from './gear.js';
import { setInk } from './lite.js';
import { createSalvager } from './salvager.js';

const SIZE = 192, FINE = 384, cache = new Map();
let renderer, target, scene, camera;

export function setupThumbs(from) {
  renderer = from;
  target = new THREE.WebGLRenderTarget(FINE, FINE, { colorSpace: THREE.SRGBColorSpace });
  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#EAF6FF', '#8A7F78', 2.6));
  const sun = new THREE.DirectionalLight('#FFF4E0', 2.6); sun.position.set(2, 4, 5); scene.add(sun);
  camera = new THREE.PerspectiveCamera(24, 1, 0.05, 60);
}

function photograph(object, view) {
  const inked = setInk(true);
  scene.add(object);
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object, true), size = box.getSize(new THREE.Vector3()), at = box.getCenter(new THREE.Vector3());
  camera.position.copy(view.at ?? at.clone().add(new THREE.Vector3(...view.from).normalize().multiplyScalar(Math.max(size.x, size.y, size.z) * view.fit)));
  camera.lookAt(view.look ?? at);
  const was = renderer.getRenderTarget(), shadow = renderer.shadowMap.enabled, color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(target); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera);
  const px = new Uint8Array(FINE * FINE * 4);
  renderer.readRenderTargetPixels(target, 0, 0, FINE, FINE, px);
  renderer.setRenderTarget(was); renderer.setClearColor(color, alpha); renderer.shadowMap.autoUpdate = true; renderer.shadowMap.enabled = shadow;
  scene.remove(object); setInk(inked);
  // Taken at twice the size and shrunk, which smooths the edges without multisampling.
  const big = document.createElement('canvas'), canvas = document.createElement('canvas'); big.width = big.height = FINE; canvas.width = canvas.height = SIZE;
  const g = big.getContext('2d'), image = g.createImageData(FINE, FINE), row = FINE * 4;
  for (let y = 0; y < FINE; y++) image.data.set(px.subarray((FINE - 1 - y) * row, (FINE - y) * row), y * row);
  g.putImageData(image, 0, 0);
  const small = canvas.getContext('2d'); small.imageSmoothingQuality = 'high'; small.drawImage(big, 0, 0, SIZE, SIZE);
  return canvas.toDataURL();
}

const VIEWS = { gun: { from: [-1, 0.16, 0.12], fit: 2.55 }, pick: { from: [-1, 0.2, 0.3], fit: 2.7 }, heal: { from: [0.35, 0.35, 1], fit: 2.7 }, back: { from: [0.5, 0.25, -1], fit: 2.9 }, glider: { from: [0.5, -0.12, 1], fit: 2.4 }, prop: { from: [0.6, 0.45, 1], fit: 2.9 } };

/** @returns {string} a picture with a clear background */
export function thumb(set, name, wrap = null) {
  const key = `${set}.${name}.${wrap ?? ''}`;
  if (!cache.has(key)) {
    const group = new THREE.Group(), g = shapeOf(set, name, wrap);
    group.add(new THREE.Mesh(g, gearMaterial()), new THREE.Mesh(g, inkMaterial()));
    if (set === 'gun') group.rotation.x = -0.32; if (set === 'pick') group.rotation.x = -0.75;
    cache.set(key, photograph(group, VIEWS[set]));
  }
  return cache.get(key);
}

/** Take every picture a match can need while the loading screen is up, not in the middle of a fight. */
export function thumbsFor(guns, heals, wrap) {
  for (const g of guns) { thumb('gun', g); if (wrap) thumb('gun', g, wrap); }
  for (const x of heals) thumb('heal', x);
  for (const x of ['ammo_light', 'ammo_medium', 'ammo_heavy', 'ammo_shells', 'ammo_rockets', 'wood', 'stone', 'metal']) thumb('prop', x);
}

const still = { state: 'ground', yaw: 0, lookYaw: 0, pitch: 0, velocity: { x: 0, y: 0, z: 0 }, crouched: false, aiming: false, gun: null, climb: null, diving: false, rope: null, position: new THREE.Vector3(), floorAt: () => null };
export function portrait(who, style = null, id = who) {
  if (!cache.has(id)) {
    const { model } = createSalvager(who, style), animator = new Animator(model, who, 1);
    for (let i = 0; i < 20; i++) animator.update(0.05, still);
    cache.set(id, photograph(model, { at: new THREE.Vector3(0.62, 1.5, 2.55), look: new THREE.Vector3(0, 1.32, 0) }));
  }
  return cache.get(id);
}
