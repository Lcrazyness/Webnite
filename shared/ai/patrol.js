// Walks a loop of points by producing player commands, the same way real bots will.
import { emptyCommand } from '../rules/player.js';
import { angleTo } from '../sim/math.js';

/** @param {{points: number[][], pace?: 'walk'|'run'}} route @param {() => number} random */
export function createPatrol(route, random) {
  const command = emptyCommand();
  let target = 1, rest = 0, stuck = 0;
  return (player, dt, watch) => {
    command.moveX = command.moveZ = 0;
    command.walk = route.pace !== 'run';
    if (rest > 0) {
      rest -= dt;
      // While resting, glance at anyone who comes close.
      const wx = (watch?.x ?? Infinity) - player.position.x, wz = (watch?.z ?? Infinity) - player.position.z;
      if (Math.hypot(wx, wz) < 7) command.yaw = Math.atan2(wx, wz);
      return command;
    }
    const [x, z] = route.points[target];
    const dx = x - player.position.x, dz = z - player.position.z;
    stuck = player.flatSpeed < 0.5 ? stuck + dt : 0;
    if (Math.hypot(dx, dz) < 0.6 || stuck > 2) {
      target = (target + 1) % route.points.length;
      rest = 1.5 + random() * 3;
      stuck = 0;
      return command;
    }
    command.yaw += angleTo(command.yaw, Math.atan2(dx, dz)) * Math.min(1, 6 * dt);
    command.moveZ = 1;
    return command;
  };
}
