// Everything else you can own or find: pickaxes, things to drink and bandage with, back blings, gliders, ammo and materials.
import * as THREE from 'three';

const Q = Math.PI / 2, IRON = '#55616D', DARK = '#2B333C', COAL = '#1C2229', STEEL = '#A3B1BE', PALE = '#D5DEE6', WOOD = '#9A5B33', OAK = '#B87440', BRASS = '#DDA63F', GLASS = '#7FE8FA', RED = '#F0503A', CREAM = '#FFF3DA';

/** A haft with a flared end and a wound grip, along +Z. */
const haft = (s, c, wrap, r = 0.018, to = 0.5) => s.lathe([[0.001, -0.16], [r * 1.5, -0.155], [r * 1.5, -0.135], [r, -0.115], [r * 0.92, 0.1], [r * 1.08, to], [0.001, to]], c, 0, 0, 0, { flat: true, s: 10 }).row(7, (i) => s.ring(r * 1.02, 0.0055, wrap, 0, 0, -0.085 + i * 0.024, 0, 0, 9));

// Bananas: a tapered tube with flat sides, green at the stalk and brown at the ends.
const PEEL = '#FFD21F', FLESH = '#FFF6D8', RIPE = '#6A3F1E', WHITE_ = '#F7F5EC', UNRIPE = '#B9C437';
/** @param {number[][]} points stalk first */
function banana(s, points, r, { color = PEEL, stalk = 0.16 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), n = 16, round = 7, put = (from, to, size, c) => {
    const g = new THREE.TubeGeometry(curve, n, r, round), at = g.attributes.position, mid = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < at.count; i++) { const t = from + (to - from) * (Math.floor(i / (round + 1)) / n), u = curve.getPointAt(t); curve.getPointAt(Math.floor(i / (round + 1)) / n, mid); p.fromBufferAttribute(at, i).sub(mid).multiplyScalar(size(t)).add(u); at.setXYZ(i, p.x, p.y, p.z); }
    g.computeVertexNormals(); s.add(g, c);
  };
  const size = (t) => (t < stalk ? 0.3 + 0.45 * (t / stalk) ** 2 : t > 0.93 ? Math.max(0.25, 1.9 * Math.sqrt(1 - t) + 0.2) * 0.8 : 0.75 + 0.25 * Math.sin(Math.PI * Math.min(1, (t - stalk) / 0.7)));
  put(0, 0.05, size, RIPE); put(0.045, stalk, size, UNRIPE); put(stalk - 0.005, 0.965, size, color); put(0.955, 1, size, RIPE); return s;
}

