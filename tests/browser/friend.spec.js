import { expect, test } from '@playwright/test';
import { lobby, watch } from './helpers.js';

const get = (page, f) => page.evaluate(f);
async function seat(browser, name) {
  const context = await browser.newContext({ viewport: { width: 640, height: 400 } }), page = await context.newPage(), problems = watch(page);
  await page.addInitScript((n) => { try { localStorage['webnite.profile'] ??= JSON.stringify({ version: 1, name: n }); } catch { /* Not needed. */ } }, name);
  await lobby(page, { settings: { lowDetail: true, resolution: 0.4 } });
  await page.evaluate(() => { document.querySelector('#friends').click(); });
  return { page, problems, context };
}

test('two friends meet by code, duel, play again and leave', async ({ browser }) => {
  test.setTimeout(400_000);
  const a = await seat(browser, 'Ada'), b = await seat(browser, 'Ben');
  await a.page.locator('#make-room').click();
  await expect(a.page.locator('#room-code')).toHaveText(/^[A-Z2-9]{5}$/);
  const code = await a.page.locator('#room-code').textContent();
  await expect(a.page.locator('#start-room')).toBeDisabled();

  // A wrong code says so and lets you try again.
  await b.page.locator('#room-input').fill('zzzzz');
  await b.page.locator('#join-room').click();
  await expect(b.page.locator('#room-state')).toContainText('No room has that code');
  await b.page.locator('#room-input').fill(code.toLowerCase());
  await b.page.locator('#join-room').click();
  await expect(b.page.locator('.people')).toContainText('Ada');
  await expect(a.page.locator('.people')).toContainText('Ben');
  await a.page.locator('.terms select').nth(1).selectOption('1');
  await expect(b.page.locator('.terms select').nth(1)).toHaveValue('1');
  if (process.env.SHOTS) { await a.page.screenshot({ path: `${process.env.SHOTS}/room.png` }); }

  await a.page.locator('#start-room').click();
  for (const { page } of [a, b]) await expect.poll(() => get(page, () => window.webnite.duels?.duel?.phase), { timeout: 120000 }).toBe('fight');

  // Each sees the other where they really are.
  await get(b.page, () => { window.webnite.player.teleport([97, 0, 14], 0); });
  await expect.poll(() => get(a.page, () => { const p = window.webnite.app.harbor.friend.player.position; return Math.hypot(p.x - 97, p.z - 14) < 0.3; })).toBe(true);
  await expect(a.page.locator('#score-foe')).toContainText('Ben');

  // The menu does not stop the match.
  await b.page.keyboard.press('Escape');
  await expect(b.page.locator('#pause')).toContainText('The match goes on');
  const ticks = await get(b.page, () => window.webnite.app.harbor.sim.ticks);
  await expect.poll(() => get(b.page, () => window.webnite.app.harbor.sim.ticks)).toBeGreaterThan(ticks + 10);
  await b.page.locator('#resume').click();
  if (process.env.SHOTS) { await get(a.page, () => { const w = window.webnite; w.player.teleport([103, 0, 14], 0); w.mode.follow.yaw = -Math.PI / 2; }); await a.page.waitForTimeout(1500); await a.page.screenshot({ path: `${process.env.SHOTS}/fight.png` }); }

  // The guest wins the round, so the whole duel.
  await get(b.page, () => { const { mode, player } = window.webnite, foe = mode.friend.player; const t = setInterval(() => { if (!foe.alive || !mode.online.active) return clearInterval(t); foe.hurt(20, { from: player, head: false }); }, 200); });
  await expect(b.page.locator('#result-title')).toHaveText('You won', { timeout: 60000 });
  await expect(a.page.locator('#result-title')).toHaveText('You lost', { timeout: 60000 });
  await expect(b.page.locator('#result-score')).toHaveText('1 to 0 against Ada');

  // Another match needs both.
  await b.page.locator('#rematch').click();
  await expect(b.page.locator('#rematch')).toHaveText('Waiting for Ada');
  await expect(a.page.locator('#result-next')).toHaveText('Ben wants a rematch.');
  if (process.env.SHOTS) await a.page.screenshot({ path: `${process.env.SHOTS}/result.png` });
  await a.page.locator('#rematch').click();
  for (const { page } of [a, b]) await expect.poll(() => get(page, () => window.webnite.duels.id === 2 && window.webnite.duels.duel?.phase), { timeout: 120000 }).toBe('fight');

  // Leaving mid-match ends it for the other one, without a result.
  await b.page.keyboard.press('Escape');
  await b.page.locator('#leave').click();
  await expect(a.page.locator('.modal')).toContainText('Ben left the match');
  await a.page.locator('.modal .yellow').click();
  await expect(a.page.locator('#room-code')).toHaveText(code);
  await b.page.locator('#leave-room').click();
  await expect(a.page.locator('#room-state')).toContainText('Waiting for your friend');
  expect(await get(b.page, () => { const { stats } = window.webnite.store.profile; return [stats['online.matches'], stats['online.wins']]; })).toEqual([1, 1]);
  console.log('line:', await get(a.page, () => String(window.webnite.app.room.link.ping)));
  expect([...a.problems, ...b.problems]).toEqual([]);
  await a.context.close(); await b.context.close();
});
