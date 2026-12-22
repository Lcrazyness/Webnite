// The rivet gun: brass, iron and a wooden stock, held by the animator.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { outlineMaterial, toonMaterial } from './toon.js';

/** Distances along the barrel from the grip, in metres. */
export const FOREGRIP = 0.23, MUZZLE = 0.5;
let shared;

function part(geometry, colour, x, y, z, rx = 0) {
  const g = geometry.toNonIndexed().rotateX(rx).translate(x, y, z), n = g.attributes.position.count, c = new THREE.Color(colour), tint = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i += 3) c.toArray(tint, i);
  g.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(1), 2));
  return g;
}

function build() {
  const tube = (r, l, s = 10, r2 = r) => new THREE.CylinderGeometry(r2, r, l, s), box = (...s) => new THREE.BoxGeometry(...s), along = Math.PI / 2;
  const BRASS = '#C08A2E', IRON = '#3A4246', WOOD = '#6B3F26', TEAL = '#1D5A65';
  const geometry = mergeGeometries([
    part(box(0.052, 0.085, 0.25), IRON, 0, 0.055, 0.05),
    part(box(0.058, 0.03, 0.2), BRASS, 0, 0.098, 0.05),
    part(tube(0.019, 0.3), IRON, 0, 0.066, 0.32, along),
    part(tube(0.031, 0.055, 10, 0.026), BRASS, 0, 0.066, 0.46, along),
    part(tube(0.026, 0.03), BRASS, 0, 0.066, 0.2, along),
    part(tube(0.03, 0.2), TEAL, 0, 0.012, 0.25, along), // Air tank, held as the front grip
    part(tube(0.033, 0.025), BRASS, 0, 0.012, 0.35, along),
    part(new THREE.CylinderGeometry(0.056, 0.056, 0.05, 12).rotateZ(Math.PI / 2), BRASS, 0, -0.006, 0.09), // Rivet drum
    part(new THREE.CylinderGeometry(0.02, 0.02, 0.062, 8).rotateZ(Math.PI / 2), IRON, 0, -0.006, 0.09),
    part(box(0.034, 0.12, 0.046), WOOD, 0, -0.03, -0.012, 0.3),
    part(box(0.036, 0.06, 0.17), WOOD, 0, 0.045, -0.155, 0.12),
    part(box(0.042, 0.115, 0.028), BRASS, 0, 0.028, -0.245),
    part(box(0.01, 0.028, 0.012), IRON, 0, 0.125, 0.14),
  ]);
  return { geometry, toon: toonMaterial(), ink: outlineMaterial({ width: 0.0042 }) };
}

export function createGun() {
  shared ??= build();
  const gun = new THREE.Group(), solid = new THREE.Mesh(shared.geometry, shared.toon);
  solid.castShadow = true;
  gun.add(solid, new THREE.Mesh(shared.geometry, shared.ink));
  return gun;
}