/* ---- Pickaxes: the handle runs along +Z, the head is at the far end. ---- */
export const PICKS = {
  // A forged miner's pick: curved spike one way, flat chisel the other.
  salvage: (s) => haft(s, WOOD, '#C9553C').block(0.052, 0.075, 0.08, IRON, 0, 0, 0.46).lathe([[0.02, -0.014], [0.028, -0.01], [0.028, 0.01], [0.02, 0.014]], BRASS, 0, 0, 0.51, { flat: true })
    .plate([[0.425, 0.03], [0.495, 0.03], [0.49, 0.12], [0.455, 0.22], [0.395, 0.3], [0.42, 0.2], [0.432, 0.11]], 0.034, STEEL, { bevel: 0.011 })
    .plate([[0.425, -0.03], [0.495, -0.03], [0.485, -0.13], [0.44, -0.23], [0.41, -0.222], [0.43, -0.12]], 0.042, STEEL, { bevel: 0.009 }).both((k) => s.drum(0.012, 0.01, BRASS, k * 0.028, 0, 0.46, 8)),
  // A whole bunch lashed to an oar handle: ripe ones for the spike, one peeled for the chisel.
  banana: (s) => { haft(s, OAK, '#1F3566', 0.02, 0.46); s.row(5, (i) => s.ring(0.0245, 0.007, CREAM, 0, 0, 0.35 + i * 0.013, 0, 0, 10)); s.block(0.05, 0.07, 0.07, RIPE, 0, 0, 0.45);
    for (const [x, z, k] of [[0, 0.5, 1], [0.034, 0.455, 0.88], [-0.034, 0.455, 0.88]]) banana(s, [[x * 0.4, 0.0, 0.45], [x, 0.07 * k, z], [x * 1.3, 0.17 * k, z - 0.005], [x * 1.3, 0.26 * k, z - 0.055], [x, 0.325 * k, z - 0.135]], 0.034);
    banana(s, [[0, 0, 0.45], [0, -0.05, 0.485], [0, -0.115, 0.485], [0, -0.17, 0.455]], 0.036); s.lathe([[0.03, 0], [0.032, 0.06], [0.022, 0.1], [0.001, 0.118]], FLESH, 0, -0.13, 0.475, { rx: Math.PI - 0.45, s: 9 });
    s.row(4, (i) => { const a = i * Q + 0.4, x = Math.cos(a), z = Math.sin(a); s.bend([[x * 0.03, -0.13, 0.475 + z * 0.03], [x * 0.062, -0.14, 0.475 + z * 0.062], [x * 0.076, -0.11, 0.475 + z * 0.076], [x * 0.07, -0.075, 0.475 + z * 0.07]], 0.0095, i % 2 ? '#FFF0B0' : PEEL, { s: 5, n: 8 }); }); return s; },
  // A ship's anchor with real flukes and a length of chain.
  anchor: (s) => { haft(s, '#4E7EA8', CREAM, 0.02, 0.5).ring(0.045, 0.012, BRASS, 0, 0, -0.2, 0, Q).block(0.045, 0.17, 0.035, BRASS, 0, 0, 0.27);
    s.plate([[0.42, 0], [0.45, 0.13], [0.4, 0.23], [0.3, 0.27], [0.32, 0.2], [0.25, 0.215], [0.34, 0.12], [0.37, 0.03], [0.37, -0.03], [0.34, -0.12], [0.25, -0.215], [0.32, -0.2], [0.3, -0.27], [0.4, -0.23], [0.45, -0.13]].map(([z, y]) => [z + 0.09, y]), 0.045, '#5E90BC', { bevel: 0.014 });
    s.row(4, (i) => s.ring(0.02, 0.006, STEEL, 0.03 + (i % 2) * 0.004, 0.05 - i * 0.03, 0.2 - i * 0.012, 0, i % 2 ? Q : 0.4, 10)); return s.ball(0.03, BRASS, 0, 0, 0.545); },
  // A whole swordfish, held by the tail.
  swordfish: (s) => { s.lathe([[0.001, -0.12], [0.022, -0.1], [0.02, 0.05], [0.05, 0.16], [0.08, 0.3], [0.075, 0.42], [0.045, 0.53], [0.016, 0.6], [0.008, 0.72], [0.001, 0.92]], '#3F8FCB', 0, 0, 0, { flat: true, s: 12 }).lathe([[0.001, 0.16], [0.052, 0.2], [0.07, 0.3], [0.064, 0.42], [0.03, 0.54]], '#E4F1FA', 0, -0.018, 0, { flat: true, s: 10 });
    s.plate([[0.2, 0.05], [0.24, 0.2], [0.3, 0.22], [0.29, 0.12], [0.42, 0.06]], 0.014, '#1F5F96', { bevel: 0.004 }).plate([[-0.1, 0.02], [-0.21, 0.14], [-0.19, 0.03], [-0.17, 0], [-0.19, -0.03], [-0.21, -0.14], [-0.1, -0.02]], 0.014, '#1F5F96', { bevel: 0.004 });
    s.both((k) => { s.plate([[0.34, -0.01], [0.24, -0.08], [0.22, -0.13], [0.3, -0.1], [0.4, -0.03]], 0.01, '#1F5F96', { x: k * 0.062, bevel: 0.003, rz: k * 0.35 }); s.ball(0.017, CREAM, k * 0.047, 0.02, 0.485, 0.6, 1, 1).ball(0.009, COAL, k * 0.056, 0.02, 0.488, 0.6, 1, 1); }); return s.row(6, (i) => s.ring(0.0215, 0.005, CREAM, 0, 0, -0.08 + i * 0.024, 0, 0, 9)); },
  // Raw amethyst grown out of a silver claw.
  crystal: (s) => { haft(s, '#4A3570', '#D9B2FF', 0.017, 0.42); const gem = (r, l, c, x, y, z, rx) => s.lathe([[0.001, l], [r, l * 0.72], [r * 1.12, l * 0.18], [r * 0.6, 0], [0.001, 0]], c, x, y, z, { s: 6, rx });
    s.lathe([[0.018, 0], [0.034, 0.03], [0.03, 0.07], [0.04, 0.09]], PALE, 0, 0, 0.38, { flat: true, s: 8 }); s.both((k) => s.bend([[0, k * 0.02, 0.42], [0, k * 0.07, 0.43], [0, k * 0.075, 0.49]], 0.008, PALE));
    gem(0.045, 0.27, '#C863FF', 0, 0.02, 0.47, -0.12); gem(0.036, 0.22, '#8F5BFF', 0, -0.02, 0.47, Math.PI + 0.2); gem(0.03, 0.17, '#FFB3FF', 0, 0, 0.47, Q); gem(0.022, 0.13, '#A97BFF', 0.02, 0.04, 0.46, 0.5); gem(0.02, 0.12, '#F0A0FF', -0.02, -0.03, 0.48, 2.3); return gem(0.02, 0.12, '#8F5BFF', -0.02, 0.05, 0.47, -0.75); },
  // A bronze ship's bell on a lacquered handle.
  bell: (s) => { haft(s, '#A8382F', CREAM, 0.021, 0.44); s.lathe([[0.001, 0.13], [0.03, 0.128], [0.055, 0.11], [0.066, 0.06], [0.075, -0.02], [0.1, -0.08], [0.135, -0.11], [0.135, -0.13], [0.12, -0.13], [0.1, -0.1]], '#F4BC45', 0, 0.0, 0.49, { s: 18 }).ring(0.069, 0.007, '#B57A22', 0, 0.045, 0.49, Q).ring(0.08, 0.006, '#B57A22', 0, -0.035, 0.49, Q).ring(0.13, 0.01, '#C98C2C', 0, -0.12, 0.49, Q, 0, 20);
    s.post(0.007, 0.16, DARK, 0, -0.07, 0.49).ball(0.032, IRON, 0, -0.15, 0.49).ring(0.026, 0.009, BRASS, 0, 0.15, 0.49, 0, Q, 10); return s.block(0.05, 0.06, 0.05, BRASS, 0, 0.0, 0.42); },
};

