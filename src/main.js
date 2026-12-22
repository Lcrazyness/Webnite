// Starts the game and connects its parts.
import * as THREE from 'three';
import { initNav, Nav } from '../shared/ai/nav.js';
import { createPatrol } from '../shared/ai/patrol.js';
import { applyResult, cleanProgress } from '../shared/rules/progress.js';
import { Weapon } from '../shared/rules/weapon.js';
import { createRandom } from '../shared/sim/random.js';
import { Simulation, STEP } from '../shared/sim/simulation.js';
import { testGrounds as level } from '../shared/world/grounds.js';
import { initPhysics } from '../shared/world/physics.js';
import { CENTER, HALF, yard } from '../shared/world/yard.js';
import { Input } from './core/input.js';
import { Loop } from './core/loop.js';
import { readProgress, settings, writeProgress } from './core/settings.js';
import { Actor } from './game/actor.js';
import { FollowCamera } from './game/camera.js';
import { Course } from './game/course.js';
import { DuelMode } from './game/duelMode.js';
import { listen } from './game/feedback.js';
import { Effects } from './render/effects.js';
import { buildRoom } from './render/room.js';
import { loadSalvager, SALVAGERS } from './render/salvager.js';
import { Stage } from './render/stage.js';
import { Water } from './render/water.js';
import { Hud } from './ui/hud.js';
import { Menu } from './ui/menu.js';
import { hideResult, showResult } from './ui/result.js';

if (!SALVAGERS[settings.salvager]) settings.salvager = 'odile';
if (!level.starts[settings.start]) settings.start = 'harbor';
const game = {};
const menu = new Menu({ play: () => setPlaying(true), leave: () => game.leave(), choose: (who) => game.choose?.(who), place: () => game.place?.(), change: () => game.applySettings?.() });

function setPlaying(on) {
  if (!game.loop) return;
  if (on && !menu.started) { menu.started = true; game.begin(); }
  game.loop.paused = !on;
  game.input.setActive(on);
  menu.show(!on, game.duels.active && game.duels.ranked);
}

/** Level and rank from last time. Closing the page during a ranked duel cost that duel. */
function loadProgress() {
  const saved = readProgress(), progress = cleanProgress(saved);
  if (!saved.unfinished) return progress;
  const after = applyResult(progress, { won: false, ranked: true, damage: 0, roundsWon: 0, roundsLost: 2 }).progress;
  writeProgress(after);
  return after;
}

