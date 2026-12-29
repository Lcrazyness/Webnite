import { beforeAll, describe, expect, it } from 'vitest';
import royale from '../../config/royale.json' with { type: 'json' };
import guns from '../../config/weapons.json' with { type: 'json' };
import { Match } from '../../shared/royale/match.js';
import { Bot } from '../../shared/royale/bot.js';
import { createAbility, createPersona } from '../../shared/ai/persona.js';
import { Inventory } from '../../shared/rules/inventory.js';
import { roll } from '../../shared/rules/loot.js';
import { Storm } from '../../shared/rules/storm.js';
import { createRandom } from '../../shared/sim/random.js';
import { initPhysics } from '../../shared/world/physics.js';

const quiet = { emit() {} };
const still = (p) => ({ moveX: 0, moveZ: 0, yaw: p.lookYaw ?? 0, pitch: 0 });

describe('inventory', () => {
  it('stacks ammo to its limit and hands back the rest', () => {
    const bag = new Inventory(), { most } = guns.ammo.light;
    const r = bag.add({ kind: 'ammo', type: 'light', count: most + 7 });
    expect(bag.ammo.light).toBe(most);
    expect(r.left.count).toBe(7);
  });
  it('swaps the gun in hand when all five slots are full', () => {
    const bag = new Inventory();
    for (let i = 0; i < 5; i++) bag.add({ kind: 'gun', type: 'pistol', rarity: i, ammo: 1 });
    bag.active = 2;
    const r = bag.add({ kind: 'gun', type: 'ar', rarity: 5, ammo: 30 });
    expect(r.left.rarity).toBe(1);
    expect(bag.held.type).toBe('ar');
  });
});

describe('loot', () => {
  it('only gives rarities a gun can have, and Mythic never lies on the floor', () => {
    const random = createRandom(4), seen = { floor: 0, supply: 0 };
    for (const from of ['floor', 'supply']) for (let i = 0; i < 1500; i++) for (const item of roll(from, random)) if (item.kind === 'gun') { expect(guns.types[item.type].rarities).toContain(item.rarity); if (item.rarity === 5) seen[from]++; }
    expect(seen.floor).toBe(0);
    expect(seen.supply).toBeGreaterThan(0);
  });
});

describe('storm', () => {
  it('ends each phase exactly on the circle it announced, until it closes', () => {
    const storm = new Storm(quiet, createRandom(3));
    storm.start();
    for (let phase = 0; phase < royale.storm.phases.length; phase++) {
      const next = { ...storm.next };
      while (storm.phase === phase) storm.step(0.25);
      expect(storm.radius).toBeCloseTo(next.radius, 5);
      expect(storm.x).toBeCloseTo(next.x, 5);
    }
    expect(storm.done).toBe(true);
  });
});