const cork = (s, y, r = 0.024) => s.lathe([[0.001, y + 0.04], [r * 1.1, y + 0.036], [r, y], [0.001, y]], '#C98F55', 0, 0, 0, { s: 9 });
/* ---- Things to use, held upright in the hand. ---- */
export const HEALS = {
  // A wound roll with a loose end and a pin.
  bandage: (s) => { s.lathe([[0.02, -0.055], [0.07, -0.055], [0.076, -0.048], [0.076, 0.048], [0.07, 0.055], [0.02, 0.055]], '#FBF5E8', 0, 0.04, 0, { s: 18 }); s.row(3, (i) => s.ring(0.032 + i * 0.015, 0.003, '#D9CBB0', 0, 0.096, 0, Q)); s.lathe([[0.001, 0.06], [0.021, 0.06], [0.021, -0.06], [0.001, -0.06]], '#B99B78', 0, 0.04, 0, { s: 10 });
    s.bend([[0.05, 0.04, 0.06], [0.09, 0.035, 0.05], [0.12, 0.0, 0.03], [0.125, -0.03, 0.035]], 0.012, '#EDE2CB', { s: 4 }); return s.plate([[-0.012, -0.034], [0.012, -0.034], [0.012, -0.012], [0.034, -0.012], [0.034, 0.012], [0.012, 0.012], [0.012, 0.034], [-0.012, 0.034], [-0.012, 0.012], [-0.034, 0.012], [-0.034, -0.012], [-0.012, -0.012]], 0.012, '#EF4B4B', { z: 0.078, y: 0.04, ry: Q, bevel: 0.002 }); },
  // A soft-cornered case with clasps, a raised cross and a carrying handle.
  medkit: (s) => { const side = [[-0.15, -0.02], [-0.13, -0.04], [0.13, -0.04], [0.15, -0.02], [0.15, 0.16], [0.13, 0.18], [-0.13, 0.18], [-0.15, 0.16]]; s.plate(side, 0.12, '#F7F9FB', { ry: Q, bevel: 0.016 }).plate([[-0.153, 0.095], [0.153, 0.095], [0.153, 0.117], [-0.153, 0.117]], 0.126, '#D93F3F', { ry: Q, bevel: 0.004 });
    const cross = [[-0.02, -0.055], [0.02, -0.055], [0.02, -0.02], [0.055, -0.02], [0.055, 0.02], [0.02, 0.02], [0.02, 0.055], [-0.02, 0.055], [-0.02, 0.02], [-0.055, 0.02], [-0.055, -0.02], [-0.02, -0.02]]; s.tube(0.07, 0.008, CREAM, 0, 0.065, 0.062, 0.07, 18).plate(cross, 0.014, '#EF4B4B', { y: 0.065, z: 0.068, ry: Q, bevel: 0.003 });
    s.bend([[-0.06, 0.18, 0], [-0.055, 0.222, 0], [0.055, 0.222, 0], [0.06, 0.18, 0]], 0.011, DARK); s.both((k) => s.block(0.026, 0.05, 0.014, STEEL, k * 0.105, 0.105, 0.066).block(0.03, 0.03, 0.03, '#C23636', k * 0.14, -0.03, 0.05)); return s; },
  // A stubby vial with a glowing drop inside.
  minishield: (s) => { s.lathe([[0.001, -0.04], [0.04, -0.038], [0.052, -0.02], [0.054, 0.02], [0.044, 0.05], [0.022, 0.066], [0.02, 0.09], [0.027, 0.095], [0.027, 0.104], [0.001, 0.104]], '#36C6FF', 0, 0.01, 0, { s: 14 }); s.ring(0.05, 0.005, '#C8F3FF', 0, 0.036, 0, Q).ball(0.026, '#D9FAFF', 0, 0.0, 0.034, 1, 1.25, 0.7).cone(0.017, 0.035, '#D9FAFF', 0, 0.036, 0.042, -0.25); return cork(s, 0.1, 0.02); },
  // A round flask in a brass cradle.
  shield: (s) => { s.lathe([[0.001, -0.06], [0.05, -0.056], [0.09, -0.02], [0.1, 0.03], [0.088, 0.08], [0.05, 0.115], [0.03, 0.13], [0.028, 0.18], [0.037, 0.186], [0.037, 0.2], [0.001, 0.2]], '#2F8DFF', 0, 0.02, 0, { s: 18 }); s.ring(0.1, 0.008, BRASS, 0, 0.05, 0, Q, 0, 20).lathe([[0.05, -0.02], [0.062, -0.018], [0.056, 0], [0.066, 0.02]], BRASS, 0, -0.045, 0, { s: 14 }).ring(0.031, 0.007, BRASS, 0, 0.152, 0, Q, 0, 12);
    s.row(4, (i) => { const a = i * Q + 0.785; s.bend([[Math.sin(a) * 0.1, 0.05, Math.cos(a) * 0.1], [Math.sin(a) * 0.096, 0.0, Math.cos(a) * 0.096], [Math.sin(a) * 0.058, -0.035, Math.cos(a) * 0.058]], 0.0055, BRASS, { s: 5, n: 5 }); });
    s.plate([[-0.036, 0.034], [0, 0.044], [0.036, 0.034], [0.032, -0.012], [0, -0.042], [-0.032, -0.012]], 0.014, '#E2FAFF', { y: 0.05, z: 0.1, ry: Q, bevel: 0.003 }); return cork(s, 0.216, 0.026); },
  // A copper pot of chowder with a crab claw, a ladle and steam.
  chowder: (s) => { s.lathe([[0.001, -0.05], [0.08, -0.048], [0.12, -0.02], [0.135, 0.03], [0.125, 0.075], [0.14, 0.085], [0.14, 0.096], [0.12, 0.094], [0.115, 0.07], [0.001, 0.07]], '#D9853B', 0, 0.02, 0, { s: 20 }).post(0.117, 0.01, '#FFE6A6', 0, 0.098, 0, 0.117, 20).ring(0.136, 0.006, '#A85A22', 0, 0.04, 0, Q, 0, 20);
    s.both((k) => s.bend([[k * 0.13, 0.07, 0.03], [k * 0.175, 0.075, 0.025], [k * 0.175, 0.075, -0.025], [k * 0.13, 0.07, -0.03]], 0.009, DARK)); s.plate([[0, 0], [0.02, 0.05], [0.0, 0.1], [0.03, 0.13], [0.035, 0.09], [0.05, 0.12], [0.07, 0.08], [0.05, 0.03], [0.03, 0]], 0.026, RED, { x: -0.03, y: 0.09, z: -0.05, bevel: 0.008, ry: 0.6 });
    s.ball(0.022, '#7CCB58', 0.05, 0.104, 0.045, 1, 0.5, 1).ball(0.02, RED, 0.01, 0.106, 0.07, 1, 0.5, 1).ball(0.024, CREAM, -0.055, 0.104, 0.04, 1, 0.5, 1); return s.bend([[0.05, 0.1, -0.02], [0.085, 0.17, -0.05], [0.12, 0.25, -0.085], [0.145, 0.262, -0.1]], 0.007, STEEL).ball(0.02, STEEL, 0.05, 0.102, -0.02, 1, 0.6, 1); },
};

