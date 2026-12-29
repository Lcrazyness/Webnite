// One bot against a person who strafes but never shoots: node tools/skill-lab.mjs. Shows how skill changes aim, building and healing.
import { initPhysics } from '../shared/world/physics.js';
import { Match } from '../shared/royale/match.js';
import { createAbility, createPersona } from '../shared/ai/persona.js';
import { Bot } from '../shared/royale/bot.js';
import { createRandom } from '../shared/sim/random.js';

export async function against({ skill, trials = 8, noBuild = false, shoots = true, distance = 16 }) {
  await initPhysics();
  const out = { skill, noBuild, secondsToKill: 0, hits: 0, shots: 0, built: 0, cover: 0, healed: 0 };
  for (let n = 0; n < trials; n++) {
    const match = new Match({ seed: n + 1, players: 2, noBuild }), random = createRandom(n + 9), command = { moveX: 0, moveZ: 0, yaw: 0, pitch: 0 };
    let bot;
    const you = match.join('you', 'You', () => ({ ...command, moveX: Math.floor(match.time * 0.8) % 2 ? 1 : -1 })), foe = match.join('bot', 'Bot', (p, dt) => bot.step(p, dt));
    bot = new Bot({ match, player: foe, skill, ability: createAbility(skill), persona: createPersona('tobin', random), random });
    match.pace.focus = you; match.clock = 0; match.step();
    let at, fallback;
    const flatLane = (x, z) => {
      const y = match.nav.height(x, z);
      for (let d = 0; d <= distance; d += 2) if (!match.nav.open(x, z + d) || Math.abs(match.nav.height(x, z + d) - y) > 0.5) return false;
      return true;
    };
    // Keep the skill comparison on a controlled firing lane, not on a new roof or hillside.
    for (let i = 0; i < 4000 && !at; i++) {
      const x = (random() - 0.5) * 600, z = (random() - 0.5) * 600;
      if (!match.nav.open(x, z) || !match.nav.straight(x, z, x, z + distance) || Math.abs(match.nav.height(x, z) - match.nav.height(x, z + distance)) >= 1) continue;
      fallback ??= [x, z];
      if (flatLane(x, z) && Math.abs(match.nav.height(x, z) - match.nav.height(x, z + distance)) < 0.5) at = [x, z];
    }
    at ??= fallback ?? [0, 0];
    for (const [p, z] of [[you, 0], [foe, distance]]) { p.aboard = false; p.body.collider.setEnabled(true); p.teleport([at[0], match.nav.height(at[0], at[1] + z) + 0.05, at[1] + z], z ? Math.PI : 0); p.landedAt = -99; }
    match.phase = 'play'; match.ship.gone = true; match.storm.beyond = () => -50;
    foe.inventory.add({ kind: 'gun', type: 'ar', rarity: 1, ammo: 30 }); foe.inventory.add({ kind: 'ammo', type: 'medium', count: 200 }); foe.inventory.add({ kind: 'heal', type: 'shield', count: 1 });
    foe.inventory.mats.wood = 200; you.health.now = 100; bot.yaw = Math.PI;
    match.events.on('built', () => out.built++); match.events.on('weaponFired', () => out.shots++); match.events.on('playerHurt', ({ player }) => { if (player === you) out.hits++; }); match.events.on('used', () => out.healed++);
    let t = 0, was = '';
    for (; t < 30 && !you.out && !foe.out; t += 1 / 60) { command.yaw = Math.atan2(foe.position.x - you.position.x, foe.position.z - you.position.z); match.step(); if (shoots && Math.floor(t / 1.4) > Math.floor((t - 1 / 60) / 1.4)) foe.hurt(9, { from: you }); if (bot.goalKind === 'cover' && was !== 'cover') out.cover++; was = bot.goalKind; }
    out.secondsToKill += t / trials;
  }
  return { ...out, secondsToKill: +out.secondsToKill.toFixed(1), accuracy: +(out.hits / out.shots).toFixed(2) };
}
if (import.meta.url === `file://${process.argv[1]}`) for (const noBuild of [false, true]) for (const skill of [0.05, 0.35, 0.6, 0.95]) console.log(JSON.stringify(await against({ skill, noBuild })));
