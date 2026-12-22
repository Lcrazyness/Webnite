import { describe, expect, it } from 'vitest';
import { applyResult, botSkill, cleanProgress, freshProgress, needed, rankOf, tierOf } from '../../shared/rules/progress.js';

const result = { won: true, ranked: false, damage: 300, roundsWon: 2, roundsLost: 1 };

describe('levels and ranks', () => {
  it('bots get better with every level', () => {
    let last = -1;
    for (let level = 1; level <= 50; level++) { const s = botSkill({ ...freshProgress(), level }, false); expect(s).toBeGreaterThan(last); last = s; }
    expect(last).toBeLessThanOrEqual(0.8);
  });
  it('ranked bots are always harder than casual ones, and rise with rank', () => {
    for (const level of [1, 5, 15, 50]) {
      const skills = [0, 150, 300, 450, 600].map((points) => botSkill({ ...freshProgress(), level, points }, true));
      expect(skills[0]).toBeGreaterThan(botSkill({ ...freshProgress(), level }, false));
      for (let i = 1; i < 5; i++) expect(skills[i]).toBeGreaterThanOrEqual(skills[i - 1]);
      expect(skills[4]).toBe(1);
    }
    expect([0.05, 0.5, 1].map(tierOf)).toEqual(['Deckhand', 'Sailor', 'Captain']);
  });
  it('wins earn more than losses, and casual never touches rank', () => {
    const win = applyResult(freshProgress(), result), loss = applyResult(freshProgress(), { ...result, won: false });
    expect(win.gained).toBeGreaterThan(loss.gained);
    expect(win.levels).toBe(1);
    expect(win.progress.points).toBe(0);
  });
  it('ranked moves points both ways but never below zero', () => {
    const up = applyResult({ ...freshProgress(), points: 90 }, { ...result, ranked: true });
    expect(up.points).toBe(25);
    expect(rankOf(up.progress.points)).toMatchObject({ name: 'Copper', within: 15 });
    expect(applyResult({ ...freshProgress(), points: 5 }, { ...result, won: false, ranked: true }).progress.points).toBe(0);
  });
  it('broken saves are repaired', () => {
    expect(cleanProgress(null)).toEqual(freshProgress());
    expect(cleanProgress({ level: 'x', xp: 1e9, points: -5, wins: NaN })).toEqual({ ...freshProgress(), xp: needed(1) - 1 });
  });
});
