// Body poses as plain numbers. Each function fills a pose; the animator blends them.
// Space: +X the character's left, +Y up, +Z forward, metres and radians.
import { clamp, lerp, smooth } from '../../shared/sim/math.js';

export const HIP = 0, HIP_TURN = 3, CHEST = 6, HEAD = 9, FOOT = [12, 16], HAND = [20, 24], ELBOW = [28, 31], SIZE = 34;
const TAU = Math.PI * 2;
export const createPose = () => new Float32Array(SIZE);

const set = (p, at, ...values) => { for (let i = 0; i < values.length; i++) p[at + i] = values[i]; };
const table = (x, xs, ys) => {
  let i = 1;
  while (i < xs.length - 1 && x > xs[i]) i++;
  return lerp(ys[i - 1], ys[i], clamp((x - xs[i - 1]) / (xs[i] - xs[i - 1]), 0, 1));
};

/** Ground covered by one full cycle of two steps. */
export const strideLength = (speed) => table(speed, [0, 2.5, 3, 5.5, 7.5, 9], [0.9, 1.35, 1.55, 2.55, 3.25, 3.6]);

/** Walk, run and sprint in any direction. A planted foot moves back exactly as fast as the body moves on. */
export function stride(p, { phase, speed, dirX, dirZ }) {
  const run = clamp((speed - 3) / 2.5, 0, 1), sprint = clamp((speed - 5.5) / 2, 0, 1), some = clamp(speed / 2, 0, 1);
  const duty = table(speed, [0, 3, 5.5, 7.5], [0.66, 0.6, 0.4, 0.33]);
  const reach = duty * strideLength(speed);
  const lift = table(speed, [0, 3, 5.5, 7.5], [0.05, 0.1, 0.25, 0.36]);
  for (const i of [0, 1]) {
    const side = i ? -1 : 1, t = (phase + i * 0.5) % 1;
    let along, up, pitch;
    if (t < duty) {
      const k = t / duty, off = Math.max(0, (k - 0.6) / 0.4) ** 2;
      along = reach * (0.5 - k);
      pitch = off * 0.6 - 0.16 * Math.max(0, 1 - k / 0.15) * some;
      up = 0.15 * Math.sin(Math.max(pitch, 0));
    } else {
      const k = (t - duty) / (1 - duty);
      along = reach * (smooth(k) - 0.5);
      up = 0.085 * (1 - k) ** 3 + lift * Math.sin(Math.PI * k ** 0.78);
      pitch = lerp(0.6, -0.16, smooth(k)) + Math.sin(Math.PI * Math.min(1, k * 1.5)) * lerp(0.15, 0.75, run);
    }
    // Backward and sideways steps roll the foot less.
    pitch *= lerp(0.35, 1, clamp(dirZ, 0, 1));
    set(p, FOOT[i], side * lerp(0.1, 0.062, run * Math.abs(dirZ)) + along * dirX, up, along * dirZ - 0.05 * run * dirZ, pitch);
  }
  const wave = Math.cos(TAU * phase), beat = Math.cos(2 * TAU * (phase - duty / 2)), sway = Math.sin(TAU * phase);
  const ahead = clamp(dirZ, -0.6, 1);
  set(p, HIP, sway * 0.02 * (1 - run), lerp(-0.022, -0.055, run) - 0.02 * sprint + beat * lerp(0.016, -0.034, run) * some, 0.02 * run);
  set(p, HIP_TURN, lerp(0.02, 0.1, run) * ahead + 0.1 * sprint, -0.13 * wave * dirZ, 0.045 * sway - 0.06 * dirX * run);
  set(p, CHEST, lerp(0.03, 0.1, run) * ahead + 0.1 * sprint, lerp(0.16, 0.34, run) * wave * dirZ, -0.05 * sway - 0.05 * dirX * run);
  set(p, HEAD, -(p[HIP_TURN] + p[CHEST]) * 0.8 + 0.02 * beat, -(p[HIP_TURN + 1] + p[CHEST + 1]) * 0.85, 0);
  for (const i of [0, 1]) {
    const side = i ? -1 : 1, a = -side * wave * (dirZ < -0.2 ? -0.7 : 1);
    const f = a * 0.5 + 0.5;
    const walk = [side * 0.07, -0.465 + 0.03 * f, 0.03 + 0.17 * a];
    const fast = [side * lerp(0.11, -0.07, f), lerp(-0.31, -0.19, f) + 0.1 * sprint * f, lerp(-0.17, 0.3, f) + 0.06 * sprint * a];
    set(p, HAND[i], ...walk.map((v, k) => lerp(v, fast[k], run)), lerp(0.4, 0.95, run));
    set(p, ELBOW[i], side * 0.35, -0.15 * run, -1);
  }
}

