// What stands in each named place. Coordinates are metres from the middle of the place.
import { createRandom } from '../../sim/random.js';
import { more } from './places2.js';
import { outer } from './places3.js';
import { HOMES, PLACES } from './terrain.js';

const PAINT = [['#F2C14E', '#8C4A2F', '#B5432E'], ['#6FB7D6', '#F4EFE0', '#2F5D8C'], ['#E8806A', '#FFF1DC', '#7B2F3E'], ['#8CC084', '#F4EFE0', '#3E6B4A'], ['#EFE3C8', '#8C6A4A', '#C8553D'], ['#C39BD3', '#F7F0FA', '#5B3A78']];
const BRICK = [['#C8735A', '#EBDCC3', '#59636E'], ['#B9A98C', '#F1E7D2', '#4E5B66'], ['#8FA3AF', '#E6EDF0', '#3F4F5C'], ['#D9A66C', '#F6EAD4', '#6A4B3A']];

const at = (k, p, x, z, q = 0) => k.at(p.x + x, p.y, p.z + z, q);

const build = {
  arena(k, p, r) {
    // A round stadium: two tiers of arches, a sand floor and machines to hide behind.
    at(k, p, 0, 0); const S = '#D9B77C', D = '#A9824C';
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, gate = i % 6 === 0, sx = Math.sin(a), sz = Math.cos(a);
      k.begin('stone', 900, 'arch').part('box', [1.6, 9.5, 2.4], sx * 32, -0.3, sz * 32, S, { yaw: a }).part('box', [8.6, 1.4, 2.6], Math.sin(a + 0.131) * 32, 8.2, Math.cos(a + 0.131) * 32, D, { yaw: a + 0.131 });
      if (!gate) k.part('box', [7.2, 3.6, 1.2], Math.sin(a + 0.131) * 32, -0.2, Math.cos(a + 0.131) * 32, S, { yaw: a + 0.131 });
      if (i % 3) k.part('box', [1.5, 3.2, 1.5], sx * 32, 9.2, sz * 32, S, { yaw: a, solid: false }).part('spire', [1.1, 1.6, 1.1], sx * 32, 12.4, sz * 32, '#DDA63F', { solid: false });
      if (!gate && (i + 1) % 6) for (let t = 0; t < 3; t++) k.begin('stone', 700, 'seats').part('box', [7.6 - t * 0.5, 1.1 + t * 1.1, 2.2], Math.sin(a + 0.131) * (23.6 + t * 2.2), -0.2, Math.cos(a + 0.131) * (23.6 + t * 2.2), t % 2 ? D : S, { yaw: a + 0.131 });
    }
    k.begin('stone', 3000, 'plinth').part('cylinder', [9, 1.1, 9], 0, 0, 0, D).part('cylinder', [3, 5, 3], 0, 1.1, 0, S).part('spire', [2.4, 4.6, 2.4], 0, 6.1, 0, '#DDA63F');
    for (const [x, z] of [[-11, -8], [12, 7], [-9, 12], [10, -11]]) { k.begin('stone', 420, 'column').part('cylinder', [1.6, 5, 1.6], x, 0, z, S).part('box', [2.2, 0.5, 2.2], x, 5, z, D); k.crate(x + 2.2, z, 1.2); }
    for (const [t, x, z] of [['chest', 0, 3.6], ['chest', -15, 3], ['chest', 15, -3], ['chest', 2, -16], ['ammo', -4, 15], ['ammo', 6, -6]]) k.spot(t, x, t === 'chest' && !x ? 1.1 : 0, z, 0);
    for (const [x, z] of [[-6, -3], [7, 2], [-12, -13], [13, 13], [0, 11], [-17, -4]]) k.spot('floor', x, 0, z);
    at(k, p, -36, 24); k.house({ w: 2, d: 2, floors: 1, mat: 'stone', wall: S, trim: D, roof: '#B5432E', random: r, loot: 1.6 });
  },
  steam(k, p, r) {
    // A power station: fat cooling towers, a turbine hall and pipes overhead.
    at(k, p, 0, 0);
    for (const [x, z, h] of [[-20, 14, 20], [-4, 22, 17]]) { k.begin('stone', 4000, 'cooling').part('trunk', [15, h * 0.55, 15], x, -0.3, z, '#D8D2C6').part('cylinder', [11, h * 0.5, 11], x, h * 0.5, z, '#E8E2D6').part('cylinder', [12.2, 1, 12.2], x, h, z, '#C8553D', { solid: false }).part('blob', [9, 5, 9], x + 1, h + 1.4, z, '#FFFFFF', { solid: false }).part('blob', [6.5, 4.5, 6.5], x + 4, h + 5, z + 1, '#FFFFFF', { solid: false }); }
    at(k, p, 14, -8); k.house({ w: 5, d: 4, floors: 2, mat: 'metal', wall: '#C98A4B', trim: '#33424D', roof: '#59636E', flat: true, random: r, loot: 1.3 });
    at(k, p, -18, -14, 1); k.house({ w: 3, d: 3, floors: 1, mat: 'metal', wall: '#4F9DA6', trim: '#33424D', roof: '#8FA3AF', flat: true, random: r, loot: 1.4 });
    at(k, p, 0, 0);
    for (const [x, z, c] of [[4, 8, '#DDA63F'], [9, 8, '#C8553D'], [14, 8, '#DDA63F']]) k.begin('metal', 700, 'boiler').part('cylinder', [3.6, 5.4, 3.6], x, 0, z, c).part('spire', [3.6, 1.2, 3.6], x, 5.4, z, '#33424D', { solid: false }).part('cylinder', [3.8, 0.4, 3.8], x, 2.4, z, '#33424D', { solid: false });
    for (const y of [5.8, 6.8]) k.begin('metal', 260, 'pipe').part('box', [26, 0.6, 0.6], -2, y, 3 + (y - 5.8) * 1.4, y > 6 ? '#C8553D' : '#A3B1BE');
    for (const x of [-14, -2, 10]) k.begin('metal', 300, 'frame').part('box', [0.5, 6.4, 0.5], x, 0, 3.6, '#33424D');
    k.spot('chest', 6.5, 0, 11.5, 0); k.spot('chest', -12, 0, 6, 1); k.spot('ammo', 0, 0, -4); k.spot('floor', -6, 0, 2); k.spot('floor', 20, 0, 8); k.spot('floor', -4, 0, 12); k.container(24, 14, '#3D8BD4', 0, true); k.crate(0, -14); k.crate(1.5, -14); k.lamp(2, 0); k.lamp(-10, -4);
  },
  lodge(k, p, r) {
    // A ski lodge, little cabins and a lift climbing the hill.
    at(k, p, 0, -2); k.house({ w: 5, d: 4, floors: 3, wall: '#A8693E', trim: '#5E3B24', roof: '#F4F8FB', random: r, loot: 1.3 });
    [[-22, -8, 0], [-20, 12, 1], [21, -12, 2], [20, 10, 3]].forEach(([x, z, q], i) => { at(k, p, x, z, q); k.house({ w: 2, d: 2, floors: 1 + (i % 2), wall: ['#B97B4A', '#9C5F38'][i % 2], trim: '#F4F8FB', roof: '#F4F8FB', random: r, loot: 1.4 }); });
    at(k, p, 0, 0);
    for (let i = 0; i < 3; i++) k.begin('metal', 500, 'lift').part('box', [0.6, 9, 0.6], 10, 0, 14 + i * 7, '#3D5A73').part('box', [5, 0.4, 0.4], 10, 9, 14 + i * 7, '#3D5A73').part('box', [1.6, 0.2, 0.9], 8, 5.4, 16 + i * 7, '#E2574C', { solid: false }).part('box', [1.6, 1, 0.14], 8, 5.6, 16.4 + i * 7, '#E2574C', { solid: false }).part('box', [0.08, 3.2, 0.08], 8, 5.8, 16 + i * 7, '#22282E', { solid: false });
    // Two snowmen keep watch.
    for (const [x, z] of [[-8, 14], [4, -18]]) k.begin('stone', 90, 'snowman').part('cylinder', [1.5, 1.1, 1.5], x, 0, z, '#FFFFFF').part('cylinder', [1.1, 0.8, 1.1], x, 1.1, z, '#FFFFFF').part('cylinder', [0.75, 0.6, 0.75], x, 1.9, z, '#FFFFFF').part('cylinder', [0.6, 0.45, 0.6], x, 2.5, z, '#22282E', { solid: false }).part('spire', [0.14, 0.4, 0.14], x, 2, z + 0.45, '#F28C2E', { solid: false, pitch: 1.5 });
    for (let i = 0; i < 4; i++) k.begin('wood', 110, 'log').part('box', [4, 0.6, 0.6], -12, i === 3 ? 0.6 : 0, -16 + i * 0.65, '#8A5B3A');
    k.spot('chest', -11, 0, 8, 0); k.spot('chest', 14, 0, 2, 1); k.spot('ammo', 2, 0, 12); k.spot('floor', -14, 0, 0); k.spot('floor', 8, 0, 18); k.lamp(-4, 10); k.lamp(7, 9); k.fence(-30, -24, 5, true, '#8A5B3A');
  },
  lane(k, p, r) {
    // A quiet street of big family houses with gardens, fences and parked cars.
    [[-26, -20, 3, 3, 2], [0, -22, 4, 3, 2], [26, -20, 3, 3, 2], [-26, 18, 3, 3, 2], [-1, 20, 3, 3, 1], [25, 18, 4, 3, 2]].forEach(([x, z, w, d, f], i) => { const [wall, trim, roof] = PAINT[(i * 5 + 2) % 6]; at(k, p, x, z, z > 0 ? 2 : 0); k.house({ w, d, floors: f, wall, trim, roof, random: r, loot: 1.1 }); });
    at(k, p, 0, 0);
    for (const x of [-34, -14, 10]) for (const z of [-8, 8]) k.fence(x, z, 3, true, '#FFFFFF');
    for (const [x, z] of [[-13, -20], [13, -22], [-14, 20], [12, 20]]) k.tree('oak', p.x + x, p.y, p.z + z, 0.9, ['#E08A2E', '#EDA23F', '#F6BE5C']);
    at(k, p, 0, 0); k.cart(-18, -3, '#3D8BD4', 1.57); k.cart(4, 3, '#E2574C', 1.57); k.cart(22, -3, '#F4F1E6', 1.57); for (const x of [-24, 0, 24]) k.lamp(x, 5.5);
    k.begin('wood', 70, 'swing').part('box', [0.2, 3, 0.2], 36, 0, 0, '#E2574C').part('box', [0.2, 3, 0.2], 32, 0, 0, '#E2574C').part('box', [4.4, 0.2, 0.2], 34, 3, 0, '#E2574C').part('box', [1, 0.1, 0.5], 34, 0.7, 0, '#3D8BD4');
    k.spot('chest', 34, 0, -3, 0); k.spot('floor', -8, 0, -12); k.spot('floor', 14, 0, 12); k.spot('ammo', -34, 0, 0); k.spot('floor', 0, 0, 0);
  },
  echo(k, p, r) {
    // Listening dishes on concrete pads round a control room.
    at(k, p, 0, 0);
    for (const [x, z, y, s] of [[-18, 12, 0.5, 1.25], [17, 14, -0.6, 1], [18, -14, 2.2, 1.1], [-17, -14, 3.6, 0.9]]) {
      k.begin('metal', 1200, 'dish').part('cylinder', [5 * s, 1, 5 * s], x, 0, z, '#8E9BA8').part('cylinder', [1.4 * s, 6 * s, 1.4 * s], x, 1, z, '#D5DEE6');
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.part('box', [3.2 * s, 0.22, 4.6 * s], x + Math.sin(a) * 3.1 * s, (7.6 + (i % 2) * 0.03) * s, z + Math.cos(a) * 3.1 * s, i % 2 ? '#F4F7FA' : '#E2574C', { yaw: a, pitch: -0.42, solid: i % 3 === 0 }); }
      k.part('box', [0.24, 4.4 * s, 0.24], x, 7 * s, z, '#33424D', { solid: false }).part('blob', [1, 1, 1], x, 11 * s, z, '#FFB347', { solid: false });
      k.spot(y > 1 ? 'chest' : 'floor', x + 4.6, 0, z, 1);
    }
    at(k, p, 0, 0); k.house({ w: 4, d: 3, floors: 2, mat: 'metal', wall: '#E7EDF2', trim: '#33424D', roof: '#59636E', flat: true, random: r, loot: 1.5 });
    at(k, p, -2, -22, 1); k.house({ w: 2, d: 3, floors: 1, mat: 'metal', wall: '#4F9DA6', trim: '#33424D', roof: '#59636E', flat: true, random: r, loot: 1.4 });
    at(k, p, 0, 0); k.begin('metal', 800, 'mast').part('box', [1, 24, 1], 3, 6.6, 0, '#E2574C').part('box', [3, 0.3, 0.3], 3, 24, 0, '#FFFFFF').part('box', [0.3, 0.3, 3], 3, 27, 0, '#FFFFFF');
    k.fence(-28, 28, 5, true, '#8E9BA8'); k.crate(8, -8); k.crate(9.4, -8); k.spot('ammo', -9, 0, 0); k.spot('floor', 9, 0, 4); k.spot('floor', 0, 0, 18); k.lamp(-8, 8); k.cart(9, -18, '#F2C14E', 0.4);
  },
  crane(k, p, r) {
    // Half a tower block, bare floors you can climb, under a big yellow crane.
    at(k, p, 0, 0); const F = '#C9C2B6';
    for (let f = 0; f < 5; f++) {
      for (const x of [-8, 0, 8]) for (const z of [-6, 6]) k.begin('stone', 600, 'pillar').part('box', [0.8, 3.2, 0.8], x, f * 3.2, z, '#A79E8A');
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { if (i === (f % 2 ? 3 : 0) && j === 1) continue; if (f === 4 && i > 1) continue; k.begin('stone', 400, 'floor').part('box', [4.4, 0.26, 4.6], -6.6 + i * 4.4, (f + 1) * 3.2 - 0.26, -4.6 + j * 4.6, F); }
      if (f < 4) k.begin('metal', 300, 'ramp').part('box', [1.8, 0.18, 5.4], f % 2 ? 6.6 : -6.6, f * 3.2 + 1.46, 0, '#E2A33C', { pitch: (f % 2 ? 1 : -1) * 0.63 });
      if (f) k.spot(f % 2 ? 'chest' : 'floor', f % 2 ? -4 : 4, f * 3.2 + 0.02, -5, 0);
    }
    k.begin('metal', 1500, 'crane').part('box', [1.6, 27, 1.6], 18, 0, -8, '#F2B632').part('box', [34, 1.3, 1.3], 8, 27, -8, '#F2B632').part('box', [2.6, 2.4, 2.4], 18, 24.4, -6.4, '#33424D').part('box', [3.2, 2.6, 2.4], 24, 25, -8, '#8E9BA8').part('box', [0.14, 9, 0.14], -4, 18, -8, '#22282E', { solid: false }).part('box', [4, 0.6, 0.6], -4, 17.4, -8, '#E2574C', { solid: false }).part('spire', [1.4, 4, 1.4], 18, 28.3, -8, '#F2B632', { solid: false });
    at(k, p, -20, 16, 1); k.house({ w: 3, d: 2, floors: 2, mat: 'metal', wall: '#F2B632', trim: '#33424D', roof: '#59636E', flat: true, random: r, loot: 1.4 });
    at(k, p, 20, 16); k.house({ w: 3, d: 3, floors: 1, mat: 'stone', wall: '#C8735A', trim: '#EBDCC3', roof: '#59636E', flat: true, random: r, loot: 1.3 });
    at(k, p, 0, 0); for (const [x, z] of [[-18, -10], [-18, -13], [-14, -20], [4, 18]]) k.begin('metal', 260, 'girder').part('box', [7, 0.7, 0.7], x, 0, z, '#C8553D').part('box', [7, 0.7, 0.7], x, 0, z + 1.1, '#C8553D').part('box', [7, 0.7, 0.7], x, 0.7, z + 0.5, '#D9683B');
    k.container(-22, -2, '#3D8BD4', 0, true); k.cart(12, 14, '#F2B632', 0.3); k.spot('ammo', 0, 0, 0); k.spot('floor', 12, 0, 0); k.spot('chest', -14, 0, 4, 1); k.lamp(-10, 12); k.lamp(12, -16);
  },
  gulch(k, p, r) {
    // A dusty western street: false-front shops, a water tower, a gallows sign and cactuses.
    [[-22, -13, 3, 3, 2, '#C98A4B'], [-6, -14, 3, 3, 1, '#D9A66C'], [10, -14, 3, 3, 2, '#B5653C'], [-20, 13, 3, 3, 1, '#E0B77A'], [-4, 14, 4, 3, 2, '#A8693E'], [14, 13, 3, 3, 1, '#C98A4B']].forEach(([x, z, w, d, f, wall], i) => {
      at(k, p, x, z, z > 0 ? 2 : 0); k.house({ w, d, floors: f, wall, trim: '#6E4A2E', roof: '#8A5F3C', random: r, loot: 1.1 });
      k.begin('wood', 160, 'front').part('box', [w * 4, 2.6, 0.3], 0, f * 3.2 - 0.2, d * 2 + 0.3, ['#E2574C', '#F4EFE0', '#4F9DA6'][i % 3]).part('box', [w * 4 - 2, 0.9, 0.4], 0, f * 3.2 + 0.7, d * 2 + 0.36, '#5E3B24', { solid: false }).part('box', [w * 4 + 0.6, 0.16, 2.2], 0, 2.9, d * 2 + 1.2, '#8A5F3C').part('box', [0.2, 2.9, 0.2], -w * 2 + 0.2, 0, d * 2 + 2.1, '#6E4A2E').part('box', [0.2, 2.9, 0.2], w * 2 - 0.2, 0, d * 2 + 2.1, '#6E4A2E');
    });
    at(k, p, 0, 0); k.begin('wood', 700, 'tank').part('cylinder', [5, 4.4, 5], 27, 6, -4, '#A8693E').part('spire', [5.8, 2, 5.8], 27, 10.4, -4, '#C8553D').part('cylinder', [5.2, 0.3, 5.2], 27, 7.6, -4, '#33424D', { solid: false }); for (const [x, z] of [[25.4, -5.6], [28.6, -5.6], [25.4, -2.4], [28.6, -2.4]]) k.part('box', [0.4, 6, 0.4], x, 0, z, '#6E4A2E');
    for (const [x, z, h] of [[-34, 2, 4], [32, 10, 3.4], [-30, -26, 4.4], [24, -26, 3.6], [0, 30, 4], [30, 24, 3]]) k.begin('wood', 80, 'cactus').part('cylinder', [0.9, h, 0.9], x, -0.2, z, '#4E9A5A').part('cylinder', [0.55, h * 0.42, 0.55], x + 1.1, h * 0.42, z, '#4E9A5A', { solid: false }).part('box', [1.2, 0.5, 0.5], x + 0.6, h * 0.4, z, '#4E9A5A', { solid: false }).part('cylinder', [0.55, h * 0.36, 0.55], x - 1.1, h * 0.55, z, '#4E9A5A', { solid: false }).part('box', [1.2, 0.5, 0.5], x - 0.6, h * 0.53, z, '#4E9A5A', { solid: false }).part('blob', [0.7, 0.6, 0.7], x, h - 0.3, z, '#FF7FA8', { solid: false });
    for (const [x, z] of [[-12, -4], [3, 4], [-13, 4]]) k.begin('wood', 70, 'barrel').part('cylinder', [1, 1.3, 1], x, 0, z, '#A8693E').part('cylinder', [1.06, 0.14, 1.06], x, 0.9, z, '#33424D', { solid: false }).part('cylinder', [1.06, 0.14, 1.06], x, 0.3, z, '#33424D', { solid: false });
    k.spot('chest', 27, 0, -4, 0); k.spot('chest', -30, 0, 0, 1); k.spot('ammo', 2, 0, 0); k.spot('floor', -8, 0, 2); k.spot('floor', 12, 0, -2); k.spot('floor', 20, 0, 4); k.crate(6, -4); k.crate(-26, 4);
  },
  keep(k, p, r) {
    // A proper castle: curtain wall, corner towers, a gatehouse with a bridge and a tall keep.
    at(k, p, 0, 0); const S = '#C4C0C8', D = '#8D8A99', B = '#3E62B0';
    for (const s of [-1, 1]) {
      for (const e of [-1, 1]) { k.begin('stone', 1600, 'rampart').part('box', [20, 6, 2.4], e * 17, -0.2, s * 27, S); for (let i = 0; i < 6; i++) k.part('box', [1.5, 1, 0.6], e * 17 - 8.4 + i * 3.4, 5.8, s * 28, D); }
      k.begin('stone', 1600, 'rampart').part('box', [2.4, 6, 48], s * 27, -0.2, 0, S); for (let i = 0; i < 14; i++) k.part('box', [0.6, 1, 1.5], s * 28, 5.8, -22 + i * 3.4, D);
      for (const e of [-1, 1]) { k.begin('stone', 2600, 'tower').part('cylinder', [8, 11, 8], e * 27, -0.3, s * 27, S).part('cylinder', [9, 1.2, 9], e * 27, 10.6, s * 27, D).part('spire', [8.6, 7, 8.6], e * 27, 11.8, s * 27, B).part('box', [0.14, 3, 0.14], e * 27, 18, s * 27, '#22282E', { solid: false }).part('box', [0.08, 1.1, 1.9], e * 27, 19.6, s * 27 + 1, '#F2C14E', { solid: false }); }
      k.begin('stone', 1800, 'gate').part('box', [2.4, 9, 4], -6, 0, s * 27, D).part('box', [2.4, 9, 4], 6, 0, s * 27, D).part('box', [14.4, 2.4, 4], 0, 6.6, s * 27, S).part('box', [2.6, 3.6, 0.1], 0, 5.4, s * 29.1, B, { solid: false });
      k.begin('stone', 500, 'ramp').part('box', [2.2, 0.3, 13], s * 24.6, 2.6, s * 12, D, { pitch: s * 0.46 });
    }
    k.house({ w: 4, d: 4, floors: 4, mat: 'stone', wall: S, trim: D, roof: B, random: r, loot: 1.3 });
    for (const x of [-8.6, 8.6]) for (const z of [-8.6, 8.6]) k.begin('stone', 1500, 'turret').part('cylinder', [3, 16, 3], x, 0, z, S).part('spire', [3.8, 4.4, 3.8], x, 16, z, B);
    [[-18, 16, 2, 2], [18, -16, 2, 3], [17, 17, 3, 2]].forEach(([x, z, w, d], i) => { at(k, p, x, z, i); k.house({ w, d, floors: 1, wall: '#B97B4A', trim: '#5E3B24', roof: '#C8553D', random: r, loot: 1.4 }); });
    at(k, p, 0, 0); k.spot('chest', -27, 5.8, 14, 1); k.spot('chest', 27, 5.8, -14, 1); k.spot('ammo', 0, 0, 16); k.spot('floor', -14, 0, -14); k.spot('floor', 12, 0, 4); k.spot('floor', -10, 0, 20); k.crate(-20, -8); k.crate(-20, -9.5); for (const [x, z] of [[-12, 2], [12, -4], [0, 20], [0, -20]]) k.lamp(x, z);
  },
  field(k, p, r) {
    // A small airfield: runway, two hangars, a control tower and planes.
    at(k, p, 0, 0); k.begin('stone', 9999, 'floor').part('box', [13, 0.4, 88], -14, -0.3, 0, '#59636E'); for (let i = 0; i < 9; i++) k.part('box', [0.7, 0.05, 5], -14, 0.1, -38 + i * 9.4, '#FFFFFF', { solid: false }); for (const x of [-18, -16, -12, -10]) for (const z of [-41, 41]) k.part('box', [1, 0.05, 4], x, 0.1, z, '#FFFFFF', { solid: false });
    for (const z of [-20, 14]) {
      for (const s of [-1, 1]) k.begin('metal', 800, 'hangar').part('box', [18, 6, 0.4], 20, 0, z + s * 9, '#A3B1BE').part('box', [18, 0.4, 0.6], 20, 3, z + s * 9, '#E2574C', { solid: false });
      k.begin('metal', 800, 'hangar').part('box', [0.4, 6, 18], 29, 0, z, '#8FA3AF'); k.begin('metal', 900, 'roof').part('wedge', [18.8, 4, 19.4], 20, 6, z, z < 0 ? '#C8553D' : '#3D8BD4');
      k.spot('chest', 26, 0, z + 5, 1); k.spot('floor', 24, 0, z - 5); k.spot('floor', 18, 0, z + 2); k.crate(26, z - 6);
    }
    // Planes: one tucked in a hangar, one by the runway.
    for (const [x, z, c] of [[19, -20, '#F2C14E'], [0, 26, '#E2574C'], [0, -30, '#4F9DA6']]) { k.begin('metal', 420, 'plane').part('box', [1.5, 1.5, 7], x, 0.9, z, c).part('box', [11, 0.24, 1.9], x, 2.3, z + 0.9, '#FFF6E5').part('box', [11, 0.24, 1.9], x, 0.9, z + 0.9, '#FFF6E5').part('cylinder', [1.3, 1.1, 1.3], x, 1.1, z + 3.8, '#33424D', { pitch: Math.PI / 2 }).part('box', [0.18, 3, 0.3], x, 0.2, z + 4.5, '#6E4A2E', { solid: false, pitch: 0 }).part('box', [4, 0.18, 1.1], x, 1.7, z - 3.2, '#FFF6E5').part('box', [0.18, 1.7, 1.3], x, 2, z - 3.2, c); for (const s of [-1, 1]) for (const t of [-4, 4]) k.part('box', [0.12, 1.3, 0.12], x + t, 1.1, z + 0.9 + s * 0.6, '#6E4A2E', { solid: false }); for (const s of [-0.8, 0.8]) k.part('box', [0.3, 0.9, 0.9], x + s, 0, z + 1.6, '#22282E', { solid: false }); }
    k.begin('stone', 1800, 'tower').part('cylinder', [5, 12, 5], 2, 0, 2, '#F4F1E6').part('cylinder', [8, 0.5, 8], 2, 12, 2, '#33424D').part('cylinder', [6.6, 2.6, 6.6], 2, 12.5, 2, '#8FE3F2').part('cylinder', [7.8, 0.5, 7.8], 2, 15.1, 2, '#E2574C');
    at(k, p, 4, -12, 1); k.house({ w: 3, d: 2, floors: 2, mat: 'stone', wall: '#F4F1E6', trim: '#3D8BD4', roof: '#59636E', flat: true, random: r, loot: 1.4 });
    at(k, p, 0, 0); k.cart(8, 34, '#5BB07A', 0.5); k.spot('ammo', 6, 0, 8); k.spot('floor', -14, 0.2, 20); k.spot('floor', -14, 0.2, -20); k.spot('chest', 2, 0, 38, 0); for (const z of [-34, -10, 14, 38]) k.lamp(-5, z);
  },
  wreck(k, p, r) {
    // A great ship broken in two on the beach, masts and sails still up.
    at(k, p, 0, 0); const W = '#8A5B3A', L = '#B07A48', G = '#DDA63F';
    for (const [x0, len, tilt] of [[-15, 18, -0.07], [12, 17, 0.1]]) {
      const n = Math.round(len / 3);
      for (let i = 0; i < n; i++) { const x = x0 - len / 2 + 1.5 + i * 3, w = 5.4 - Math.abs((x + 1) / 27) ** 2 * 3.4, lift = (x - x0) * tilt; for (const s of [-1, 1]) k.begin('wood', 420, 'hull').part('box', [3.05, 4.4 + (Math.abs(x) > 17 ? 2.2 : 0), 0.4], x, -0.6 + lift, s * w, i % 2 ? W : L).part('box', [3.1, 0.4, 0.7], x, 1.5 + lift, s * w, G, { solid: false }); k.begin('wood', 340, 'floor').part('box', [3.05, 0.26, w * 2], x, 2.6 + lift, 0, i % 2 ? '#C89158' : '#BA8149'); }
      k.begin('wood', 700, 'mast').part('cylinder', [0.8, 17, 0.8], x0, -0.5, 0, W).part('box', [0.3, 0.4, 10], x0, 13, 0, W).part('box', [0.3, 0.4, 12], x0, 7.4, 0, W).part('box', [0.12, 5.2, 9], x0 + 0.3, 7.8, 0, '#FFF1DC', { solid: false }).part('box', [0.13, 1, 9.1], x0 + 0.3, 9.8, 0, '#E2574C', { solid: false }).part('cylinder', [2.2, 0.8, 2.2], x0, 14.4, 0, L);
      k.spot('chest', x0 + 4, 2.9 + 4 * tilt, 1, 0); k.spot('chest', x0 - 3, 0, 1, 1); k.spot('floor', x0, 0, -2.4); k.spot('ammo', x0 + 2, 0, 2.6);
    }
    k.begin('wood', 300, 'ramp').part('box', [2.2, 0.2, 8.4], -15, 1.1, 8.8, L, { pitch: 0.36 }); k.begin('wood', 300, 'ramp').part('box', [2.2, 0.2, 8.4], 12, 1.2, -8.8, L, { pitch: -0.38 });
    k.begin('wood', 300, 'bow').part('box', [9, 0.7, 0.7], 25, 4.6, 0, W).part('spire', [1, 2.4, 1], 28, 5, 0, G, { solid: false });
    [[-20, -20, 2, 2, 1], [16, 20, 3, 2, 1], [-6, 22, 2, 3, 2]].forEach(([x, z, w, d, f], i) => { at(k, p, x, z, i); k.house({ w, d, floors: f, wall: ['#D98E4A', '#6FB7D6', '#C8735A'][i], trim: '#5E3B24', roof: '#8A5F3C', random: r, loot: 1.5 }); });
    at(k, p, 0, 0); for (const [x, z] of [[0, -8], [1.5, -8], [4, 9], [-4, -14]]) k.crate(x, z, 1.2); for (const [x, z] of [[2, -10], [-9, 12], [22, -9]]) k.begin('wood', 70, 'barrel').part('cylinder', [1, 1.3, 1], x, 0, z, L).part('cylinder', [1.06, 0.14, 1.06], x, 0.6, z, '#33424D', { solid: false }); k.spot('floor', 0, 0, 0); k.spot('floor', 20, 0, 10); k.lamp(8, 14);
  },
  reed(k, p, r) {
    // Huts on stilts joined by plank bridges.
    const huts = [[-13, -10], [12, -12], [14, 11], [-12, 13]], Y = 2.6;
    huts.forEach(([x, z], i) => {
      at(k, p, x, z); k.begin('wood', 600, 'deck').part('box', [10.4, 0.3, 10.4], 0, Y - 0.5, 0, '#B98A55'); for (const a of [-4.6, 4.6]) for (const b of [-4.6, 4.6]) k.part('box', [0.5, Y, 0.5], a, -0.4, b, '#7A5634');
      at(k, { x: p.x, z: p.z, y: p.y + Y }, x, z, i); k.house({ w: 2, d: 2, floors: 1, wall: ['#8CC084', '#D9A66C', '#6FB7D6', '#E8806A'][i], trim: '#6E4A2E', roof: '#C9A84E', random: r, loot: 1.7 });
    });
    at(k, p, 0, 0); for (const [x, z, w, d] of [[0, -11, 15, 2.2], [13, 0, 2.2, 13], [0, 12, 15, 2.2], [-12.5, 1.5, 2.2, 13]]) k.begin('wood', 260, 'bridge').part('box', [w, 0.24, d], x, Y - 0.44, z, '#C89158');
    k.begin('wood', 300, 'ramp').part('box', [2.4, 0.22, 7.6], 0, 0.95, -15.6, '#C89158', { pitch: -0.33 }); k.begin('wood', 300, 'ramp').part('box', [2.4, 0.22, 7.6], 0, 0.95, 16.6, '#C89158', { pitch: 0.33 });
    for (let i = 0; i < 26; i++) { const a = i * 2.4, q = 7 + (i % 9) * 2.4, x = Math.sin(a) * q * 0.7, z = Math.cos(a) * q * 0.7; k.begin('wood', 30, 'reed').part('trunk', [0.16, 2 + (i % 3) * 0.5, 0.16], x, -0.1, z, '#7FA84C', { solid: false }).part('cylinder', [0.24, 0.6, 0.24], x, 1.8 + (i % 3) * 0.5, z, '#8A5B3A', { solid: false }); }
    k.spot('chest', 0, 0, 0, 0); k.spot('floor', -4, 0, 4); k.spot('floor', 5, 0, -3); k.spot('ammo', 0, Y - 0.2, -11); k.lamp(5, 5); k.lamp(-5, -5);
  },
  track(k, p, r) {
    // A racing oval with stands, a pit lane, tyre walls and a finish arch.
    at(k, p, 0, 0);
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, x = Math.sin(a) * 39, z = Math.cos(a) * 30; k.begin('stone', 220, 'kerb').part('box', [5.4, 0.8, 0.6], x, -0.1, z, i % 2 ? '#FFFFFF' : '#E2574C', { yaw: Math.atan2(Math.cos(a) * 39, -Math.sin(a) * 30) - Math.PI / 2 }); if (i % 10 === 5) k.crate(x * 0.62, z * 0.62, 1.2); }
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; k.begin('stone', 60, 'tyres').part('cylinder', [1.1, 0.42, 1.1], Math.sin(a) * 22, 0, Math.cos(a) * 14, '#2B333C').part('cylinder', [1.1, 0.42, 1.1], Math.sin(a) * 22, 0.42, Math.cos(a) * 14, i % 2 ? '#F4F1E6' : '#E2574C').part('cylinder', [1.1, 0.42, 1.1], Math.sin(a) * 22, 0.84, Math.cos(a) * 14, '#2B333C'); }
    for (const s of [-1, 1]) for (let t = 0; t < 4; t++) k.begin('metal', 600, 'stand').part('box', [26, 1.2 + t * 0.9, 1.7], 0, -0.1, s * (34 + t * 1.7), ['#3D8BD4', '#F4F1E6'][t % 2]);
    k.begin('metal', 700, 'arch').part('box', [0.8, 7, 0.8], 0, 0, 15, '#33424D').part('box', [0.8, 7, 0.8], 0, 0, 29, '#33424D').part('box', [1, 1.8, 15], 0, 6.6, 22, '#22282E'); for (let i = 0; i < 14; i++) k.part('box', [1.06, 0.88, 1.02], 0, 6.65 + (i % 2) * 0.88, 15.4 + i * 1.02, '#FFFFFF', { solid: false });
    at(k, p, -8, 0, 0); k.house({ w: 3, d: 3, floors: 2, mat: 'metal', wall: '#E2574C', trim: '#FFFFFF', roof: '#33424D', flat: true, random: r, loot: 1.5 });
    at(k, p, 9, 0, 1); k.house({ w: 3, d: 2, floors: 1, mat: 'metal', wall: '#3D8BD4', trim: '#FFFFFF', roof: '#33424D', flat: true, random: r, loot: 1.6 });
    at(k, p, 0, 0); k.spot('chest', 0, 0, 10, 0); k.spot('chest', 0, 0, -10, 0); k.spot('ammo', 18, 0, 0); k.spot('floor', -18, 0, 0); k.spot('floor', 30, 0, 0); k.spot('floor', -30, 0, 0); k.spot('floor', 0, 0, -22); for (const [x, z] of [[-30, -28], [30, -28], [-30, 28], [30, 28]]) k.begin('metal', 300, 'light').part('box', [0.5, 11, 0.5], x, 0, z, '#33424D').part('box', [4, 1.6, 0.5], x, 11, z, '#FFF3C4');
  },
  garden(k, p, r) {
    // Tiered pagodas, a red gate, a pond with a bridge and blossom trees.
    const R = '#C8412F', T = '#2F6F73', C = '#FFF3E0';
    at(k, p, 0, 10); k.house({ w: 4, d: 4, floors: 1, mat: 'wood', wall: C, trim: R, roof: T, random: r, loot: 1.5, flat: true });
    for (let f = 0; f < 4; f++) { const w = 18 - f * 3.4; k.begin('wood', 1200, 'roof').part('box', [w, 0.4, w], 0, 3.2 + f * 3.4, 0, T).part('spire', [w * 0.98, 1.7, w * 0.98], 0, 3.6 + f * 3.4, 0, T, { solid: false }); if (f < 3) k.begin('wood', 700, 'storey').part('box', [w - 6.2, 3, w - 6.2], 0, 3.6 + f * 3.4, 0, C).part('box', [w - 6, 0.3, w - 6], 0, 4.4 + f * 3.4, 0, R, { solid: false }); for (const a of [-1, 1]) for (const b of [-1, 1]) k.part('box', [0.36, 0.9, 0.36], (a * w) / 2, 3.3 + f * 3.4, (b * w) / 2, '#DDA63F', { solid: false }); }
    k.begin('wood', 600, 'spike').part('spire', [1.4, 5, 1.4], 0, 18, 0, '#DDA63F');
    [[-22, -6, 2, 3], [21, -8, 3, 2]].forEach(([x, z, w, d], i) => { at(k, p, x, z, i); k.house({ w, d, floors: 1 + i, wall: C, trim: R, roof: T, random: r, loot: 1.5 }); });
    at(k, p, 0, 0); k.begin('wood', 700, 'gate').part('cylinder', [0.9, 6.4, 0.9], -4, 0, -27, R).part('cylinder', [0.9, 6.4, 0.9], 4, 0, -27, R).part('box', [12, 0.8, 1.1], 0, 6.4, -27, R).part('box', [13, 0.4, 1.5], 0, 7.2, -27, '#33424D').part('box', [8, 0.5, 0.6], 0, 4.8, -27, R);
    k.begin('stone', 9999, 'pond').part('cylinder', [17, 0.3, 17], 0, -0.16, -11, '#A79E8A').part('cylinder', [15.6, 0.1, 15.6], 0, 0.1, -11, '#48B7D8', { solid: false }); for (const [x, z] of [[-4, -8], [3, -14], [5, -9]]) k.part('cylinder', [1.4, 0.06, 1.4], x, 0.2, z, '#5BB07A', { solid: false });
    k.begin('wood', 300, 'bridge').part('box', [2.6, 0.24, 6.4], 0, 0.55, -16, R, { pitch: -0.2 }).part('box', [2.6, 0.24, 6.4], 0, 0.55, -7, R, { pitch: 0.2 }).part('box', [2.6, 0.24, 4], 0, 1.12, -11.5, R);
    for (const [x, z] of [[-14, -20], [14, -21], [-26, 10], [26, 10], [-12, 28], [13, 28], [-30, -18]]) k.tree('oak', p.x + x, p.y, p.z + z, 0.85, ['#F59AB8', '#FFB6CC', '#FFD3E0']);
    at(k, p, 0, 0); for (const [x, z] of [[-6, -20], [6, -20], [-11, 2], [11, 2]]) k.begin('stone', 90, 'lantern').part('box', [0.6, 1.2, 0.6], x, 0, z, '#A79E8A').part('box', [0.9, 0.8, 0.9], x, 1.2, z, '#FFD873').part('spire', [1.7, 0.7, 1.7], x, 2, z, '#8E887C');
    k.spot('chest', 0, 1.4, -11.5, 0); k.spot('chest', 0, 0, 24, 0); k.spot('ammo', -14, 0, 6); k.spot('floor', 14, 0, 4); k.spot('floor', -16, 0, -14); k.spot('floor', 15, 0, -16);
  },
  titan(k, p, r) {
    // A stone giant asleep in the ground: a head, a reaching hand and a knee.
    at(k, p, 0, 0); const S = '#A9B0A2', D = '#87907F', M = '#6FAE5A';
    k.begin('stone', 5000, 'head').part('box', [9, 9, 8], -8, -1, 6, S).part('box', [10, 2, 9], -8, 7.4, 6, D).part('box', [2, 3.4, 2], -8, 2.6, 1.2, D).part('box', [2.6, 0.9, 0.5], -10.4, 5.4, 1.9, '#3E4A44', { solid: false }).part('box', [2.6, 0.9, 0.5], -5.6, 5.4, 1.9, '#3E4A44', { solid: false }).part('box', [4.4, 0.7, 0.5], -8, 1.1, 1.9, '#3E4A44', { solid: false }).part('box', [6, 0.5, 5], -8, 9.4, 6.6, M, { solid: false }).part('box', [1.2, 3, 2.4], -13, 3, 6, D).part('box', [1.2, 3, 2.4], -3, 3, 6, D);
    k.begin('stone', 4000, 'hand').part('box', [4, 6, 3.4], 12, -0.4, -6, S).part('box', [6.4, 4, 3], 12, 5.4, -6, S, { pitch: 0.12 }); for (const [x, h, y] of [[9.6, 4.6, 9], [11.2, 5.6, 9.2], [12.8, 5.2, 9.2], [14.4, 4, 9]]) k.part('box', [1.3, h, 1.4], x, y, -5.6, D, { pitch: 0.2 }); k.part('box', [1.4, 3.6, 1.4], 16, 6.4, -6, D);
    k.begin('stone', 3000, 'knee').part('box', [5, 6.4, 5], 6, -1.4, 16, S).part('box', [5.4, 1.2, 9], 6, 4.6, 14, D, { pitch: 0.3 });
    at(k, p, -16, -14, 1); k.house({ w: 3, d: 2, floors: 1, mat: 'stone', wall: '#CFC7B4', trim: '#5E7E94', roof: '#4E7F78', random: r, loot: 1.7 });
    at(k, p, 20, 12); k.house({ w: 2, d: 2, floors: 2, wall: '#B97B4A', trim: '#5E3B24', roof: '#3E6B4A', random: r, loot: 1.6 });
    at(k, p, 0, 0); k.begin('wood', 260, 'ramp').part('box', [2.2, 0.22, 9], 0, 1.6, 13, '#C89158', { pitch: 0.4 }); k.spot('chest', -8, 0, -2, 0); k.spot('chest', 12, 0, -10, 0); k.spot('chest', 6, 0, 10, 0); k.spot('ammo', 2, 0, 2); k.spot('floor', -2, 0, -8); k.spot('floor', 8, 0, -2); k.spot('floor', -14, 0, 14); k.crate(3, -14); k.lamp(-2, -14);
  },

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
  PLACES.forEach((p, i) => (build[p.id] ?? more[p.id] ?? outer[p.id])(kit, p, createRandom(4200 + i * 17)));
  HOMES.forEach((p, i) => home(kit, p, createRandom(5100 + i * 13), i));
}
