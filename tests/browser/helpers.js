import { expect } from '@playwright/test';

/** Collect anything the browser complains about, apart from software-rendering notices. */
export function watch(page) {
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GL Driver Message/.test(m.text())) problems.push(m.text()); });
  return problems;
}

/** Open the lobby with light graphics settings, and optionally a changed saved profile. */
export async function lobby(page, { settings = {} } = {}) {
  await page.addInitScript((s) => { try { localStorage['webnite.settings'] ??= JSON.stringify({ resolution: 0.5, shadows: 0, ...s }); } catch { /* Blocked on purpose in one test. */ } }, settings);
  await page.goto('/');
  await expect(page.locator('#play')).toBeVisible({ timeout: 60000 });
}

/** Pick a mode in the chooser and press Play, as a person would. */
export async function playMode(page, mode) {
  await page.locator('#mode').click();
  await page.locator(`[data-mode="${mode}"]`).click();
  await page.locator('#play').click();
  await expect.poll(() => page.evaluate(() => window.webnite.app.playing && !window.webnite.app.launching), { timeout: 60000 }).toBe(true);
}

/** Press a key until something happens; one tap can fall between two slow frames. */
export async function until(page, key, test) {
  await expect.poll(async () => { await page.keyboard.press(key, { delay: 150 }); return page.evaluate(test); }, { timeout: 40000 }).toBeTruthy();
}
