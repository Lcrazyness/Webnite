// Test room, harbor and duel yard as one place.
import { harbor, SEA } from './harbor.js';
import { testRoom } from './testRoom.js';
import { yard } from './yard.js';

export const testGrounds = {
  ...testRoom,
  name: 'Test grounds',
  boxes: [...testRoom.boxes, ...harbor.boxes, ...yard.boxes],
  signs: [...testRoom.signs, ...harbor.signs, ...yard.signs],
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