/* ---- Worn on the back, relative to the middle of the shoulder blades, facing -Z. ---- */
const feather = (l, w) => [[0, 0], [w * 0.8, l * 0.25], [w, l * 0.6], [w * 0.55, l * 0.92], [0, l], [-w * 0.35, l * 0.8], [-w * 0.3, l * 0.3]];
export const BACKS = {
  // A slatted crate off the ferry, packed with bananas.
  banana: (s) => { const Z = -0.135, y = -0.17; s.box(0.27, 0.19, 0.12, '#6B4022', 0, y, Z); s.row(3, (i) => { for (const k of [-1, 1]) s.block(0.3, 0.052, 0.014, i % 2 ? OAK : '#C98A50', 0, y - 0.068 + i * 0.068, Z + k * 0.066); s.both((k) => s.block(0.014, 0.052, 0.13, OAK, k * 0.143, y - 0.068 + i * 0.068, Z)); });
    s.both((k) => { s.block(0.03, 0.21, 0.018, WOOD, k * 0.128, y, Z - 0.074); s.drum(0.007, 0.006, IRON, k * 0.128, y + 0.07, Z - 0.084, 6); }); s.plate([[-0.05, -0.02], [-0.02, -0.036], [0.025, -0.034], [0.056, -0.008], [0.05, 0.006], [0.02, -0.01], [-0.02, -0.01], [-0.044, 0.0]], 0.006, PEEL, { y: y + 0.012, z: Z - 0.076, ry: Q, bevel: 0.001 });
    s.row(6, (i) => { const x = (i - 2.5) * 0.043, t = (i - 2.5) * 0.02, z = Z + (i % 2 ? 0.026 : -0.028); banana(s, [[x * 0.5, 0.115 + (i % 2) * 0.02, z * 0.6 - 0.05], [x * 0.75, 0.085, z], [x + t, 0.01, z + (i % 2 ? 0.02 : -0.02)], [x + t * 1.4, -0.07, z], [x, -0.14, z]], 0.029); }); s.ball(0.03, RIPE, 0, 0.12, Z + 0.02, 1.5, 0.7, 1);
    s.row(4, (i) => s.ball(0.014, UNRIPE, (i - 1.5) * 0.028, 0.105, Z + 0.02, 1, 1, 1)); return s.both((k) => s.bend([[k * 0.1, 0.0, -0.06], [k * 0.12, 0.09, 0.02], [k * 0.12, -0.18, 0.02], [k * 0.1, -0.24, -0.06]], 0.012, '#1F3566')); },
  barrel: (s) => { s.lathe([[0.001, -0.17], [0.1, -0.17], [0.112, -0.16], [0.14, -0.05], [0.14, 0.05], [0.112, 0.16], [0.1, 0.17], [0.092, 0.15], [0.001, 0.15]], OAK, 0, -0.06, -0.14, { s: 14 }); for (const [y, r] of [[-0.12, 0.123], [-0.04, 0.141], [0.05, 0.141], [0.13, 0.12]]) s.ring(r, 0.009, IRON, 0, y - 0.06, -0.14, Q, 0, 18); s.row(14, (i) => { const a = (i / 14) * 6.283; s.box(0.004, 0.2, 0.004, '#7A4727', Math.sin(a) * 0.139, -0.06, -0.14 + Math.cos(a) * 0.139); });
    s.tube(0.016, 0.05, BRASS, 0, -0.14, -0.29).post(0.007, 0.03, BRASS, 0, -0.115, -0.3).box(0.034, 0.008, 0.01, BRASS, 0, -0.098, -0.3); return s.both((k) => s.bend([[k * 0.08, 0.1, -0.05], [k * 0.1, 0.1, 0.0], [k * 0.1, -0.16, 0.0], [k * 0.08, -0.2, -0.05]], 0.011, DARK)); },
  lantern: (s) => { s.lathe([[0.001, -0.02], [0.095, -0.02], [0.1, 0], [0.07, 0.025], [0.001, 0.025]], DARK, 0, -0.21, -0.14, { s: 6 }).lathe([[0.06, 0], [0.078, 0.06], [0.078, 0.14], [0.06, 0.19]], '#FFE07A', 0, -0.185, -0.14, { s: 12 }).ball(0.04, '#FF9B2F', 0, -0.1, -0.14, 1, 1.6, 1);
    s.row(6, (i) => { const a = i * 1.047; s.bend([[Math.sin(a) * 0.07, -0.19, -0.14 + Math.cos(a) * 0.07], [Math.sin(a) * 0.088, -0.09, -0.14 + Math.cos(a) * 0.088], [Math.sin(a) * 0.068, 0.0, -0.14 + Math.cos(a) * 0.068]], 0.006, BRASS, { s: 5, n: 6 }); }); return s.lathe([[0.1, 0], [0.095, 0.02], [0.05, 0.06], [0.025, 0.09], [0.02, 0.11], [0.001, 0.115]], DARK, 0, -0.005, -0.14, { s: 12 }).ring(0.034, 0.008, BRASS, 0, 0.135, -0.14, 0, 0, 12).ring(0.09, 0.006, BRASS, 0, -0.09, -0.14, Q); },
  shell: (s) => { s.lathe([[0.001, 0.1], [0.06, 0.095], [0.14, 0.06], [0.19, 0.0], [0.17, -0.02], [0.001, -0.02]], '#FF97B2', 0, -0.06, -0.08, { s: 20, rx: -Q }); s.row(9, (i) => { const a = (i - 4) * 0.33; s.bend([[Math.sin(a) * 0.03, -0.2 + Math.cos(a) * 0.03, -0.12], [Math.sin(a) * 0.13, -0.18 + Math.cos(a) * 0.17, -0.185], [Math.sin(a) * 0.21, -0.17 + Math.cos(a) * 0.27, -0.1]], 0.017 - Math.abs(i - 4) * 0.0015, i % 2 ? '#FFD3DF' : '#FF7F9F', { s: 5, n: 7 }); }); return s.both((k) => s.plate([[0, 0], [0.05, 0.03], [0.07, -0.01], [0.03, -0.05]], 0.05, '#FFB9CA', { x: k * 0.05, y: -0.22, z: -0.14, ry: Q * k, bevel: 0.01 })).ball(0.034, '#FFF9F2', 0, -0.2, -0.165, 1, 1, 1, 2); },
  wings: (s) => { s.block(0.13, 0.16, 0.05, PALE, 0, 0.0, -0.07); s.both((k) => { s.bend([[k * 0.04, 0.04, -0.09], [k * 0.2, 0.17, -0.13], [k * 0.36, 0.12, -0.15]], 0.017, BRASS); s.row(7, (i) => { const t = i / 6, x = 0.07 + t * 0.28, y = 0.06 + Math.sin(t * 2.4) * 0.1; s.plate(feather(0.3 + Math.sin(t * 2.6 + 0.3) * 0.13, 0.05), 0.012, i % 2 ? '#F4FAFF' : '#BFE1FF', { x: k * x, y, z: -0.12 - t * 0.03 - (i % 2) * 0.008, ry: Q, rz: Math.PI + k * (0.22 + t * 1.0), bevel: 0.003 }); }); s.row(4, (i) => s.plate(feather(0.16, 0.036), 0.012, '#FFFFFF', { x: k * (0.09 + i * 0.07), y: 0.09 + Math.sin(i * 0.8) * 0.05, z: -0.145, ry: Q, rz: Math.PI + k * (0.3 + i * 0.28), bevel: 0.003 })); }); return s.ball(0.03, GLASS, 0, 0.02, -0.1); },
  tank: (s) => { s.both((k) => { s.lathe([[0.001, -0.2], [0.04, -0.195], [0.064, -0.17], [0.066, 0.1], [0.05, 0.14], [0.02, 0.155], [0.016, 0.18], [0.001, 0.18]], '#F5BE3C', k * 0.075, -0.06, -0.13, { s: 14 }).ring(0.067, 0.007, DARK, k * 0.075, -0.0, -0.13, Q).ring(0.067, 0.007, DARK, k * 0.075, -0.17, -0.13, Q).drum(0.02, 0.022, RED, k * 0.075, 0.135, -0.13, 10); }); s.bend([[-0.075, 0.12, -0.13], [-0.04, 0.17, -0.13], [0.04, 0.17, -0.13], [0.075, 0.12, -0.13]], 0.011, STEEL).tube(0.032, 0.014, PALE, 0, -0.04, -0.2, 0.032, 14).tube(0.026, 0.016, CREAM, 0, -0.04, -0.202, 0.026, 14).box(0.004, 0.02, 0.004, RED, 0.004, -0.034, -0.212).block(0.18, 0.045, 0.03, DARK, 0, -0.08, -0.08); return s.bend([[0.0, 0.17, -0.13], [0.14, 0.14, -0.08], [0.16, 0.02, 0.02]], 0.01, COAL); },
  // A compact twin-jet pack: two short nozzles, a central battery and a bright status light.
  sky: (s) => {
    s.block(0.2, 0.22, 0.1, '#33424D', 0, -0.02, -0.12);
    s.both((k) => {
      s.lathe([[0.001, -0.2], [0.045, -0.19], [0.065, -0.12], [0.06, 0.08], [0.035, 0.15], [0.001, 0.16]], '#D5DEE6', k * 0.075, -0.04, -0.14, { s: 12 });
      s.ring(0.064, 0.009, '#F2B632', k * 0.075, -0.13, -0.14, Q, 0, 14);
      s.tube(0.032, 0.08, '#FF8A3C', k * 0.075, -0.04, -0.23, 0.025, 10);
    });
    s.ball(0.026, '#7FE8FA', 0, 0.08, -0.18, 1, 1, 0.5, 2);
    return s.bend([[-0.09, 0.1, -0.1], [0, 0.15, -0.08], [0.09, 0.1, -0.1]], 0.012, '#F2B632');
  },
};

