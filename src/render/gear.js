// Every held, worn and found object, built from simple shapes in code. Long things point along +Z from the grip.
import * as THREE from 'three';
import { plaza } from './plaza.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { outlineMaterial, toonMaterial } from './toon.js';

/** Where the left hand holds every gun, in metres ahead of the right. */
export const FOREGRIP = 0.23;
const Q = Math.PI / 2, IRON = '#39424C', DARK = '#22282F', STEEL = '#8E9BA8', WOOD = '#8A5230', BRASS = '#D09A3A', GLASS = '#7FE0F2';

/** Collects coloured shapes, then merges them. */
class Shapes {
  constructor() { this.list = []; }
  add(geometry, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const n = g.attributes.position.count, c = new THREE.Color(color), tint = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i += 3) c.toArray(tint, i);
    g.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(1), 2));
    this.list.push(g);
    return this;
  }
  box(w, h, d, color, x, y, z, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  /** Along Z. */
  tube(r, l, color, x, y, z, r2 = r, s = 10) { return this.add(new THREE.CylinderGeometry(r2, r, l, s), color, x, y, z, Q); }
  /** Upright. */
  post(r, h, color, x, y, z, r2 = r, s = 12) { return this.add(new THREE.CylinderGeometry(r2, r, h, s), color, x, y, z); }
  drum(r, w, color, x, y, z, s = 12) { return this.add(new THREE.CylinderGeometry(r, r, w, s), color, x, y, z, 0, 0, Q); }
  ball(r, color, x, y, z, sx = 1, sy = 1, sz = 1, d = 1) { return this.add(new THREE.IcosahedronGeometry(r, d).scale(sx, sy, sz), color, x, y, z); }
  cone(r, h, color, x, y, z, rx = 0, rz = 0, s = 8) { return this.add(new THREE.ConeGeometry(r, h, s), color, x, y, z, rx, 0, rz); }
  ring(r, t, color, x, y, z, rx = 0, ry = 0) { return this.add(new THREE.TorusGeometry(r, t, 6, 16), color, x, y, z, rx, ry); }
  done() { return mergeGeometries(this.list); }
}

