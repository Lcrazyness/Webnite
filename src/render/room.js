// Draws level boxes as one merged mesh with one set of ink lines.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toonMaterial } from './toon.js';

const TONES = ['#A9A69C', '#C4BFB1', '#85857F', '#A4492A', '#8FB9BF'];

export function buildRoom(level) {
  const group = new THREE.Group(), solids = [], edges = [];
  const colour = new THREE.Color();
  for (const { size, position, rotation, tone } of level.boxes) {
    const at = new THREE.Matrix4().compose(
      new THREE.Vector3(...position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    );
    const box = new THREE.BoxGeometry(...size);
    colour.set(TONES[tone]);
    const tint = new Float32Array(box.attributes.position.count * 3);
    for (let i = 0; i < tint.length; i += 3) colour.toArray(tint, i);
    box.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    edges.push(new THREE.EdgesGeometry(box).applyMatrix4(at));
    solids.push(box.applyMatrix4(at));
  }
  const mesh = new THREE.Mesh(mergeGeometries(solids), toonMaterial());
  mesh.castShadow = mesh.receiveShadow = true;
  const ink = new THREE.LineSegments(mergeGeometries(edges), new THREE.LineBasicMaterial({ color: '#14181C', transparent: true, opacity: 0.75 }));
  group.add(mesh, ink, floorGrid(36), ...level.signs.map(makeSign));
  return group;
}

/** Two-metre squares, so speed is easy to judge. */
function floorGrid(half) {
  const points = [];
  for (let i = -half; i <= half; i += 2) points.push(-half, 0.006, i, half, 0.006, i, i, 0.006, -half, i, 0.006, half);
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#14181C', transparent: true, opacity: 0.16 }));
}

function makeSign({ text, position, yaw }) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
  const font = '700 52px "Trebuchet MS", "Segoe UI", sans-serif';
  c.font = font;
  canvas.width = Math.ceil(c.measureText(text).width) + 56;
  canvas.height = 92;
  c.fillStyle = '#EDE3CC'; c.fillRect(0, 0, canvas.width, canvas.height);
  c.strokeStyle = '#14181C'; c.lineWidth = 8; c.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
  c.font = font; c.fillStyle = '#14181C'; c.textBaseline = 'middle';
  c.fillText(text, 28, 49);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const h = 0.34, sign = new THREE.Mesh(new THREE.PlaneGeometry((h * canvas.width) / canvas.height, h), new THREE.MeshBasicMaterial({ map }));
  sign.position.set(...position);
  sign.rotation.y = yaw;
  return sign;
}