/* ---- Gliders, relative to the feet. ---- */
/** A curved sail made of panels, with ribs, a scalloped back edge and lines to a bar. */
function sail(s, colors, { w = 2.8, d = 1.3, y = 2.9, droop = 0.62, n = 10, sweep = 0, belly = 0.2, rib = DARK } = {}) {
  const row = 4, p = (i, j) => { const u = (i / n) * 2 - 1, v = j / row, long = d * (1 - u * u * 0.45); return [u * w / 2, y - u * u * droop + Math.sin(v * Math.PI) * belly - v * 0.05, d * 0.45 - Math.abs(u) * sweep - v * long]; };
  for (let i = 0; i < n; i++) {
    const at = [], quad = (a, b, c, e) => at.push(...a, ...b, ...c, ...a, ...c, ...e), low = ([x, q, z]) => [x, q - 0.03, z];
    for (let j = 0; j < row; j++) { quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)); quad(low(p(i, j)), low(p(i, j + 1)), low(p(i + 1, j + 1)), low(p(i + 1, j))); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.computeVertexNormals();
    s.add(g, colors[i % colors.length]);
  }
  for (let i = 0; i <= n; i += 2) s.bend([0, 1, 2, 3, 4].map((j) => { const [a, b, c] = p(i, j); return [a, b + 0.01, c]; }), 0.016, rib, { s: 5, n: 6 });
  s.bend(Array.from({ length: 7 }, (_, i) => p((i * n) / 6, 0)), 0.028, rib, { s: 6, n: 14 });
  s.both((k) => { for (const t of [0.24, 0.42]) { const a = p(n * (0.5 + k * t), 1); s.bend([a, [k * 0.42, 1.98, 0.05]], 0.008, COAL, { s: 4, n: 2 }); } });
  return s.bend([[-0.48, 1.95, 0.05], [-0.3, 2.0, 0.05], [0.3, 2.0, 0.05], [0.48, 1.95, 0.05]], 0.022, IRON).both((k) => s.tube(0.03, 0.01, DARK, k * 0.48, 1.95, 0.05));
}
export const GLIDERS = {
  // A banana with a sail slung underneath and a tiny wheelhouse on top.
  banana: (s) => { sail(s, [PEEL, '#FFF0B0'], { w: 3.5, d: 1.25, n: 12, sweep: 0.45, droop: 0.5, belly: 0.24, rib: '#1F3566' }); banana(s, [[0, 3.72, -1.5], [0, 3.42, -1.18], [0, 3.16, -0.6], [0, 3.1, 0.05], [0, 3.2, 0.7], [0, 3.5, 1.3]], 0.27, { stalk: 0.12 });
    s.block(0.3, 0.26, 0.36, WHITE_, 0, 3.46, -0.12).block(0.38, 0.05, 0.46, '#1F3566', 0, 3.61, -0.12).both((k) => s.block(0.012, 0.11, 0.2, GLASS, k * 0.152, 3.49, -0.12)).block(0.2, 0.11, 0.012, GLASS, 0, 3.49, 0.066).post(0.05, 0.2, RED, 0, 3.72, -0.2, 0.05, 10).ring(0.052, 0.012, CREAM, 0, 3.77, -0.2, Q, 0, 12);
    s.both((k) => { s.ring(0.12, 0.034, RED, k * 0.27, 3.16, 0.3, 0, Q, 14); s.row(3, (i) => s.ball(0.035, '#A8691F', k * (0.24 - i * 0.03), 3.24 - i * 0.05, 0.62 + i * 0.12 - 1.4, 0.4, 0.8, 1.5)); }); return s; },
  tarp: (s) => { sail(s, ['#EFE3C6', '#D9683B'], {}); return s.block(0.34, 0.3, 0.012, '#7FA9C9', 0.5, 3.0, -0.1, Q); },
  gull: (s) => { sail(s, ['#FFFFFF', '#E1EBF3'], { w: 3.8, d: 0.95, droop: 0.42, sweep: 0.55, rib: '#8FA6B8' }).lathe([[0.001, 0.62], [0.07, 0.54], [0.15, 0.4], [0.2, 0.15], [0.17, -0.3], [0.08, -0.7], [0.001, -0.8]], '#FFFFFF', 0, 3.0, 0.4, { flat: true, s: 12 }).lathe([[0.001, 0.32], [0.05, 0.14], [0.065, 0]], '#F5A62E', 0, 2.97, 0.96, { flat: true, s: 8 }); s.both((k) => s.ball(0.036, COAL, k * 0.115, 3.06, 0.8).plate([[0, 0], [-0.4, 0.05], [-0.42, -0.05]], 0.12, '#CBD8E2', { x: k * 0.08, y: 3.0, z: -0.3, rz: Q, bevel: 0.01 })); return s; },
  storm: (s) => { sail(s, ['#8B4DF2', '#4A35A8'], { w: 3.4, d: 1.7, n: 12, sweep: 0.75, droop: 0.5, belly: 0.3, rib: '#E3BEFF' }); s.ring(0.46, 0.035, '#E3BEFF', 0, 3.16, -0.1, Q, 0, 24).ball(0.16, '#F8E6FF', 0, 3.15, -0.1, 1, 0.7, 1, 2); return s.both((k) => s.plate([[0, 0.2], [0.09, 0.2], [0.05, 0.05], [0.13, 0.05], [-0.04, -0.24], [0.01, -0.02], [-0.06, -0.02]], 0.04, '#FFE35A', { x: k * 0.75, y: 3.08, z: 0.05, rz: Q, bevel: 0.006 })); },
  umbrella: (s) => { const R = 1.45, n = 12; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, b = ((i + 1) / n) * 6.283, m = (a + b) / 2, q = (t, k, y) => [Math.sin(t) * R * k, 2.72 + y, Math.cos(t) * R * k], ring = [[0, 0.62], [0.4, 0.55], [0.75, 0.33], [1, 0]], at = []; for (let j = 0; j < 3; j++) { const [k0, y0] = ring[j], [k1, y1] = ring[j + 1], A = q(a, k0, y0), B = q(b, k0, y0), C = q(b, k1, y1), D = q(a, k1, y1); at.push(...A, ...D, ...C, ...A, ...C, ...B, ...A, ...C, ...D, ...A, ...B, ...C); } const e = q(m, 1.02, -0.16), A = q(a, 1, 0), C = q(b, 1, 0); at.push(...A, ...e, ...C, ...A, ...C, ...e); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.computeVertexNormals(); s.add(g, i % 2 ? '#F6CF52' : '#EF5145'); s.bend([q(a, 0.02, 0.62), q(a, 0.75, 0.31), q(a, 1, -0.02)], 0.014, DARK, { s: 5, n: 5 }); }
    s.post(0.026, 1.5, OAK, 0, 2.55, 0).cone(0.05, 0.22, BRASS, 0, 3.46, 0).ball(0.05, BRASS, 0, 3.35, 0); return s.bend([[0, 1.85, 0], [0, 1.72, 0.02], [0, 1.67, 0.1], [0, 1.73, 0.17]], 0.03, WOOD); },
  ray: (s) => { const wing = [[0.9, 0.0], [0.75, 0.3], [0.45, 0.9], [-0.05, 1.7], [-0.25, 1.85], [-0.3, 1.2], [-0.62, 0.5], [-0.72, 0.0]]; s.both((k) => { s.plate(wing, 0.09, '#2F8FBE', { y: 2.9, rz: -k * Q + k * 0.14, bevel: 0.035 }); s.plate(wing.map(([a, b]) => [a * 0.7, b * 0.72]), 0.05, '#7ADCF0', { y: 2.85, rz: -k * Q + k * 0.14, bevel: 0.015 }).plate([[0, 0], [0.26, 0.03], [0.24, 0.11], [0, 0.1]], 0.04, '#23729A', { x: k * 0.2, y: 2.86, z: 0.82, rz: Q, bevel: 0.01 }).ball(0.06, CREAM, k * 0.26, 2.99, 0.6).ball(0.034, COAL, k * 0.28, 3.02, 0.63).bend([[k * 0.8, 2.8, 0], [k * 0.42, 2.0, 0.05]], 0.012, COAL, { s: 4, n: 2 }); s.row(4, (i) => s.ball(0.05, '#BDF3FF', k * (0.35 + i * 0.22), 2.99 - i * 0.03, 0.1 - i * 0.07, 1, 0.4, 1)); });
    s.lathe([[0.001, 0.85], [0.18, 0.75], [0.27, 0.4], [0.22, -0.2], [0.09, -0.65], [0.04, -0.8], [0.02, -1.9], [0.001, -2.0]], '#2F8FBE', 0, 2.92, 0, { flat: true, s: 12 }).plate([[0, 0], [-0.24, 0.16], [-0.16, 0]], 0.02, '#23729A', { y: 2.95, z: -1.0 }); return s.bend([[-0.48, 1.95, 0.05], [-0.3, 2.0, 0.05], [0.3, 2.0, 0.05], [0.48, 1.95, 0.05]], 0.022, IRON); },
  // A folded delta kite with a bright spine and two trailing ribbons.
  kite: (s) => {
    sail(s, ['#FFE58A', '#FF9A5C'], { w: 3.2, d: 1.55, n: 8, sweep: 0.7, droop: 0.35, belly: 0.12, rib: '#E2574C' });
    s.both((k) => s.plate([[0, 0], [k * 1.25, 0.15], [k * 1.05, -0.35], [k * 0.25, -0.55]], 0.035, '#FFF3DA', { y: 2.96, z: 0.25, bevel: 0.008 }));
    s.bend([[0, 1.95, 0.05], [0, 2.95, 0.1], [0, 3.65, 0.05]], 0.025, '#E2574C');
    return s.both((k) => s.bend([[k * 0.35, 1.95, 0.05], [k * 0.65, 1.45, -0.15], [k * 0.5, 0.95, -0.3]], 0.018, k > 0 ? '#5CE0B0' : '#42D7D0', { s: 6, n: 8 }));
  },
  // A broad reef-ray sail, with a separate tail and fin lights.
  reef: (s) => {
    sail(s, ['#42D7D0', '#2F86E8'], { w: 4.1, d: 1.1, n: 10, sweep: 0.25, droop: 0.72, belly: 0.28, rib: '#B8F4FF' });
    s.lathe([[0.001, 0.55], [0.12, 0.45], [0.2, 0.15], [0.16, -0.35], [0.06, -0.65], [0.001, -0.7]], '#2F86E8', 0, 2.95, 0.35, { flat: true, s: 12 });
    s.both((k) => {
      s.plate([[0, 0], [k * 0.55, 0.12], [k * 0.4, -0.25], [k * 0.1, -0.32]], 0.045, '#7FE8FA', { y: 2.92, z: 0.45, bevel: 0.012 });
      s.ball(0.045, '#FFE58A', k * 0.32, 2.98, 0.18, 1, 0.6, 1, 2);
    });
    return s.bend([[0, 2.8, -0.3], [0, 2.2, -0.8], [0, 1.55, -1.1]], 0.025, '#B8F4FF', { s: 8, n: 10 });
  },
};