/* ---- Guns. `w` is the wrap colour. Every front grip sits near z 0.23. ---- */
const grip = (s, c = WOOD) => s.box(0.034, 0.12, 0.046, c, 0, -0.03, -0.012, 0.3).box(0.008, 0.03, 0.05, IRON, 0, 0.0, 0.05);
const GUNS = {
  rivet: [0.5, (s, w) => grip(s).box(0.052, 0.085, 0.25, IRON, 0, 0.055, 0.05).box(0.058, 0.03, 0.2, BRASS, 0, 0.098, 0.05).tube(0.019, 0.3, IRON, 0, 0.066, 0.32).tube(0.031, 0.055, BRASS, 0, 0.066, 0.46, 0.026).tube(0.026, 0.03, BRASS, 0, 0.066, 0.2).tube(0.03, 0.2, w ?? '#1D5A65', 0, 0.012, 0.25).tube(0.033, 0.025, BRASS, 0, 0.012, 0.35).drum(0.056, 0.05, BRASS, 0, -0.006, 0.09).box(0.036, 0.06, 0.17, WOOD, 0, 0.045, -0.155, 0.12).box(0.042, 0.115, 0.028, BRASS, 0, 0.028, -0.245)],
  pistol: [0.26, (s, w) => grip(s, DARK).box(0.04, 0.05, 0.25, w ?? '#D9A23C', 0, 0.066, 0.1).box(0.042, 0.03, 0.2, IRON, 0, 0.03, 0.08).tube(0.012, 0.05, DARK, 0, 0.07, 0.24).box(0.01, 0.02, 0.015, DARK, 0, 0.1, 0.2)],
  magnum: [0.38, (s, w) => grip(s, '#9C3B2E').box(0.042, 0.06, 0.16, STEEL, 0, 0.055, 0.05).drum(0.034, 0.05, w ?? BRASS, 0, 0.05, 0.075, 8).tube(0.019, 0.24, STEEL, 0, 0.074, 0.25).box(0.02, 0.03, 0.2, IRON, 0, 0.044, 0.23).box(0.012, 0.03, 0.012, w ?? BRASS, 0, 0.105, 0.34)],
  smg: [0.4, (s, w) => grip(s, DARK).box(0.055, 0.08, 0.28, w ?? '#5B8DB8', 0, 0.055, 0.07).box(0.058, 0.02, 0.24, IRON, 0, 0.1, 0.07).tube(0.017, 0.2, DARK, 0, 0.062, 0.3).box(0.03, 0.17, 0.045, IRON, 0, -0.05, 0.13, -0.15).box(0.03, 0.05, 0.12, IRON, 0, 0.05, -0.13).box(0.036, 0.09, 0.02, IRON, 0, 0.03, -0.19).box(0.03, 0.05, 0.07, IRON, 0, 0.0, 0.24)],
  stinger: [0.42, (s, w) => grip(s, DARK).box(0.06, 0.09, 0.3, w ?? '#EEF1F4', 0, 0.058, 0.07).box(0.064, 0.03, 0.16, '#F0563C', 0, 0.09, 0.02).tube(0.026, 0.18, IRON, 0, 0.062, 0.31).tube(0.018, 0.05, DARK, 0, 0.062, 0.41).drum(0.05, 0.05, IRON, 0, 0, 0.13).box(0.03, 0.06, 0.14, IRON, 0, 0.055, -0.15).box(0.02, 0.04, 0.09, '#F0563C', 0, 0.13, 0.04)],
  ar: [0.6, (s, w) => grip(s, DARK).box(0.052, 0.085, 0.27, IRON, 0, 0.055, 0.05).box(0.058, 0.06, 0.24, w ?? '#C9A36A', 0, 0.052, 0.27).tube(0.015, 0.22, DARK, 0, 0.066, 0.47).tube(0.022, 0.05, DARK, 0, 0.066, 0.57).box(0.032, 0.16, 0.06, DARK, 0, -0.05, 0.11, -0.25).box(0.04, 0.08, 0.2, w ?? '#C9A36A', 0, 0.045, -0.18, 0.1).box(0.024, 0.045, 0.1, IRON, 0, 0.125, 0.06).box(0.01, 0.04, 0.012, DARK, 0, 0.1, 0.42)],
  heavyar: [0.62, (s, w) => grip(s, DARK).box(0.064, 0.1, 0.3, w ?? '#5E6B3D', 0, 0.055, 0.05).box(0.07, 0.075, 0.22, IRON, 0, 0.055, 0.29).tube(0.02, 0.2, DARK, 0, 0.068, 0.48).box(0.05, 0.05, 0.06, DARK, 0, 0.068, 0.58).box(0.042, 0.15, 0.085, DARK, 0, -0.05, 0.12, -0.12).box(0.05, 0.1, 0.2, w ?? '#5E6B3D', 0, 0.035, -0.19, 0.12).tube(0.026, 0.13, IRON, 0, 0.15, 0.05).box(0.02, 0.04, 0.02, IRON, 0, 0.12, 0.05)],
  pump: [0.6, (s, w) => grip(s).box(0.052, 0.08, 0.2, IRON, 0, 0.055, 0.04).tube(0.022, 0.42, STEEL, 0, 0.078, 0.36).tube(0.019, 0.36, IRON, 0, 0.038, 0.32).tube(0.034, 0.14, w ?? WOOD, 0, 0.038, 0.27).box(0.04, 0.075, 0.22, w ?? WOOD, 0, 0.03, -0.17, 0.16).box(0.014, 0.018, 0.014, BRASS, 0, 0.108, 0.55)],
  autoshot: [0.56, (s, w) => grip(s, DARK).box(0.064, 0.095, 0.28, w ?? '#B7472F', 0, 0.056, 0.06).tube(0.028, 0.3, IRON, 0, 0.07, 0.36).tube(0.036, 0.07, DARK, 0, 0.07, 0.5).drum(0.078, 0.06, IRON, 0, -0.03, 0.13).drum(0.03, 0.066, BRASS, 0, -0.03, 0.13).box(0.044, 0.085, 0.18, DARK, 0, 0.045, -0.18, 0.08).box(0.05, 0.05, 0.12, DARK, 0, 0.02, 0.28)],
  sniper: [0.92, (s, w) => grip(s).box(0.05, 0.075, 0.32, w ?? '#3F6E8C', 0, 0.045, 0.06).box(0.05, 0.05, 0.26, w ?? '#3F6E8C', 0, 0.038, 0.32).tube(0.016, 0.52, IRON, 0, 0.07, 0.62).tube(0.026, 0.09, DARK, 0, 0.07, 0.88).tube(0.024, 0.2, DARK, 0, 0.14, 0.06).tube(0.034, 0.06, DARK, 0, 0.14, 0.18, 0.03).tube(0.028, 0.012, GLASS, 0, 0.14, 0.212).box(0.02, 0.04, 0.03, IRON, 0, 0.11, 0.0).box(0.02, 0.04, 0.03, IRON, 0, 0.11, 0.12).box(0.044, 0.1, 0.26, w ?? '#3F6E8C', 0, 0.02, -0.21, 0.12).box(0.05, 0.012, 0.014, STEEL, 0.045, 0.06, -0.04)],
  marksman: [0.8, (s, w) => grip(s, DARK).box(0.056, 0.085, 0.32, IRON, 0, 0.055, 0.07).box(0.06, 0.06, 0.26, w ?? '#E3E8EC', 0, 0.052, 0.34).tube(0.016, 0.32, DARK, 0, 0.068, 0.62).box(0.036, 0.05, 0.06, DARK, 0, 0.068, 0.76).box(0.034, 0.13, 0.07, DARK, 0, -0.04, 0.13, -0.1).tube(0.024, 0.18, DARK, 0, 0.142, 0.08).tube(0.022, 0.012, '#FF7A5C', 0, 0.142, 0.176).box(0.02, 0.04, 0.05, IRON, 0, 0.115, 0.08).box(0.042, 0.095, 0.22, w ?? '#E3E8EC', 0, 0.035, -0.2, 0.1)],
  rocket: [0.62, (s, w) => grip(s, DARK).tube(0.075, 0.8, w ?? '#4C6B57', 0, 0.09, 0.16).tube(0.092, 0.1, BRASS, 0, 0.09, 0.56, 0.1, 14).tube(0.09, 0.08, IRON, 0, 0.09, -0.26, 0.075).tube(0.06, 0.02, '#F0563C', 0, 0.09, 0.62, 0.03).box(0.03, 0.06, 0.12, IRON, 0.09, 0.15, 0.1).box(0.04, 0.1, 0.05, DARK, 0, -0.01, 0.24)],
};

