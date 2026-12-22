// Renderer, lights, sky and the shadow that follows the player.
import * as THREE from 'three';

const HAZE = '#9DB3B8', DEEP = '#1F5F68';

export class Stage {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.info.autoReset = true;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(HAZE, 30, 120);
    this.scene.add(new THREE.HemisphereLight('#BCD3DC', '#85776A', 2.25));
    this.sky = sky();
    this.scene.add(this.sky);
    this.under = false;
    this.sun = new THREE.DirectionalLight('#FFF0D8', 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.bias = -0.0004;
    Object.assign(this.sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 70 });
    this.scene.add(this.sun, this.sun.target);
    this.scale = 1;
  }

  /** Keep the shadow area around the player, moving in whole texels so edges do not shimmer. */
  follow(p) {
    const texel = 36 / 2048 * 8, snap = (x) => Math.round(x / texel) * texel;
    this.sun.target.position.set(snap(p.x), snap(p.y), snap(p.z));
    this.sun.position.copy(this.sun.target.position).add(new THREE.Vector3(14, 26, 10));
  }

  resize(camera) {
    const ratio = Math.min(devicePixelRatio, 1.5) * this.scale;
    if (this.renderer.getPixelRatio() !== ratio) this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }

  /** Below the surface the world closes in and turns teal. */
  dive(under) {
    if (under === this.under) return;
    this.under = under;
    this.sky.visible = !under;
    const tint = under ? DEEP : HAZE;
    this.scene.background = under ? new THREE.Color(tint) : null;
    this.scene.fog.color.set(tint);
    this.scene.fog.near = under ? 2 : 30;
    this.scene.fog.far = under ? 30 : 120;
  }

  render(camera) {
    this.sky.position.copy(camera.position); 
    this.renderer.render(this.scene, camera);
  }
}

function sky() {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { low: { value: new THREE.Color(HAZE) }, mid: { value: new THREE.Color('#7E9FA8') }, high: { value: new THREE.Color('#4F7A86') } },
    vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // Flat bands, like ink rolled onto a block.
    fragmentShader: 'varying vec3 at; uniform vec3 low, mid, high; void main() { float h = normalize(at).y; vec3 c = h < 0.10 ? low : h < 0.19 ? mix(low, mid, 0.5) : h < 0.34 ? mid : h < 0.55 ? mix(mid, high, 0.5) : high; gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}',
  }));
  dome.frustumCulled = false;
  dome.renderOrder = 10; // Last, so only uncovered pixels are painted.
  return dome;
}
