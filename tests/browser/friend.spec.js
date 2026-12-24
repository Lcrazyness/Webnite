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
  await a.page.locator('#kind-duel').click();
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
  await expect.poll(() => get(a.page, () => { const p = window.webnite.app.harbor.online.rivals[0].player.position; return Math.hypot(p.x - 97, p.z - 14) < 0.3; })).toBe(true);
  await expect(a.page.locator('#score-foe')).toContainText('Ben');

  // The menu does not stop the match.
  await b.page.keyboard.press('Escape');
  await expect(b.page.locator('#pause')).toContainText('The match goes on');
  const ticks = await get(b.page, () => window.webnite.app.harbor.sim.ticks);
  await expect.poll(() => get(b.page, () => window.webnite.app.harbor.sim.ticks)).toBeGreaterThan(ticks + 10);
  await b.page.locator('#resume').click();
  if (process.env.SHOTS) { await get(a.page, () => { const w = window.webnite; w.player.teleport([103, 0, 14], 0); w.mode.follow.yaw = -Math.PI / 2; }); await a.page.waitForTimeout(1500); await a.page.screenshot({ path: `${process.env.SHOTS}/fight.png` }); }

  // The guest wins the round, so the whole duel.
  await get(b.page, () => { const { mode, player } = window.webnite, foe = mode.online.rivals[0].player; const t = setInterval(() => { if (!foe.alive || !mode.online.active) return clearInterval(t); foe.hurt(20, { from: player, head: false }); }, 200); });
  await expect(b.page.locator('#result-title')).toHaveText('You won', { timeout: 60000 });
  await expect(a.page.locator('#result-title')).toHaveText('You lost', { timeout: 60000 });
  await expect(b.page.locator('#result-score')).toHaveText('1 to 0 against Ada');

  // Another match needs both.
  await b.page.locator('#rematch').click();
  await expect(b.page.locator('#rematch')).toHaveText('Waiting for the others, 1 of 2');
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
  await expect(a.page.locator('.people')).not.toContainText('Ben');
  await expect(a.page.locator('#start-room')).toBeDisabled();
  expect(await get(b.page, () => { const { stats } = window.webnite.store.profile; return [stats['online.matches'], stats['online.wins']]; })).toEqual([1, 1]);
  console.log('line:', await get(a.page, () => String(window.webnite.app.room.link.ping)));
  expect([...a.problems, ...b.problems]).toEqual([]);
  await a.context.close(); await b.context.close();
});

const join = async (a, ...others) => joinTo('duel', a, ...others);
const joinTo = async (kind, a, ...others) => {
  await a.page.locator('#make-room').click();
  await expect(a.page.locator('#room-code')).toHaveText(/^[A-Z2-9]{5}$/);
  const code = await a.page.locator('#room-code').textContent();
  for (const { page } of others) { await page.locator('#room-input').fill(code); await page.locator('#join-room').click(); await expect(page.locator('#room-code')).toHaveText(code); }
  if (kind === 'duel') { await a.page.locator('#kind-duel').click(); await expect(others.at(-1).page.locator('#kind-duel')).toHaveAttribute('aria-selected', 'true'); }
};
const fighting = async (...all) => { for (const { page } of all) await expect.poll(() => get(page, () => window.webnite.duels?.duel?.phase), { timeout: 200000 }).toBe('fight'); };
const shot = (page, name) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }) : null);