/* ---- Pickaxes: the handle runs along +Z, the head is at the far end. ---- */
const PICKS = {
  salvage: (s) => s.tube(0.018, 0.62, WOOD, 0, 0, 0.18).box(0.05, 0.07, 0.07, IRON, 0, 0, 0.46).box(0.034, 0.24, 0.05, STEEL, 0, -0.14, 0.45, 0.25).cone(0.036, 0.2, STEEL, 0, 0.13, 0.47, 0.2),
  anchor: (s) => s.tube(0.02, 0.66, '#4E6E8E', 0, 0, 0.18).ring(0.05, 0.014, BRASS, 0, 0, -0.17, 0, Q).box(0.05, 0.42, 0.05, '#4E6E8E', 0, 0, 0.47).cone(0.05, 0.14, BRASS, 0, 0.25, 0.4, -2.2).cone(0.05, 0.14, BRASS, 0, -0.25, 0.4, -0.95),
  swordfish: (s) => s.tube(0.022, 0.4, '#2C6E9E', 0, 0, 0.1).ball(0.09, '#3C9AD0', 0, 0, 0.4, 0.6, 0.9, 1.7).cone(0.02, 0.36, STEEL, 0, 0, 0.7, Q).cone(0.05, 0.16, '#2C6E9E', 0, 0.12, 0.36, -0.4).box(0.012, 0.2, 0.09, '#2C6E9E', 0, 0, 0.24),
  crystal: (s) => s.tube(0.018, 0.6, '#3B2A5E', 0, 0, 0.18).ball(0.09, '#D06BFF', 0, 0.09, 0.47, 0.6, 1.8, 0.7, 0).ball(0.07, '#8F5BFF', 0, -0.11, 0.46, 0.6, 1.7, 0.7, 0).ball(0.05, '#FFB6FF', 0, 0, 0.55, 0.7, 0.7, 1.4, 0),
  bell: (s) => s.tube(0.022, 0.62, '#7A2F2A', 0, 0, 0.18).add(new THREE.CylinderGeometry(0.06, 0.13, 0.2, 12), '#F2B63C', 0, 0, 0.48, 0).post(0.14, 0.03, '#D0902A', 0, -0.11, 0.48).ball(0.035, IRON, 0, -0.14, 0.48),
};

