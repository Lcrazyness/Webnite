import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const RB = (w, h, d, r = 0.03) => new RoundedBoxGeometry(w, h, d, 3, r);
function mat(color, metalness = 0.1, roughness = 0.7, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
}
export function metalMat(color, roughness = 0.32, metalness = 0.9) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness, envMapIntensity: 1.25 });
}
function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true; return m;
}
export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export function nameSprite(text, color = '#bfefff') {
  const tex = canvasTexture(512, 96, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.font = '700 44px Segoe UI, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = 10;
    g.fillStyle = color; g.fillText(text.toUpperCase(), w / 2, h / 2);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(2.6, 0.49, 1); return s;
}

/* ---------------- SUIT CONFIGS ---------------- */
export const SUITS = {
  mark1: {
    id: 'mark1', name: 'MARK I', subtitle: 'The Cave Suit',
    scale: 1.05, bulk: 1.38, primary: 0x8d8778, secondary: 0x5c574c, dark: 0x3d3a33, accent: 0x7a5a3c,
    roughness: 0.62, metalness: 0.65, reactor: 0xffc98a, reactorI: 1.6, eye: 0x2a2419, eyeI: 0.4,
    flame: true, flight: false, faceAccent: false, helmetStyle: 'bucket',
    walkSpeed: 3.1, flySpeed: 0, accel: 22, missiles: 1, health: 160,
    desc: 'Scrap-built in a cave. No flight, no HUD — just plate steel, a flamethrower and fury.'
  },
  mark2: {
    id: 'mark2', name: 'MARK II', subtitle: 'Silver Prototype',
    scale: 1.0, bulk: 1.0, primary: 0xd8dee4, secondary: 0xb9c2ca, dark: 0x6d767f, accent: 0x9fb2bf,
    roughness: 0.22, metalness: 1.0, reactor: 0xbfefff, reactorI: 2.6, eye: 0xdff6ff, eyeI: 2.2,
    flame: false, flight: true, faceAccent: false, helmetStyle: 'sleek',
    walkSpeed: 5.2, flySpeed: 30, accel: 38, missiles: 4, health: 120,
    desc: 'First true flight — and a fatal icing flaw at altitude. Test it carefully.'
  },
  mark3: {
    id: 'mark3', name: 'MARK III', subtitle: 'Red & Gold',
    scale: 1.0, bulk: 0.98, primary: 0xb51d23, secondary: 0xd9a441, dark: 0x4a1414, accent: 0xe8c877,
    roughness: 0.3, metalness: 0.9, reactor: 0xcdf2ff, reactorI: 3.2, eye: 0xeafcff, eyeI: 2.6,
    flame: false, flight: true, faceAccent: true, helmetStyle: 'sleek',
    walkSpeed: 6.0, flySpeed: 46, accel: 52, missiles: 8, health: 140,
    desc: 'Gold-titanium, hot-rod red, full weapons. The superhero.'
  },
  monger: {
    id: 'monger', name: 'IRON MONGER', subtitle: "Stane's Giant",
    scale: 1.52, bulk: 1.65, primary: 0x4b5158, secondary: 0x33383e, dark: 0x22262b, accent: 0x8a939c,
    roughness: 0.45, metalness: 0.92, reactor: 0xbfefff, reactorI: 2.8, eye: 0xffd9a0, eyeI: 2.0,
    flame: false, flight: true, faceAccent: false, helmetStyle: 'monger',
    walkSpeed: 4.2, flySpeed: 34, accel: 40, missiles: 99, health: 900,
    desc: 'Reverse-engineered from the Mark I wreckage. Bigger, heavier, crueler.'
  }
};

/* ---------------- HUMAN BUILDER ---------------- */
export function buildHuman(opts = {}) {
  const s = opts.scale || 1;
  const skin = mat(opts.skin ?? 0xc9976f, 0.05, 0.65);
  const shirt = mat(opts.shirt ?? 0xd8d8d8, 0.05, 0.8);
  const pants = mat(opts.pants ?? 0x3c4654, 0.05, 0.85);
  const hairM = mat(opts.hair ?? 0x2b2119, 0.05, 0.9);
  const shoeM = mat(0x241d18, 0.1, 0.7);
  const g = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = 0.96 * s; g.add(hips);
  hips.add(mesh(RB(0.34 * s, 0.22 * s, 0.22 * s), pants, 0, -0.02 * s, 0));
  const torsoG = new THREE.Group(); torsoG.position.y = 0.1 * s; hips.add(torsoG);
  const torso = mesh(RB(0.42 * s, 0.58 * s, 0.25 * s, 0.07), shirt, 0, 0.3 * s, 0); torsoG.add(torso);
  // neck + head
  const headG = new THREE.Group(); headG.position.set(0, 0.64 * s, 0); torsoG.add(headG);
  headG.add(mesh(new THREE.CylinderGeometry(0.06 * s, 0.07 * s, 0.1 * s, 10), skin, 0, 0.02 * s, 0));
  const head = mesh(new THREE.SphereGeometry(0.145 * s, 20, 16), skin, 0, 0.19 * s, 0);
  head.scale.set(0.92, 1.12, 0.98); headG.add(head);
  const hair = mesh(new THREE.SphereGeometry(0.152 * s, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), hairM, 0, 0.205 * s, -0.018 * s);
  hair.scale.set(0.95, 1.05, 1.0); headG.add(hair);
  if (opts.goatee) { // Tony's goatee
    const gt = mesh(RB(0.09 * s, 0.1 * s, 0.03 * s, 0.012), hairM, 0, 0.075 * s, 0.125 * s); headG.add(gt);
    const mu = mesh(RB(0.11 * s, 0.025 * s, 0.03 * s, 0.01), hairM, 0, 0.125 * s, 0.133 * s); headG.add(mu);
  }
  if (opts.glasses) {
    const gl = mat(0x14181c, 0.4, 0.25);
    headG.add(mesh(RB(0.2 * s, 0.05 * s, 0.02 * s, 0.008), gl, 0, 0.215 * s, 0.135 * s));
  }
  function arm(side) { // side -1 left, +1 right (character's own)
    const sh = new THREE.Group(); sh.position.set(side * 0.27 * s, 0.52 * s, 0); torsoG.add(sh);
    sh.add(mesh(new THREE.CapsuleGeometry(0.065 * s, 0.2 * s, 4, 10), shirt, 0, -0.15 * s, 0));
    const el = new THREE.Group(); el.position.y = -0.3 * s; sh.add(el);
    el.add(mesh(new THREE.CapsuleGeometry(0.055 * s, 0.19 * s, 4, 10), opts.sleeves ? shirt : skin, 0, -0.14 * s, 0));
    const hand = new THREE.Group(); hand.position.y = -0.3 * s; el.add(hand);
    hand.add(mesh(new THREE.SphereGeometry(0.062 * s, 12, 10), skin, 0, -0.03 * s, 0));
    hand.scale.setScalar(s); // note: hand children already sized; keep group neutral
    hand.scale.setScalar(1);
    return { sh, el, hand };
  }
  function leg(side) {
    const hip = new THREE.Group(); hip.position.set(side * 0.12 * s, -0.08 * s, 0); hips.add(hip);
    hip.add(mesh(new THREE.CapsuleGeometry(0.085 * s, 0.26 * s, 4, 10), pants, 0, -0.2 * s, 0));
    const knee = new THREE.Group(); knee.position.y = -0.44 * s; hip.add(knee);
    knee.add(mesh(new THREE.CapsuleGeometry(0.065 * s, 0.24 * s, 4, 10), pants, 0, -0.19 * s, 0));
    knee.add(mesh(RB(0.11 * s, 0.07 * s, 0.26 * s, 0.025), shoeM, 0, -0.4 * s, 0.05 * s));
    return { hip, knee };
  }
  const aL = arm(-1), aR = arm(1), lL = leg(-1), lR = leg(1);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  return {
    group: g, isSuit: false, scale: s,
    parts: {
      hips, torsoG, headG,
      shoulderL: aL.sh, shoulderR: aR.sh, elbowL: aL.el, elbowR: aR.el, handL: aL.hand, handR: aR.hand,
      hipL: lL.hip, hipR: lR.hip, kneeL: lL.knee, kneeR: lR.knee
    },
    shirtMat: shirt
  };
}

/* ---------------- SUIT BUILDER ---------------- */
export function buildSuit(cfgId) {
  const cfg = SUITS[cfgId] || SUITS.mark3;
  const s = cfg.scale, b = cfg.bulk;
  const M = {
    primary: metalMat(cfg.primary, cfg.roughness, cfg.metalness),
    secondary: metalMat(cfg.secondary, cfg.roughness, cfg.metalness),
    dark: metalMat(cfg.dark, Math.min(1, cfg.roughness + 0.15), cfg.metalness * 0.9),
    accent: metalMat(cfg.accent, cfg.roughness, cfg.metalness),
    joint: mat(0x1c1f23, 0.6, 0.5),
    reactor: new THREE.MeshStandardMaterial({ color: 0x111111, emissive: new THREE.Color(cfg.reactor), emissiveIntensity: cfg.reactorI, metalness: 0.2, roughness: 0.3 }),
    eye: new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: new THREE.Color(cfg.eye), emissiveIntensity: cfg.eyeI, roughness: 0.4 }),
    repulsor: new THREE.MeshStandardMaterial({ color: 0x222222, emissive: new THREE.Color(cfg.reactor), emissiveIntensity: 0.25, roughness: 0.4 })
  };
  const g = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = 0.98 * s; g.add(hips);
  // pelvis + codpiece + belt segments
  hips.add(mesh(RB(0.46 * b * s, 0.26 * s, 0.3 * b * s, 0.06), cfg.faceAccent ? M.primary : M.secondary, 0, -0.03 * s, 0));
  hips.add(mesh(RB(0.24 * b * s, 0.2 * s, 0.08 * s, 0.03), M.secondary, 0, -0.09 * s, 0.13 * b * s));
  for (let i = 0; i < 3; i++) hips.add(mesh(RB(0.4 * b * s, 0.07 * s, 0.26 * b * s, 0.02), M.joint, 0, (0.13 + i * 0.075) * s, 0));
  const torsoG = new THREE.Group(); torsoG.position.y = 0.16 * s; hips.add(torsoG);
  // chest plate (broad, tapered look via stacked boxes)
  const chest = mesh(RB(0.62 * b * s, 0.52 * s, 0.36 * b * s, 0.09), M.primary, 0, 0.34 * s, 0); torsoG.add(chest);
  torsoG.add(mesh(RB(0.5 * b * s, 0.16 * s, 0.3 * b * s, 0.05), M.primary, 0, 0.08 * s, 0.01));
  // chest vents + trim lines
  for (const sx of [-1, 1]) {
    torsoG.add(mesh(RB(0.16 * s, 0.05 * s, 0.03 * s, 0.01), M.dark, sx * 0.18 * b * s, 0.16 * s, 0.185 * b * s));
    torsoG.add(mesh(RB(0.05 * s, 0.3 * s, 0.03 * s, 0.01), cfg.id === 'mark3' && sx > 0 ? M.accent : M.dark, sx * 0.27 * b * s, 0.38 * s, 0.17 * b * s));
  }
  // arc reactor
  const reactorG = new THREE.Group(); reactorG.position.set(0, 0.42 * s, 0.19 * b * s); torsoG.add(reactorG);
  const ring = mesh(new THREE.TorusGeometry(0.105 * s, 0.028 * s, 12, 28), M.dark, 0, 0, 0.01); reactorG.add(ring);
  const coreDisc = mesh(new THREE.CylinderGeometry(0.088 * s, 0.088 * s, 0.025 * s, 24), M.reactor, 0, 0, 0.012);
  coreDisc.rotation.x = Math.PI / 2; reactorG.add(coreDisc);
  const innerRing = mesh(new THREE.TorusGeometry(0.045 * s, 0.014 * s, 10, 24), M.reactor, 0, 0, 0.028); reactorG.add(innerRing);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const seg = mesh(RB(0.03 * s, 0.045 * s, 0.02 * s, 0.006), M.accent, Math.cos(a) * 0.145 * s, Math.sin(a) * 0.145 * s, 0.005);
    seg.rotation.z = a + Math.PI / 2; reactorG.add(seg);
  }
  // backpack + thrusters
  const pack = mesh(RB(0.44 * b * s, 0.5 * s, 0.16 * s, 0.05), M.dark, 0, 0.34 * s, -0.26 * b * s); torsoG.add(pack);
  const thrusterTips = [];
  for (const sx of [-1, 1]) {
    const noz = mesh(new THREE.CylinderGeometry(0.045 * s, 0.075 * s, 0.16 * s, 12), M.joint, sx * 0.13 * s, 0.05 * s, -0.27 * b * s);
    torsoG.add(noz);
    if (cfg.id === 'mark3') { // shoulder missile pods
      for (let i = 0; i < 2; i++) {
        const pod = mesh(new THREE.CylinderGeometry(0.04 * s, 0.04 * s, 0.3 * s, 10), M.dark, sx * (0.3 * b * s), (0.58 + i * 0.09) * s, -0.1 * s);
        pod.rotation.x = Math.PI / 2; torsoG.add(pod);
      }
    }
  }
  // neck + helmet
  const headG = new THREE.Group(); headG.position.set(0, 0.66 * s, 0); torsoG.add(headG);
  headG.add(mesh(new THREE.TorusGeometry(0.13 * s, 0.045 * s, 10, 20), M.dark, 0, -0.02 * s, 0)).children;
  headG.children[headG.children.length - 1].rotation.x = Math.PI / 2;
  const helmet = new THREE.Group(); helmet.position.y = 0.14 * s; headG.add(helmet);
  const skull = mesh(new THREE.SphereGeometry(0.17 * s * (cfg.helmetStyle === 'bucket' ? 1.12 : 1), 24, 18), M.primary, 0, 0.02 * s, 0);
  skull.scale.set(0.95 * b, 1.12, 1.02); helmet.add(skull);
  if (cfg.helmetStyle === 'bucket') {
    helmet.add(mesh(new THREE.CylinderGeometry(0.155 * s, 0.185 * s, 0.12 * s, 18), M.primary, 0, 0.16 * s, 0));
    // rivets around brow
    for (let i = 0; i < 9; i++) {
      const a = -0.7 + i * 0.175;
      helmet.add(mesh(new THREE.SphereGeometry(0.016 * s, 8, 6), M.dark, Math.sin(a) * 0.17 * s, 0.1 * s, Math.cos(a) * 0.175 * s));
    }
  }
  if (cfg.helmetStyle === 'monger') {
    helmet.add(mesh(RB(0.05 * s, 0.16 * s, 0.3 * s, 0.015), M.dark, 0, 0.2 * s, -0.02 * s)); // crest fin
  }
  const faceMat = cfg.faceAccent ? M.secondary : M.primary;
  const face = mesh(RB(0.26 * s * (cfg.helmetStyle === 'bucket' ? 1.05 : 1), 0.24 * s, 0.1 * s, 0.05), faceMat, 0, -0.01 * s, 0.1 * s);
  face.scale.set(1, 1, 1); helmet.add(face);
  // eye slit(s)
  if (cfg.helmetStyle === 'bucket') {
    for (const sx of [-1, 1]) helmet.add(mesh(RB(0.075 * s, 0.018 * s, 0.02 * s, 0.006), M.eye, sx * 0.062 * s, 0.045 * s, 0.155 * s));
  } else {
    helmet.add(mesh(RB(0.2 * s, 0.032 * s, 0.02 * s, 0.008), M.eye, 0, 0.05 * s, 0.152 * s));
  }
  helmet.add(mesh(RB(0.13 * s, 0.02 * s, 0.02 * s, 0.006), M.dark, 0, -0.085 * s, 0.15 * s)); // mouth slit
  helmet.add(mesh(RB(0.22 * s, 0.035 * s, 0.06 * s, 0.012), cfg.id === 'mark1' ? M.secondary : M.dark, 0, 0.1 * s, 0.13 * s)); // brow

  function arm(side) {
    const sh = new THREE.Group(); sh.position.set(side * 0.36 * b * s, 0.54 * s, 0); torsoG.add(sh);
    const pauldron = mesh(new THREE.SphereGeometry(0.17 * b * s, 18, 12), M.primary, side * 0.03 * s, 0.02 * s, 0);
    pauldron.scale.set(1.15, 0.82, 1.15); sh.add(pauldron);
    sh.add(mesh(new THREE.TorusGeometry(0.165 * b * s, 0.025 * s, 8, 20), M.dark, side * 0.03 * s, -0.05 * s, 0)).children;
    sh.children[sh.children.length - 1].rotation.x = Math.PI / 2;
    sh.add(mesh(new THREE.CylinderGeometry(0.105 * b * s, 0.09 * b * s, 0.34 * s, 14), cfg.faceAccent ? M.primary : M.secondary, side * 0.02 * s, -0.2 * s, 0));
    const el = new THREE.Group(); el.position.y = -0.38 * s; sh.add(el);
    el.add(mesh(new THREE.SphereGeometry(0.09 * b * s, 12, 10), M.joint, 0, 0, 0));
    const fore = mesh(RB(0.19 * b * s, 0.36 * s, 0.19 * b * s, 0.045), M.primary, 0, -0.18 * s, 0); el.add(fore);
    const hand = new THREE.Group(); hand.position.y = -0.4 * s; el.add(hand);
    hand.add(mesh(RB(0.15 * b * s, 0.16 * s, 0.15 * b * s, 0.04), M.secondary, 0, -0.05 * s, 0));
    if (cfg.flame) {
      // flamethrower tanks + nozzle on forearm (Mark I)
      for (let i = 0; i < 2; i++) {
        const tank = mesh(new THREE.CylinderGeometry(0.045 * s, 0.045 * s, 0.34 * s, 10), M.accent, (i === 0 ? -0.07 : 0.07) * s, -0.16 * s, -0.1 * s);
        el.add(tank);
      }
      const noz = mesh(new THREE.CylinderGeometry(0.025 * s, 0.04 * s, 0.14 * s, 10), M.dark, 0, -0.38 * s, 0.03 * s);
      noz.rotation.x = Math.PI / 2 - 0.35; el.add(noz);
    } else {
      // palm repulsor (faces forward when arm aimed)
      const disc = mesh(new THREE.CylinderGeometry(0.055 * s, 0.062 * s, 0.03 * s, 16), M.repulsor, 0, -0.1 * s, 0.045 * s);
      disc.rotation.x = Math.PI / 2; hand.add(disc);
      const ring2 = mesh(new THREE.TorusGeometry(0.062 * s, 0.016 * s, 8, 18), M.dark, 0, -0.1 * s, 0.05 * s); hand.add(ring2);
    }
    const tip = new THREE.Object3D(); tip.position.set(0, -0.12 * s, 0.07 * s); hand.add(tip);
    return { sh, el, hand, tip };
  }
  function leg(side) {
    const hip = new THREE.Group(); hip.position.set(side * 0.15 * b * s, -0.1 * s, 0); hips.add(hip);
    const thighMat = cfg.id === 'mark3' ? M.primary : M.secondary;
    const thigh = mesh(new THREE.CylinderGeometry(0.13 * b * s, 0.105 * b * s, 0.44 * s, 14), thighMat, 0, -0.22 * s, 0); hip.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.46 * s; hip.add(knee);
    knee.add(mesh(new THREE.SphereGeometry(0.095 * b * s, 12, 10), cfg.faceAccent ? M.secondary : M.dark, 0, 0, 0.05 * s));
    const shinMat = cfg.faceAccent ? M.secondary : M.secondary;
    knee.add(mesh(new THREE.CylinderGeometry(0.1 * b * s, 0.085 * b * s, 0.42 * s, 14), shinMat, 0, -0.21 * s, -0.01 * s));
    // boot + toe + thruster nozzle
    knee.add(mesh(RB(0.16 * b * s, 0.13 * s, 0.3 * s, 0.04), M.dark, 0, -0.44 * s, 0.04 * s));
    knee.add(mesh(RB(0.15 * b * s, 0.07 * s, 0.12 * s, 0.03), M.primary, 0, -0.47 * s, 0.17 * s));
    const noz = mesh(new THREE.CylinderGeometry(0.05 * s, 0.07 * s, 0.1 * s, 12), M.joint, 0, -0.44 * s, -0.08 * s);
    knee.add(noz);
    const tip = new THREE.Object3D(); tip.position.set(0, -0.5 * s, -0.08 * s); knee.add(tip);
    thrusterTips.push(tip);
    return { hip, knee, tip };
  }
  const aL = arm(-1), aR = arm(1), lL = leg(-1), lR = leg(1);
  thrusterTips.push(aL.tip, aR.tip);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return {
    group: g, isSuit: true, cfg, scale: s,
    materials: M,
    parts: {
      hips, torsoG, headG, helmet,
      shoulderL: aL.sh, shoulderR: aR.sh, elbowL: aL.el, elbowR: aR.el, handL: aL.hand, handR: aR.hand,
      hipL: lL.hip, hipR: lR.hip, kneeL: lL.knee, kneeR: lR.knee
    },
    thrusterTips, handTips: [aL.tip, aR.tip], bootTips: [lL.tip, lR.tip],
    chestObj: reactorG
  };
}

