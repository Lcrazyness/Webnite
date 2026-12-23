// The sea: flat inked bands, foam lines that drift, and splashes.
import * as THREE from 'three';
import { onLite } from './lite.js';

const DROPS = 72, RINGS = 8;

export class Water {
  constructor(height, { size = 420, z = 40, bright = false } = {}) {
    this.height = height;
    this.group = new THREE.Group();
    this.time = { value: 0 };
    const material = new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, fog: true, depthWrite: false,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: this.time, uBright: { value: bright ? 1 : 0 } },
      vertexShader: /* glsl */`
        #include <common>
        #include <fog_pars_vertex>
        varying vec3 vAt;
        void main() {
          vec4 at = modelMatrix * vec4(position, 1.0);
          vAt = at.xyz;
          vec4 mvPosition = viewMatrix * at;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <common>
        #include <fog_pars_fragment>
        varying vec3 vAt;
        uniform float uTime, uBright;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        void main() {
          vec2 p = vAt.xz;
          #ifdef LOW
          // One flat colour with a few slow waves.
          vec3 c = mix(vec3(0.022, 0.150, 0.185), vec3(0.03, 0.30, 0.56), uBright) * (noise(p * vec2(0.10, 0.34) + uTime * 0.1) < 0.45 ? 0.84 : 1.0);
          gl_FragColor = vec4(c, gl_FrontFacing ? 0.9 : 0.8);
          #elif defined(HIGH)
          // Real water: small waves that bend the light, sky on it at flat angles, the sun broken into glitter.
          vec3 toEye = cameraPosition - vAt; float away = length(toEye); vec3 eye = toEye / max(away, 0.001);
          vec2 slope = vec2(0.0); float size = 0.16, tall = 1.0;
          for (int i = 0; i < 5; i++) { vec2 q = p * size + vec2(uTime * 0.35, uTime * 0.22) * (0.5 + float(i) * 0.3) * (i == 1 || i == 3 ? -1.0 : 1.0); float e = 0.35, h = noise(q); slope += vec2(noise(q + vec2(e, 0.0)) - h, noise(q + vec2(0.0, e)) - h) * tall / e * smoothstep(420.0 / (1.0 + float(i) * 2.2), 20.0, away); size *= 2.1; tall *= 0.72; }
          vec3 n = normalize(vec3(-slope.x * 0.22, 1.0, -slope.y * 0.22)); if (!gl_FrontFacing) n = -n;
          float facing = max(dot(n, eye), 0.0), mirror = 0.02 + 0.98 * pow(1.0 - facing, 5.0); vec3 r = reflect(-eye, n), sun = normalize(vec3(14.0, 26.0, 10.0));
          vec3 above = mix(vec3(0.62, 0.70, 0.78), vec3(0.12, 0.27, 0.55), clamp(r.y * 1.4, 0.0, 1.0)), body = mix(vec3(0.004, 0.06, 0.11), vec3(0.02, 0.22, 0.27), clamp(0.35 + slope.x * 0.4, 0.0, 1.0));
          vec3 c = mix(body, above, mirror) + vec3(1.0, 0.86, 0.62) * pow(max(dot(r, sun), 0.0), 420.0) * 7.0;
          c = mix(c, vec3(0.8), smoothstep(0.72, 0.86, noise(p * 0.8 + slope)) * smoothstep(0.62, 0.8, noise(p * 0.13 - uTime * 0.04)) * 0.4);
          gl_FragColor = vec4(c, gl_FrontFacing ? mix(0.8, 0.98, mirror) : 0.8);
          #else
          vec2 bend = vec2(noise(p * 0.22 + uTime * 0.10), noise(p * 0.22 + 40.0 - uTime * 0.08));
          float swell = noise(p * vec2(0.10, 0.34) + bend * 2.2 + vec2(uTime * 0.10, uTime * 0.05));
          vec3 toEye = cameraPosition - vAt;
          float away = length(toEye), slope = abs(toEye.y) / max(away, 0.001);
          vec3 deep = vec3(0.012, 0.085, 0.115), body = vec3(0.022, 0.150, 0.185), pale = vec3(0.075, 0.300, 0.330), foam = vec3(0.70, 0.72, 0.62);
          deep = mix(deep, vec3(0.018, 0.21, 0.44), uBright); body = mix(body, vec3(0.03, 0.30, 0.56), uBright); pale = mix(pale, vec3(0.16, 0.62, 0.82), uBright); foam = mix(foam, vec3(0.9, 0.97, 1.0), uBright);
          vec3 c = swell < 0.42 ? deep : body;
          // Thin crest lines, like cuts in a printing block. They fade before they can shimmer.
          float line = abs(swell - 0.56), width = 0.012 + fwidth(swell) * 0.5;
          c = mix(c, pale, (1.0 - smoothstep(width, width + fwidth(swell) + 0.004, line)) * smoothstep(90.0, 25.0, away));
          float fleck = noise(p * vec2(0.9, 2.6) + bend * 3.0 + uTime * 0.2);
          c = mix(c, foam, step(0.90, fleck) * step(0.5, swell) * smoothstep(45.0, 15.0, away) * 0.75);
          float alpha = mix(0.96, 0.66, smoothstep(0.12, 0.7, slope));
          if (!gl_FrontFacing) { c = mix(vec3(0.05, 0.26, 0.29), vec3(0.20, 0.50, 0.50), step(0.5, swell)); alpha = 0.8; }
          gl_FragColor = vec4(c, alpha);
          #endif
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    onLite(material, (low, high) => { material.defines = low ? { LOW: 1 } : high ? { HIGH: 1 } : {}; });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), material);
    sheet.position.set(0, height, z);
    sheet.renderOrder = 5;
    this.group.add(sheet);

    this.drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.06, 0), new THREE.MeshBasicMaterial({ color: '#DCE6E0' }), DROPS);
    this.drops.frustumCulled = false;
    this.drop = Array.from({ length: DROPS }, () => ({ at: new THREE.Vector3(), v: new THREE.Vector3(), life: 0 }));
    this.rings = Array.from({ length: RINGS }, () => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#DCE6E0', transparent: true, depthWrite: false }));
      m.visible = false; m.renderOrder = 6; m.userData.life = 0;
      this.group.add(m);
      return m;
    });
    this.group.add(this.drops);
    this.nextDrop = this.nextRing = 0;
    this.wake = 0;
    this.m = new THREE.Matrix4();
  }

  ring(x, z, size, life = 0.9) {
    const r = this.rings[this.nextRing++ % RINGS];
    r.position.set(x, this.height + 0.02, z);
    Object.assign(r.userData, { life, full: life, size });
    r.visible = true;
  }

  splash(x, z, strength) {
    const k = Math.min(1, strength / 12);
    this.ring(x, z, 1 + 2 * k);
    for (let i = 0, n = Math.round(6 + 26 * k); i < n; i++) {
      const d = this.drop[this.nextDrop++ % DROPS], a = i * 2.4, out = 0.8 + (i % 5) * 0.35 * (1 + k);
      d.at.set(x + Math.cos(a) * 0.25, this.height, z + Math.sin(a) * 0.25);
      d.v.set(Math.cos(a) * out, 2 + (i % 7) * 0.45 * (1 + 1.6 * k), Math.sin(a) * out);
      d.life = 1.4;
    }
  }

  update(dt, swimmers) {
    this.time.value += dt;
    this.wake -= dt;
    if (this.wake <= 0) {
      this.wake = 0.45;
      for (const s of swimmers) if (s.state === 'swim' && !s.swimming.diving) this.ring(s.position.x, s.position.z, 0.5 + s.flatSpeed * 0.25, 1.1);
    }
    for (const r of this.rings) {
      if (!r.visible) continue;
      r.userData.life -= dt;
      const t = 1 - r.userData.life / r.userData.full;
      r.visible = t < 1;
      r.scale.setScalar(0.25 + r.userData.size * (1 - (1 - t) ** 2));
      r.material.opacity = 0.7 * (1 - t);
    }
    let any = false;
    this.drop.forEach((d, i) => {
      if (d.life > 0) {
        any = true;
        d.life -= dt; d.v.y -= 12 * dt; d.at.addScaledVector(d.v, dt);
        if (d.at.y < this.height) d.life = 0;
      }
      const s = d.life > 0 ? Math.min(1, d.life * 2.5) : 0;
      this.drops.setMatrixAt(i, this.m.makeScale(s, s, s).setPosition(d.at));
    });
    this.drops.visible = any;
    this.drops.instanceMatrix.needsUpdate = true;
  }
}
