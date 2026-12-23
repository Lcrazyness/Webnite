// The gray test room as plain data.
import { createBuilder } from './builder.js';

const { boxes, signs, box, ramp, sign } = createBuilder();

// Floor and outer walls
box([72, 1, 72], [0, -1, 0]);
box([72, 7, 1], [0, 0, -36.5], { tone: 2 });
// The south wall has a doorway out to the harbor.
box([46, 7, 1], [-13, 0, 36.5], { tone: 2 });
box([22, 7, 1], [25, 0, 36.5], { tone: 2 });
box([4, 4, 1], [12, 3, 36.5], { tone: 2 });
box([74, 9, 74], [0, -10, 0], { tone: 2 });
sign('HARBOR  swing and dive', 12, 3.5, 35.97, Math.PI);
box([1, 7, 74], [-36.5, 0, 0], { tone: 2 });
box([1, 7, 74], [36.5, 0, 0], { tone: 2 });

// Stairs with 0.2 m steps, up to a 3 m gallery, a drop on the far side
for (let i = 0; i < 15; i++) box([4, 0.2 * (i + 1), 0.36], [-10, 0, -8 - i * 0.36]);
box([4, 3, 6], [-10, 0, -16.22]);
sign('STAIRS  0.2 m steps', -10, 1.2, -7.75);

// Slopes on both sides of the 46 degree limit
for (const [i, d] of [20, 35, 45, 52].entries()) {
  const x = 0 + i * 5, end = ramp(x, -8, 4, d, 3);
  box([4, 3, 4], [x, 0, end - 2]);
  sign(`${d}\u00b0${d > 46 ? '  too steep' : ''}`, x, 0.45, -7.7);
}

// Mantle blocks, left to right: 1.0, 1.6, 2.3 and one just out of reach
for (const [i, h] of [1.0, 1.6, 2.3, 2.7].entries()) {
  const z = 14 - i * 6;
  box([4, h, 4], [-24, 0, z], { tone: 1 });
  sign(`MANTLE  ${h.toFixed(1)} m${h > 2.3 ? '  too high' : ''}`, -21.95, Math.min(h * 0.6, 1.5), z, Math.PI / 2);
}

// Slide lane: a downhill run-up, then three low beams
const top = ramp(18, 20, 5, 18, 3.4);
box([5, 3.4, 5], [18, 0, top - 2.5]);
for (let i = 0; i < 9; i++) box([1.8, 3.4 - i * 0.36, 0.42], [21.4, 0, top - 4.6 + i * 0.42]);
for (const z of [22.5, 25.5, 28.5]) {
  box([5.6, 0.5, 0.5], [18, 1.2, z], { tone: 3 });
  box([0.4, 1.7, 0.6], [15, 0, z], { tone: 2 });
  box([0.4, 1.7, 0.6], [21, 0, z], { tone: 2 });
}
sign('SLIDE under the beams', 18, 2.1, 22.2, Math.PI);

// Jump pads: gaps that need a run, a sprint, then a slide jump
for (const [x, w] of [[-12, 3], [-6.4, 2.4], [0.3, 2.4]]) box([w, 1.1, 3], [x, 0, 24], { tone: 1 });
box([1.6, 0.55, 3], [-14.3, 0, 24]);
box([2.6, 1.1, 3], [8.6, 0, 24], { tone: 1 });
sign('GAPS  2.9 m, 4.3 m, 5.8 m', -12, 0.6, 22.45, Math.PI);

// Snag test: a corridor of door frames, curbs and small props
for (const s of [-1, 1]) box([0.2, 3, 14], [29 + s * 1.6, 0, -8], { tone: 2 });
for (const z of [-3, -7, -11]) {
  for (const s of [-1, 1]) box([1.0, 3, 0.3], [29 + s * 1.0, 0, z], { tone: 1 });
  box([1.0, 0.8, 0.3], [29, 2.2, z], { tone: 1 });
}
for (const [i, z] of [-5, -9, -13].entries()) box([3, 0.12 + i * 0.05, 0.6], [29, 0, z]);
for (const [x, z, s] of [[28.1, -5.8, 0.3], [30, -9.7, 0.25], [28.3, -12.2, 0.35]]) box([s, s, s], [x, 0, z], { yaw: 0.5, tone: 3 });
sign('SNAG TEST  doors, curbs, props', 29, 2.62, -2.82);

// Drop tower for hard landings, climbed by mantling
box([5, 6, 5], [-26, 0, -22]);
box([2.5, 2, 2.5], [-21.5, 0, -18.5], { tone: 1 });
box([2.5, 4, 2.5], [-21.5, 0, -21.6], { tone: 1 });
box([2.8, 9, 2.8], [-26.8, 0, -23], { tone: 2 });
box([1.8, 7.6, 1.8], [-24.4, 0, -23.4], { tone: 1 });
sign('DROP TOWER  6 m and 9 m', -25, 3.4, -19.45);

// Loose cover in the middle, at odd angles
box([2.4, 0.8, 1.2], [4, 0, 6], { yaw: 0.4, tone: 1 });
box([1.2, 1.3, 1.2], [6.2, 0, 7.6], { yaw: -0.3 });
box([0.9, 0.35, 0.9], [2.0, 0, 8.4], { yaw: 0.9, tone: 3 });

export const testRoom = {
  name: 'Test room',
  boxes,
  signs,
  spawn: { position: [0, 0, 12], yaw: Math.PI },
  /** Rounds walked by the other salvagers, clear of the obstacles. */
  patrols: [
    { salvager: 'bartholomew', points: [[-4, 2], [-15, 2], [-15, 17], [-4, 17]] },
    { salvager: 'juno', points: [[9.5, 0.5], [13.5, 0.5], [13.5, 14], [9.5, 14]], pace: 'run' },
    { salvager: 'tobin', points: [[-2, -3.5], [20, -3.5], [20, 3], [-2, 3]] },
  ],
};
