import { expect, test } from '@playwright/test';
import { lobby, watch } from './helpers.js';

test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

const me = (page, read) => page.evaluate(`(() => { const { player: p, match: m, mode, app } = window.webnite; return ${read}; })()`);
const middle = async (page, what) => { const b = await page.locator(what).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };

/** Fingers that can be down at the same time. */
async function fingers(page) {
  const wire = await page.context().newCDPSession(page), down = {};
  const send = (type) => wire.send('Input.dispatchTouchEvent', { type, touchPoints: Object.values(down) });
  const hand = {
    async down(id, x, y) { down[id] = { x, y, id }; await send('touchStart'); },
    async move(id, x, y) { down[id] = { x, y, id }; await send('touchMove'); },
    async up(id) { delete down[id]; await send('touchEnd'); },
    async tap(what) { await expect(page.locator(what)).toBeVisible(); await hand.down(9, ...(await middle(page, what))); await page.waitForTimeout(120); await hand.up(9); await page.waitForTimeout(150); },
    async hold(what, ms = 700) { await expect(page.locator(what)).toBeVisible(); await hand.down(9, ...(await middle(page, what))); await page.waitForTimeout(ms); await hand.up(9); await page.waitForTimeout(150); },
  };
  return hand;
}
async function start(page, options) {
  // A real full screen cannot be resized by the test.
  await page.addInitScript(() => { Element.prototype.requestFullscreen = undefined; Element.prototype.webkitRequestFullscreen = undefined; });
  await lobby(page);
  await page.evaluate((o) => window.webnite.app.launch(o), options);
  await expect.poll(() => me(page, 'app.playing && !app.launching'), { timeout: 60000 }).toBe(true);
  return fingers(page);
}

test('a battle royale played with fingers', async ({ page }) => {
  test.setTimeout(240_000);
  const problems = watch(page), hand = await start(page, { kind: 'royale', mode: 'solo', seed: 3 });
  await expect(page.locator('#touch')).toBeVisible();

  // Leave the airship with the prompt, open the glider with the jump button.
  await page.evaluate(() => { window.webnite.match.clock = 0.01; });
  await expect.poll(() => me(page, 'm.ship?.time > 5'), { timeout: 40000 }).toBe(true);
  await hand.tap('.prompt');
  await expect.poll(() => me(page, 'p.aboard')).toBe(false);
  await expect.poll(() => me(page, 'p.state')).toBe('dive');
  await hand.tap('.tb.jump');
  await expect.poll(() => me(page, 'p.state')).toBe('glide');

  await page.evaluate(() => {
    const { match, player } = window.webnite;
    for (let i = 0; i < 60 * 90 && player.state !== 'ground'; i++) { window.webnite.mode.step(); player.safe = true; }
    window.webnite.mode.follow.yaw = 0; player.teleport([-36, match.island.terrain.at(-36, 350) + 0.2, 350], 0);
    player.inventory.slots.fill(null); player.inventory.add({ kind: 'gun', type: 'ar', rarity: 1, ammo: 20 }); player.inventory.mats.wood = 100; match.select(player, 1);
  });
  await page.waitForTimeout(1500);

  // Run and look at the same time.
  const from = await me(page, 'p.position.z'), yaw = await me(page, 'mode.follow.yaw');
  await hand.down(1, 120, 290); await hand.move(1, 120, 200);
  await expect.poll(() => me(page, 'p.sprinting')).toBe(true);
  await hand.down(2, 560, 150); await hand.move(2, 610, 150);
  await expect.poll(() => me(page, 'mode.follow.yaw')).not.toBe(yaw);
  await expect.poll(() => me(page, 'p.position.z')).toBeGreaterThan(from + 1);
  await hand.up(2); await hand.up(1);
  await expect.poll(() => me(page, 'Math.hypot(p.velocity?.x ?? 0, p.velocity?.z ?? 0) < 0.2')).toBe(true);

  await hand.down(3, ...(await middle(page, '.tb.fire')));
  await expect.poll(() => me(page, 'p.weapon.ammo')).toBeLessThan(20);
  await hand.up(3);
  await hand.tap('.tb.aim'); await expect.poll(() => me(page, 'p.aiming')).toBe(true); await hand.tap('.tb.aim');
  await hand.tap('.tb.crouch'); await expect.poll(() => me(page, 'p.crouched')).toBe(true); await hand.tap('.tb.crouch');

  // One tap on a piece builds it.
  await page.evaluate(() => { const { mode } = window.webnite; mode.follow.pitch = 0; });
  await hand.tap('.tb.build'); await hand.tap('.tb.wall');
  await expect.poll(() => me(page, 'mode.tally.built')).toBeGreaterThan(0);
  await hand.tap('.tb.build');

  // A tap on the prompt opens a chest.
  await page.evaluate(() => { const { match, player, mode } = window.webnite, c = match.chests.find((x) => !x.open && x.kind === 'chest'); window.chest = c; mode.follow.yaw = c.yaw + Math.PI; player.teleport([c.x + Math.sin(c.yaw) * 1.2, c.y + 0.3, c.z + Math.cos(c.yaw) * 1.2], c.yaw + Math.PI); });
  await page.waitForTimeout(1500);
  await hand.hold('.prompt');
  await expect.poll(() => page.evaluate(() => window.chest.open)).toBe(true);

  // Drive off and get out.
  await page.evaluate(() => { const { match, player, mode } = window.webnite, v = match.vehicles.all.find((o) => o.kind === 'car'); window.car = v; mode.follow.yaw = v.yaw; player.teleport([v.x + Math.cos(v.yaw) * 1.8, v.y + 0.5, v.z - Math.sin(v.yaw) * 1.8], v.yaw); });
  await page.waitForTimeout(1500);
  await hand.tap('.prompt');
  await expect.poll(() => me(page, '!!p.vehicle')).toBe(true);
  await hand.down(1, 120, 290); await hand.move(1, 120, 200);
  await expect.poll(() => page.evaluate(() => Math.abs(window.car.speed))).toBeGreaterThan(3);
  await hand.up(1);
  await hand.tap('.prompt');
  await expect.poll(() => me(page, '!!p.vehicle')).toBe(false);

  // Map, inventory and pause open and close.
  await hand.tap('.mini canvas'); await expect(page.locator('.bigmap')).toBeVisible(); await page.locator('.bigmap .btn').tap(); await expect(page.locator('.bigmap')).toBeHidden();
  await hand.tap('.tb.bag'); await expect(page.locator('.bagsheet')).toBeVisible(); await page.locator('.bagsheet').getByRole('button', { name: 'Close' }).tap();
  await hand.tap('.tb.pause'); await expect(page.locator('#pause')).toBeVisible(); await page.locator('#pause').getByRole('button', { name: 'Resume' }).tap();

  // Upright, the match waits.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#sideways')).toBeVisible(); await expect.poll(() => me(page, 'app.paused')).toBe(true);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('#sideways')).toBeHidden(); await expect.poll(() => me(page, 'app.paused')).toBe(false);

  await page.evaluate(() => { const { player } = window.webnite; player.safe = false; player.hurt(999, { how: 'storm', pierce: true }); });
  await expect(page.locator('#summary')).toBeVisible({ timeout: 40000 });
  await page.screenshot({ path: '/tmp/w_sum.png' });
  await page.locator('#summary').getByRole('button', { name: 'Spectate' }).tap();
  await expect(page.locator('.watch')).toBeVisible();
  await page.screenshot({ path: '/tmp/w_watch.png' });
  expect(problems).toEqual([]);
});