/* ---- Things to use, held upright in the hand. ---- */
const HEALS = {
  bandage: (s) => s.post(0.07, 0.09, '#F4EFE4', 0, 0.03, 0).post(0.03, 0.095, '#D8CBB4', 0, 0.03, 0).box(0.05, 0.05, 0.012, '#E84D4D', 0, 0.03, 0.068),
  medkit: (s) => s.box(0.3, 0.22, 0.11, '#F4F6F8', 0, 0.08, 0).box(0.31, 0.03, 0.115, '#D23B3B', 0, 0.08, 0).box(0.045, 0.13, 0.12, '#E84D4D', 0, 0.08, 0).box(0.13, 0.045, 0.121, '#E84D4D', 0, 0.08, 0).box(0.1, 0.03, 0.03, DARK, 0, 0.205, 0),
  minishield: (s) => s.post(0.045, 0.1, '#38C4FF', 0, 0.02, 0, 0.05).post(0.02, 0.05, '#BDEFFF', 0, 0.09, 0).post(0.025, 0.025, WOOD, 0, 0.12, 0),
  shield: (s) => s.ball(0.095, '#2F8DFF', 0, 0.05, 0, 1, 1, 1, 2).post(0.032, 0.09, '#BDEFFF', 0, 0.16, 0).post(0.038, 0.035, WOOD, 0, 0.21, 0).ring(0.05, 0.01, BRASS, 0, 0.125, 0, Q),
  chowder: (s) => s.post(0.09, 0.1, BRASS, 0, 0.03, 0, 0.13, 14).post(0.115, 0.012, '#FFE7A8', 0, 0.082, 0, 0.115, 14).ball(0.03, '#F0563C', 0.03, 0.09, 0.02).ball(0.026, '#7CCB58', -0.04, 0.09, -0.02).box(0.018, 0.018, 0.2, STEEL, 0.06, 0.13, -0.05, 0.6),
};

/* ---- Worn on the back, relative to the middle of the shoulder blades, facing -Z. ---- */
const BACKS = {
  barrel: (s) => s.post(0.13, 0.32, '#A9683A', 0, -0.06, -0.13, 0.13, 12).post(0.137, 0.03, IRON, 0, 0.04, -0.13).post(0.137, 0.03, IRON, 0, -0.16, -0.13),
  lantern: (s) => s.box(0.17, 0.03, 0.17, DARK, 0, -0.19, -0.13).box(0.13, 0.2, 0.13, '#FFD35A', 0, -0.08, -0.13).cone(0.13, 0.1, DARK, 0, 0.08, -0.13, 0, 0, 4).ring(0.04, 0.01, DARK, 0, 0.14, -0.13),
  shell: (s) => s.ball(0.2, '#FF9EB5', 0, -0.06, -0.06, 1, 1.05, 0.45, 2).ball(0.13, '#FFD0DC', 0, -0.06, -0.13, 1, 1.05, 0.4, 2),
  wings: (s) => { for (const k of [-1, 1]) for (let i = 0; i < 4; i++) s.box(0.09, 0.42 - i * 0.07, 0.018, i % 2 ? '#EAF4FF' : '#BFE0FF', k * (0.12 + i * 0.08), 0.02 - i * 0.045, -0.1 - i * 0.012, 0, 0, -k * (0.35 + i * 0.24)); return s; },
  tank: (s) => s.post(0.065, 0.34, '#F2B63C', 0.075, -0.05, -0.11).post(0.065, 0.34, '#F2B63C', -0.075, -0.05, -0.11).ball(0.065, STEEL, 0.075, 0.12, -0.11).ball(0.065, STEEL, -0.075, 0.12, -0.11).box(0.24, 0.03, 0.04, IRON, 0, 0.16, -0.11),
};