/* ---- Found on the ground ---- */
const round = (s, x, y, z, r, l, tip, c = BRASS) => s.lathe([[0.001, 0], [r * 1.12, 0], [r * 1.12, l * 0.05], [r * 0.92, l * 0.09], [r, l * 0.12], [r, l * 0.62], [r * 0.72, l * 0.7]], c, x, y, z, { s: 7 }).lathe([[r * 0.72, l * 0.69], [r * 0.66, l * 0.84], [r * 0.3, l * 0.97], [0.001, l]], tip, x, y, z, { s: 7 });
const tray = (s, w, h, d, c) => { s.block(w, h, d, c, 0, h / 2, 0, 0, 0, 0, 0.014); s.both((k) => s.block(w + 0.02, 0.022, 0.014, COAL, 0, h * 0.72, k * d / 2, 0, 0, 0, 0.004)); return s; };
export const LOOT = {
  // Small open box of pistol rounds.
  ammo_light: (s) => { tray(s, 0.26, 0.11, 0.16, '#F2C94C'); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) round(s, -0.096 + i * 0.048, 0.1, -0.046 + j * 0.046, 0.016, 0.075, '#D9783A'); return s; },
  // A strip of rifle rounds leaning on a green tin.
  ammo_medium: (s) => { s.block(0.26, 0.17, 0.12, '#5BB985', 0, 0.085, -0.04, 0, 0, 0, 0.018).block(0.27, 0.03, 0.13, '#3F8F63', 0, 0.165, -0.04).bend([[-0.05, 0.18, -0.04], [-0.045, 0.215, -0.04], [0.045, 0.215, -0.04], [0.05, 0.18, -0.04]], 0.009, COAL); s.row(6, (i) => round(s, -0.11 + i * 0.044, 0.005, 0.065, 0.017, 0.15, '#C9D4DC')); return s.box(0.27, 0.022, 0.03, IRON, 0, 0.04, 0.066); },
  // Four big rifle rounds in a rack.
  ammo_heavy: (s) => { s.block(0.3, 0.05, 0.13, '#3F86BE', 0, 0.025, 0, 0, 0, 0, 0.012); s.row(4, (i) => round(s, -0.1 + i * 0.067, 0.03, 0, 0.026, 0.25, '#7FD3FF')); return s.block(0.3, 0.02, 0.08, '#2C6592', 0, 0.12, 0); },
  // A heap of red shells.
  ammo_shells: (s) => { const one = (x, y, z, flat, a = 0) => flat ? s.tube(0.03, 0.1, RED, x, y, z, 0.03, 12).tube(0.032, 0.035, BRASS, x, y, z - 0.06, 0.032, 12) : s.post(0.03, 0.11, RED, x, y + 0.085, z, 0.03, 12).post(0.032, 0.04, BRASS, x, y + 0.02, z, 0.032, 12).post(0.02, 0.006, '#B8362A', x, y + 0.142, z, 0.02, 8); one(-0.075, 0.0, -0.02); one(0.0, 0.0, -0.04); one(0.075, 0.0, -0.02); one(-0.04, 0.032, 0.09, true); one(0.045, 0.032, 0.1, true); return one(0.005, 0.085, 0.09, true); },
  // One finned depth charge.
  ammo_rockets: (s) => { s.lathe([[0.001, 0], [0.05, 0.01], [0.055, 0.05], [0.085, 0.09], [0.09, 0.22], [0.075, 0.29], [0.035, 0.34], [0.001, 0.35]], '#A65BD6', 0, 0, 0, { s: 14 }).ring(0.091, 0.008, '#F5D9FF', 0, 0.12, 0, Q).ring(0.09, 0.008, '#F5D9FF', 0, 0.21, 0, Q).post(0.02, 0.03, BRASS, 0, 0.36, 0); return s.row(4, (i) => s.plate([[0.04, 0.09], [0.12, 0.05], [0.12, -0.02], [0.04, 0.02]], 0.014, DARK, { ry: i * Q, bevel: 0.003 })); },
  // The same thing in flight, along +Z.
  charge: (s) => { s.lathe([[0.001, 0.2], [0.03, 0.19], [0.06, 0.13], [0.07, 0.05], [0.07, -0.08], [0.04, -0.14], [0.035, -0.2], [0.001, -0.2]], RED, 0, 0, 0, { flat: true, s: 12 }).ring(0.071, 0.008, CREAM, 0, 0, 0.02).tube(0.03, 0.05, '#FFC94D', 0, 0, -0.22, 0.012); return s.row(4, (i) => s.plate([[-0.1, 0.05], [-0.18, 0.12], [-0.23, 0.12], [-0.2, 0.03]], 0.012, DARK, { rz: i * Q, bevel: 0.002 })); },
  // Rough logs and a sawn plank, tied together.
  wood: (s) => { const log = (x, y, r, c) => { s.tube(r, 0.6, c, x, y, 0, r * 0.94, 11); s.both((k) => s.tube(r * 0.86, 0.008, '#F0CB92', x, y, k * 0.301, r * 0.86, 11).ring(r * 0.45, 0.006, '#C78F52', x, y, k * 0.305, 0, 0, 10)); }; log(-0.11, 0.09, 0.09, '#8F5A33'); log(0.09, 0.085, 0.085, '#A56B3E'); log(-0.01, 0.23, 0.08, '#99613A'); s.both((k) => s.bend([[-0.2, 0.09, k * 0.17], [-0.1, 0.25, k * 0.17], [0.0, 0.32, k * 0.17], [0.12, 0.24, k * 0.17], [0.18, 0.08, k * 0.17], [0.0, 0.0, k * 0.17]], 0.012, '#EBD9A8', { closed: true, s: 5 })); return s.block(0.12, 0.03, 0.66, '#E0AE6C', 0.12, 0.2, 0.01, 0, 0.12, -0.5); },
  // Cut and rough stone, stacked.
  stone: (s) => { const rock = (r, c, x, y, z, sx, sy, sz, a) => { const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.84 + 0.24 * Math.abs(Math.sin(p.getX(i) * 40 + p.getY(i) * 57 + p.getZ(i) * 31 + a)); p.setXYZ(i, p.getX(i) * k * sx, p.getY(i) * k * sy, p.getZ(i) * k * sz); } g.computeVertexNormals(); s.add(g, c, x, y, z, 0, a); }; rock(0.17, '#A9A7AA', -0.16, 0.11, 0.02, 1, 0.75, 1, 0); rock(0.15, '#C2BFC0', 0.14, 0.1, 0.05, 1.1, 0.75, 1, 1); rock(0.13, '#8F9096', 0.0, 0.09, -0.15, 1.2, 0.8, 0.9, 2); s.block(0.26, 0.13, 0.17, '#D3CDC8', 0.0, 0.265, 0.0, 0.06, 0.4, 0.05); return rock(0.07, '#B5B2B4', 0.2, 0.05, 0.2, 1, 0.8, 1, 4); },
  // An I-beam, a sheet and a gear.
  metal: (s) => { const beam = (x, y, z, a, c) => s.plate([[-0.07, 0.07], [0.07, 0.07], [0.07, 0.045], [0.014, 0.034], [0.014, -0.034], [0.07, -0.045], [0.07, -0.07], [-0.07, -0.07], [-0.07, -0.045], [-0.014, -0.034], [-0.014, 0.034], [-0.07, 0.045]], 0.62, c, { x, y, z, ry: a, bevel: 0.004 }); beam(0, 0.07, -0.08, 0.1, '#8FA8BD'); beam(0, 0.07, 0.1, -0.08, '#A9C0D2'); beam(0, 0.215, 0.0, 0.05, '#BFD2E0'); const teeth = []; for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; for (const [d, r] of [[0, 0.075], [0.18, 0.1], [0.38, 0.1], [0.52, 0.075]]) teeth.push([Math.cos(a + d) * r, Math.sin(a + d) * r]); } return s.plate(teeth, 0.03, BRASS, { x: 0.12, y: 0.31, z: 0, rz: Q, bevel: 0.004, holes: [Array.from({ length: 8 }, (_, i) => [Math.cos(-i * 0.785) * 0.032, Math.sin(-i * 0.785) * 0.032])] }); },
  // A dog tag on a chain, for bringing a teammate back.
  card: (s) => { const tag = (k) => [[-0.17, -0.28], [0.17, -0.28], [0.2, -0.24], [0.2, 0.2], [0.12, 0.3], [-0.12, 0.3], [-0.2, 0.2], [-0.2, -0.24]].map(([a, b]) => [a * k, b * k]); s.plate(tag(1), 0.06, '#FFD23C', { y: 0.5, ry: Q, bevel: 0.016 }).plate(tag(0.84), 0.08, '#2E6FC4', { y: 0.49, ry: Q, bevel: 0.012 }); s.both((k) => s.ball(0.075, '#FFFFFF', 0, 0.58, k * 0.045, 1, 1, 0.4, 2).lathe([[0.001, 0.09], [0.05, 0.08], [0.1, 0.03], [0.115, 0]], '#FFFFFF', 0, 0.36, k * 0.02, { s: 12 })); return s.ring(0.04, 0.012, STEEL, 0, 0.82, 0).bend([[0, 0.86, 0], [0.16, 0.98, 0], [0, 1.12, 0], [-0.16, 0.98, 0]], 0.01, STEEL, { closed: true }); },
};
