import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';

test('the one-file game starts a battle royale straight from disk', async ({ page }) => {
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('request', (r) => { if (r.url().startsWith('file:') && !r.url().endsWith('WEBNITE.html')) problems.push(r.url()); });
  await page.goto(pathToFileURL('playable/WEBNITE.html').href);
  await expect(page.locator('#play')).toBeVisible({ timeout: 60000 });
  expect(await page.evaluate(() => document.fonts.check('italic 900 20px "Barlow Condensed"'))).toBe(true);
  await page.locator('#play').click();
  await expect(page.locator('#rhud')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('#rhud')).toContainText('100');
  expect(problems).toEqual([]);
});