test('two friends chat, then play together against bots', async ({ browser }) => {
  test.setTimeout(400_000);
  const a = await seat(browser, 'Ada'), b = await seat(browser, 'Ben');
  await join(a, b);
  await b.page.getByLabel('Message').fill('<b>hi</b> Ada');
  await b.page.getByLabel('Message').press('Enter');
  await expect(a.page.locator('.chat .log')).toContainText('<b>hi</b> Ada');
  await a.page.locator('.chat .quick button').first().click();
  await expect(b.page.locator('.chat .log')).toContainText('Hello!');

  // Any sides you like, up to first to ten.
  await a.page.locator('#together').click();
  await expect(b.page.locator('[data-side="0"] .person')).toHaveCount(2);
  await expect(b.page.locator('[data-side="1"] .bot')).toHaveCount(2);
  await a.page.locator('[data-bot="1"] button').click();
  await expect(a.page.locator('#start-room')).toHaveText('Start 2 v 1');
  await b.page.locator('[data-seat="1"] [data-action="swap"]').click();
  await expect(a.page.locator('#start-room')).toHaveText('Start 1 v 2');
  await a.page.locator('[data-seat="1"] [data-action="swap"]').click();
  await a.page.locator('[data-action="bot-1"]').click();
  await a.page.locator('.terms select').nth(1).selectOption('10');
  await expect(b.page.locator('.terms select').nth(1)).toHaveValue('10');
  await shot(a.page, 'room-bots');
  await a.page.setViewportSize({ width: 1366, height: 640 }); await shot(a.page, 'room-wide'); await a.page.setViewportSize({ width: 640, height: 400 });

  await a.page.locator('#start-room').click();
  await fighting(a, b);
  expect(await get(b.page, () => { const o = window.webnite.app.harbor.online; return [o.mates.length, o.rivals.length, o.plan.rounds]; })).toEqual([1, 2, 10]);

  // Typing does not move you, and lands on the other screen. Emotes show on both.
  await a.page.keyboard.press('Enter');
  await a.page.locator('#matchchat input').pressSequentially('www behind you');
  await shot(a.page, 'match-chat');
  await a.page.keyboard.press('Enter');
  await expect(b.page.locator('#matchchat .log')).toContainText('www behind you');
  await expect(a.page.locator('#matchchat .talk')).toBeHidden();
  await get(a.page, () => { window.seen = false; const o = window.webnite.app.harbor.online; setInterval(() => { if (o.active && o.mates[0]?.player.emote) window.seen = true; }, 30); });
  await expect.poll(() => get(b.page, () => window.webnite.duels.duel?.phase === 'fight' && window.webnite.player.alive), { timeout: 60000 }).toBe(true);
  await b.page.keyboard.press('b');
  await b.page.locator('#matchchat [data-emote]').first().click();
  await expect(a.page.locator('#matchchat .log')).toContainText('does');
  await expect.poll(() => get(a.page, () => window.seen)).toBe(true);
  await shot(a.page, 'match-bots');
  expect([...a.problems, ...b.problems]).toEqual([]);
  await a.context.close(); await b.context.close();
});

test('two pairs find each other for a 2 v 2', async ({ browser }) => {
  test.setTimeout(600_000);
  const a = await seat(browser, 'Ada'), b = await seat(browser, 'Ben'), c = await seat(browser, 'Cat'), d = await seat(browser, 'Dan');
  await join(a, b); await join(c, d);
  await expect(b.page.locator('#find-team')).toHaveCount(0);
  await a.page.locator('#find-team').click();
  await expect(b.page.locator('#room-state')).toHaveText('Looking for another team');
  await c.page.locator('#find-team').click();
  await fighting(a, b, c, d);
  const names = ({ page }) => get(page, () => { const o = window.webnite.app.harbor.online; return [o.mates.map((m) => m.label), o.rivals.map((r) => r.name)]; });
  expect(await names(a)).toEqual([['Ben'], ['Rival 1', 'Rival 2']]);
  expect(await names(d)).toEqual([['Cat'], ['Rival 1', 'Rival 2']]);

  // Typed words stay in the team; ready-made ones reach everyone.
  await get(d.page, () => { window.webnite.app.room.say({ text: 'secret plan' }); window.webnite.app.room.say({ phrase: 1 }); });
  await expect(c.page.locator('#matchchat .log')).toContainText('secret plan');
  await expect(a.page.locator('#matchchat .log')).toContainText('Good luck!');
  await expect(a.page.locator('#matchchat .log')).not.toContainText('secret');
  expect(await get(a.page, () => JSON.stringify([...window.webnite.app.room.people.values()]))).not.toMatch(/Cat|Dan/);

  // The other team wins, and both rooms are free again.
  for (const { page } of [c, d]) await get(page, () => { const { mode, player } = window.webnite; setInterval(() => { const foe = mode.online.active && mode.online.duel.phase === 'fight' && mode.online.rivals.find((r) => r.player.alive); if (foe) foe.player.hurt(20, { from: player, head: false }); }, 200); });
  await expect(d.page.locator('#result-title')).toHaveText('Your team won', { timeout: 200000 });
  await expect(a.page.locator('#result-title')).toHaveText('Your team lost', { timeout: 60000 });
  await expect(a.page.locator('#rematch')).toHaveText('Find another team');
  await expect(b.page.locator('#rematch')).toBeDisabled();
  await shot(d.page, 'result-team');
  await a.page.locator('#rematch').click();
  await expect(a.page.locator('#find-team')).toHaveText('Stop looking');
  expect([a, b, c, d].flatMap((x) => x.problems)).toEqual([]);
  for (const x of [a, b, c, d]) await x.context.close();
});

