// What stands in each named place. Coordinates are metres from the middle of the place.
import { createRandom } from '../../sim/random.js';
import { HOMES, PLACES } from './terrain.js';

const PAINT = [['#F2C14E', '#8C4A2F', '#B5432E'], ['#6FB7D6', '#F4EFE0', '#2F5D8C'], ['#E8806A', '#FFF1DC', '#7B2F3E'], ['#8CC084', '#F4EFE0', '#3E6B4A'], ['#EFE3C8', '#8C6A4A', '#C8553D'], ['#C39BD3', '#F7F0FA', '#5B3A78']];
const BRICK = [['#C8735A', '#EBDCC3', '#59636E'], ['#B9A98C', '#F1E7D2', '#4E5B66'], ['#8FA3AF', '#E6EDF0', '#3F4F5C'], ['#D9A66C', '#F6EAD4', '#6A4B3A']];

const at = (k, p, x, z, q = 0) => k.at(p.x + x, p.y, p.z + z, q);

const build = {
  clockwork(k, p, r) {
    // The clock tower in the middle, city blocks around it.
    at(k, p, 0, 0); k.house({ w: 3, d: 3, floors: 4, mat: 'stone', wall: '#D8B98A', trim: '#7C5A3C', roof: '#7C5A3C', flat: true, random: r, loot: 1.3 });
    k.begin('stone', 1200, 'tower').part('box', [7, 7, 7], 0, 13.6, 0, '#D8B98A').part('box', [7.8, 0.6, 7.8], 0, 20.2, 0, '#7C5A3C').part('spire', [9, 6, 9], 0, 20.8, 0, '#2E8C86');
    for (const [x, z, yaw] of [[0, 3.55, 0], [0, -3.55, 0], [3.55, 0, 1], [-3.55, 0, 1]]) k.part('box', yaw ? [0.1, 4.6, 4.6] : [4.6, 4.6, 0.1], x, 14.8, z, '#FFF6DD', { solid: false }).part('box', yaw ? [0.16, 1.9, 0.3] : [0.3, 1.9, 0.16], x, 17, z, '#22282E', { solid: false }).part('box', yaw ? [0.16, 0.3, 1.4] : [1.4, 0.3, 0.16], yaw ? x : 0.6, 17, yaw ? 0.6 : z, '#22282E', { solid: false });
    [[-34, -26, 3, 4, 3], [-34, 6, 3, 3, 4], [-32, 34, 4, 3, 2], [0, -34, 4, 3, 3], [30, -30, 3, 3, 4], [34, 2, 3, 4, 3], [30, 34, 4, 3, 3], [-2, 36, 3, 3, 2]].forEach(([x, z, w, d, f], i) => {
      const [wall, trim, roof] = BRICK[i % 4]; at(k, p, x, z, i % 4); k.house({ w, d, floors: f, mat: 'stone', wall, trim, roof, flat: true, random: r });
    });
    at(k, p, 0, 0); for (const [x, z] of [[-14, -14], [14, -14], [-14, 14], [14, 14], [-16, 30], [16, -30]]) k.lamp(x, z);
    k.cart(-16, -6, '#E2574C', 0.1); k.cart(17, 10, '#3D8BD4', 0); k.cart(5, 19, '#F2C14E', 1.5); k.cart(12, -19, '#5BB07A', 1.6);
    k.crate(-13, 9); k.crate(-13, 10.4); k.crate(-13, 9.6, 1.1, 1.3); k.spot('chest', 0, 13.35, 4.6, 0);
  },
  gutter(k, p, r) {
    [[-26, -20, 3, 2, 2], [-6, -26, 3, 2, 1], [16, -24, 2, 3, 2], [28, -2, 2, 3, 1], [24, 20, 3, 2, 2], [0, 28, 3, 2, 2], [-24, 20, 2, 3, 1], [-30, 0, 2, 2, 2]].forEach(([x, z, w, d, f], i) => { const [wall, trim, roof] = PAINT[i % 6]; at(k, p, x, z, i % 4); k.house({ w, d, floors: f, wall, trim, roof, random: r }); });
    at(k, p, 0, 0);
    // Market stalls with striped awnings.
    [[-10, -6], [-2, -8], [7, -6], [-9, 6], [0, 8], [9, 6]].forEach(([x, z], i) => { const c = ['#E2574C', '#3D8BD4', '#F2C14E'][i % 3]; k.begin('wood', 120, 'stall').part('box', [3.4, 1, 1.2], x, 0, z, '#A8744A').part('box', [3.9, 0.12, 2.4], x, 2.5, z, c, { pitch: 0.18 }).part('box', [0.12, 2.6, 0.12], x - 1.7, 0, z, '#6E4A2E').part('box', [0.12, 2.6, 0.12], x + 1.7, 0, z, '#6E4A2E'); for (const n of [-1, 0, 1]) k.part('box', [0.62, 0.14, 2.42], x + n * 1.3, 2.5, z, '#FFF6E5', { pitch: 0.18, solid: false }); k.spot('floor', x, 1.02, z); });
    k.lamp(-15, 0); k.lamp(15, 0); k.cart(0, 18, '#5BB07A', 1.5); k.spot('chest', 0, 0, 0, 0);
  },
  docks(k, p, r) {
    [[-14, 16, 5, 3], [16, 16, 4, 3]].forEach(([x, z, w, d], i) => { at(k, p, x, z); k.house({ w, d, floors: 1, mat: 'metal', wall: ['#4F9DA6', '#D98E4A'][i], trim: '#33424D', roof: '#C9D3D9', flat: true, random: r, loot: 1.5 }); });
    at(k, p, 0, 0);
    [[-22, -8, '#E2574C'], [-22, -5.2, '#3D8BD4'], [-22, -6.6, '#F2C14E', 2.6], [-12, -10, '#5BB07A', 0, true], [2, -6, '#E8806A'], [2, -9, '#6FB7D6'], [12, -8, '#C39BD3', 0, true], [20, -8, '#F2C14E'], [20, -8, '#E2574C', 2.6], [-4, 2, '#3D8BD4']].forEach((c) => k.container(...c));
    // A crane over the water.
    k.begin('metal', 900, 'crane').part('box', [1, 14, 1], 28, 0, -14, '#F2A93B').part('box', [1, 14, 1], 28, 0, -8, '#F2A93B').part('box', [24, 1.2, 1.4], 38, 14, -11, '#F2A93B').part('box', [3, 2.4, 7], 28, 13.4, -11, '#33424D').part('box', [0.12, 7, 0.12], 46, 7, -11, '#22282E', { solid: false });
    for (let i = 0; i < 7; i++) k.begin('wood', 300, 'pier').part('box', [4, 0.3, 5], 34 + i * 4, -0.9, 4, '#B98A55').part('box', [0.5, 9, 0.5], 34 + i * 4, -9.5, 1.8, '#7A5634').part('box', [0.5, 9, 0.5], 34 + i * 4, -9.5, 6.2, '#7A5634');
    k.spot('chest', 52, -0.6, 4, 1.57); k.spot('floor', 44, -0.6, 4); k.spot('chest', -22, 5.2, -6.6, 0); k.spot('ammo', 7, 0, -7); k.spot('floor', -8, 0, -4); k.spot('floor', 14, 0, 2);
    k.crate(-6, -8); k.crate(8, 6); k.crate(9.5, 6);
  },
  ribs(k, p, r) {
    at(k, p, 0, 0);
    // A half-built ship: keel, ribs and planking.
    for (let i = 0; i < 9; i++) { const z = -16 + i * 4, w = 6.5 - Math.abs(i - 4) * 0.7; for (const s of [-1, 1]) k.begin('wood', 380, 'rib').part('box', [0.7, 7, 0.7], s * w, 0, z, '#A8744A').part('box', [w, 0.6, 0.7], (s * w) / 2, 0.3, z, '#8A5F3C').part('box', [0.9, 0.5, 0.9], s * w, 7, z, '#C89158', { solid: false }); }
    k.begin('wood', 900, 'keel').part('box', [1.2, 0.5, 36], 0, 0, 0, '#7A4F33');
    for (const s of [-1, 1]) k.begin('wood', 600, 'planks').part('box', [0.24, 1.6, 26], s * 5.6, 1, 0, '#C89158').part('box', [0.24, 1.6, 22], s * 6, 3.8, 0, '#B98045');
    [[-28, -14, 3, 4], [-26, 18, 4, 3], [26, 14, 3, 4]].forEach(([x, z, w, d], i) => { at(k, p, x, z, i); k.house({ w, d, floors: 1 + (i === 1), mat: 'metal', wall: ['#D98E4A', '#7E95A3', '#4F9DA6'][i], trim: '#33424D', roof: '#5A6B78', flat: true, random: r, loot: 1.4 }); });
    at(k, p, 0, 0); k.container(26, -14, '#E2574C'); k.container(26, -10, '#F2C14E'); k.container(18, -20, '#3D8BD4', 0, true);
    k.begin('metal', 700, 'gantry').part('box', [0.8, 11, 0.8], -13, 0, 0, '#F2A93B').part('box', [0.8, 11, 0.8], 13, 0, 0, '#F2A93B').part('box', [28, 1, 1.2], 0, 11, 0, '#F2A93B');
    k.spot('chest', 0, 0.55, 4, 0); k.spot('chest', 0, 0.55, -9, 0); k.spot('floor', 3, 0.1, 8); k.spot('floor', -3, 0.1, -4); k.spot('ammo', 14, 0, 6);
  },
  glass(k, p, r) {
    // Long glasshouses with beds inside, and a farmhouse.
    [[-20, 14], [0, 14], [20, 14], [-10, -18]].forEach(([x, z]) => {
      at(k, p, x, z);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.begin('metal', 90, 'glass').part('box', [0.12, 2.6, 4], s * 4, 0, -6 + i * 4, '#BDEBE4').part('box', [0.2, 0.2, 4], s * 4, 2.6, -6 + i * 4, '#F4F7F5', { solid: false }).part('box', [0.24, 2.7, 0.24], s * 4, 0, -8 + i * 4, '#F4F7F5', { solid: false });
      k.begin('metal', 160, 'glass').part('wedge', [8.4, 2, 16.4], 0, 2.7, 0, '#A6DED6');
      for (const s of [-1.9, 1.9]) k.begin('wood', 80, 'bed').part('box', [1.4, 0.5, 13], s, 0, 0, '#8A5F3C').part('box', [1.2, 0.3, 12.6], s, 0.5, 0, '#5FB04A', { solid: false });
      k.spot(r() < 0.6 ? 'chest' : 'ammo', 0, 0, -5, 0); k.spot('floor', 0, 0, 2); k.spot('floor', 0, 0, 6);
    });
    at(k, p, 22, -16, 1); k.house({ w: 3, d: 3, floors: 2, wall: '#EFE3C8', trim: '#8C6A4A', roof: '#C8553D', random: r });
    at(k, p, 0, 0); k.cart(10, -12, '#5BB07A', 0.4); k.fence(-34, -32, 6, true); k.crate(6, -20); k.crate(7.5, -20);
  },
  cliff(k, p, r) {
    at(k, p, 0, 0);
    // The lighthouse: a striped tower with a ramp winding up the outside.
    for (let i = 0; i < 6; i++) k.begin('stone', 2000, 'light').part('cylinder', [9 - i * 0.55, 4, 9 - i * 0.55], 0, i * 4, 0, i % 2 ? '#E2574C' : '#FFF8EC');
    k.begin('metal', 1500, 'light').part('cylinder', [10, 0.5, 10], 0, 24, 0, '#33424D').part('cylinder', [3.6, 3.4, 3.6], 0, 24.5, 0, '#FFE08A').part('spire', [5.4, 2.6, 5.4], 0, 27.9, 0, '#E2574C');
    for (let i = 0; i < 26; i++) { const a = i * 0.42, R = 5.75 - i * 0.012; k.begin('wood', 260, 'step').part('box', [2.5, 0.22, 2.7], Math.sin(a) * R, i * 0.95 + 0.1, Math.cos(a) * R, '#B98A55', { yaw: a }); }
    k.spot('chest', 0, 25 - 0.5, 3.4, 0); k.spot('floor', -3.4, 24.5, 0);
    at(k, p, 15, -8); k.house({ w: 2, d: 3, floors: 1, wall: '#FFF8EC', trim: '#E2574C', roof: '#E2574C', random: r, loot: 1.6 });
    at(k, p, -14, 8, 1); k.house({ w: 2, d: 2, floors: 2, wall: '#FFF8EC', trim: '#33424D', roof: '#2F5D8C', random: r, loot: 1.6 });
  },
  ruins(k, p, r) {
    at(k, p, 0, 0); const S = '#CFC7B4', D = '#A79E8A';
    // A roofless library: columns, broken walls and tall shelves.
    k.begin('stone', 9999, 'floor').part('box', [40, 0.6, 28], 0, -0.35, 0, '#BDB49F');
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const h = [7, 7, 4.2, 7, 2.4, 7][(i + (s > 0 ? 2 : 0)) % 6]; k.begin('stone', 420, 'column').part('cylinder', [1.5, h, 1.5], -17.5 + i * 7, 0.2, s * 12, S).part('box', [2, 0.5, 2], -17.5 + i * 7, 0.2, s * 12, D); if (h > 6) k.part('box', [2.1, 0.6, 2.1], -17.5 + i * 7, 7.2, s * 12, D); }
    for (const [x, z, w, d, h] of [[-19.5, -6, 0.6, 9, 5], [-19.5, 8, 0.6, 6, 2.4], [19.5, 2, 0.6, 12, 6], [6, 13.4, 9, 0.6, 3], [-8, -13.4, 7, 0.6, 4]]) k.begin('stone', 500).part('box', [w, h, d], x, 0.2, z, D);
    for (let i = 0; i < 5; i++) for (const z of [-5, 1, 7]) if ((i * 3 + z) % 4) { k.begin('wood', 150, 'shelf').part('box', [4.4, 3, 0.9], -13 + i * 6.4, 0.2, z, '#7A4F33').part('box', [4.1, 0.5, 1], -13 + i * 6.4, 1.2, z, ['#E2574C', '#3D8BD4', '#F2C14E'][i % 3], { solid: false }).part('box', [4.1, 0.5, 1], -13 + i * 6.4, 2.2, z, ['#5BB07A', '#F2C14E', '#C39BD3'][i % 3], { solid: false }); }
    for (const [kind, x, z] of [['chest', -16, -2], ['chest', 16, 4], ['chest', 0, -10], ['ammo', 8, -9], ['floor', -10, 4], ['floor', -4, -2], ['floor', 3, 4], ['floor', 10, -2], ['floor', 14, 10], ['floor', -14, 10]]) k.spot(kind, x, 0.27, z, 0);
    at(k, p, 28, -20, 1); k.house({ w: 2, d: 3, floors: 2, mat: 'stone', wall: S, trim: D, roof: '#4E7F78', random: r });
    at(k, p, -28, 20, 0); k.house({ w: 3, d: 2, floors: 1, mat: 'stone', wall: S, trim: D, roof: '#4E7F78', random: r });
  },
  pines(k, p, r) {
    [[-14, -10, 2, 3, 1], [12, -14, 3, 2, 1], [16, 10, 2, 2, 2], [-10, 14, 3, 2, 2]].forEach(([x, z, w, d, f], i) => { at(k, p, x, z, i); k.house({ w, d, floors: f, wall: ['#A8693E', '#B97B4A', '#9C5F38', '#C08B4E'][i], trim: '#5E3B24', roof: '#3E6B4A', random: r, loot: 1.3 }); });
    at(k, p, 0, 0); for (let i = 0; i < 6; i++) k.begin('wood', 110, 'log').part('box', [4, 0.6, 0.6], -2, (i % 3 === 2 ? 0.6 : 0), -1 + (i % 3) * 0.65 + (i > 2 ? 5 : 0), '#8A5B3A'); k.spot('chest', 4, 0, 0, 1);
  },
  barrow(k, p, r) {
    at(k, p, -12, 6); k.house({ w: 4, d: 5, floors: 2, wall: '#C8453A', trim: '#FFF6E5', roof: '#59636E', random: r });
    at(k, p, 14, 12, 1); k.house({ w: 3, d: 3, floors: 2, wall: '#F4EFE0', trim: '#5E7E94', roof: '#5E7E94', random: r });
    at(k, p, 0, 0);
    for (const x of [6, 11]) k.begin('metal', 700, 'silo').part('cylinder', [4, 9, 4], x, 0, -10, '#C9D3D9').part('blob', [4, 2.4, 4], x, 7.9, -10, '#E2574C', { solid: false });
    for (const [x, z] of [[-6, -18], [-2, -20], [2, -17], [18, -4]]) k.begin('wood', 60, 'hay').part('box', [2.2, 1.3, 1.4], x, 0, z, '#E8C25A');
    k.fence(-28, -26, 12, true); k.cart(2, 4, '#3E8E5A', 0.8); k.spot('floor', -2, 0, -18); k.spot('ammo', 8, 0, -6);
  },
  row(k, p, r) {
    for (let i = 0; i < 6; i++) { const [wall, trim, roof] = PAINT[(i * 2 + 1) % 6]; at(k, p, -18 + (i % 3) * 18, i < 3 ? -15 : 15, i < 3 ? 0 : 2); k.house({ w: 2 + (i % 2), d: 3, floors: 1 + (i % 2 ? 0 : 1), wall, trim, roof, random: r }); }
    at(k, p, 0, 0); k.cart(-8, 0, '#C39BD3', 1.57); k.cart(10, 2, '#E8806A', 1.57); k.lamp(-14, -5); k.lamp(4, 5); k.lamp(20, -5); k.fence(-26, -26, 3, true); k.crate(0, -4);
  },
  wheel(k, p, r) {
    // A seaside fair: the big wheel, game booths and a long boardwalk out over the water.
    at(k, p, -6, -8); const R = 11, Y = 13.4;
    for (const s of [-1.5, 1.5]) for (const t of [-1, 1]) k.begin('metal', 900, 'frame').part('box', [0.5, 14.6, 0.5], s, -0.2, t * 3.4, '#F4F1E6', { pitch: -t * 0.45 });
    k.begin('metal', 1500, 'wheel').part('box', [3.6, 1.1, 1.1], 0, Y - 0.55, 0, '#F2B632');
    for (const s of [-1, 1]) {
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; k.part('box', [0.24, 0.42, 4.5], s, Y + Math.cos(a) * R - 0.21, Math.sin(a) * R, i % 2 ? '#E8502F' : '#FFF1D6', { pitch: a, solid: false }); }
      for (let i = 0; i < 4; i++) k.part('box', [0.16, R * 2, 0.2], s, Y - R, 0, '#C9D3D9', { pitch: (i / 8) * Math.PI * 2, solid: false });
    }
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2, c = ['#E8502F', '#2F86E8', '#F2B632', '#3FAE5A'][i % 4], y = Y + Math.cos(a) * R - 1.7; k.part('box', [1.7, 0.9, 1.6], 0, y, Math.sin(a) * R, c, { solid: false }).part('box', [1.9, 0.14, 1.8], 0, y + 1.7, Math.sin(a) * R, c, { solid: false }); }
    at(k, p, 0, 0);
    [[-24, 8], [-24, 16], [-14, 22], [-4, 24], [6, 22]].forEach(([x, z], i) => { const c = ['#E2574C', '#3D8BD4', '#F2C14E', '#5BB07A', '#C39BD3'][i]; k.begin('wood', 140, 'booth').part('box', [4, 1, 0.8], x, 0, z - 1.4, '#FFF1DC').part('box', [4, 2.8, 0.2], x, 0, z + 1.4, c).part('box', [0.2, 2.8, 2.8], x - 2, 0, z, c).part('box', [0.2, 2.8, 2.8], x + 2, 0, z, c).part('wedge', [4.8, 1.3, 3.8], x, 2.8, z, i % 2 ? '#FFF6E5' : c); k.spot(i % 2 ? 'chest' : 'floor', x, 0, z + 0.5, Math.PI); });
    for (let i = 0; i < 8; i++) k.begin('wood', 300, 'pier').part('box', [4, 0.3, 7], 18 + i * 4, -0.3, 2, '#C98C54').part('box', [0.5, 9, 0.5], 18 + i * 4, -9.2, -0.8, '#7A5634').part('box', [0.5, 9, 0.5], 18 + i * 4, -9.2, 4.8, '#7A5634');
    at(k, p, 44, 2); k.house({ w: 2, d: 2, floors: 1, wall: '#F2C14E', trim: '#FFF6E5', roof: '#2F86E8', random: r, loot: 1.8 });
    at(k, p, 10, -18, 1); k.house({ w: 3, d: 2, floors: 2, wall: '#E8806A', trim: '#FFF1DC', roof: '#2F5D8C', random: r });
    at(k, p, -22, -20); k.house({ w: 2, d: 3, floors: 1, wall: '#6FB7D6', trim: '#F4EFE0', roof: '#E8502F', random: r });
    at(k, p, 0, 0); for (const [x, z] of [[-16, 4], [10, 8], [18, -3], [30, 6]]) k.lamp(x, z); k.crate(4, -8); k.crate(5.4, -8);
  },
  fort(k, p, r) {
    at(k, p, 0, 0); const S = '#B9B2A3', D = '#8E887C';
    // Four walls you can walk along, round towers, a gate on each side.
    for (const s of [-1, 1]) for (const e of [-1, 1]) {
      k.begin('stone', 1400, 'rampart').part('box', [18, 5, 2.6], e * 13, 0, s * 23, S).part('box', [18, 0.9, 0.4], e * 13, 5, s * 24.1, D);
      k.begin('stone', 1400, 'rampart').part('box', [2.6, 5, 18], s * 23, 0, e * 13, S).part('box', [0.4, 0.9, 18], s * 24.1, 5, e * 13, D);
      k.begin('stone', 2400, 'tower').part('cylinder', [7, 8, 7], e * 23, 0, s * 23, S).part('cylinder', [7.8, 0.7, 7.8], e * 23, 8, s * 23, D).part('spire', [7.6, 4, 7.6], e * 23, 8.7, s * 23, '#B5432E');
    }
    for (const s of [-1, 1]) k.begin('stone', 1400, 'gate').part('box', [8, 1.8, 2.6], 0, 3.9, s * 23, D).part('box', [2.6, 1.8, 8], s * 23, 3.9, 0, D);
    for (const s of [-1, 1]) k.begin('stone', 700, 'ramp').part('box', [2.4, 0.3, 10.8], s * 20.6, 2.25, 0 + s * 11, D, { pitch: s * 0.48 });
    [[-10, -10, 3, 3, 2], [11, 9, 3, 2, 2], [-11, 11, 2, 2, 1]].forEach(([x, z, w, d, f], i) => { const [wall, trim, roof] = BRICK[i]; at(k, p, x, z, i); k.house({ w, d, floors: f, mat: 'stone', wall, trim, roof, random: r, loot: 1.3 }); });
    at(k, p, 0, 0); k.begin('metal', 600, 'horn').part('cylinder', [3, 1.4, 3], 9, 0, -9, D).part('trunk', [1.4, 5, 1.4], 9, 1.2, -9, '#D09A3A', { pitch: 0.7 });
    k.crate(3, -3); k.crate(4.4, -3); k.crate(3.6, -3, 1.1, 1.3); k.spot('chest', 13, 5, 23, 0); k.spot('chest', -13, 5, -23, 0); k.spot('ammo', 23, 5, 12); k.spot('floor', 0, 0, 8); k.spot('floor', -23, 5, 12); k.lamp(-4, 4); k.lamp(5, -14);
  },
  mill(k, p, r) {
    for (const [x, z, c] of [[-16, -8, '#E8502F'], [14, 10, '#2F86E8'], [4, -20, '#F2B632']]) {
      at(k, p, x, z); k.begin('stone', 900, 'mill').part('cylinder', [6, 5, 6], 0, 0, 0, '#F4EFE0').part('cylinder', [5, 5, 5], 0, 5, 0, '#E9E0CC').part('spire', [6, 3, 6], 0, 10, 0, c).part('box', [1.6, 0.5, 0.5], 3, 9, 0, '#7A4F33');
      k.part('box', [0.1, 2.4, 1.6], 3, 0, 0, '#7A4F33', { solid: false });
      for (let i = 0; i < 2; i++) k.part('box', [0.12, 15, 0.3], 3.8, 1.75, 0, '#7A4F33', { pitch: 0.4 + i * Math.PI / 2, solid: false });
      for (let i = 0; i < 4; i++) { const a = 0.4 + i * Math.PI / 2, y = 9.25 + Math.cos(a) * 4.6 - Math.sin(a) * 0.75, q = Math.sin(a) * 4.6 + Math.cos(a) * 0.75; k.part('box', [0.08, 5, 1.4], 3.75, y - 2.5, q, '#FFF6E5', { pitch: a, solid: false }); }
      k.spot('chest', -4.2, 0, 0, -1.57);
    }
    at(k, p, -6, 14); k.house({ w: 4, d: 3, floors: 2, wall: '#EFE3C8', trim: '#8C6A4A', roof: '#C8553D', random: r });
    at(k, p, 20, -10, 1); k.house({ w: 2, d: 3, floors: 1, wall: '#8CC084', trim: '#F4EFE0', roof: '#3E6B4A', random: r });
    at(k, p, 0, 0); for (const [x, z] of [[-4, -4], [0, -6], [8, 0], [-22, 6]]) k.begin('wood', 60, 'hay').part('box', [2.2, 1.3, 1.4], x, 0, z, '#E8C25A'); k.fence(-28, 24, 8, true); k.spot('floor', 3, 0, 2); k.cart(8, 18, '#E8806A', 1.3);
  },
  quarry(k, p, r) {
    // Cut steps of slate round a floor full of machines.
    at(k, p, 0, 0);
    for (const [x, z, w, d, h] of [[-26, 10, 12, 26, 3], [-30, 10, 6, 22, 6], [4, 28, 34, 10, 3], [8, 31, 24, 6, 6], [26, 18, 9, 12, 2.4], [-14, -26, 16, 8, 3.4]]) k.begin('stone', 1800, 'slab').part('box', [w, h + 2, d], x, -2, z, h > 5 ? '#7C858E' : '#929BA3').part('box', [w + 0.2, 0.24, d + 0.2], x, h - 0.12, z, '#A9B2B9', { solid: false });
    k.begin('stone', 400, 'ramp').part('box', [4, 0.4, 9.6], -17.4, 1.15, 10, '#A9B2B9', { yaw: -Math.PI / 2, pitch: -0.33 }); k.begin('stone', 400, 'ramp').part('box', [4, 0.4, 9.6], -8, 1.15, 20.2, '#A9B2B9', { pitch: -0.33 });
    k.begin('metal', 900, 'crane').part('box', [1.2, 15, 1.2], 6, 0, 4, '#F2A93B').part('box', [1, 1.1, 22], 6, 15, 0, '#F2A93B').part('box', [2.6, 2.2, 2.6], 6, 12.6, 5.6, '#33424D').part('box', [0.12, 8, 0.12], 6, 7, -9, '#22282E', { solid: false }).part('box', [2.2, 1.4, 2.2], 6, 5.8, -9, '#7C858E');
    at(k, p, 16, -14, 1); k.house({ w: 3, d: 4, floors: 2, mat: 'metal', wall: '#D98E4A', trim: '#33424D', roof: '#5A6B78', flat: true, random: r, loot: 1.4 });
    at(k, p, -10, -8); k.house({ w: 3, d: 2, floors: 1, mat: 'metal', wall: '#7E95A3', trim: '#33424D', roof: '#C9D3D9', flat: true, random: r, loot: 1.4 });
    at(k, p, 0, 0); k.container(0, -20, '#E2574C'); k.container(-2, 8, '#3D8BD4', 0, true); k.crate(12, 10); k.crate(13.4, 10); k.spot('chest', -30, 6, 10, 1.57); k.spot('chest', 8, 6, 31, 0); k.spot('ammo', 0, 3, 27); k.spot('floor', -24, 3, 14); k.spot('floor', 2, 0, 0); k.lamp(0, 14);
  },
  salt(k, p, r) {
    at(k, p, 0, 0);
    for (const [x, z, s] of [[-20, 12, 9], [-10, 18, 7], [-24, 0, 6], [4, 22, 8]]) k.begin('stone', 700, 'salt').part('spire', [s, s * 0.62, s], x, -0.2, z, '#F6F8FA');
    for (const x of [12, 18, 24]) k.begin('metal', 800, 'tank').part('cylinder', [5, 7, 5], x, 0, 18, '#D7E3EA').part('cylinder', [5.3, 0.5, 5.3], x, 7, 18, '#4F9DA6').part('cylinder', [5.3, 0.3, 5.3], x, 2.6, 18, '#4F9DA6', { solid: false });
    k.begin('metal', 300, 'pipe').part('box', [14, 0.5, 0.5], 18, 7.6, 18, '#F2A93B');
    [[-14, -14, 5, 3, 1, '#4F9DA6'], [14, -10, 3, 4, 2, '#D7E3EA']].forEach(([x, z, w, d, f, wall], i) => { at(k, p, x, z, i * 2); k.house({ w, d, floors: f, mat: 'metal', wall, trim: '#33424D', roof: '#8FA3AF', flat: true, random: r, loot: 1.4 }); });
    at(k, p, 0, 0); for (let i = 0; i < 5; i++) k.begin('metal', 220, 'belt').part('box', [1.6, 0.3, 4], 0, 1 + i * 0.9, 2 + i * 3.6, '#59636E', { pitch: -0.245 }).part('box', [0.3, 1 + i * 0.9, 0.3], 0, 0, 2 + i * 3.6, '#33424D');
    k.cart(4, -22, '#F2C14E', 1.4); k.crate(-2, -4); k.crate(-3.4, -4); k.spot('chest', 2, 0, 12, 1); k.spot('ammo', 15, 0, 13); k.spot('floor', -16, 0, 6); k.spot('floor', 8, 0, 4); k.lamp(5, -4); k.lamp(-6, 6);
  },
  orchard(k, p, r) {
    const TONES = [['#E08A2E', '#EDA23F', '#F6BE5C'], ['#C9482F', '#DD6240', '#EC8558'], ['#E5B32E', '#F0C748', '#F8DB74']];
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const x = i * 8.5, z = j * 8.5; if (Math.hypot(x, z) > 38 || (Math.abs(x) < 14 && Math.abs(z) < 13)) continue; k.tree('oak', p.x + x, p.y, p.z + z, 0.72 + r() * 0.2, TONES[(i + j + 8) % 3]); if (r() < 0.14) { at(k, p, x + 3, z + 3); k.spot('floor', 0, 0, 0); } }
    at(k, p, -5, 3); k.house({ w: 3, d: 4, floors: 2, wall: '#B5432E', trim: '#FFF6E5', roof: '#59636E', random: r, loot: 1.3 });
    at(k, p, 8, -4, 2); k.house({ w: 2, d: 3, floors: 1, wall: '#F4EFE0', trim: '#8C4A2F', roof: '#C8553D', random: r, loot: 1.5 });
    at(k, p, 0, 0); for (const [x, z] of [[4, 6], [5.4, 6], [4.6, 7.4], [-10.6, -10]]) k.crate(x, z, 1.2, 0, '#D07A3A'); k.spot('chest', 8, 0, 8, 3); k.cart(-13, -4, '#F2C14E', 0.2);
  },
  star(k, p, r) {
    // An observatory with an open dome and the telescope looking out.
    at(k, p, 0, 0); k.begin('stone', 3000, 'dome').part('cylinder', [12, 5, 12], 0, -0.2, 0, '#F4EFE0').part('cylinder', [12.6, 0.5, 12.6], 0, 4.8, 0, '#8C6A4A').part('blob', [12.4, 11, 12.4], 0, 0.4, 0, '#3F7FA6', { solid: false });
    k.begin('metal', 700, 'scope').part('cylinder', [2, 7, 2], 0, 7.6, 3.4, '#D09A3A', { pitch: 0.85, solid: false }).part('cylinder', [2.5, 0.8, 2.5], 0, 12.2, 5.8, '#33424D', { pitch: 0.85, solid: false });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.begin('stone', 240, 'stone').part('box', [1.2, 2.2 + (i % 3) * 0.5, 0.6], Math.sin(a) * 19, -0.1, Math.cos(a) * 19, '#CFC7B4', { yaw: a }); }
    at(k, p, 14, -6, 1); k.house({ w: 2, d: 3, floors: 2, mat: 'stone', wall: '#CFC7B4', trim: '#5E7E94', roof: '#2F5D8C', random: r, loot: 1.5 });
    at(k, p, -13, 7); k.house({ w: 2, d: 2, floors: 1, wall: '#5E7E94', trim: '#F4EFE0', roof: '#33424D', random: r, loot: 1.5 });
    at(k, p, 0, 0); k.spot('chest', 0, 0, 8, 0); k.spot('chest', 0, 0, -8, 3.14); k.spot('ammo', -8, 0, -6); k.spot('floor', 9, 0, 8); k.lamp(6, 9); k.lamp(-7, -9);
  },
  motel(k, p, r) {
    // Three wings round a pool, and a tall sign by the road.
    [[-18, 0, 6, 1], [0, 18, 6, 0], [18, 2, 5, 3]].forEach(([x, z, w, q], i) => { at(k, p, x, z, q); k.house({ w, d: 2, floors: 2, wall: ['#F7B7A3', '#FFF1DC', '#8FD3D0'][i], trim: '#2F6F8C', roof: '#E8502F', flat: true, random: r }); });
    at(k, p, 0, 0); k.begin('stone', 9999, 'pool').part('box', [13, 0.5, 8], 0, -0.28, 0, '#F4F1E6').part('box', [11.4, 0.1, 6.4], 0, 0.18, 0, '#48C7E8', { solid: false });
    for (const x of [-4, 0, 4]) k.begin('wood', 60, 'chair').part('box', [0.9, 0.3, 2], x, 0.1, -6, '#FFF6E5').part('box', [0.9, 0.9, 0.2], x, 0.3, -7, '#E8502F');
    k.begin('metal', 300, 'sign').part('box', [0.6, 9, 0.6], -10, 0, -24, '#33424D').part('box', [7, 2.6, 0.7], -8, 8, -24, '#2F86E8').part('box', [6.4, 0.5, 0.9], -8, 9, -24, '#FFE58A', { solid: false }).part('box', [3, 1, 0.7], -10, 6.6, -24, '#E8502F');
    k.cart(-4, -16, '#F2C14E', 0); k.cart(2, -16, '#5BB07A', 0); k.cart(8, -16, '#C39BD3', 0); k.lamp(-11, -12); k.lamp(11, -12); k.spot('chest', 0, 0.3, 5.2, 0); k.spot('floor', 8, 0, 6); k.spot('floor', -8, 0, -8); k.crate(14, -18);
  },
  depot(k, p, r) {
    at(k, p, 0, 0);
    // Two tracks, a parked train and a long station house.
    for (const z of [-4, 6]) { for (const s of [-0.8, 0.8]) k.begin('metal', 9999, 'rail').part('box', [64, 0.16, 0.16], 0, 0.08, z + s, '#8E9BA8', { solid: false }); for (let i = 0; i < 26; i++) k.part('box', [0.4, 0.12, 2.6], -31 + i * 2.5, 0, z, '#7A5634', { solid: false }); }
    ['#E2574C', '#3D8BD4', '#F2C14E'].forEach((c, i) => { const x = -14 + i * 9; k.begin('metal', 700, 'wagon').part('box', [8, 0.4, 2.6], x, 0.7, -4, '#33424D').part('box', [7.8, 2.6, 2.5], x, 1.1, -4, c).part('box', [8, 0.2, 2.7], x, 3.7, -4, '#33424D', { solid: false }); for (const a of [-2.6, 2.6]) k.part('box', [1.6, 0.7, 2.2], x + a, 0.1, -4, '#22282E', { solid: false }); });
    k.begin('metal', 1400, 'engine').part('box', [9, 0.5, 2.8], 14, 0.7, -4, '#22282E').part('box', [5.4, 2, 2.2], 15.6, 1.2, -4, '#2E8C86').part('box', [2.8, 3.2, 2.7], 11, 1.2, -4, '#2E8C86').part('box', [3.2, 0.3, 3], 11, 4.4, -4, '#D09A3A').part('cylinder', [0.8, 1.4, 0.8], 17, 3.2, -4, '#22282E').part('box', [0.4, 1, 2.6], 18.7, 0.4, -4, '#D09A3A'); for (const a of [11.4, 13.8, 16.2]) k.part('box', [1.5, 1.2, 2.5], a, 0.1, -4, '#22282E', { solid: false });
    at(k, p, 0, 18); k.house({ w: 6, d: 3, floors: 2, mat: 'stone', wall: '#C8735A', trim: '#EBDCC3', roof: '#4E5B66', random: r });
    at(k, p, -20, -20); k.house({ w: 4, d: 3, floors: 1, mat: 'metal', wall: '#4F9DA6', trim: '#33424D', roof: '#C9D3D9', flat: true, random: r, loot: 1.4 });
    at(k, p, 18, -20); k.house({ w: 3, d: 3, floors: 2, mat: 'metal', wall: '#D98E4A', trim: '#33424D', roof: '#5A6B78', flat: true, random: r, loot: 1.3 });
    at(k, p, 0, 0); k.container(-2, -16, '#C39BD3', 0, true); k.container(2, -18, '#5BB07A', 0, true); k.spot('chest', -5, 3.9, -4, 0); k.spot('ammo', 24, 0, 2); k.spot('floor', -20, 0, 1); k.spot('floor', 6, 0, 1); k.lamp(-14, 10); k.lamp(14, 10); k.crate(20, 8); k.crate(21.4, 8);
  },
  camp(k, p, r) {
    at(k, p, 0, 0);
    [[-12, -4, '#E8502F'], [-8, 10, '#2F86E8'], [6, 13, '#F2B632'], [14, 2, '#3FAE5A']].forEach(([x, z, c], i) => { k.begin('wood', 70, 'tent').part('wedge', [4.2, 2.6, 4.6], x, 0, z, c); k.spot(i % 2 ? 'floor' : 'chest', x, 0, z - 3.2, Math.PI); });
    k.begin('stone', 120, 'fire'); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.part('box', [0.6, 0.4, 0.5], Math.sin(a) * 1.4, 0, Math.cos(a) * 1.4, '#8E887C', { yaw: a, solid: false }); }
    k.part('cone', [1.2, 1.5, 1.2], 0, 0.1, 0, '#F28A2E', { solid: false }).part('cone', [0.7, 1, 0.7], 0.1, 0.15, 0.1, '#FFD84F', { solid: false });
    for (const [x, z, q] of [[0, -3.4, 0], [3.4, 0.6, 1.4], [-3.2, 1, 1.9]]) k.begin('wood', 90, 'log').part('box', [3, 0.6, 0.6], x, 0, z, '#8A5B3A', { yaw: q });
    at(k, p, 6, -13); k.house({ w: 3, d: 2, floors: 1, wall: '#A8693E', trim: '#5E3B24', roof: '#3E6B4A', random: r, loot: 1.8 });
    at(k, p, 0, 0); k.cart(-14, -14, '#6FB7D6', 0.5); k.crate(14, -8); k.spot('ammo', 3, 0, 4); k.lamp(-4, -10);
  },
};

/** One house with a yard, a different one each time. */
function home(k, p, r, i) {
  const [wall, trim, roof] = PAINT[i % 6], big = i % 3 === 0;
  at(k, p, 0, 0, i % 4); k.house({ w: big ? 3 : 2, d: big ? 2 : 3, floors: 1 + (i % 2), wall, trim, roof, random: r, loot: 1.7 });
  k.crate(7.4, -2); if (i % 2) k.crate(7.4, -0.6, 1.1); else k.cart(8, 3, roof, 0.3);
  k.spot('floor', -7.4, 0, 3); k.fence(-7.5, 8.4, 3, true);
}

export function buildPlaces(kit) {
  PLACES.forEach((p, i) => build[p.id](kit, p, createRandom(4200 + i * 17)));
  HOMES.forEach((p, i) => home(kit, p, createRandom(5100 + i * 13), i));
}