test('objective modes keep touch controls', async ({ page }) => {
  const problems = watch(page), hand = await start(page, { kind: 'royale', mode: 'rally', seed: 3 });
  await expect(page.locator('#touch')).toBeVisible();
  await expect.poll(() => me(page, 'm.phase')).toBe('play');
  expect(await me(page, '!!p.vehicle')).toBe(true);
  await hand.tap('.tb.pause');
  await expect(page.locator('#pause')).toBeVisible();
  await page.locator('#pause').getByRole('button', { name: 'Resume' }).tap();
  await expect(page.locator('#pause')).toBeHidden();
  expect(problems).toEqual([]);
});

test('the harbor duel has touch controls', async ({ page }) => {
  const problems = watch(page), hand = await start(page, { kind: 'duel', ranked: false });
  await expect(page.locator('.tb.fire')).toBeVisible({ timeout: 40000 }); await expect(page.locator('.tb.grapple')).toBeVisible();
  await hand.down(1, 120, 290); await hand.move(1, 120, 200); await page.waitForTimeout(800); await page.screenshot({ path: '/tmp/w_duel.png' }); await hand.up(1);
  expect(problems).toEqual([]);
});

test('touch buttons keep keyboard activation out of game keys', async ({ page }) => {
  test.setTimeout(90_000);
  const problems = watch(page);
  await start(page, { kind: 'duel', ranked: false });
  const crouch = page.locator('.tb.crouch');
  await expect(crouch).toBeVisible();
  await crouch.focus();
  await page.evaluate(() => { const held = window.webnite.app.input.held; held.delete('crouch'); held.delete('jump'); });
  await page.keyboard.down('Space');
  await expect.poll(() => page.evaluate(() => { const held = window.webnite.app.input.held; return held.has('crouch') && !held.has('jump'); })).toBe(true);
  await page.keyboard.up('Space');
  expect(problems).toEqual([]);
});

test('every menu page fits a phone', async ({ page }) => {
  await lobby(page);
  for (const [width, height] of [[844, 390], [667, 375], [390, 844]]) {
    await page.setViewportSize({ width, height });
    for (const tab of ['shop', 'locker', 'pass', 'quests', 'career', 'settings', 'play']) {
      await page.locator(`[data-tab="${tab}"]`).tap();
      expect(await page.evaluate(() => document.querySelector('.page').getBoundingClientRect().right - innerWidth), `${tab} at ${width}`).toBeLessThan(2);
    }
    const play = await page.locator('#play').boundingBox();
    expect(play.y + play.height).toBeLessThanOrEqual(height);
  }
});
