// The print look: three light bands, faint paper grain and ink outlines.
import * as THREE from 'three';
import { lite, onInk, onLite } from './lite.js';
import { GROUND, PARTS, surfaces, WORLD } from './surfaces.js';

// Sampled from facing away (left) to facing the light (right). Faces turned away get no
// direct light at all, so they match cast shadows exactly and shadow edges cannot leak.
const bands = new THREE.DataTexture(new Uint8Array([0, 0, 150, 255]), 4, 1, THREE.RedFormat);
bands.minFilter = bands.magFilter = THREE.NearestFilter;
bands.needsUpdate = true;
/** High detail mode: light that falls off smoothly instead of in bands. */
const smooth = new THREE.DataTexture(Uint8Array.from({ length: 256 }, (_, i) => Math.max(0, i - 128) * 2), 256, 1, THREE.RedFormat);
smooth.minFilter = smooth.magFilter = THREE.LinearFilter; smooth.needsUpdate = true;

// Surfaces rise and fall with their picture, and catch the sun and the sky.
const RELIEF = /* glsl */`
vec3 relief(vec3 at, vec3 n, float h, float deep, float face) {
  vec3 sx = dFdx(at), sy = dFdy(at), a = cross(sy, n), b = cross(n, sx); float det = dot(sx, a) * face;
  vec3 g = sign(det) * (dFdx(h) * a + dFdy(h) * b) * deep;
  g /= max(abs(det), 1e-9); g *= min(1.0, 0.55 / max(length(g), 1e-4)); // No steeper than a worn edge, or lines crawl.
  return normalize(n - g);
}`;
const SHINE = /* glsl */`
  #if NUM_DIR_LIGHTS > 0
  {
    vec3 eye = normalize(vViewPosition), sun = directionalLights[0].direction, half_ = normalize(eye + sun), up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
    float lit = clamp(dot(reflectedLight.directDiffuse, vec3(0.333)) / max(dot(diffuseColor.rgb, vec3(0.333)), 0.03), 0.0, 1.4), edge = pow(1.0 - max(dot(normal, eye), 0.0), 4.0);
    outgoingLight += directionalLights[0].color * lit * uGloss * pow(max(dot(normal, half_), 0.0), mix(12.0, 90.0, gloss)) * gloss * 0.55;
    outgoingLight += mix(vec3(0.20, 0.18, 0.16), vec3(0.42, 0.58, 0.82), 0.5 + 0.5 * dot(reflect(-eye, normal), up)) * (edge * 0.45 + gloss * 0.16) * gloss;
    LEAFLIGHT
  }
  #endif`;

const GRAIN = /* glsl */`
float printHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float printNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(printHash(i), printHash(i + vec2(1, 0)), f.x), mix(printHash(i + vec2(0, 1)), printHash(i + vec2(1, 1)), f.x), f.y);
}`;

const DITHER = /* glsl */`
float ditherAt(vec2 p) {
  vec2 q = floor(mod(p, 4.0));
  float a = mod(q.x + q.y * 2.0, 4.0), b = mod(floor(q.x / 2.0) + floor(q.y / 2.0) * 2.0, 4.0);
  return (a * 4.0 + b + 0.5) / 16.0;
}`;

/**
 * Toon material shared by scenery and characters.
 * @param {{color?: THREE.ColorRepresentation, character?: boolean}} options
 * `surface` is 'ground' (mixed by the `kinds` picture) or 'parts' (one per instance, from `aKind`).
 * `blades` bends in the wind and shrinks away with distance.
 * `leaves` fades out close to the camera.
 * `character` reads the model's style UVs (outline width, glow), adds rim light and can fade.
 */
