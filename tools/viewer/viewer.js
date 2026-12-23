// Developer page for looking at models: /viewer.html?who=odile,juno&turn=30&focus=head
import * as THREE from 'three';
import { createSalvager, loadSalvager, SALVAGERS } from '../../src/render/salvager.js';
import { toonMaterial } from '../../src/render/toon.js';

const q = new URLSearchParams(location.search);
const names = (q.get('who') ?? Object.keys(SALVAGERS).join(',')).split(',');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.shadowMap.enabled = true;
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#9DB3B8');
const sun = new THREE.DirectionalLight('#fff0d8', 2.6);
sun.position.set(2.5, 4, 4); sun.castShadow = true;
sun.shadow.normalBias = 0.02; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
scene.add(sun, new THREE.HemisphereLight('#bcd3dc', '#5b5048', 1.5));
const plane = new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2);
plane.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(0.35), 3));
const floor = new THREE.Mesh(plane, toonMaterial());
floor.receiveShadow = true;
scene.add(floor);
const actors = [];
for (const [i, n] of names.entries()) {
  await loadSalvager(n);
  const s = createSalvager(n);
  s.model.position.x = (i - (names.length - 1) / 2) * 1.05;
  s.model.rotation.y = THREE.MathUtils.degToRad(+(q.get('turn') ?? 0));
  scene.add(s.model);
  actors.push(s);
}
const head = q.get("focus") === "head";
const camera = new THREE.PerspectiveCamera(head ? 20 : 30, innerWidth / innerHeight, 0.1, 50);
camera.position.set(0, head ? 1.68 : 1.15, head ? 2.1 * names.length ** .5 : 4.6);
camera.lookAt(0, head ? 1.64 : 0.92, 0);
renderer.setAnimationLoop(() => renderer.render(scene, camera));
window.viewerReady = true;
