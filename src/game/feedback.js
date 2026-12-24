// Turns simulation events into things you see: words, splashes, sparks and arrows.
import * as THREE from 'three';
import combat from '../../config/combat.json' with { type: 'json' };
import { SALVAGERS } from '../render/salvager.js';
import { play } from '../core/audio.js';
import { settings } from '../core/settings.js';

const RAD = Math.PI / 180;

const SOUND = { pistol: 'pistol', smg: 'smg', ar: 'ar', shotgun: 'shotgun', sniper: 'sniper' };

/** `actors` may grow while the game runs. */
export function listen({ sim, player, actors, follow, hud, water, effects, mode }) {
  const { events } = sim, actorOf = { get: (p) => actors.find((a) => a.player === p) };
  const mine = (name, tell) => events.on(name, (e) => { if (e.player === player) tell(e); });
  const to = new THREE.Vector3();

  events.on('playerJumped', ({ player: p }) => actorOf.get(p).animator.jumped());
  events.on('playerLanded', ({ player: p, height, hard }) => {
    actorOf.get(p).animator.landed(height, hard);
    if (p !== player) return;
    follow.landed(hard, height, settings.cameraShake);
    if (hard) hud.say(`Hard landing from ${height.toFixed(1)} m`);
  });
  events.on('playerSplashed', ({ player: p, speed }) => water.splash(p.position.x, p.position.z, speed));
  events.on('playerSurfaced', ({ player: p, breath }) => { water.ring(p.position.x, p.position.z, 1.4); if (p === player && breath < 3) hud.say('Air! Just in time'); });
  mine('playerOutOfBreath', () => hud.say('Out of breath. Heading for the surface'));
  mine('grappleMissed', () => hud.say('The hook found nothing to hold'));
  mine('grappleReleased', ({ reason }) => { if (reason === 'snapped') hud.say('The rope snapped on a wall'); });

  events.on('weaponFired', ({ player: p, spec, rays }) => {
    const actor = actorOf.get(p);
    play(SOUND[spec.class] ?? 'ar', { ...(p === player ? {} : { at: p.position }), gap: 0.02 });
    actor.animator.fired();
    for (const { to: at, normal, target, head } of rays) {
      to.set(at.x, at.y, at.z);
      effects.shot(actor.barrel(), to);
      if (normal) effects.chip(to, normal, target ? (head ? 'head' : target.health.armor > 0 ? 'armor' : 'body') : 'wall');
    }
    if (p !== player) return;
    const [up, side] = spec.kick, k = p.aiming ? 0.7 : 1;
    follow.turn((Math.random() * 2 - 1) * side * RAD * k, -up * RAD * k);
  });
  events.on('playerHurt', ({ player: p, from, head, broke, taken }) => {
    if (from === player && p !== player && taken > 0 && settings.damageNumbers) hud.number(p, taken, head, p.health.armor > 0 || broke);
    if (p === player) {
      if (from) hud.struck(from.position);
      if (broke) hud.say('Your armor is gone');
    } else if (from === player && p.alive) { hud.mark(head ? 'head' : 'body'); play(head ? 'head' : 'hit', { gap: 0.02 }); }
  });
  events.on('playerFell', ({ player: p, from }) => {
    if (from === player) hud.mark('fell');
    if (p === player && !mode.duels.active) hud.banner('Knocked out', 2.4);
  });

  events.on('roundReady', ({ round }) => hud.banner(`Round ${round}`, combat.duel.countdownSeconds));
  events.on('roundStarted', () => hud.banner('Fight!', 0.9));
  events.on('roundOver', ({ winner, reason }) => hud.banner(winner < 0 ? 'A draw. Go again' : `${winner === 0 ? (mode.duels.custom ? 'Your team takes the round' : 'You take the round') : mode.duels.custom ? 'The other team takes the round' : `${mode.duels.name ?? SALVAGERS[actorOf.get(mode.duels.foe.player).who]} takes the round`}${reason === 'time' ? ' on time' : ''}`, combat.duel.afterSeconds));
}
