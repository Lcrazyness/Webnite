import { beforeAll, describe, expect, it } from 'vitest';
import { PEOPLE } from '../../shared/ai/persona.js';
import { yard } from '../../shared/world/yard.js';
import { play, prepare } from '../../tools/duel-lab.mjs';

const names = Object.keys(PEOPLE);
let nav;
beforeAll(async () => { nav = await prepare(); });

describe('fighting bots', () => {
  it('can walk between both ends and up to the deck', () => {
    const [a, b] = yard.spawns.map(({ position: [x, y, z] }) => ({ x, y, z }));
    for (const to of [b, { x: 95, y: 2, z: 0 }]) { const end = nav.path(a, to).at(-1); expect(Math.hypot(end.x - to.x, end.y - to.y, end.z - to.z)).toBeLessThan(0.5); }
  });

  it('the same seed gives the same duel', () => {
    const run = () => play([['odile', 0.5], ['juno', 0.5]], 9), a = run(), b = run();
    expect(a).toEqual(b);
  }, 30000);

  it('better bots win far more often, and every duel ends', () => {
    let wins = 0;
    for (let i = 0; i < 12; i++) { const m = play([[names[i % 4], 0.8], [names[(i + 1) % 4], 0.2]], i + 1); expect(m.seconds).toBeLessThan(900); wins += m.winner === 0; }
    expect(wins).toBeGreaterThanOrEqual(9);
  }, 60000);

  it('each personality fights in its own way', () => {
    const habit = Object.fromEntries(names.map((who, n) => {
      const t = { d: 0, seen: 0, slides: 0, move: 0, fight: 0 };
      for (let i = 0; i < 9; i++) { const m = play([[who, 0.5], [names[(n + 1 + (i % 3)) % 4], 0.5]], 50 + i); t.d += m.distance; t.seen += m.seen; t.slides += m.slides[0]; t.move += m.moving[0]; t.fight += m.fight; }
      return [who, { range: t.d / t.seen, slides: (t.slides * 60) / t.fight, speed: t.move / t.fight }];
    }));
    expect(habit.bartholomew.range).toBeGreaterThan(habit.juno.range + 2);
    expect(habit.odile.slides).toBeGreaterThan(habit.juno.slides * 1.3);
    expect(habit.juno.slides).toBeGreaterThan(habit.bartholomew.slides * 2);
    expect(habit.bartholomew.speed).toBeLessThan(habit.tobin.speed);
  }, 90000);
});