/** Resting hands give each salvager an attitude. [hand x, y, z, curl, elbow x, y, z], left then right. */
const REST = {
  odile: [[0.085, -0.455, 0.05, 0.4, 0.3, 0, -1], [-0.01, -0.395, 0.035, 0.55, -1, 0, -0.35]],
  bartholomew: [[-0.085, -0.17, 0.17, 0.8, 0.8, -0.8, -0.3], [-0.12, -0.44, 0.05, 0.5, -0.5, 0, -1]],
  juno: [[0.035, -0.385, 0.05, 0.6, 1, 0, -0.35], [-0.035, -0.385, 0.05, 0.6, -1, 0, -0.35]],
  tobin: [[0.08, -0.455, 0.06, 0.4, 0.3, 0, -1], [0.09, -0.21, 0.165, 0.85, -0.8, -0.8, -0.3]],
  wren: [[0.05, -0.4, 0.045, 0.5, 1, 0, -0.45], [-0.075, -0.45, 0.06, 0.45, -0.4, 0, -1]],
  skip: [[0.15, -0.36, 0.07, 0.5, 1, 0, -0.45], [0.15, -0.36, 0.07, 0.5, -1, 0, -0.45]],
};

/** Standing still: breathing, slow weight shifts and small glances. */
export function idle(p, { time, who, offset = 0 }) {
  const t = time + offset, breath = Math.sin(t * 1.7), lean = Math.sin(t * 0.37) * 0.8 + Math.sin(t * 0.83) * 0.2;
  set(p, HIP, 0.03 * lean, -0.022 - 0.008 * Math.abs(lean) + 0.003 * breath, 0);
  set(p, HIP_TURN, 0, 0.06 * lean, 0.035 * lean);
  set(p, CHEST, -0.015 + 0.014 * breath, -0.05 * lean, -0.055 * lean);
  const glance = smooth(Math.sin(t * 0.29) * 4 - 2.6) - smooth(Math.sin(t * 0.29 + 2.4) * 4 - 2.6);
  set(p, HEAD, 0.01 * breath + 0.03, glance * 0.45, 0.03 * lean);
  set(p, FOOT[0], 0.112, 0, 0.045, 0);
  set(p, FOOT[1], -0.112, 0, -0.045, 0);
  REST[who].forEach((r, i) => {
    set(p, HAND[i], r[0], r[1] + 0.005 * breath, r[2], r[3]);
    set(p, ELBOW[i], r[4], r[5], r[6]);
  });
}

/** Turns a standing or striding pose into a crouched one. */
export function crouch(p, k, speed) {
  if (k <= 0) return;
  const moving = clamp(speed / 2, 0, 1);
  p[HIP + 1] -= 0.33 * k; p[HIP + 2] -= 0.07 * k;
  p[HIP_TURN] += 0.42 * k; p[CHEST] += 0.26 * k; p[HEAD] -= 0.55 * k;
  p[FOOT[0] + 2] += 0.13 * k * (1 - moving); p[FOOT[1] + 2] -= 0.13 * k * (1 - moving);
  p[FOOT[1] + 3] += 0.45 * k * (1 - moving); p[FOOT[1] + 1] += 0.06 * k * (1 - moving);
  for (const i of [0, 1]) {
    const side = i ? -1 : 1, h = HAND[i], swing = p[h + 2];
    p[h] = lerp(p[h], side * 0.03, k); p[h + 1] = lerp(p[h + 1], -0.3, k);
    p[h + 2] = lerp(swing, 0.2 + swing * 0.5 * moving, k); p[h + 3] = lerp(p[h + 3], 0.7, k);
  }
}