/* ---- Gliders, relative to the feet. ---- */
function canopy(s, colors, { w = 2.6, d = 1.2, y = 2.75, ribs = 6, droop = 0.55 } = {}) {
  for (let i = 0; i < ribs; i++) { const u = (i + 0.5) / ribs * 2 - 1; s.box(w / ribs + 0.05, 0.05, d * (1 - Math.abs(u) * 0.25), colors[i % colors.length], u * w / 2, y - u * u * droop, 0, 0, 0, -u * 0.62); }
  for (const k of [-1, 1]) s.box(0.02, 1.0, 0.02, DARK, k * w * 0.27, y - 0.58, 0.05, 0, 0, k * -0.45);
  return s.box(0.9, 0.04, 0.04, DARK, 0, y - 0.95, 0.05);
}
const GLIDERS = {
  tarp: (s) => canopy(s, ['#E9DFC8', '#C96A3A']),
  gull: (s) => canopy(s, ['#F7FAFC', '#DDE8F0'], { w: 3.4, d: 0.8, droop: 0.35 }).ball(0.2, '#F7FAFC', 0, 2.8, 0.55, 0.8, 0.8, 1.3, 2).cone(0.07, 0.24, '#F2A93B', 0, 2.78, 0.9, Q),
  storm: (s) => canopy(s, ['#7B3FE4', '#3C2A8C'], { w: 3, d: 1.4, ribs: 8 }).ring(0.5, 0.04, '#D9A8FF', 0, 2.95, 0, Q),
  umbrella: (s) => s.cone(1.5, 0.7, '#F2C94C', 0, 2.95, 0, 0, 0, 10).cone(1.35, 0.6, '#E8483F', 0, 3.12, 0, 0, 0, 10).tube(0.03, 0.01, DARK, 0, 2, 0).post(0.025, 1.2, WOOD, 0, 2.3, 0),
  ray: (s) => s.ball(0.8, '#2B7FA8', 0, 2.75, 0, 1.7, 0.16, 0.9, 2).ball(0.42, '#66D1E8', 0, 2.68, 0.1, 1.2, 0.2, 1, 2).box(0.05, 0.05, 1.3, '#1D5A78', 0, 2.75, -1.1).box(0.9, 0.04, 0.04, DARK, 0, 1.8, 0.05).box(0.02, 0.9, 0.02, DARK, 0.4, 2.22, 0.05).box(0.02, 0.9, 0.02, DARK, -0.4, 2.22, 0.05),
};

