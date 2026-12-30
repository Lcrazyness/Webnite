// A battle royale on the page: joins the match, draws it, and turns your keys into actions.
import * as THREE from 'three';
import guns from '../../config/weapons.json' with { type: 'json' };
import items from '../../config/items.json' with { type: 'json' };
import royale from '../../config/royale.json' with { type: 'json' };
import { fillWithBots } from '../../shared/royale/fill.js';
import { Match } from '../../shared/royale/match.js';
import { finishMatch, itemOf, kitOf } from '../../shared/rules/profile.js';
import { botSkill, tierOf } from '../../shared/rules/progress.js';
import { angleTo } from '../../shared/sim/math.js';
import { RAPIER } from '../../shared/world/physics.js';
import { engine, listenFrom, play } from '../core/audio.js';
import { device } from '../core/device.js';
import { RENDER_DISTANCE_SCALE, settings } from '../core/settings.js';
import { ReplayRecorder } from '../core/replays.js';
import { store } from '../core/store.js';
import { Actor } from '../game/actor.js';
import { FollowCamera } from '../game/camera.js';
import { hearMatch } from '../game/royaleFeedback.js';
import { Effects } from '../render/effects.js';
import { Field } from '../render/field.js';
import { SALVAGERS } from '../render/salvager.js';
import { thumbsFor } from '../render/thumbs.js';
import { Trails } from '../render/trails.js';
import { OnlineRoyale } from '../net/royale.js';
import { skillOf } from '../../shared/rules/customDuel.js';
import { RoyaleHud } from '../ui/royaleHud.js';
import { showSummary } from '../ui/summary.js';
import { debugLines } from './harbor.js';

const MATS = ['wood', 'stone', 'metal'], TILE = items.build.tile, HIGH = items.build.high, TRAIL = ['#FFFFFF', '#DCEFFF'];

export class RoyaleMode {
  look = 'island';

  constructor(app, view, water) {
    this.app = app; this.view = view; this.water = water;
    this.root = new THREE.Group(); app.stage.scene.add(this.root);
    this.effects = new Effects(); this.trails = new Trails();
    this.root.add(this.effects.group, this.trails.mesh);
    this.hud = new RoyaleHud(this);
    this.pool = [];
    this.root.visible = false;
  }