const flying = async (...all) => { for (const { page } of all) await expect.poll(() => get(page, () => window.webnite.mode.live && window.webnite.match?.phase), { timeout: 300000 }).toBe('fly'); };

test('battle royale: squad against squad plus bots', async ({ browser }) => {
  test.setTimeout(900_000);
  const a = await seat(browser, 'Ada'), b = await seat(browser, 'Ben'), all = [a, b];
  await joinTo('royale', a, b);
  await expect(b.page.locator('#outline')).toContainText('One squad together against 96 bots');
  await a.page.locator('#split').click();
  await expect(b.page.locator('[data-side="1"]')).toContainText('Ben');
  await a.page.getByLabel('Players on the island').selectOption('30');
  await a.page.getByLabel('Bots', { exact: true }).selectOption('easy');
  await expect(b.page.locator('#outline')).toContainText('Squad against squad: you fight each other, and 28 bots');
  if (process.env.SHOTS) { await a.page.setViewportSize({ width: 1366, height: 640 }); await shot(a.page, 'island-room'); await a.page.setViewportSize({ width: 390, height: 700 }); await shot(a.page, 'island-room-phone'); await a.page.setViewportSize({ width: 640, height: 400 }); }
  await a.page.locator('#start-room').click();
  await flying(a, b);
  expect(await Promise.all(all.map(({ page }) => get(page, () => { const { match, player } = window.webnite; return [match.players.length, player.team, player.name, match.players[4].name, match.mates(player).length]; })))).toEqual([[30, 0, 'Ada', 'Ben', 3], [30, 1, 'Ben', 'Ben', 3]]);
  await expect(a.page.locator('#rhud .mate').first()).toContainText('Bot teammate');

  // Both land close together and see each other.
  for (const { page } of all) await expect.poll(async () => { await page.keyboard.press('Space', { delay: 120 }); return get(page, () => window.webnite.player.aboard); }, { timeout: 60000 }).toBe(false);
  await get(a.page, () => { for (const p of window.webnite.match.players) if (p.brain) p.hurt = () => {}; });
  const put = (page, dz) => page.evaluate((d) => { const { match, player, mode } = window.webnite, s = match.nav.nearest(60, 40, 30); player.teleport([s.x, match.nav.height(s.x, s.z) + 0.1, s.z + d], d ? Math.PI : 0); mode.follow.yaw = d ? Math.PI : 0; }, dz);
  await put(a.page, 0); await put(b.page, 5);
  await expect.poll(() => get(a.page, () => { const m = window.webnite.match, p = m.players[4]; return m.pace.full.has(p) && Math.hypot(p.position.x - m.players[0].position.x, p.position.z - m.players[0].position.z); }), { timeout: 30000 }).toBeLessThan(8);
  await a.page.waitForTimeout(1500); await shot(a.page, 'island-both');
  // Chat and emotes reach the other screen.
  await a.page.keyboard.press('Enter');
  await a.page.locator('#matchchat input').pressSequentially('good luck');
  await a.page.keyboard.press('Enter');
  await expect(b.page.locator('#matchchat .log')).toContainText('good luck');
  expect(await get(a.page, () => window.webnite.mode.panel)).toBe(null);
  await get(b.page, () => { window.webnite.mode.emote(window.webnite.store.profile.equipped.emotes.find(Boolean)); });
  await expect.poll(() => get(a.page, () => window.webnite.match.players[4].emote), { timeout: 20000 }).toBeTruthy();
  await shot(b.page, 'island-chat');

  // Ada's squad takes Ben's out: it counts on both, and Ben can go back to the room while Ada plays on.
  await get(a.page, () => { const { match } = window.webnite; for (const p of match.players) if (p.team === 1 && p.brain) { delete p.hurt; p.hurt(1e4, { pierce: true, how: 'storm' }); p.hurt(1e4, { pierce: true, how: 'storm' }); } match.players[4].hurt(1e4, { from: match.players[0], how: 'pickaxe' }); });
  await expect(b.page.locator('#summary')).toBeVisible({ timeout: 30000 });
  await expect(b.page.locator('#summary')).toContainText('Eliminated by Ada');
  await expect(b.page.locator('#summary')).toContainText('Played online with Ada and 28 bots');
  await shot(b.page, 'island-summary');
  await b.page.locator('#sum-again').click();
  await expect(b.page.locator('#room-state')).toContainText('A match is going on');
  expect(await get(a.page, () => [window.webnite.player.score.elims > 0, window.webnite.mode.live])).toEqual([true, true]);
  await a.page.keyboard.press('Escape');
  await a.page.locator('#leave').click();
  await expect(b.page.locator('#room-state')).toContainText('Waiting for Ada to start', { timeout: 20000 });
  expect(await get(b.page, () => window.webnite.store.profile.history[0].mode)).toBe('squads');

  // Play again as one squad; when the host leaves, it ends for everyone.
  await a.page.locator('#together').click();
  await a.page.locator('#start-room').click();
  await flying(a, b);
  await expect(b.page.locator('#rhud .mate').first()).toContainText('Friend');
  await a.page.keyboard.press('Escape');
  await expect(a.page.locator('#leave')).toHaveText('End the match for everyone');
  await a.page.locator('#leave').click();
  await expect(b.page.locator('.modal')).toContainText('Ada left the match');
  await b.page.locator('.modal .yellow').click();
  await expect(b.page.locator('#room-code')).toBeVisible();
  expect([...a.problems, ...b.problems]).toEqual([]);
  await a.context.close(); await b.context.close();
});

