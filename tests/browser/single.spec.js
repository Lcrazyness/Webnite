import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';

test('the one-file game starts a duel straight from disk', async ({ page }) => {
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('request', (r) => { if (r.url().startsWith('file:') && !r.url().endsWith('WEBNITE.html')) problems.push(r.url()); });
  await page.goto(pathToFileURL('playable/WEBNITE.html').href);
  await page.getByRole('button', { name: 'Ranked duel' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('#score-foe')).toContainText(/ [01]:\d\d/, { timeout: 60000 }); // The clock runs once the fight starts.
  expect(problems).toEqual([]);
});
