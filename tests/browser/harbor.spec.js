import { expect, test } from '@playwright/test';
import { lobby, playMode, watch } from './helpers.js';

const state = (page) => page.evaluate(() => window.webnite.player.state);
const phase = (page) => page.evaluate(() => `${window.webnite.duels.duel.phase} ${window.webnite.duels.duel.round}`);
const put = (page, at, yaw, pitch) => page.evaluate(([p, y, t]) => { const { player, mode } = window.webnite; player.teleport(p, y); Object.assign(mode.follow, { pivot: null, yaw: y, pitch: t }); }, [at, yaw, pitch]);

async function finish(page, loser) {
  for (let round = 1; round <= 2; round++) {
    await expect.poll(() => phase(page), { timeout: 60000 }).toBe(`fight ${round}`);
    await page.evaluate((w) => (w === 'you' ? window.webnite.player : window.webnite.duels.foe.player).hurt(999), loser);
  }
  await expect(page.locator('#result')).toBeVisible({ timeout: 60000 });
}

test('a duel can be won, and played again without a reload', async ({ page }) => {
  test.setTimeout(150_000);
  const problems = watch(page);
  await lobby(page);
  await playMode(page, 'casual');
  await finish(page, 'foe');
  await expect(page.locator('#result-title')).toHaveText('You won');
  expect((await page.evaluate(() => window.webnite.store.profile.progress)).level).toBeGreaterThan(1);
  await page.locator('#rematch').click();
  await expect.poll(() => phase(page), { timeout: 60000 }).toBe('fight 1');
  expect(problems).toEqual([]);
});

test('leaving a ranked duel early costs points', async ({ page }) => {
  await lobby(page);
  await page.evaluate(() => { const { store } = window.webnite; store.set({ ...store.profile, progress: { ...store.profile.progress, points: 110 } }); });
  await playMode(page, 'rankedDuel');
  await expect.poll(() => phase(page), { timeout: 60000 }).toBe('fight 1');
  await page.keyboard.press('Escape');
  await page.locator('#leave').click();
  await expect(page.locator('#play')).toBeVisible();
  expect(await page.evaluate(() => window.webnite.store.profile.progress.points)).toBeLessThan(110);
});

test('free practice: swing, leap, dive and move with the mouse', async ({ page }) => {
  const problems = watch(page);
  await lobby(page, { settings: { start: 'harbor' } });
  await playMode(page, 'explore');
  await put(page, [-12, 0, 42], 0, 0.63);
  await expect.poll(() => page.evaluate(() => window.webnite.mode.aimAt?.y)).toBeGreaterThan(12);
  await page.keyboard.press('KeyQ');
  await expect.poll(() => state(page), { intervals: [50] }).toBe('swing');
  await page.keyboard.press('Space');
  await expect.poll(() => state(page), { intervals: [50] }).toBe('air');
  await put(page, [-20, -1, 50], 0, -0.2);
  await expect.poll(() => state(page)).toBe('swim');
  await page.keyboard.down('KeyC');
  await expect(page.locator('#breath')).toBeVisible();
  await page.keyboard.up('KeyC');
  await put(page, [-12, 0, 42], 0, 0);
  await page.evaluate(() => { const { app, mode } = window.webnite; app.input.locked = true; app.input.lockedAt = 0; mode.follow.yaw = 1; for (let i = 0; i < 3; i++) window.dispatchEvent(new MouseEvent('mousemove', { movementX: 50, movementY: 0 })); });
  await expect.poll(() => page.evaluate(() => 1 - window.webnite.mode.follow.yaw)).toBeCloseTo(150 * 0.0022, 3);
  expect(problems).toEqual([]);
});