/* ---- Things standing in the world ---- */
const PROPS = {
  chest: (s) => s.box(1.1, 0.5, 0.7, '#B5722F', 0, 0.25, 0).add(new THREE.CylinderGeometry(0.36, 0.36, 1.1, 10, 1, false, 0, Math.PI), '#C98438', 0, 0.5, 0, 0, 0, Q).box(0.12, 0.92, 0.76, '#F5C542', 0.42, 0.42, 0).box(0.12, 0.92, 0.76, '#F5C542', -0.42, 0.42, 0).box(0.2, 0.24, 0.1, '#FFF0A0', 0, 0.5, 0.36),
  chestOpen: (s) => s.box(1.1, 0.5, 0.7, '#8F5A26', 0, 0.25, 0).box(0.94, 0.04, 0.54, '#3A2412', 0, 0.5, 0).box(1.1, 0.72, 0.12, '#A06A2E', 0, 0.82, -0.42, -0.3).box(0.12, 0.52, 0.76, '#C99A32', 0.42, 0.26, 0).box(0.12, 0.52, 0.76, '#C99A32', -0.42, 0.26, 0),
  ammobox: (s) => s.box(0.7, 0.36, 0.42, '#5A7046', 0, 0.18, 0).box(0.74, 0.07, 0.46, '#75905B', 0, 0.38, 0).box(0.2, 0.12, 0.44, '#F2C94C', 0, 0.2, 0),
  ammoboxOpen: (s) => s.box(0.7, 0.36, 0.42, '#47593A', 0, 0.18, 0).box(0.58, 0.04, 0.32, '#1E2418', 0, 0.36, 0),
  supply: (s) => s.box(1.4, 1, 1.4, '#3476B8', 0, 0.5, 0).box(1.46, 0.14, 1.46, '#F5C542', 0, 0.12, 0).box(1.46, 0.14, 1.46, '#F5C542', 0, 0.92, 0).box(0.2, 1.02, 1.48, '#F5C542', 0, 0.5, 0),
  supplyOpen: (s) => s.box(1.4, 0.5, 1.4, '#285A8C', 0, 0.25, 0).box(1.2, 0.04, 1.2, '#16202A', 0, 0.5, 0),
  balloon: (s) => s.ball(1.7, '#F2F6FA', 0, 4.6, 0, 1, 1.12, 1, 2).ball(1.72, '#E84D4D', 0, 4.6, 0, 1.0, 0.3, 1.0, 2).post(0.03, 2.2, DARK, 0.5, 2, 0.5).post(0.03, 2.2, DARK, -0.5, 2, -0.5),
  airship: (s) => {
    s.ball(5.2, '#E8542F', 0, 8, 0, 1, 0.9, 2.5, 3).ball(5.3, '#FFF1D6', 0, 8, 0, 1.0, 0.92, 1.2, 3).ball(5.36, '#2F6FB8', 0, 8, 0, 1.0, 0.93, 0.42, 3);
    s.box(4, 1.7, 10, '#A9683A', 0, 0.6, 0).box(4.5, 0.4, 10.6, '#7A4A28', 0, 1.5, 0).box(3.6, 0.9, 8.6, '#7A4A28', 0, -0.5, 0).box(4.7, 0.18, 10.8, BRASS, 0, 1.75, 0);
    for (const x of [-1.9, 1.9]) for (const z of [-4, 0, 4]) s.box(0.12, 3, 0.12, DARK, x, 3, z);
    for (const k of [-1, 1]) s.box(3.4, 0.2, 2.6, '#2F6FB8', k * 5.4, 8, -10.5).tube(0.9, 1.4, BRASS, k * 3.4, 0.6, -3.4).box(0.16, 3, 0.3, DARK, k * 3.4, 0.6, -4.3).box(3, 0.16, 0.3, DARK, k * 3.4, 0.6, -4.3);
    return s.box(0.2, 5, 2.6, '#2F6FB8', 0, 12, -10.5);
  },
  ammo: (s) => s.box(0.22, 0.16, 0.14, '#FFFFFF', 0, 0.08, 0).box(0.23, 0.05, 0.15, '#22282F', 0, 0.08, 0),
  wood: (s) => s.box(0.6, 0.1, 0.16, '#C08B4E', 0, 0.06, -0.1).box(0.6, 0.1, 0.16, '#A87740', 0, 0.06, 0.1).box(0.6, 0.1, 0.16, '#D09B5C', 0, 0.17, 0),
  stone: (s) => s.box(0.3, 0.14, 0.18, '#A9685A', -0.16, 0.08, 0).box(0.3, 0.14, 0.18, '#B9776A', 0.16, 0.08, 0).box(0.3, 0.14, 0.18, '#C48678', 0, 0.23, 0),
  metal: (s) => s.box(0.55, 0.08, 0.2, '#8FA5B8', 0, 0.05, -0.08, 0, 0.1).box(0.55, 0.08, 0.2, '#A7BBCC', 0, 0.14, 0.05, 0, -0.1).box(0.55, 0.08, 0.2, '#C2D2DF', 0, 0.23, 0, 0, 0.15),
  // A plain person, for players too far away to need a real model.
  figure: (s) => s.box(0.34, 0.55, 0.22, '#FFFFFF', 0, 1.15, 0).ball(0.15, '#E3AE86', 0, 1.6, 0).box(0.32, 0.1, 0.3, '#4B3A2F', 0, 1.72, 0).box(0.13, 0.85, 0.16, '#3B4654', 0.1, 0.44, 0.06, 0.12).box(0.13, 0.85, 0.16, '#3B4654', -0.1, 0.44, -0.06, -0.12).box(0.1, 0.5, 0.12, '#E9E4D8', 0.22, 1.18, 0.08, -0.7).box(0.1, 0.5, 0.12, '#E9E4D8', -0.22, 1.18, 0.08, -0.7).box(0.06, 0.09, 0.6, DARK, 0, 1.16, 0.34),
};

