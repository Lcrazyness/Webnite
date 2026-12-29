import { expect, test } from '@playwright/test';
import { lobby, watch } from './helpers.js';

const recording = (id, mode) => ({
  version: 1, id, at: 1700000000000, mode, players: [{ id: 'you', name: 'Salvager', team: 0, me: true }],
  snapshots: [
    { t: 0, p: [[0, 0, 20, 0, 0, 0, 1000, 0]], s: [0, 0, 100, 10, 10, 50, 0] },
    { t: 100, p: [[0, 100, 20, 50, 100, 1, 500, 100]], s: [10, 20, 80, 20, 30, 40, 1] },
    { t: 200, p: [[0, 200, 20, 100, 200, 0, 0, 0]], s: [20, 30, 60, 30, 40, 30, 2] },
  ],
  events: [[50, 'build', 0], [100, 'chest', 0], [150, 'hurt', 1, 0, 25, 1], [180, 'out', 0, 1, 'rivet', 123, 0], [190, 'hurt', 0, -1, 25, 0], [200, 'over']],
  result: { place: 2, seconds: 20, elims: 1, damage: 50, shots: 10, hits: 5 },
});

test('the replay library plays, seeks, jumps events and switches recordings', async ({ page }) => {
  const problems = watch(page);
  await page.addInitScript((replays) => localStorage.setItem('webnite.replays', JSON.stringify(replays)), [recording('second', 'duos'), recording('first', 'solo')]);
  await lobby(page);
  await page.locator('[data-tab="career"]').click();
  await page.getByRole('button', { name: 'Match replays' }).click();
  await expect(page.locator('.replay-map')).toBeVisible();
  await expect(page.locator('.replay-side')).toContainText('Accuracy');
  await expect(page.locator('.replay-side h2')).toHaveText('Duos');

  const range = page.getByLabel('Replay position');
  await range.evaluate((el) => { el.value = '5'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await expect(range).toHaveValue('5');
  await expect(page.locator('.replay-player > output')).toContainText('0:05 / 0:20');

  const play = page.locator('.replay-controls > button');
  await play.click();
  await expect(play).toHaveText('Pause');
  await play.click();
  await expect(play).toHaveText('Play');

  await page.locator('.replay-events .btn').first().click();
  await expect(range).toHaveValue('20');
  await expect(page.locator('.replay-events')).toContainText('for 2.5 · headshot');
  await expect(page.locator('.replay-events')).toContainText('Salvager took 2.5 environmental damage');
  await expect(page.locator('.replay-events')).toContainText('12.3 m');
  await page.locator('[data-replay="first"]').click();
  await expect(page.locator('[data-replay="first"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.replay-side h2')).toHaveText('Solo');
  await expect(page.locator('.replay-map')).toBeVisible();
  expect(problems).toEqual([]);
});