  start({ plan = null, ...options }) {
    // Online the server says what is played and who has which place; everyone builds the same island from the same seed.
    if (plan) options = { ...options, mode: plan.mode, noBuild: plan.noBuild, seed: plan.seed, players: undefined };
    this.options = options; this.plans = plan;
    const { profile } = store, rules = royale.modes[options.mode], { input } = this.app;
    this.view.reset();
    this.field?.dispose();
    this.field = new Field(); this.root.add(this.field.group);
    const match = this.match = new Match({ mode: options.mode, seed: options.seed ?? (Date.now() >>> 0) % 1e6 + 1, players: options.players, noBuild: options.noBuild });
    this.skill = plan ? skillOf(plan, 0.35) : botSkill(profile.progress, !!rules.ranked);
    this.follow = new FollowCamera(match.sim.world, innerWidth / innerHeight);
    this.follow.reach = 340;
    this.kit = kitOf(profile.equipped);
    const join = (name) => { const p = this.player = match.join('you', name, () => this.#command()); p.persona = this.kit.who; return p; };
    const seats = new Map();
    if (plan) {
      const places = new Map(plan.fighters.map((f) => [f.place, f]));
      fillWithBots(match, this.skill, (n) => {
        const f = places.get(n);
        if (!f) return null;
        if (f.mine) return join(profile.name);
        const p = match.join(`person${f.seat}`, f.name, () => STILL);
        p.kit = kitOf(f.worn); p.persona = p.kit.who; p.person = true; p.friend = f.seat < 4;
        seats.set(f.seat, p);
        return p;
      });
    } else { join(profile.name); fillWithBots(match, this.skill); }
    const you = this.player;
    thumbsFor(Object.keys(guns.types), Object.keys(items.heals), this.kit.wrap);
    match.pace.focus = you;
    for (const p of match.players) { p.kit = p === you ? this.kit : p.person ? p.kit : outfit(p); p.view = null; }
    this.actors = new Map();
    for (const a of this.pool) a.salvager.model.visible = false;
    this.you = new Actor(you, this.kit.who, 0, this.kit);
    this.firstPerson = false; this.follow.firstPerson = false; this.you.setFirstPerson(false);
    this.root.add(this.you.salvager.model);
    this.build = null; this.turn = 0; this.mat = 'wood'; this.edit = null; this.waitToWatch = 0; this.done = null; this.watching = null; this.panel = null; this.marker = null; this.wait = 0; this.time = 0;
    this.tally = { built: 0, healed: 0, places: new Set() };
    this.pings = [];
    you.emote = null;
    this.replay = new ReplayRecorder({ match, player: you, mode: options.mode, online: !!plan }).start();
    hearMatch(this);
    this.follow.yaw = 0; this.follow.pitch = -0.1;
    this.hud.start();
    this.root.visible = true;
    input.freeze(false);
    this.online = plan ? new OnlineRoyale({ match, me: you, room: this.app.room, seats, id: plan.id, say: (t) => this.hud.say(t), watching: () => this.watching, pinged: (at, who) => { if (you.out) return; this.pings = this.pings.slice(-3); this.pings.push({ ...at, life: 8 }); play('ping', { bus: 'interface' }); this.hud.say(`${who.name} marked a spot`); } }) : null;
    this.app.chat.show(!!plan);
  }

  /** Other people are in this match, so it cannot stop for one of them. */
  get live() { return !!this.online && !this.online.over; }
  /** Would leaving now go into the career? */
  get counts() { return !!this.done || this.match?.phase !== 'wait'; }

  get leaveCosts() { return this.done || this.match.phase === 'wait' ? '' : 'Leave match'; }
  /** Whoever the camera is on. */
  get subject() { return this.watching ?? this.player; }

  /* ---- Your keys ---- */

  #command() {
    const { app: { input }, follow, player, match } = this, c = input.sample(follow.yaw, follow.pitch);
    c.grapple = false; c.aimAt = null; c.shootAt = this.shootAt ?? null;
    if (this.panel || input.frozen) c.fire = c.aim = c.use = c.reload = false;
    if (this.inSights && device.touch && settings.autoFire && !this.build && !this.edit && !c.fire) c.fire = player.weapon.spec.auto || match.sim.ticks % 8 < 4;
    if (player.emote && (c.moveX || c.moveZ || c.fire || c.jump || c.aim || player.state !== 'ground')) player.emote = null;
    if (this.edit) { this.#editClick(c.fire); c.fire = c.aim = c.reload = false; } else if (this.build && !player.aboard && match.canAct(player)) {
      c.reload = c.aim = false;
      if (c.fire && this.plan?.ok) { const piece = match.build(player, this.build, { yaw: follow.yaw, pitch: follow.pitch, turn: this.turn }, this.mat); if (piece) this.tally.built++; }
      c.fire = false;
    }
    player.building = !!(this.build || this.edit);
    return c;
  }

  /** What the on-screen buttons should offer. */
  get touchState() {
    const { player, match, panel, app: { input } } = this;
    return { on: !panel && !input.frozen && !this.watching && !this.done && !player.out, kind: 'royale', build: this.build, edit: !!this.edit, canBuild: match.mode.build && match.canAct(player), sky: player.aboard || player.state === 'dive' || player.state === 'glide', riding: !!player.vehicle, gun: !!player.weapon.spec };
  }

  /** For fingers: is an opponent in the crosshair, or close enough to it to slow the view down? */
  #sights() {
    this.inSights = this.onTarget = false;
    const { player, match, shootAt, follow: { camera: { position: o }, forward: f } } = this;
    if (!device.touch || !shootAt || !player.weapon.spec || !match.canAct(player)) return;
    const seen = Math.hypot(shootAt.x - o.x, shootAt.y - o.y, shootAt.z - o.z);
    for (const p of match.pace.full) {
      if (p.out || p.aboard || p.team === player.team) continue;
      const { x, y, z } = p.position, dx = x - o.x, dy = y + 1 - o.y, dz = z - o.z, d = Math.hypot(dx, dy, dz);
      if (d > 90 || seen < d - 1.5) continue;
      const along = dx * f.x + dy * f.y + dz * f.z, off = Math.sqrt(Math.max(0, d * d - along * along));
      if (along > 0 && off < 1.1 + d * 0.012) this.onTarget = true;
      if (Math.hypot(shootAt.x - x, shootAt.z - z) < 0.6 && shootAt.y > y - 0.1 && shootAt.y < y + 2.1) this.inSights = true;
    }
  }

