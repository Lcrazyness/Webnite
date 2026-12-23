// The print look: three light bands, faint paper grain and ink outlines.
import * as THREE from 'three';
import { lite, onInk, onLite } from './lite.js';
import { GROUND, PARTS, surfaces, WORLD } from './surfaces.js';

// Sampled from facing away (left) to facing the light (right). Faces turned away get no
// direct light at all, so they match cast shadows exactly and shadow edges cannot leak.
const bands = new THREE.DataTexture(new Uint8Array([0, 0, 150, 255]), 4, 1, THREE.RedFormat);
bands.minFilter = bands.magFilter = THREE.NearestFilter;
bands.needsUpdate = true;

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
  onLite(material);
  material.onBeforeCompile = (shader) => {
    const low = lite.on;
    shader.uniforms.uFade = material.userData.fade;
    if (style) Object.assign(shader.uniforms, { uStyle: { value: new THREE.Vector4(style.hue ?? 0, style.sat ?? 1, style.light ?? 1, style.glow ?? 0) }, uTint: { value: new THREE.Color(style.tint ?? '#ffffff') }, uSkinA: { value: new THREE.Color(style.skins[0]) }, uSkinB: { value: new THREE.Color(style.skins[1]) } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvGlow = ${character ? '1.0 - uv.y' : '0.0'};`);
    if (surface && !low) {
      shader.uniforms.uSurfaces = { value: surfaces() }; if (kinds) shader.uniforms.uKinds = { value: kinds };
      const parts = surface === 'parts', pass = `varying vec3 vWorld, vFace;${parts ? ' varying float vKind;' : ''}\n`;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${pass}${parts ? 'attribute float aKind;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${WORLD}${parts ? '\nvKind = aKind;' : ''}`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${pass}uniform highp sampler2DArray uSurfaces;${kinds ? ' uniform sampler2D uKinds;' : ''}`).replace('#include <color_fragment>', `#include <color_fragment>\n${parts ? PARTS : GROUND}`);
    }
    if (blades) {
      Object.assign(shader.uniforms, { uTime: blades.time, uEye: blades.eye });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uEye;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 root = instanceMatrix[3].xyz; transformed *= smoothstep(${blades.reach.toFixed(1)}, ${(blades.reach * 0.62).toFixed(1)}, distance(root.xz, uEye.xz));
        transformed.xz += transformed.y * transformed.y * vec2(sin(uTime * 1.7 + root.x * 0.35 + root.z * 0.2), cos(uTime * 1.3 + root.z * 0.4)) * 0.55;`);
      // Lit like the ground it grows from, on both sides.
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    }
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
        ${low ? '' : `float grain = printNoise(gl_FragCoord.xy * 0.55) * 0.6 + printNoise(gl_FragCoord.xy * vec2(0.05, 0.31)) * 0.4;
        outgoingLight *= 0.955 + 0.09 * grain;`}
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => (lite.on ? 'low-' : '') + (surface ? `toon-${surface}${leaves ? '-leaves' : ''}` : blades ? 'toon-blades' : character ? (style ? 'toon-styled' : 'toon-character') : leaves ? 'toon-leaves' : 'toon-scenery');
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
