// What a shot can hit that nothing bumps into: leaves, posts and trim, plus far players where they are drawn.
// Rays are turned into each shape's own space, so every shape is a unit ball, box, cylinder or cone there.
const CELL = 16;

/** Entry distance of a ray into a unit shape, or -1. `n` receives the normal in that space. */
function enter(shape, o, d, n) {
  if (shape === 'blob') {
    const a = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], b = o[0] * d[0] + o[1] * d[1] + o[2] * d[2], c = o[0] * o[0] + o[1] * o[1] + o[2] * o[2] - 0.25, q = b * b - a * c;
    if (c <= 0 || q < 0) return -1;
    const t = (-b - Math.sqrt(q)) / a;
    for (let i = 0; i < 3; i++) n[i] = o[i] + d[i] * t;
    return t;
  }
  if (shape === 'box') {
    let near = -Infinity, far = Infinity, axis = 0;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-9) { if (Math.abs(o[i]) > 0.5) return -1; continue; }
      const a = (-0.5 - o[i]) / d[i], b = (0.5 - o[i]) / d[i], lo = Math.min(a, b);
      if (lo > near) { near = lo; axis = i; }
      far = Math.min(far, Math.max(a, b));
    }
    if (near > far || near < 0) return -1;
    n[0] = n[1] = n[2] = 0; n[axis] = -Math.sign(d[axis]);
    return near;
  }
  // Cylinder, or a cone with its tip at +0.5.
  const cone = shape === 'cone' || shape === 'spire', k = cone ? 0.25 : 0, h = 0.5 - o[1];
  const a = d[0] * d[0] + d[2] * d[2] - k * d[1] * d[1], b = o[0] * d[0] + o[2] * d[2] + k * h * d[1], c = o[0] * o[0] + o[2] * o[2] - (cone ? k * h * h : 0.25);
  if (c <= 0 && Math.abs(o[1]) <= 0.5) return -1; // Already inside: shoot out freely.
  let best = -1;
  const q = b * b - a * c;
  if (q >= 0 && Math.abs(a) > 1e-9) for (const s of [-1, 1]) {
    const t = (-b + s * Math.sqrt(q)) / a, y = o[1] + d[1] * t;
    if (t >= 0 && Math.abs(y) <= 0.5 && (best < 0 || t < best)) { best = t; n[0] = o[0] + d[0] * t; n[1] = cone ? 0.25 * (0.5 - y) : 0; n[2] = o[2] + d[2] * t; }
  }
  if (Math.abs(d[1]) > 1e-9) for (const y of cone ? [-0.5] : [-0.5, 0.5]) {
    const t = (y - o[1]) / d[1], x = o[0] + d[0] * t, z = o[2] + d[2] * t;
    if (t >= 0 && x * x + z * z <= 0.25 && (best < 0 || t < best)) { best = t; n[0] = n[2] = 0; n[1] = Math.sign(y); }
  }
  return best;
}

const NOT = new Set(['fire', 'pool', 'pond', 'booth', 'light']);
/** Loose parts big enough to look like they would stop a bullet, sorted into squares once per island. */
function sort(island) {
  const cells = new Map();
  for (const p of island.parts) {
    if (p.solid || NOT.has(island.things[p.thing].kind) || [...p.size].sort((a, b) => a - b)[1] < 0.3) continue;
    const r = Math.hypot(...p.size) / 2, c = Math.cos(p.yaw), s = Math.sin(p.yaw), e = Math.cos(p.pitch), f = Math.sin(p.pitch);
    // Rows of the turn from world to local, for yaw then pitch.
    const item = { p, r, m: [c, 0, -s, s * f, e, c * f, s * e, -f, c * e] };
    for (let i = Math.floor((p.at[0] - r) / CELL); i <= Math.floor((p.at[0] + r) / CELL); i++) for (let j = Math.floor((p.at[2] - r) / CELL); j <= Math.floor((p.at[2] + r) / CELL); j++) { const key = i * 4096 + j; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(item); }
  }
  return cells;
}

const O = [0, 0, 0], D = [0, 0, 0], N = [0, 0, 0];

export class Cover {
  /** @param {object} island @param {object[]} things this match's breakable things */
  constructor(island, things) {
    this.cells = island.loose ??= sort(island); this.things = things;
    /** Far players as they are on screen, for people's shots: {player, x, y, z}. */
    this.seen = [];
  }

  /** @returns {null | {timeOfImpact: number, normal: object, owner: object}} the first loose thing on the ray */
  ray(from, dir, most, person = false) {
    let best = most, hit = null;
    const flat = Math.hypot(dir.x, dir.z), steps = Math.max(1, Math.ceil((flat * most) / (CELL * 0.5)));
    let last = null;
    for (let i = 0; i <= steps; i++) {
      const t = (most * i) / steps;
      if (t - CELL > best) break;
      const key = Math.floor((from.x + dir.x * t) / CELL) * 4096 + Math.floor((from.z + dir.z * t) / CELL);
      if (key === last) continue;
      last = key;
      for (const { p, r, m } of this.cells.get(key) ?? []) {
        const x = from.x - p.at[0], y = from.y - p.at[1], z = from.z - p.at[2], b = x * dir.x + y * dir.y + z * dir.z;
        if (x * x + y * y + z * z - b * b > r * r || this.things[p.thing].broken) continue;
        for (let k = 0; k < 3; k++) { O[k] = (m[k * 3] * x + m[k * 3 + 1] * y + m[k * 3 + 2] * z) / p.size[k]; D[k] = (m[k * 3] * dir.x + m[k * 3 + 1] * dir.y + m[k * 3 + 2] * dir.z) / p.size[k]; }
        const at = enter(p.shape, O, D, N);
        if (at < 0 || at >= best) continue;
        best = at;
        const a = N[0] / p.size[0], c = N[1] / p.size[1], d = N[2] / p.size[2], nx = m[0] * a + m[3] * c + m[6] * d, ny = m[1] * a + m[4] * c + m[7] * d, nz = m[2] * a + m[5] * c + m[8] * d, l = Math.hypot(nx, ny, nz) || 1;
        hit = { timeOfImpact: at, normal: { x: nx / l, y: ny / l, z: nz / l }, owner: this.things[p.thing] };
      }
    }
    if (person) for (const { player, x, y, z } of this.seen) {
      if (player.out || player.aboard) continue;
      const h = player.body.height;
      O[0] = (from.x - x) / 0.76; O[1] = (from.y - y - h / 2) / h; O[2] = (from.z - z) / 0.76; D[0] = dir.x / 0.76; D[1] = dir.y / h; D[2] = dir.z / 0.76;
      const at = enter('cylinder', O, D, N);
      if (at < 0 || at >= best) continue;
      best = at; hit = { timeOfImpact: at, normal: { x: -dir.x, y: 0, z: -dir.z }, owner: player, lift: player.position.y - y };
    }
    return hit;
  }
}
