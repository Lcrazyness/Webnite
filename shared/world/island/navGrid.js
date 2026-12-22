// A walking map in 1 m squares. Counts what blocks each square, so breaking or building updates it.
import { SIZE, HALF } from './terrain.js';

const W = SIZE, GROW = 0.4;
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

export class NavGrid {
  constructor(terrain, parts) {
    this.terrain = terrain;
    this.blocks = new Uint8Array(W * W);
    this.base = new Float32Array(W * W);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const x = i + 0.5 - HALF, z = j + 0.5 - HALF, y = terrain.at(x, z);
      this.base[j * W + i] = y;
      if (y < -0.7 || terrain.slope(x, z) > 0.95) this.blocks[j * W + i] = 200;
    }
    // Low slabs, such as house floors, lift the ground they cover.
    for (const p of parts) if (p.solid && p.shape === 'box' && !p.pitch) this.#cells(p, 0, (o) => { const top = p.at[1] + p.size[1] / 2; if (top > this.base[o] && top - this.base[o] < 0.45) this.base[o] = top; });
    for (const p of parts) if (p.solid) this.mark(p, 1);
    this.clean = { blocks: this.blocks.slice() };
    this.cost = new Float32Array(W * W); this.stamp = new Uint32Array(W * W); this.back = new Int32Array(W * W); this.run = 0;
  }

  reset() { this.blocks.set(this.clean.blocks); }

  #cells({ at, size, yaw }, grow, fn) {
    const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw)), hx = (size[0] * c + size[2] * s) / 2 + grow, hz = (size[0] * s + size[2] * c) / 2 + grow;
    for (let j = Math.max(0, Math.ceil(at[2] - hz + HALF - 0.5)); j <= Math.min(W - 1, Math.floor(at[2] + hz + HALF - 0.5)); j++) for (let i = Math.max(0, Math.ceil(at[0] - hx + HALF - 0.5)); i <= Math.min(W - 1, Math.floor(at[0] + hx + HALF - 0.5)); i++) fn(j * W + i);
  }

  /** Add (+1) or remove (-1) an obstacle. Only what stands between shin and head height counts. */
  mark(part, by) {
    const low = part.at[1] - part.size[1] / 2, high = part.at[1] + part.size[1] / 2;
    this.#cells(part, GROW, (o) => { const y = this.base[o]; if (high > y + 0.5 && low < y + 1.7) this.blocks[o] += by; });
  }

  index(x, z) { const i = Math.floor(x + HALF), j = Math.floor(z + HALF); return i < 0 || j < 0 || i >= W || j >= W ? -1 : j * W + i; }
  open(x, z) { const o = this.index(x, z); return o >= 0 && !this.blocks[o]; }
  height(x, z) { const o = this.index(x, z), y = this.terrain.at(x, z); return o < 0 ? y : Math.max(y, this.base[o] - 0.0001 > y && this.base[o] - y < 0.45 ? this.base[o] : y); }

  /** Can someone walk straight from a to b? */
  straight(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.5);
    for (let i = 1; i <= n; i++) if (!this.open(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false;
    return true;
  }

  /** The nearest open square to a point. */
  nearest(x, z, r = 6) {
    if (this.open(x, z)) return { x, z };
    for (let k = 1; k <= r; k++) for (let a = 0; a < 8 * k; a++) { const t = (a / (8 * k)) * Math.PI * 2, px = Math.floor(x + Math.cos(t) * k) + 0.5, pz = Math.floor(z + Math.sin(t) * k) + 0.5; if (this.open(px, pz)) return { x: px, z: pz }; }
    return null;
  }

  /**
   * Corner points toward a goal. Looks at no more than `most` squares, then heads for the best one found.
   * @returns {{x: number, z: number}[]}
   */
  path(ax, az, bx, bz, most = 2600) {
    const from = this.nearest(ax, az, 3), to = this.nearest(bx, bz);
    if (!from || !to) return [];
    if (this.straight(ax, az, to.x, to.z)) return [to];
    const start = this.index(from.x, from.z), end = this.index(to.x, to.z), ex = end % W, ez = Math.floor(end / W), guess = (o) => Math.hypot((o % W) - ex, Math.floor(o / W) - ez);
    const { cost, stamp, back } = this, run = ++this.run, heap = [], score = [];
    const push = (o, f) => { let i = heap.length; heap.push(o); score.push(f); while (i) { const p = (i - 1) >> 1; if (score[p] <= f) break; heap[i] = heap[p]; score[i] = score[p]; i = p; } heap[i] = o; score[i] = f; };
    const pop = () => {
      const top = heap[0], o = heap.pop(), f = score.pop(), n = heap.length;
      if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && score[c + 1] < score[c]) c++; if (score[c] >= f) break; heap[i] = heap[c]; score[i] = score[c]; i = c; } heap[i] = o; score[i] = f; }
      return top;
    };
    cost[start] = 0; stamp[start] = run; back[start] = -1; push(start, 0);
    let best = start, bestLeft = guess(start), seen = 0;
    while (heap.length && seen++ < most) {
      const o = pop(), left = guess(o);
      if (left < bestLeft) { bestLeft = left; best = o; }
      if (o === end) break;
      const x = o % W, z = Math.floor(o / W);
      for (const [dx, dz, step] of DIRS) {
        const nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= W || nz >= W) continue;
        const to2 = nz * W + nx;
        if (this.blocks[to2] || (dx && dz && (this.blocks[z * W + nx] || this.blocks[nz * W + x]))) continue;
        const c = cost[o] + step;
        if (stamp[to2] === run && cost[to2] <= c) continue;
        cost[to2] = c; stamp[to2] = run; back[to2] = o;
        push(to2, c + guess(to2) * 1.3);
      }
    }
    const all = [];
    for (let o = best; o >= 0; o = back[o]) all.push({ x: (o % W) + 0.5 - HALF, z: Math.floor(o / W) + 0.5 - HALF });
    all.reverse();
    // Pull the string tight.
    const out = [];
    let at = { x: ax, z: az };
    for (let i = 0; i < all.length;) {
      let far = i;
      for (let step = Math.min(all.length - 1, i + 40); step > i; step -= 3) if (this.straight(at.x, at.z, all[step].x, all[step].z)) { far = step; break; }
      at = all[far]; out.push(at); i = far + 1;
    }
    return out;
  }
}
