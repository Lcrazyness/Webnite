import { expect, test } from '@playwright/test';
import { lobby, playMode, watch } from './helpers.js';

test('low detail mode switches on and off in the middle of a match', async ({ page }) => {
  test.setTimeout(180_000);
  const problems = watch(page);
  await lobby(page, { settings: { detail: 2, shadows: 1 } });
  await playMode(page, 'solo');
  const drawn = async () => { await page.waitForTimeout(2500); return page.evaluate(() => { const { app } = window.webnite, { view, stage } = app; return { triangles: stage.renderer.info.render.triangles, grass: view.meadow.group.visible, clouds: view.clouds.visible, shadow: stage.sun.castShadow }; }); };
  await page.evaluate(() => { const { mode, match, player } = window.webnite; match.clock = 999; player.safe = true; mode.follow.yaw = 0; player.teleport([-36, match.island.terrain.at(-36, 350) + 0.2, 350], 0); });
  const before = await drawn();
  expect(before).toMatchObject({ grass: true, clouds: true, shadow: true });

  await page.evaluate(() => window.webnite.app.pause());
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Video' }).click();
  await page.locator('#set-lowDetail').check();
  await expect(page.locator('#set-shadows')).toBeDisabled();
  await page.screenshot({ path: 'test-results/low-detail.png' });
  await page.evaluate(() => window.webnite.app.resume());
  const low = await drawn();
  expect(low).toMatchObject({ grass: false, clouds: false, shadow: false });
  expect(low.triangles).toBeLessThan(before.triangles * 0.6);

  await page.evaluate(() => { const { app, settings } = window.webnite; settings.lowDetail = false; app.changed(); });
  expect(await drawn()).toMatchObject({ grass: true, clouds: true, shadow: true });
  expect(problems).toEqual([]);
});
