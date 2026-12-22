import { expect, test } from '@playwright/test';

const put = (page, at, yaw, pitch) => page.evaluate(([p, y, t]) => {
  const { player, follow } = window.webnite;
  player.teleport(p, y);
  Object.assign(follow, { pivot: null, yaw: y, pitch: t });
}, [at, yaw, pitch]);
const state = (page) => page.evaluate(() => window.webnite.player.state);

test('Q swings from the first bar and Space leaps off', async ({ page }) => {
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore' }).click();
  await page.getByRole('button', { name: 'Harbor' }).click();
  await page.getByRole('button', { name: 'Play' }).click();
  await put(page, [-12, 0, 42], 0, 0.63);
  await expect.poll(() => page.evaluate(() => window.webnite.game.aimAt.y)).toBeGreaterThan(12); // On the bar, not the tower behind it.
  await expect(page.locator('#dot')).toHaveClass('holds');
  await page.keyboard.press('KeyQ');
  await expect.poll(() => state(page), { intervals: [50] }).toBe('swing');
  await page.keyboard.press('Space');
  await expect.poll(() => state(page), { intervals: [50] }).toBe('air');
  expect(problems).toEqual([]);
});

test('C dives below the surface, the view changes and Space comes back up', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore' }).click();
  await page.getByRole('button', { name: 'Play' }).click();
  await put(page, [-20, -1, 50], 0, -0.2);
  const diving = () => page.evaluate(() => { const { player: p } = window.webnite; return `${p.state} ${p.swimming.diving}`; });
  await expect.poll(diving).toBe('swim false');
  await page.keyboard.down('KeyC');
  await expect.poll(() => page.evaluate(() => window.webnite.stage.under)).toBe(true);
  await expect(page.locator('#breath')).toBeVisible();
  await page.keyboard.up('KeyC');
  await page.keyboard.down('Space');
  await expect.poll(diving).toBe('swim false');
  await expect.poll(() => page.evaluate(() => window.webnite.stage.under)).toBe(false);
});
