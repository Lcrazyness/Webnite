// The outer ring of places, added when the island grew. Same rules as places.js: metres from the middle of the place.
const PAINT = [['#F2C14E', '#8C4A2F', '#B5432E'], ['#6FB7D6', '#F4EFE0', '#2F5D8C'], ['#E8806A', '#FFF1DC', '#7B2F3E'], ['#8CC084', '#F4EFE0', '#3E6B4A'], ['#EFE3C8', '#8C6A4A', '#C8553D'], ['#C39BD3', '#F7F0FA', '#5B3A78']];
const at = (k, p, x, z, q = 0) => k.at(p.x + x, p.y, p.z + z, q), LOOSE = { solid: false };

/** Several houses at once: [x, z, quarter turns, width, depth, floors, wall, trim, roof, more]. */
function houses(k, p, r, list) { for (const [x, z, q, w, d, floors, wall, trim, roof, more] of list) { at(k, p, x, z, q); k.house({ w, d, floors, wall, trim, roof, random: r, loot: 1.35, ...more }); } at(k, p, 0, 0); }
function spots(k, list) { for (const [kind, x, z, y = 0, yaw = 0] of list) k.spot(kind, x, y, z, yaw); }
/** A stepped pyramid with ramps up the middle of two sides. */
function steps(k, levels, size, high, a, b) {
  for (let i = 0; i < levels; i++) k.begin('stone', 4000, 'slab').part('box', [size - i * (size / (levels + 0.6)), high, size - i * (size / (levels + 0.6))], 0, i * high - (i ? 0 : 0.3), 0, i % 2 ? a : b);
  const rise = levels * high - 0.3, run = (levels - 1) * (size / (levels + 0.6)) / 2 + 3.4;
  for (const s of [-1, 1]) { k.begin('stone', 2000, 'ramp').part('box', [3.4, 0.4, Math.hypot(rise, run) + 0.6], 0, rise / 2 - 0.42, s * (size / 2 + 3 - run / 2), a, { pitch: s * Math.atan2(rise, run) }); for (const e of [-1, 1]) k.part('box', [0.5, 0.9, Math.hypot(rise, run)], e * 1.95, rise / 2 - 0.4, s * (size / 2 + 3 - run / 2), b, { pitch: s * Math.atan2(rise, run) }); }
}

