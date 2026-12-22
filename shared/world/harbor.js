// The harbor beside the test room: a swing course over the water and a dive below it.
import { createBuilder } from './builder.js';
import { testRoom } from './testRoom.js';

const { boxes, signs, box, ramp, sign } = createBuilder();
export const SEA = -1, BED = -10;

box([420, 1, 420], [0, BED - 1, 40], { tone: 2 });
box([74, 10, 9], [0, BED, 40.5], { tone: 1 }); // Quay, from the room's wall to z 45
ramp(4, 45 + 5 / Math.tan((22 * Math.PI) / 180), 6, 22, 5, 1, -5);
sign('SLIPWAY', 4, 2.7, 44.55, Math.PI);
for (const x of [2.8, 5.2]) box([0.15, 2.9, 0.15], [x, 0, 44.7], { tone: 2 });

/** Two posts and a crossbar to hook. */
function gantry(z, height, x = -12) {
  for (const s of [-1, 1]) box([0.9, height - BED, 0.9], [x + s * 7, BED, z], { tone: 2 });
  box([16, 1, 1], [x, height, z], { tone: 3 });
}
const tower = (z, top, deep = 9, x = -12) => box([6, top - BED, deep], [x, BED, z], { tone: 1 });

gantry(55, 13); tower(69, 1.5);
gantry(84, 15); tower(98, 3);
gantry(113, 17); tower(127, 3, 8); // A smaller mark to hit
gantry(142, 16); tower(157, 4, 11);
sign('SWING  look at a red bar, press Q', -12, 2.7, 44.55, Math.PI);
box([0.15, 2.9, 0.15], [-15.4, 0, 44.7], { tone: 2 });
box([0.15, 2.9, 0.15], [-8.6, 0, 44.7], { tone: 2 });

// Glass will not hold a hook
box([8, 20, 0.4], [-28, BED, 58], { glass: true });
sign('GLASS  too smooth to hook', -28, 2.7, 44.55, Math.PI);
box([0.15, 2.9, 0.15], [-30.6, 0, 44.7], { tone: 2 });
box([0.15, 2.9, 0.15], [-25.4, 0, 44.7], { tone: 2 });

// A sunken hull to swim through, and a raft to climb onto afterwards
const HULL = 58.5;
box([5, 0.4, 9], [20, -7.4, HULL], { tone: 3 });
box([5, 0.4, 9], [20, -4.7, HULL], { tone: 3 });
for (const s of [-1, 1]) box([0.4, 2.3, 9], [20 + s * 2.3, -7, HULL], { tone: 1 });
for (const s of [-1, 1]) for (const z of [55, 62]) box([0.5, 2.6, 0.5], [20 + s * 2, BED, z], { tone: 2 });
box([5, 0.7, 5], [20, -1.3, 72], { tone: 1 });
sign('DIVE  C sinks, Space rises', 20, 2.7, 44.55, Math.PI);
box([0.15, 2.9, 0.15], [17.4, 0, 44.7], { tone: 2 });
box([0.15, 2.9, 0.15], [22.6, 0, 44.7], { tone: 2 });

/** Test room and harbor as one place. */
export const testGrounds = {
  ...testRoom,
  name: 'Test grounds',
  boxes: [...testRoom.boxes, ...boxes],
  signs: [...testRoom.signs, ...signs],
  water: SEA,
  starts: {
    room: { name: 'Test room', position: testRoom.spawn.position, yaw: Math.PI },
    harbor: { name: 'Harbor', position: [-12, 0, 40], yaw: 0 },
  },
  /** Lanterns to touch in order, against the clock. [x, y, z] */
  courses: [
    { id: 'swing', name: 'Swing course', points: [[-12, 1, 43.6], [-12, 2.6, 69], [-12, 4.1, 98], [-12, 4.1, 127], [-12, 5.1, 157]] },
    { id: 'dive', name: 'Dive course', points: [[20, 1, 43.6], [20, -5.8, 54], [20, -5.8, 63], [20, 0.5, 72]] },
  ],
};
