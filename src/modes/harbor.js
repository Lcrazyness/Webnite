// The harbor: one-on-one duels and free practice with the grapple, swimming and courses.
import { gunItem } from '../../shared/rules/customDuel.js';
import { Weapon } from '../../shared/rules/weapon.js';
import { createPatrol } from '../../shared/ai/patrol.js';
import { Nav } from '../../shared/ai/nav.js';
import { applyResult } from '../../shared/rules/progress.js';
import { finishDuel, kitOf } from '../../shared/rules/profile.js';
import { createRandom } from '../../shared/sim/random.js';
import { Simulation, STEP } from '../../shared/sim/simulation.js';
import { testGrounds as level } from '../../shared/world/grounds.js';
import { CENTER, HALF, yard } from '../../shared/world/yard.js';
import * as THREE from 'three';
import { play } from '../core/audio.js';
import { settings } from '../core/settings.js';
import { store } from '../core/store.js';
import { Actor } from '../game/actor.js';
import { FollowCamera } from '../game/camera.js';
import { Course } from '../game/course.js';
import { DuelMode } from '../game/duelMode.js';
import { listen } from '../game/feedback.js';
import { OnlineDuel } from '../net/duel.js';
import { Effects } from '../render/effects.js';
import { buildRoom } from '../render/room.js';
import { SALVAGERS } from '../render/salvager.js';
import { Water } from '../render/water.js';
import { MatchChat } from '../ui/chat.js';
import { Hud } from '../ui/hud.js';
import { hideResult, showResult } from '../ui/result.js';

const $ = (id) => document.getElementById(id);

/** Level and rank. Closing the page during a ranked duel cost that duel. */
export function settleUnfinished() {
  const { profile } = store;
  if (!profile.progress.unfinished) return;
  const { progress } = applyResult(profile.progress, { won: false, ranked: true, damage: 0, roundsWon: 0, roundsLost: 2 });
  store.set({ ...profile, progress: { ...progress, unfinished: false } });
}

export class HarborMode {
  look = 'harbor';

