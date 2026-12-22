// Starts the test room and connects its parts.
import * as THREE from 'three';
import { createPatrol } from '../shared/ai/patrol.js';
import { createRandom } from '../shared/sim/random.js';
import { Simulation, STEP } from '../shared/sim/simulation.js';
import { initPhysics } from '../shared/world/physics.js';
import { testGrounds as level } from '../shared/world/harbor.js';
import { Input } from './core/input.js';
import { Loop } from './core/loop.js';
import { settings } from './core/settings.js';
import { Actor } from './game/actor.js';
import { FollowCamera } from './game/camera.js';
import { Course } from './game/course.js';
import { buildRoom } from './render/room.js';
import { loadSalvager, SALVAGERS } from './render/salvager.js';
import { Stage } from './render/stage.js';
import { Water } from './render/water.js';
import { Hud } from './ui/hud.js';
import { Menu } from './ui/menu.js';

if (!SALVAGERS[settings.salvager]) settings.salvager = 'odile';
if (!level.starts[settings.start]) settings.start = 'harbor';
const game = {};
const menu = new Menu({ play: () => setPlaying(true), choose: (who) => game.choose?.(who), place: () => game.place?.(), change: () => game.applySettings?.() });

function setPlaying(on) {
  if (!game.loop) return;
  if (on && !menu.started) game.begin();
  game.loop.paused = !on;
  game.input.setActive(on);
  menu.show(!on);
}