async function start() {
  const canvas = document.getElementById('view');
  if (!document.createElement('canvas').getContext('webgl2')) {
    menu.fail('This browser cannot run WebGL 2, which WEBNITE needs. Update your browser or turn on hardware acceleration.');
    return;
  }
  let done = 0;
  const jobs = [initPhysics(), initNav(), ...Object.keys(SALVAGERS).map((who) => loadSalvager(who))];
  await Promise.all(jobs.map((job) => job.then(() => menu.loading(++done / jobs.length))));

  const stage = new Stage(canvas), sim = new Simulation(level, Date.now()), hud = new Hud(), water = new Water(level.water), effects = new Effects();
  const courses = level.courses.map((plan) => new Course(plan));
  stage.scene.add(buildRoom(level), water.group, effects.group, ...courses.map((c) => c.group));
  const follow = new FollowCamera(sim.world, innerWidth / innerHeight), input = new Input(canvas, onAction);

  const player = sim.add('you', level.starts[settings.start], () => {
    const command = input.sample(follow.yaw, follow.pitch);
    command.aimAt = game.aimAt ?? null;
    command.shootAt = game.shootAt ?? null;
    if (duels.frozen) Object.assign(command, { moveX: 0, moveZ: 0, jump: false, crouch: false, fire: false, grapple: false, reload: false });
    return command;
  });
  const foePlayer = sim.add('foe', yard.spawns[1], () => null);
  sim.arm(player); sim.arm(foePlayer);
  const you = new Actor(player, settings.salvager, 0), others = () => Object.keys(SALVAGERS).filter((w) => w !== you.who);
  const foe = new Actor(foePlayer, others()[0], 9);
  const walkers = level.patrols.map((route, i) => {
    const think = createPatrol(route, createRandom(101 + i)), [x, z] = route.points[0];
    const walker = sim.add(`walker${i}`, { position: [x, 0, z], yaw: Math.PI }, () => think(walker, STEP, player.position));
    walker.safe = true;
    return new Actor(walker, others()[i], i + 1);
  });
  const actors = [you, foe, ...walkers];
  for (const a of actors) stage.scene.add(a.salvager.model, a.line.group);

  const duels = game.duels = new DuelMode({ sim, you, foe, nav: new Nav(yard, CENTER, HALF), progress: loadProgress() });
  const shown = () => (duels.active ? [you, foe] : [you, ...walkers]);
  listen({ sim, player, actors, follow, hud, water, effects, duels });
  duels.onDone = (result) => { game.loop.paused = true; input.setActive(false); document.getElementById('hud').hidden = true; showResult(result); };
  document.getElementById('rematch').addEventListener('click', () => { hideResult(); menu.started = false; setPlaying(true); });
  document.getElementById('to-menu').addEventListener('click', () => game.leave());

  function face(yaw) { you.capture(); follow.pivot = null; follow.yaw = yaw; follow.pitch = -0.12; }
  function toStart() {
    const { position, yaw } = level.starts[settings.start];
    player.refresh();
    player.teleport(position, yaw);
    for (const c of courses) c.reset();
    face(yaw);
  }
  game.toStart = toStart;
  function onAction(action) {
    if (action === 'debug') hud.toggleDebug();
    if (action === 'shoulder') follow.swapShoulder();
    if (action === 'pause' && menu.started && document.getElementById('result').hidden) setPlaying(game.loop.paused);
    if (action === 'reset' && !duels.active) toStart();
  }

  const settle = () => { for (let i = 0; i < 90; i++) { sim.step(); for (const a of actors) { a.capture(); a.draw(STEP, 1); } } };
  const pose = () => { toStart(); settle(); player.yaw = 0.62; }; // The title pose faces the light.
  function setCast() { for (const a of actors) { const on = shown().includes(a); a.show(on); if (a !== foe) sim.actors.get(a.player.id).active = on; } }
  game.choose = (who) => { you.wear(who); others().forEach((w, i) => { if (walkers[i].who !== w) walkers[i].wear(w); }); setCast(); };
  game.place = () => pose();
  game.applySettings = () => { stage.scale = settings.resolution; stage.resize(follow.camera); };
  game.input = input;
  game.begin = () => {
    hud.clear();
    if (settings.mode === 'explore') { duels.stop(); toStart(); } else {
      const foes = others();
      duels.start(foes.includes(settings.foe) ? settings.foe : foes[Math.floor(Math.random() * foes.length)], settings.mode === 'ranked');
      foe.capture();
      face(player.yaw);
    }
    setCast();
  };
  game.leave = () => {
    duels.forfeit();
    hideResult();
    menu.started = false;
    setPlaying(false);
    setCast();
    pose();
    menu.mark(duels.progress);
  };
  sim.events.on('roundReady', () => { foe.capture(); face(player.yaw); });

  const portrait = new THREE.Vector3();
  let time = 0, fallen = 0;
  game.loop = new Loop(STEP, () => {
    for (const a of actors) a.capture();
    sim.step();
    if (duels.active) { duels.step(); return; }
    // Knocked out while exploring: get up at the start.
    fallen = player.alive ? 0 : fallen + STEP;
    if (fallen > 2.5) toStart();
    for (const c of courses) {
      const before = c.running, news = c.step(player);
      if (news) hud.say(news, 4);
      if (c.running && !before) for (const other of courses) if (other !== c) other.reset(); // One course at a time.
    }
  }, (dt, alpha) => {
    input.pollPad();
    time += dt;
    const look = input.takeLook(dt, player.aiming), playing = menu.started;
    if (!game.loop.paused) follow.turn(look.x, look.y);
    for (const a of shown()) a.draw(dt, alpha);
    if (playing) { const solid = follow.update(dt, you.drawn, player, settings); you.salvager.setFade(solid); you.gun.visible = solid > 0.4; } else {
      // Title view: the chosen salvager, seen from the front, beside the panel.
      const p = you.drawn, turn = player.yaw + 0.42 + Math.sin(time * 0.25) * 0.18, cam = follow.camera, wide = cam.aspect > 1;
      portrait.set(p.x + Math.sin(turn) * 3.1, p.y + 1.25, p.z + Math.cos(turn) * 3.1);
      cam.position.copy(portrait);
      cam.lookAt(p.x + (wide ? Math.cos(turn) * -0.95 : 0), p.y + (wide ? 0.98 : 0.55), p.z + (wide ? Math.sin(turn) * 0.95 : 0));
      if (cam.fov !== 42) { cam.fov = 42; cam.updateProjectionMatrix(); }
    }
    game.aimAt = playing ? follow.hookPoint(you.drawn, player) : null;
    game.shootAt = playing ? follow.shotPoint(you.drawn, player) : null;
    const moving = game.loop.paused ? 0 : dt;
    water.update(moving, shown().map((a) => a.player));
    effects.update(moving, follow.camera);
    for (const c of courses) { c.group.visible = !duels.active; c.draw(time); }
    stage.dive(playing && follow.under);
    stage.follow(you.drawn);
    stage.render(follow.camera);
    if (playing) hud.update(dt, player, { yaw: follow.yaw, fov: follow.camera.fov, aimAt: game.aimAt, blocked: blocked(), course: duels.active ? null : courses.find((c) => c.running), score: score(), stats });
  });

  /** Is something close by in the way of a shot at the crosshair? */
  function blocked() {
    if (!Weapon.canUse(player)) return false;
    const at = game.shootAt, p = player.position, hit = player.weapon.trace(player, Weapon.direction(player, at));
    return !!hit && !player.others(hit.collider.handle) && hit.timeOfImpact < Math.hypot(at.x - p.x, at.y - p.y - 1.5, at.z - p.z) - 1.2;
  }
  function score() {
    const d = duels.duel;
    if (!d) return null;
    const left = Math.max(0, Math.ceil(d.phase === 'fight' ? d.clock : 0)), clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    return { you: 'You', now: `${d.score[0]} : ${d.score[1]}`, foe: `${SALVAGERS[foe.who]}, ${duels.tier}${d.phase === 'fight' ? `   ${clock}` : ''}` };
  }
  function stats() {
    const { render, memory } = stage.renderer.info, p = player.position, l = game.loop;
    return [`${(1000 / l.frameMs).toFixed(0)} fps   ${l.frameMs.toFixed(1)} ms   step ${l.stepMs.toFixed(2)} ms`,
      `draw calls ${render.calls}   triangles ${render.triangles.toLocaleString('en')}`, `geometries ${memory.geometries}   textures ${memory.textures}`,
      `position ${p.x.toFixed(2)}  ${p.y.toFixed(2)}  ${p.z.toFixed(2)}`, `state ${player.state}   vertical ${player.velocity.y.toFixed(2)} m/s`,
      `bot skill ${duels.active ? duels.skill.toFixed(2) : 'none'}`, 'network delay: offline'].join('\n');
  }

  player.yaw = 0.62;
  settle(); // Let everyone find the floor.
  setCast();
  game.applySettings();
  menu.mark(duels.progress);
  addEventListener('resize', () => stage.resize(follow.camera));
  document.addEventListener('visibilitychange', () => { if (document.hidden && !game.loop.paused) setPlaying(false); });
  if (import.meta.env.DEV) window.webnite = { game, sim, player, follow, actors, stage, hud, water, courses, duels, effects };
  game.loop.start();
  menu.ready();
}

start().catch((error) => {
  console.error(error);
  menu.fail('The game could not load. Check your connection, then reload the page.');
});
