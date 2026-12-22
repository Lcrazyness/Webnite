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

const sources = new Map();

/** @param {string} name @param {THREE.LoadingManager} [manager] */
export async function loadSalvager(name, manager) {
  // The one-file build carries its models inside the page.
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(window.WEBNITE_MODELS?.[name] ?? `${import.meta.env.BASE_URL}assets/models/${name}.glb`);
  sources.set(name, gltf.scene);
}

/** @returns {{model: THREE.Object3D, setFade: (k: number) => void}} */
export function createSalvager(name) {
  const model = clone(sources.get(name));
  const material = toonMaterial({ character: true });
  const ink = outlineMaterial({ fade: material.userData.fade });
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
  }
  return { model, setFade: (k) => { material.userData.fade.value = k; model.visible = k > 0.02; } };
}