/* ---- Vehicles. Origin on the ground between the wheels, front along +Z. ---- */
const wheels = (s, w, r, zs, t = 0.26) => { for (const z of zs) for (const x of [-w, w]) s.drum(r, t, '#20262C', x, r, z, 14).drum(r * 0.5, t + 0.03, '#C7D0D8', x, r, z, 10); return s; };
const VEHICLES = {
  car: (s, c) => wheels(s, 0.86, 0.38, [-1.12, 1.16]).box(1.62, 0.34, 3.3, c, 0, 0.55, 0).box(1.5, 0.26, 0.98, c, 0, 0.8, 1.1, 0.12).box(1.62, 0.3, 0.7, c, 0, 0.84, -1.3).box(1.7, 0.14, 0.22, IRON, 0, 0.46, 1.72).box(1.7, 0.14, 0.22, IRON, 0, 0.46, -1.7).box(1.36, 0.5, 0.05, GLASS, 0, 1.14, 0.62, -0.45)
    .tube(0.035, 1.5, IRON, 0.72, 1.62, -0.28).tube(0.035, 1.5, IRON, -0.72, 1.62, -0.28).post(0.035, 0.9, IRON, 0.72, 1.2, -1).post(0.035, 0.9, IRON, -0.72, 1.2, -1).post(0.035, 0.6, IRON, 0.72, 1.35, 0.46).post(0.035, 0.6, IRON, -0.72, 1.35, 0.46).drum(0.035, 1.5, IRON, 0, 1.62, -1).drum(0.035, 1.5, IRON, 0, 1.62, 0.46)
    .box(0.55, 0.12, 0.5, '#5A3A28', 0.4, 0.76, -0.1).box(0.55, 0.12, 0.5, '#5A3A28', -0.4, 0.76, -0.1).box(0.55, 0.55, 0.1, '#5A3A28', 0.4, 1.05, -0.42).box(0.55, 0.55, 0.1, '#5A3A28', -0.4, 1.05, -0.42).ring(0.16, 0.025, DARK, 0.4, 1.12, 0.4, 0.4).ball(0.12, '#FFF3B0', 0.55, 0.74, 1.62).ball(0.12, '#FFF3B0', -0.55, 0.74, 1.62).box(0.24, 0.1, 0.05, '#E0402E', 0.6, 0.76, -1.66).box(0.24, 0.1, 0.05, '#E0402E', -0.6, 0.76, -1.66),
  truck: (s, c) => wheels(s, 1.0, 0.5, [-1.6, 1.55], 0.34).box(1.9, 0.3, 4.8, IRON, 0, 0.66, 0).box(2.06, 0.75, 0.95, c, 0, 1.1, 1.92).box(2.1, 0.62, 1.4, c, 0, 1.08, 0.72).box(1.9, 0.62, 0.06, GLASS, 0, 1.68, 1.38, -0.3).box(2.06, 0.1, 1.5, c, 0, 2.18, 0.62).post(0.05, 0.85, c, 0.98, 1.76, -0.05).post(0.05, 0.85, c, -0.98, 1.76, -0.05).post(0.05, 0.85, c, 0.98, 1.76, 1.24).post(0.05, 0.85, c, -0.98, 1.76, 1.24)
    .box(2.1, 0.12, 2.4, '#8A5230', 0, 0.87, -1.25).box(0.1, 0.5, 2.4, '#A5673E', 1.02, 1.15, -1.25).box(0.1, 0.5, 2.4, '#A5673E', -1.02, 1.15, -1.25).box(2.1, 0.5, 0.1, '#A5673E', 0, 1.15, -2.42).box(1.6, 0.14, 0.5, '#5A3A28', 0, 1.0, 0.5).box(2.2, 0.2, 0.2, STEEL, 0, 0.72, 2.46).ball(0.15, '#FFF3B0', 0.72, 1.05, 2.38).ball(0.15, '#FFF3B0', -0.72, 1.05, 2.38).ring(0.19, 0.03, DARK, 0.5, 1.42, 1.06, 0.5).post(0.05, 1, STEEL, 1.02, 2.0, -0.3),
  boat: (s, c) => s.box(1.7, 0.5, 3.4, c, 0, 0.15, -0.4).add(new THREE.CylinderGeometry(0.98, 0.98, 0.5, 3, 1).scale(0.98, 1, 1.5), c, 0, 0.15, 1.75).box(1.5, 0.1, 3.2, '#C98C54', 0, 0.36, -0.4).box(0.12, 0.2, 3.5, '#F4F6F8', 0.86, 0.46, -0.4).box(0.12, 0.2, 3.5, '#F4F6F8', -0.86, 0.46, -0.4).box(1.7, 0.2, 0.12, '#F4F6F8', 0, 0.46, -2.1).box(0.8, 0.55, 0.3, '#F4F6F8', 0, 0.66, 0.05).box(0.76, 0.34, 0.05, GLASS, 0, 1.08, 0.14, -0.35).ring(0.16, 0.025, DARK, 0, 0.9, -0.16, 0.4).box(0.6, 0.12, 0.45, '#5A3A28', 0, 0.62, -0.85).box(1.3, 0.1, 0.35, '#8A5230', 0, 0.56, 0.85).box(0.4, 0.65, 0.35, IRON, 0, 0.5, -2.25).box(0.44, 0.2, 0.4, '#E0402E', 0, 0.86, -2.25),
};
PROPS.tower = (s) => s.post(1.7, 0.22, IRON, 0, 0.11, 0, 1.9, 8).post(1.2, 0.18, '#2E6FC4', 0, 0.3, 0, 1.4, 8).post(0.32, 2.6, STEEL, 0, 1.6, 0, 0.42, 8).ring(0.75, 0.09, '#FFD23C', 0, 3.1, 0, Q).ball(0.42, GLASS, 0, 3.1, 0, 1, 1, 1, 2).box(0.8, 0.6, 0.2, '#2E6FC4', 0, 1.2, 0.42, -0.3).box(0.64, 0.42, 0.06, GLASS, 0, 1.24, 0.52, -0.3);
PROPS.card = (s) => s.box(0.42, 0.6, 0.05, '#FFD23C', 0, 0.5, 0).box(0.34, 0.5, 0.07, '#2E6FC4', 0, 0.5, 0).ball(0.1, '#FFFFFF', 0, 0.6, 0, 1, 1, 0.6).box(0.24, 0.14, 0.09, '#FFFFFF', 0, 0.4, 0);
PROPS.plaza = plaza;
const SETS = { vehicle: VEHICLES, gun: GUNS, pick: PICKS, heal: HEALS, back: BACKS, glider: GLIDERS, prop: PROPS }, built = new Map();