/* ---------------- VEHICLES ---------------- */
export function buildHumvee(color = 0x5a6148) {
  const g = new THREE.Group();
  const body = metalMat(color, 0.55, 0.4);
  const dark = mat(0x1e2126, 0.3, 0.6);
  g.add(mesh(RB(1.9, 0.62, 4.1, 0.08), body, 0, 0.78, 0));
  g.add(mesh(RB(1.7, 0.55, 1.5, 0.07), body, 0, 1.32, 0.55));
  const glass = new THREE.MeshStandardMaterial({ color: 0x1a2c3c, metalness: 0.8, roughness: 0.15, transparent: true, opacity: 0.85 });
  g.add(mesh(RB(1.72, 0.4, 1.3, 0.04), glass, 0, 1.3, 0.56));
  g.add(mesh(RB(1.8, 0.34, 1.15, 0.06), body, 0, 1.22, -1.15));
  for (const [x, z] of [[-0.95, 1.35], [0.95, 1.35], [-0.95, -1.35], [0.95, -1.35]]) {
    const w = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 16), dark, x, 0.42, z);
    w.rotation.z = Math.PI / 2; g.add(w);
  }
  g.add(mesh(RB(0.5, 0.28, 0.5, 0.04), dark, 0, 1.72, -1.15)); // roof gear
  return g;
}
export function buildTank() {
  const g = new THREE.Group();
  const hull = metalMat(0x4f5540, 0.5, 0.55), dark = mat(0x23261f, 0.4, 0.7);
  g.add(mesh(RB(2.6, 0.8, 5.2, 0.1), hull, 0, 0.95, 0));
  for (const sx of [-1, 1]) {
    g.add(mesh(RB(0.55, 0.95, 5.3, 0.12), dark, sx * 1.45, 0.62, 0));
    for (let i = 0; i < 6; i++) {
      const w = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.18, 14), hull, sx * 1.45, 0.42, -2 + i * 0.82);
      w.rotation.z = Math.PI / 2; g.add(w);
    }
  }
  const turret = new THREE.Group(); turret.position.y = 1.55; g.add(turret);
  turret.add(mesh(RB(1.9, 0.62, 2.6, 0.14), hull, 0, 0.2, -0.2));
  const barrel = mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.4, 12), dark, 0, 0.25, 2.4);
  barrel.rotation.x = Math.PI / 2; turret.add(barrel);
  const tip = new THREE.Object3D(); tip.position.set(0, 0.25, 4.2); turret.add(tip);
  g.userData.turret = turret; g.userData.barrelTip = tip;
  return g;
}
export function buildDrone() {
  const g = new THREE.Group();
  const body = metalMat(0x3d454e, 0.4, 0.8);
  g.add(mesh(new THREE.SphereGeometry(0.32, 16, 12), body, 0, 0, 0));
  const eye = new THREE.MeshStandardMaterial({ color: 0x110000, emissive: 0xff3322, emissiveIntensity: 2.4 });
  g.add(mesh(new THREE.SphereGeometry(0.13, 12, 10), eye, 0, -0.05, 0.24));
  for (const [x, z] of [[-0.5, -0.4], [0.5, -0.4], [-0.5, 0.4], [0.5, 0.4]]) {
    const armM = mesh(RB(0.5, 0.06, 0.06, 0.02), body, x * 0.7, 0.16, z * 0.7);
    armM.lookAt(new THREE.Vector3(x * 2, 0.16, z * 2)); g.add(armM);
    const rotor = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.015, 20), mat(0x222222, 0.2, 0.5), x, 0.22, z);
    rotor.material.transparent = true; rotor.material.opacity = 0.55; g.add(rotor);
    g.userData['rotor' + (x > 0 ? 'R' : 'L') + (z > 0 ? 'F' : 'B')] = rotor;
  }
  return g;
}
export function buildMissile() {
  const g = new THREE.Group();
  const bodyM = metalMat(0xb9c2ca, 0.3, 0.85);
  const tipM = metalMat(0xb51d23, 0.35, 0.7);
  const b = mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 12), bodyM, 0, 0, 0); b.rotation.x = Math.PI / 2; g.add(b);
  const nose = mesh(new THREE.ConeGeometry(0.09, 0.3, 12), tipM, 0, 0, 0.68); nose.rotation.x = Math.PI / 2; g.add(nose);
  for (let i = 0; i < 3; i++) {
    const fin = mesh(RB(0.02, 0.34, 0.22, 0.005), tipM, 0, 0, -0.45);
    fin.rotation.z = i * (Math.PI * 2 / 3);
    const holder = new THREE.Group(); holder.rotation.z = i * (Math.PI * 2 / 3);
    fin.position.set(0, 0.14, -0.45); fin.rotation.z = 0; holder.add(fin); holder.rotation.x = 0; holder.rotation.z = 0;
    holder.rotation.set(0, 0, 0);
    // orient fins around z-axis (missile forward = +z): rotate holder about z
    holder.rotation.z = i * (Math.PI * 2 / 3);
    g.add(holder);
  }
  const flame = new THREE.Object3D(); flame.position.set(0, 0, -0.6); g.add(flame);
  g.userData.flameTip = flame;
  return g;
}
