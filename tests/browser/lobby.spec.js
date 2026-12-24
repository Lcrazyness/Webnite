import { expect, test } from '@playwright/test';
import { lobby, watch } from './helpers.js';

const profile = (page) => page.evaluate(() => window.webnite.store.profile);
const give = (page, change) => page.evaluate((c) => { const { store } = window.webnite; store.set({ ...store.profile, ...c }); }, change);

test('every page opens without complaints', async ({ page }) => {
  const problems = watch(page);
  await lobby(page);
  for (const [tab, title] of [['locker', 'Outfits'], ['shop', 'Item shop'], ['pass', 'Season 1'], ['quests', 'Daily quests'], ['career', 'All modes'], ['settings', 'Settings']]) {
    await page.locator(`[data-tab="${tab}"]`).click();
    await expect(page.getByRole('heading', { name: title }).first()).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('#play')).toBeVisible();
  expect(problems).toEqual([]);
});

test('only one character is owned at first; another can be bought, worn and kept', async ({ page }) => {
  await lobby(page);
  const start = await profile(page);
  expect(start.owned.filter((id) => /odile|juno|tobin|bartholomew/.test(id)).length).toBe(1);
  await page.locator('[data-tab="shop"]').click();
  const id = await page.locator('.grid.big .card').first().getAttribute('data-item');
  await expect(page.locator('[data-bundle="skip-bundle"]')).toContainText('5,000');
  await page.locator('.grid.big .card').first().click();
  // Too poor: it says so and sells nothing.
  await page.getByRole('button', { name: /^Buy/ }).click();
  await expect(page.getByText('Not enough Cogs')).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();
  await give(page, { cogs: 5000 });
  await page.locator('aside').getByRole('button', { name: /^Buy/ }).click();
  await page.locator('.modal').getByRole('button', { name: /^Buy for/ }).click();
  await expect.poll(async () => (await profile(page)).owned).toContain(id);
  expect((await profile(page)).cogs).toBeLessThan(5000);
  await page.locator('aside').getByRole('button', { name: /^Equip|^Wear/ }).click();
  await expect.poll(async () => (await profile(page)).equipped.outfit).toBe(id);
  await page.reload();
  await expect(page.locator('#play')).toBeVisible({ timeout: 60000 });
  expect((await profile(page)).equipped.outfit).toBe(id);
});

test('matchmaking can be cancelled, by button and by Escape', async ({ page }) => {
  await lobby(page);
  await page.locator('#play').click();
  await page.locator('#cancel').click();
  await expect(page.locator('#play')).toBeVisible();
  await page.locator('#play').click();
  await expect(page.locator('#cancel')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#play')).toBeVisible();
  expect(await page.evaluate(() => window.webnite.app.playing)).toBe(false);
});

test('a key can be changed, and settings survive a reload', async ({ page }) => {
  await lobby(page);
  expect(await page.evaluate(() => window.webnite.settings.renderDistance)).toBe(5);
  await page.locator('[data-tab="settings"]').click();
  await page.getByRole('button', { name: 'Video' }).click();
  await expect(page.locator('#set-renderDistance')).toHaveValue('5');
  await page.locator('#set-renderDistance').fill('3');
  await page.locator('#set-fieldOfView').fill('95');
  await page.getByRole('button', { name: 'Controls' }).click();
  await page.locator('[data-action="map"]').click();
  await page.keyboard.press('KeyN');
  await expect(page.locator('[data-action="map"]')).toHaveText('N');
  await page.locator('[data-action="view"]').click();
  await page.keyboard.press('KeyV');
  await expect(page.locator('[data-action="view"]')).toHaveText('V');
  await page.reload();
  await expect(page.locator('#play')).toBeVisible({ timeout: 60000 });
  await page.locator('[data-tab="settings"]').click();
  await page.getByRole('button', { name: 'Video' }).click();
  await expect(page.locator('#set-renderDistance')).toHaveValue('3');
  await page.getByRole('button', { name: 'Controls' }).click();
  await expect(page.locator('[data-action="map"]')).toHaveText('N');
  await expect(page.locator('[data-action="view"]')).toHaveText('V');
  expect(await page.evaluate(() => window.webnite.settings.fieldOfView)).toBe(95);
  expect(await page.evaluate(() => window.webnite.settings.renderDistance)).toBe(3);
});

test('arrow keys and a controller both move around the lobby', async ({ page }) => {
  await page.addInitScript(() => {
    window.pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [window.pad];
  });
  await lobby(page);
  await page.locator('#play').focus();
  await page.keyboard.press('ArrowUp');
  expect(await page.evaluate(() => document.activeElement.id)).not.toBe('play');
  await page.evaluate(() => { window.pad.buttons[5].pressed = true; });
  await expect(page.locator('[data-tab="shop"]')).toHaveAttribute('aria-current', 'page');
  await page.evaluate(() => { window.pad.buttons[5].pressed = false; window.pad.buttons[1].pressed = true; });
  await expect(page.locator('#play')).toBeVisible();
});

test('runs when storage is blocked', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }));
  const problems = watch(page);
  await lobby(page);
  expect(problems).toEqual([]);
});

test('explains a missing WebGL 2', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return kind === 'webgl2' ? null : real.call(this, kind, ...rest); };
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('WebGL 2');
});

test('the No build switch works in every battle royale mode and is remembered', async ({ page }) => {
  await lobby(page);
  await page.locator('#no-build').click();
  await expect(page.locator('#no-build')).toHaveAttribute('aria-checked', 'true');
  for (const mode of ['duos', 'squads', 'ranked', 'solo']) {
    await page.locator('#mode').click(); await page.locator(`[data-mode="${mode}"]`).click();
    expect(await page.evaluate(() => window.webnite.app.lobby.options())).toEqual({ kind: 'royale', mode, noBuild: true });
  }
  await page.reload();
  await expect(page.locator('#no-build')).toHaveAttribute('aria-checked', 'true');
});