export function slide(p, { time }) {
  const shake = Math.sin(time * 38) * 0.006;
  set(p, HIP, 0, -0.61 + shake, -0.12);
  set(p, HIP_TURN, -0.72, 0.18, 0.05);
  set(p, CHEST, 0.12, -0.1, 0.05);
  set(p, HEAD, 0.45, -0.08, -0.05);
  set(p, FOOT[0], 0.07, 0.035 + shake, 0.62, -0.55);
  set(p, FOOT[1], -0.13, 0.01, 0.2, 0.05);
  set(p, HAND[0], 0.16, -0.2, 0.34, 0.5);
  set(p, HAND[1], -0.24, -0.34, -0.2, 0.05);
  set(p, ELBOW[0], 0.8, -0.6, -0.4);
  set(p, ELBOW[1], -0.6, 0, -1);
}

/** Rising tucks the knees; falling opens the arms and paddles for balance. */
export function air(p, { rise, time, lead }) {
  const up = clamp(rise / 5, -1, 1) * 0.5 + 0.5, flail = Math.sin(time * 9) * (1 - up);
  set(p, HIP, 0, -0.03, 0);
  set(p, HIP_TURN, lerp(0.05, 0.16, up), 0, 0);
  set(p, CHEST, lerp(0.12, -0.02, up), 0, 0.05 * flail);
  set(p, HEAD, lerp(0.22, -0.12, up), 0, 0);
  for (const i of [0, 1]) {
    const side = i ? -1 : 1, front = side === lead;
    set(p, FOOT[i], side * 0.1, lerp(front ? 0.16 : 0.05, front ? 0.34 : 0.1, up), lerp(front ? 0.14 : -0.08, front ? 0.2 : -0.22, up), lerp(0.35, front ? 0.35 : 0.85, up));
    set(p, HAND[i], side * lerp(0.31, 0.17, up), lerp(0.02 + 0.07 * flail * side, front ? -0.24 : 0.04, up), lerp(0.1, front ? -0.1 : 0.27, up), lerp(0.1, 0.5, up));
    set(p, ELBOW[i], side * 0.6, -0.5, -0.8);
  }
}

/** Pull up, plant a knee, push over. Hands are pinned to the ledge by the animator. */
export function mantle(p, { t }) {
  const over = smooth((t - 0.35) / 0.65), pull = Math.sin(Math.PI * clamp(t * 1.2, 0, 1));
  set(p, HIP, 0, -0.16 * over * (1 - over) * 4 - 0.02, -0.05 * pull);
  set(p, HIP_TURN, 0.12 + 0.55 * pull * over, 0.12 * pull, 0.06 * pull);
  set(p, CHEST, 0.18 + 0.2 * pull, -0.08 * pull, 0);
  set(p, HEAD, -0.35 * (1 - over) - 0.2 * pull, 0, 0);
  set(p, FOOT[0], 0.11, 0.08 + 0.42 * pull * (1 - over * 0.4), 0.02 + 0.26 * pull, 0.35 * (1 - over));
  set(p, FOOT[1], -0.09, 0.1 * pull, -0.04 - 0.24 * pull, 0.75 * pull);
  for (const i of [0, 1]) {
    const side = i ? -1 : 1;
    set(p, HAND[i], side * 0.06, -0.36, 0.16, 0.25);
    set(p, ELBOW[i], side * 0.9, -0.2, -0.6);
  }
}

/** Unarmed aim: off hand guides, right hand levels at the target. */
export function aim(p, k) {
  if (k <= 0) return;
  const right = [-0.0, 0.0, 0.46, 0.15, -0.5, -1, -0.2], left = [-0.14, -0.13, 0.3, 0.4, 0.6, -1, -0.2];
  [left, right].forEach((v, i) => {
    for (let n = 0; n < 4; n++) p[HAND[i] + n] = lerp(p[HAND[i] + n], v[n], k);
    for (let n = 0; n < 3; n++) p[ELBOW[i] + n] = lerp(p[ELBOW[i] + n], v[4 + n], k);
  });
  p[CHEST + 1] *= 1 - k * 0.8; p[HIP_TURN + 1] *= 1 - k * 0.5; p[HEAD + 1] *= 1 - k;
}

