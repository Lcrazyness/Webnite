// Where bots can walk, built from level boxes with Recast.
import { init, NavMeshQuery } from '@recast-navigation/core';
import { generateSoloNavMesh } from '@recast-navigation/generators';
import config from '../../config/movement.json' with { type: 'json' };

let ready;
export const initNav = () => (ready ??= init());

/** The eight corners and twelve faces of every box, turned the same way physics turns them. */
function triangles(boxes) {
  const positions = [], indices = [];
  for (const { size, position, rotation: [rx, ry, rz] } of boxes) {
    const base = positions.length / 3, [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
    for (let i = 0; i < 8; i++) {
      let x = (i & 1 ? 0.5 : -0.5) * size[0], y = (i & 2 ? 0.5 : -0.5) * size[1], z = (i & 4 ? 0.5 : -0.5) * size[2];
      [x, y] = [x * cz - y * sz, x * sz + y * cz];
      [y, z] = [y * cx - z * sx, y * sx + z * cx];
      [x, z] = [x * cy + z * sy, -x * sy + z * cy];
      positions.push(x + position[0], y + position[1], z + position[2]);
    }
    for (const [a, b, c, d] of [[2, 6, 7, 3], [0, 1, 5, 4], [0, 4, 6, 2], [1, 3, 7, 5], [0, 2, 3, 1], [4, 5, 7, 6]]) indices.push(base + a, base + b, base + c, base + a, base + c, base + d);
  }
  return { positions, indices };
}

export class Nav {
  /** @param {{boxes: Array, inside: (p: {x: number, y: number, z: number}) => boolean}} area @param {{x: number, z: number}} center @param {number} half */
  constructor(area, center, half) {
    const { positions, indices } = triangles(area.boxes), cs = 0.16, ch = 0.1;
    const { success, navMesh, error } = generateSoloNavMesh(positions, indices, {
      cs, ch, walkableSlopeAngle: config.ground.maxSlopeDegrees - 2, walkableHeight: Math.ceil(config.body.standHeight / ch),
      walkableClimb: Math.floor(config.ground.stepHeight / ch), walkableRadius: Math.ceil((config.body.radius + 0.06) / cs),
      bounds: [[center.x - half, -0.6, center.z - half], [center.x + half, 5, center.z + half]],
    });
    if (!success) throw new Error(`Could not build the bot map: ${error}`);
    this.query = new NavMeshQuery(navMesh);
    /** Spots worth standing on, about 2 m apart. */
    this.spots = [];
    for (let x = -half + 1; x < half; x += 2) for (let z = -half + 1; z < half; z += 2) for (const y of [0, 2]) {
      const near = this.query.findClosestPoint({ x: center.x + x, y, z: center.z + z }, { halfExtents: { x: 0.5, y: 0.5, z: 0.5 } });
      if (near.success && Math.hypot(near.point.x - center.x - x, near.point.z - center.z - z) < 0.6 && Math.abs(near.point.y - y) < 0.4 && this.#reachable(near.point)) this.spots.push({ ...near.point });
    }
  }

  /** Tops of blocks have floor but no way up; leave them out. */
  #reachable(point) {
    this.home ??= { ...point };
    const path = this.path(this.home, point), end = path.at(-1);
    return !!end && Math.hypot(end.x - point.x, end.y - point.y, end.z - point.z) < 0.7;
  }

  /** Corner points from one place to another, or an empty list. */
  path(from, to) {
    const { success, path } = this.query.computePath(from, to, { halfExtents: { x: 1.5, y: 1.5, z: 1.5 } });
    return success ? path.map(({ x, y, z }) => ({ x, y, z })) : [];
  }
}
