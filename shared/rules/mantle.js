// Finds ledges a player can climb and moves them over the edge.
import config from '../../config/movement.json' with { type: 'json' };
import { clamp, smooth } from '../sim/math.js';

const { radius } = config.body;
const rules = config.mantle;

/**
 * Look for a ledge ahead.
 * @param {import('./body.js').Body} body
 * @param {{x:number,y:number,z:number}} feet
 * @param {number} takeoffY Height the player last stood at; ledges count from there.
 * @param {number} [extra] Added reach, for swimmers hauling themselves out.
 * @returns {null | {from: object, to: object, wall: {x:number,z:number}, edge: object, height: number, time: number, seconds: number}}
 */
export function findLedge(body, feet, takeoffY, dirX, dirZ, extra = 0) {
  const highest = rules.maxHeight + extra;
  // The wall face, felt for at several heights so thin lips still count.
  let wall = null;
  for (let h = 0.45; h <= highest && !wall; h += 0.35) {
    const hit = body.cast({ x: feet.x, y: feet.y + h, z: feet.z }, { x: dirX, y: 0, z: dirZ }, radius + rules.reach);
    if (hit && Math.abs(hit.normal.y) < 0.3) wall = { distance: hit.timeOfImpact, x: -hit.normal.x, z: -hit.normal.z };
  }
  if (!wall) return null;
  const length = Math.hypot(wall.x, wall.z);
  wall.x /= length; wall.z /= length;
  if (wall.x * dirX + wall.z * dirZ < Math.cos((rules.facingDegrees * Math.PI) / 180)) return null;

  const face = { x: feet.x + dirX * wall.distance, z: feet.z + dirZ * wall.distance };
  const over = { x: face.x + wall.x * 0.12, z: face.z + wall.z * 0.12 };
  const top = feet.y + highest + 0.05;
  const hit = body.floor(over.x, top, over.z, highest);
  if (!hit || hit.timeOfImpact <= 0.001 || hit.normal.y < 0.75) return null;
  const ledgeY = top - hit.timeOfImpact;
  const above = ledgeY - feet.y, climb = ledgeY - takeoffY;
  if (climb > highest + 0.02 || Math.max(above, climb) < rules.minHeight - 0.02 || above < 0.25) return null;

  const to = { x: face.x + wall.x * (radius + 0.08), y: ledgeY + 0.03, z: face.z + wall.z * (radius + 0.08) };
  // Need crouching room on top and a clear path straight up.
  if (!body.fits(to, config.body.crouchHeight)) return null;
  if (!body.fits({ x: feet.x, y: ledgeY, z: feet.z }, config.body.slideHeight)) return null;
  return {
    from: { x: feet.x, y: feet.y, z: feet.z }, to, wall,
    edge: { x: face.x, y: ledgeY, z: face.z }, height: above,
    time: 0, seconds: rules.baseSeconds + rules.secondsPerMeter * above,
  };
}

/** Advance a climb: mostly up first, then over. Returns true when finished. */
export function stepMantle(climb, position, dt) {
  climb.time += dt;
  const t = clamp(climb.time / climb.seconds, 0, 1);
  const up = smooth(t / 0.72), over = smooth((t - 0.42) / 0.58);
  position.x = climb.from.x + (climb.to.x - climb.from.x) * over;
  position.z = climb.from.z + (climb.to.z - climb.from.z) * over;
  position.y = climb.from.y + (climb.to.y - climb.from.y) * up;
  return t >= 1;
}
