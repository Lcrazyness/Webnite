export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
/** Frame-rate independent approach factor. */
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
/** Shortest signed turn from angle a to angle b. */
export const angleTo = (a, b) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};
/** Move a toward b by at most `step`. */
export const approach = (a, b, step) => (a < b ? Math.min(a + step, b) : Math.max(a - step, b));