/** Place a foot measured from the hips, turned with the pelvis. `down` runs along the legs, `front` ahead of them. */
function trail(p, i, x, down, front, point) {
  const a = p[HIP_TURN], c = Math.cos(a), s = Math.sin(a), hipY = 0.93 + p[HIP + 1];
  set(p, FOOT[i], x + p[HIP], hipY - down * c - front * s - 0.08, p[HIP + 2] - down * s + front * c, a + point);
}

/**
 * Swimming. `go` is 0 treading water to 1 under way, `deep` 0 at the surface to 1 diving, `climb` the path's slope in radians.
 */
export function swim(p, { phase, time, go, deep, climb }) {
  const t = TAU * phase, prone = go * lerp(1.12, 1.45, deep), bob = Math.sin(time * 2.1) * 0.025 * (1 - deep);
  set(p, HIP, 0, lerp(lerp(0.02, 0.1, go), -0.36, deep) + bob, -0.1 * go);
  set(p, HIP_TURN, lerp(0.12, prone, go) - climb * go * deep, 0.05 * Math.sin(t), 0);
  set(p, CHEST, lerp(0.06, -0.12 - 0.12 * (1 - deep), go), 0, 0);
  set(p, HEAD, lerp(-0.08, -0.62, go), 0, 0);
  // Breaststroke: reach, sweep wide, tuck in. Legs kick as the hands reach.
  const pull = smooth(Math.sin(t) * 0.5 + 0.5), wide = Math.max(0, Math.sin(t + 0.6)), kick = Math.max(0, Math.cos(t - 0.5));
  for (const i of [0, 1]) {
    const side = i ? -1 : 1, paddle = time * 3.4 + i * Math.PI;
    const flutter = Math.sin(time * 9 + i * Math.PI) * 0.09 * deep;
    trail(p, i, side * lerp(0.13 + 0.05 * Math.sin(paddle), 0.09 + 0.15 * kick * (1 - deep), go), lerp(0.72 + 0.07 * Math.cos(paddle), 0.84 - 0.24 * kick * (1 - deep), go), lerp(0.16 * Math.sin(paddle), flutter, go), lerp(0.45, 0.95, go));
    const scull = Math.sin(time * 3 + i * 0.8);
    const tread = [side * (0.2 + 0.1 * scull), -0.2 + 0.03 * scull, 0.24 - 0.05 * scull];
    const stroke = [side * lerp(-0.07, 0.12, pull) + side * wide * 0.2, lerp(0.42, -0.14, pull), lerp(0.16, 0.24, pull)];
    set(p, HAND[i], ...tread.map((v, k) => lerp(v, stroke[k], go)), 0.12);
    set(p, ELBOW[i], side, lerp(-0.6, -0.15, go), lerp(-0.4, 0.1, go));
  }
}

/** Hanging from the rope. `pitch` and `roll` tip the body along it; `rush` is speed forward, about -1 to 1. */
export function swing(p, { pitch, roll, rush, time }) {
  const sway = Math.sin(time * 2.6) * 0.04;
  set(p, HIP, 0, -0.02, 0);
  set(p, HIP_TURN, pitch * 0.75 - rush * 0.22, 0.1, roll * 0.75);
  set(p, CHEST, pitch * 0.15 + rush * 0.08, 0.12, roll * 0.15 + sway * 0.4);
  set(p, HEAD, -pitch * 0.7 - 0.05, 0.05, -roll * 0.6);
  trail(p, 0, 0.1 - roll * 0.3, 0.8, 0.12 + 0.3 * rush + sway, 0.45);
  trail(p, 1, -0.07 - roll * 0.3, 0.62, 0.3 * rush - 0.12 - sway, 0.8);
  set(p, HAND[1], -0.24, -0.16 + sway, 0.1 - rush * 0.18, 0.3);
  set(p, HAND[0], 0.02, 0.5, 0.1, 1);
  set(p, ELBOW[1], -0.8, -0.5, -0.5);
  set(p, ELBOW[0], 0.9, -0.2, 0.2);
}

