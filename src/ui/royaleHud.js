// The battle royale HUD. Every number on it is read from the match; nothing is made up here.
import * as THREE from 'three';
import guns from '../../config/weapons.json' with { type: 'json' };
import items from '../../config/items.json' with { type: 'json' };
import { describe } from '../../shared/rules/inventory.js';
import { itemOf } from '../../shared/rules/profile.js';
import { Weapon } from '../../shared/rules/weapon.js';
import { angleTo } from '../../shared/sim/math.js';
import { play } from '../core/audio.js';
import { device } from '../core/device.js';
import { keyName, keyOf, settings } from '../core/settings.js';
import { store } from '../core/store.js';
import { howText } from '../game/royaleFeedback.js';
import { portrait, thumb } from '../render/thumbs.js';
import { clock, h, icon } from './dom.js';
import { SIZE } from '../../shared/world/island/terrain.js';
import { drawMap, heading } from './mapView.js';

const MAP = SIZE + 20;

const RAD = Math.PI / 180, KINDS = ['wall', 'ramp', 'floor', 'roof'], MATS = ['wood', 'stone', 'metal'], v = new THREE.Vector3();
const rarity = (item) => guns.rarities[describe(item).rarity];
export const pictureOf = (item, wrap = null) => (item.kind === 'gun' ? thumb('gun', item.type, wrap) : item.kind === 'heal' ? thumb('heal', item.type) : item.kind === 'ammo' ? thumb('prop', `ammo_${item.type}`) : thumb('prop', item.type));
const set = (el, text) => { if (el.textContent !== String(text)) el.textContent = text; };
const DIRS = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };

