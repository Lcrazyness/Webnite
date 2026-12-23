// Renderer, lights, sky and the shadow that follows the player.
import * as THREE from 'three';

const DEEP = '#1F5F68', SHADOW = 36;
/** The harbor keeps its misty print look; the island is bright and clear. */
const LOOKS = {
  harbor: { haze: '#9DB3B8', mid: '#7E9FA8', high: '#4F7A86', near: 30, far: 120, sky: '#BCD3DC', ground: '#85776A', fill: 2.25, sun: '#FFF0D8', power: 2.6, shadow: 36 },
  island: { haze: '#F6CDBB', mid: '#C3AFDC', high: '#5C82D8', near: 110, far: 580, sky: '#F4E6F2', ground: '#A58A74', fill: 2.4, sun: '#FFE2B4', power: 3.0, shadow: 64 },
  dusk: { haze: '#FF9FC0', mid: '#C763C8', high: '#35287F', near: 26, far: 95, sky: '#F3C4F2', ground: '#5A4690', fill: 2.5, sun: '#FFD0A0', power: 2.7, shadow: 36 },
  storm: { haze: '#6B3FA8', mid: '#50309A', high: '#2A1A66', near: 8, far: 150, sky: '#C9A8FF', ground: '#5A4A80', fill: 2.1, sun: '#E8D0FF', power: 1.5, shadow: 64 },
};

const SUN = new THREE.Vector3();
export class Stage {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.info.autoReset = true;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#9DB3B8', 30, 120);
    this.fill = new THREE.HemisphereLight('#BCD3DC', '#85776A', 2.25);
    this.scene.add(this.fill);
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
    this.scale = 1; this.most = 1.5; this.far = 1; this.drawn = 0;
    this.look('harbor');
  }

  /** Change light, sky and fog. */
  look(name) {
    if (this.lookName === name) return;
    this.lookName = name;
    const l = this.now = LOOKS[name], u = this.sky.material.uniforms, cam = this.sun.shadow.camera, half = l.shadow / 2;
    u.soft.value = name === 'harbor' ? 0 : 1; u.low.value.set(l.haze); u.mid.value.set(l.mid); u.high.value.set(l.high);
    this.scene.fog.color.set(l.haze); this.scene.fog.near = l.near * this.#far(); this.scene.fog.far = l.far * this.#far();
    this.fill.color.set(l.sky); this.fill.groundColor.set(l.ground); this.fill.intensity = l.fill;
    this.sun.color.set(l.sun); this.sun.intensity = l.power;
    Object.assign(cam, { left: -half, right: half, top: half, bottom: -half, far: 40 + l.shadow }); cam.updateProjectionMatrix();
    this.sun.shadow.normalBias = 0.035 * (l.shadow / SHADOW);
    this.under = null; this.dive(false);
  }

  #far() { return this.lookName === 'island' ? this.far : 1; }
  /** Bring the haze closer, 0 to 1, so there is less to draw. */
  distance(k) { if (this.far === k) return; this.far = k; const name = this.lookName; this.lookName = null; this.look(name); }

  /** 0 off, 1 low, 2 high. */
  shadows(level) {
    const size = level === 2 ? 2048 : 1024;
    this.sun.castShadow = level > 0;
    if (this.sun.shadow.mapSize.x !== size) { this.sun.shadow.mapSize.set(size, size); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
  }

  /** Keep the shadow area around the player, moving in whole texels so edges do not shimmer. */
  follow(p) {
    const texel = this.now.shadow / 2048 * 8, snap = (x) => Math.round(x / texel) * texel;
    this.sun.target.position.set(snap(p.x), snap(p.y), snap(p.z));
    this.sun.position.copy(this.sun.target.position).add(SUN.set(14, 26, 10).multiplyScalar(this.now.shadow / SHADOW));
  }

  resize(camera) {
    const ratio = Math.min(devicePixelRatio, this.most) * this.scale;
    const key = `${ratio} ${innerWidth} ${innerHeight}`;
    // Changing the size empties the canvas, so only do it when needed, and draw at once afterwards.
    if (this.sized !== key) { this.sized = key; this.fresh = true; if (this.renderer.getPixelRatio() !== ratio) this.renderer.setPixelRatio(ratio); this.renderer.setSize(innerWidth, innerHeight, false); }
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }

  /** Below the surface the world closes in and turns teal. */
  dive(under) {
    if (under === this.under) return;
    this.under = under;
    this.sky.visible = !under;
    const tint = under ? DEEP : this.now.haze;
    this.scene.background = under ? new THREE.Color(tint) : null;
    this.scene.fog.color.set(tint);
    this.scene.fog.near = under ? 2 : this.now.near * this.#far();
    this.scene.fog.far = under ? 30 : this.now.far * this.#far();
  }

  /**
   * True while the graphics card still has two pictures to finish. Without this a slow one collects a queue
   * of frames that grows to seconds of delay and gigabytes of memory, until the tab dies.
   */
  #behind() {
    const gl = this.renderer.getContext(), queue = this.queue ??= [];
    while (queue.length && gl.getSyncParameter(queue[0], gl.SYNC_STATUS) === gl.SIGNALED) gl.deleteSync(queue.shift());
    if (queue.length >= 2 && performance.now() - this.sent < 3000) return true;
    if (queue.length > 4) gl.deleteSync(queue.shift());
    this.sent = performance.now();
    return false;
  }

  render(camera) {
    if (this.#behind() && !this.fresh) return;
    this.fresh = false;
    this.sky.position.copy(camera.position); 
    this.renderer.render(this.scene, camera); this.drawn++;
    const gl = this.renderer.getContext(), sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (sync) this.queue.push(sync); gl.flush();
  }
}

function sky() {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1300, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { soft: { value: 0 }, low: { value: new THREE.Color('#9DB3B8') }, mid: { value: new THREE.Color('#7E9FA8') }, high: { value: new THREE.Color('#4F7A86') } },
    vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // Flat bands, like ink rolled onto a block.
    fragmentShader: 'varying vec3 at; uniform vec3 low, mid, high; uniform float soft; void main() { float h = normalize(at).y; vec3 c = soft > 0.5 ? mix(mix(low, mid, smoothstep(0.0, 0.2, h)), high, smoothstep(0.12, 0.75, h)) : h < 0.06 ? low : h < 0.13 ? mix(low, mid, 0.5) : h < 0.28 ? mid : h < 0.5 ? mix(mid, high, 0.5) : high; gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}',
  }));
  dome.frustumCulled = false;
  dome.renderOrder = 10; // Last, so only uncovered pixels are painted.
  return dome;
}
