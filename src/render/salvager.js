// Loads salvager models and makes drawable copies that share geometry.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { outlineMaterial, toonMaterial } from './toon.js';

export const SALVAGERS = {
  odile: 'Odile Varga',
  bartholomew: 'Bartholomew Kest',
  juno: 'Juno Amadi',
  tobin: 'Tobin Lund',
  wren: 'Wren Calloway',
  skip: 'Skip Plantain',
};

/** Skin tones, so outfit colours never change a face. */
const SKINS = { odile: ['#C98B5E', '#B4714A'], bartholomew: ['#D9A27E', '#C57F61'], juno: ['#7C4A33', '#643827'], tobin: ['#EBBE98', '#DA9576'], wren: ['#B9744F', '#BC5F4A'], skip: ['#FFF6D8', '#FFF0B0'] };
/** How much further back a round body carries its back bling, in metres. */
export const BACK_ROOM = { skip: 0.055 };
const sources = new Map();

/** Only the character's own arm surfaces, for first person. The full model stays whole. */
function armOnlyGeometry(skin) {
  const source = skin.geometry, indices = source.index?.array;
  const skinIndex = source.getAttribute('skinIndex'), skinWeight = source.getAttribute('skinWeight');
  if (!skinIndex || !skinWeight) return null;
  const armBones = new Set();
  skin.skeleton.bones.forEach((bone, i) => {
    if (/(?:clavicle|upperArm|foreArm|hand|index|fingers|thumb)[LR]$/.test(bone.name)) armBones.add(i);
  });
  if (!armBones.size) return null;
  const vertices = indices ?? Array.from({ length: source.getAttribute('position').count }, (_, i) => i);
  const keep = [];
  const armShare = (vertex) => {
    let amount = 0;
    for (let j = 0; j < skinIndex.itemSize; j++) {
      if (armBones.has(skinIndex.getComponent(vertex, j))) amount += skinWeight.getComponent(vertex, j);
    }
    return amount;
  };
  // The limbs are separate weighted surfaces inside the shared character mesh.
  // The threshold includes blended shoulder vertices but excludes the torso.
  for (let i = 0; i + 2 < vertices.length; i += 3) {
    const a = vertices[i], b = vertices[i + 1], c = vertices[i + 2];
    if (Math.min(armShare(a), armShare(b), armShare(c)) >= 0.65) keep.push(a, b, c);
  }
  if (!keep.length) return null;
  const geometry = source.clone();
  geometry.setIndex(keep);
  geometry.clearGroups();
  geometry.computeBoundingSphere();
  return geometry;
}


/** @param {string} name @param {THREE.LoadingManager} [manager] */
export async function loadSalvager(name, manager) {
  // The one-file build carries its models inside the page.
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(window.WEBNITE_MODELS?.[name] ?? `${import.meta.env.BASE_URL}assets/models/${name}.glb`);
  sources.set(name, gltf.scene);
}

/** @returns {{model: THREE.Object3D, setFade: (k: number) => void}} */
export function createSalvager(name, style = null) {
  const model = clone(sources.get(name));
  const material = toonMaterial({ character: true, style: style ? { ...style, skins: SKINS[name] } : null });
  const ink = outlineMaterial({ fade: material.userData.fade });
  const bodyMeshes = [];
  const skins = [];
  model.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); });
  for (const skin of skins) {
    skin.material = material;
    skin.castShadow = skin.receiveShadow = true;
    skin.frustumCulled = false;
    const hull = new THREE.SkinnedMesh(skin.geometry, ink);
    hull.bind(skin.skeleton, skin.bindMatrix);
    hull.position.copy(skin.position); hull.quaternion.copy(skin.quaternion); hull.scale.copy(skin.scale);
    hull.frustumCulled = false;
    skin.parent.add(hull);
    bodyMeshes.push(skin, hull);
  }
  let hidden = false;
  /** In first person the body cannot be seen, but still throws its shadow. */
  const setFirstPerson = (on) => {
    if (hidden === !!on) return;
    hidden = !!on;
    model.traverse((o) => {
      if (!o.isMesh || o.userData.stays) return;
      if (hidden) { o.userData.was = [o.material, o.visible]; if (o.castShadow) o.material = shadowOnly; else o.visible = false; } else if (o.userData.was) { [o.material, o.visible] = o.userData.was; o.userData.was = null; }
    });
  };
  return { model, bodyMeshes, setFirstPerson, setFade: (k) => { material.userData.fade.value = k; model.visible = k > 0.02; } };
}
const shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

/** Arms and hands alone, on the whole skeleton. */
export function createArms(name, style = null) {
  const model = clone(sources.get(name)), material = toonMaterial({ character: true, style: style ? { ...style, skins: SKINS[name] } : null }), ink = outlineMaterial({ width: 0.0024 }), skins = [], made = [];
  model.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); });
  for (const skin of skins) {
    if (!armShapes.has(skin.geometry)) armShapes.set(skin.geometry, armOnlyGeometry(skin));
    skin.geometry = armShapes.get(skin.geometry) ?? skin.geometry; skin.material = material; skin.frustumCulled = false; skin.castShadow = skin.receiveShadow = false;
    const hull = new THREE.SkinnedMesh(skin.geometry, ink); hull.bind(skin.skeleton, skin.bindMatrix);
    hull.position.copy(skin.position); hull.quaternion.copy(skin.quaternion); hull.scale.copy(skin.scale); hull.frustumCulled = false; skin.parent.add(hull);
    made.push(skin);
  }
  return { model, meshes: made, dispose: () => { material.dispose(); ink.dispose(); for (const m of made) m.skeleton.dispose(); } };
}
const armShapes = new Map();
