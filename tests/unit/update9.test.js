// Custom duels, per-mode career, the house layout, loot that goes away and the bots' order of business.
import { beforeAll, describe, expect, it } from 'vitest';
import { cleanDuel, freshDuel, gunItem, GUNS, MOST, skillOf } from '../../shared/rules/customDuel.js';
import { Duel } from '../../shared/rules/duel.js';
import { careerOf, cleanProfile, finishDuel, finishMatch, freshProfile } from '../../shared/rules/profile.js';
import { applyCustom, freshProgress } from '../../shared/rules/progress.js';
import { emptyCommand } from '../../shared/rules/player.js';
import { Simulation, STEP } from '../../shared/sim/simulation.js';
import { Fighter } from '../../shared/ai/fighter.js';
import { initNav, Nav } from '../../shared/ai/nav.js';
import { createAbility, createPersona } from '../../shared/ai/persona.js';
import { createRandom } from '../../shared/sim/random.js';
import { createIsland } from '../../shared/world/island/island.js';
import { initPhysics } from '../../shared/world/physics.js';
import { CENTER, HALF, yard } from '../../shared/world/yard.js';
import { testGrounds } from '../../shared/world/grounds.js';

beforeAll(async () => { await initPhysics(); await initNav?.(); });

describe('custom duels', () => {
  it('repairs saved teams and always leaves someone to fight', () => {
    expect(cleanDuel(null)).toEqual(freshDuel());
    const d = cleanDuel({ mates: Array(99).fill({ who: 'nobody', skill: 'god', gun: 'rocket' }), foes: [], rounds: 77 });
    expect(d.mates).toHaveLength(MOST - 1); expect(d.mates[0]).toEqual({ who: 'any', skill: 'level', gun: 'rivet' }); expect(d.foes).toHaveLength(1); expect(d.rounds).toBe(2);
    expect(GUNS).not.toContain('rocket'); for (const g of GUNS) expect(gunItem(g).ammo).toBeGreaterThan(0);
    expect(skillOf({ skill: 'expert' }, 0.1)).toBeGreaterThan(skillOf({ skill: 'level' }, 0.1));
  });

  it('gives everyone on both sides a clear starting spot inside the yard', () => {
    const seen = new Set();
    for (const end of [0, 1]) for (let n = 0; n < MOST; n++) {
      const { position: [x, , z] } = yard.spot(end, n), key = `${x} ${z}`;
      expect(yard.inside({ x, y: 0, z })).toBe(true); expect(seen.has(key)).toBe(false); seen.add(key);
      for (const b of yard.boxes) { const [w, h, d] = b.size ?? [], [bx, by, bz] = b.position ?? []; if (h > 0.3 && by < 1 && by + h > 0.2 && by > -0.5) expect(Math.abs(x - bx) < w / 2 + 0.3 && Math.abs(z - bz) < d / 2 + 0.3).toBe(false); }
    }
  });

  it('fights three against five, without friendly fire, until one side is down', () => {
    const sim = new Simulation(testGrounds, 5), nav = new Nav(yard, CENTER, HALF), random = createRandom(9), minds = new Map();
    const side = (n, t) => Array.from({ length: n }, (_, i) => { const id = `${t}${i}`, p = sim.add(id, yard.spot(t, i), () => minds.get(p)?.step(duel.frozen) ?? emptyCommand()); sim.arm(p); return p; });
    const a = side(3, 0), b = side(5, 1), friendly = [];
    sim.events.on('playerHurt', ({ player, from }) => { if (from && from.team === player.team) friendly.push(player); });
    const duel = new Duel(sim, [a, b], yard, { roundsToWin: 1, roundSeconds: 60 });
    for (const [mine, theirs] of [[a, b], [b, a]]) for (const p of mine) minds.set(p, new Fighter({ player: p, foes: theirs, nav, events: sim.events, ability: createAbility(0.8), persona: createPersona('juno', random), random }));
    for (let t = 0; t < 70 && duel.phase !== 'over'; t += STEP) { sim.step(); duel.step(); }
    expect(duel.phase).toBe('over'); expect(Math.max(...duel.score)).toBe(1); expect(friendly).toEqual([]);
    expect(duel.stats.reduce((n, s) => n + s.elims, 0)).toBeGreaterThan(2);
  }, 60000);
});

describe('career', () => {
  const duel = { mode: 'custom', won: true, score: [2, 1], sides: [3, 5], elims: 4, damage: 510.4, heads: 6, shots: 90, hits: 30, seconds: 120, xp: 12, at: 5 };
  it('counts each mode apart and keeps older totals', () => {
    let p = freshProfile(); p.stats = { matches: 7, soloMatches: 7, soloWins: 2, wins: 2, heads: 11 };
    p = finishDuel(p, duel); p = finishDuel(p, { ...duel, won: false, heads: 1 });
    p = finishMatch(p, { mode: 'solo', place: 1, teams: 100, seconds: 600, elims: 5, damage: 400, heads: 3, opened: 2, mats: 0, built: 0, healed: 0, places: 1, revives: 0, at: 9 }).profile;
    p = cleanProfile(JSON.parse(JSON.stringify(p)));
    expect(careerOf(p, ['custom'])).toMatchObject({ matches: 2, wins: 1, heads: 7, elims: 8, shots: 180 });
    expect(careerOf(p, ['solo'])).toMatchObject({ matches: 8, wins: 3, heads: 3 }); expect(careerOf(p, ['duos']).matches).toBe(0);
    expect(p.history.map((h) => h.mode)).toEqual(['solo', 'custom', 'custom']);
  });
  it('pays little for custom duels and never moves rank', () => { const r = applyCustom({ ...freshProgress(), points: 120 }, { damage: 99999 }); expect(r.gained).toBeLessThanOrEqual(40); expect(r.progress.points).toBe(120); });
});

describe('houses', () => {
  it('never put the stairs on a door', () => {
    const { parts, things } = createIsland(), ramps = parts.filter((p) => things[p.thing].kind === 'ramp' && p.size[0] === 1.7), porches = parts.filter((p) => things[p.thing].kind === 'porch');
    expect(ramps.length).toBeGreaterThan(60);
    // A porch hangs over every front and back door; no flight starts within 2.6 m of one on the ground floor.
    for (const r of ramps) for (const d of porches) if (Math.abs(d.at[1] - r.at[1]) < 1.6) expect(Math.hypot(r.at[0] - d.at[0], r.at[2] - d.at[2])).toBeGreaterThan(2.6);
  });
});