async function start() {
  const canvas = document.getElementById('view');
  if (!document.createElement('canvas').getContext('webgl2')) {
    menu.fail('This browser cannot run WebGL 2, which WEBNITE needs. Update your browser or turn on hardware acceleration.');
    return;
  }
  let done = 0;
  const jobs = [initPhysics(), ...Object.keys(SALVAGERS).map((who) => loadSalvager(who))];
  await Promise.all(jobs.map((job) => job.then(() => menu.progress(++done / jobs.length))));

  const stage = new Stage(canvas), sim = new Simulation(level), hud = new Hud(), water = new Water(level.water);
  const courses = level.courses.map((plan) => new Course(plan));
  stage.scene.add(buildRoom(level), water.group, ...courses.map((c) => c.group));
  const follow = new FollowCamera(sim.world, innerWidth / innerHeight);
  const input = new Input(canvas, onAction);
  const player = sim.add('you', level.starts[settings.start], () => {
    const command = input.sample(follow.yaw, follow.pitch);
    command.aimAt = game.aimAt ?? null;
    return command;
  });
  const you = new Actor(player, settings.salvager, 0);
  const actors = [you];
  const others = () => Object.keys(SALVAGERS).filter((w) => w !== you.who);
  level.patrols.forEach((route, i) => {
    const think = createPatrol(route, createRandom(101 + i));
    const [x, z] = route.points[0];
    const walker = sim.add(`walker${i}`, { position: [x, 0, z], yaw: Math.PI }, () => think(walker, STEP, player.position));
    actors.push(new Actor(walker, others()[i], i + 1));
  });
  for (const a of actors) stage.scene.add(a.salvager.model, a.line.group);

  const byPlayer = new Map(actors.map((a) => [a.player, a]));
  sim.events.on('playerJumped', ({ player: p }) => byPlayer.get(p).animator.jumped());
  sim.events.on('playerLanded', ({ player: p, height, hard, hurts }) => {
    byPlayer.get(p).animator.landed(height, hard);
    if (p !== player) return;
    follow.landed(hard, height, settings.cameraShake);
    if (hard) hud.say(`Hard landing from ${height.toFixed(1)} m${hurts ? ', high enough to hurt' : ''}`);
  });
  sim.events.on('playerMantled', ({ player: p, height }) => { if (p === player) hud.say(`Climbed ${height.toFixed(1)} m`); });
  sim.events.on('playerSlid', ({ player: p }) => { if (p === player) hud.say(`Slide at ${p.flatSpeed.toFixed(1)} m/s`); });

  sim.events.on('playerSplashed', ({ player: p, speed }) => { water.splash(p.position.x, p.position.z, speed); });
  sim.events.on('playerSurfaced', ({ player: p, breath }) => { water.ring(p.position.x, p.position.z, 1.4); if (p === player && breath < 3) hud.say('Air! Just in time'); });
  sim.events.on('playerOutOfBreath', ({ player: p }) => { if (p === player) hud.say('Out of breath. Heading for the surface'); });
  sim.events.on('grappleMissed', ({ player: p }) => { if (p === player) hud.say('The hook found nothing to hold'); });
  sim.events.on('grappleReleased', ({ player: p, reason }) => { if (p === player && reason === 'snapped') hud.say('The rope snapped on a wall'); });

  function toStart() {
    const { position, yaw } = level.starts[settings.start];
    player.teleport(position, yaw);
    for (const c of courses) c.reset();
    you.capture();
    follow.pivot = null;
    follow.yaw = yaw;
    follow.pitch = -0.12;
  }
  function onAction(action) {
    if (action === 'debug') hud.toggleDebug();
    if (action === 'shoulder') follow.swapShoulder();
    if (action === 'pause' && menu.started) setPlaying(game.loop.paused);
    if (action === 'reset') toStart();
  }

  game.choose = (who) => {
    you.wear(who);
    others().forEach((w, i) => { if (actors[i + 1].who !== w) actors[i + 1].wear(w); });
  };
  const settle = () => { for (let i = 0; i < 90; i++) { sim.step(); for (const a of actors) { a.capture(); a.draw(STEP, 1); } } };
  game.place = () => { toStart(); settle(); if (!menu.started) player.yaw = 0.62; };
  game.applySettings = () => { stage.scale = settings.resolution; stage.resize(follow.camera); };
  game.input = input;
  // The title pose faces the light; play starts looking down the course.
  player.yaw = 0.62;
  game.begin = () => { player.yaw = follow.yaw = level.starts[settings.start].yaw; };

  const portrait = new THREE.Vector3();
  let shown = 0;
  game.loop = new Loop(STEP, () => {
    for (const a of actors) a.capture();
    sim.step();
    for (const c of courses) {
      const before = c.running, news = c.step(player);
      if (news) hud.say(news, 4);
      if (c.running && !before) for (const other of courses) if (other !== c) other.reset(); // One course at a time.
    }
  }, (dt, alpha) => {
    input.pollPad();
    const look = input.takeLook(dt, player.aiming);
    if (!game.loop.paused) follow.turn(look.x, look.y);
    for (const a of actors) a.draw(dt, alpha);
    if (menu.started) you.salvager.setFade(follow.update(dt, you.drawn, player, settings));
    else {
      // Title view: the chosen salvager, seen from the front, beside the panel.
      shown += dt;
      const p = you.drawn, turn = player.yaw + 0.42 + Math.sin(shown * 0.25) * 0.18, cam = follow.camera, wide = cam.aspect > 1;
      portrait.set(p.x + Math.sin(turn) * 3.1, p.y + 1.25, p.z + Math.cos(turn) * 3.1);
      cam.position.copy(portrait);
      cam.lookAt(p.x + (wide ? Math.cos(turn) * -0.95 : 0), p.y + (wide ? 0.98 : 0.55), p.z + (wide ? Math.sin(turn) * 0.95 : 0));
      if (cam.fov !== 42) { cam.fov = 42; cam.updateProjectionMatrix(); }
    }
    game.aimAt = menu.started ? follow.hookPoint(you.drawn, player) : null;
    water.update(game.loop.paused ? 0 : dt, actors.map((a) => a.player));
    for (const c of courses) c.draw(shown += 0.5 * dt);
    stage.dive(menu.started && follow.under);
    stage.follow(you.drawn);
    stage.render(follow.camera);
    hud.update(dt, player, game.aimAt, courses.find((c) => c.running), () => {
      const { render, memory } = stage.renderer.info, p = player.position, l = game.loop;
      return [`${(1000 / l.frameMs).toFixed(0)} fps   ${l.frameMs.toFixed(1)} ms   step ${l.stepMs.toFixed(2)} ms`,
        `draw calls ${render.calls}   triangles ${render.triangles.toLocaleString('en')}`, `geometries ${memory.geometries}   textures ${memory.textures}`,
        `position ${p.x.toFixed(2)}  ${p.y.toFixed(2)}  ${p.z.toFixed(2)}`, `state ${player.state}   vertical ${player.velocity.y.toFixed(2)} m/s`,
        `floor slope ${THREE.MathUtils.radToDeg(Math.acos(Math.min(1, player.floorNormal.y))).toFixed(0)}\u00b0`, 'network delay: offline'].join('\n');
    });
  });
  settle(); // Let everyone find the floor.
  game.applySettings();
  addEventListener('resize', () => stage.resize(follow.camera));
  document.addEventListener('visibilitychange', () => { if (document.hidden && !game.loop.paused) setPlaying(false); });
  if (import.meta.env.DEV) window.webnite = { game, sim, player, follow, actors, stage, hud, water, courses };
  game.loop.start();
  menu.ready();
}

start().catch((error) => {
  console.error(error);
  menu.fail('The game could not load. Check your connection, then reload the page.');
});
