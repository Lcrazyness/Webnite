// The camera lens of high detail mode. The scene is drawn into a picture with its depth, then: shade gathers in corners,
// bright things glow, and the colours are developed like film.
import * as THREE from 'three';

const QUAD = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = /* glsl */`
uniform sampler2D uDepth; uniform vec2 uClip, uLens; varying vec2 at;
float away(vec2 p) { float d = texture2D(uDepth, p).r * 2.0 - 1.0; return 2.0 * uClip.x * uClip.y / (uClip.y + uClip.x - d * (uClip.y - uClip.x)); }
vec3 place(vec2 p) { float z = away(p); return vec3((p * 2.0 - 1.0) * uLens * z, -z); }`;
const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader, uniforms, depthTest: false, depthWrite: false });
const target = (options = {}) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, ...options });

/** Draw a second scene over the first, never cut by its depth. */
export function drawOver(renderer, { scene, camera }) {
  const clear = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
  renderer.clearDepth(); renderer.render(scene, camera);
  renderer.autoClear = clear; renderer.shadowMap.autoUpdate = shadows;
}

export class Lens {
  constructor(renderer) {
    this.renderer = renderer;
    this.picture = target({ depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    this.shade = target(); this.glow = target(); this.spare = target();
    const depth = { uDepth: { value: this.picture.depthTexture }, uClip: { value: new THREE.Vector2() }, uLens: { value: new THREE.Vector2() } }; this.depth = depth;
    this.corners = pass(/* glsl */`${DEPTH}
      uniform vec2 uSize;
      void main() {
        // Start from the middle of a pixel. Between two pixels the neighbours can be the same one, which bends the slope.
        vec2 mid = (floor(at * uSize) + 0.5) / uSize; vec3 p = place(mid); if (-p.z > 160.0) { gl_FragColor = vec4(1.0, -p.z, 0.0, 1.0); return; }
        // The nearer neighbour on each side gives the slope, so edges do not smear.
        vec2 e = 1.0 / uSize; vec3 l = p - place(mid - vec2(e.x, 0.0)), r = place(mid + vec2(e.x, 0.0)) - p, d = p - place(mid - vec2(0.0, e.y)), u = place(mid + vec2(0.0, e.y)) - p;
        vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
        float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, sum = 0.0, reach = 1.1;
        for (int i = 0; i < 14; i++) {
          float k = (float(i) + 0.5) / 14.0, a = spin + float(i) * 2.39996; vec2 q = mid + vec2(cos(a), sin(a)) * sqrt(k) * min(reach / -p.z, 0.4) / uLens * 0.5;
          vec3 v = place(q) - p; float m = dot(v, v); sum += max(dot(v, n) - 0.02 - 0.002 * -p.z, 0.0) / (m + 0.05) * clamp(1.0 - m / (reach * reach * 1.6), 0.0, 1.0);
        }
        gl_FragColor = vec4(mix(pow(clamp(1.0 - sum * 0.17, 0.0, 1.0), 1.5), 1.0, smoothstep(90.0, 160.0, -p.z)), -p.z, 0.0, 1.0);
      }`, { ...depth, uSize: { value: new THREE.Vector2() } });
    this.bright = pass('uniform sampler2D uPicture; varying vec2 at; void main() { vec3 c = min(texture2D(uPicture, at).rgb, vec3(8.0)); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(0.95, 1.9, l), 1.0); }', { uPicture: { value: this.picture.texture } });
    this.blur = pass(/* glsl */`uniform sampler2D uPicture; uniform vec2 uStep; varying vec2 at;
      void main() { vec3 c = vec3(0.0); float w = 0.0; for (int i = -7; i <= 7; i++) { float k = exp(-float(i * i) / 18.0); c += texture2D(uPicture, at + uStep * float(i)).rgb * k; w += k; } gl_FragColor = vec4(c / w, 1.0); }`, { uPicture: { value: null }, uStep: { value: new THREE.Vector2() } });
    this.develop = pass(/* glsl */`${DEPTH}
      uniform sampler2D uPicture, uShade, uGlow; uniform vec2 uSize; uniform float uAir;
      vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      void main() {
        vec3 c = texture2D(uPicture, at).rgb; float z = away(at), sum = 0.0, w = 0.0;
        for (int i = -2; i <= 1; i++) for (int j = -2; j <= 1; j++) { vec2 s = texture2D(uShade, at + (vec2(i, j) + 0.5) * uSize).rg; float k = exp(-abs(s.g - z) / (0.15 + z * 0.02)) + 0.0001; sum += s.r * k; w += k; }
        c *= mix(vec3(0.02, 0.03, 0.05) + 0.97 * sum / w, vec3(1.0), 0.08);
        c = c * uAir + texture2D(uGlow, at).rgb * 0.32;
        c = film(c); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 1.02);
        vec2 v = at - 0.5; c *= 1.0 - dot(v, v) * 0.32;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      }`, { ...depth, uPicture: { value: this.picture.texture }, uShade: { value: this.shade.texture }, uGlow: { value: this.glow.texture }, uSize: { value: new THREE.Vector2() }, uAir: { value: 1 } });
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.size = new THREE.Vector2();
  }

  #resize() {
    const { x, y } = this.renderer.getDrawingBufferSize(this.size); if (this.picture.width === x && this.picture.height === y) return;
    const half = [Math.ceil(x / 2), Math.ceil(y / 2)], small = [Math.ceil(x / 5), Math.ceil(y / 5)];
    this.picture.setSize(x, y); this.shade.setSize(...half); this.glow.setSize(...small); this.spare.setSize(...small);
    this.corners.uniforms.uSize.value.set(x, y); this.develop.uniforms.uSize.value.set(1 / half[0], 1 / half[1]); this.small = small;
  }

  #draw(material, to) { this.quad.material = material; this.renderer.setRenderTarget(to); this.renderer.render(this.quad, this.camera); }

  render(scene, camera, under, over = null) {
    const { renderer, depth, blur } = this, auto = renderer.info.autoReset; this.#resize();
    renderer.info.autoReset = false; renderer.info.reset();
    renderer.setRenderTarget(this.picture); renderer.render(scene, camera);
    const t = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom; depth.uClip.value.set(camera.near, camera.far); depth.uLens.value.set(t * camera.aspect, t);
    const shadows = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    this.#draw(this.corners, this.shade); if (over) { renderer.setRenderTarget(this.picture); drawOver(renderer, over); } this.#draw(this.bright, this.glow);
    for (const wide of [1, 2.4]) { blur.uniforms.uPicture.value = this.glow.texture; blur.uniforms.uStep.value.set(wide / this.small[0], 0); this.#draw(blur, this.spare); blur.uniforms.uPicture.value = this.spare.texture; blur.uniforms.uStep.value.set(0, wide / this.small[1]); this.#draw(blur, this.glow); }
    this.develop.uniforms.uAir.value = under ? 1.15 : 0.92; this.#draw(this.develop, null);
    renderer.shadowMap.autoUpdate = shadows; renderer.info.autoReset = auto;
  }

  dispose() { this.picture.depthTexture.dispose(); for (const t of [this.picture, this.shade, this.glow, this.spare]) t.dispose(); for (const m of [this.corners, this.bright, this.blur, this.develop]) m.dispose(); this.quad.geometry.dispose(); }
}