/** Both hands on the gun: `point` 0 carries it across the body, 1 levels it. The animator puts the left hand on the front grip. */
export function armed(p, k, point) {
  if (k <= 0) return;
  const swing = p[HAND[1] + 2] * 0.12, right = [lerp(0.05, 0.02, point), lerp(-0.4, -0.07, point), lerp(0.16, 0.25, point) + swing * (1 - point), 1];
  for (let n = 0; n < 4; n++) p[HAND[1] + n] = lerp(p[HAND[1] + n], right[n], k);
  p[HAND[0] + 3] = lerp(p[HAND[0] + 3], 0.8, k);
  [-0.75, -1, -0.35].forEach((e, n) => { p[ELBOW[1] + n] = lerp(p[ELBOW[1] + n], e, k); });
  [0.5, -1, 0].forEach((e, n) => { p[ELBOW[0] + n] = lerp(p[ELBOW[0] + n], e, k); });
  // Turn the left shoulder forward behind the gun.
  const blade = 0.5 * k * point;
  p[CHEST + 1] = p[CHEST + 1] * (1 - 0.75 * k) - blade;
  p[HEAD + 1] = p[HEAD + 1] * (1 - 0.75 * k) + blade;
  p[CHEST] += 0.07 * k * point;
}

/** Knocked out: down on the knees, folded over. */
export function down(p) {
  set(p, HIP, 0, -0.6, 0);
  set(p, HIP_TURN, 0.35, 0.1, 0.06);
  set(p, CHEST, 0.85, 0.1, 0.1);
  set(p, HEAD, 0.6, 0.15, 0.1);
  set(p, FOOT[0], 0.14, 0.05, -0.36, 1.35);
  set(p, FOOT[1], -0.12, 0.05, -0.42, 1.35);
  set(p, HAND[0], 0.05, -0.46, 0.12, 0.35);
  set(p, HAND[1], -0.06, -0.44, 0.16, 0.35);
  set(p, ELBOW[0], 0.6, 0, -1);
  set(p, ELBOW[1], -0.6, 0, -1);
}

/** Skydiving: face down, arms back, legs trailing. `steep` 0 is flat, 1 is head first. */
export function dive(p, { time, steep, lean }) {
  const shake = Math.sin(time * 21) * 0.012, a = lerp(1.2, 1.75, steep);
  set(p, HIP, 0, 0.05, 0);
  set(p, HIP_TURN, a, 0, lean * 0.6);
  set(p, CHEST, -0.22, 0, lean * 0.2 + shake);
  set(p, HEAD, -0.75, 0, 0);
  for (const i of [0, 1]) {
    const side = i ? -1 : 1, flap = Math.sin(time * 13 + i * 2) * 0.03;
    trail(p, i, side * lerp(0.22, 0.09, steep), 0.78, -0.18 + flap, 0.9);
    set(p, HAND[i], side * lerp(0.4, 0.12, steep), lerp(0.12, -0.42, steep) + flap, lerp(0.02, -0.12, steep), 0.15);
    set(p, ELBOW[i], side * 0.7, -0.4, -0.7);
  }
}

/** Sitting, hands on a wheel. */
export function ride(p, { time, turn }) {
  const hum = Math.sin(time * 31) * 0.003;
  set(p, HIP, 0, -0.5 + hum, -0.1);
  set(p, HIP_TURN, -0.16, 0, turn * 0.12);
  set(p, CHEST, 0.14, 0, turn * 0.08);
  set(p, HEAD, 0.04, turn * 0.3, 0);
  for (const i of [0, 1]) {
    const side = i ? -1 : 1;
    set(p, FOOT[i], side * 0.14, 0.12, 0.52, -0.25);
    set(p, HAND[i], side * -0.02, -0.12 + side * turn * 0.08, 0.36, 1);
    set(p, ELBOW[i], side * 0.8, -0.5, -0.1);
  }
}

/** Hanging under a glider by both hands. */
export function glide(p, { time, rush, lean }) {
  const sway = Math.sin(time * 1.9) * 0.05;
  set(p, HIP, 0, 0, 0);
  set(p, HIP_TURN, 0.12 + 0.3 * rush, 0, lean * 0.7 + sway);
  set(p, CHEST, 0.02, 0, lean * 0.1);
  set(p, HEAD, 0.12, 0, 0);
  for (const i of [0, 1]) {
    const side = i ? -1 : 1;
    trail(p, i, side * 0.1, i ? 0.7 : 0.8, -0.1 - 0.22 * rush + sway * side, 0.6);
    set(p, HAND[i], side * 0.12, 0.5, 0.05, 1);
    set(p, ELBOW[i], side * 0.9, -0.2, 0.1);
  }
}

