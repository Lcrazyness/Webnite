// Every held, worn and found object, built in code. Long things point along +Z from the grip.
import * as THREE from 'three';
import { CHESTS } from './chests.js';
import { GUNS } from './guns.js';
import { plaza } from './plaza.js';
import { Shapes } from './shapes.js';
import { VEHICLES, wheel, WHEELS } from './vehicles.js';
import { BACKS, GLIDERS, HEALS, LOOT, PICKS } from './wares.js';
import { outlineMaterial, toonMaterial } from './toon.js';

/** Where the left hand holds every gun, in metres ahead of the right. */
export const FOREGRIP = 0.23;
const Q = Math.PI / 2, IRON = '#39424C', DARK = '#22282F', STEEL = '#8E9BA8', BRASS = '#D09A3A', GLASS = '#7FE0F2';

/* ---- Things standing in the world ---- */
const PROPS = {
  ...CHESTS, ...LOOT,
  balloon: (s) => s.ball(1.7, '#F2F6FA', 0, 4.6, 0, 1, 1.12, 1, 2).ball(1.72, '#E84D4D', 0, 4.6, 0, 1.0, 0.3, 1.0, 2).post(0.03, 2.2, DARK, 0.5, 2, 0.5).post(0.03, 2.2, DARK, -0.5, 2, -0.5),
  airship: (s) => {
    s.ball(5.2, '#E8542F', 0, 8, 0, 1, 0.9, 2.5, 3).ball(5.3, '#FFF1D6', 0, 8, 0, 1.0, 0.92, 1.2, 3).ball(5.36, '#2F6FB8', 0, 8, 0, 1.0, 0.93, 0.42, 3);
    s.box(4, 1.7, 10, '#A9683A', 0, 0.6, 0).box(4.5, 0.4, 10.6, '#7A4A28', 0, 1.5, 0).box(3.6, 0.9, 8.6, '#7A4A28', 0, -0.5, 0).box(4.7, 0.18, 10.8, BRASS, 0, 1.75, 0);
    for (const x of [-1.9, 1.9]) for (const z of [-4, 0, 4]) s.box(0.12, 3, 0.12, DARK, x, 3, z);
    for (const k of [-1, 1]) s.box(3.4, 0.2, 2.6, '#2F6FB8', k * 5.4, 8, -10.5).tube(0.9, 1.4, BRASS, k * 3.4, 0.6, -3.4).box(0.16, 3, 0.3, DARK, k * 3.4, 0.6, -4.3).box(3, 0.16, 0.3, DARK, k * 3.4, 0.6, -4.3);
    return s.box(0.2, 5, 2.6, '#2F6FB8', 0, 12, -10.5);
  },
  // A plain person, for players too far away to need a real model.
  figure: (s) => s.box(0.34, 0.55, 0.22, '#FFFFFF', 0, 1.15, 0).ball(0.15, '#E3AE86', 0, 1.6, 0).box(0.32, 0.1, 0.3, '#4B3A2F', 0, 1.72, 0).box(0.13, 0.85, 0.16, '#3B4654', 0.1, 0.44, 0.06, 0.12).box(0.13, 0.85, 0.16, '#3B4654', -0.1, 0.44, -0.06, -0.12).box(0.1, 0.5, 0.12, '#E9E4D8', 0.22, 1.18, 0.08, -0.7).box(0.1, 0.5, 0.12, '#E9E4D8', -0.22, 1.18, 0.08, -0.7),
  figureGun: (s) => s.box(0.06, 0.09, 0.6, DARK, 0, 1.16, 0.34),
};

PROPS.tower = (s) => s.post(1.7, 0.22, IRON, 0, 0.11, 0, 1.9, 8).post(1.2, 0.18, '#2E6FC4', 0, 0.3, 0, 1.4, 8).post(0.32, 2.6, STEEL, 0, 1.6, 0, 0.42, 8).ring(0.75, 0.09, '#FFD23C', 0, 3.1, 0, Q).ball(0.42, GLASS, 0, 3.1, 0, 1, 1, 1, 2).box(0.8, 0.6, 0.2, '#2E6FC4', 0, 1.2, 0.42, -0.3).box(0.64, 0.42, 0.06, GLASS, 0, 1.24, 0.52, -0.3);
PROPS.plaza = plaza;
VEHICLES.carWheel = (s, c) => wheel(s, WHEELS.car, c); VEHICLES.truckWheel = (s, c) => wheel(s, WHEELS.truck, c);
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
