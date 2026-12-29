// The six landmarks on the new outer ring. They use the same kit and loot rules as the older island.
const at = (k, p, x, z, q = 0) => k.at(p.x + x, p.y, p.z + z, q);
const LOOSE = { solid: false };
function spots(k, list) { for (const [kind, x, z, y = 0, yaw = 0] of list) k.spot(kind, x, y, z, yaw); }
function house(k, p, r, x, z, q, wall, roof, floors = 1) {
  at(k, p, x, z, q); k.house({ w: 3, d: 2, floors, wall, trim: '#F4EFE0', roof, random: r, loot: 1.35 });
  at(k, p, 0, 0);
}

/** Distinct silhouettes, rather than six copies of the same settlement. */
export const outer = {
  glasswing(k, p, r) {
    at(k, p, 0, 0); k.begin('stone', 1800, 'lighthouse');
    for (let i = 0; i < 6; i++) k.part('cylinder', [7 - i * 0.55, 4, 7 - i * 0.55], 0, 0.4 + i * 4, 0, i % 2 ? '#F7F3EA' : '#2F86E8');
    k.part('cylinder', [5.8, 0.5, 5.8], 0, 24.4, 0, '#33424D').part('cylinder', [2.8, 3, 2.8], 0, 25, 0, '#FFE58A').part('spire', [4.2, 2.8, 4.2], 0, 28, 0, '#E2574C');
    house(k, p, r, -20, -12, 1, '#D5DEE6', '#2F6F8C', 2); house(k, p, r, 19, 15, 3, '#F4EFE0', '#E2574C');
    for (const [x, z, c] of [[15, -17, '#3D8BD4'], [23, -9, '#E2574C']]) k.boat(x, z, 0.5, c);
    spots(k, [['chest', 0, 7, 0.6], ['chest', -20, -4], ['ammo', 12, 4], ['floor', -8, 12], ['floor', 20, -2]]); k.lamp(-9, -8); k.crate(9, 18);
  },
  sunspire(k, p, r) {
    at(k, p, 0, 0);
    for (let i = 0; i < 5; i++) k.begin('stone', 1800, 'spire').part('box', [24 - i * 3.6, 2.2, 24 - i * 3.6], 0, i * 2.2 - 0.2, 0, i % 2 ? '#E3C48A' : '#CFA868');
    k.begin('metal', 900, 'beacon').part('cylinder', [2.4, 8, 2.4], 0, 11, 0, '#59636E').part('spire', [3.4, 4, 3.4], 0, 19, 0, '#F2C14E');
    for (const s of [-1, 1]) k.begin('stone', 900, 'ramp').part('box', [3.4, 0.35, 22], s * 8, 5.3, 0, '#D9B77C', { pitch: s * 0.48 });
    house(k, p, r, -24, 18, 1, '#E8C890', '#B5432E'); house(k, p, r, 24, -18, 3, '#F4EFE0', '#2F6F8C');
    spots(k, [['chest', 0, 0, 11.1], ['chest', -20, 12], ['ammo', 18, 8], ['floor', -12, -16], ['floor', 12, 16]]); k.lamp(-8, 8); k.crate(8, -8);
  },
  frostreach(k, p, r) {
    at(k, p, 0, 0); const W = '#F2F8FF', B = '#CFE4F6';
    for (const [x, z, s] of [[-17, -10, 1], [17, 12, 0.9], [0, 22, 1.1]]) {
      k.begin('stone', 700, 'snowhouse'); for (let i = 0; i < 9; i++) { const a = i * 0.698; k.part('box', [3.2 * s, 2.2 * s, 0.7], x + Math.sin(a) * 5 * s, -0.1, z + Math.cos(a) * 5 * s, i % 2 ? W : B, { yaw: a }); }
      k.part('cylinder', [4 * s, 0.7, 4 * s], x, 2.5 * s, z, W); k.spot('floor', x, 0, z);
    }
    for (const [x, z, h] of [[-8, -24, 12], [3, -25, 16], [12, -21, 10]]) k.begin('stone', 900, 'ice').part('trunk', [4, h, 4], x, -0.3, z, '#A9DCF5').part('spire', [3.4, h * 0.65, 3.4], x, h - 0.4, z, '#D6F1FF');
    k.snowman(-10, 8); k.snowman(10, -4); k.drift(24, 0, 7);
    house(k, p, r, -23, 18, 1, '#D5DEE6', '#3D8BD4'); spots(k, [['chest', 0, 0], ['chest', -17, -3], ['ammo', 10, 18], ['floor', 8, -8], ['floor', -8, 14]]); k.lamp(-8, -12);
  },
  westwatch(k, p, r) {
    at(k, p, 0, 0);
    for (const [x, z, q] of [[-18, -12, 0], [0, -18, 0], [18, -12, 0], [-18, 12, 1], [18, 12, 1]]) {
      k.begin('stone', 1100, 'ruin'); for (const e of [-1, 1]) k.part('box', [2.2, 9, 2.2], x + e * 4, 0, z, '#A79E8A', { yaw: q }); k.part('box', [10, 1.6, 2.4], x, 9, z, '#C4C0C8', { yaw: q });
    }
    k.begin('stone', 1400, 'wall').part('box', [42, 4, 2], 0, 0, 24, '#8E949B').part('box', [2, 6, 2], -20, 0, 24, '#A79E8A').part('box', [2, 6, 2], 20, 0, 24, '#A79E8A');
    house(k, p, r, 0, 8, 0, '#C8735A', '#3F4F5C', 2); spots(k, [['chest', -18, -12], ['chest', 18, 12], ['ammo', 0, 20], ['floor', -8, 0], ['floor', 8, 0]]); k.crate(-8, 16); k.lamp(8, -4);
  },
  ironwood(k, p, r) {
    at(k, p, 0, 0); const L = ['#9A6A40', '#84583A', '#B07A48'];
    for (const [x, z, q, n] of [[-18, -10, 0, 5], [-18, 4, 0, 4], [18, 16, 1, 5], [2, 22, 1, 4]]) {
      k.begin('wood', 500, 'logs'); for (let row = 0; row < 3; row++) for (let i = 0; i < n - row; i++) { const o = (i - (n - row - 1) / 2) * 1.12; k.part('cylinder', [1.1, 9, 1.1], x + (q ? o : 0), -3.95 + row * 0.96, z + (q ? 0 : o), L[(i + row) % 3], { yaw: q ? 0 : Math.PI / 2, pitch: Math.PI / 2 }); }
    }
    house(k, p, r, 0, -20, 0, '#B97B4A', '#8E3B2E'); house(k, p, r, 23, -8, 3, '#A8693E', '#3E6B4A');
    k.begin('metal', 700, 'saw').part('box', [14, 0.4, 1.8], 0, 0.9, -5, '#33424D').part('cylinder', [2.8, 0.14, 2.8], 2, 0.6, -5, '#D5DEE6', { pitch: Math.PI / 2 });
    for (const [x, z] of [[-4, 12], [8, 8]]) k.stump(x, z); spots(k, [['chest', -18, -10, 3.2], ['chest', 0, 8], ['ammo', 12, -12], ['floor', -8, 0], ['floor', 12, 12]]); k.cart(-6, 24, '#F2B632', 0.5); k.lamp(-10, 8);
  },
  redrock(k, p, r) {
    at(k, p, 0, 0);
    for (const [x, z, w, h] of [[-20, -12, 12, 8], [18, -16, 14, 10], [0, 20, 10, 6]]) k.begin('stone', 1300, 'rock').part('rock', [w, h, w * 0.8], x, -1.2, z, '#C27A4C').part('blob', [w * 0.7, h * 0.25, w * 0.6], x, h * 0.65, z, '#E3A765', LOOSE);
    for (const [x, z, c] of [[-12, 8, '#E2574C'], [12, 8, '#3D8BD4'], [0, -4, '#F2C14E']]) { k.begin('wood', 200, 'tent').part('wedge', [4.2, 2.6, 4.6], x, 0, z, c); k.spot('chest', x, 0, z - 3.2, Math.PI); }
    for (const [x, z] of [[-25, 16], [25, 14], [22, -2]]) k.begin('wood', 70, 'cactus').part('cylinder', [0.9, 5, 0.9], x, -0.2, z, '#4E9A5A').part('cylinder', [0.5, 2, 0.5], x + 1, 2, z, '#4E9A5A');
    house(k, p, r, 0, -26, 0, '#D9A66C', '#8A5F3C'); spots(k, [['ammo', 0, 8], ['floor', -8, -8], ['floor', 8, 16], ['floor', 20, 0]]); k.crate(8, -8); k.lamp(-8, 12);
  },
};
