// Starts the game and moves between the lobby and the modes.
import { initNav } from '../shared/ai/nav.js';
import { STEP } from '../shared/sim/simulation.js';
import { createIsland } from '../shared/world/island/island.js';
import { itemOf } from '../shared/rules/profile.js';
import { initPhysics } from '../shared/world/physics.js';
import { music, play } from './core/audio.js';
import { device, fillScreen, stayAwake, upright } from './core/device.js';
import { Input } from './core/input.js';
import { Loop } from './core/loop.js';
import { RENDER_DISTANCE_SCALE, settings } from './core/settings.js';
import { store } from './core/store.js';
import { HarborMode, settleUnfinished } from './modes/harbor.js';
import { LobbyScene } from './modes/lobbyScene.js';
import { RoyaleMode } from './modes/royale.js';
import { Room } from './net/room.js';
import { IslandView } from './render/island.js';
import { setInk, setLite } from './render/lite.js';
import { loadSalvager, SALVAGERS } from './render/salvager.js';
import { Stage } from './render/stage.js';
import { setupThumbs } from './render/thumbs.js';
import { Water } from './render/water.js';
import { MatchChat } from './ui/chat.js';
import { ask, curtain, liftCurtain, toast } from './ui/dialog.js';
import { $, h } from './ui/dom.js';
import { Lobby, MODES, placesOf } from './ui/lobby.js';
import { padMenu } from './ui/navigate.js';
import { settingsSheet } from './ui/pages/settings.js';
import { hideResult } from './ui/result.js';
import { hideSummary } from './ui/summary.js';
import { TouchControls } from './ui/touch.js';

/** Let the browser paint before the next piece of work. */
const breathe = () => new Promise((done) => { requestAnimationFrame(() => setTimeout(done, 0)); setTimeout(done, 400); /* A hidden page never paints. */ });