export const more = {
  village(k, p, r) {
    // Stone cottages round a green with a well and a market cross.
    houses(k, p, r, [[-21, -16, 0, 3, 2, 2, '#CFC4B0', '#6E4A2E', '#7B4A3A', { mat: 'stone' }], [0, -23, 0, 2, 3, 1, '#D9CDB8', '#5E3B24', '#59636E', { mat: 'stone' }], [21, -14, 3, 3, 2, 2, '#C2B49C', '#6E4A2E', '#4E6B5A', { mat: 'stone' }], [23, 11, 3, 2, 2, 1, '#CFC4B0', '#5E3B24', '#7B4A3A', { mat: 'stone' }], [2, 23, 2, 3, 3, 2, '#E3D8C4', '#6E4A2E', '#8A5F3C', { mat: 'stone' }], [-22, 14, 1, 2, 3, 1, '#C2B49C', '#5E3B24', '#59636E', { mat: 'stone' }]]);
    k.well(0, 0); k.begin('stone', 700, 'pillar').part('box', [2.6, 0.6, 2.6], 9, 0, 3, '#A79E8A').part('box', [1.6, 0.6, 1.6], 9, 0.6, 3, '#B9A98C').part('cylinder', [0.6, 4, 0.6], 9, 1.2, 3, '#CFC4B0').part('box', [1.8, 0.4, 0.4], 9, 4.4, 3, '#CFC4B0');
    for (const [x, z] of [[-8, -6], [7, -8], [-7, 9]]) k.stall(x, z, ['#E2574C', '#F2C14E', '#3D8BD4'][(x + 8) % 3]);
    for (const [x, z] of [[-12, 2], [12, -3], [3, 12]]) k.lamp(x, z);
    spots(k, [['chest', -4, -13], ['chest', 13, 18], ['ammo', -12, 8], ['floor', 4, 4], ['floor', -3, 6], ['floor', 12, -8], ['floor', -10, -3]]); k.crate(-14, -6); k.cart(14, 24, '#5BB07A', 1.2);
  },
  mall(k, p, r) {
    // One huge shop building with an entrance hall, a sign and a car park full of cover.
    at(k, p, 0, -8); k.house({ w: 9, d: 5, floors: 2, mat: 'metal', wall: '#E9E4F2', trim: '#7A5BD0', roof: '#4A4568', flat: true, random: r, loot: 1.2 });
    at(k, p, 0, 0);
    k.begin('metal', 700, 'sign').part('box', [14, 3.4, 0.5], 0, 7, 2.6, '#FF7FB0').part('box', [12.6, 0.6, 0.7], 0, 7.4, 2.6, '#FFF3C4', LOOSE).part('box', [12.6, 0.6, 0.7], 0, 9.2, 2.6, '#6FE0F0', LOOSE);
    for (const x of [-8, 8]) k.begin('stone', 700, 'pillar').part('cylinder', [1.2, 6.6, 1.2], x, 0, 4.4, '#7A5BD0').part('box', [2, 0.4, 2], x, 6.4, 4.4, '#F4F1E6');
    [['#E2574C', -20, 14, 0], ['#3D8BD4', -13, 14, 0], ['#F2C14E', -3, 15, 0], ['#5BB07A', 6, 14, 0], ['#F4F1E6', 16, 14, 0], ['#C39BD3', -16, 26, 0], ['#3D8BD4', 2, 26, 0], ['#E2574C', 12, 26, 0]].forEach(([c, x, z, y]) => k.cart(x, z, c, y));
    for (const x of [-22, -6, 10, 24]) k.lamp(x, 20); for (let i = 0; i < 9; i++) k.begin('stone', 9999, 'line').part('box', [0.16, 0.05, 5], -23 + i * 5.4, 0.02, 14, '#FFFFFF', LOOSE);
    k.container(27, 0, '#7A5BD0', 0, true); k.crate(24, -20); k.crate(-24, -20); k.crate(-24, -18.5);
    spots(k, [['chest', 0, 20], ['ammo', 20, 22], ['floor', -10, 20], ['floor', 9, 20], ['floor', -26, 0], ['chest', 6, -8, 6.6], ['floor', -8, -8, 6.6]]);
  },
  igloo(k, p, r) {
    // Snow houses round a frozen pond, with a tall ice palace behind.
    at(k, p, 0, 0); const W = '#F2F8FF', B = '#CFE4F6';
    for (const [x, z, s, q] of [[-20, -10, 1, 1.9], [-17, 12, 0.9, 1.2], [19, -13, 1, -1.9], [21, 9, 0.85, -1.4], [0, 23, 1.05, 3.14]]) {
      const f = 4.2 * s;
      for (let i = 0; i < 10; i++) { const a = q + ((i + 0.5) / 10) * Math.PI * 2; if (i === 0 || i === 9) continue; k.begin('stone', 260, 'igloo').part('box', [2.9 * s, 2.3 * s, 0.7], x + Math.sin(a) * f, -0.1, z + Math.cos(a) * f, i % 2 ? W : B, { yaw: a }); }
      k.begin('stone', 700, 'igloo'); for (let i = 0; i < 8; i++) { const a = q + (i / 8) * Math.PI * 2; k.part('box', [3.5 * s, 0.7, 3.4 * s], x + Math.sin(a) * f * 0.62, 2.3 * s, z + Math.cos(a) * f * 0.62, i % 2 ? B : W, { yaw: a, pitch: 0.42 }); } k.part('cylinder', [4 * s, 0.7, 4 * s], x, 3.2 * s, z, W);
      for (const e of [-1, 1]) k.begin('stone', 160, 'igloo').part('box', [0.6, 2, 2.2], x + Math.sin(q) * (f + 0.9) + Math.cos(q) * e * 1.5, 0, z + Math.cos(q) * (f + 0.9) - Math.sin(q) * e * 1.5, B, { yaw: q });
      k.spot(s > 0.95 ? 'chest' : 'floor', x, 0, z, q); k.spot('floor', x - Math.sin(q) * 1.8, 0, z - Math.cos(q) * 1.8);
    }
    k.begin('stone', 9999, 'pond').part('cylinder', [17, 0.24, 17], 0, -0.14, -1, '#BBDDF2').part('cylinder', [15.8, 0.05, 15.8], 0, 0.09, -1, '#DDF3FF', LOOSE);
    for (const [x, z, h, w] of [[-7, -25, 9, 4], [0, -27, 14, 5], [7, -25, 10, 4], [-3.6, -22, 6, 3], [4, -22, 7, 3]]) k.begin('stone', 900, 'ice').part('trunk', [w, h, w], x, -0.3, z, '#A9DCF5').part('spire', [w * 0.86, h * 0.7, w * 0.86], x, h - 0.4, z, '#D6F1FF');
    k.snowman(-9, 8); k.snowman(9, 10); k.snowman(12, -4); k.drift(-28, 2, 7); k.drift(28, -2, 6); k.drift(10, 30, 7);
    spots(k, [['chest', 0, -19], ['ammo', 0, 7.5], ['floor', -10, -6], ['floor', 9, -9], ['ammo', 12, 16]]); k.lamp(-10, -13); k.lamp(11, 2);
  },
  logging(k, p, r) {
    // A sawmill: log stacks to climb, a saw shed with its belt, and a crane.
    at(k, p, 0, 0); const L = ['#9A6A40', '#84583A', '#B07A48'];
    for (const [x, z, q, n] of [[-20, -8, 0, 5], [-20, 4, 0, 4], [17, 18, 1, 5], [4, 22, 1, 4], [22, -4, 0, 4]]) { k.begin('wood', 500, 'log'); for (let row = 0; row < 3; row++) for (let i = 0; i < n - row; i++) { const o = (i - (n - row - 1) / 2) * 1.12; k.part('cylinder', [1.1, 9, 1.1], x + (q ? o : 0), -3.95 + row * 0.96, z + (q ? 0 : o), L[(i + row) % 3], { yaw: q ? 0 : Math.PI / 2, pitch: Math.PI / 2 }); } }
    houses(k, p, r, [[2, -20, 0, 5, 3, 1, '#B97B4A', '#5E3B24', '#8E3B2E'], [-19, 19, 1, 2, 3, 2, '#A8693E', '#F4EFE0', '#3E6B4A'], [21, -20, 3, 2, 2, 1, '#C98A4B', '#5E3B24', '#59636E']]);
    k.begin('metal', 500, 'belt').part('box', [16, 0.4, 1.8], 0, 0.9, -8, '#33424D').part('cylinder', [3, 0.14, 3], 2, 0.6, -8, '#D5DEE6', { pitch: Math.PI / 2 }); for (const x of [-7, 0, 7]) k.part('box', [0.4, 0.9, 1.6], x, 0, -8, '#59636E'); k.part('box', [5, 0.8, 0.8], -5, 1.3, -8, '#B07A48');
    k.begin('metal', 900, 'crane').part('box', [1.2, 13, 1.2], 9, 0, 6, '#F2B632').part('box', [15, 0.9, 0.9], 4, 12.4, 6, '#F2B632').part('box', [2.4, 2.2, 2], 10, 10, 7.4, '#33424D').part('box', [0.14, 6, 0.14], -2, 6.4, 6, '#22282E', LOOSE).part('box', [3, 0.7, 0.7], -2, 5.8, 6, '#9A6A40');
    for (const [x, z] of [[-4, 0], [-2, 13], [12, -1], [-8, -14]]) k.stump(x, z);
    spots(k, [['chest', -20, -8, 3.2], ['chest', 0, 6], ['ammo', 10, -12], ['floor', -10, 0], ['floor', 4, 12], ['floor', 14, 8], ['floor', -8, 14]]); k.cart(-6, 24, '#F2B632', 0.5); k.lamp(-10, 8); k.lamp(12, 12);
  },
  farm(k, p, r) {
    // A red barn, silos and long rows of sunflowers to hide in.
    houses(k, p, r, [[-17, -16, 0, 4, 4, 2, '#C23B2E', '#F4EFE0', '#59636E'], [18, -18, 3, 3, 3, 2, '#F4EFE0', '#8C6A4A', '#B5432E'], [22, 18, 2, 2, 3, 1, '#D9A66C', '#6E4A2E', '#8A5F3C']]);
    for (const [x, z] of [[-3, -20], [2, -20]]) k.begin('metal', 900, 'silo').part('cylinder', [4, 9, 4], x, -0.2, z, '#D5DEE6').part('spire', [4.4, 2.2, 4.4], x, 8.8, z, '#C23B2E').part('cylinder', [4.16, 0.3, 4.16], x, 4, z, '#8E9BA8', LOOSE);
    for (let row = 0; row < 6; row++) for (let i = 0; i < 9; i++) { const x = -26 + i * 3.7 + (row % 2), z = 2 + row * 4.4, h = 1.9 + ((i * 7 + row * 3) % 5) * 0.12; k.begin('wood', 20, 'flower').part('box', [0.14, h, 0.14], x, -0.1, z, '#5F9A3C', LOOSE).part('cylinder', [1.15, 0.12, 1.15], x, h - 0.1, z + 0.1, '#FFC93C', { ...LOOSE, pitch: 1.2 }).part('cylinder', [0.55, 0.17, 0.55], x, h - 0.12, z + 0.13, '#6E4A2E', { ...LOOSE, pitch: 1.2 }).part('box', [0.9, 0.06, 0.4], x, h * 0.5, z, '#6FB04A', { ...LOOSE, yaw: i }); }
    for (const [x, z] of [[8, 3], [11, 5], [8, 6.4], [14, 26]]) k.hay(x, z); k.scarecrow(-9, 9.2);
    k.fence(-30, -2.5, 10, true); k.fence(-30, 28.5, 10, true); k.cart(6, -8, '#5BB07A', 0.6);
    spots(k, [['chest', -9, 13], ['chest', 9.4, 9], ['ammo', 0, -12], ['floor', -20, 18], ['floor', -4, 22], ['floor', 12, -4], ['floor', 4, 14]]); k.lamp(6, -14);
  },
  gas(k, p, r) {
    // A petrol station with a wide canopy, a diner and a wash.
    at(k, p, 0, 0);
    k.begin('metal', 1400, 'canopy').part('box', [20, 0.9, 11], -6, 5, 6, '#F4F1E6').part('box', [20.3, 0.4, 11.3], -6, 5.2, 6, '#E2574C', LOOSE); for (const x of [-13, 1]) for (const z of [3, 9]) k.part('box', [0.6, 5, 0.6], x, 0, z, '#8E9BA8');
    for (const x of [-10, -6, -2]) k.begin('metal', 160, 'pump').part('box', [1.1, 0.3, 3.4], x, 0, 6, '#A79E8A').part('box', [0.8, 1.9, 0.7], x, 0.3, 5.2, '#E2574C').part('box', [0.8, 1.9, 0.7], x, 0.3, 6.9, '#3D8BD4').part('box', [0.6, 0.5, 0.8], x, 1.5, 5.2, '#EAF6FF', LOOSE);
    houses(k, p, r, [[-7, -10, 0, 4, 3, 1, '#F4F1E6', '#E2574C', '#59636E', { mat: 'stone', flat: true }], [17, -8, 3, 5, 3, 1, '#8FD3D0', '#F4F1E6', '#E2574C', { mat: 'metal', flat: true }], [18, 17, 2, 3, 2, 2, '#D9A66C', '#6A4B3A', '#B5432E']]);
    k.begin('metal', 500, 'sign').part('box', [0.8, 11, 0.8], -24, 0, 16, '#33424D').part('box', [6, 4, 0.8], -24, 10, 16, '#E2574C').part('box', [4.8, 1, 1], -24, 12, 16, '#FFF3C4', LOOSE).part('box', [4.8, 0.8, 1], -24, 10.6, 16, '#FFF3C4', LOOSE);
    k.cart(-12, 6, '#F2C14E', 0); k.cart(0.4, 5, '#3D8BD4', 0); k.cart(6, -18, '#5BB07A', 1.2); k.container(-22, -14, '#C8553D', 0, true); for (const [x, z] of [[-18, 20], [8, 24]]) k.lamp(x, z);
    spots(k, [['chest', -6, 6, 5.95], ['ammo', 4, 0], ['floor', -8, 14], ['floor', 6, 10], ['floor', -20, 2], ['chest', -24, -20], ['floor', 10, 4]]); k.crate(-15, -17); k.crate(27, -20);
  },
  port(k, p, r) {
    // Stacks of containers and two gantry cranes: a maze with high ground.
    at(k, p, 0, 0); const C = ['#E2574C', '#3D8BD4', '#F2C14E', '#5BB07A', '#C39BD3', '#E08A2E'];
    let n = 0; for (const z of [-18, -8, 8, 18]) for (const x of [-20, -12.6, 5, 12.4]) { const high = 1 + ((n * 5) % 3); for (let y = 0; y < high; y++) k.container(x + (y % 2) * 0.4, z + ((n % 3) - 1) * 0.5, C[(n + y * 2) % 6], y * 2.62); if (high > 1) k.spot(n % 4 === 1 ? 'chest' : 'floor', x, high * 2.62, z); n++; }
    for (const z of [-13, 13]) { k.begin('metal', 1600, 'crane'); for (const x of [-25, 19]) for (const e of [-2.4, 2.4]) k.part('box', [1, 15, 1], x, 0, z + e, '#F2B632'); k.part('box', [52, 1.2, 1.2], -3, 15, z - 2.4, '#F2B632').part('box', [52, 1.2, 1.2], -3, 15, z + 2.4, '#F2B632').part('box', [4, 3, 5.4], 6, 12.6, z, '#33424D').part('box', [0.2, 6, 0.2], 6, 6.8, z, '#22282E', LOOSE).part('box', [6.4, 0.5, 2.5], 6, 6.4, z, '#8E9BA8'); }
    for (const [x, z, q] of [[-4, 8, 1], [-4, -8, 1], [18.4, 0, 0]]) { k.begin('metal', 400, 'ramp').part('box', q ? [6.4, 0.2, 2] : [2, 0.2, 6.4], x, 1.05, z, '#8E9BA8', q ? {} : { pitch: 0.42 }); }
    houses(k, p, r, [[24, -21, 3, 2, 3, 2, '#4F9DA6', '#33424D', '#59636E', { mat: 'metal', flat: true }], [24, 21, 3, 3, 2, 1, '#E9E4D8', '#3D8BD4', '#59636E', { mat: 'metal', flat: true }]]);
    spots(k, [['ammo', -4, 0], ['floor', -16, 0], ['floor', 9, 0], ['chest', -28, 0], ['floor', 0, 20], ['floor', 0, -20]]); k.crate(-6, 2); k.crate(-7.4, 2); k.crate(2, -3); k.lamp(-8, 13); k.lamp(14, -13);
  },
  light(k, p, r) {
    // A striped lighthouse on a rock, keepers' cottages and boats pulled ashore.
    at(k, p, 0, 0); k.begin('stone', 9999, 'slab').part('cylinder', [15, 1.2, 15], 0, -0.6, 0, '#A79E8A');
    for (let i = 0; i < 6; i++) k.begin('stone', 1800, 'tower').part('cylinder', [7.4 - i * 0.6, 4, 7.4 - i * 0.6], 0, 0.6 + i * 4, 0, i % 2 ? '#E2574C' : '#F7F3EA');
    k.begin('metal', 900, 'tower').part('cylinder', [7, 0.5, 7], 0, 24.6, 0, '#33424D').part('cylinder', [3, 3, 3], 0, 25.1, 0, '#FFE58A').part('spire', [4.6, 2.6, 4.6], 0, 28.1, 0, '#E2574C'); for (let i = 0; i < 10; i++) { const a = i * 0.628; k.part('box', [0.12, 1.1, 0.12], Math.sin(a) * 3.3, 25.1, Math.cos(a) * 3.3, '#F4F1E6', LOOSE); }
    houses(k, p, r, [[-19, -9, 1, 3, 2, 2, '#F7F3EA', '#2F6F8C', '#E2574C'], [17, -14, 3, 2, 3, 1, '#F7F3EA', '#2F6F8C', '#3D5A73'], [-14, 18, 0, 3, 2, 1, '#A9C7D6', '#F4EFE0', '#59636E']]);
    for (const [x, z, q, c] of [[14, 14, 0.5, '#3D8BD4'], [20, 8, 0.9, '#E2574C'], [5, 24, 2.4, '#F2C14E']]) k.boat(x, z, q, c);
    spots(k, [['chest', 0, 6, 0.6], ['chest', 20, 20], ['ammo', -5, -6, 0.6], ['floor', 9, 0], ['floor', -8, 9], ['floor', 0, -14], ['floor', 26, 2]]); k.fence(-12, -24, 7, true); k.crate(9, 20); k.lamp(-8, -16); k.lamp(10, 8);
  },
  temple(k, p, r) {
    // Blossom Steps: a stepped shrine you can storm, with gates on two sides.
    at(k, p, 0, 0); steps(k, 4, 26, 1.9, '#D9CDB8', '#C2B49C');
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.begin('wood', 600, 'pillar').part('cylinder', [0.9, 4.4, 0.9], a * 3.4, 7.3, b * 3.4, '#C8412F'); k.begin('wood', 900, 'roof').part('box', [10.4, 0.4, 10.4], 0, 11.7, 0, '#2F6F73').part('spire', [10.6, 3, 10.6], 0, 12.1, 0, '#2F6F73'); k.spot('chest', 0, 7.35, 0, 0);
    for (const s of [-1, 1]) k.begin('wood', 700, 'gate').part('cylinder', [0.9, 6.4, 0.9], -4, 0, s * 26, '#C8412F').part('cylinder', [0.9, 6.4, 0.9], 4, 0, s * 26, '#C8412F').part('box', [12, 0.8, 1.1], 0, 6.4, s * 26, '#C8412F').part('box', [13, 0.4, 1.5], 0, 7.2, s * 26, '#33424D').part('box', [8, 0.5, 0.6], 0, 4.8, s * 26, '#C8412F');
    houses(k, p, r, [[-25, -10, 1, 2, 3, 1, '#FFF3E0', '#C8412F', '#2F6F73'], [25, 10, 3, 2, 3, 1, '#FFF3E0', '#C8412F', '#2F6F73']]);
    for (const [x, z] of [[-18, 16], [18, -16], [-20, 24], [22, -24], [-14, -26], [14, 27]]) k.tree('oak', p.x + x, p.y, p.z + z, 0.85, ['#F59AB8', '#FFB6CC', '#FFD3E0']);
    at(k, p, 0, 0); for (const [x, z] of [[-5, 20], [5, 20], [-5, -20], [5, -20]]) k.lantern(x, z);
    spots(k, [['chest', -22, 6], ['chest', 22, -6], ['ammo', 8, -21], ['floor', -8, 20], ['floor', 0, 22], ['floor', 0, -22], ['floor', -16, -16], ['floor', 16, 16]]);
  },
  solar(k, p, r) {
    // Rows of solar panels, a transformer yard and tall pylons.
    at(k, p, 0, 0);
    for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) { const x = -24 + i * 7.4, z = -20 + row * 8; k.begin('metal', 220, 'panel').part('box', [6.4, 0.2, 4], x, 1.5, z, '#2B4FA0', { pitch: -0.5 }).part('box', [6.6, 0.12, 4.2], x, 1.4, z, '#D5DEE6', { ...LOOSE, pitch: -0.5 }); for (const e of [-2.4, 2.4]) k.part('box', [0.24, 1.6, 0.24], x + e, 0, z, '#59636E'); }
    houses(k, p, r, [[16, -18, 3, 4, 3, 2, '#E9E4D8', '#F2B632', '#33424D', { mat: 'stone', flat: true }], [20, 18, 2, 2, 2, 1, '#F2B632', '#33424D', '#59636E', { mat: 'metal', flat: true }], [-16, 20, 0, 3, 2, 1, '#8FA3AF', '#33424D', '#59636E', { mat: 'metal', flat: true }]]);
    for (const [x, z] of [[8, 2], [12, 2], [16, 2], [10, 8], [15, 8]]) { k.begin('metal', 400, 'coil').part('box', [2.4, 2.2, 2.4], x, 0, z, '#8FA3AF'); for (const e of [-0.6, 0.6]) k.part('cylinder', [0.5, 1.6, 0.5], x + e, 2.2, z, '#E08A2E'); }
    for (const [x, z] of [[-2, 30], [28, -4], [-30, 10]]) { k.begin('metal', 900, 'pylon'); for (const a of [-1, 1]) for (const b of [-1, 1]) k.part('box', [0.35, 18, 0.35], x + a * 1.6, 0, z + b * 1.6, '#A3B1BE'); for (const y of [5, 10, 15]) k.part('box', [3.6, 0.3, 3.6], x, y, z, '#A3B1BE'); k.part('box', [11, 0.4, 0.5], x, 17, z, '#A3B1BE').part('box', [8, 0.4, 0.5], x, 14, z, '#A3B1BE'); }
    spots(k, [['chest', -20, 10], ['chest', 13, 12], ['ammo', 4, 14], ['floor', -10, -16], ['floor', -18, -8], ['floor', 2, -4], ['floor', 26, 6]]); k.crate(3, -10); k.cart(4, 22, '#F2B632', 1); k.lamp(5, -14); k.lamp(-4, 14);
  },
  mine(k, p, r) {
    // A mine mouth in a snowy mound, ore carts on rails and a winding tower.
    at(k, p, 0, 0);
    for (const [x, z, w, h, d] of [[-9, -20, 11, 9, 12], [9, -20, 11, 10, 12], [0, -25, 14, 12, 9], [-18, -17, 9, 6, 9], [18, -17, 9, 6, 9]]) k.begin('stone', 9999, 'rock').part('rock', [w * 1.25, h * 1.3, d * 1.25], x, -1.4, z, '#8E949B', { yaw: x }).part('blob', [w * 0.9, h * 0.34, d * 0.9], x, h * 0.78, z, '#F4F9FF', LOOSE);
    k.begin('wood', 900, 'frame').part('box', [0.8, 4.4, 0.8], -2.6, 0, -13, '#7A5634').part('box', [0.8, 4.4, 0.8], 2.6, 0, -13, '#7A5634').part('box', [7, 0.9, 0.9], 0, 4.3, -13, '#7A5634').part('box', [0.7, 4, 0.7], -2.4, 0, -17, '#6E4A2E').part('box', [0.7, 4, 0.7], 2.4, 0, -17, '#6E4A2E').part('box', [6, 0.7, 0.7], 0, 4, -17, '#6E4A2E');
    for (const x of [-0.8, 0.8]) k.begin('metal', 9999, 'rail').part('box', [0.14, 0.16, 40], x, 0.06, 0, '#8E9BA8', LOOSE); for (let i = 0; i < 16; i++) k.part('box', [2.4, 0.1, 0.4], 0, 0, -19 + i * 2.5, '#6E4A2E', LOOSE);
    for (const [z, c] of [[-7, '#F2C14E'], [2, '#6FB7D6'], [12, '#E2574C']]) k.begin('metal', 260, 'ore').part('box', [2, 1.2, 2.8], 0, 0.5, z, '#59636E').part('rock', [1.8, 1.2, 2.4], 0, 1.3, z, c, LOOSE).part('box', [2.2, 0.5, 0.5], 0, 0.1, z - 0.8, '#22282E', LOOSE).part('box', [2.2, 0.5, 0.5], 0, 0.1, z + 0.8, '#22282E', LOOSE);
    k.begin('wood', 900, 'tower'); for (const a of [-1, 1]) for (const b of [-1, 1]) k.part('box', [0.5, 13, 0.5], 14 + a * 2, 0, 2 + b * 2, '#7A5634'); for (const y of [4, 8, 12.6]) k.part('box', [5, 0.4, 5], 14, y, 2, '#8A5B3A'); k.part('cylinder', [3.4, 0.4, 3.4], 14, 12.2, 2, '#C8553D', { pitch: Math.PI / 2 });
    houses(k, p, r, [[-17, 2, 1, 3, 2, 1, '#A8693E', '#F4F8FB', '#8E3B2E'], [-15, 19, 0, 3, 3, 2, '#8C5A38', '#F4F8FB', '#4E5B66'], [18, 19, 2, 3, 2, 1, '#B97B4A', '#F4F8FB', '#4E5B66']]);
    k.drift(8, 24, 6); k.drift(-26, -6, 6); k.snowman(6, 16); spots(k, [['chest', 0, -19], ['chest', 14, 2], ['ammo', -5, -8], ['floor', 5, -8], ['floor', 4, 8], ['floor', -5, 10], ['floor', 24, 6]]); k.crate(5, -4); k.crate(6.4, -4); k.lamp(-6, 0); k.lamp(5, 13);
  },
  oasis(k, p, r) {
    // Green water in the dunes, palms and striped tents.
    at(k, p, 0, 0); k.begin('stone', 9999, 'pond').part('cylinder', [20, 0.3, 20], 0, -0.18, 0, '#D9B77C').part('cylinder', [18, 0.1, 18], 0, 0.08, 0, '#3FC6C0', LOOSE);
    for (const [x, z, h] of [[-11, 4, 7], [-9, -8, 6], [10, 7, 7.4], [11, -6, 6.4], [2, 12, 6.8], [-3, -12, 7.2], [22, 20, 7], [-24, 18, 6.4]]) k.palm(x, z, h);
    for (const [x, z, c, q] of [[-20, -14, '#E2574C', 0.5], [20, -16, '#3D8BD4', -0.6], [-22, 8, '#F2C14E', 1.6], [18, 14, '#9A4FD8', -2.2]]) { k.begin('wood', 260, 'tent').part('cylinder', [6.6, 0.24, 6.6], x, 0, z, '#C8553D').part('spire', [8, 3, 8], x, 3, z, c); for (let i = 0; i < 6; i++) { const a = q + (i / 6) * 6.283; k.part('box', [0.18, 3.1, 0.18], x + Math.sin(a) * 3.3, 0, z + Math.cos(a) * 3.3, '#6E4A2E'); if (i > 1) k.part('box', [3.1, 2.4, 0.1], x + Math.sin(a + 0.52) * 2.9, 0.3, z + Math.cos(a + 0.52) * 2.9, i % 2 ? c : '#FFF1DC', { yaw: a + 0.52 }); } k.spot('chest', x, 0.24, z, q); k.spot('floor', x + 1.4, 0.24, z + 1); }
    houses(k, p, r, [[2, -26, 0, 4, 2, 2, '#E8C890', '#8C6A4A', '#D9A66C', { mat: 'stone', flat: true }], [2, 26, 2, 3, 2, 1, '#E0B77A', '#8C6A4A', '#D9A66C', { mat: 'stone', flat: true }]]);
    k.stall(-12, 16, '#E08A2E'); k.crate(14, 0); k.crate(-14, -2); spots(k, [['ammo', 13, 2], ['floor', -13, 0], ['floor', 6, 14], ['floor', 0, -15], ['floor', 26, 0]]);
  },
  huts(k, p, r) {
    // Palm Shacks: bright beach huts on a boardwalk, a bar and surfboards.
    at(k, p, 0, 0); k.begin('wood', 9999, 'floor').part('box', [44, 0.3, 4], 0, -0.14, 0, '#C89158');
    houses(k, p, r, [[-17, -10, 0, 2, 2, 1, '#F2C14E', '#FFF6E5', '#C9A84E'], [-6, -11, 0, 2, 2, 1, '#FF8FA3', '#FFF6E5', '#C9A84E'], [6, -10, 0, 2, 2, 1, '#6FD0D6', '#FFF6E5', '#C9A84E'], [17, -11, 0, 2, 3, 2, '#B7E07A', '#FFF6E5', '#C9A84E'], [-12, 14, 2, 4, 3, 1, '#E8A05A', '#FFF6E5', '#C9A84E']]);
    k.begin('wood', 300, 'bar').part('box', [8, 1.1, 1.2], 12, 0, 8, '#A8693E').part('box', [1.2, 1.1, 4], 16, 0, 10, '#A8693E').part('box', [10, 0.3, 7], 12.6, 3.2, 10, '#C9A84E'); for (const [x, z] of [[8.2, 7], [17, 7], [8.2, 13], [17, 13]]) k.part('box', [0.25, 3.2, 0.25], x, 0, z, '#6E4A2E');
    for (const [x, z, c] of [[-2, 5, '#E2574C'], [0, 5, '#3D8BD4'], [2, 5, '#F2C14E']]) k.begin('wood', 40, 'board').part('box', [0.7, 2.7, 0.14], x, 0, z, c, { pitch: 0.18 }).part('box', [0.16, 2.72, 0.16], x, 0, z, '#FFF6E5', { ...LOOSE, pitch: 0.18 });
    for (const [x, z, h] of [[-25, 5, 6.6], [24, 3, 7.2], [2, 20, 6.4], [22, 22, 7], [-26, -14, 6.8], [-24, 24, 6]]) k.palm(x, z, h); k.boat(4, 27, 0.4, '#3D8BD4'); k.boat(-6, 28, 2.7, '#E2574C'); k.umbrella(-22, 14, '#E2574C'); k.umbrella(24, 14, '#3D8BD4'); k.umbrella(6, 18, '#F2C14E');
    spots(k, [['chest', 13, 11], ['chest', -23, -4], ['ammo', 0, -4], ['floor', -10, 4], ['floor', 8, 3], ['floor', 24, -4], ['floor', -2, 12]]);
  },
  cove(k, p, r) {
    // Smugglers' cove: wooden piers, net sheds and a beached patrol boat.
    houses(k, p, r, [[-18, -14, 0, 3, 3, 2, '#5F7F8C', '#F4EFE0', '#33424D'], [4, -18, 0, 3, 2, 1, '#8C6A4A', '#F4EFE0', '#59636E'], [20, -10, 3, 3, 3, 2, '#7A5634', '#F4EFE0', '#4E5B66'], [-20, 12, 1, 2, 2, 1, '#C8735A', '#F4EFE0', '#59636E']]);
    for (const x of [-6, 6]) { k.begin('wood', 9999, 'floor').part('box', [3, 0.3, 22], x, 0.5, 14, '#B98A55'); for (let i = 0; i < 4; i++) for (const e of [-1.3, 1.3]) k.part('box', [0.4, 3, 0.4], x + e, -1.6, 5 + i * 6, '#7A5634'); k.begin('wood', 300, 'ramp').part('box', [3, 0.2, 3], x, 0.24, 1.8, '#B98A55', { pitch: -0.2 }); }
    k.begin('metal', 1600, 'ship').part('box', [6, 3.4, 16], 17, -0.4, 14, '#59636E').part('box', [6.2, 0.5, 16.2], 17, 2.6, 14, '#E2574C').part('box', [4, 2.6, 5], 17, 3.1, 12, '#D5DEE6').part('box', [4.1, 0.9, 5.1], 17, 4.2, 12, '#33424D', LOOSE).part('cylinder', [1.2, 2, 1.2], 17, 5.7, 11, '#E2574C').part('box', [2.4, 2.4, 3], 17, -0.4, 23, '#59636E', { yaw: 0.785 }); k.begin('metal', 300, 'ramp').part('box', [2, 0.2, 8.6], 12.6, 1.3, 13, '#8E9BA8', { pitch: -0.36 });
    for (const [x, z] of [[-6, 24], [6, 22]]) k.boat(x + 4, z, 0, '#4F9DA6'); for (const [x, z] of [[-12, 0], [-13.4, 0.4], [-12.6, -1.6], [10, -3]]) k.barrel(x, z); k.crate(0, 2); k.crate(1.4, 2); k.crate(0.7, 2, 1.1, 1.3);
    spots(k, [['chest', 17, 18, 3.1], ['chest', -6, 22, 0.8], ['ammo', 6, 14, 0.8], ['floor', 0, -4], ['floor', -12, 4], ['floor', 10, -8], ['floor', -28, 0]]); k.lamp(-2, -6); k.lamp(11, 3);
  },
  petal(k, p, r) {
    // Petal Village: tea houses, a bridge over a stream bed and rows of blossom.
    houses(k, p, r, [[-19, -15, 0, 3, 3, 2, '#FFF3E0', '#8C3B4A', '#3B4A6B'], [2, -20, 0, 3, 2, 1, '#FBE3E8', '#8C3B4A', '#3B4A6B'], [21, -14, 3, 3, 3, 1, '#FFF3E0', '#8C3B4A', '#3B4A6B'], [-20, 16, 1, 3, 2, 1, '#FBE3E8', '#8C3B4A', '#3B4A6B'], [18, 17, 2, 4, 3, 2, '#FFF3E0', '#8C3B4A', '#3B4A6B']]);
    k.begin('stone', 9999, 'pond').part('box', [6, 0.2, 40], 0, -0.12, 4, '#A79E8A').part('box', [4.8, 0.08, 39], 0, 0.06, 4, '#6FC6E0', LOOSE); for (const z of [-6, 12]) k.begin('wood', 400, 'bridge').part('box', [4, 0.24, 3], -2.4, 0.5, z, '#C8412F', { yaw: 0 }).part('box', [4, 0.24, 3], 2.4, 0.5, z, '#C8412F').part('box', [8.6, 0.8, 0.2], 0, 0.7, z - 1.5, '#C8412F').part('box', [8.6, 0.8, 0.2], 0, 0.7, z + 1.5, '#C8412F');
    for (const [x, z] of [[-8, 4], [8, 4], [-8, -7], [8, -7], [-9, 22], [9, 25], [-28, 0], [29, 2]]) k.tree('oak', p.x + x, p.y, p.z + z, 0.9, ['#F59AB8', '#FFB6CC', '#FFD3E0']); at(k, p, 0, 0);
    for (const [x, z] of [[-5, 0], [5, 0], [-5, 17], [5, 17]]) k.lantern(x, z); k.umbrella(12, 2, '#E2574C'); k.umbrella(-13, 3, '#FF9CB8');
    spots(k, [['chest', 0, 3, 0.1], ['chest', 28, -6], ['ammo', -11, 9], ['floor', 11, 8], ['floor', -12, -3], ['floor', 7, 12], ['floor', 12, -4]]);
  },
  ski(k, p, r) {
    // Slalom Slopes: a jump ramp, flags, a hire shop and piles of snow.
    at(k, p, 0, 0); k.begin('metal', 2400, 'jump').part('box', [6, 0.5, 26], 14, 5.4, -4, '#F4F9FF', { pitch: 0.42 }); for (const [z, h] of [[-13, 9.2], [-6, 6], [1, 2.8]]) for (const e of [-2.6, 2.6]) k.part('box', [0.5, h, 0.5], 14 + e, 0, z, '#3D8BD4'); k.part('box', [7, 0.4, 4], 14, 10.9, -17.6, '#D5DEE6'); for (const e of [-3, 3]) k.part('box', [0.2, 1.1, 26], 14 + e, 5.7, -4, '#3D8BD4', { pitch: 0.42 }); k.spot('chest', 14, 11.3, -18, 0);
    houses(k, p, r, [[-17, -14, 0, 4, 3, 2, '#7A5634', '#F4F8FB', '#8E3B2E'], [-19, 13, 1, 3, 3, 1, '#A8693E', '#F4F8FB', '#4E5B66'], [16, 22, 2, 2, 2, 1, '#3D8BD4', '#F4F8FB', '#E2574C']]);
    for (let i = 0; i < 9; i++) k.begin('wood', 30, 'flag').part('box', [0.1, 2, 0.1], (i % 2 ? 4 : -4), 0, -18 + i * 5, '#33424D', LOOSE).part('box', [1.1, 0.8, 0.08], (i % 2 ? 4.5 : -3.5), 1.2, -18 + i * 5, i % 2 ? '#E2574C' : '#3D8BD4', LOOSE);
    for (let i = 0; i < 5; i++) k.begin('wood', 30, 'skis').part('box', [0.24, 2.3, 0.1], -9.5 + i * 0.7, 0, -6.8, ['#E2574C', '#F2C14E', '#3D8BD4', '#5BB07A', '#C39BD3'][i], { pitch: -0.12 });
    k.snowman(-6, 6); k.snowman(8, 14); k.drift(-28, 0, 8); k.drift(26, 6, 7); k.drift(0, 27, 8); k.drift(24, -22, 6); k.drift(5, -26, 6);
    spots(k, [['chest', 22, 4], ['ammo', -8, 0], ['floor', 0, -8], ['floor', 0, 10], ['floor', 9, 4], ['floor', -8, 20], ['floor', 22, -12]]); k.lamp(-7, -3); k.lamp(7, 20);
  },
  school(k, p, r) {
    // Inkwell Academy: a brick main hall with a clock, a gym and a ball court.
    houses(k, p, r, [[0, -16, 0, 7, 4, 3, '#B5563E', '#F4EFE0', '#3F4F5C', { mat: 'stone', loot: 1.1 }], [-23, 8, 1, 4, 3, 1, '#C8735A', '#F4EFE0', '#3F4F5C', { mat: 'stone', flat: true }]]);
    k.begin('stone', 900, 'tower').part('box', [5, 15, 3], 0, 0, -6.4, '#C8735A').part('spire', [6.4, 5, 6.4], 0, 15, -6.4, '#3F4F5C').part('cylinder', [3, 0.3, 3], 0, 9.8, -4.8, '#FFF6E5', { ...LOOSE, pitch: Math.PI / 2 }).part('box', [0.2, 1.2, 0.2], 0, 11.4, -4.6, '#22282E', LOOSE).part('box', [0.9, 0.2, 0.2], 0.4, 11.3, -4.6, '#22282E', LOOSE);
    k.begin('stone', 9999, 'floor').part('box', [22, 0.24, 14], 13, -0.12, 14, '#C8735A').part('box', [21, 0.05, 0.2], 13, 0.12, 14, '#FFFFFF', LOOSE); for (const s of [-1, 1]) k.begin('metal', 260, 'hoop').part('box', [0.3, 3.6, 0.3], 13 + s * 10.4, 0, 14, '#33424D').part('box', [0.2, 1.4, 2.2], 13 + s * 10, 3, 14, '#FFFFFF').part('cylinder', [0.9, 0.1, 0.9], 13 + s * 9.3, 3.2, 14, '#E08A2E', LOOSE);
    k.begin('wood', 9999, 'bus').part('box', [2.9, 2.6, 9], -8, 0.5, 14, '#F2B632').part('box', [3, 0.8, 8], -8, 2, 13.6, '#33424D', LOOSE).part('box', [2.7, 1.4, 1.8], -8, 0.5, 19.2, '#F2B632'); for (const [x, z] of [[-9.4, 11], [-6.6, 11], [-9.4, 18], [-6.6, 18]]) k.part('cylinder', [1.1, 0.4, 1.1], x, 0.3, z, '#22282E', { ...LOOSE, pitch: Math.PI / 2, yaw: Math.PI / 2 });
    k.fence(-6, 27, 8, true, '#8E9BA8'); spots(k, [['chest', 13, 18], ['chest', -14, 24], ['ammo', 5, 4], ['floor', 8, 11], ['floor', 18, 12], ['floor', -2, 8], ['floor', 20, 25], ['floor', -28, 26]]); k.lamp(-12, 4); k.lamp(8, 2); k.crate(27, -6); k.cart(26, 4, '#6FB7D6', 0.2);
  },
  pyramid(k, p, r) {
    // The Sandglass: a great pyramid with a crown of gold, obelisks and half-buried heads.
    at(k, p, 0, 0); steps(k, 6, 38, 2, '#E3C48A', '#CFA868'); k.begin('stone', 2000, 'crown').part('spire', [5, 4, 5], 0, 11.7, -1.6, '#FFC93C'); k.spot('chest', 0, 11.75, 2.2, 0);
    for (const [x, z] of [[-25, -25], [25, -25], [-25, 25], [25, 25]]) { k.begin('stone', 900, 'pillar').part('box', [3, 0.8, 3], x, -0.1, z, '#CFA868').part('box', [1.7, 9, 1.7], x, 0.7, z, '#E3C48A').part('spire', [2.2, 1.8, 2.2], x, 9.7, z, '#FFC93C'); k.spot(x === z ? 'chest' : 'ammo', x + 2.6, 0, z, 0); }
    for (const [x, z, q] of [[-28, 0, 1.57], [28, 2, -1.57]]) k.begin('stone', 1600, 'head').part('box', [4, 5, 4], x, -0.8, z, '#D9B77C', { yaw: q }).part('box', [5.4, 3.6, 2.6], x - Math.sin(q) * 0.9, 1, z, '#C8553D', { yaw: q }).part('box', [2.6, 0.5, 0.4], x + Math.sin(q) * 2.1, 2.4, z, '#22282E', { ...LOOSE, yaw: q }).part('box', [0.9, 1.4, 0.8], x + Math.sin(q) * 2.2, 1, z, '#D9B77C', { yaw: q });
    houses(k, p, r, [[-12, 28, 2, 3, 2, 1, '#E0B77A', '#8C6A4A', '#D9A66C', { mat: 'stone', flat: true }], [14, -28, 0, 2, 2, 1, '#E0B77A', '#8C6A4A', '#D9A66C', { mat: 'stone', flat: true }]]);
    at(k, p, 0, 0); spots(k, [['floor', 22, 10], ['floor', -22, -8], ['floor', 8, 25], ['floor', -8, -25], ['floor', 20, -14]]); k.crate(-20, 27); k.palm(18, 30, 6);
  },
  turbine(k, p, r) {
    // Turbine Point: giant white windmills, a control block and cable drums.
    at(k, p, 0, 0);
    for (const [x, z, h, t] of [[-20, 10, 24, 0.3], [16, 18, 28, 1.1], [4, -22, 26, 2]]) { k.begin('metal', 3000, 'mill').part('trunk', [2.8, h, 2.8], x, -0.3, z, '#F7F9FB').part('box', [2, 2, 4.4], x, h - 0.4, z + 0.6, '#E6EDF2').part('spire', [1.9, 2, 1.9], x, h - 0.4, z + 3.6, '#E2574C', { ...LOOSE, pitch: 1.57 }); for (let i = 0; i < 3; i++) { const a = t + (i / 3) * 6.283; for (let n = 0; n < 5; n++) k.part('box', [1.7 - n * 0.26, 1.7 - n * 0.26, 0.3], x + Math.sin(a) * (1.8 + n * 1.7), h + 0.1 + Math.cos(a) * (1.8 + n * 1.7), z + 3.2, n === 4 ? '#E2574C' : '#F7F9FB', LOOSE); } }
    houses(k, p, r, [[-14, -14, 0, 4, 3, 2, '#E6EDF2', '#3D8BD4', '#59636E', { mat: 'metal', flat: true }], [22, -10, 3, 3, 2, 1, '#6FB7D6', '#F4F1E6', '#59636E', { mat: 'metal', flat: true }], [-2, 22, 2, 2, 3, 1, '#E6EDF2', '#3D8BD4', '#59636E', { mat: 'metal', flat: true }]]);
    for (const [x, z] of [[-4, 0], [6, 4], [-8, 6]]) k.begin('wood', 160, 'drum').part('cylinder', [2.6, 0.24, 2.6], x, 0, z, '#A8693E').part('cylinder', [1.5, 1.2, 1.5], x, 0.24, z, '#33424D').part('cylinder', [2.6, 0.24, 2.6], x, 1.44, z, '#A8693E');
    k.container(14, 2, '#3D8BD4'); spots(k, [['chest', 14, 2, 2.65], ['chest', 26, 20], ['ammo', 2, -4], ['floor', -10, 14], ['floor', 8, 12], ['floor', -24, -4], ['floor', 12, -16]]); k.cart(4, 10, '#F4F1E6', 0.8); k.lamp(-2, -8); k.lamp(10, 24);
  },
  resort(k, p, r) {
    // Coral Resort: a five-storey hotel, a pool with slides, and parasols.
    houses(k, p, r, [[0, -17, 0, 6, 3, 5, '#FFD9C7', '#2FA6A0', '#F4F1E6', { mat: 'stone', flat: true, loot: 0.9 }], [-23, 6, 1, 3, 2, 1, '#8FD3D0', '#FFF6E5', '#E8806A'], [23, 6, 3, 3, 2, 1, '#8FD3D0', '#FFF6E5', '#E8806A']]);
    k.begin('metal', 500, 'sign').part('box', [12, 2.4, 0.5], 0, 17, -11, '#FF7F6A').part('box', [10, 0.5, 0.7], 0, 17.9, -11, '#FFF3C4', LOOSE);
    k.begin('stone', 9999, 'pool').part('box', [22, 0.5, 11], 0, -0.28, 10, '#F4F1E6').part('box', [20, 0.1, 9], 0, 0.18, 10, '#48C7E8', LOOSE);
    k.begin('metal', 400, 'slide').part('box', [0.4, 5, 0.4], 12.4, 0, 14, '#F2C14E').part('box', [0.4, 5, 0.4], 14.6, 0, 14, '#F2C14E').part('box', [3, 0.3, 3], 13.5, 5, 14, '#F2C14E').part('box', [1.9, 0.3, 8.4], 13.5, 2.2, 8.8, '#FF7F6A', { pitch: -0.62 });
    for (const [x, z, c] of [[-13, 4, '#E2574C'], [-14, 12, '#F2C14E'], [-4, 18.5, '#3D8BD4'], [6, 18.5, '#E2574C']]) k.umbrella(x, z, c); for (const [x, z, h] of [[-15, 20, 7], [16, 22, 7.4], [-10, -4, 6.4], [10, -4, 6.8], [28, -14, 7], [-28, -14, 7]]) k.palm(x, z, h);
    spots(k, [['chest', 13.5, 14, 5.3], ['chest', 0, 10, 0.3], ['ammo', -8, 0], ['floor', 8, 1], ['floor', -10, 9], ['floor', 0, 24], ['floor', 20, 18]]); k.cart(-24, 22, '#E2574C', 0.9); k.lamp(-7, -7); k.lamp(7, -7);
  },
  bones(k, p, r) {
    // The Boneyard: old airliners left to the sand, in pieces.
    at(k, p, 0, 0);
    for (const [x, z, c, q] of [[-12, -12, '#E2574C', 0], [14, 6, '#3D8BD4', 1], [-10, 18, '#F2C14E', 0]]) {
      const P = (shape, s, a, y, b, color, o) => (q ? k.part(shape, shape === 'box' ? [s[2], s[1], s[0]] : s, x + b, y, z + a, color, { ...o, yaw: Math.PI / 2 * (shape === 'cylinder' ? 1 : 0) }) : k.part(shape, s, x + a, y, z + b, color, o));
      k.begin('metal', 1400, 'jet'); for (const s of [-1, 1]) P('box', [0.4, 3.2, 16], s * 1.9, 0.4, 0, '#E9EDF1'); P('box', [4.2, 0.4, 16], 0, 0.2, 0, '#A3B1BE'); P('box', [4.2, 0.4, 16], 0, 3.6, 0, '#F4F7FA'); P('box', [0.44, 0.6, 15.6], 1.96, 2, 0, c, LOOSE); P('box', [0.44, 0.6, 15.6], -1.96, 2, 0, c, LOOSE);
      k.begin('metal', 700, 'jet'); P('box', [9, 0.34, 3.4], 6.4, 1, 0.6, '#D5DEE6'); if (z !== 18) P('box', [9, 0.34, 3.4], -6.4, 1, -0.4, '#D5DEE6'); P('box', [0.4, 4.4, 3], 0, 3.9, -6.6, c); P('box', [7, 0.3, 2], 0, 4, -6.8, '#D5DEE6');
      k.spot('chest', x, 0.6, z, 0); k.spot('floor', x + (q ? 4 : 0), 0.6, z + (q ? 0 : 4));
    }
    houses(k, p, r, [[20, -20, 3, 4, 3, 1, '#C9A36A', '#6E4A2E', '#8E9BA8', { mat: 'metal', flat: true }], [22, 24, 2, 2, 2, 1, '#D9B77C', '#6E4A2E', '#8A5F3C']]);
    for (const [x, z] of [[2, -4], [0, 8], [-24, 4]]) k.begin('metal', 260, 'engine').part('cylinder', [2.2, 3, 2.2], x, -0.4, z, '#8E9BA8', { pitch: Math.PI / 2, yaw: x }).part('cylinder', [1.5, 3.1, 1.5], x, -0.05, z, '#22282E', { ...LOOSE, pitch: Math.PI / 2, yaw: x });
    k.tyres(4, 20); k.tyres(-22, -8); k.crate(8, -14); spots(k, [['ammo', 4, 0], ['floor', -2, -20], ['floor', 26, 2], ['floor', -20, 12], ['floor', 4, 14]]); k.container(-26, -20, '#C8553D', 0, true);
  },
  suburb(k, p, r) {
    // Pepper Park: family homes round a playground and a little stage.
    const spotsAt = [[-24, -14, 1], [-23, 12, 1], [-6, -24, 0], [12, -24, 0], [25, -6, 3], [22, 16, 3], [2, 25, 2]];
    houses(k, p, r, spotsAt.map(([x, z, q], i) => [x, z, q, i % 2 ? 3 : 2, 3, 1 + (i % 2), ...PAINT[(i * 5 + 1) % 6], {}]));
    k.begin('metal', 200, 'slide').part('box', [0.3, 3, 0.3], -5, 0, -4, '#E2574C').part('box', [0.3, 3, 0.3], -3, 0, -4, '#E2574C').part('box', [2.6, 0.24, 2.6], -4, 3, -4, '#F2C14E').part('box', [1.4, 0.2, 6], -4, 1.3, 0, '#3D8BD4', { pitch: 0.55 }).part('spire', [3, 1.6, 3], -4, 5.2, -4, '#E2574C').part('box', [0.2, 2.2, 0.2], -5.1, 3.1, -5, '#F2C14E').part('box', [0.2, 2.2, 0.2], -2.9, 3.1, -5, '#F2C14E');
    k.begin('metal', 120, 'swing').part('box', [0.2, 3, 0.2], 3, 0, -6, '#3D8BD4').part('box', [0.2, 3, 0.2], 9, 0, -6, '#3D8BD4').part('box', [6.4, 0.24, 0.24], 6, 3, -6, '#3D8BD4'); for (const x of [4.6, 7.4]) k.part('box', [1, 0.12, 0.5], x, 0.7, -6, '#F2C14E', LOOSE).part('box', [0.06, 2.3, 0.06], x - 0.4, 0.8, -6, '#22282E', LOOSE).part('box', [0.06, 2.3, 0.06], x + 0.4, 0.8, -6, '#22282E', LOOSE);
    k.begin('wood', 9999, 'stage').part('box', [10, 0.9, 6], 7, -0.1, 7, '#A8693E').part('box', [10, 4.4, 0.4], 7, 0.8, 9.8, '#7A5BD0').part('box', [10.6, 0.4, 6.4], 7, 5, 7, '#F4F1E6'); for (const x of [2.2, 11.8]) k.part('box', [0.3, 4.2, 0.3], x, 0.8, 4.2, '#F4F1E6');
    for (const [x, z] of [[-12, 4], [-12, -6], [14, -2], [-3, 14], [14, 26]]) k.tree('oak', p.x + x, p.y, p.z + z, 0.95, ['#4FA83D', '#63BC4A', '#7CCB58']); at(k, p, 0, 0);
    spots(k, [['chest', 7, 7, 0.82], ['chest', -4, -9], ['ammo', 0, 6], ['floor', 0, 0], ['floor', 13, 4], ['floor', -14, 0], ['floor', 4, -12]]); k.cart(-14, 22, '#6FB7D6', 0.4); k.cart(16, -16, '#F4F1E6', 1.4); k.fence(-17, 18, 3, true); k.lamp(-8, 8); k.lamp(12, -10); k.umbrella(-7, 5, '#F2C14E');
  },
};