describe('match', () => {
  beforeAll(initPhysics);
  /** Two people of one team and one rival, standing on open ground at Barrow Farm. */
  const stage = (mode = 'duos', drive = still) => {
    const match = new Match({ mode, seed: 2, players: 4 });
    const all = ['a', 'b', 'c', 'd'].map((id, i) => match.join(id, id, i ? still : drive));
    match.phase = 'play'; match.clock = 1e9;
    const spot = match.vehicles.all.find((v) => v.kind === 'car');
    all.forEach((p, i) => { p.safe = false; p.brain = i ? {} : undefined; p.teleport([spot.x + 2.4 + (i > 1 ? 40 : i * 1.2), match.island.terrain.at(spot.x + 2.4, spot.z) + 0.6, spot.z], 0); });
    for (const p of all) p.brain = undefined;
    return { match, all, spot };
  };

  it('puts every kind of vehicle on the island, on the right surface', () => {
    const { match } = stage(), { terrain } = match.island;
    for (const kind of ['car', 'truck', 'boat']) expect(match.vehicles.all.filter((v) => v.kind === kind).length).toBeGreaterThan(2);
    for (const v of match.vehicles.all) if (v.kind === 'boat') expect(terrain.at(v.x, v.z)).toBeLessThan(-1); else expect(terrain.at(v.x, v.z)).toBeGreaterThan(0);
  });

  it('drives, carries the driver, and lets them out on the ground', () => {
    let gas = 0;
    const { match, all: [a], spot } = stage('duos', (p) => ({ ...still(p), moveZ: gas }));
    for (let i = 0; i < 30; i++) match.step();
    expect(match.vehicles.enter(a, spot)).toBe(true);
    const from = { x: spot.x, z: spot.z };
    gas = 1;
    let top = 0;
    for (let i = 0; i < 120; i++) { match.step(); top = Math.max(top, spot.speed); }
    expect(top).toBeGreaterThan(5);
    expect(Math.hypot(spot.x - from.x, spot.z - from.z)).toBeGreaterThan(2);
    expect(Math.hypot(a.position.x - spot.x, a.position.z - spot.z)).toBeLessThan(1.5);
    match.vehicles.leave(a);
    for (let i = 0; i < 90; i++) match.step();
    expect(a.state).toBe('ground');
    expect(a.alive).toBe(true);
  });

  it('lets a bot enter and drive a car through the normal pace', () => {
    const match = new Match({ seed: 22, players: 3 }), human = match.join('human', 'Human', still);
    let bot;
    const player = match.join('bot', 'Bot', (p, dt) => bot.step(p, dt)), random = createRandom(4);
    bot = new Bot({ match, player, skill: 0.7, ability: createAbility(0.7), persona: createPersona('tobin', random), random });
    match.phase = 'play'; match.clock = 1e9; match.storm.beyond = () => -50;
    // Put the next circle far away so the bot chooses the nearby car instead of walking.
    match.storm.plan = [{ x: 1000, z: 1000, radius: 10 }]; match.storm.state = 'wait'; match.storm.clock = 0;
    const car = match.vehicles.all.find((v) => v.kind === 'car');
    player.teleport([car.x + 2, car.y + 0.5, car.z], car.yaw); player.state = 'ground';
    human.teleport([car.x + 300, car.y + 1, car.z + 300], 0); human.safe = player.safe = true;
    try {
      let entered = false;
      for (let i = 0; i < 180 && !entered; i++) { match.step(); entered = !!player.vehicle; }
      expect(entered).toBe(true);
      const from = { x: car.x, z: car.z };
      for (let i = 0; i < 60; i++) match.step();
      expect(Math.abs(car.speed)).toBeGreaterThan(4);
      expect(Math.hypot(car.x - from.x, car.z - from.z)).toBeGreaterThan(1);
    } finally { match.sim.world.free(); }
  });

  it('refuses a rival a seat, and throws everyone out when it breaks', () => {
    const { match, all: [a, , c], spot } = stage();
    match.vehicles.enter(a, spot);
    expect(match.vehicles.enter(c, spot)).toBe(false);
    match.vehicles.hurt(spot, 1e4, null);
    expect(spot.broken).toBe(true);
    expect(a.vehicle).toBe(null);
    for (let i = 0; i < 60; i++) match.step();
  });

  it('brings an eliminated teammate back with their card', () => {
    const { match, all: [a, b] } = stage();
    for (let n = 0; n < 3 && !b.out; n++) b.hurt(1e3, { from: match.players[2], how: 'ar', distance: 10 });
    expect(b.out).toBe(true);
    expect(match.cards.map((c) => c.player)).toEqual([b]);
    a.cards = [match.cards.pop().player];
    match.relaunch(a, match.towers[0]);
    expect(b.out).toBe(false);
    expect(b.alive).toBe(true);
    expect(match.living).toContain(b);
    for (let i = 0; i < 60 * 25 && b.state !== 'ground' && b.state !== 'swim'; i++) match.step();
    expect(b.state).toBe('ground');
  });

  it('gives no cards in solo', () => {
    const { match, all: [, b] } = stage('solo');
    b.hurt(1e3, { from: match.players[2], how: 'ar', distance: 10 });
    expect(b.out).toBe(true);
    expect(match.cards.length).toBe(0);
    expect(match.towers.length).toBe(0);
  });

  it('charges for a wall, and takes the wall away when it is broken', () => {
    const { match, all: [a] } = stage();
    for (let i = 0; i < 30; i++) match.step();
    a.inventory.mats.wood = 25;
    const plan = match.building.plan(a, 'wall', { yaw: 0, pitch: 0 }), wall = match.building.place(a, plan, 'wood');
    expect(wall).toBeTruthy();
    expect(a.inventory.mats.wood).toBe(15);
    match.building.hurt(wall, 1e4, a);
    for (let i = 0; i < 30; i++) match.step();
    expect(match.building.place(a, match.building.plan(a, 'wall', { yaw: 0, pitch: 0 }), 'wood')).toBeTruthy();
    expect(a.inventory.mats.wood).toBe(5);
  });
});
