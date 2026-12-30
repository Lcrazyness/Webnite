// Turns match events into sound, sparks and HUD messages.
import { device } from '../core/device.js';
import * as THREE from 'three';
import items from '../../config/items.json' with { type: 'json' };
import guns from '../../config/weapons.json' with { type: 'json' };
import { describe } from '../../shared/rules/inventory.js';
import { engine, play } from '../core/audio.js';
import { settings } from '../core/settings.js';

const RAD = Math.PI / 180, SOUND = { pistol: 'pistol', smg: 'smg', ar: 'ar', shotgun: 'shotgun', sniper: 'sniper', explosive: 'explosive' }, to = new THREE.Vector3(), from = new THREE.Vector3();
const HOW = { pickaxe: 'with a pickaxe', storm: 'in the storm', rocket: 'with a Depth Charger', 'bled out': '', 'team wiped': '', vehicle: 'with a vehicle', fell: 'by falling', '': '' };
const MODE_INFO = {
  gunGame: ['Gun Game', 'Each elimination unlocks the next weapon'],
  beacon: ['Capture the Beacon', 'Stand in a control point to capture and hold it'],
  rally: ['Vehicle Rally', 'Enter a vehicle and pass every checkpoint in order'],
};
const modeLabel = (id) => MODE_INFO[id]?.[0] ?? 'Island mode';
const objectiveHelp = (id) => MODE_INFO[id]?.[1] ?? '';
export const howText = (how) => HOW[how] ?? `with a ${guns.types[how]?.name ?? how}`;

