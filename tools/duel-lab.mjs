// Plays bot duels without a screen: node tools/duel-lab.mjs [duels per pairing]
import { Fighter } from '../shared/ai/fighter.js';
import { initNav, Nav } from '../shared/ai/nav.js';
import { createAbility, createPersona, PEOPLE } from '../shared/ai/persona.js';
import { Duel } from '../shared/rules/duel.js';
import { createRandom } from '../shared/sim/random.js';
import { Simulation, STEP } from '../shared/sim/simulation.js';
import { initPhysics } from '../shared/world/physics.js';
import { CENTER, HALF, yard } from '../shared/world/yard.js';

let nav;
export async function prepare() { await Promise.all([initPhysics(), initNav()]); nav ??= new Nav(yard, CENTER, HALF); return nav; }

/** @param {[string, number][]} sides Who and how skilled. */
export function play(sides, seed) {
  const sim = new Simulation({ boxes: yard.boxes, water: -1 }, seed), random = createRandom(seed * 7 + 1), brains = [];
  let duel = null;
  const players = sides.map(([who], i) => { const p = sim.add(who + i, yard.spawns[i], () => brains[i].step(duel.frozen)); sim.arm(p); return p; });
  sides.forEach(([who, skill], i) => brains.push(new Fighter({ player: players[i], foe: players[1 - i], nav, events: sim.events, ability: createAbility(skill), persona: createPersona(who, random), random })));
  sim.events.on('roundReady', () => brains.forEach((b) => b.reset()));
  const notes = { distance: 0, seen: 0, moving: [0, 0], slides: [0, 0], jumps: [0, 0], fight: 0, timeouts: 0, rounds: 0, winner: -1, seconds: 0 };
  sim.events.on('playerSlid', ({ player }) => notes.slides[players.indexOf(player)]++);
  sim.events.on('playerJumped', ({ player }) => notes.jumps[players.indexOf(player)]++);
  sim.events.on('roundOver', ({ reason }) => { notes.rounds++; if (reason === 'time') notes.timeouts++; });
  duel = new Duel(sim, players, yard);
  while (duel.phase !== 'over' && notes.seconds < 900) {
    sim.step(); duel.step(); notes.seconds += STEP;
    if (duel.phase === 'fight') {
      notes.fight += STEP;
      if (brains[0].senses.aware) { notes.seen += STEP; notes.distance += Math.hypot(players[0].position.x - players[1].position.x, players[0].position.z - players[1].position.z) * STEP; }
      players.forEach((p, i) => { notes.moving[i] += p.flatSpeed * STEP; });
    }
  }
  notes.winner = duel.score[0] > duel.score[1] ? 0 : 1;
  notes.stats = duel.stats;
  return notes;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const n = +(process.argv[2] ?? 12);
  await prepare();
  console.log('spots', nav.spots.length);
  const names = Object.keys(PEOPLE);
  console.log('\nskill against skill (first wins, seconds per round, first hits%)');
  for (const [a, b] of [[0.05, 0.05], [0.3, 0.05], [0.6, 0.3], [0.9, 0.6], [1, 0.05]]) {
    let wins = 0, t = 0, r = 0, hit = 0, shot = 0;
    for (let i = 0; i < n * 2; i++) { const s = names[i % 4], m = play([[s, a], [names[(i + 1 + (i >> 2)) % 4], b]], i + 1); wins += m.winner === 0; t += m.fight; r += m.rounds; hit += m.stats[0].hits; shot += m.stats[0].shots; }
    console.log(a, 'v', b, `${wins}/${n * 2}`, (t / r).toFixed(1), `${((100 * hit) / shot).toFixed(0)}%`);
  }
  console.log('\npersonalities at equal skill 0.5');
  for (const who of names) {
    const sum = { wins: 0, games: 0, d: 0, seen: 0, move: 0, fight: 0, slides: 0, jumps: 0, time: 0, rounds: 0 };
    for (const foe of names) if (foe !== who) for (let i = 0; i < n; i++) {
      const m = play([[who, 0.5], [foe, 0.5]], 100 + i);
      sum.games++; sum.wins += m.winner === 0; sum.d += m.distance; sum.seen += m.seen; sum.move += m.moving[0]; sum.fight += m.fight; sum.slides += m.slides[0]; sum.jumps += m.jumps[0]; sum.time += m.timeouts; sum.rounds += m.rounds;
    }
    console.log(who.padEnd(12), `wins ${((100 * sum.wins) / sum.games).toFixed(0)}%`, `range ${(sum.d / sum.seen).toFixed(1)} m`, `speed ${(sum.move / sum.fight).toFixed(1)}`, `slides/min ${((60 * sum.slides) / sum.fight).toFixed(1)}`, `jumps/min ${((60 * sum.jumps) / sum.fight).toFixed(1)}`, `timeouts ${sum.time}/${sum.rounds}`);
  }
}
