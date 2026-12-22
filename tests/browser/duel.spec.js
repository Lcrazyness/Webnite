import { expect, test } from '@playwright/test';

const phase = (page) => page.evaluate(() => window.webnite.duels.duel?.phase);
const fell = (page, who) => page.evaluate((w) => (w === 'you' ? window.webnite.player : window.webnite.duels.foe.player).hurt(999), who);
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('webnite.progress')));
const fight = (page) => expect.poll(() => phase(page), { timeout: 60000 }).toBe('fight');

async function finish(page, loser) {
  for (let round = 1; round <= 2; round++) {
    await expect.poll(() => page.evaluate(() => { const d = window.webnite.duels.duel; return `${d.phase} ${d.round}`; }), { timeout: 60000 }).toBe(`fight ${round}`);
    await fell(page, loser);
  }
  await expect(page.locator('#result')).toBeVisible({ timeout: 60000 });
}

test('a casual duel can be won, saves the level and plays again without a reload', async ({ page }) => {
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('/');
  await page.getByLabel('Opponent').selectOption('juno');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('#score-foe')).toContainText('Juno Amadi, Deckhand');
  await finish(page, 'foe');
  await expect(page.locator('#result-title')).toHaveText('You won');
  await expect(page.locator('#result-rank')).toBeHidden();
  expect((await saved(page)).level).toBe(2);
  await page.getByRole('button', { name: 'Play again' }).click();
  await fight(page);
  expect(problems).toEqual([]);
});

test('ranked can be lost, and leaving early costs points', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('webnite.progress', JSON.stringify({ level: 3, xp: 0, points: 110, wins: 0, losses: 0 })));
  await page.reload();
  await page.getByRole('button', { name: 'Ranked duel' }).click();
  await expect(page.locator('#title-note')).toContainText('Copper 10 of 100');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await finish(page, 'you');
  await expect(page.locator('#result-title')).toHaveText('You lost');
  await expect(page.locator('#result-rank')).toContainText('Dropped to Driftwood');
  await page.getByRole('button', { name: 'Play again' }).click();
  await fight(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'lose this ranked duel' }).click();
  await expect(page.locator('#title-note')).toContainText('Driftwood 70 of 100');
  // Closing the page mid-duel counts too, once.
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await fight(page);
  await page.reload();
  await expect(page.locator('#title-note')).toContainText('Driftwood 50 of 100');
  await page.reload();
  await expect(page.locator('#title-note')).toContainText('Driftwood 50 of 100');
});

test('left button shoots and R reloads', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await fight(page);
  const ammo = () => page.evaluate(() => window.webnite.player.weapon.ammo);
  await page.mouse.move(400, 200);
  await page.mouse.down();
  await expect.poll(ammo).toBeLessThan(25);
  await page.mouse.up();
  await page.keyboard.down('KeyR');
  await expect.poll(ammo).toBe(30);
  await page.keyboard.up('KeyR');
});
