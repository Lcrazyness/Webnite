// The bigger island, the item models, longer matches and teammates who look after you.
import { beforeAll, describe, expect, it } from 'vitest';
import items from '../../config/items.json' with { type: 'json' };
import weapons from '../../config/weapons.json' with { type: 'json' };
import { fillWithBots } from '../../shared/royale/fill.js';
import { Match } from '../../shared/royale/match.js';
import { emptyCommand } from '../../shared/rules/player.js';
import { PLACES, SIZE, Terrain } from '../../shared/world/island/terrain.js';
import { initPhysics } from '../../shared/world/physics.js';
import { shapeOf } from '../../src/render/gear.js';
import { GUNS } from '../../src/render/guns.js';
import { BACKS, GLIDERS, HEALS, LOOT, PICKS } from '../../src/render/wares.js';

beforeAll(() => initPhysics());

describe('the island', () => {
  it('has more than 2.8 square kilometres of land and 56 places on it', () => {
    const terrain = new Terrain(); let land = 0;
    for (let x = -SIZE / 2 + 4; x < SIZE / 2; x += 8) for (let z = -SIZE / 2 + 4; z < SIZE / 2; z += 8) if (terrain.at(x, z) > 0.2) land += 64;
    expect(land).toBeGreaterThan(2.8e6);
    expect(PLACES.length).toBe(56);
    for (const p of PLACES) expect([p.id, terrain.at(p.x, p.z) > 0.2]).toEqual([p.id, true]);
  });
});

describe('item models', () => {
  it('gives every item a shape of its own that is more than a few boxes', () => {
    const seen = new Set();
    for (const [set, list] of Object.entries({ gun: GUNS, pick: PICKS, heal: HEALS, back: BACKS, glider: GLIDERS, prop: LOOT })) for (const name of Object.keys(list)) {
      const at = shapeOf(set, name).attributes.position.array, id = `${set} ${name}`;
      expect([id, at.every(Number.isFinite)]).toEqual([id, true]);
      expect([id, at.length / 9 > 200]).toEqual([id, true]);
      seen.add(at.join());
    }
    expect(seen.size).toBe([GUNS, PICKS, HEALS, BACKS, GLIDERS, LOOT].reduce((n, l) => n + Object.keys(l).length, 0));
  });

  it('covers every gun and heal in the game', () => {
    for (const type of Object.keys(items.heals)) expect(HEALS).toHaveProperty(type);
    for (const type of Object.keys(weapons.types)) expect(GUNS).toHaveProperty(type);
  });
});

describe('teammates', () => {
  it('jump with you, stay near and lift you back up', () => {
    const match = new Match({ mode: 'squads', seed: 4, players: 8 }), me = match.join('me', 'Me', () => emptyCommand());
    fillWithBots(match, 0.3);
    const mates = match.mates(me), run = (s) => { for (let i = 0; i < s * 60; i++) { for (const p of match.living) if (p.team !== me.team) { p.safe = true; if (!p.aboard && i % 60 === 0) p.teleport([-(SIZE / 2) + 60, 4, SIZE / 2 - 60], 0); } match.step(); } };
    const away = () => mates.map((m) => Math.hypot(m.position.x - me.position.x, m.position.z - me.position.z));
    match.clock = 0; run(16); match.jump(me); run(5);
    expect(mates.every((m) => !m.aboard)).toBe(true);
    run(40);
    expect(Math.max(...away())).toBeLessThan(120);
    me.hurt(500, { how: 'fall', pierce: true });
    expect(me.knocked).toBe(true);
    run(30);
    expect([me.alive, me.knocked]).toEqual([true, false]);
  }, 60000);
});
