import { describe, expect, it } from 'vitest';
import { bundlePrice, BUNDLES, buy, buyPass, canClaim, claimQuest, claimTier, cleanProfile, equip, finishMatch, freshProfile, ITEMS, itemOf, kitOf, PASS, questsFor, refreshQuests, shopFor } from '../../shared/rules/profile.js';

const NOW = Date.UTC(2026, 11, 22, 12);
const result = (more = {}) => ({ mode: 'solo', place: 40, teams: 100, seconds: 180, elims: 2, damage: 250, heads: 1, opened: 3, mats: 0, built: 0, healed: 1, places: 1, revives: 0, shots: 20, hits: 10, at: NOW, ...more });

describe('profile', () => {
  it('starts with one salvager and the hero, wearing the salvager', () => {
    const p = freshProfile();
    expect(p.owned.filter((id) => itemOf(id).type === 'outfit')).toEqual(['odile', 'wren']);
    expect(kitOf(p.equipped).who).toBe('odile');
  });
  it('every catalog item can be earned or bought, and ids are unique', () => {
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    const inPass = PASS.tiers.flatMap((t) => [t.free?.item, t.paid?.item]).filter(Boolean);
    for (const i of ITEMS) {
      if (i.from === 'shop') expect(i.price, i.id).toBeGreaterThan(0);
      if (i.from === 'pass') expect(inPass, i.id).toContain(i.id);
    }
    for (const id of inPass) expect(itemOf(id), id).toBeTruthy();
  });
  it('repairs broken saves and drops unknown items', () => {
    expect(cleanProfile(null)).toEqual(freshProfile());
    const p = cleanProfile({ cogs: -5, owned: ['juno', 'nope'], equipped: { outfit: 'tobin', pick: 'juno' }, stats: { elims: 'x', wins: 2 } });
    expect(p.cogs).toBe(300); expect(p.owned).toContain('juno'); expect(p.owned).not.toContain('nope');
    expect(p.equipped.outfit).toBe('odile'); expect(p.equipped.pick).toBe('salvage'); expect(p.stats).toEqual({ wins: 2 });
    const kept = cleanProfile(JSON.parse(JSON.stringify(equip(buy({ ...freshProfile(), cogs: 900 }, 'juno').profile, 'juno'))));
    expect(kept.equipped.outfit).toBe('juno'); expect(kept.cogs).toBe(100);
  });
});

describe('shop', () => {
  it('takes Cogs once, and refuses without enough', () => {
    const poor = freshProfile();
    expect(buy(poor, 'juno').ok).toBe(false);
    const rich = buy({ ...poor, cogs: 1000 }, 'juno');
    expect([rich.ok, rich.profile.cogs]).toEqual([true, 200]);
    expect(buy(rich.profile, 'juno').ok).toBe(false);
    expect(buy({ ...poor, cogs: 9999 }, 'umbrella').ok).toBe(false);
  });
  it('stock changes with the day, and bundles drop what you own', () => {
    expect(shopFor(NOW)).toEqual(shopFor(NOW + 1000));
    expect(shopFor(NOW).featured).toHaveLength(4);
    const set = shopFor(NOW).special, rich = { ...freshProfile(), cogs: 5000 };
    expect(set.price).toBe(5000); expect(bundlePrice(rich, set)).toBe(5000); expect(shopFor(NOW + 864e5 * 3).special).toBe(set); expect(shopFor(NOW).bundle).not.toBe(set);
    const all = buy(rich, set.id); expect(all.ok).toBe(true); expect(all.profile.cogs).toBe(0); expect(new Set(set.items.map((id) => itemOf(id).type)).size).toBe(9); expect(set.items.every((id) => all.profile.owned.includes(id))).toBe(true);
    expect(buy({ ...rich, cogs: 4999 }, set.id).ok).toBe(false); expect(kitOf(equip(all.profile, 'skip').equipped).who).toBe('skip');
    const b = BUNDLES[1], p = { ...freshProfile(), owned: [...freshProfile().owned, b.items[0]] };
    expect(bundlePrice(p, b)).toBeLessThan(b.price);
  });
});

describe('pass and quests', () => {
  it('tiers claim once, and the second track needs the pass', () => {
    let p = { ...freshProfile(), cogs: 1000, pass: { paid: false, xp: PASS.tierXp * 3, claimed: [] } };
    expect([canClaim(p, 3, 'free'), canClaim(p, 1, 'paid'), canClaim(p, 5, 'free')]).toEqual([true, false, false]);
    p = claimTier(p, 3, 'free'); expect(p.owned).toContain('lantern');
    expect(claimTier(p, 3, 'free')).toBe(p);
    p = buyPass(p).profile; expect(p.cogs).toBe(50);
    expect(claimTier(p, 1, 'paid').owned).toContain('odile-coral');
  });
  it('a match moves quests, stats, level and Cogs', () => {
    const p = refreshQuests(freshProfile(), NOW), out = finishMatch(p, result({ place: 1, elims: 5 }));
    expect(out.profile.stats).toMatchObject({ matches: 1, wins: 1, elims: 5, bestPlace: 1, shots: 20, hits: 10 });
    expect(out.profile.history[0]).toMatchObject({ built: 0, revives: 0, shots: 20, hits: 10, places: 1 });
    expect(out.unlocked).toContain('umbrella');
    expect(out.profile.cogs).toBeGreaterThan(p.cogs); expect(out.levels).toBeGreaterThan(0);
    const all = Object.values(questsFor(out.profile, NOW)).flat();
    expect(all.some((q) => q.have > 0)).toBe(true);
  });
  it('quests claim once, only when done, and reset the next day', () => {
    let p = refreshQuests(freshProfile(), NOW);
    const q = questsFor(p, NOW).daily[0];
    expect(claimQuest(p, q.id, NOW)).toBe(p);
    p = { ...p, quests: { ...p.quests, now: { [q.id]: q.goal } } };
    const paid = claimQuest(p, q.id, NOW);
    expect(paid.cogs).toBeGreaterThan(p.cogs); expect(claimQuest(paid, q.id, NOW)).toBe(paid);
    expect(refreshQuests(paid, NOW + 864e5).quests.claimed).toEqual([]);
  });
});
