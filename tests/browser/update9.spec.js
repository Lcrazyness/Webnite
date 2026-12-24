import { expect, test } from '@playwright/test';
import { lobby, playMode, watch } from './helpers.js';

test('custom duel teams: edit, fight, damage numbers and the career page', async ({ page }) => {
  test.setTimeout(180_000);
  const problems = watch(page);
  await lobby(page, { settings: { mode: 'custom' } });
  await page.locator('#teams').click();
  await page.locator('[data-action=add-foes]').click();
  await page.locator('[data-action=add-mates]').click();
  await page.locator('[data-bot=foes0] select').nth(2).selectOption('pump');
  await page.locator('.teamspage header select').first().selectOption('1');
  await expect(page.locator('.teamspage h1').first()).toHaveText('Custom duel, 3 v 3');
  await page.locator('#fight').click();
  await expect.poll(() => page.evaluate(() => window.webnite.duels?.duel?.phase), { timeout: 90000 }).toBe('fight');
  expect(await page.evaluate(() => window.webnite.duels.bots[0].actor.player.weapon.spec.type)).toBe('pump');
  await page.evaluate(() => { const { duels, player } = window.webnite; duels.bots[0].actor.player.hurt(20, { from: player, head: true }); });
  await expect(page.locator('#floats .dmg').first()).toHaveText('20');
  await page.evaluate(() => { const { duels, player } = window.webnite; for (const p of duels.duel.sides[1]) p.hurt(999, { from: player }); });
  await expect(page.locator('#result-title')).toHaveText('Your team won', { timeout: 60000 });
  await page.locator('#to-menu').click();
  await page.locator('[data-tab=career]').click();
  await page.locator('.views [data-mode=custom]').click();
  await expect(page.locator('#career-elims')).toHaveText('3');
  await expect(page.locator('.history .won')).toHaveCount(1);
  expect(problems).toEqual([]);
});

test('high detail mode and culling switch during a match', async ({ page }) => {
  test.setTimeout(240_000);
  const problems = watch(page);
  await lobby(page, { settings: { detail: 1, shadows: 0, resolution: 0.5 } });
  await playMode(page, 'solo');
  await page.evaluate(() => { const { mode, match, player } = window.webnite; match.clock = 999; player.safe = true; mode.follow.yaw = 0; player.teleport([-36, match.island.terrain.at(-36, 350) + 0.2, 350], 0); });
  const triangles = async (culling) => { await page.evaluate((on) => { const { app, settings } = window.webnite; settings.culling = on; app.changed(); }, culling); await page.waitForTimeout(6000); return page.evaluate(() => window.webnite.app.stage.renderer.info.render.triangles); };
  const all = await triangles(false), fewer = await triangles(true);
  expect(fewer).toBeLessThan(all * 0.9);
  await page.evaluate(() => { const { app, settings } = window.webnite; settings.highDetail = true; app.changed(); });
  await expect.poll(() => page.evaluate(() => !!window.webnite.app.stage.lens), { timeout: 60000 }).toBe(true);
  await page.waitForTimeout(4000);
  await page.evaluate(() => { const { app, settings } = window.webnite; settings.highDetail = false; app.changed(); });
  await expect.poll(() => page.evaluate(() => !!window.webnite.app.stage.lens)).toBe(false);
  await page.waitForTimeout(2000);
  expect(problems).toEqual([]);
});


test('render distance limits visuals without pausing player simulation', async ({ page }) => {
  const problems = watch(page);
  await lobby(page, { settings: { renderDistance: 1, detail: 2 } });
  await playMode(page, 'solo');
  const before = await page.evaluate(() => ({
    ticks: window.webnite.match.sim.ticks,
    players: window.webnite.match.players.length,
    bots: window.webnite.match.players.filter((p) => p.brain).length,
    sceneryScale: window.webnite.mode.view.near,
  }));
  await page.waitForTimeout(1800);
  const after = await page.evaluate(() => ({
    ticks: window.webnite.match.sim.ticks,
    players: window.webnite.match.players.length,
    bots: window.webnite.match.players.filter((p) => p.brain).length,
    sceneryScale: window.webnite.mode.view.near,
  }));
  expect(before.sceneryScale).toBeCloseTo(0.35, 5);
  expect(after.ticks).toBeGreaterThan(before.ticks);
  expect(after.players).toBe(before.players);
  expect(after.bots).toBe(before.bots);
  expect(problems).toEqual([]);
});


test('P toggles first-person view without interrupting the match', async ({ page }) => {
  const problems = watch(page);
  await lobby(page);
  await playMode(page, 'solo');
  expect(await page.evaluate(() => window.webnite.mode.follow.firstPerson)).toBe(false);
  await page.waitForFunction(() => window.webnite.match?.ship?.time > 3, null, { timeout: 60000 });
  await page.evaluate(() => { const { match, player, app } = window.webnite, { places, terrain } = app.view.island, at = places.find((q) => q.id === 'village'), x = at.x + 14, z = at.z - 18; match.jump(player); player.teleport([x, terrain.at(x, z) + 0.3, z], 0); player.state = 'ground'; player.health.protected = true; });
  const before = await page.evaluate(() => window.webnite.match.sim.ticks);
  await page.keyboard.press('KeyP');
  await expect.poll(() => page.evaluate(() => window.webnite.mode.follow.firstPerson)).toBe(true);
  await expect.poll(() => page.evaluate(() => {
    const actor = window.webnite.mode.you, { view } = actor;
    if (!view?.ready) return false;
    // The arms and what they hold are drawn on their own, inside the picture; the body only throws a shadow.
    const at = view.held.position;
    return view.held.visible && view.arms.meshes.every((m) => m.geometry.index.count > 0) && Math.abs(at.y) < at.z && Math.abs(at.x) < at.z
      && actor.salvager.bodyMeshes.every((m) => !m.visible || !m.material.colorWrite);
  }), { timeout: 15000 }).toBe(true);
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => window.webnite.match.sim.ticks)).toBeGreaterThan(before);
  await page.keyboard.press('KeyP');
  await expect.poll(() => page.evaluate(() => window.webnite.mode.follow.firstPerson)).toBe(false);
  expect(await page.evaluate(() => {
    const actor = window.webnite.mode.you;
    return !actor.view && actor.salvager.bodyMeshes.every((m) => m.visible && m.material.colorWrite) && actor.gun.parent === actor.salvager.model;
  })).toBe(true);
  expect(problems).toEqual([]);
});
