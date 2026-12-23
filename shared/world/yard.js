// The duel yard: an open court with cover every 8 to 12 m. Half is written; the other half is its mirror through the middle.
import { createBuilder } from './builder.js';
import { BED } from './harbor.js';

export const CENTER = { x: 95, z: 0 }, HALF = 22;
const { boxes, signs, box, sign } = createBuilder();

const pair = (size, x, z, y = 0, options = {}) => {
  box(size, [CENTER.x + x, y, CENTER.z + z], options);
  box(size, [CENTER.x - x, y, CENTER.z - z], options);
};

box([HALF * 2 + 2, -BED, HALF * 2 + 2], [CENTER.x, BED, CENTER.z], { tone: 0 });
pair([HALF * 2 + 2, 9, 1], 0, HALF + 0.5, 0, { tone: 2 });
pair([1, 9, HALF * 2 + 2], HALF + 0.5, 0, 0, { tone: 2 });

// Middle deck, 2 m up, with stairs at both ends and a low rail
box([9, 2, 6], [CENTER.x, 0, CENTER.z], { tone: 1 });
for (let i = 0; i < 9; i++) pair([3, 0.2 * (i + 1), 0.4], -2.6, 6.4 - i * 0.4);
pair([5.2, 0.95, 0.3], 1.8, 2.8, 2, { tone: 3 });
pair([1.1, 1.9, 1.1], 3.7, -1.2, 2, { tone: 2 });

// Tall blocks break the long views, low walls give crouching cover
pair([3.2, 2.6, 1.6], 10, 10.5, 0, { tone: 1 });
pair([1.6, 2.6, 4], -11.5, 8, 0, { tone: 1 });
pair([4.4, 1.15, 0.5], 2.5, 13, 0, { tone: 3 });
pair([0.5, 1.15, 4], 11.5, 0.5, 0, { tone: 3 });
pair([3.4, 1.15, 0.5], -6, 16.5, 0, { tone: 3 });
pair([1.5, 1.5, 1.5], 16.5, 15.5, 0, { yaw: 0.4 });
pair([1.5, 1.5, 1.5], 17, 5, 0, { yaw: -0.2 });
pair([2, 0.9, 2], -17, 14.5, 0, { yaw: 0.25, tone: 1 });
pair([1.4, 2.6, 1.4], -3.6, 9.6, 0, { tone: 2 });

// A bar across the court for swinging
pair([0.8, 8, 0.8], 14, -12.5, 0, { tone: 2 });
box([0.8, 0.8, 38], [CENTER.x, 8, CENTER.z], { yaw: Math.atan2(14, -12.5), tone: 3 });
sign('DUEL YARD', CENTER.x, 5.2, CENTER.z + HALF - 0.03, Math.PI);
sign('DUEL YARD', CENTER.x, 5.2, CENTER.z - HALF + 0.03);

const LINE = Array.from({ length: 19 }, (_, i) => i * 2 - 18).sort((a, b) => Math.abs(a - 6) - Math.abs(b - 6));

export const yard = {
  boxes, signs,
  spawns: [
    { position: [CENTER.x + 6, 0, CENTER.z + 19], yaw: Math.PI },
    { position: [CENTER.x - 6, 0, CENTER.z - 19], yaw: 0 },
  ],
  /** Where the nth player of a side starts: a line across the end, filled from the usual spot outwards, then a second row. */
  spot(end, n) {
    const s = end ? -1 : 1, x = LINE[n % LINE.length], back = n < LINE.length ? 19 : 20.8;
    return { position: [CENTER.x + s * x, 0, CENTER.z + s * back], yaw: end ? 0 : Math.PI };
  },
  inside: (p) => Math.abs(p.x - CENTER.x) < HALF + 0.5 && Math.abs(p.z - CENTER.z) < HALF + 0.5 && p.y > -1,
};
