import { expect, test } from '@playwright/test';
import { lobby, playMode, watch } from './helpers.js';

test('rally results and replays keep the completed course', async ({ page }) => {
  test.setTimeout(180_000);
  const problems = watch(page);
  await lobby(page);
  await playMode(page, 'rally');
  await expect.poll(() => page.evaluate(() => window.webnite.match.phase)).toBe('play');
  await page.evaluate(() => {
    const { match, player } = window.webnite, vehicle = player.vehicle;
    for (const checkpoint of match.objective.course) {
      vehicle.x = checkpoint.x; vehicle.z = checkpoint.z;
      match.objective.step(0.1);
    }
  });
  await expect(page.locator('#summary')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('#summary')).toContainText('5 checkpoints');
  await page.locator('#sum-replay').click();
  await expect(page.locator('.replay-map')).toBeVisible();
  await expect(page.locator('.replay-side')).toContainText('5 checkpoints');
  await expect(page.locator('.replay-events')).toContainText('finished the rally');
  expect(problems).toEqual([]);
});

for (const mode of ['gunGame', 'beacon', 'rally']) {
  test(`${mode} launches with its objective and bots`, async ({ page }) => {
    test.setTimeout(180_000);
    const problems = watch(page);
    await lobby(page);
    await playMode(page, mode);
    await expect(page.locator('#rhud')).toBeVisible();
    const state = await page.evaluate(() => {
      const { match, player } = window.webnite;
      return { mode: match.modeId, players: match.players.length, bots: match.players.filter((p) => p.brain).length, weapon: player.weapon.item?.type ?? null, vehicle: !!player.vehicle, beacons: match.objective?.beacons?.length ?? 0, checkpoints: match.objective?.course?.length ?? 0 };
    });
    expect(state.mode).toBe(mode);
    expect(state.players).toBeGreaterThan(1);
    expect(state.bots).toBe(state.players - 1);
    if (mode === 'gunGame') expect(state.weapon).toBe('pistol');
    if (mode === 'beacon') expect(state.beacons).toBe(3);
    if (mode === 'rally') { expect(state.vehicle).toBe(true); expect(state.checkpoints).toBeGreaterThan(2); }
    expect(problems).toEqual([]);
  });
}