test('battle royale: two squads that do not know each other', async ({ browser }) => {
  test.setTimeout(600_000);
  const a = await seat(browser, 'Ada'), b = await seat(browser, 'Ben'), all = [a, b];
  for (const s of all) { s.bytes = 0; s.page.on('websocket', (w) => { if (w.url().includes('/online')) for (const way of ['framesent', 'framereceived']) w.on(way, ({ payload }) => { s.bytes += payload.length; }); }); }
  for (const { page } of all) { await page.locator('#make-room').click(); await expect(page.locator('#room-code')).toBeVisible(); await page.locator('#find-team').click(); }
  await flying(a, b);
  const seen = await Promise.all(all.map(({ page }) => get(page, () => { const { match, player } = window.webnite; return [match.players.length, player.team, player.name, match.players[0].name, match.players[4].name]; })));
  expect(seen.map((s) => s.slice(0, 2)).sort()).toEqual([[100, 0], [100, 1]]);
  for (const [, team, mine, first, second] of seen) { expect(team ? second : first).toBe(mine); expect(team ? first : second).toMatch(/^Rival/); }
  // Strangers only get the ready-made phrases.
  await a.page.keyboard.press('Enter');
  await expect(a.page.locator('#matchchat')).toContainText('Good luck!');
  await expect(a.page.locator('#matchchat input')).toBeDisabled();
  await a.page.keyboard.press('Escape');
  for (const s of all) s.bytes = 0;
  await a.page.waitForTimeout(20000);
  const rate = all.map((s) => s.bytes / 20);
  console.log('bytes a second', rate.map(Math.round));
  for (const r of rate) expect(r).toBeLessThan(40000);
  // The one whose computer does not run it leaves; a bot takes over there.
  const host = seen[0][1] === 0 ? a : b, guest = host === a ? b : a;
  await guest.page.keyboard.press('Escape');
  await guest.page.locator('#leave').click();
  await expect.poll(() => get(host.page, () => !window.webnite.match.players[4].person && !!window.webnite.match), { timeout: 60000 }).toBe(true);
  expect(await get(host.page, () => window.webnite.app.playing)).toBe(true);
  expect([...a.problems, ...b.problems]).toEqual([]);
  await a.context.close(); await b.context.close();
});
