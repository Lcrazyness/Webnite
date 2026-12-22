import { expect, test } from '@playwright/test';

/** Collect anything the browser complains about, apart from software-rendering notices. */
function watch(page) {
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GL Driver Message/.test(m.text())) problems.push(m.text()); });
  return problems;
}
const read = (page) => page.evaluate(() => { const { player: p, game } = window.webnite; return { x: p.position.x, y: p.position.y, z: p.position.z, speed: p.flatSpeed, state: p.state, paused: game.loop.paused }; });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { try { localStorage['webnite.settings'] ??= JSON.stringify({ start: 'room', mode: 'explore' }); } catch { /* Blocked on purpose in one test. */ } });
});

test('loads, plays, pauses and resumes without console errors', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.locator('#menu')).toBeHidden();
  const start = await read(page);

  await page.keyboard.down('KeyW');
  await page.keyboard.down('ShiftLeft');
  await expect.poll(async () => (await read(page)).speed).toBeGreaterThan(7);
  await page.keyboard.down('KeyC');
  await expect.poll(async () => (await read(page)).state).toBe('slide');
  await page.keyboard.up('KeyC');
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.up('KeyW');
  expect((await read(page)).z).toBeLessThan(start.z - 1);

  await expect.poll(async () => (await read(page)).state).toBe('ground');
  await page.keyboard.press('Space'); // A tap shorter than one frame must still jump.
  await expect.poll(async () => (await read(page)).state, { intervals: [20] }).toBe('air');

  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  expect((await read(page)).paused).toBe(true);
  await page.getByRole('button', { name: 'Resume' }).click();
  expect((await read(page)).paused).toBe(false);
  expect(problems).toEqual([]);
});

test('mouse movement turns the camera by the right amount', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Play' }).click();
  await expect.poll(() => page.evaluate(() => performance.now() - window.webnite.game.input.lockedAt)).toBeGreaterThan(200);
  await page.evaluate(() => {
    const { follow, game } = window.webnite;
    game.input.locked = true;
    follow.yaw = 1;
    for (let i = 0; i < 3; i++) window.dispatchEvent(new MouseEvent('mousemove', { movementX: 50, movementY: 0 }));
  });
  await expect.poll(() => page.evaluate(() => 1 - window.webnite.follow.yaw)).toBeCloseTo(150 * 0.0022, 3);
});

test('every salvager can be chosen and is remembered', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
  for (const name of ['Bartholomew Kest', 'Tobin Lund', 'Odile Varga', 'Juno Amadi']) {
    await page.getByRole('button', { name }).click();
    expect(await page.evaluate(() => new Set(window.webnite.actors.map((a) => a.who)).size)).toBe(4);
  }
  await page.reload();
  await expect(page.getByRole('button', { name: 'Juno Amadi' })).toHaveAttribute('aria-pressed', 'true');
  expect(problems).toEqual([]);
});

test('runs when storage is blocked', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }));
  const problems = watch(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Tobin Lund' }).click();
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.locator('#hud')).toBeVisible();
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

test('settings change the view and survive a reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
  await page.getByText('Settings', { exact: true }).click();
  await page.getByLabel('Field of view').fill('95');
  await page.getByLabel('Resolution').fill('0.5');
  expect(await page.evaluate(() => document.getElementById('view').width / innerWidth)).toBeCloseTo(0.5, 1);
  await page.reload();
  await page.getByRole('button', { name: 'Play' }).click();
  await expect.poll(() => page.evaluate(() => window.webnite.follow.camera.fov)).toBeCloseTo(95, 0);
});

test('shoulder swap moves the camera across and reset returns to the start', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Play' }).click();
  const side = () => page.evaluate(() => {
    const { follow, player } = window.webnite, c = follow.camera.position, p = player.position;
    return -(c.x - p.x) * Math.cos(follow.yaw) + (c.z - p.z) * Math.sin(follow.yaw);
  });
  await expect.poll(side).toBeGreaterThan(0.3);
  await page.keyboard.press('KeyV');
  await expect.poll(side).toBeLessThan(-0.3);

  const start = await read(page);
  await page.keyboard.down('KeyW');
  await expect.poll(async () => Math.abs((await read(page)).z - start.z)).toBeGreaterThan(3);
  await page.keyboard.up('KeyW');
  await expect.poll(async () => (await read(page)).speed).toBeLessThan(0.1);
  await page.keyboard.press('KeyT');
  await expect.poll(async () => Math.abs((await read(page)).z - start.z)).toBeLessThan(0.1);
});

test('a standard controller moves, looks, jumps and pauses', async ({ page }) => {
  await page.addInitScript(() => {
    window.pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [window.pad];
  });
  const press = (i, on) => page.evaluate(([n, v]) => { window.pad.buttons[n].pressed = v; }, [i, on]);
  await page.goto('/');
  await page.getByRole('button', { name: 'Play' }).click();
  await page.evaluate(() => { window.pad.axes[1] = -1; });
  await expect.poll(async () => (await read(page)).speed).toBeCloseTo(5.5, 1);
  await press(10, true);
  await expect.poll(async () => (await read(page)).speed).toBeGreaterThan(7);
  await page.evaluate(() => { window.pad.axes[1] = 0; });
  const yaw = await page.evaluate(() => window.webnite.follow.yaw);
  await page.evaluate(() => { window.pad.axes[2] = 1; });
  await expect.poll(() => page.evaluate(() => window.webnite.follow.yaw)).toBeLessThan(yaw - 0.2);
  await page.evaluate(() => { window.pad.axes[2] = 0; });
  await press(0, true);
  await expect.poll(async () => (await read(page)).state, { intervals: [20] }).toBe('air');
  await press(9, true);
  await expect.poll(async () => (await read(page)).paused).toBe(true);
});
