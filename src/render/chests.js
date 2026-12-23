// Treasure chests, ammo crates and supply drops, closed and open.
import * as THREE from 'three';

const Q = Math.PI / 2, WOOD = ['#A8632B', '#BC7435', '#96561F'], INSIDE = '#3B2314', GOLD = '#F7C23C', DEEP = '#D3922A', PALE = '#FFE793', IRON = '#39424C';

/** Build something apart, then swing it round a hinge that runs along X. */
function hinged(s, y, z, turn, make) {
  const part = new s.constructor(); make(part);
  s.list.push(part.done().translate(0, -y, -z).rotateX(turn).translate(0, y, z));
  return s;
}
const stud = (s, x, y, z) => s.ball(0.026, PALE, x, y, z, 1, 1, 0.7);

function trunk(s) {
  // Feet, plank walls, gold rim.
  for (const x of [-0.5, 0.5]) for (const z of [-0.28, 0.28]) s.ball(0.085, DEEP, x, 0.05, z, 1, 0.7, 1);
  for (let i = 0; i < 3; i++) { const y = 0.16 + i * 0.145; s.box(1.12, 0.138, 0.07, WOOD[i], 0, y, 0.32).box(1.12, 0.138, 0.07, WOOD[(i + 1) % 3], 0, y, -0.32).box(0.07, 0.138, 0.58, WOOD[(i + 2) % 3], 0.53, y, 0).box(0.07, 0.138, 0.58, WOOD[i], -0.53, y, 0); }
  s.box(1.1, 0.06, 0.62, INSIDE, 0, 0.1, 0);
  for (const y of [0.1, 0.5]) for (const k of [-1, 1]) s.box(1.2, 0.07, 0.05, GOLD, 0, y, k * 0.355).box(0.05, 0.07, 0.74, GOLD, k * 0.575, y, 0);
  for (const x of [-0.56, 0.56]) for (const z of [-0.345, 0.345]) s.box(0.12, 0.46, 0.09, DEEP, x, 0.3, z);
  for (const x of [-0.27, 0.27]) { s.box(0.1, 0.4, 0.05, GOLD, x, 0.3, 0.36); for (const y of [0.18, 0.3, 0.42]) stud(s, x, y, 0.39); }
  for (const k of [-1, 1]) s.ring(0.085, 0.022, IRON, k * 0.62, 0.32, 0, 0, Q).box(0.05, 0.08, 0.24, DEEP, k * 0.6, 0.4, 0);
  return s;
}
/** The barrel lid, sitting shut. */
function lid(s) {
  const n = 7, R = 0.34, Y = 0.55;
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI; s.box(1.12, 0.07, 0.165, WOOD[i % 3], 0, Y + Math.sin(a) * R * 0.94, Math.cos(a) * R, Q - a); }
  for (const k of [-1, 1]) s.add(new THREE.CylinderGeometry(R, R, 0.06, 14, 1, false, 0, Math.PI), WOOD[1], k * 0.52, Y, 0, 0, 0, Q);
  for (const x of [-0.565, -0.27, 0.27, 0.565]) { const w = Math.abs(x) > 0.5 ? 0.07 : 0.1; for (let i = 0; i < 9; i++) { const a = ((i + 0.5) / 9) * Math.PI; s.box(w, 0.045, 0.145, Math.abs(x) > 0.5 ? DEEP : GOLD, x, Y + Math.sin(a) * (R + 0.035), Math.cos(a) * (R + 0.05), Q - a); if (w > 0.08 && i % 2 === 0) s.ball(0.026, PALE, x, Y + Math.sin(a) * (R + 0.065), Math.cos(a) * (R + 0.08)); } }
  for (const k of [-1, 1]) s.box(1.2, 0.06, 0.05, GOLD, 0, 0.565, k * 0.365);
  // Lock plate with a keyhole.
  return s.box(0.26, 0.28, 0.06, GOLD, 0, 0.53, 0.39).box(0.2, 0.22, 0.07, PALE, 0, 0.53, 0.395).tube(0.034, 0.02, INSIDE, 0, 0.555, 0.435).box(0.026, 0.09, 0.02, INSIDE, 0, 0.51, 0.435);
}
const can = (s, dark) => { const c = dark ? '#4B5F3A' : '#5F7A49'; s.box(0.76, 0.34, 0.44, c, 0, 0.2, 0); for (const k of [-1, 1]) { s.box(0.05, 0.38, 0.48, '#3E4E30', k * 0.37, 0.2, 0); for (const x of [-0.18, 0.18]) s.box(0.04, 0.28, 0.03, '#7C9A5F', x, 0.2, k * 0.225); } return s.box(0.8, 0.05, 0.5, '#3E4E30', 0, 0.035, 0).box(0.2, 0.13, 0.02, '#F2C94C', 0, 0.2, 0.232); };
const canLid = (s) => s.box(0.8, 0.09, 0.5, '#7C9A5F', 0, 0.41, 0).box(0.7, 0.04, 0.4, '#93B274', 0, 0.47, 0).box(0.3, 0.03, 0.05, IRON, 0, 0.54, 0).box(0.03, 0.07, 0.05, IRON, 0.14, 0.51, 0).box(0.03, 0.07, 0.05, IRON, -0.14, 0.51, 0).box(0.1, 0.16, 0.04, IRON, 0.26, 0.36, 0.25).box(0.1, 0.16, 0.04, IRON, -0.26, 0.36, 0.25);
function drop(s, h) {
  s.box(1.36, h, 1.36, '#2F78C4', 0, h / 2 + 0.06, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(0.18, h + 0.1, 0.18, GOLD, x * 0.66, h / 2 + 0.06, z * 0.66);
  for (const k of [-1, 1]) { s.box(1.5, 0.14, 0.12, GOLD, 0, 0.1, k * 0.68).box(0.12, 0.14, 1.5, GOLD, k * 0.68, 0.1, 0); for (const x of [-0.32, 0, 0.32]) s.box(0.05, h - 0.12, 0.04, '#1F5C9C', x, h / 2 + 0.06, k * 0.69).box(0.04, h - 0.12, 0.05, '#1F5C9C', k * 0.69, h / 2 + 0.06, x); }
  return s;
}

export const CHESTS = {
  chest: (s) => lid(trunk(s)),
  chestOpen: (s) => {
    hinged(trunk(s), 0.55, -0.36, -1.75, lid).box(1.0, 0.05, 0.58, DEEP, 0, 0.36, 0);
    // What is left at the bottom: a heap of coins and a gem or two.
    for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26); s.add(new THREE.CylinderGeometry(0.062, 0.062, 0.022, 8), [GOLD, PALE, DEEP][i % 3], Math.sin(a) * r * 0.42, 0.46 - r * 0.07 + (i % 3) * 0.012, Math.cos(a) * r * 0.22, (i % 5) * 0.2 - 0.4, 0, (i % 4) * 0.2 - 0.3); }
    return s.ball(0.065, '#49D6F2', 0.22, 0.49, 0.06, 1, 0.8, 1, 0).ball(0.055, '#F0563C', -0.24, 0.48, -0.03, 1, 0.8, 1, 0);
  },
  ammobox: (s) => canLid(can(s)),
  ammoboxOpen: (s) => { hinged(can(s, true), 0.38, -0.24, -1.6, canLid).box(0.66, 0.04, 0.36, '#1C2218', 0, 0.36, 0); for (let i = 0; i < 6; i++) s.post(0.03, 0.09, '#D9A23C', -0.25 + i * 0.1, 0.4, (i % 2) * 0.12 - 0.06, 0.02, 6); return s; },
  supply: (s) => { drop(s, 0.94).box(1.5, 0.14, 1.5, GOLD, 0, 1.05, 0).box(1.2, 0.08, 1.2, '#3F8FDE', 0, 1.14, 0); for (const k of [-1, 1]) s.box(0.5, 0.5, 0.06, '#F4F6F8', 0, 0.56, k * 0.71).ball(0.15, GOLD, 0, 0.56, k * 0.74, 1, 1, 0.3, 0); return s.ring(0.14, 0.035, IRON, 0, 1.28, 0); },
  supplyOpen: (s) => { drop(s, 0.62).box(1.2, 0.05, 1.2, '#152231', 0, 0.68, 0); return s.box(1.5, 0.12, 1.5, GOLD, 0.35, 0.62, -0.95, -1.15).box(1.2, 0.08, 1.2, '#3F8FDE', 0.35, 0.66, -1.02, -1.15); },
};