class App {
  constructor(stage) {
    this.stage = stage;
    this.input = new Input(stage.renderer.domElement, (a) => this.#action(a));
    this.touch = new TouchControls({ input: this.input, act: (a) => this.#action(a) });
    this.paused = false; this.sharp = 1;
    this.room = new Room({ start: (plan) => this.launch({ kind: 'online', plan }), stopped: (why) => this.#stopped(why), alone: (o, note) => this.#alone(o, note) });
    this.chat = new MatchChat(this.room, { opened: (on) => { if (this.playing && !this.paused && !this.held) this.input.freeze(on); if (!on) this.mode?.chatClosed?.(); }, emote: (id) => this.mode.emoted?.(id) });
    this.loop = new Loop(STEP, () => this.mode.step(), (dt, alpha) => {
      this.input.pollPad((b) => this.#pad(b)); this.mode?.draw(dt, alpha, this.loop.paused);
      this.touch.update(this.playing && !this.paused && !this.held && !this.launching ? this.mode.touchState : { on: false });
      this.#ease(dt);
    });
    device.listeners.add(() => { this.input.release(); if (!device.touch && this.input.active && !this.input.frozen) this.input.capture(); });
  }

  async build(progress) {
    const island = createIsland();
    progress(0.7); await breathe();
    this.view = new IslandView(island);
    this.sea = new Water(island.water, { size: 3400, z: 0, bright: true });
    this.stage.scene.add(this.view.group, this.sea.group);
    progress(0.85); await breathe();
    this.lobbyScene = new LobbyScene(this, this.view, this.sea);
    this.lobby = new Lobby({ launch: (o) => this.launch(o), changed: () => this.changed(), input: this.input, scene: this.lobbyScene, room: this.room });
    this.royale = new RoyaleMode(this, this.view, this.sea);
    this.changed();
    progress(1);
  }

  /** Where the graphics chip cannot keep up, draw fewer pixels. If that gains nothing, the chip was not the problem: put it back. */
  #ease(dt) {
    if (!settings.autoResolution || !this.playing || this.loop.paused || this.launching) { this.watchFrom = null; return; }
    const { stage } = this, now = performance.now(), w = this.watchFrom ??= { at: now + 5000, drawn: stage.drawn, fps: 0 };
    if (now < w.at) { w.drawn = stage.drawn; w.from = now; return; }
    if (now - w.from < 2500) return;
    const fps = ((stage.drawn - w.drawn) * 1000) / (now - w.from);
    if (w.fps && fps < w.fps * 1.06) { this.sharp = w.was; this.settled = true; this.changed(); } else if (!this.settled && fps < 40 && this.sharp > 0.55) { w.was = this.sharp; w.fps = fps; this.sharp = Math.max(0.5, this.sharp - 0.15); this.changed(); w.at = now + 700; w.drawn = stage.drawn; return; }
    Object.assign(w, { drawn: stage.drawn, from: now, fps: 0 });
  }

  #enter(mode, options) {
    if (this.mode && this.mode !== mode) this.mode.leave(); else if (this.mode === mode && mode !== this.lobbyScene) mode.leave();
    const outdoors = mode !== this.harbor;
    this.view.group.visible = this.sea.group.visible = outdoors;
    this.stage.look(mode.look);
    this.mode = mode; setInk(!(settings.lowDetail || settings.highDetail) || mode === this.lobbyScene);
    mode.start(options);
  }

  /** @param {{kind: 'royale' | 'duel' | 'explore', mode?: string, ranked?: boolean, seed?: number}} options */
  async launch(options) {
    if (this.launching) return;
    this.launching = true;
    if (options.kind !== 'online' || options.plan.kind === 'royale') this.room.setDoing('playing');
    hideResult(); document.querySelectorAll('.modal').forEach((m) => m.remove());
    this.options = options;
    fillScreen(); stayAwake(true);
    this.input.setActive(true); // Asks for the mouse while the click still counts.
    this.lobby.hide(); $('pause').hidden = true;
    music(false);
    const island = options.kind === 'royale' || options.plan?.kind === 'royale';
    const name = options.kind === 'royale' ? MODES[options.mode].name : options.kind === 'online' && island ? MODES[options.plan.mode].name : options.kind === 'online' ? (options.plan.fighters.length > 2 ? 'Team duel' : 'Online duel') : options.kind === 'explore' ? 'Free practice' : options.custom ? 'Custom duel' : options.ranked ? 'Ranked duel' : 'Duel';
    const mode = options.kind === 'royale' ? options.mode : options.plan?.mode, places = placesOf(mode);
    const bar = curtain(name, island ? `${options.plan ? `${options.plan.fighters.length} real players and ` : ''}${places - (options.plan?.fighters.length ?? 1)} bots on the island` : 'Loading the harbor', itemOf(store.profile.equipped.loading).colors);
    bar(0.3); await breathe(); await breathe();
    if (island) this.#enter(this.royale, options); else { this.harbor ??= new HarborMode(this); this.#enter(this.harbor, options); }
    bar(0.8); await breathe();
    this.mode.draw(STEP, 1, true); // Upload everything before the picture lifts.
    bar(1); await breathe();
    liftCurtain();
    this.launching = false;
    this.playing = true; document.documentElement.classList.add('playing');
    this.resume();
    this.loop.unseen(!!this.mode.live);
    if (document.hidden) this.pause();
    this.#held();
  }

  /** Nobody else was looking, or the server cannot be reached: the same mode, with bots in every other place. */
  #alone({ mode, noBuild }, note = '') {
    if (this.playing || this.launching) return;
    this.launch({ kind: 'royale', mode, noBuild });
    toast(note ? 'The online server did not answer, so everyone else is a bot' : 'Nobody else was looking, so everyone else is a bot');
  }
  /** Straight into the next match of the same kind. */
  again(options) {
    this.toLobby();
    if (options.mode === 'ranked') this.launch({ ...options, seed: undefined }); else this.lobby.find();
  }

  /** An online match ended because someone left or the connection went. */
  #stopped(why) {
    if (this.launching) { setTimeout(() => this.#stopped(why), 200); return; }
    this.harbor?.online.stop(); this.room.finished();
    if (!this.playing || this.options.kind !== 'online') return;
    const kept = this.mode === this.royale && this.royale.counts;
    this.toLobby(this.mode === this.royale ? 'play' : 'friends');
    ask({ title: 'The match ended', text: `${why} ${kept ? 'What you did until then counts.' : 'Nothing was recorded.'}`, yes: 'OK', no: null });
  }

  toLobby(page = 'play', arg) {
    if (page === 'play' && this.mode === this.harbor && this.mode?.live) page = 'friends';
    this.room.setDoing('lobby');
    this.loop.unseen(false);
    hideSummary();
    this.playing = false; this.paused = false; stayAwake(false); document.documentElement.classList.remove('playing');
    $('pause').hidden = true;
    this.input.setActive(false);
    this.#enter(this.lobbyScene);
    this.loop.paused = false;
    this.lobby.show(page, arg);
    music(true);
  }

  /** Give the mouse back, for a result card. The match can keep running behind it. */
  hold(running = false) { this.loop.paused = !running; this.input.setActive(false); this.held = true; }
  resume() { this.held = false; this.paused = false; this.loop.paused = false; $('pause').hidden = true; this.input.setActive(true); }

  /** A phone held upright has no room to play: the match waits until it is turned. */
  #held() {
    if (!device.touch || !this.playing || this.launching) return;
    if (upright() && !this.paused && !this.held) { if (this.mode.panel) this.mode.open(null); this.pause(); this.turned = this.paused; } else if (!upright() && this.turned) { this.turned = false; if (this.paused) this.resume(); }
  }

  pause() {
    if (!this.playing || this.held || this.launching) return;
    if (this.mode.panel) { this.mode.open(null); return; }
    this.paused = true; this.loop.paused = !this.mode.live; // A friend's match goes on.
    this.input.setActive(false);
    this.#drawPause(false);
    play('back', { bus: 'interface' });
  }
  #drawPause(withSettings) {
    const host = $('pause'), leave = this.mode.leaveCosts || 'Return to lobby', refresh = () => this.#drawPause(true);
    host.hidden = false;
    host.replaceChildren(withSettings ? h('div.wrap', settingsSheet({ refresh, changed: () => this.changed(), input: this.input }), h('button.btn.yellow', { onclick: () => this.#drawPause(false) }, 'Back'))
      : h('div.panel', h('h1', this.mode.live ? 'Menu' : 'Paused'), h('p', this.mode.live ? `The match goes on while this is open, and the others can still hit you.` : 'Every opponent is a bot, so the match waits for you.'), h('button.btn.yellow', { id: 'resume', onclick: () => this.resume() }, 'Resume'), h('button.btn', { onclick: () => this.#drawPause(true) }, 'Settings'), h('button.btn', { id: 'leave', onclick: () => this.toLobby() }, leave)));
    if (!withSettings) $('resume').focus();
  }

  changed() {
    const { stage } = this, low = settings.lowDetail, high = settings.highDetail && !low;
    stage.scale = settings.resolution * (settings.autoResolution ? this.sharp : 1); stage.most = low ? 1 : high ? 2 : 1.5; stage.shadows(low ? 0 : high ? 3 : settings.shadows); stage.real(high);
    const distance = RENDER_DISTANCE_SCALE[settings.renderDistance] ?? 1;
    const far = (low ? 0.5 : high ? 1 : ([0.62, 0.78, 1][settings.detail] ?? 1)) * distance; stage.distance(far);
    if (this.view) { this.view.simplify(low, high); this.view.culling = settings.culling; this.view.detail(low ? 0 : high ? 2 : settings.detail, far); }
    setLite(low, high); setInk(!(low || high) || this.mode === this.lobbyScene);
    document.documentElement.style.setProperty('--hud', settings.hudScale);
    this.resize();
  }
  resize() { for (const c of [this.lobbyScene?.camera, this.harbor?.follow.camera, this.royale?.follow?.camera]) if (c) this.stage.resize(c); }

  turnedOrResized() { this.resize(); this.#held(); }

  #action(action) {
    if (action === 'pause') { if (this.paused) this.resume(); else if (this.playing) this.pause(); else if (this.lobby && !document.querySelector('.modal')) this.lobby.act('back'); return; }
    if (this.playing && !this.launching) this.mode.onAction?.(action);
  }
  #pad(button) {
    const what = padMenu(button);
    if (!what) return;
    if (document.querySelector('.modal')) { if (what === 'back') document.querySelector('.modal [data-back], .modal .btn')?.click(); return; }
    if (this.paused) { if (what === 'back' || what === 'start') this.resume(); return; }
    if (this.playing) { if (what === 'back' && this.mode.panel) this.mode.open(null); return; }
    this.lobby.act(what);
  }
}

async function start() {
  const bar = (k) => { $('bar').style.transform = `scaleX(${k})`; $('loading').setAttribute('aria-valuenow', String(Math.round(k * 100))); };
  const fail = (text) => { $('loading').hidden = true; $('problem').hidden = false; $('problem').textContent = text; };
  if (!document.createElement('canvas').getContext('webgl2')) return fail('This browser cannot run WebGL 2, which WEBNITE needs. Update your browser or turn on hardware acceleration.');
  try {
    let done = 0;
    const jobs = [initPhysics(), initNav(), ...Object.keys(SALVAGERS).map((who) => loadSalvager(who))];
    await Promise.all(jobs.map((job) => job.then(() => bar((++done / jobs.length) * 0.55))));
    const stage = new Stage($('view'));
    setupThumbs(stage.renderer);
    settleUnfinished();
    const app = new App(stage);
    await app.build(bar);
    addEventListener('resize', () => app.turnedOrResized()); screen.orientation?.addEventListener?.('change', () => setTimeout(() => app.turnedOrResized(), 200));
    $('view').addEventListener('webglcontextlost', () => { app.loop.paused = true; app.input.setActive(false); ask({ title: 'The graphics card stopped', text: 'The browser lost its connection to the graphics card. Your progress is saved. Reload to keep playing.', yes: 'Reload', no: null }).then(() => location.reload()); });
    // Let go of the keys when the page is hidden, and stop the match.
    document.addEventListener('visibilitychange', () => { if (document.hidden) app.pause(); });
    if (import.meta.env.DEV) window.webnite = { app, store, settings, get player() { return app.mode.player; }, get duels() { return app.harbor?.duels; }, get match() { return app.royale.match; }, get mode() { return app.mode; } };
    // A party link: #party=ABCDE
    const code = /^#party=([A-Z2-9]{5})$/i.exec(location.hash)?.[1];
    if (code) { history.replaceState(null, '', location.pathname + location.search); app.room.join(code); }
    app.toLobby(code ? 'friends' : 'play');
    app.loop.start();
    $('boot').remove();
    document.getElementById('play')?.focus();
    const gl = stage.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'), card = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    if (!navigator.webdriver && /swiftshader|llvmpipe|software|basic render/i.test(card)) ask({ title: 'Hardware acceleration is off', text: 'Your browser is drawing without the graphics chip, so the game will be very slow. Turn on graphics acceleration in the browser settings, then restart the browser.', yes: 'OK', no: null });
  } catch (e) { console.error(e); fail(`The game could not start. ${e.message}`); }
}
start();
