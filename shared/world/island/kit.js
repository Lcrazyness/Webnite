// Pieces for building places as plain data. A `thing` is one breakable object made of one or more parts.
import { climate } from './terrain.js';

export const MATS = { wood: 'wood', stone: 'stone', metal: 'metal' };
const STORY = 3.2;

export class Kit {
  constructor() {
    /** @type {{shape: string, size: number[], at: number[], yaw: number, pitch: number, color: string, thing: number, solid: boolean}[]} */
    this.parts = [];
    /** @type {{hp: number, mat: string, parts: number[], x: number, y: number, z: number, kind: string}[]} */
    this.things = [];
    /** @type {{x: number, y: number, z: number, yaw: number, kind: 'chest' | 'ammo' | 'floor'}[]} */
    this.spots = [];
    this.origin = [0, 0, 0]; this.turn = 0;
  }

  /** Everything placed until the next call is relative to this point, turned by quarter turns. */
  at(x, y, z, quarter = 0) { this.origin = [x, y, z]; this.turn = quarter; return this; }

  #place(x, y, z) {
    const [ox, oy, oz] = this.origin, t = ((this.turn % 4) + 4) % 4;
    const [a, b] = t === 0 ? [x, z] : t === 1 ? [z, -x] : t === 2 ? [-x, -z] : [-z, x];
    return [ox + a, oy + y, oz + b];
  }

  begin(mat, hp, kind = 'wall') { this.things.push({ hp, mat, kind, parts: [], x: 0, y: 0, z: 0 }); return this; }

  /** Add a part to the current thing. `y` is its underside. */
  part(shape, size, x, y, z, color, { yaw = 0, pitch = 0, solid = true } = {}) {
    const thing = this.things.length - 1, t = this.things[thing], at = this.#place(x, y + size[1] / 2, z);
    if (!t.parts.length) [t.x, t.y, t.z] = at;
    t.parts.push(this.parts.length);
    this.parts.push({ shape, size, at, yaw: yaw + this.turn * (Math.PI / 2), pitch, color, thing, solid });
    return this;
  }

  spot(kind, x, y, z, yaw = 0) { const [a, b, c] = this.#place(x, y, z); this.spots.push({ kind, x: a, y: b, z: c, yaw: yaw + this.turn * (Math.PI / 2) }); }

  /**
   * A building you can walk through: 4 m wall sections, doors, windows, rooms, furniture, stairs and a roof.
   * Stairs stand in a back corner of the hall, never behind a door: even storeys climb in the first corner, odd ones in the
   * opposite corner, and each flight ends on solid floor.
   * @param {{w: number, d: number, floors?: number, mat?: string, wall: string, trim: string, roof: string, flat?: boolean, random: () => number, loot?: number}} o width and depth in 4 m sections
   */
  house({ w, d, floors = 1, mat = 'wood', wall, trim, roof, flat = false, random, loot = 1 }) {
    const hp = { wood: 200, stone: 350, metal: 450 }[mat], W = w * 4, D = d * 4, T = 0.24, cold = climate(this.origin[0], this.origin[2]).snow > 0.5, no = { solid: false };
    const section = (x, z, along, y, kind, level, color = wall) => {
      this.begin(mat, hp);
      const p = (len, high, off, up, c = color, thick = T) => this.part('box', along ? [len, high, thick] : [thick, high, len], along ? x + off : x, y + up, along ? z : z + off, c);
      if (kind === 'door') { p(1, STORY, -1.5, 0); p(1, STORY, 1.5, 0); p(2, STORY - 2.4, 0, 2.4, trim); }
      else if (kind === 'window') { p(4, 1, 0, 0); p(4, STORY - 2.2, 0, 2.2); p(1.2, 1.2, -1.4, 1); p(1.2, 1.2, 1.4, 1); p(1.7, 0.1, 0, 0.96, trim, 0.4); }
      else p(4, STORY, 0, 0);
      if (!level) p(4.02, 0.22, 0, kind === 'door' ? 2.36 : 0, trim, 0.32);
    };
    /** The corner tile that the flight up from storey f stands in. */
    const flight = (f) => (f % 2 ? [w - 1, d - 1] : [0, 0]), is = ([a, b], i, j) => a === i && b === j;
    // The front door never shares a tile with the stairs, nor does the back door in a shallow house.
    const front = Math.min(w - 1, 1 + Math.floor(random() * (w - 1))), back = Math.min(w - 1, 1 + Math.floor(random() * (w - 1))), side = Math.floor(random() * d), rooms = w > 2 && d > 2;
    for (let f = 0; f < floors; f++) {
      const y = f * STORY, last = f === floors - 1;
      for (let i = 0; i < w; i++) for (const s of [-1, 1]) section(-W / 2 + 2 + i * 4, (s * D) / 2, true, y, f === 0 && i === (s < 0 ? front : back) ? 'door' : (i + f) % 2 ? 'wall' : 'window', f);
      for (let i = 0; i < d; i++) for (const s of [-1, 1]) section((s * W) / 2, -D / 2 + 2 + i * 4, false, y, f === 0 && s > 0 && i === side && w * d > 4 ? 'door' : (i + f) % 2 ? 'window' : 'wall', f);
      // Bigger houses have a second room behind an inner wall with its own doorway.
      const pass = (side + 1 + f) % d;
      if (rooms) for (let j = 0; j < d; j++) section(W / 2 - 4, -D / 2 + 2 + j * 4, false, y, j === pass || (f % 2 && j === d - 1) ? 'door' : 'wall', 1, '#EFE6D6');
      // Floor tiles, with a hole where the stairs come up through them.
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
        if (f === 0) { if (!i && !j) this.begin(mat, 9999, 'floor').part('box', [W, 0.5, D], 0, -0.4, 0, trim); continue; }
        if (is(flight(f - 1), i, j)) continue;
        this.begin(mat, hp, 'floor').part('box', [4, 0.2, 4], -W / 2 + 2 + i * 4, y - 0.2, -D / 2 + 2 + j * 4, trim);
      }
      if (!last) {
        // A slope to walk on, with treads to look at and a rail on the open side.
        const s = f % 2 ? 1 : -1, x = s * (W / 2 - 1.05), z = s * (D / 2 - 2);
        this.begin(mat, hp, 'ramp').part('box', [1.7, 0.18, Math.hypot(4.4, STORY)], x, y + STORY / 2 - 0.16, z, trim, { pitch: s * Math.atan2(STORY, 4.4) });
        for (let n = 0; n < 9; n++) this.part('box', [1.74, 0.16, 0.5], x, y + 0.2 + (n + 0.5) * (STORY / 9) - 0.16, z - s * (-2.2 + (n + 0.5) * (4.4 / 9)), wall, no);
        this.part('box', [0.1, 0.12, Math.hypot(4.4, STORY)], x - s * 0.84, y + STORY / 2 + 0.85, z, '#5E3B24', { pitch: s * Math.atan2(STORY, 4.4), solid: false });
      }
      // Loot stands clear of the stairs; furniture lines the walls that have no door.
      const free = [], busy = (i, j) => (!last && is(flight(f), i, j)) || (f > 0 && is(flight(f - 1), i, j));
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) if (!busy(i, j)) free.push([-W / 2 + 2 + i * 4, -D / 2 + 2 + j * 4]);
      for (let i = 0, put = 0; i < w && put < 5; i++) for (let j = 0; j < d; j++) {
        if (busy(i, j) || random() > 0.62) continue;
        const walls = []; if (j === 0 && !(f === 0 && i === front)) walls.push([0, -1]); if (j === d - 1 && !(f === 0 && i === back)) walls.push([0, 1]); if (i === 0) walls.push([-1, 0]); if (i === w - 1 && !(f === 0 && j === side)) walls.push([1, 0]);
        if (!walls.length || (rooms && (i === w - 1 || i === w - 2) && j === pass)) continue;
        this.#furnish(walls[Math.floor(random() * walls.length)], -W / 2 + 2 + i * 4, y + (f ? 0 : 0.1), -D / 2 + 2 + j * 4, Math.floor(random() * 6), trim); put++;
      }
      const base = y + (f ? 0.02 : 0.12), take = () => free.splice(Math.floor(random() * free.length), 1)[0];
      if (random() < 0.6 * loot) { const [x, z] = take(); this.spot('chest', x, base, z, Math.floor(random() * 4) * (Math.PI / 2)); }
      if (free.length && random() < 0.35 * loot) { const [x, z] = take(); this.spot('ammo', x, base, z, random() * 6); }
      for (let n = Math.ceil((w * d * loot) / 3); n > 0 && free.length; n--) { const [x, z] = take(); this.spot('floor', x + random() - 0.5, base, z + random() - 0.5); }
    }
    // A little roof over each door.
    for (const [i, s] of [[front, -1], [back, 1]]) this.begin(mat, 90, 'porch').part('box', [2.8, 0.16, 1.5], -W / 2 + 2 + i * 4, 2.75, s * (D / 2 + 0.7), roof, { pitch: s * 0.22 });
    const y = floors * STORY, tall = Math.min(W, D) * 0.42;
    for (const a of [-1, 1]) for (const b of [-1, 1]) this.begin(mat, hp).part('box', [0.42, y + 0.06, 0.42], (a * W) / 2, 0, (b * D) / 2, trim, no);
    if (flat) this.begin('metal', 160, 'vent').part('box', [1.5, 0.9, 1.2], W / 2 - 1.7, y + 0.15, -D / 2 + 1.7, '#A3B1BE').part('box', [1.6, 0.14, 1.3], W / 2 - 1.7, y + 1.05, -D / 2 + 1.7, '#59636E', no);
    else this.begin('stone', 260, 'chimney').part('box', [1, tall + 0.7, 1], W * 0.24, y, D * 0.18, '#B5715A').part('box', [1.24, 0.24, 1.24], W * 0.24, y + tall + 0.6, D * 0.18, cold ? '#F4F9FF' : '#59636E', no);
    if (flat) {
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) { this.begin(mat, hp, 'floor').part('box', [4, 0.2, 4], -W / 2 + 2 + i * 4, y - 0.05, -D / 2 + 2 + j * 4, roof); if (cold) this.part('box', [4, 0.2, 4], -W / 2 + 2 + i * 4, y + 0.14, -D / 2 + 2 + j * 4, '#F4F9FF', no); }
      this.begin(mat, hp);
      for (const s of [-1, 1]) this.part('box', [W + 0.5, 0.8, 0.3], 0, y, (s * D) / 2, trim).part('box', [0.3, 0.8, D + 0.5], (s * W) / 2, y, 0, trim);
    } else {
      this.begin(mat, hp * 2, 'roof').part('wedge', [W + 1.2, tall, D + 1.2], 0, y - 0.02, 0, roof);
      if (cold) {
        this.part('wedge', [W + 0.5, tall * 0.98, D + 1.34], 0, y + 0.24, 0, '#F4F9FF', no);
        // Icicles along the eaves.
        for (const s of [-1, 1]) for (let i = 0; i < d * 3; i++) this.part('spire', [0.16, 0.5 + ((i * 7) % 5) * 0.14, 0.16], s * (W / 2 + 0.5), y - 0.42 - ((i * 7) % 5) * 0.14, -D / 2 + 0.7 + i * 1.33, '#CDEBFA', { solid: false, pitch: Math.PI });
      }
    }
    if (cold) for (const [a, b] of [[-1, 0.5], [1, -0.4], [0.4, 1]]) this.drift((a * (W + 1.6)) / 2, (b * (D + 1.6)) / 2, 3.2);
  }

  /** One piece of furniture with its back to a wall. `side` points at the wall, x and z are the middle of the tile. */
  #furnish([a, b], x, y, z, kind, tone) {
    const put = (shape, along, high, deep, off, up, color, side = 0, o = {}) => this.part(shape, a ? [deep, high, along] : [along, high, deep], x + a * (1.88 - off - deep / 2) + (a ? 0 : side), y + up, z + b * (1.88 - off - deep / 2) + (a ? side : 0), color, o), no = { solid: false };
    if (kind === 0) { this.begin('wood', 90, 'sofa'); put('box', 2.3, 0.45, 0.95, 0, 0, '#3D6E8C'); put('box', 2.3, 0.9, 0.3, 0, 0.1, '#4B83A4'); for (const s of [-1, 1]) put('box', 0.28, 0.68, 0.95, 0, 0, '#35607A', s * 1.1); } else if (kind === 1) { this.begin('wood', 90, 'shelf'); put('box', 1.9, 2, 0.4, 0, 0, '#8A5B3A'); for (let i = 0; i < 3; i++) put('box', 1.6, 0.34, 0.1, 0.36, 0.24 + i * 0.58, ['#E2574C', '#F2C14E', '#4F9DA6'][i], 0, no); } else if (kind === 2) { this.begin('wood', 90, 'bed'); put('box', 1.5, 0.4, 1.9, 0, 0, '#7A5634'); put('box', 1.42, 0.2, 1.8, 0.04, 0.4, '#F4F1E6'); put('box', 1.44, 0.22, 1.1, 0.8, 0.42, tone, 0, no); put('box', 1.5, 0.9, 0.14, 0, 0, '#6E4A2E'); } else if (kind === 3) { this.begin('metal', 120, 'kitchen'); put('box', 1.5, 0.9, 0.7, 0, 0, '#F4F1E6', 0.45); put('box', 1.56, 0.08, 0.76, 0, 0.9, '#59636E', 0.45); put('box', 0.8, 1.9, 0.75, 0, 0, '#D5DEE6', -0.8); put('box', 0.06, 0.8, 0.06, 0.74, 0.8, '#59636E', -0.52, no); } else if (kind === 4) { this.begin('wood', 60, 'desk'); put('box', 1.7, 0.1, 0.8, 0, 0.74, '#A8693E'); for (const s of [-1, 1]) put('box', 0.1, 0.74, 0.7, 0.04, 0, '#8A5B3A', s * 0.76); put('box', 0.7, 0.5, 0.08, 0.2, 0.86, '#22282E', 0, no); } else { this.begin('wood', 40, 'pot'); put('cylinder', 0.6, 0.6, 0.6, 0.1, 0, '#C8553D'); put('blob', 1, 1.1, 1, -0.05, 0.5, '#4FA85A', 0, no); }
  }

  tree(kind, x, y, z, k, tone, snow = false) {
    this.at(x, y, z).begin('wood', 160 * k, 'tree');
    if (kind === 'pine') {
      this.part('trunk', [0.55 * k, 3 * k, 0.55 * k], 0, -0.4, 0, '#7A4F33');
      for (let i = 0; i < 3; i++) {
        const w = (4.4 - i * 1.1) * k, up = (1.6 + i * 1.7) * k;
        this.part('cone', [w, 3 * k, w], 0, up, 0, tone[i % tone.length], { solid: false, yaw: i });
        if (snow) this.part('cone', [w * 0.74, 2.2 * k, w * 0.74], 0, up + 0.9 * k, 0, '#F4F9FF', { solid: false, yaw: i }); // Snow lying on each tier.
      }
    } else {
      this.part('trunk', [0.7 * k, 3.6 * k, 0.7 * k], 0, -0.4, 0, '#8A5B3A');
      for (const [a, b, c, s, i] of [[0, 3, 0, 4.2, 0], [1.3, 2.6, 0.7, 2.8, 1], [-1.2, 2.8, -0.8, 3, 1], [0.1, 4.6, -0.2, 2.8, 2]]) this.part('blob', [s * k, s * 0.82 * k, s * k], a * k, b * k, c * k, tone[i % tone.length], { solid: false, yaw: s });
    }
  }

  rock(x, y, z, k, yaw, a = '#98A0A6', b = '#858D94', snow = false) { this.at(x, y, z).begin('stone', 260 * k, 'rock'); if (snow) this.part('blob', [2 * k, 0.7 * k, 1.7 * k], 0, 1.02 * k, 0, '#F4F9FF', { solid: false, yaw }); this.part('rock', [2.6 * k, 2 * k, 2.2 * k], 0, -0.5 * k, 0, a, { yaw }).part('rock', [1.5 * k, 1.2 * k, 1.5 * k], 1.3 * k, -0.3 * k, 0.6 * k, b, { yaw: yaw + 1 }); }

  crate(x, z, s = 1.3, y = 0, color = '#C4924F') { this.begin('wood', 90, 'crate').part('box', [s, s, s], x, y, z, color).part('box', [s + 0.06, 0.14, s + 0.06], x, y + s - 0.14, z, '#8A5F30', { solid: false }).part('box', [s + 0.06, 0.14, s + 0.06], x, y, z, '#8A5F30', { solid: false }); }

  container(x, z, color, y = 0, turned = false) { this.begin('metal', 500, 'container').part('box', turned ? [2.5, 2.6, 6.4] : [6.4, 2.6, 2.5], x, y, z, color).part('box', turned ? [2.62, 0.2, 6.5] : [6.5, 0.2, 2.62], x, y + 2.42, z, '#33424D', { solid: false }); }

  cart(x, z, color, yaw = 0) {
    this.begin('metal', 260, 'cart').part('sedan', [1.9, 1.62, 4.2], x, 0.02, z, color, { yaw });
  }

  lamp(x, z) { this.begin('metal', 80, 'lamp').part('box', [0.16, 4.2, 0.16], x, 0, z, '#33424D').part('box', [0.55, 0.6, 0.55], x, 4.1, z, '#FFD873', { solid: false }).part('box', [0.7, 0.12, 0.7], x, 4.7, z, '#33424D', { solid: false }); }

  fence(x, z, n, along, color = '#E9E4D4') { for (let i = 0; i < n; i++) { const a = x + (along ? i * 4 : 0), b = z + (along ? 0 : i * 4); this.begin('wood', 70, 'fence').part('box', along ? [4, 0.16, 0.1] : [0.1, 0.16, 4], a, 0.85, b, color).part('box', along ? [4, 0.16, 0.1] : [0.1, 0.16, 4], a, 0.4, b, color).part('box', [0.18, 1.2, 0.18], a, 0, b, color); } }

  /* ---- Small things that places share ---- */

  drift(x, z, r) { this.begin('stone', 60, 'drift').part('blob', [r, r * 0.34, r * 0.72], x, -r * 0.17, z, '#F4F9FF', { yaw: r + x, solid: false }).part('blob', [r * 0.6, r * 0.26, r * 0.6], x + r * 0.36, -r * 0.12, z + r * 0.12, '#E4EFFA', { solid: false }); }
  snowman(x, z) {
    const no = { solid: false }; this.begin('stone', 90, 'snowman').part('blob', [1.6, 1.4, 1.6], x, -0.12, z, '#FFFFFF').part('blob', [1.16, 1.05, 1.16], x, 1.05, z, '#FAFDFF').part('blob', [0.8, 0.76, 0.8], x, 1.9, z, '#FFFFFF');
    this.part('cylinder', [0.86, 0.07, 0.86], x, 2.52, z, '#22282E', no).part('cylinder', [0.56, 0.46, 0.56], x, 2.58, z, '#22282E', no).part('cylinder', [0.6, 0.12, 0.6], x, 2.6, z, '#E2574C', no).part('spire', [0.13, 0.5, 0.13], x, 2.02, z + 0.6, '#F28C2E', { solid: false, pitch: 1.57 });
    for (const e of [-1, 1]) this.part('blob', [0.09, 0.09, 0.09], x + e * 0.16, 2.36, z + 0.36, '#22282E', no).part('box', [0.9, 0.07, 0.07], x + e * 0.9, 1.6, z, '#6E4A2E', no); for (let i = 0; i < 3; i++) this.part('blob', [0.1, 0.1, 0.1], x, 1.3 + i * 0.24, z + 0.56, '#22282E', no); this.part('cylinder', [0.86, 0.2, 0.86], x, 1.88, z, '#E2574C', no);
  }
  well(x, z) { const S = '#A79E8A'; this.begin('stone', 400, 'well').part('cylinder', [2.8, 1, 2.8], x, -0.1, z, S).part('cylinder', [2.2, 0.06, 2.2], x, 0.88, z, '#2F6F8C', { solid: false }); for (const e of [-1.2, 1.2]) this.part('box', [0.22, 3, 0.22], x + e, 0, z, '#6E4A2E'); this.part('box', [2.6, 0.18, 0.18], x, 2.3, z, '#6E4A2E').part('wedge', [3.6, 1.2, 2.6], x, 2.9, z, '#C8553D').part('cylinder', [0.5, 0.5, 0.5], x, 1.5, z, '#8A5B3A', { solid: false }); }
  stall(x, z, color) { this.begin('wood', 160, 'stall').part('box', [3.2, 1, 1.3], x, 0, z, '#A8693E'); for (const e of [-1.5, 1.5]) this.part('box', [0.16, 2.7, 0.16], x + e, 0, z - 0.6, '#6E4A2E').part('box', [0.16, 2.3, 0.16], x + e, 0, z + 1, '#6E4A2E'); for (let i = 0; i < 5; i++) this.part('box', [0.72, 0.1, 2.4], x - 1.44 + i * 0.72, 2.5, z + 0.2, i % 2 ? '#FFF6E5' : color, { pitch: 0.2 }); for (const [a, c] of [[-1, '#E2574C'], [0, '#F2C14E'], [1, '#5BB07A']]) this.part('box', [0.8, 0.3, 0.9], x + a, 1, z, c, { solid: false }); }
  stump(x, z) { this.begin('wood', 90, 'log').part('cylinder', [1, 0.7, 1], x, -0.1, z, '#7A5634').part('cylinder', [0.86, 0.06, 0.86], x, 0.6, z, '#D9B27C', { solid: false }); }
  hay(x, z, y = 0) { this.begin('wood', 70, 'hay').part('cylinder', [1.7, 1.9, 1.7], x, y - 0.12, z, '#E0B650', { pitch: Math.PI / 2, yaw: 0.4 }).part('cylinder', [1.74, 0.16, 1.74], x, y + 0.75, z, '#B8893A', { pitch: Math.PI / 2, yaw: 0.4, solid: false }); }
  scarecrow(x, z) { const no = { solid: false }; this.begin('wood', 40, 'scarecrow').part('box', [0.14, 2.3, 0.14], x, 0, z, '#6E4A2E').part('box', [2, 0.14, 0.14], x, 1.45, z, '#6E4A2E', no).part('box', [0.7, 0.9, 0.36], x, 0.9, z, '#3D6E8C', no).part('blob', [0.52, 0.56, 0.52], x, 1.8, z, '#E8C890', no).part('cylinder', [1, 0.06, 1], x, 2.22, z, '#C9A84E', no).part('spire', [0.5, 0.5, 0.5], x, 2.26, z, '#C9A84E', no); }
  palm(x, z, h) {
    this.begin('wood', 160, 'palm'); const no = { solid: false }; for (let i = 0; i < 4; i++) this.part('trunk', [0.62 - i * 0.07, h / 4 + 0.2, 0.62 - i * 0.07], x + i * i * 0.09, -0.2 + (i * h) / 4, z, i % 2 ? '#A97C50' : '#96693F');
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + x; this.part('box', [0.8, 0.09, 2], x + 0.8 + Math.sin(a) * 0.95, h + 0.02, z + Math.cos(a) * 0.95, i % 2 ? '#4FA84A' : '#5DBB55', { ...no, yaw: a, pitch: -0.15 }).part('box', [0.62, 0.08, 1.7], x + 0.8 + Math.sin(a) * 2.6, h - 0.38, z + Math.cos(a) * 2.6, i % 2 ? '#459A42' : '#53AD4C', { ...no, yaw: a, pitch: 0.5 }); }
    for (const a of [0, 2.1, 4.2]) this.part('blob', [0.36, 0.4, 0.36], x + 0.8 + Math.sin(a) * 0.3, h - 0.4, z + Math.cos(a) * 0.3, '#7A5634', no);
  }
  umbrella(x, z, color) { this.begin('wood', 40, 'shade').part('box', [0.1, 2.5, 0.1], x, 0, z, '#F4F1E6').part('spire', [3.2, 0.8, 3.2], x, 2.3, z, color, { solid: false }).part('box', [0.8, 0.26, 2], x + 1.2, 0.14, z + 0.8, '#FFF6E5').part('box', [0.8, 0.7, 0.14], x + 1.2, 0.3, z - 0.2, color); }
  boat(x, z, yaw, color) { const s = Math.sin(yaw), c = Math.cos(yaw), q = (a, b) => [x + a * c + b * s, z - a * s + b * c], P = (size, a, y, b, tone, o = {}) => { const [i, j] = q(a, b); this.part('box', size, i, y, j, tone, { ...o, yaw: yaw + (o.yaw ?? 0) }); }; this.begin('wood', 220, 'boat'); P([1.8, 0.24, 4.4], 0, 0.06, 0, '#A8693E'); for (const e of [-1, 1]) { P([0.18, 0.8, 4.4], e * 0.9, 0.1, 0, color); P([0.18, 0.8, 1.5], e * 0.46, 0.1, 2.7, color, { yaw: -e * 0.62 }); } P([1.8, 0.8, 0.18], 0, 0.1, -2.2, color); P([1.7, 0.1, 0.5], 0, 0.55, -0.6, '#C89158', { solid: false }); P([1.7, 0.1, 0.5], 0, 0.55, 0.9, '#C89158', { solid: false }); }
  barrel(x, z) { this.begin('wood', 70, 'barrel').part('cylinder', [1, 1.3, 1], x, 0, z, '#A8693E').part('cylinder', [1.06, 0.14, 1.06], x, 0.9, z, '#33424D', { solid: false }).part('cylinder', [1.06, 0.14, 1.06], x, 0.3, z, '#33424D', { solid: false }); }
  lantern(x, z) { this.begin('stone', 90, 'lantern').part('box', [0.6, 1.2, 0.6], x, 0, z, '#A79E8A').part('box', [0.9, 0.8, 0.9], x, 1.2, z, '#FFD873').part('spire', [1.7, 0.7, 1.7], x, 2, z, '#8E887C'); }
  tyres(x, z) { this.begin('stone', 60, 'tyres'); for (let i = 0; i < 3; i++) this.part('cylinder', [1.2, 0.42, 1.2], x, i * 0.42, z, i % 2 ? '#3B454F' : '#2B333C'); }
  fire(x, z) { this.begin('stone', 120, 'fire'); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; this.part('box', [0.5, 0.36, 0.42], x + Math.sin(a) * 1.1, 0, z + Math.cos(a) * 1.1, '#8E887C', { yaw: a, solid: false }); } this.part('cone', [1, 1.3, 1], x, 0.1, z, '#F28A2E', { solid: false }).part('cone', [0.56, 0.9, 0.56], x, 0.14, z, '#FFD84F', { solid: false }); }
}
