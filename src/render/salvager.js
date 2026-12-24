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
};

/** Skin tones, so outfit colours never change a face. */
const SKINS = { odile: ['#C98B5E', '#B4714A'], bartholomew: ['#D9A27E', '#C57F61'], juno: ['#7C4A33', '#643827'], tobin: ['#EBBE98', '#DA9576'], wren: ['#B9744F', '#BC5F4A'] };
const sources = new Map();

/**
 * Keep only the character's weighted arm surfaces for an FPS viewmodel.
 * The original skinned mesh remains intact for third-person rendering.
 */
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
  const armMaterial = toonMaterial({ character: true, style: style ? { ...style, skins: SKINS[name] } : null });
  const armInk = outlineMaterial({ fade: armMaterial.userData.fade });
  const bodyMeshes = [], firstPersonMeshes = [];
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

    const geometry = armOnlyGeometry(skin);
    if (!geometry) continue;
    for (const armSurface of [new THREE.SkinnedMesh(geometry, armMaterial), new THREE.SkinnedMesh(geometry, armInk)]) {
      armSurface.bindMode = skin.bindMode;
      armSurface.bind(skin.skeleton, skin.bindMatrix);
      armSurface.position.copy(skin.position); armSurface.quaternion.copy(skin.quaternion); armSurface.scale.copy(skin.scale);
      armSurface.frustumCulled = false;
      armSurface.castShadow = false; armSurface.receiveShadow = false;
      armSurface.visible = false;
      skin.parent.add(armSurface);
      firstPersonMeshes.push(armSurface);
    }
  }
  let firstPerson = false;
  const setFirstPerson = (on) => {
    firstPerson = !!on;
    for (const mesh of bodyMeshes) mesh.visible = !firstPerson;
    for (const mesh of firstPersonMeshes) mesh.visible = firstPerson;
    material.userData.fade.value = firstPerson ? 0 : 1;
    armMaterial.userData.fade.value = 1;
    model.visible = true;
  };
  const setFade = (k) => {
    material.userData.fade.value = firstPerson ? 0 : k;
    model.visible = firstPerson || k > 0.02;
  };
  return { model, bodyMeshes, firstPersonMeshes, setFirstPerson, setFade };
}
