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
};

/** Skin tones, so outfit colours never change a face. */
const SKINS = { odile: ['#C98B5E', '#B4714A'], bartholomew: ['#D9A27E', '#C57F61'], juno: ['#7C4A33', '#643827'], tobin: ['#EBBE98', '#DA9576'] };
const sources = new Map();

/** @param {string} name @param {THREE.LoadingManager} [manager] */
export async function loadSalvager(name, manager) {
  // The one-file build carries its models inside the page.
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(window.WEBNITE_MODELS?.[name] ?? `${import.meta.env.BASE_URL}assets/models/${name}.glb`);
  sources.set(name, gltf.scene);
}

/** @returns {{model: THREE.Object3D, bodyMeshes: THREE.SkinnedMesh[], setFade: (k: number) => void}} */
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
  const setFade = (k) => { material.userData.fade.value = k; };
  return { model, bodyMeshes, setFade };
}