  onAction(action) {
    const { match, player, hud, app: { input } } = this;
    if (action === 'debug') return hud.toggleDebug();
    if (action === 'chat') { if (this.live && !input.frozen) this.open('chat'); return; }
    if (this.done && !this.watching) return;
    if (action === 'view') {
      if (this.watching) return;
      this.firstPerson = !this.firstPerson;
      this.follow.firstPerson = this.firstPerson;
      this.you.setFirstPerson(this.firstPerson);
      play('click', { bus: 'interface' });
      return;
    }
    if (action === 'map' || action === 'bag') return this.open(this.panel === action ? null : action);
    if (this.watching) { if (action === 'next' || action === 'previous') this.#watch(action === 'next' ? 1 : -1); return; }
    if (this.panel || input.frozen && action !== 'emote') return;
    if (action.startsWith('slot')) { this.#stopBuilding(); return match.select(player, Number(action[4])); }
    if (action === 'next' || action === 'previous') { if (this.build) return this.#pick(['wall', 'ramp', 'floor', 'roof'][(['wall', 'ramp', 'floor', 'roof'].indexOf(this.build) + (action === 'next' ? 1 : 3)) % 4]); const n = items.slots + 1; return match.select(player, (player.inventory.active + (action === 'next' ? 1 : n - 1)) % n); }
    if (['wall', 'ramp', 'floor', 'roof'].includes(action)) return this.#pick(action);
    if (action === 'build') return this.build ? this.#stopBuilding() : this.#pick('wall');
    if (action === 'turn') { if (this.build) this.turn = (this.turn + 1) % 4; return; }
    if (action === 'material' || (action === 'second' && this.build)) { if (this.edit) return; this.mat = MATS[(MATS.indexOf(this.mat) + 1) % 3]; play('click', { bus: 'interface' }); return; }
    if (action === 'edit') return this.#startEdit();
    if (action === 'shoulder') return this.follow.swapShoulder();
    if (action === 'emote') { if (player.state === 'ground' && !player.knocked) hud.wheel(true); return; }
    if (action === 'ping' && this.shootAt) this.ping(this.shootAt);
  }

  /** Open the map or inventory, or close whichever is open. */
  open(panel) { const { chat } = this.app; if (panel !== 'chat' && chat.on) chat.open(false); this.panel = panel; if (panel === 'chat') chat.open(true); this.hud.panel(panel); this.app.input.freeze(!!panel); play(panel ? 'click' : 'back', { bus: 'interface' }); }

  emote(id) {
    this.app.input.freeze(false);
    if (this.live) { if (!this.player.out && !this.app.room.say({ emote: id })) this.hud.say('Slow down a little'); return; } // It comes back through the chat.
    this.emoted(id);
  }
  chatClosed() { if (this.panel === 'chat') this.panel = null; }
  emoted(id) {
    const item = itemOf(id);
    if (!item || !this.live && this.online || this.player.out || this.player.state !== 'ground' || this.player.knocked) return;
    this.#stopBuilding();
    this.player.emote = item.move; this.player.emoteFrom = this.time;
  }

  ping(at, waypoint = false) { play('ping', { bus: 'interface' }); if (waypoint) this.marker = { x: at.x, y: this.match.island.terrain.at(at.x, at.z), z: at.z }; else { this.pings = this.pings.slice(-2); this.pings.push({ ...at, life: 8 }); this.online?.ping(at); if (this.match.mode.team > 1) this.match.order = { team: this.player.team, x: at.x, z: at.z, until: this.match.time + 14 }; } }

  #pick(kind) {
    if (!this.match.mode.build) return this.hud.say('Building is off in this match');
    if (!this.match.canAct(this.player)) return;
    this.edit = null; this.turn = 0;
    this.build = kind;
    if (!this.player.inventory.mats[this.mat]) this.mat = MATS.find((m) => this.player.inventory.mats[m] > 0) ?? this.mat;
    this.match.stopUsing(this.player);
    play('click', { bus: 'interface', volume: 0.6 });
  }
  #stopBuilding() { this.build = this.edit = null; }

  /** What the crosshair touches within reach. */
  #touch(reach) {
    const { follow: { camera, forward }, player, match } = this, o = camera.position, skip = Math.hypot(o.x - player.position.x, o.z - player.position.z);
    this.ray ??= new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
    this.ray.origin = { x: o.x + forward.x * skip * 0.6, y: o.y + forward.y * skip * 0.6, z: o.z + forward.z * skip * 0.6 }; this.ray.dir = { x: forward.x, y: forward.y, z: forward.z };
    const hit = match.sim.world.castRay(this.ray, reach, true, RAPIER.QueryFilterFlags.ONLY_FIXED);
    if (!hit) return null;
    const t = hit.timeOfImpact;
    return { thing: match.owners.get(hit.collider.handle), x: this.ray.origin.x + forward.x * t, y: this.ray.origin.y + forward.y * t, z: this.ray.origin.z + forward.z * t };
  }

  #startEdit() {
    const { match, player } = this;
    if (this.edit) { const { piece, mask } = this.edit; this.edit = null; if (!piece.gone && mask !== piece.mask) { if (match.edit(player, piece, mask)) play('build', { at: player.position }); } return; }
    const found = this.#touch(8)?.thing;
    if (!found?.piece || found.team !== player.team) return this.hud.say('Look at something your team built to edit it');
    if (found.kind === 'ramp') { match.edit(player, found, 0); play('build', { at: player.position }); return; }
    if (found.kind === 'roof') return this.hud.say('Roofs cannot be edited');
    this.build = null; this.edit = { piece: found, mask: found.mask, held: false };
  }