/** @param {'gun' | 'pick' | 'heal' | 'back' | 'glider' | 'prop'} set @returns {THREE.BufferGeometry} shared, do not change */
export function shapeOf(set, name, wrap = null) {
  const key = `${set}.${name}.${wrap ?? ''}`;
  if (!built.has(key)) { const make = SETS[set][name], s = new Shapes(); (set === 'gun' ? make[1] : make)(s, wrap); built.set(key, s.done()); }
  return built.get(key);
}
export const muzzleOf = (type) => GUNS[type]?.[0] ?? 0.5;

let toon, ink;
export const gearMaterial = () => (toon ??= toonMaterial());
export const inkMaterial = () => (ink ??= outlineMaterial({ width: 0.0042 }));

/** A mesh with an ink line round it whose shape can be swapped. */
export class Held {
  constructor() {
    this.group = new THREE.Group();
    this.solid = new THREE.Mesh(undefined, gearMaterial());
    this.line = new THREE.Mesh(undefined, inkMaterial());
    this.solid.castShadow = true;
    this.group.add(this.solid, this.line);
    this.key = '';
  }
  set(kind, name, wrap = null) {
    const key = `${kind}.${name}.${wrap}`;
    if (key === this.key) return;
    this.key = key; this.kind = kind; this.name = name;
    this.solid.geometry = this.line.geometry = shapeOf(kind, name, wrap);
  }
}