export class RoyaleHud {
  constructor(mode) {
    this.mode = mode;
    const e = this.e = {};
    e.mini = h('canvas', { width: 300, height: 300, 'aria-label': 'Minimap' }); this.miniCtx = e.mini.getContext('2d');
    e.map = h('canvas', { width: 900, height: 900, onclick: (ev) => this.#mark(ev), 'aria-label': 'Island map. Click to place a marker' }); this.mapCtx = e.map.getContext('2d');
    e.strip = h('div.strip'); for (let a = -360; a < 720; a += 15) e.strip.append(h(`span${a % 45 ? '' : '.main'}`, { style: { left: `${a * 4}px` } }, DIRS[(a + 720) % 360] ?? String((a + 720) % 360)));
    const stat = (name, key, label) => h(`div.stat.${key}`, { title: label }, icon(name), (e[key] = h('b', '0')));
    e.slots = Array.from({ length: items.slots + 1 }, (_, i) => { const s = { root: h('div.slot') }; s.img = h('img', { alt: '' }); s.count = h('b'); s.key = h('kbd'); s.root.append(s.img, s.count, s.key); s.i = i; return s; });
    e.kinds = KINDS.map((k) => { const b = { root: h('div.piece', icon(k)), key: h('kbd') }; b.root.append(b.key); return b; });
    e.mats = MATS.map((m) => { const b = { root: h('div.mat'), n: h('b', '0'), img: h('img', { alt: m }) }; b.root.append(b.img, b.n); return b; });
    this.root = h('section#rhud', { hidden: true, 'aria-label': 'Match display' },
      (e.scope = h('div.scope', { hidden: true })), (e.pain = h('div.pain')), (e.stormy = h('div.stormy')),
      (e.team = h('div.team')),
      h('div.top', (e.compass = h('div.compass', e.strip, h('i.needle'))), (e.degrees = h('b.degrees', '0'))),
      (e.news = h('div.news', { role: 'status' }, (e.newsBig = h('strong')), (e.newsSmall = h('span')))),
      h('div.corner', h('div.mini', e.mini, (e.miniKey = h('kbd'))), h('div.stats', stat('clock', 'timer', 'Storm timer'), stat('person', 'left', 'Players left'), stat('skull', 'elims', 'Your eliminations')), h('p.leftline', (e.leftText = h('span'))), (e.fps = h('p.fps', { hidden: true }))),
      (e.cross = h('div.cross', h('i'), h('i'), h('i'), h('i'), h('em'), (e.hit = h('div.hit')))), (e.arrows = h('div.arrows')),
      (e.floats = h('div.floats')), (e.pins = h('div.pins')),
      (e.prompt = h('div.prompt', { hidden: true }, (e.promptKey = h('kbd')), (e.promptImg = h('img', { alt: '' })), h('div', (e.promptName = h('b')), (e.promptMore = h('small'))), (e.promptBar = h('i.fill')))),
      (e.using = h('div.using', { hidden: true }, (e.usingName = h('span')), h('div.track', (e.usingBar = h('i'))))),
      (e.object = h('div.object', { hidden: true }, (e.objectBar = h('i')), (e.objectText = h('b')))),
      (e.feed = h('div.feed')),
      (e.say = h('p.say', { role: 'status' })),
      (e.vitals = h('div.vitals', h('div.bar.sh', icon('shield'), h('div.track', (e.shield = h('i'))), (e.shieldN = h('b', '0'))), h('div.bar.hp', icon('heart'), h('div.track', (e.health = h('i'))), (e.healthN = h('b', '100'))))),
      (e.ammo = h('div.ammo', { hidden: true }, (e.mag = h('b')), (e.spare = h('span')), (e.gunName = h('small')))),
      (e.hands = h('div.hands', (e.building = h('div.building', e.kinds.map((k) => k.root))), h('div.mats', e.mats.map((m) => m.root), (e.matKey = h('kbd'))), h('div.slots', (e.heldName = h('b.heldname')), e.slots.map((s) => s.root)))),
      (e.watch = h('div.watch', { hidden: true }, h('small', 'Spectating'), (e.watchName = h('b')), h('span.row', h('button.btn', { onclick: () => mode.onAction('previous') }, 'Previous'), h('button.btn', { onclick: () => mode.onAction('next') }, 'Next'), (e.watchLeave = h('button.btn.yellow', { onclick: () => mode.app.toLobby() }))))),
      (e.big = h('div.bigmap', { hidden: true }, h('div.sheet', h('header', h('h2', 'Island map'), (e.mapHint = h('span', 'Click to set a marker')), h('button.btn', { onclick: () => mode.open(null) }, 'Close')), e.map))),
      (e.bag = h('div.bagsheet', { hidden: true })), (e.wheel = h('div.wheel', { hidden: true })),
      (e.over = h('div.over', { hidden: true })),
      (e.debug = h('pre.debug', { hidden: true })));
    document.body.append(this.root);
    // Fingers: tap an item, a material, the minimap, or hold the card that says what you can do.
    const tap = (el, action) => el.addEventListener('pointerdown', (ev) => { if (device.touch) { ev.preventDefault(); mode.onAction(action); } });
    e.slots.forEach((s) => tap(s.root, `slot${s.i}`)); tap(e.mini, 'map'); e.mats.forEach((m) => tap(m.root, 'material'));
    mode.app.touch.bind(e.prompt, () => this.promptAct);
    this.arrows = []; this.numbers = []; this.slow = 0; this.mapSlow = 0;
  }

  start() {
    const { e } = this, { profile } = store;
    e.mapHint.textContent = device.touch ? 'Tap to set a marker' : 'Click to set a marker';
    this.root.hidden = false; this.time = 0; this.sayTime = this.newsTime = this.objectTime = 0; this.painNow = 0; this.panel(null); this.wheel(false);
    this.root.style.setProperty('--scale', settings.hudScale);
    e.feed.replaceChildren(); e.floats.replaceChildren(); e.arrows.replaceChildren(); e.pins.replaceChildren(); this.arrows = []; this.numbers = []; this.pinEls = [];
    e.over.hidden = e.watch.hidden = true; e.say.textContent = ''; e.news.classList.remove('on');
    const { match, player } = this.mode, mates = match.mates(player);
    e.team.replaceChildren(); this.mates = mates.map((p) => { const m = { p, bar: h('i'), blue: h('i'), root: null }; m.root = h('div.mate', h('img', { src: portrait(p.kit.who, null), alt: '' }), h('div', h('b', p.name), (m.kind = h('small')), h('div.track.sh', m.blue), h('div.track.hp', m.bar))); e.team.append(m.root); return m; });
    e.slots.forEach((s, i) => { s.key.textContent = keyName(keyOf(`slot${i}`)); s.last = null; });
    e.kinds.forEach((k, i) => { k.key.textContent = keyName(keyOf(KINDS[i])); });
    e.mats.forEach((m, i) => { m.img.src = thumb('prop', MATS[i]); });
    e.slots[0].img.src = thumb('pick', this.mode.kit.pick); e.miniKey.textContent = keyName(keyOf('map')); e.matKey.textContent = keyName(keyOf('material')); e.promptKey.textContent = keyName(keyOf('use'));
    e.building.hidden = !match.mode.build; this.profile = profile;
  }
  stop() { this.root.hidden = true; this.wheel(false); }
  toggleDebug() { this.e.debug.hidden = !this.e.debug.hidden; }

  /* ---- Messages ---- */
  say(text) { this.e.say.textContent = text; this.sayTime = 2.6; this.e.say.classList.add('on'); }
  announce(big, small, kind = '') { const { e } = this; if (!e.over.hidden) return; e.newsBig.textContent = big; e.newsSmall.textContent = small; e.news.className = `news on ${kind}`; this.newsTime = kind === 'elim' ? 2.2 : 4.5; }
  place(name) { this.announce(name, 'Found a new place', 'place'); }
  feed({ by, player, how, word, mine }) {
    const who = (p) => h(`b${p === this.mode.player ? '.you' : ''}${p === player ? '.victim' : ''}`, p.name), row = h(`p${mine ? '.mine' : ''}`);
    if (by && by !== player) row.append(who(by), ` ${word} `, who(player), how && howText(how) ? ` ${howText(how)}` : ''); else row.append(who(player), word === 'knocked' ? ' was knocked' : word === 'respawn' ? ' is respawning' : ` was eliminated ${howText(how)}`);
    this.e.feed.append(row);
    while (this.e.feed.children.length > 6) this.e.feed.firstChild.remove();
    setTimeout(() => { row.classList.add('gone'); setTimeout(() => row.remove(), 400); }, 7000);
  }
  picked(item) { const d = describe(item); if (item.kind === 'ammo' || item.kind === 'mat') this.gain(null, item.count, false, d.name); else this.say(`Picked up ${d.name}`); }
  gain(mat, count, weak, name = items.mats[mat]?.name) { this.#float(`+${count} ${name}`, innerWidth / 2 + 90, innerHeight / 2 + 20 + (this.time * 7 % 3) * 16, weak ? 'gain weak' : 'gain'); }
  #float(text, x, y, cls) { const el = h('span', { class: cls, style: { left: `${x}px`, top: `${y}px` } }, text); this.e.floats.append(el); el.addEventListener('animationend', () => el.remove()); if (this.e.floats.children.length > 24) this.e.floats.firstChild.remove(); return el; }

  /** Damage dealt, floating off whoever took it. Quick hits add up. */
  number(p, amount, head, shield) {
    let n = this.numbers.find((x) => x.p === p && this.time - x.at < 0.7);
    if (!n) { n = { p, sum: 0 }; n.el = h('span.dmg'); this.e.floats.append(n.el); this.numbers.push(n); }
    n.sum += amount; n.at = this.time; n.y = p.position.y + p.body.height + 0.25; n.x = p.position.x; n.z = p.position.z;
    n.el.textContent = Math.round(n.sum); n.el.className = `dmg ${head ? 'head' : shield ? 'blue' : ''}`;
    n.el.getAnimations().forEach((a) => a.cancel()); n.el.animate([{ scale: 1.5 }, { scale: 1 }], 130);
  }
  mark(kind) { const m = this.e.hit; m.className = `hit ${kind}`; m.getAnimations().forEach((a) => a.cancel()); m.animate([{ opacity: 1, scale: 1.3 }, { opacity: 1, scale: 1, offset: 0.3 }, { opacity: 0, scale: 1 }], kind === 'fell' ? 600 : 260); }
  struck(from) { let a = this.arrows.find((x) => x.life <= 0); if (!a && this.arrows.length < 4) { a = { el: h('i') }; this.e.arrows.append(a.el); this.arrows.push(a); } a ??= this.arrows[0]; Object.assign(a, { x: from.x, z: from.z, life: 1.3 }); }
  pain(amount) { this.painNow = Math.min(1, this.painNow + amount / 60); }
  target(thing) { this.shot = thing; this.objectTime = 1.6; }
  over(won) {
    const { e, mode } = this, objective = mode.match?.mode.objective;
    e.news.classList.remove('on'); e.over.hidden = false; e.over.className = `over ${won ? 'won' : 'lost'}`;
    const title = objective ? (won ? objective === 'rally' ? 'Rally finished' : 'Objective complete' : 'Round over') : won ? '#1 Victory' : 'Eliminated';
    const detail = objective ? (won ? 'You won the objective round' : 'Better luck next round') : won ? 'Last one standing' : 'Better luck next drop';
    e.over.replaceChildren(h('strong', title), h('span', detail));
  }

  /* ---- Panels ---- */
  panel(name) { const { e } = this; e.big.hidden = name !== 'map'; e.bag.hidden = name !== 'bag'; if (name === 'bag') this.#bag(); if (name === 'map') this.mapSlow = 0; }
  #mark(ev) { const r = this.e.map.getBoundingClientRect(), at = { x: MAP / 2 - ((ev.clientX - r.left) / r.width) * MAP, z: MAP / 2 - ((ev.clientY - r.top) / r.height) * MAP }, m = this.mode.marker; if (m && Math.hypot(m.x - at.x, m.z - at.z) < 14) { this.mode.marker = null; play('back', { bus: 'interface' }); } else this.mode.ping(at, true); this.mapSlow = 0; }

  wheel(on) {
    const { e, mode } = this, { emotes } = store.profile.equipped;
    if (!on) { if (!e.wheel.hidden) { e.wheel.hidden = true; mode.app.input.freeze(false); } return; }
    mode.app.input.freeze(true); e.wheel.hidden = false;
    e.wheel.replaceChildren(h('h2', 'Emotes'), h('div.ring', emotes.map((id) => { const item = itemOf(id); return h('button.btn', { disabled: !item, onclick: () => { this.wheel(false); mode.emote(id); } }, item?.name ?? 'Empty'); })), h('div.row', mode.live ? h('button.btn', { id: 'wheel-chat', onclick: () => { this.wheel(false); mode.open('chat'); } }, 'Chat') : null, h('button.btn', { onclick: () => this.wheel(false) }, 'Close')));
  }

  /** Inventory: click one thing, then another, to swap; drop from here too. */
  #bag() {
    const { mode: { match, player }, e } = this, { inventory } = player;
    const again = () => this.#bag(), pick = this.held;
    const card = (item, i) => h(`button.card${pick === i ? '.held' : ''}`, { style: item ? { '--r': rarity(item).color } : {}, 'data-slot': i, onclick: () => { if (pick === null || pick === undefined) { if (item) { this.held = i; play('click', { bus: 'interface' }); } } else { if (pick !== i) match.swapSlots(player, pick, i); this.held = null; play('click', { bus: 'interface' }); } again(); } },
      item ? [h('img', { src: pictureOf(item, this.mode.kit.wrap), alt: '' }), h('b', describe(item).name), h('small', item.kind === 'gun' ? `${rarity(item).name}, ${item.ammo} loaded` : `${item.count} held`)] : h('small', 'Empty slot'));
    const stack = (kind, type, n, name, src) => h('div.stack', h('img', { src, alt: '' }), h('div', h('b', name), h('small', n)), h('button.btn', { disabled: !n, onclick: () => { match.dropStack(player, kind, type, Math.min(n, kind === 'mat' ? 50 : 30)); again(); } }, 'Drop'));
    e.bag.replaceChildren(h('div.sheet', h('header', h('h2', 'Inventory'), h('span', pick !== null && pick !== undefined ? 'Choose where to move it' : 'Choose an item to move it')), h('div.cards', inventory.slots.map(card)),
      h('div.row', h('button.btn', { disabled: pick === null || pick === undefined || !inventory.slots[pick], onclick: () => { match.dropSlot(player, pick); this.held = null; again(); } }, 'Drop item'), h('button.btn.yellow', { onclick: () => this.mode.open(null) }, 'Close')),
      h('div.stacks', h('div', h('h3', 'Ammo'), Object.entries(guns.ammo).map(([t, a]) => stack('ammo', t, inventory.ammo[t], a.name, thumb('prop', `ammo_${t}`)))), h('div', h('h3', 'Materials'), MATS.map((t) => stack('mat', t, inventory.mats[t], items.mats[t].name, thumb('prop', t)))))));
  }

  /* ---- Every frame ---- */

  #screen(x, y, z, camera) { v.set(x, y, z).project(camera); return v.z > 1 ? null : [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight]; }

  update(dt, s) {
    const { e } = this, { match, player, subject, follow } = s, { camera } = follow;
    this.time += dt;
    if (this.sayTime > 0 && (this.sayTime -= dt) <= 0) e.say.classList.remove('on');
    if (this.newsTime > 0 && (this.newsTime -= dt) <= 0) e.news.classList.remove('on');
    this.painNow = Math.max(0, this.painNow - dt * 1.6); e.pain.style.opacity = this.painNow;
    for (const a of this.arrows) { a.life -= dt; a.el.style.opacity = Math.max(0, Math.min(1, a.life * 2)); a.el.style.transform = `rotate(${-angleTo(follow.yaw, Math.atan2(a.x - player.position.x, a.z - player.position.z))}rad)`; }
    this.numbers = this.numbers.filter((n) => { const age = this.time - n.at, at = this.#screen(n.x, n.y + age * 0.5, n.z, camera); if (age > 1 || !at) { n.el.remove(); return false; } n.el.style.transform = `translate(${at[0]}px,${at[1]}px)`; n.el.style.opacity = Math.min(1, (1 - age) * 2.5); return true; });
    const gun = subject.weapon.spec, armed = gun && Weapon.canUse(subject) && !s.build && !s.edit;
    e.cross.classList.toggle('none', !armed || s.scoped || player.aboard); e.cross.classList.toggle('dotonly', !armed && !player.aboard);
    if (gun && e.cross.dataset.kind !== gun.class) e.cross.dataset.kind = gun.class;
    if (armed) e.cross.style.setProperty('--gap', `${(5 + (Math.tan(subject.weapon.spreadOf(subject) * RAD) / Math.tan((camera.fov / 2) * RAD)) * (innerHeight / 2)).toFixed(1)}px`);
    e.scope.hidden = !s.scoped;
    const deg = heading(follow.yaw); e.strip.style.transform = `translateX(${-deg * 4}px)`;
    this.#pins(s, camera);
    if ((this.slow += dt) < 0.07) return;
    this.slow = 0;
    this.#slowly(s, deg);
  }

  /** Markers, pings, teammates and supply drops, pinned over the world. */
  #pins(s, camera) {
    const want = [], { player, match, subject } = s, d = (p) => Math.round(Math.hypot(p.x - player.position.x, p.z - player.position.z));
    if (s.marker) want.push([s.marker.x, s.marker.y + 3, s.marker.z, 'marker', `${d(s.marker)} m`]);
    for (const p of s.pings) want.push([p.x, p.y + 0.4, p.z, p.enemy ? 'marker enemy' : 'marker', p.enemy ? `Enemy, ${d(p)} m` : `${d(p)} m`]);
    if (match.phase !== 'wait') for (const m of this.mates) if (!m.p.out && !m.p.aboard) want.push([m.p.position.x, m.p.position.y + 2.3, m.p.position.z, m.p.knocked ? 'mate knocked' : 'mate', m.p.knocked ? `${m.p.name} needs help` : m.p.name]);
    for (const marker of match.objective?.markers(player) ?? []) want.push(marker);
    for (const c of match.supplies) if (c.falling || !c.open) want.push([c.x, c.y + 2, c.z, 'supply', `${d(c)} m`]);
    for (const c of match.cards) if (c.team === player.team) want.push([c.x, c.y + 1.4, c.z, 'marker', `${c.player.name}'s card, ${Math.ceil(c.until - match.time)} s`]);
    // How long the loot of the fallen stays, over each pile.
    const piles = [];
    for (const drop of match.ground.near(subject.position.x, subject.position.z, 26)) if (Number.isFinite(drop.until)) { const pile = piles.find((q) => Math.abs(q.until - drop.until) < 0.2 && Math.hypot(q.x - drop.x, q.z - drop.z) < 6); if (pile) { pile.x += (drop.x - pile.x) / ++pile.n; pile.z += (drop.z - pile.z) / pile.n; pile.y = Math.max(pile.y, drop.y); } else piles.push({ until: drop.until, x: drop.x, y: drop.y, z: drop.z, n: 1 }); }
    for (const q of piles) { const left = q.until - match.time; want.push([q.x, q.y + 1.5, q.z, left < 15 ? 'loot soon' : 'loot', `Loot ${clock(left)}`]); }
    if (player.cards?.length) for (const t of match.towers) if (!(t.cool > match.time)) want.push([t.x, t.y + 4, t.z, 'supply', `Reboot tower, ${d(t)} m`]);
    while (this.pinEls.length < want.length) { const el = h('span'); this.e.pins.append(el); this.pinEls.push(el); }
    this.pinEls.forEach((el, i) => { const w = want[i], at = w && this.#screen(w[0], w[1], w[2], camera); el.hidden = !at; if (!at) return; if (el.className !== w[3]) el.className = w[3]; set(el, w[4]); el.style.transform = `translate(${at[0]}px,${at[1]}px) translate(-50%,-100%)`; });
  }

  #slowly(s, deg) {
    const { e } = this, { match, player, subject } = s, { storm } = match, { health, inventory, weapon } = subject;
    set(e.degrees, Math.round(deg) % 360);
    const waiting = match.phase === 'wait', objective = match.objective;
    set(e.timer, waiting ? clock(match.clock) : objective ? clock(objective.timeLeft) : storm.done ? '0:00' : clock(storm.clock)); e.timer.parentElement.classList.toggle('moving', !waiting && !objective && storm.state === 'shrink');
    set(e.left, match.living.length); set(e.elims, player.score.elims);
    const teams = match.mode.team > 1 ? `, ${match.teamsLeft} teams` : '';
    set(e.leftText, waiting ? 'Match starts soon' : objective ? objective.status(player) : `${match.living.length} ${match.living.length === 1 ? 'player' : 'players'} left${teams.replace(/\b1 teams/, '1 team')}`);
    e.fps.hidden = !settings.showFps; if (settings.showFps) set(e.fps, `${Math.round(1000 / this.mode.app.loop.frameMs)} fps`);
    e.stormy.style.opacity = !waiting && !objective && !player.aboard && storm.beyond(subject.position) > 0 ? 1 : 0;
    e.health.style.transform = `scaleX(${health.now / 100})`; e.shield.style.transform = `scaleX(${health.armor / 100})`;
    set(e.healthN, Math.ceil(health.now)); set(e.shieldN, Math.ceil(health.armor)); e.vitals.classList.toggle('low', health.now < 30); e.vitals.classList.toggle('knocked', subject.knocked);
    for (const m of this.mates) { m.bar.style.transform = `scaleX(${m.p.out ? 0 : m.p.health.now / 100})`; m.blue.style.transform = `scaleX(${m.p.out ? 0 : m.p.health.armor / 100})`; set(m.kind, m.p.person ? (m.p.friend ? 'Friend' : 'Teammate') : 'Bot teammate'); m.root.className = `mate ${m.p.out ? 'out' : m.p.knocked ? 'knocked' : ''}`; }

    e.slots.forEach((slot, i) => {
      const item = i ? inventory.slots[i - 1] : null, key = item ? `${item.kind}${item.type}${item.rarity}` : '';
      slot.root.classList.toggle('on', inventory.active === i && !s.build && !s.edit);
      if (!i) return;
      if (slot.last !== key) { slot.last = key; slot.root.classList.toggle('full', !!item); slot.img.hidden = !item; if (item) { slot.img.src = pictureOf(item, item.kind === 'gun' ? this.mode.kit.wrap : null); slot.root.style.setProperty('--r', rarity(item).color); } }
      set(slot.count, !item ? '' : item.kind === 'gun' ? item.ammo : item.count);
    });
    e.kinds.forEach((k, i) => k.root.classList.toggle('on', s.build === KINDS[i])); e.building.classList.toggle('active', !!(s.build || s.edit));
    e.mats.forEach((m, i) => { set(m.n, inventory.mats[MATS[i]]); m.root.classList.toggle('on', !!s.build && s.mat === MATS[i]); m.root.classList.toggle('low', !!s.build && s.mat === MATS[i] && inventory.mats[MATS[i]] < items.build.cost); });
    const gun = weapon.spec;
    set(e.heldName, s.build || s.edit ? 'Building' : inventory.held ? describe(inventory.held).name : 'Pickaxe');
    e.ammo.hidden = !gun || !!s.build; if (gun) { set(e.mag, weapon.reloading ? '…' : weapon.ammo); set(e.spare, weapon.spare === Infinity ? '' : `/ ${weapon.spare}`); set(e.gunName, weapon.reloading ? 'Reloading' : gun.name); e.ammo.classList.toggle('low', weapon.ammo <= gun.magazine * 0.25); }
    e.using.hidden = !subject.using && !weapon.reloading;
    if (subject.using) { set(e.usingName, items.heals[subject.using.type].name); e.usingBar.style.transform = `scaleX(${subject.using.time / subject.using.seconds})`; } else if (weapon.reloading) { set(e.usingName, 'Reloading'); e.usingBar.style.transform = `scaleX(${weapon.reloaded})`; }
    if (this.objectTime > 0) this.objectTime -= 0.07;
    const t = this.shot, alive = t && this.objectTime > 0 && !t.broken && !t.gone;
    e.object.hidden = !alive; if (alive) { e.objectBar.style.transform = `scaleX(${Math.max(0, t.hp / t.most)})`; set(e.objectText, `${Math.max(0, Math.ceil(t.hp))} / ${Math.round(t.most)}`); }
    this.#prompt(s);
    e.watch.hidden = !s.watching; if (s.watching) { set(e.watchName, s.watching.name); set(e.watchLeave, this.mode.leaveCosts || 'Return to lobby'); e.over.hidden = true; }

    drawMap(this.miniCtx, { w: 300, x: subject.position.x, z: subject.position.z, meters: player.aboard ? 420 : 170 }, { picture: this.mode.view.map, ...s, time: this.time });
    if (!e.big.hidden && (this.mapSlow -= 0.07) <= 0) { this.mapSlow = 0.2; drawMap(this.mapCtx, { w: 900, x: 0, z: 0, meters: MAP }, { picture: this.mode.view.map, ...s, names: device.touch ? 37 : 48, time: this.time }); }
    if (!e.debug.hidden) e.debug.textContent = s.stats();
  }

  #prompt({ match, player, build, edit, watching }) {
    const { e } = this, sky = player.state === 'dive' || player.state === 'glide', key = (a) => keyName(keyOf(a));
    let name = '', more = '', img = null, k = key('use'), fill = 0, color = '', act = ['use', true];
    if (watching || player.out) { e.prompt.hidden = true; return; }
    if (player.vehicle) { name = `Leave the ${player.vehicle.rules.name}`; more = `${Math.round(Math.abs(player.vehicle.speed) * 3.6)} km/h, ${Math.ceil(player.vehicle.hp)} health. ${device.touch ? 'Jump' : key('jump')} brakes`; } else if (player.aboard) { k = key('jump'); act = ['jump', true]; name = 'Jump'; more = match.ship.time < 2 ? 'Doors are opening' : 'Leave the airship'; } else if (player.state === 'dive') { k = key('jump'); act = ['jump', true]; name = 'Open glider'; more = device.touch ? 'Look down and push forward to fall faster' : 'Look down and hold forward to fall faster'; } else if (edit) { k = key('edit'); act = ['edit', false]; name = 'Confirm edit'; more = device.touch ? 'Aim at tiles and shoot to cut or restore them' : 'Click tiles to cut or restore them'; } else if (build && device.touch) name = ''; else if (build) { k = key('turn'); name = 'Turn piece'; more = `${key('material')} changes material. Pick a slot to stop building`; } else if (!sky) {
      const found = match.reachFor(player);
      if (found?.kind === 'item') { const { item } = found.target, d = describe(item); name = d.name; img = pictureOf(item); color = rarity(item).color; more = item.kind === 'gun' ? `${rarity(item).name} ${player.inventory.slots.includes(null) ? '' : '· swaps with what you hold'}` : `${item.count}`; if (!player.inventory.fits(item) && item.kind !== 'gun' && item.kind !== 'heal') name = ''; } else if (found?.kind === 'chest') { name = { chest: 'Open chest', ammo: 'Open ammo box', supply: 'Open supply drop' }[found.target.kind]; more = 'Hold'; } else if (found?.kind === 'vehicle') { name = `Drive the ${found.target.rules.name}`; more = `${Math.ceil(found.target.hp)} of ${found.target.most} health`; } else if (found?.kind === 'card') { name = `Take ${found.target.player.name}'s reboot card`; more = 'Bring it to a reboot tower'; } else if (found?.kind === 'tower') { name = `Reboot ${player.cards.map((o) => o.name).join(', ')}`; more = 'Hold'; } else if (found?.kind === 'revive') { name = `Lift up ${found.target.player.name}`; more = 'Hold'; }
      if (player.holdE) fill = player.holdE.time / Math.max(0.01, player.holdE.seconds);
    }
    e.prompt.hidden = !name; this.promptAct = name ? act : null;
    if (device.touch) { const holds = act[0] === 'use' && player.holdE?.seconds > 0.6 || more === 'Hold'; k = holds ? 'Hold' : 'Tap'; if (more === 'Hold') more = ''; }
    if (!name) return;
    e.prompt.classList.toggle('low', !!(build || edit || player.vehicle)); e.prompt.classList.toggle('ride', !!player.vehicle);
    set(e.promptKey, k); set(e.promptName, name); set(e.promptMore, more); e.promptImg.hidden = !img; if (img && e.promptImg.src !== img) e.promptImg.src = img; e.prompt.style.setProperty('--r', color || '#FFFFFF'); e.promptBar.style.transform = `scaleX(${fill})`;
  }
}