  /** Which of the nine tiles the crosshair is on, worked out on the piece's own plane. */
  #editTile() {
    const { piece } = this.edit, { camera, forward } = this.follow, o = camera.position, x0 = piece.i * TILE, z0 = piece.j * TILE, y0 = piece.q * HIGH / 4;
    let u, v;
    if (piece.kind === 'floor') { const t = (y0 - o.y) / forward.y; if (!(t > 0)) return -1; u = (o.x + forward.x * t - x0) / TILE; v = (o.z + forward.z * t - z0) / TILE; } else if (piece.turn % 2 === 0) { const t = (z0 - o.z) / forward.z; if (!(t > 0)) return -1; u = (o.x + forward.x * t - x0) / TILE; v = (o.y + forward.y * t - y0) / HIGH; } else { const t = (x0 - o.x) / forward.x; if (!(t > 0)) return -1; u = (o.z + forward.z * t - z0) / TILE; v = (o.y + forward.y * t - y0) / HIGH; }
    return u < 0 || u >= 1 || v < 0 || v >= 1 ? -1 : Math.floor(v * 3) * 3 + Math.floor(u * 3);
  }

  #editClick(fire) {
    const e = this.edit;
    if (e.piece.gone) { this.edit = null; return; }
    if (!fire) { e.held = false; return; }
    const n = this.#editTile();
    if (n < 0) return;
    if (!e.held) { e.held = true; e.cut = !!(e.mask & (1 << n)); }
    const next = e.cut ? e.mask & ~(1 << n) : e.mask | (1 << n);
    if (next && next !== e.mask) { e.mask = next; play('click', { bus: 'interface', volume: 0.5 }); }
  }

  /* ---- Watching after you are out ---- */

  spectate() { if (this.live) this.app.chat.show(true); this.#watch(0); this.app.resume(); }
  #watch(by) {
    const mates = this.match.living.filter((p) => p.team === this.player.team && p !== this.player), list = mates.length ? mates : this.match.living;
    if (!list.length) return;
    const by0 = this.player.knockedBy ?? this.player.lastHitBy;
    let i = this.watching ? list.indexOf(this.watching) : list.indexOf(by0);
    i = this.watching ? (i + by + list.length) % list.length : Math.max(0, i);
    this.watching = list[i]; this.match.pace.focus = this.watching;
    this.firstPerson = false; this.follow.firstPerson = false; this.you.setFirstPerson(null);
    this.follow.pivot = null; this.follow.yaw = this.watching.lookYaw;
  }

  /* ---- The match loop ---- */

  step() {
    const { match, player } = this;
    this.you.capture();
    for (const a of this.actors.values()) a.capture();
    match.step();
    this.online?.step();
    if (!this.match) return; // The match was stopped.
    this.replay?.capture();
    this.time += 1 / 60;
    if (settings.autoPickup && match.sim.ticks % 12 === 0 && match.canAct(player)) { const f = match.reachFor(player); if (f?.kind === 'item' && ['gun', 'heal'].includes(f.target.item.kind) && player.inventory.slots.includes(null)) match.take(player, f.target); }
    if (player.state === 'ground' && !player.aboard && match.phase !== 'wait') { const at = match.island.terrain.placeAt(player.position.x, player.position.z); if (at && !this.tally.places.has(at.id)) { this.tally.places.add(at.id); this.hud.place(at.name); } }
    if (this.watching?.out) this.#watch(0);
    if (this.waitToWatch > 0 && (this.waitToWatch -= 1 / 60) <= 0 && player.out && !this.done) this.#watch(0);
    if (player.landedAt === undefined && player.state === 'ground' && !player.aboard && match.phase !== 'wait') player.landedAt = match.time;
    if (this.wait > 0 && (this.wait -= 1 / 60) <= 0) this.#summary();
  }

  /** Rebooted by a teammate: play on. */
  back() { this.watching = null; this.waitToWatch = 0; this.match.pace.focus = this.player; this.follow.pivot = null; this.feet = null; this.you.capture(); this.you.salvager.model.visible = true; }

  /** Your part is over: you won, or your team is out. */
  finish(place) {
    if (this.done) return;
    const { player, match, tally } = this, s = player.score, wins = place === 1;
    const state = player.objective ?? {}, course = match.objective?.course?.length ?? 0;
    const completed = Number.isFinite(state.completed) ? state.completed : (state.lap ?? 0) * course + (state.next ?? 0);
    const result = { mode: this.options.mode, ranked: !!match.mode.ranked, place, noBuild: !match.mode.build, teams: Math.ceil(match.size / match.mode.team), seconds: s.seconds || match.time, elims: s.elims, damage: s.damage, heads: s.heads, opened: s.opened, mats: s.mats, built: tally.built, healed: tally.healed, places: tally.places.size, revives: s.revives, shots: player.weapon.shots, hits: player.weapon.hits, objectiveScore: state.score ?? 0, objectiveStage: state.stage ?? 0, objectiveCaptures: state.captures ?? 0, checkpoint: match.objective?.type === 'rally' ? completed : 0, objectiveLap: state.lap ?? 0, objectiveFinished: !!state.finished, finishTime: state.finishTime ?? 0, at: Date.now() };
    const before = store.profile, out = finishMatch(before, result), saved = this.replay?.finish(result);
    store.set(out.profile);
    this.done = { ...out, before, result, replay: saved?.ok ? this.replay.id : null, replayError: !!saved && !saved.ok, tier: tierOf(this.skill), by: player.out ? player.eliminatedBy : null };
    this.replay = null;
    this.#stopBuilding();
    if (this.panel) this.open(null);
    this.hud.over(wins);
    play(wins ? 'victory' : 'down', { bus: 'interface' });
    this.wait = wins ? 5 : 2.4;
  }
  #summary() {
    const { app, plans } = this;
    app.hold(true); if (this.panel) this.open(null); app.chat.show(false);
    if (plans) this.done.online = { names: plans.fighters.filter((f) => !f.mine && f.seat < 4).map((f) => f.name), people: plans.fighters.length, bots: this.match.size - plans.fighters.length };
    showSummary(this.done, { again: () => app.again(this.options), lobby: () => app.toLobby(), watch: this.match.phase !== 'over' && this.match.living.length > 1 ? () => this.spectate() : null, replay: this.done.replay ? () => app.toLobby('replays', this.done.replay) : null });
  }

  /** Leaving early still counts the match, at the place you had. */
  leave() {
    if (!this.done && this.match.phase !== 'wait') this.finish(this.match.teamsLeft);
    if (this.panel) this.open(null);
    this.app.chat.show(false); this.online?.stop(); this.online = null;
    this.wait = 0; engine(null);
    this.hud.stop();
    this.firstPerson = false; this.follow.firstPerson = false; this.you.setFirstPerson(null);
    this.root.visible = false;
    for (const a of this.actors.values()) a.salvager.model.visible = false;
    this.you.salvager.model.removeFromParent();
    this.field.dispose(); this.field = null;
    this.replay?.dispose(); this.replay = null;
    this.unhear?.();
    this.match.sim.world.free();
    this.match = null;
  }

  /** Real models for the players simulated in full, borrowed from a pool. */
  #cast() {
    const { match, actors } = this, want = [...match.pace.full].filter((p) => p !== this.player && !p.aboard && !(p.out && p.gone > 1.2));
    for (const [p, a] of actors) if (!want.includes(p)) { a.salvager.model.visible = false; a.busy = false; actors.delete(p); p.view = null; }
    for (const p of want) {
      if (actors.has(p)) continue;
      const { kit } = p;
      let a = this.pool.find((x) => !x.busy && x.who === kit.who && x.kit.key === kit.key) ?? (this.pool.length < 18 ? null : this.pool.find((x) => !x.busy));
      if (!a) { a = new Actor(p, kit.who, this.pool.length, kit); this.root.add(a.salvager.model); this.pool.push(a); } else if (a.who !== kit.who || a.kit.key !== kit.key) { a.player = p; a.wear(kit.who, kit); }
      a.player = p; a.busy = true; a.lastY = null; a.capture(); a.salvager.model.visible = true; a.salvager.setFade(1);
      actors.set(p, a);
    }
  }

  draw(dt, alpha, paused) {
    const { app: { input, stage }, match, follow, player, you, hud } = this;
    if (!match) return;
    const scoped = !!player.weapon.spec?.scope, look = input.takeLook(dt, player.aiming, scoped), moving = paused ? 0 : dt, playerDistance = 420 * (RENDER_DISTANCE_SCALE[settings.renderDistance] ?? 1);
    if (this.onTarget && settings.aimHelp) { look.x *= 0.55; look.y *= 0.55; }
    if (!paused) follow.turn(look.x, look.y);
    this.#cast();
    for (const a of this.actors.values()) a.draw(moving || 1e-4, alpha);
    if (player.emote) player.emoteTime = this.time - player.emoteFrom;
    const firstPersonActive = this.firstPerson && !player.aboard && !player.vehicle && !this.watching && !player.emote && !player.out && player.state !== 'down';
    follow.firstPerson = firstPersonActive;
    you.setFirstPerson(firstPersonActive);
    you.salvager.model.visible = !player.aboard && !(player.out && player.gone > 1.2);
    if (you.salvager.model.visible || firstPersonActive) you.draw(moving || 1e-4, alpha);
    const { subject } = this, actor = this.watching ? this.actors.get(this.watching) : you, feet = actor?.drawn ?? (this.feet ??= new THREE.Vector3()).copy(subject.position);
    if (this.watching && !paused) follow.yaw += angleTo(follow.yaw, subject.lookYaw) * Math.min(1, dt * 4);
    let solid = 1;
    if (player.aboard && !this.watching) {
      const at = match.shipAt(match.ship.time + (alpha - 1) / 60), { camera } = follow, p = Math.min(0.5, follow.pitch), cp = Math.cos(p), f = follow.forward.set(Math.sin(follow.yaw) * cp, Math.sin(p), Math.cos(follow.yaw) * cp);
      camera.position.set(at.x - f.x * 38, at.y + 9 - f.y * 38, at.z - f.z * 38);
      camera.lookAt(camera.position.x + f.x, camera.position.y + f.y, camera.position.z + f.z);
      if (Math.abs(camera.fov - 75) > 0.01) { camera.fov = 75; camera.updateProjectionMatrix(); }
      follow.pivot = null;
    } else { solid = follow.update(dt, feet, subject, settings); (actor ?? you).salvager.setFade(solid * (scoped && follow.aim > 0.75 && !this.watching ? 0 : 1)); }
    for (const a of this.actors.values()) a.salvager.model.visible = Math.hypot(a.drawn.x - follow.camera.position.x, a.drawn.z - follow.camera.position.z) <= playerDistance;
    this.shootAt = player.out || player.aboard ? null : follow.shotPoint(you.drawn, player);
    this.#sights();

    // Building and editing previews.
    this.plan = this.build && match.canAct(player) ? match.building.plan(player, this.build, { yaw: follow.yaw, pitch: follow.pitch, turn: this.turn }) : null;
    if (!match.canAct(player)) this.#stopBuilding();
    this.field.ghost(this.edit ? { ...this.edit.piece, mask: this.edit.mask, ok: true } : this.plan, this.edit || player.inventory.mats[this.mat] >= items.build.cost);
    const { weak } = player;
    this.field.weak.visible = !!weak && weak.until > match.time && !weak.thing.broken && player.inventory.active === 0;
    if (this.field.weak.visible) this.field.weak.position.set(weak.x, weak.y, weak.z);
    this.field.pin.visible = !!this.marker;
    if (this.marker) this.field.pin.position.set(this.marker.x, 100, this.marker.z);

    this.#air(moving);
    this.view.update(moving, follow.camera.position);
    this.field.update(moving, { match, alpha: paused ? 1 : alpha, eye: subject.position, detailed: this.actors.size ? new Map([...this.actors, [player, you]]) : new Map([[player, you]]), camera: follow.camera, playerDistance });
    this.water.update(moving, [player, ...this.actors.keys()]);
    this.effects.update(moving, follow.camera);
    this.trails.update(moving);
    for (const p of this.pings) p.life -= moving;
    this.pings = this.pings.filter((p) => p.life > 0);

    const inside = !player.aboard && match.phase !== 'wait' && match.storm.beyond(subject.position) > 0;
    this.look = inside ? 'storm' : 'island'; stage.look(this.look);
    stage.dive(!player.aboard && follow.under);
    stage.follow(player.aboard && !this.watching ? this.field.ship.position : feet);
    stage.render(follow.camera, firstPersonActive && !(scoped && follow.aim > 0.75) ? you.look(moving, { camera: follow.camera, yaw: follow.yaw, pitch: follow.pitch, aim: follow.aim, shake: settings.cameraShake }, stage) : null);
    if (player.vehicle) { engine(paused ? null : Math.abs(player.vehicle.speed) / player.vehicle.rules.top, player.vehicle.kind); if (!paused && player.vehicle.riders[0] === player && Math.abs(look.x) < 1e-4) { this.steady = (this.steady ?? 0) + dt; if (this.steady > 1 && Math.abs(player.vehicle.speed) > 3) follow.yaw += angleTo(follow.yaw, player.vehicle.yaw) * Math.min(1, dt * 2.5); } else this.steady = 0; }
    listenFrom(follow.camera.position, follow.yaw);
    hud.update(dt, { match, player, subject, follow, build: this.build, plan: this.plan, edit: this.edit, mat: this.mat, marker: this.marker, pings: this.pings, scoped: scoped && player.aiming && follow.aim > 0.75 && !this.watching, watching: this.watching, stats: () => [...debugLines(this.app), `bot skill ${this.skill.toFixed(2)}   full bots ${this.match.pace.full.size - 1}   mood ${this.match.pace.temper.toFixed(2)}`].join('\n') });
  }

  /** Contrails behind anyone falling. */
  #air(dt) {
    if (!dt) return;
    this.puff = (this.puff ?? 0) + dt;
    if (this.puff < 0.045) return;
    this.puff = 0;
    for (const [p, a] of [[this.player, this.you], ...this.actors]) if (p.state === 'dive' && !p.aboard) for (const k of [-1, 1]) { const colors = p.kit.trail ?? TRAIL, c = Math.cos(p.yaw), s = Math.sin(p.yaw); this.trails.add(a.drawn.x + c * k * 0.45, a.drawn.y + 0.8, a.drawn.z - s * k * 0.45, { color: colors[Math.floor(Math.random() * colors.length)], size: 0.12, life: 1.1 }); }
  }
}

/** What someone does whose own computer moves them. */
const STILL = { moveX: 0, moveZ: 0, yaw: 0, pitch: 0, jump: false, sprint: false, crouch: false, aim: false, fire: false, reload: false, use: false, aimAt: null, shootAt: null };
/** Something for each bot to wear, from its own number. */
const STYLES = [null, null, { hue: 0.33, sat: 1.2, light: 1.1 }, { hue: 0.62, sat: 1.3, light: 0.95 }, { hue: 0.8, sat: 1.1, light: 1.2 }], BACKS = [null, 'barrel', 'tank', null, 'shell', 'lantern'], PICKS = ['salvage', 'anchor', 'salvage', 'bell'], SAILS = ['tarp', 'gull', 'ray', 'tarp', 'storm'];
function outfit(p) {
  const n = p.look, i = n % STYLES.length, b = (n >> 3) % BACKS.length;
  return { who: SALVAGERS[p.persona] ? p.persona : 'tobin', style: STYLES[i], back: BACKS[b], pick: PICKS[(n >> 6) % PICKS.length], glider: SAILS[(n >> 8) % SAILS.length], wrap: null, key: `${i}.${b}` };
}