/** Small finds for the ground between the places, so a walk always leads past something. */
export const finds = [
  (k) => { k.well(0, 0); k.spot('floor', 2.6, 0, 0); k.crate(-2.4, 1); },
  (k, r) => { for (const [x, z, w, d, h] of [[-3, 0, 0.6, 6, 2.6], [0, 3, 6, 0.6, 3.4], [3, 0.8, 0.6, 3.4, 1.7], [-1.6, -3, 2.6, 0.6, 1.2]]) k.begin('stone', 300, 'ruin').part('box', [w, h, d], x, -0.2, z, r() < 0.5 ? '#B9B2A4' : '#A79E8A'); k.spot('chest', 0, 0, 0, 0); k.spot('floor', 1.6, 0, -1.4); },
  (k) => { k.begin('wood', 420, 'tower'); for (const a of [-1, 1]) for (const b of [-1, 1]) k.part('box', [0.4, 6, 0.4], a * 1.6, -0.2, b * 1.6, '#7A5634'); k.part('box', [4.4, 0.3, 4.4], 0, 4.4, 0, '#B98A55').part('spire', [5.8, 1.8, 5.8], 0, 7.2, 0, '#C8553D'); for (const a of [-1, 1]) for (const b of [-1, 1]) k.part('box', [0.24, 2.6, 0.24], a * 1.9, 4.7, b * 1.9, '#7A5634'); for (const s of [-1, 1]) k.part('box', [0.16, 0.8, 4.2], s * 2.1, 4.7, 0, '#8A5B3A'); k.begin('wood', 260, 'ramp').part('box', [1.6, 0.2, 7.6], 0, 2, -5, '#B98A55', { pitch: -0.64 }); k.spot('chest', 0, 4.75, 0.8, 0); k.spot('ammo', 2.8, 0, 2); },
  (k) => { k.hay(0, 0); k.hay(2.2, 0.6); k.hay(1, 0.3, 1.3); k.spot('floor', -2, 0, 1); k.scarecrow(-4, -2); },
  (k) => { k.begin('wood', 70, 'tent').part('wedge', [3.6, 2.2, 4], 0, 0, 0, '#E8502F'); k.fire(4, 1); k.spot('chest', 0, 0, -3, 3.14); k.spot('floor', 3, 0, -2.4); k.stump(6, 1); k.stump(4, 3.4); },
  (k, r) => { for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; k.begin('stone', 700, 'monolith').part('box', [1.5, 3 + r() * 1.6, 0.9], Math.sin(a) * 6, -0.4, Math.cos(a) * 6, i % 2 ? '#A9B0A2' : '#949C8C', { yaw: a + (r() - 0.5) * 0.3 }); } k.spot('chest', 0, 0, 0, 0); k.spot('ammo', 2, 0, 1); },
  (k, r) => { k.cart(0, 0, ['#E2574C', '#3D8BD4', '#F2C14E', '#5BB07A', '#C39BD3', '#F4F1E6'][Math.floor(r() * 6)], r() * 6); k.crate(3, 1); k.spot('floor', -2.6, 0, 1); k.barrel(3.4, -1); k.spot('ammo', 2.4, 0, -2.4); },
  (k) => { k.begin('wood', 200, 'table').part('box', [2.6, 0.16, 1.2], 0, 0.8, 0, '#C89158').part('box', [2.6, 0.12, 0.4], 0, 0.42, 1.1, '#C89158').part('box', [2.6, 0.12, 0.4], 0, 0.42, -1.1, '#C89158').part('box', [0.2, 0.8, 2.2], -1, 0, 0, '#8A5B3A').part('box', [0.2, 0.8, 2.2], 1, 0, 0, '#8A5B3A'); k.umbrella(3.4, 1.4, '#3D8BD4'); k.spot('floor', 0, 0.98, 0); k.spot('floor', 2, 0, -2); },
  (k) => { k.begin('wood', 260, 'log'); for (let row = 0; row < 2; row++) for (let i = 0; i < 3 - row; i++) k.part('cylinder', [0.9, 4.6, 0.9], (i - (2 - row) / 2) * 0.92, -1.85 + row * 0.8, 0, i % 2 ? '#84583A' : '#9A6A40', { pitch: Math.PI / 2 }); k.stump(3, 1); k.stump(3.6, -1.6); k.spot('chest', -3, 0, 0, 1.57); },
  (k) => { k.house({ w: 2, d: 2, floors: 1, wall: '#A8693E', trim: '#5E3B24', roof: '#59636E', random: () => 0.35, loot: 1.6 }); k.barrel(5.2, 1); k.crate(5.3, -1); },
];
