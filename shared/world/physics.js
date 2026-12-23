// Turns level data into a Rapier world. Runs the same in the browser and in Node.
import RAPIER from '@dimforge/rapier3d-compat';
import movement from '../../config/movement.json' with { type: 'json' };

let ready;
export function initPhysics() {
  return (ready ??= RAPIER.init());
}

function quaternion([x, y, z]) {
  // Yaw, then pitch, then roll: the same order the renderer uses.
  const [a, b, c] = [x / 2, y / 2, z / 2];
  const [cx, cy, cz, sx, sy, sz] = [Math.cos(a), Math.cos(b), Math.cos(c), Math.sin(a), Math.sin(b), Math.sin(c)];
  return {
    x: sx * cy * cz + cx * sy * sz, y: cx * sy * cz - sx * cy * sz,
    z: cx * cy * sz - sx * sy * cz, w: cx * cy * cz + sx * sy * sz,
  };
}

/** Surfaces too smooth for a hook, such as glass, listed per world. */
const slick = new WeakMap();
export const holdsHook = (world, collider) => !slick.get(world)?.has(collider.handle);

/** @param {{boxes: Array}} level */
export function createPhysics(level) {
  const world = new RAPIER.World({ x: 0, y: -movement.air.gravity, z: 0 });
  world.timestep = 1 / movement.stepsPerSecond;
  // After every step the engine walks its whole list of colliders to find ones that soft bodies made or tore off. This game has
  // no soft bodies and an island of 36,000 colliders, so that search was most of the cost of a step.
  world.mapNewSoftBodies = () => {};
  slick.set(world, new Set());
  for (const { size, position, rotation, glass } of level.boxes) {
    const collider = world.createCollider(RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2)
      .setTranslation(...position).setRotation(quaternion(rotation)));
    if (glass) slick.get(world).add(collider.handle);
  }
  world.step(); // Build the query structures before anything moves.
  return world;
}

export { RAPIER };