/** Listen to one match. The match is thrown away afterwards, and these listeners with it. */
export function hearMatch(mode) {
  const { match, player, hud, field, view, effects, trails, follow } = mode, { events } = match, near = (p) => ({ at: p.position });
  const mine = (name, tell) => events.on(name, (e) => { if (e.player === player) tell(e); });
  const actorOf = (p) => (p === player ? mode.you : mode.actors.get(p));
  const team = (p) => p.team === player.team;

  events.on('playerJumped', ({ player: p }) => { actorOf(p)?.animator.jumped(); play('jump', { ...near(p), far: 25 }); });
  events.on('playerLanded', ({ player: p, height, hard }) => { actorOf(p)?.animator.landed(height, hard); play('land', { ...near(p), volume: Math.min(1, 0.25 + height * 0.12), far: 35 }); if (p === player) follow.landed(hard, height, settings.cameraShake); });
  events.on('playerSplashed', ({ player: p, speed }) => { mode.water.splash(p.position.x, p.position.z, speed); play('splash', near(p)); });
  events.on('playerSurfaced', ({ player: p }) => mode.water.ring(p.position.x, p.position.z, 1.4));
  events.on('gliderOpened', ({ player: p }) => play('glider', { ...near(p), far: 60 }));
  events.on('playerTouchedDown', ({ player: p }) => { actorOf(p)?.animator.landed(1.5, false); play('land', near(p)); trails.ring(p.position.x, p.position.y + 0.1, p.position.z, 10, 1.6, { color: '#E8DCC0', size: 0.16, life: 0.6 }); });

  events.on('weaponFired', ({ player: p, spec, rays }) => {
    const actor = actorOf(p);
    actor?.animator.fired();
    const barrel = actor ? actor.barrel() : from.set(p.position.x, p.position.y + 1.4, p.position.z);
    rays.forEach((r, i) => {
      to.set(r.to.x, r.to.y, r.to.z);
      if (i < 4) effects.shot(barrel, to);
      if (r.normal && i < 6) effects.chip(to, r.normal, r.target ? (r.head ? 'head' : r.target.health.armor > 0 ? 'armor' : 'body') : 'wall', rays.length > 1 ? 2 : 5);
    });
    play(SOUND[spec.class] ?? 'ar', { ...(p === player ? {} : near(p)), far: spec.class === 'sniper' ? 200 : 130, volume: p === player ? 0.8 : 0.9, gap: 0.02 });
    if (p !== player) return;
    const [up, side] = spec.kick, k = p.aiming ? 0.7 : 1;
    follow.turn((Math.random() * 2 - 1) * side * RAD * k, -up * RAD * k);
  });
  events.on('rocketFired', ({ player: p }) => { play('explosive', near(p)); });
  events.on('exploded', ({ x, y, z, r }) => { play('boom', { at: { x, z }, far: 200 }); trails.ring(x, y, z, 26, r * 1.3, { color: '#FFB347', size: 0.7, life: 0.55, tall: 2, vy: 3 }); trails.ring(x, y, z, 18, r * 0.7, { color: '#5A4A44', size: 0.8, life: 1.1, tall: 3, vy: 2.5 }); });
  mine('weaponReloading', () => play('reload'));
  mine('weaponEmpty', () => { play('empty', { gap: 0.2 }); hud.say('Out of ammo'); });

  events.on('playerHurt', ({ player: p, from: who, head, taken, broke, how }) => {
    if (p === player) {
      if (who && who !== player) hud.struck(who.position);
      hud.pain(taken); if (how !== 'bled out') play(how === 'storm' ? 'storm' : 'hurt', { gap: 0.12 });
      if (broke) { play('crack'); hud.say('Shield broken'); }
    } else if (who === player && how !== 'bled out') {
      hud.mark(!p.alive || p.knocked ? 'fell' : head ? 'head' : 'body');
      play(head ? 'head' : 'hit', { bus: 'effects', gap: 0.02 });
      if (broke) play('crack');
      if (settings.damageNumbers) hud.number(p, taken, head, p.health.armor > 0 || broke);
    }
  });
  events.on('playerKnocked', ({ player: p, from: who }) => {
    hud.feed({ by: who, player: p, how: '', word: 'knocked', mine: who === player || team(p) });
    if (p === player) { hud.announce('Knocked down', 'Crawl to a teammate. They can lift you back up', 'bad'); play('down'); } else if (team(p)) hud.announce(`${p.name} is down`, device.touch ? 'Go to them and hold the card that appears' : 'Hold E beside them to lift them up', 'bad'); else if (who === player) { hud.announce('', `Knocked ${p.name}`, 'elim'); play('elim'); }
  });
  // Teammates talk: where they see someone, and when they leave you something.
  events.on('spotted', ({ player: p, at }) => { if (!team(p) || player.out) return; play('ping', { bus: 'interface', volume: 0.7 }); mode.pings = mode.pings.slice(-2); mode.pings.push({ x: at.x, y: at.y + 1, z: at.z, life: 5, enemy: true }); hud.say(`${p.name}: Enemy spotted, ${Math.round(Math.hypot(at.x - player.position.x, at.z - player.position.z))} m`); });
  events.on('shared', ({ player: p, to, item }) => { if (to === player) { play('pickup'); hud.say(`${p.name} dropped you ${describe(item).name}`); } });
  events.on('playerRevived', ({ player: p }) => { if (team(p)) { play('healed'); hud.say(p === player ? 'You are back up' : `${p.name} is back up`); } });
  events.on('eliminated', ({ player: p, by, how, distance, left, objective = false }) => {
    hud.feed({ by, player: p, how, word: objective && !by ? 'respawn' : 'eliminated', mine: by === player || team(p) });
    const { x, y, z } = p.position;
    trails.ring(x, y + 0.3, z, 26, 0.5, { color: '#7FE6FF', size: 0.13, life: 1.4, tall: 1.6, vy: 2.6 });
    if (p === player && objective) { hud.announce('Respawning', 'Back in the objective round shortly', 'supply'); engine(null); mode.waitToWatch = 2.2; }
    else if (p === player) { player.eliminatedBy = by && by !== player ? { name: by.name, health: Math.ceil(by.health.now), shield: Math.ceil(by.health.armor), how } : { name: null, how }; mode.app.input.release(); engine(null); if (match.living.some((o) => o.team === player.team)) { hud.announce('Eliminated', 'A teammate can bring your card to a reboot tower', 'bad'); mode.waitToWatch = 2.2; } }
    else if (by === player) { play('elim', { gap: 0.2 }); hud.announce(`${player.score.elims}`, `Eliminated ${p.name}${objective ? ' · respawning' : ''}${distance > 1 ? ` from ${Math.round(distance)} m` : ''}`, 'elim'); }
    if (p !== player && by !== player && left && [50, 25, 10, 5].includes(left)) hud.say(`${left} players left`);
  });
  events.on('teamOut', ({ team: t, place }) => { if (!match.mode.objective && t === player.team) mode.finish(place); });
  events.on('matchOver', ({ team: t, winners }) => {
    if (match.mode.objective) mode.finish(player.score.place || (winners?.includes(player) ? 1 : 2));
    else if (t === player.team) mode.finish(1);
  });
  events.on('respawned', ({ player: p }) => { if (p === player) { mode.back(); mode.waitToWatch = 0; hud.announce('Back in the round', 'Your objective progress is kept', 'supply'); } });
  events.on('modeStarted', ({ mode: id }) => hud.announce(modeLabel(id), objectiveHelp(id), 'supply'));
  events.on('beaconCaptured', ({ player: p, beacon }) => { if (p === player) hud.announce('Beacon captured', `Beacon ${beacon.id + 1} is yours`, 'supply'); });
  events.on('rallyCheckpoint', ({ player: p, checkpoint }) => { if (p === player) hud.say(`Checkpoint ${checkpoint} reached`); });
  events.on('rallyFinished', ({ player: p }) => { if (p === player) hud.announce('Rally finished', 'Waiting for the results', 'supply'); });

  mine('pickedUp', ({ item }) => { play('pickup', { gap: 0.02 }); hud.picked(item); });
  mine('switched', () => play('empty', { volume: 0.6 }));
  events.on('chestOpened', ({ player: p, chest }) => { play('chest', { at: chest }); trails.ring(chest.x, chest.y + 0.7, chest.z, 16, 1.1, { color: '#FFD35A', size: 0.09, life: 0.8, tall: 1.5, vy: 2.4 }); if (p === player) hud.say(chest.kind === 'supply' ? 'Supply drop opened' : chest.kind === 'ammo' ? 'Ammo box opened' : 'Chest opened'); });
  events.on('useStarted', ({ player: p }) => play('drink', { ...near(p), far: 20 }));
  mine('useRefused', ({ item }) => { const h = items.heals[item.type]; hud.say(h.shield && !h.health ? `Shield is already at ${player.health.armor >= 100 ? 'full' : h.shieldTo} or more` : 'You do not need that now'); play('refuse', { gap: 0.4 }); });
  events.on('potionsGiven', () => { if (!player.out) { play('pickup'); hud.say('Everyone got a Shield Tonic. Drink it or save it'); } });
  mine('used', ({ type }) => { mode.tally.healed++; play('healed'); hud.say(`Used ${items.heals[type].name}`); });

  events.on('swung', ({ player: p }) => play('swing', { ...near(p), far: 18 }));
  events.on('struck', ({ player: p, at, normal, what, weak }) => { play(what === 'player' ? 'hurt' : ['wood', 'stone', 'metal'].includes(what) ? what : 'stone', { at, far: 40 }); if (weak && p === player) play('weak'); effects.chip(to.set(at.x, at.y, at.z), normal, what === 'player' ? 'body' : 'wall'); });
  mine('harvested', ({ mat, count, weak }) => hud.gain(mat, count, weak));
  events.on('thingHurt', ({ thing, by }) => { if (!thing.vehicle) view.shake(thing); if (by === player) hud.target(thing); });
  events.on('thingBroke', ({ thing }) => { view.remove(thing); play('break', { at: thing }); trails.ring(thing.x, thing.y, thing.z, 14, 1.8, { color: thing.mat === 'wood' ? '#C08B4E' : thing.mat === 'stone' ? '#A9A29B' : '#8FA5B8', size: 0.2, life: 0.7, tall: 2, vy: 1.6 }); });
  const centre = (b) => ({ x: (b.i + 0.5) * 4, z: (b.j + 0.5) * 4 });
  events.on('built', ({ piece }) => play('build', { at: centre(piece), far: 60 }));
  events.on('pieceHurt', ({ piece, by }) => { if (by === player) hud.target(piece); });
  events.on('pieceBroke', ({ piece }) => { const c = centre(piece); play('break', { at: c, far: 70 }); trails.ring(c.x, piece.q * 0.8 + 1.6, c.z, 12, 2, { color: items.mats[piece.mat].color, size: 0.22, life: 0.7, tall: 2, vy: 1 }); });

  events.on('vehicleBroke', ({ vehicle }) => { const { x, y, z } = vehicle; if (!vehicle.lastBy) { play('boom', { at: vehicle, far: 200 }); trails.ring(x, y + 0.6, z, 26, 5, { color: '#FFB347', size: 0.7, life: 0.55, tall: 2, vy: 3 }); } });
  events.on('crashed', ({ vehicle, hard }) => play('metal', { at: vehicle, volume: Math.min(1, hard / 14) }));
  mine('vehicleEntered', ({ vehicle }) => { play('metal', { volume: 0.4 }); });
  mine('vehicleLeft', () => engine(null));
  mine('cardTaken', ({ of }) => { play('pickup'); hud.announce(`${of.name}'s card`, 'Take it to a reboot tower. They are marked on the map', 'supply'); });
  events.on('relaunched', ({ player: p, by }) => { if (!team(p)) return; play('victory', { volume: 0.5 }); hud.announce(`${p.name} is back`, by === player ? '' : `Rebooted by ${by.name}`, 'supply'); if (p === player) mode.back(); });
  events.on('shipLeft', () => { play('horn'); hud.announce('The airship is on its way', device.touch ? 'Tap jump over a place you like' : 'Press jump over a place you like', ''); });
  mine('jumped', () => play('glider'));
  events.on('stormMoving', ({ phase, seconds }) => { play('warn', { bus: 'interface' }); hud.announce('The storm is closing in', `Phase ${phase}. ${seconds} seconds until it stops`, 'storm'); });
  events.on('stormWaiting', ({ seconds }) => { if (seconds) hud.announce('Storm circle set', `It moves again in ${seconds} seconds`, 'storm'); });
  events.on('supplyComing', () => { play('horn', { volume: 0.5 }); hud.announce('Supply drop incoming', 'Marked on your map', 'supply'); });
  field.version = -1;
}
export { describe };