/** One hand on a tool. `swing` counts down from 1 to 0 through a hit; `item` holds something up instead, `sip` brings it to the mouth. */
export function tool(p, k, { swing, item, sip }) {
  if (k <= 0) return;
  const back = swing > 0.5 ? smooth((1 - swing) * 4) * smooth((swing - 0.5) * 4) + smooth((1 - swing) * 3) * 0.2 : 0, hit = swing > 0 && swing <= 0.62 ? Math.sin(Math.PI * clamp((0.62 - swing) / 0.62, 0, 1)) : 0;
  const rest = item ? [0.02, lerp(-0.26, 0.06, sip), lerp(0.34, 0.24, sip), 0.85] : [-0.04, -0.3, 0.24, 1];
  const up = [-0.06, 0.34, -0.02, 1], low = [0.14, -0.26, 0.46, 1];
  for (let n = 0; n < 4; n++) p[HAND[1] + n] = lerp(p[HAND[1] + n], lerp(lerp(rest[n], up[n], clamp(back, 0, 1)), low[n], hit), k);
  [-0.8, -0.6, -0.5].forEach((e, n) => { p[ELBOW[1] + n] = lerp(p[ELBOW[1] + n], e, k); });
  p[CHEST + 1] += (back * -0.35 + hit * 0.5) * k; p[CHEST] += (hit * 0.3 - back * 0.12) * k;
}