  constructor(app) {
    this.app = app;
    const { stage, input } = app, sim = this.sim = new Simulation(level, Date.now()), hud = this.hud = new Hud(), water = this.water = new Water(level.water), effects = this.effects = new Effects();
    this.root = new THREE.Group();
    const courses = this.courses = level.courses.map((plan) => new Course(plan));
    this.root.add(buildRoom(level), water.group, effects.group, ...courses.map((c) => c.group));
    stage.scene.add(this.root);
    const follow = this.follow = new FollowCamera(sim.world, innerWidth / innerHeight);
    if (!level.starts[settings.start]) settings.start = 'harbor';

    const player = this.player = sim.add('you', level.starts[settings.start], () => {
      const command = input.sample(follow.yaw, follow.pitch);
      command.aimAt = this.aimAt ?? null;
      command.shootAt = this.shootAt ?? null;
      if (this.duels.frozen) Object.assign(command, { moveX: 0, moveZ: 0, jump: false, crouch: false, fire: false, grapple: false, reload: false });
      return command;
    });
    const foePlayer = sim.add('foe', yard.spawns[1], () => null);
    sim.arm(player); sim.arm(foePlayer);
    const kit = kitOf(store.profile.equipped), you = this.you = new Actor(player, kit.who, 0, kit), foe = this.foe = new Actor(foePlayer, this.#others()[0], 9);
    this.walkers = level.patrols.map((route, i) => {
      const think = createPatrol(route, createRandom(101 + i)), [x, z] = route.points[0];
      const walker = sim.add(`walker${i}`, { position: [x, 0, z], yaw: Math.PI }, () => think(walker, STEP, player.position));
      walker.safe = true;
      return new Actor(walker, this.#others()[i], i + 1);
    });
    this.actors = [you, foe, ...this.walkers];
    for (const a of this.actors) this.root.add(a.salvager.model, a.line.group);

    const duels = this.duels = this.bots = new DuelMode({ sim, you, foe, nav: new Nav(yard, CENTER, HALF), progress: store.profile.progress, save: (progress) => store.set({ ...store.profile, progress }), record: (r) => store.set(finishDuel(store.profile, r)),
      pickWho: (random) => { const all = this.#others(); return all[Math.floor(random() * all.length)]; },
      addBot: () => { const n = this.actors.length, p = sim.add(`bot${n}`, yard.spawns[1], () => null); sim.arm(p); const a = new Actor(p, this.#others()[n % 3], n + 9); this.actors.push(a); this.root.add(a.salvager.model, a.line.group); return a; } });
    // Everyone in an online duel sits in a seat of their own, moved by another computer or by a bot.
    const add = (n) => { const p = sim.add(`online${n}`, yard.spawns[1], () => null); sim.arm(p); const a = new Actor(p, this.#others()[n % 3], n + 20); this.actors.push(a); this.root.add(a.salvager.model, a.line.group); return a; };
    this.chat = new MatchChat(app.room, { opened: (on) => { if (app.playing && !app.paused && !app.held) input.freeze(on); }, emote: (id) => this.online.emote(id) });
    this.online = new OnlineDuel({ sim, you, add, nav: duels.nav, room: app.room, hud, nameOf: (who) => SALVAGERS[who], dress: (a, f) => { const theirs = f.worn ? kitOf(f.worn) : { who: f.who }; a.wear(theirs.who, theirs); }, profile: () => store.profile, save: (progress) => store.set({ ...store.profile, progress }), record: (r) => store.set(finishDuel(store.profile, r)) });
    listen({ sim, player, actors: this.actors, follow, hud, water, effects, mode: this });
    this.online.onDone = duels.onDone = (result) => { app.hold(); this.chat.show(false); $('hud').hidden = true; this.found = !!result.found; showResult(result); this.#asked(); };
    $('rematch').addEventListener('click', () => { if (this.last.kind === 'online') { if (this.found) { hideResult(); app.toLobby('friends'); if (app.room.canFind) app.room.find(true); return; } app.room.again(!app.room.want); return; } hideResult(); app.launch(this.last); });
    $('to-menu').addEventListener('click', () => { hideResult(); if (this.last.kind !== 'online') return app.toLobby(); app.room.again(false); app.toLobby('friends'); });
    app.room.on(() => this.#asked());
    sim.events.on('roundReady', () => { for (const a of this.duels.actors ?? []) a.capture(); this.#face(player.yaw); });
    this.time = 0; this.fallen = 0;
  }

  #others() { const mine = this.you?.who ?? kitOf(store.profile.equipped).who; return Object.keys(SALVAGERS).filter((w) => w !== mine); }
  /** The card after an online duel: another match needs both players. */
  #asked() {
    if (this.last?.kind !== 'online' || $('result').hidden) return;
    const { room } = this.app, { all, yes } = room.votes;
    if (this.found) { $('rematch').disabled = !room.host; $('rematch').textContent = room.host ? 'Find another team' : `${room.person(0).name} can look for another team`; $('result-next').hidden = true; return; }
    const solo = all === 1, stuck = !room.open || (solo && (!room.host || !!room.problem)), keen = [...room.wanted].map((s) => room.person(s).name);
    $('rematch').disabled = stuck;
    $('rematch').textContent = solo ? (stuck ? 'Nobody left to play' : 'Play again') : room.want ? `Waiting for the others, ${yes} of ${all}` : keen.length ? 'Play the rematch' : 'Ask for a rematch';
    $('result-next').hidden = !keen.length || room.want;
    $('result-next').textContent = keen.length === 1 ? `${keen[0]} wants a rematch.` : `${keen.length} players want a rematch.`;
  }

  get shown() { return this.duels.active ? this.duels.actors : [this.you, ...this.walkers]; }

  start(options) {
    this.last = options;
    this.duels.stop(); this.duels = options.kind === 'online' ? this.online : this.bots;
    $('rematch').disabled = false; $('rematch').textContent = 'Play again';
    const { sim, you, hud } = this, kit = kitOf(store.profile.equipped);
    this.firstPerson = false; this.follow.firstPerson = false; you.setFirstPerson(false);
    you.wear(kit.who, kit);
    this.#others().forEach((w, i) => { if (this.walkers[i] && this.walkers[i].who !== w) this.walkers[i].wear(w); });
    hud.clear(); $('hud').hidden = false;
    this.follow.camera.aspect = innerWidth / innerHeight; this.follow.camera.updateProjectionMatrix();
    const { duels } = this;
    duels.progress = store.profile.progress;
    if (options.kind === 'online') {
      duels.start(options.plan); this.chat.show(true);
      for (const a of duels.actors) a.capture();
      this.#face(this.player.yaw);
    } else if (options.kind === 'explore') { duels.stop(); this.player.weapon.equip(gunItem('rivet')); this.toStart(); } else {
      const foes = this.#others();
      duels.start(foes.includes(settings.foe) ? settings.foe : foes[Math.floor(Math.random() * foes.length)], !!options.ranked, options.custom ? structuredClone(settings.duel) : null);
      for (const a of this.duels.actors) a.capture();
      this.#face(this.player.yaw);
    }
    for (const a of this.actors) { const on = this.shown.includes(a); a.show(on); if (a === you || this.walkers.includes(a)) sim.actors.get(a.player.id).active = on; }
    this.root.visible = true;
  }

  /** The chat is the one panel here. */
  get panel() { return this.chat.on ? 'chat' : null; }
  open(panel) { this.chat.open(panel === 'chat'); }

  leave() { this.chat.show(false); this.duels.forfeit(); for (const a of this.actors) a.setFirstPerson(false); this.firstPerson = false; this.follow.firstPerson = false; hideResult(); $('hud').hidden = true; this.root.visible = false; }
  /** Other people are in this match, so it cannot stop for one of them. */
  get live() { return this.duels === this.online && this.online.active; }
  get leaveCosts() { return this.live ? 'Leave the match' : this.duels.active && this.duels.ranked ? 'Leave, and lose this ranked duel' : ''; }

  #face(yaw) { this.you.capture(); this.follow.pivot = null; this.follow.yaw = yaw; this.follow.pitch = -0.12; }
  toStart() {
    const { position, yaw } = level.starts[settings.start];
    this.player.refresh();
    this.player.teleport(position, yaw);
    for (const c of this.courses) c.reset();
    this.#face(yaw);
  }

  get touchState() { return { on: !this.chat.on, kind: 'harbor', gun: true, chat: this.live }; }

  onAction(action) {
    if (this.live && (action === 'chat' || action === 'emote')) { if (!this.chat.on) this.chat.open(true, action === 'chat'); return; }
    if (action === 'debug') this.hud.toggleDebug();
    if (action === 'view') { this.firstPerson = !this.firstPerson; this.follow.firstPerson = this.firstPerson; this.you.setFirstPerson(this.firstPerson); play('click', { bus: 'interface' }); }
    if (action === 'shoulder') this.follow.swapShoulder();
    if (action === 'reset' && !this.duels.active) this.toStart();
  }

  step() {
    const { player, courses, duels, hud } = this;
    for (const a of this.actors) a.capture();
    if (this.live) this.online.before();
    this.sim.step();
    if (duels.active) { duels.step(); return; }
    // Knocked out while exploring: get up at the start.
    this.fallen = player.alive ? 0 : this.fallen + STEP;
    if (this.fallen > 2.5) this.toStart();
    for (const c of courses) {
      const before = c.running, news = c.step(player);
      if (news) hud.say(news, 4);
      if (c.running && !before) for (const other of courses) if (other !== c) other.reset(); // One course at a time.
    }
  }

  draw(dt, alpha, paused) {
    const { app: { input, stage }, follow, you, player, duels } = this;
    this.time += dt;
    const look = input.takeLook(dt, player.aiming);
    if (!paused) follow.turn(look.x, look.y);
    // Knocked out while your team fights on: watch one of them.
    const seen = player.alive || !duels.active ? you : duels.mates.find((a) => a === this.watched && a.player.alive) ?? duels.mates.find((a) => a.player.alive) ?? you;
    if (seen !== this.watched) { this.watched?.salvager.setFade(1); this.watched = seen; follow.pivot = null; }
    const firstPersonActive = this.firstPerson && seen === you && player.alive && !player.emote;
    follow.firstPerson = firstPersonActive;
    for (const a of this.shown) { a.setFirstPerson(firstPersonActive && a === you); a.draw(dt, alpha); }
    const solid = follow.update(dt, seen.drawn, seen.player, settings);
    seen.salvager.setFade(solid);
    if (solid <= 0.4) seen.gun.visible = false;
    this.aimAt = follow.hookPoint(you.drawn, player);
    this.shootAt = follow.shotPoint(you.drawn, player);
    const moving = paused ? 0 : dt;
    this.water.update(moving, this.shown.map((a) => a.player));
    this.effects.update(moving, follow.camera);
    for (const c of this.courses) { c.group.visible = !duels.active; c.draw(this.time); }
    stage.dive(follow.under);
    stage.follow(seen.drawn);
    stage.render(follow.camera, firstPersonActive ? you.look(moving, { camera: follow.camera, yaw: follow.yaw, pitch: follow.pitch, aim: follow.aim, shake: settings.cameraShake }, stage) : null);
    this.hud.update(dt, player, { yaw: follow.yaw, fov: follow.camera.fov, aimAt: this.aimAt, blocked: this.#blocked(), course: duels.active ? null : this.courses.find((c) => c.running), score: this.#score(), camera: follow.camera, mates: duels.active ? duels.mates : [], watching: seen === you ? null : seen.label ?? SALVAGERS[seen.who], stats: () => [...debugLines(this.app), `bot skill ${duels.active && !this.live ? duels.skill.toFixed(2) : 'none'}`].join('\n') });
  }

  /** Is something close by in the way of a shot at the crosshair? */
  #blocked() {
    const { player } = this;
    if (!Weapon.canUse(player)) return false;
    const at = this.shootAt, p = player.position, hit = player.weapon.trace(player, Weapon.direction(player, at));
    return !!hit && !hit.owner && !player.others(hit.collider.handle) && hit.timeOfImpact < Math.hypot(at.x - p.x, at.y - p.y - 1.5, at.z - p.z) - 1.2;
  }
  #score() {
    const { duels, foe } = this, d = duels.duel;
    if (!d || d.phase === 'wait') return null;
    const left = Math.max(0, Math.ceil(d.phase === 'fight' ? d.clock : 0)), clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (duels.custom) { const [a, b] = d.sides.map((s) => s.filter((p) => p.alive).length); return { you: `Your team, ${a} left`, now: `${d.score[0]} : ${d.score[1]}`, foe: `${b} left, other team${d.phase === 'fight' ? `   ${clock}` : ''}` }; }
    if (duels === this.online) return { you: 'You', now: `${d.score[0]} : ${d.score[1]}`, foe: `${duels.name}${d.phase === 'fight' ? `   ${clock}` : ''}` };
    return { you: 'You', now: `${d.score[0]} : ${d.score[1]}`, foe: `${SALVAGERS[foe.who]}, ${duels.tier}${d.phase === 'fight' ? `   ${clock}` : ''}` };
  }
}

/** The lines every mode shows in the F3 panel. */
export function debugLines({ stage, loop, mode, room }) {
  const { render, memory } = stage.renderer.info, p = mode.player.position;
  return [`${(1000 / loop.frameMs).toFixed(0)} fps   ${loop.frameMs.toFixed(1)} ms   step ${loop.stepMs.toFixed(2)} ms`,
    `draw calls ${render.calls}   triangles ${render.triangles.toLocaleString('en')}`, `geometries ${memory.geometries}   textures ${memory.textures}`,
    `position ${p.x.toFixed(2)}  ${p.y.toFixed(2)}  ${p.z.toFixed(2)}`, `state ${mode.player.state}   vertical ${mode.player.velocity.y.toFixed(2)} m/s`, mode.live && room.link ? `network delay ${Math.round(room.link.ping ?? 0)} ms, ${room.link.direct ? 'direct' : 'through the server'}   shown ${Math.round(mode.online.late)} ms late` : 'network delay: offline'];
}
