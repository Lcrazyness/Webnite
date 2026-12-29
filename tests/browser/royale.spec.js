import { expect, test } from '@playwright/test';
import { lobby, playMode, until, watch } from './helpers.js';

/** Skip the wait and the flight; land somewhere without waiting for slow frames. */
const land = (page) => page.evaluate(() => {
  const { match, mode, player } = window.webnite;
  match.clock = Math.min(match.clock, 0.1);
  for (let i = 0; i < 60 * 90 && (match.phase === 'wait' || player.aboard || player.state !== 'ground'); i++) { if (match.ship?.time > 5 && player.aboard) match.jump(player); mode.step(); player.safe = true; }
  return player.state;
});
const me = (page, read) => page.evaluate(`(() => { const p = window.webnite.player, m = window.webnite.match; return ${read}; })()`);

test('a solo match from the Play button to the results and back', async ({ page }) => {
  test.setTimeout(180_000);
  const problems = watch(page);
  await lobby(page);
  await playMode(page, 'solo');
  await expect(page.locator('#rhud')).toBeVisible();
  expect(await me(page, 'm.players.length')).toBe(100);
  expect(await me(page, 'm.players.filter((o) => o.brain).length')).toBe(99);
  expect(await land(page)).toBe('ground');

  // A chest opens with E and drops things.
  await page.evaluate(() => { const { match, player } = window.webnite, c = match.chests.find((x) => !x.open && x.kind === 'chest'); window.chest = c; player.teleport([c.x + Math.sin(c.yaw) * 1.2, c.y + 0.3, c.z + Math.cos(c.yaw) * 1.2], c.yaw + Math.PI); });
  await page.keyboard.down('KeyE');
  await expect.poll(() => page.evaluate(() => window.chest.open), { timeout: 40000 }).toBe(true);
  await page.keyboard.up('KeyE');

  // A gun fires and its count on the HUD is the real one.
  await page.evaluate(() => { const { match, player } = window.webnite; player.inventory.slots.fill(null); player.inventory.slots[0] = { kind: 'gun', type: 'ar', rarity: 1, ammo: 30 }; player.inventory.slots[1] = null; player.inventory.mats.wood = 100; match.select(player, 1); });
  await page.mouse.move(300, 200);
  await page.mouse.down();
  await expect.poll(() => me(page, 'p.inventory.slots[0].ammo')).toBeLessThan(30);
  await page.mouse.up();

  // Building places a piece.
  await page.evaluate(() => { const { match, player, mode } = window.webnite, v = match.vehicles.all.find((o) => o.kind === 'car'); player.teleport([v.x + Math.sin(v.yaw) * 6, v.y + 0.5, v.z + Math.cos(v.yaw) * 6], v.yaw); mode.follow.yaw = v.yaw; });
  await page.waitForTimeout(1500);
  await page.keyboard.press('KeyQ', { delay: 200 });
  await page.waitForTimeout(500);
  await page.mouse.down();
  // Counted in pieces: wood from the chest can be picked up in between.
  await expect.poll(() => page.evaluate(() => window.webnite.mode.tally.built)).toBeGreaterThan(0);
  await page.mouse.up();
  await page.keyboard.press('Digit1', { delay: 200 });

  // The map and inventory open and close.
  await page.keyboard.press('KeyM', { delay: 200 });
  await expect.poll(() => page.evaluate(() => window.webnite.mode.panel)).toBeTruthy();
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => window.webnite.mode.panel)).toBeFalsy();

  await page.evaluate(() => { const { match, player } = window.webnite; player.safe = false; player.hurt(1e3, { from: match.living.find((o) => o.brain), how: 'ar', distance: 20 }); });
  await expect(page.locator('#summary')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('#sum-replay')).toBeVisible();
  await page.locator('#sum-replay').click();
  await expect(page.locator('.replay-map')).toBeVisible();
  await expect(page.locator('.replay-side')).toContainText('Accuracy');
  await page.locator('[data-tab="play"]').click();
  await expect(page.locator('#play')).toBeVisible();
  expect(await page.evaluate(() => window.webnite.store.profile.history.length)).toBe(1);
  expect(problems).toEqual([]);
});

test('squads: drive a car, get knocked, be revived', async ({ page }) => {
  test.setTimeout(180_000);
  const problems = watch(page);
  await lobby(page);
  await playMode(page, 'squads');
  expect(await me(page, 'm.players.filter((o) => o.team === p.team).length')).toBe(4);
  await land(page);
  await page.evaluate(() => { const { match, player } = window.webnite, v = match.vehicles.all.find((o) => o.kind === 'car' && !o.broken); player.teleport([v.x + Math.cos(v.yaw) * 2, v.y + 0.6, v.z - Math.sin(v.yaw) * 2], v.yaw); });
  await page.waitForTimeout(800);
  await until(page, 'KeyE', () => !!window.webnite.player.vehicle);
  await page.keyboard.down('KeyW');
  await expect.poll(() => me(page, 'p.vehicle?.speed ?? 0'), { timeout: 40000 }).toBeGreaterThan(4);
  await page.keyboard.up('KeyW');
  await until(page, 'KeyE', () => !window.webnite.player.vehicle);
  await page.evaluate(() => { const { match, player } = window.webnite; player.safe = false; player.hurt(1e3, { from: match.living.find((o) => o.team !== player.team), how: 'ar', distance: 20 }); });
  await expect.poll(() => me(page, 'p.knocked && !p.out')).toBe(true);
  await page.evaluate(() => { const { player } = window.webnite; player.revive(); player.safe = true; });
  await expect.poll(() => me(page, 'p.knocked')).toBeFalsy();
  // Leave in the middle of the match.
  await page.keyboard.press('Escape');
  await page.locator('#leave').click();
  await expect(page.locator('#play')).toBeVisible();
  expect(problems).toEqual([]);
});
