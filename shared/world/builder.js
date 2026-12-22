// Helpers for writing levels as plain data. Physics and rendering both read the result.
// Boxes are [width, height, depth]; `at` is the box centre on X and Z and its underside on Y.
export function createBuilder() {
  const boxes = [], signs = [];
  return {
    boxes, signs,
    box(size, at, { yaw = 0, pitch = 0, roll = 0, tone = 0, glass = false } = {}) {
      boxes.push({ size, position: [at[0], at[1] + size[1] / 2, at[2]], rotation: [pitch, yaw, roll], tone: glass ? 4 : tone, glass });
    },
    /** A ramp that rises toward -Z, with its low edge at z. Returns the z of its top edge. */
    ramp(x, z, width, degrees, height, tone = 1, base = 0) {
      const a = (degrees * Math.PI) / 180, thick = 0.4;
      const length = height / Math.sin(a), run = height / Math.tan(a);
      const c = [x, base + height / 2 - (Math.cos(a) * thick) / 2, z - run / 2 - (Math.sin(a) * thick) / 2];
      boxes.push({ size: [width, thick, length], position: c, rotation: [a, 0, 0], tone });
      return z - run;
    },
    sign(text, x, y, z, yaw = 0) { signs.push({ text, position: [x, y, z], yaw }); },
  };
}