const beatOf = (t, n) => Math.sin(t * Math.PI * n);
/** Emotes. Each is a short looping pose set to its own beat. */
export const EMOTES = {
  wave(p, t) { idle(p, { time: t, who: 'odile' }); set(p, HAND[1], -0.16, 0.36, 0.12 + 0.02, 0.05); p[HAND[1]] += 0.12 * beatOf(t, 5); set(p, ELBOW[1], -1, -0.6, -0.2); set(p, HEAD, 0, 0.1, 0.08 * beatOf(t, 2.5)); },
  jig(p, t) {
    const b = beatOf(t, 3), up = Math.abs(beatOf(t, 3));
    set(p, HIP, 0.05 * b, -0.1 + 0.08 * up, 0); set(p, HIP_TURN, 0.05, 0.25 * b, 0.05 * b); set(p, CHEST, 0.05, -0.3 * b, -0.08 * b); set(p, HEAD, 0, 0.15 * b, 0.1 * b);
    for (const i of [0, 1]) { const s = i ? -1 : 1, k = Math.max(0, s * b); set(p, FOOT[i], s * 0.13, 0.26 * k, 0.2 * k, 0.3 * k); set(p, HAND[i], s * -0.05, -0.32, 0.1, 0.9); set(p, ELBOW[i], s, 0, -0.5); }
  },
  pump(p, t) {
    const b = beatOf(t, 4) * 0.5 + 0.5;
    set(p, HIP, 0, -0.12 * b - 0.02, -0.03 * b); set(p, HIP_TURN, 0.1 * b, Math.sin(t * 2) * 0.3, 0); set(p, CHEST, 0.12 * b, 0, 0); set(p, HEAD, 0.2 * b - 0.1, 0, 0);
    for (const i of [0, 1]) { const s = i ? -1 : 1, k = (Math.floor(t * 1.0) % 2 === i ? b : 0.2); set(p, FOOT[i], s * 0.18, 0, 0, 0); set(p, HAND[i], s * 0.14, lerp(-0.2, 0.5, k), 0.14, 1); set(p, ELBOW[i], s, -0.6, 0); }
  },
  robot(p, t) {
    const n = Math.floor(t * 2.5) % 4, a = [[-0.3, 0.2], [0.1, 0.2], [0.1, -0.35], [-0.3, -0.35]][n], turn = [0.4, 0, -0.4, 0][n];
    set(p, HIP, 0, -0.03, 0); set(p, HIP_TURN, 0, turn * 0.4, 0); set(p, CHEST, 0, turn, 0); set(p, HEAD, 0, -turn * 1.4, 0);
    for (const i of [0, 1]) { const s = i ? -1 : 1; set(p, FOOT[i], s * 0.13, 0, 0, 0); set(p, HAND[i], s * 0.1, a[i], 0.3, 0.1); set(p, ELBOW[i], s, 0, -0.4); }
  },
  // Wobble like jelly, then two claps overhead.
  jelly(p, t) {
    const b = beatOf(t, 2.2), q = Math.abs(beatOf(t, 2.2)), n = Math.floor(t * 0.7) % 3 === 2, clap = n ? Math.abs(beatOf(t, 2.2)) : 0;
    set(p, HIP, 0.09 * b, -0.13 + 0.09 * q, 0); set(p, HIP_TURN, 0.04, 0.22 * b, -0.2 * b); set(p, CHEST, 0.02, -0.2 * b, 0.26 * b); set(p, HEAD, 0.06 * q, 0.1 * b, 0.16 * b);
    for (const i of [0, 1]) { const s = i ? -1 : 1, k = Math.max(0, -s * b); set(p, FOOT[i], s * 0.17, 0.12 * k, 0, 0.35 * k); set(p, HAND[i], n ? s * lerp(-0.12, 0.2, clap) : s * 0.26, n ? 0.5 : -0.06 + 0.2 * s * b, n ? 0.1 : 0.18, 0.1); set(p, ELBOW[i], s, -0.5, -0.2); }
  },
  bow(p, t) { const k = smooth(clamp(Math.sin(t * 1.6) * 1.8, 0, 1)); idle(p, { time: t, who: 'odile' }); p[HIP_TURN] += 0.5 * k; p[CHEST] += 0.6 * k; p[HEAD] += 0.3 * k; p[HIP + 2] -= 0.16 * k; set(p, HAND[1], 0.12, -0.24, 0.2, 0.3); set(p, ELBOW[1], -1, -0.2, -0.3); set(p, HAND[0], 0.36, -0.2 + 0.1 * k, -0.1, 0.1); },
  windmill(p, t) {
    const a = t * 7; set(p, HIP, 0.03 * Math.sin(a), -0.08 + 0.03 * Math.cos(a), 0); set(p, HIP_TURN, 0.1, 0, 0.08 * Math.sin(a)); set(p, CHEST, 0.05, 0.1 * Math.sin(a), 0.1 * Math.cos(a)); set(p, HEAD, -0.1, 0, 0);
    for (const i of [0, 1]) { const s = i ? -1 : 1, k = a + i * Math.PI; set(p, FOOT[i], s * 0.16, Math.max(0, Math.sin(k)) * 0.08, 0, 0); set(p, HAND[i], s * 0.12, 0.45 * Math.sin(k), 0.45 * Math.cos(k), 0.2); set(p, ELBOW[i], s, -0.3, -0.3); }
  },
  salute(p, t) {
    idle(p, { time: t, who: 'bartholomew' });
    const k = smooth(clamp(Math.sin(t * 2.4) * 2, 0, 1));
    set(p, HAND[1], -0.18 * k, lerp(-0.2, 0.36, k), lerp(0.05, 0.22, k), 0.1);
    set(p, ELBOW[1], -1.1 * k, -0.65 * k, -0.2 * k);
    set(p, HEAD, 0, 0.12 * k, 0.04 * Math.sin(t * 3));
  },
  spin(p, t) {
    const a = t * 4, k = 0.5 + 0.5 * Math.sin(a);
    set(p, HIP, 0.04 * Math.sin(a), -0.08, 0); set(p, HIP_TURN, 0, a, 0.06 * Math.sin(a)); set(p, CHEST, 0.08, -0.2 * Math.sin(a), 0); set(p, HEAD, 0, -0.25 * Math.sin(a), 0);
    for (const i of [0, 1]) { const side = i ? -1 : 1; set(p, FOOT[i], side * (0.14 + 0.08 * k), 0.12 * k, 0.12 * k, 0.2 * k); set(p, HAND[i], side * 0.42, 0.12 + 0.25 * k, 0.18, 0.25); set(p, ELBOW[i], side * 0.7, -0.25, -0.35); }
  },
};
