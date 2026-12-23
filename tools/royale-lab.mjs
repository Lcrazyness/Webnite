// Plays whole 100-player matches without a screen: node tools/royale-lab.mjs [matches] [mode] [skill]
import { initPhysics } from '../shared/world/physics.js';
import { Match } from '../shared/royale/match.js';
import { fillWithBots } from '../shared/royale/fill.js';
import { STEP } from '../shared/sim/simulation.js';

export async function playMatch({ seed = 1, mode = 'solo', skill = 0.35, most = 1200, watch = null, players } = {}) {
  await initPhysics();
  const match = new Match({ seed, mode, players }), log = { how: {}, alive: [], steps: [], worst: 0, built: 0, healed: 0, opened: 0, revived: 0, knocked: 0, rebooted: 0 };
  fillWithBots(match, skill);
  match.pace.focus = match.players[0];
  match.events.on('eliminated', ({ how }) => { log.how[how] = (log.how[how] ?? 0) + 1; });
  match.events.on('built', () => log.built++); match.events.on('used', () => log.healed++); match.events.on('chestOpened', () => log.opened++); match.events.on('relaunched', () => log.rebooted++); match.events.on('playerRevived', () => log.revived++); match.events.on('playerKnocked', () => log.knocked++);
  let sum = 0, n = 0;
  while (match.phase !== 'over' && match.time < most) {
    const t = performance.now();
    match.step();
    const ms = performance.now() - t;
    sum += ms; n++; log.steps.push(ms);
    if (match.pace.focus.out) match.pace.focus = match.living[0];
    if (match.phase !== 'wait' && Math.floor(match.time / 30) > Math.floor((match.time - STEP) / 30)) { log.alive.push(match.living.length); watch?.(match, log); }
  }
  log.steps.sort((a, b) => a - b);
  return { match, log, mean: sum / n, p99: log.steps[Math.floor(n * 0.99)], worst: log.steps.at(-1) };
}

if (import.meta.url === `file://${process.argv[1]}`) for (let i = 1; i <= +(process.argv[2] ?? 2); i++) {
  const { match, log, mean, p99, worst } = await playMatch({ seed: i, mode: process.argv[3] ?? 'solo', skill: +(process.argv[4] ?? 0.35) });
  const w = match.living[0];
  console.log(`match ${i}: ${match.phase} at ${(match.time / 60).toFixed(1)} min, winner ${w?.name} (${w?.persona}) elims ${w?.score.elims}`);
  console.log('  alive every 30 s:', log.alive.join(' '), '\n  how:', JSON.stringify(log.how), `built ${log.built} healed ${log.healed} opened ${log.opened} knocked ${log.knocked} revived ${log.revived} rebooted ${log.rebooted}`);
  console.log(`  step mean ${mean.toFixed(2)} ms, p99 ${p99.toFixed(2)}, worst ${worst.toFixed(1)}`);
}
