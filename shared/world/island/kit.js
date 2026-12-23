// Pieces for building places as plain data. A `thing` is one breakable object made of one or more parts.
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
   * A building you can walk through: 4 m wall sections, doors, windows, floors, a ramp between storeys and a roof.
   * @param {{w: number, d: number, floors?: number, mat?: string, wall: string, trim: string, roof: string, flat?: boolean, random: () => number, loot?: number}} o width and depth in 4 m sections
   */
  house({ w, d, floors = 1, mat = 'wood', wall, trim, roof, flat = false, random, loot = 1 }) {
    const hp = { wood: 200, stone: 350, metal: 450 }[mat], W = w * 4, D = d * 4, T = 0.24;
    const section = (x, z, along, y, kind, level) => {
      this.begin(mat, hp);
      const p = (len, high, off, up, color = wall, thick = T) => this.part('box', along ? [len, high, thick] : [thick, high, len], along ? x + off : x, y + up, along ? z : z + off, color);
      if (kind === 'door') { p(1, STORY, -1.5, 0); p(1, STORY, 1.5, 0); p(2, STORY - 2.4, 0, 2.4, trim); }
      else if (kind === 'window') { p(4, 1, 0, 0); p(4, STORY - 2.2, 0, 2.2); p(1.2, 1.2, -1.4, 1); p(1.2, 1.2, 1.4, 1); p(1.7, 0.1, 0, 0.96, trim, 0.4); }
      else p(4, STORY, 0, 0);
      if (!level) p(4.02, 0.22, 0, kind === 'door' ? 2.36 : 0, trim, 0.32);
    };
    const front = Math.floor(random() * w), back = Math.floor(random() * w), side = Math.floor(random() * d);
    for (let f = 0; f < floors; f++) {
      const y = f * STORY;
      for (let i = 0; i < w; i++) for (const s of [-1, 1]) section(-W / 2 + 2 + i * 4, (s * D) / 2, true, y, f === 0 && i === (s < 0 ? front : back) ? 'door' : (i + f) % 2 ? 'wall' : 'window', f);
      for (let i = 0; i < d; i++) for (const s of [-1, 1]) section((s * W) / 2, -D / 2 + 2 + i * 4, false, y, f === 0 && s > 0 && i === side && w * d > 4 ? 'door' : (i + f) % 2 ? 'window' : 'wall', f);
      // Floor tiles, with a hole where the ramp comes up through them.
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
        if (f === 0) { if (!i && !j) this.begin(mat, 9999, 'floor').part('box', [W, 0.5, D], 0, -0.4, 0, trim); continue; }
        if (i === 0 && j === 0) continue;
        this.begin(mat, hp, 'floor').part('box', [4, 0.2, 4], -W / 2 + 2 + i * 4, y - 0.2, -D / 2 + 2 + j * 4, trim);
      }
      if (f < floors - 1) this.begin(mat, hp, 'ramp').part('box', [1.7, 0.18, Math.hypot(4.4, STORY)], -W / 2 + 1.05, y + STORY / 2 - 0.16, -D / 2 + 2, trim, { pitch: (f % 2 ? 1 : -1) * Math.atan2(STORY, 4.4) });
      // Loot stands clear of the ramp and the doors.
      const free = [];
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) if (i || j) free.push([-W / 2 + 2 + i * 4, -D / 2 + 2 + j * 4]);
      if (!free.length) free.push([0.9, 0.9]);
      const base = y + (f ? 0.02 : 0.12), take = () => free.splice(Math.floor(random() * free.length), 1)[0];
      if (random() < 0.6 * loot) { const [x, z] = take(); this.spot('chest', x, base, z, Math.floor(random() * 4) * (Math.PI / 2)); }
      if (free.length && random() < 0.35 * loot) { const [x, z] = take(); this.spot('ammo', x, base, z, random() * 6); }
      for (let n = Math.ceil((w * d * loot) / 3); n > 0 && free.length; n--) { const [x, z] = take(); this.spot('floor', x + random() - 0.5, base, z + random() - 0.5); }
    }
    const y = floors * STORY;
    for (const a of [-1, 1]) for (const b of [-1, 1]) this.begin(mat, hp).part('box', [0.42, y + 0.06, 0.42], (a * W) / 2, 0, (b * D) / 2, trim, { solid: false });
    if (flat) this.begin('metal', 160, 'vent').part('box', [1.5, 0.9, 1.2], W / 2 - 1.7, y + 0.15, -D / 2 + 1.7, '#A3B1BE').part('box', [1.6, 0.14, 1.3], W / 2 - 1.7, y + 1.05, -D / 2 + 1.7, '#59636E', { solid: false });
    else this.begin('stone', 260, 'chimney').part('box', [1, Math.min(W, D) * 0.42 + 0.7, 1], W * 0.24, y, D * 0.18, '#B5715A').part('box', [1.24, 0.24, 1.24], W * 0.24, y + Math.min(W, D) * 0.42 + 0.6, D * 0.18, '#59636E', { solid: false });
    if (flat) {
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) this.begin(mat, hp, 'floor').part('box', [4, 0.2, 4], -W / 2 + 2 + i * 4, y - 0.05, -D / 2 + 2 + j * 4, roof);
      this.begin(mat, hp);
      for (const s of [-1, 1]) this.part('box', [W + 0.5, 0.8, 0.3], 0, y, (s * D) / 2, trim).part('box', [0.3, 0.8, D + 0.5], (s * W) / 2, y, 0, trim);
    } else this.begin(mat, hp * 2, 'roof').part('wedge', [W + 1.2, Math.min(W, D) * 0.42, D + 1.2], 0, y - 0.02, 0, roof);
  }

  tree(kind, x, y, z, k, tone) {
    this.at(x, y, z).begin('wood', 160 * k, 'tree');
    if (kind === 'pine') {
      this.part('trunk', [0.55 * k, 3 * k, 0.55 * k], 0, -0.4, 0, '#7A4F33');
      for (let i = 0; i < 3; i++) this.part('cone', [(4.4 - i * 1.1) * k, 3 * k, (4.4 - i * 1.1) * k], 0, (1.6 + i * 1.7) * k, 0, tone[i % tone.length], { solid: false, yaw: i });
    } else {
      this.part('trunk', [0.7 * k, 3.6 * k, 0.7 * k], 0, -0.4, 0, '#8A5B3A');
      for (const [a, b, c, s, i] of [[0, 3, 0, 4.2, 0], [1.3, 2.6, 0.7, 2.8, 1], [-1.2, 2.8, -0.8, 3, 1], [0.1, 4.6, -0.2, 2.8, 2]]) this.part('blob', [s * k, s * 0.82 * k, s * k], a * k, b * k, c * k, tone[i % tone.length], { solid: false, yaw: s });
    }
  }

  rock(x, y, z, k, yaw, a = '#98A0A6', b = '#858D94') { this.at(x, y, z).begin('stone', 260 * k, 'rock').part('rock', [2.6 * k, 2 * k, 2.2 * k], 0, -0.5 * k, 0, a, { yaw }).part('rock', [1.5 * k, 1.2 * k, 1.5 * k], 1.3 * k, -0.3 * k, 0.6 * k, b, { yaw: yaw + 1 }); }

  crate(x, z, s = 1.3, y = 0, color = '#C4924F') { this.begin('wood', 90, 'crate').part('box', [s, s, s], x, y, z, color).part('box', [s + 0.06, 0.14, s + 0.06], x, y + s - 0.14, z, '#8A5F30', { solid: false }).part('box', [s + 0.06, 0.14, s + 0.06], x, y, z, '#8A5F30', { solid: false }); }

  container(x, z, color, y = 0, turned = false) { this.begin('metal', 500, 'container').part('box', turned ? [2.5, 2.6, 6.4] : [6.4, 2.6, 2.5], x, y, z, color).part('box', turned ? [2.62, 0.2, 6.5] : [6.5, 0.2, 2.62], x, y + 2.42, z, '#33424D', { solid: false }); }

  cart(x, z, color, yaw = 0) {
    this.begin('metal', 260, 'cart').part('sedan', [1.9, 1.62, 4.2], x, 0.02, z, color, { yaw });
  }

  lamp(x, z) { this.begin('metal', 80, 'lamp').part('box', [0.16, 4.2, 0.16], x, 0, z, '#33424D').part('box', [0.55, 0.6, 0.55], x, 4.1, z, '#FFD873', { solid: false }).part('box', [0.7, 0.12, 0.7], x, 4.7, z, '#33424D', { solid: false }); }

  fence(x, z, n, along, color = '#E9E4D4') { for (let i = 0; i < n; i++) { const a = x + (along ? i * 4 : 0), b = z + (along ? 0 : i * 4); this.begin('wood', 70, 'fence').part('box', along ? [4, 0.16, 0.1] : [0.1, 0.16, 4], a, 0.85, b, color).part('box', along ? [4, 0.16, 0.1] : [0.1, 0.16, 4], a, 0.4, b, color).part('box', [0.18, 1.2, 0.18], a, 0, b, color); } }
}
