// Rules asked for after the first playtest.
import { beforeAll, describe, expect, it } from 'vitest';
import items from '../../config/items.json' with { type: 'json' };
import royale from '../../config/royale.json' with { type: 'json' };
import { Match } from '../../shared/royale/match.js';
import { Health } from '../../shared/rules/health.js';
import { initPhysics } from '../../shared/world/physics.js';
import { drive } from '../../tools/drive-lab.mjs';
import { against } from '../../tools/skill-lab.mjs';

beforeAll(() => initPhysics());

describe('playtest changes', () => {
  it('lets every heal take health or shield all the way to 100', () => {
    for (const [type, heal] of Object.entries(items.heals)) {
      const h = new Health({ armorMost: royale.shield, armorStart: 0 }); h.now = 1;
      for (let i = 0; i < 20; i++) h.heal(heal);
      if (heal.health) expect([type, h.now]).toEqual([type, 100]);
      if (heal.shield) expect([type, h.armor]).toEqual([type, 100]);
    }
  });

  it('gives everyone exactly one Shield Tonic 30 seconds in', () => {
    const match = new Match({ seed: 3, players: 4 });
    for (let i = 0; i < 4; i++) match.join(`p${i}`, `P${i}`, () => ({ moveX: 0, moveZ: 0, yaw: 0, pitch: 0 }));
    const held = () => match.players.map((p) => p.inventory.slots.filter((s) => s?.type === 'shield').reduce((n, s) => n + s.count, 0));
    match.clock = 0;
    while (match.time < 29.9) match.step();
    expect(held()).toEqual([0, 0, 0, 0]);
    while (match.time < 32) match.step();
    expect(held()).toEqual([1, 1, 1, 1]);
  });

  it('turns building off in any mode, and leaves it on otherwise', () => {
    for (const mode of ['solo', 'duos', 'trios', 'squads', 'ranked']) {
      expect(new Match({ mode, players: 2, noBuild: true }).mode).toMatchObject({ build: false, team: royale.modes[mode].team });
      expect(new Match({ mode, players: 2 }).mode.build).toBe(true);
    }
  });

  it('never leaves a driver stuck, sunk or thrown', async () => {
    const r = await drive({ seconds: 20, seed: 2 });
    expect(r.metres).toBeGreaterThan(3000);
    expect([r.stuck, r.jumps, r.spins]).toEqual([0, 0, 0]);
  }, 40000);

  it('makes experts aim and build far more than beginners', async () => {
    const low = await against({ skill: 0.05, trials: 4 }), high = await against({ skill: 0.95, trials: 4 });
    // Aim is compared without building: walls catch shots, and how many depends on the ground.
    const lowAim = await against({ skill: 0.05, trials: 5, noBuild: true }), highAim = await against({ skill: 0.95, trials: 5, noBuild: true });
    // The larger island has more open firing lanes; beginners remain below one hit in five.
    expect(lowAim.accuracy).toBeLessThan(0.2);
    expect(highAim.accuracy).toBeGreaterThan(lowAim.accuracy * 2);
    expect(high.built).toBeGreaterThan(low.built * 3);
  }, 120000);
});