export function toonMaterial({ color = '#ffffff', character = false, style = null, leaves = false, surface = null, kinds = null, blades = null } = {}) {
  const material = new THREE.MeshToonMaterial({ color, gradientMap: bands, vertexColors: true });
  material.userData.fade = { value: 1 };
  onLite(material, (low, high) => { material.gradientMap = high ? smooth : bands; });
  material.onBeforeCompile = (shader) => {
    const low = lite.on, high = lite.high;
    shader.uniforms.uFade = material.userData.fade;
    if (style) Object.assign(shader.uniforms, { uStyle: { value: new THREE.Vector4(style.hue ?? 0, style.sat ?? 1, style.light ?? 1, style.glow ?? 0) }, uTint: { value: new THREE.Color(style.tint ?? '#ffffff') }, uSkinA: { value: new THREE.Color(style.skins[0]) }, uSkinB: { value: new THREE.Color(style.skins[1]) } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvGlow = ${character ? '1.0 - uv.y' : '0.0'};`);
    if (surface && !low) {
      shader.uniforms.uSurfaces = { value: surfaces() }; if (kinds) shader.uniforms.uKinds = { value: kinds };
      const parts = surface === 'parts', pass = `varying vec3 vWorld, vFace;${parts ? ' varying float vKind;' : ''}\n`;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${pass}${parts ? 'attribute float aKind;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${WORLD}${parts ? '\nvKind = aKind;' : ''}`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${pass}uniform highp sampler2DArray uSurfaces;${kinds ? ' uniform sampler2D uKinds;' : ''}`).replace('#include <color_fragment>', `#include <color_fragment>\n${high ? (parts ? PARTS : GROUND).replace(/\}$/, parts ? 'reliefAt = d; gloss = layer == 7.0 ? 0.75 : layer == 4.0 ? 0.3 : layer == 9.0 ? 0.16 : layer == 6.0 || layer == 3.0 ? 0.1 : 0.2; }' : 'reliefAt = d; gloss = 0.05 + k.a * 0.2; }') : parts ? PARTS : GROUND}`);
    }
    if (blades) {
      Object.assign(shader.uniforms, { uTime: blades.time, uEye: blades.eye });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uEye;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 root = instanceMatrix[3].xyz; transformed *= smoothstep(${blades.reach.toFixed(1)}, ${(blades.reach * 0.62).toFixed(1)}, distance(root.xz, uEye.xz));
        transformed.xz += transformed.y * transformed.y * vec2(sin(uTime * 1.7 + root.x * 0.35 + root.z * 0.2), cos(uTime * 1.3 + root.z * 0.4)) * 0.55;`);
      // Lit like the ground it grows from, on both sides.
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    }
    if (high) shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nfloat reliefAt = 0.5, gloss = ${character ? '0.22' : blades ? '0.08' : '0.3'};\n${RELIEF}`).replace('#include <normal_fragment_begin>', `${character || style ? '' : 'diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2))), diffuseColor.rgb, 0.66) * vec3(0.90, 0.80, 0.78);'}\n#include <normal_fragment_begin>`).replace('#include <normal_fragment_maps>', surface ? `#include <normal_fragment_maps>\nnormal = relief(-vViewPosition, normal, reliefAt, 0.06 * smoothstep(70.0, 12.0, length(vViewPosition)), faceDirection);` : '#include <normal_fragment_maps>');
    if (style) shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uStyle; uniform vec3 uTint, uSkinA, uSkinB;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Outfit colours: turn the hue of cloth and gear, never of skin.
        vec3 cc = diffuseColor.rgb; float skin = min(distance(cc, uSkinA), distance(cc, uSkinB));
        float cloth = smoothstep(0.012, 0.03, skin), a = uStyle.x * 6.2831853, ca = cos(a), sa = sin(a);
        vec3 k = vec3(0.57735); vec3 turned = cc * ca + cross(k, cc) * sa + k * dot(k, cc) * (1.0 - ca);
        float grey = dot(turned, vec3(0.3, 0.55, 0.15));
        turned = max(mix(vec3(grey), turned, uStyle.y) * uStyle.z, 0.0) * uTint;
        diffuseColor.rgb = mix(cc, turned, cloth);`);
    // Leaves right in front of the lens melt away so they never hide the player.
    if (leaves) shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (ditherAt(gl_FragCoord.xy) > smoothstep(2.8, 5.0, length(vViewPosition))) discard;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vGlow;\nuniform float uFade;\n${GRAIN}\n${DITHER}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uFade < 1.0 && ditherAt(gl_FragCoord.xy) > uFade) discard;')
      .replace('#include <opaque_fragment>', `
        ${character ? `
        float rim = 1.0 - max(dot(normalize(vViewPosition), normal), 0.0);
        outgoingLight += diffuseColor.rgb * vec3(0.55, 0.75, 0.80) * step(0.66, rim) * max(normal.y * 0.6 + 0.4, 0.0) * 0.55;
        outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.7, step(0.5, vGlow));` : ''}
        ${high ? SHINE.replace('uGloss', '1.0').replace('LEAFLIGHT', leaves || blades ? 'outgoingLight += diffuseColor.rgb * directionalLights[0].color * pow(max(dot(-eye, sun), 0.0), 3.0) * 0.22;' : '') : ''}
        ${low || high ? '' : `float grain = printNoise(gl_FragCoord.xy * 0.55) * 0.6 + printNoise(gl_FragCoord.xy * vec2(0.05, 0.31)) * 0.4;
        outgoingLight *= 0.955 + 0.09 * grain;`}
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => (lite.on ? 'low-' : lite.high ? 'high-' : '') + (surface ? `toon-${surface}${leaves ? '-leaves' : ''}` : blades ? 'toon-blades' : character ? (style ? 'toon-styled' : 'toon-character') : leaves ? 'toon-leaves' : 'toon-scenery');
  return material;
}

/** Ink hull drawn behind a character. Width stays near-constant on screen, within limits. */
export function outlineMaterial({ width = 0.0052, fade = { value: 1 } } = {}) {
  const ink = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uWidth: { value: width }, uInk: { value: new THREE.Color('#14181C') }, uFade: fade },
    vertexShader: /* glsl */`
      #include <common>
      #include <skinning_pars_vertex>
      #include <fog_pars_vertex>
      uniform float uWidth;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
        vec3 n = normalize(normalMatrix * objectNormal);
        // Thicker with distance so far-off players keep a readable outline.
        mvPosition.xyz += n * uWidth * uv.x * clamp(-mvPosition.z * 0.30, 0.75, 7.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <fog_pars_fragment>
      uniform vec3 uInk;
      uniform float uFade;
      ${DITHER}
      void main() {
        if (uFade < 1.0 && ditherAt(gl_FragCoord.xy) > uFade) discard;
        gl_FragColor = vec4(uInk, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  onInk(ink);
  return ink;
}
