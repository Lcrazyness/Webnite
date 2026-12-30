// The lobby: top bar, the play page, and the frame every other page sits in.
import royale from '../../config/royale.json' with { type: 'json' };
import { PEOPLE } from '../../shared/ai/persona.js';
import { itemOf, kitOf, PASS, questsFor, refreshQuests, tierOfPass } from '../../shared/rules/profile.js';
import { botSkill, needed, rankOf, tierOf } from '../../shared/rules/progress.js';
import { testGrounds } from '../../shared/world/grounds.js';
import { play, wake } from '../core/audio.js';
import { saveSettings, settings } from '../core/settings.js';
import { store } from '../core/store.js';
import { SALVAGERS } from '../render/salvager.js';
import { bannerOf } from './cards.js';
import { ask } from './dialog.js';
import { $, h, icon } from './dom.js';
import { careerPage } from './pages/career.js';
import { lockerPage } from './pages/locker.js';
import { passPage } from './pages/pass.js';
import { questsPage } from './pages/quests.js';
import { replaysPage } from './pages/replays.js';
import { fillScreen } from '../core/device.js';
import { friendsPage } from './pages/friends.js';
import { settingsPage } from './pages/settings.js';
import { teamsPage } from './pages/teams.js';
import { sizeOf } from '../../shared/rules/customDuel.js';
import { shopPage } from './pages/shop.js';

/** Everything the Play button can start. */
export const MODES = {
  solo: { name: 'Solo', text: 'Online. Everyone for themselves', art: ['#2B63D9', '#51B7FF', '#FFE58A'], group: 'Battle royale' },
  duos: { name: 'Duos', text: 'Online. Teams of two', art: ['#1D7A5C', '#4FD18B', '#EFFFA8'], group: 'Battle royale' },
  trios: { name: 'Trios', text: 'Online. Teams of three', art: ['#8A3FC0', '#D877E8', '#FFD6F2'], group: 'Battle royale' },
  squads: { name: 'Squads', text: 'Online. Teams of four', art: ['#C2452E', '#FF9A4D', '#FFE9A8'], group: 'Battle royale' },
  gunGame: { name: 'Gun Game', text: 'Eliminate rivals to unlock every weapon', art: ['#7A2B2B', '#E8743A', '#FFE9A8'], group: 'Island modes' },
  beacon: { name: 'Capture the Beacon', text: 'Capture and hold control points for points', art: ['#14566B', '#3FB6C9', '#FFE1A6'], group: 'Island modes' },
  rally: { name: 'Vehicle Rally', text: 'Race through vehicle checkpoints', art: ['#1E6B4A', '#6BCF8E', '#F3FFC8'], group: 'Island modes' },
  ranked: { name: 'Ranked Solo', text: 'Against bots only, with your rank at stake', art: ['#6A3A12', '#E8A93A', '#FFF1B8'], group: 'Battle royale' },
  casual: { name: 'Duel', text: 'One bot, best of three rounds', art: ['#14566B', '#3FB6C9', '#FFE1A6'], group: 'Harbor' },
  rankedDuel: { name: 'Ranked duel', text: 'One bot, with your rank at stake', art: ['#5A2A6B', '#C36AC9', '#FFD9A6'], group: 'Harbor' },
  custom: { name: 'Custom duel', text: 'Build both teams: any size, skill and weapon', art: ['#7A2B2B', '#E8743A', '#FFE9A8'], group: 'Harbor' },
  online: { name: 'Online duel', text: 'With friends, up to 4 v 4', art: ['#1B4FA8', '#35C2E8', '#FFE27A'], group: 'Harbor' },
  explore: { name: 'Free practice', text: 'Swing, swim and run the courses', art: ['#1E6B4A', '#6BCF8E', '#F3FFC8'], group: 'Harbor' },
};
const TABS = { play: 'Play', shop: 'Shop', locker: 'Locker', pass: 'Passes', quests: 'Quests', career: 'Career', settings: 'Settings' };
const PAGES = { play: playPage, locker: lockerPage, shop: shopPage, pass: passPage, quests: questsPage, career: careerPage, replays: replaysPage, settings: settingsPage, teams: teamsPage, friends: friendsPage };
const NEWS = [
  { title: 'Battle royale is online', text: 'Pick Solo, Duos, Trios or Squads and press Play. Bring a party of up to four.', go: 'friends', art: ['#1B4FA8', '#35C2E8', '#FFE27A'] },
  { title: 'The island grew', text: '22 new places to find, from Snowglobe Village to Mirage Oasis. And you can now build your own duel teams.', go: null, art: ['#2B63D9', '#51B7FF', '#FFE58A'] },
  { title: 'Season 1: High Tide', text: '25 tiers of outfits, gliders and emotes, with a free track.', go: 'pass', art: ['#1C0B3F', '#6A2BC2', '#E08AFF'] },
  { title: 'Fresh stock every day', text: 'Spend the Cogs you earn. No real money anywhere.', go: 'shop', art: ['#5A1B3C', '#E8653A', '#FFD27A'] },
];
/** Modes that look for other players when you press Play. */
const QUEUED = ['solo', 'duos', 'trios', 'squads', 'gunGame', 'beacon', 'rally'];
export const placesOf = (mode) => royale.modes[mode]?.players ?? 100;
let news = 0, choosing = false;

export class Lobby {
  /** @param {{launch: (options: object) => void, changed: () => void, input: object, scene: object}} app */
  constructor(app) {
    this.app = app; this.page = 'play'; this.finding = null; this.spots = {};
    if (!MODES[settings.mode]) settings.mode = 'solo';
    store.set(refreshQuests(store.profile, Date.now()));
    this.root = $('lobby');
    app.room.on(() => { if (!this.root.hidden && ['friends', 'play'].includes(this.page) && !choosing) this.draw(); });
    setInterval(() => { const el = this.body.querySelector('#queue-left'), q = app.room.queue; if (el && q) el.textContent = leftOf(q); }, 250);
    this.top = h('header.topbar'); this.body = h('main'); this.root.append(this.top, this.body);
    store.on(() => { if (!this.root.hidden) { this.bar(); app.room.refresh(); } });
    this.root.addEventListener('click', (e) => { wake(); if (e.target.closest('button')) play('click', { bus: 'interface', gap: 0.04 }); });
    this.root.addEventListener('pointerover', (e) => { const b = e.target.closest?.('button'); if (b && b !== this.over) { this.over = b; play('hover', { bus: 'interface', gap: 0.05 }); } else if (!b) this.over = null; });
    // Drag anywhere outside a panel to turn your character.
    let from = null;
    this.root.addEventListener('pointerdown', (e) => { if (!e.target.closest('button, input, select, .sheet, .detail, .stock, .trackrow, .side, .modes, .finding')) { from = e.clientX; this.root.setPointerCapture(e.pointerId); } });
    this.root.addEventListener('pointermove', (e) => { if (from !== null) { app.scene.spin(e.clientX - from); from = e.clientX; } });
    for (const n of ['pointerup', 'pointercancel']) this.root.addEventListener(n, () => { from = null; });
    setInterval(() => { if (!this.root.hidden && this.page === 'play' && !this.finding && !choosing && !this.root.querySelector('.news:hover, .news:focus-within')) { news = (news + 1) % NEWS.length; const n = this.root.querySelector('.news'); n?.replaceWith(newsCard(this.ui)); } }, 7000);
    const go = (page, arg) => this.go(page, arg);
    this.ui = { scene: app.scene, input: app.input, room: app.room, changed: app.changed, refresh: () => this.draw(), go, lobby: this, scroll: (el, first) => { const at = this.spots[el.dataset.scroll]; queueMicrotask(() => requestAnimationFrame(() => { if (at) { el.scrollTop = at[0]; el.scrollLeft = at[1]; } else first?.(); el.addEventListener('scroll', () => { this.spots[el.dataset.scroll] = [el.scrollTop, el.scrollLeft]; }); })); } };
  }

  show(page = 'play', arg) { this.root.hidden = false; store.set(refreshQuests(store.profile, Date.now())); this.go(page, arg); }
  hide() { this.root.hidden = true; this.cancel(); }

  get busy() { return !!this.finding || this.app.room.searching; }

  go(page, arg) {
    if (this.busy) return;
    this.page = page; choosing = false; this.spots = {};
    PAGES[page].open?.(arg);
    this.app.scene.frame(PAGES[page].place ?? 'lobby'); this.app.scene.preview(null);
    this.draw();
    this.body.querySelector('[data-first]')?.focus({ preventScroll: true });
  }

  bar() {
    const { profile } = store, { progress: p } = profile, tier = tierOfPass(profile), dots = { locker: profile.fresh.length, quests: Object.values(questsFor(profile, Date.now())).flat().filter((q) => !q.claimed && q.have >= q.goal).length };
    this.top.replaceChildren(h('nav', { 'aria-label': 'Pages' }, Object.entries(TABS).map(([id, name]) => h(`button${this.page === id ? '.on' : ''}`, { 'data-tab': id, 'aria-current': this.page === id ? 'page' : null, onclick: () => this.go(id) }, h('span', name), dots[id] ? h('i.fresh', String(dots[id])) : null))),
      h('button.wallet', { title: 'Cogs, earned by playing', 'aria-label': `${profile.cogs} Cogs. Open the shop`, onclick: () => this.go('shop') }, icon('cog'), h('b', { id: 'cogs' }, profile.cogs.toLocaleString('en')), h('span', 'Cogs')),
      h('button.who', { 'aria-label': `${profile.name}, level ${p.level}. Open career`, onclick: () => this.go('career') }, bannerOf(itemOf(profile.equipped.banner)), h('span', h('b', profile.name), h('small', { id: 'title-note' }, `Level ${p.level}, pass tier ${tier}`), h('i.track', h('i', { style: { transform: `scaleX(${p.xp / needed(p.level)})` } })))));
  }

  draw() {
    const keep = document.activeElement?.dataset?.keep, active = document.activeElement, mark = active && this.body.contains(active) ? ['item', 'type', 'action', 'reward', 'mode'].map((k) => active.dataset[k] && `[data-${k}="${active.dataset[k]}"]`).find(Boolean) : null, caret = keep && active.type !== 'number' ? active.selectionStart : 0;
    this.bar();
    this.body.className = `at-${this.page}`;
    this.body.replaceChildren(PAGES[this.page](this.ui));
    const again = this.body.querySelector(keep ? `[data-keep="${keep}"]` : mark || 'none');
    again?.focus({ preventScroll: true }); if (keep && again) again.setSelectionRange?.(caret, caret);
  }

  /** Fill the island, then load. Cancel works until the count is done. */
  find() {
    const { room } = this.app;
    if (this.busy) return;
    if (room.open && !room.host) { room.setDoing(room.doing === 'ready' ? 'lobby' : 'ready'); return; }
    if (settings.mode === 'online') return this.go('friends');
    if (royale.modes[settings.mode] && room.open && room.queueProblem(settings.mode)) return;
    fillScreen();
    // A double-clicked one-file game cannot rely on a room server; use the same local bot flow as the other modes.
    if (QUEUED.includes(settings.mode) && globalThis.location?.protocol !== 'file:') { room.search({ mode: settings.mode, noBuild: settings.noBuild }); play('play', { bus: 'interface' }); this.body.querySelector('#cancel')?.focus(); return; }
    const royaleMode = !!royale.modes[settings.mode];
    if (!royaleMode) return this.app.launch(this.options());
    const places = placesOf(settings.mode);
    this.finding = { n: 1, places }; this.draw(); play('play', { bus: 'interface' });
    this.body.querySelector('#cancel')?.focus();
    this.finding.timer = setInterval(() => {
      const f = this.finding; f.n = Math.min(f.places, f.n + 3 + Math.floor(Math.random() * 6));
      const el = this.body.querySelector('#found'); if (el) el.textContent = `${f.n} of ${f.places}`;
      if (f.n >= f.places) { clearInterval(f.timer); this.finding = null; this.app.launch(this.options()); }
    }, 70);
  }
  cancel() { if (!this.finding) { const { room } = this.app; if (room.seek || room.queue) room.search(null); return; } clearInterval(this.finding.timer); this.finding = null; if (!this.root.hidden) this.draw(); }
  options() { const m = settings.mode; return royale.modes[m] ? { kind: 'royale', mode: m, noBuild: settings.noBuild } : { kind: m === 'explore' ? 'explore' : 'duel', ranked: m === 'rankedDuel', custom: m === 'custom' }; }

  /** Escape, the B button, bumpers and Start. */
  act(what) {
    if (what === 'back') { if (this.busy) this.cancel(); else if (choosing) { choosing = false; this.draw(); } else if (this.page !== 'play') this.go('play'); return; }
    if (what === 'start') { if (this.page === 'play' && !this.busy) this.find(); return; }
    const all = Object.keys(TABS), n = all.length; this.go(all[(all.indexOf(this.page) + (what === 'next' ? 1 : n - 1)) % n]);
  }
}

const leftOf = (q) => { const s = Math.ceil((q.until - performance.now()) / 1000); return s > 0 ? `Starts in ${s} s. Bots take the empty places` : 'Starting'; };

/** Looking for a match: how far the queue is. */
function searching({ room, lobby }, mode) {
  const { queue: q } = room, found = !!room.island, m = MODES[mode], places = placesOf(mode);
  return h('div.finding', h('b', found ? 'Match found' : room.status === 'waking' ? 'Waking the server' : q ? `Finding ${m.name}` : 'Connecting'),
    q ? h('span', { id: 'queued', role: 'status' }, `${q.n} of ${places}`) : null,
    h('small', { id: 'queue-left' }, found ? 'Getting everyone together' : q ? leftOf(q) : room.status === 'waking' ? 'Nobody played for a while, so this can take a minute' : ''),
    found ? null : h('button.btn', { id: 'cancel', onclick: () => lobby.cancel() }, room.host || !room.open ? 'Cancel' : 'Not ready'),
    !found && !room.open && !room.mates.length ? h('button.btn', { id: 'bots-now', onclick: () => { const o = room.seek; room.leave(); lobby.app.launch({ kind: 'royale', ...o }); } }, 'Play against bots now') : null);
}

function newsCard(ui) {
  const n = NEWS[news];
  return h('button.news', { style: { background: `linear-gradient(120deg, ${n.art[0]}, ${n.art[1]})` }, onclick: () => (n.go ? ui.go(n.go) : ((choosing = true), ui.refresh())) }, h('small', 'News'), h('b', n.title), h('span', n.text), h('i.dots', NEWS.map((_, i) => h(`i${i === news ? '.on' : ''}`))));
}

const rulesOf = (mode) => royale.modes[mode];
function playPage(ui) {
  const { profile } = store, { lobby, room } = ui, guest = room.open && !room.host;
  if (room.host) room.setPick({ mode: settings.mode, noBuild: settings.noBuild });
  // In someone else's party you see what the leader picked.
  const mode = guest && MODES[room.pick?.mode] ? room.pick.mode : settings.mode, noBuild = guest && room.pick ? room.pick.noBuild : settings.noBuild, queued = QUEUED.includes(mode), mates = room.mates.map(([seat, p]) => ({ seat, ...p })), problem = !guest && rulesOf(mode) ? room.queueProblem(mode) : '';
  const m = MODES[mode], rules = rulesOf(mode), ranked = !!rules?.ranked || mode === 'rankedDuel', skill = tierOf(botSkill(profile.progress, ranked)), rank = rankOf(profile.progress.points);
  ui.scene.gather(mates.map((p) => kitOf(p.worn)));
  const set = (key, v) => { settings[key] = v; saveSettings(); ui.refresh(); };
  if (choosing && !guest) {
    const tile = ([id, x]) => h(`button.mode${settings.mode === id ? '.on' : ''}`, { 'data-mode': id, 'data-first': settings.mode === id, style: { background: `linear-gradient(160deg, ${x.art[0]}, ${x.art[1]} 75%, ${x.art[2]} 140%)` }, onclick: () => { choosing = false; set('mode', id); ui.lobby.root.querySelector('#play')?.focus(); } }, icon(id, 'big'), h('b', x.name), h('span', x.text));
    return h('div.page.modes', { 'aria-label': 'Choose a mode' }, h('header', h('h1', 'Choose a mode'), h('button.btn', { onclick: () => { choosing = false; ui.refresh(); } }, 'Back')), ['Battle royale', 'Island modes', 'Harbor'].map((g) => [h('h2', g), h('div.tiles', Object.entries(MODES).filter(([, x]) => x.group === g).map(tile))]));
  }
  const foes = Object.keys(SALVAGERS);
  const extra = guest ? null : settings.mode === 'casual' || settings.mode === 'rankedDuel' ? h('label.choice', h('span', 'Opponent'), h('select', { id: 'foe', onchange: (e) => set('foe', e.target.value) }, h('option', { value: 'any', selected: settings.foe === 'any' }, 'Surprise me'), foes.map((w) => h('option', { value: w, selected: settings.foe === w }, `${SALVAGERS[w]}, ${PEOPLE[w].style.toLowerCase()}`))))
    : settings.mode === 'custom' ? h('button.modecard.teams', { id: 'teams', onclick: () => ui.go('teams') }, icon('pencil'), h('b', 'Edit teams'), h('span', sizeOf(settings.duel)))
    : settings.mode === 'explore' ? h('label.choice', h('span', 'Start at'), h('select', { id: 'start', onchange: (e) => set('start', e.target.value) }, Object.entries(testGrounds.starts).map(([id, s]) => h('option', { value: id, selected: settings.start === id }, s.name)))) : null;
  const doing = (d, leads) => (leads ? 'Party leader' : { ready: 'Ready', playing: 'In a match', lobby: 'Not ready' }[d]);
  const tags = [h('div.tagline', bannerOf(itemOf(profile.equipped.banner), profile.progress.level), h('div', h('b', profile.name), h('small', lobby.busy ? 'Ready' : mates.length ? doing(room.doing, room.host) : 'Not ready')))];
  for (let i = 0; i < 3; i++) { const p = mates[i]; tags.push(p ? h('div.tagline.pal', { 'data-mate': p.seat }, h('div', h('b', p.name), h('small', room.away(p.seat) ? 'Lost connection' : doing(p.doing, p.seat === room.lead)))) : lobby.busy ? null : h('button.plus', { 'data-slot': i + 1, 'aria-label': 'Invite a friend to your party', title: 'Invite a friend', onclick: () => ui.go('friends') }, icon('plus'))); }
  ui.scene.onFrame = () => { if (lobby.page !== 'play' || lobby.root.hidden) return; const panel = lobby.body.querySelector('.launch'); tags.forEach((el, i) => { if (!el) return; const [x, y] = ui.scene.screen(i, el.classList.contains('plus') ? 1.15 : 2.02), top = lobby.body.offsetTop; el.style.transform = `translate(${Math.round(x)}px,${Math.round(y - top)}px) translate(-50%,-100%)`; if (el.classList.contains('plus')) el.style.visibility = x < (panel?.offsetLeft ?? 0) + (panel?.offsetWidth ?? 0) + 24 ? 'hidden' : ''; }); };
  const p = profile.progress;
  return h('div.page.home', h('div.tags', tags),
    h('div.side', newsCard(ui)),
    h('div.launch', lobby.finding ? h('div.finding', h('b', 'Filling the island'), h('span', { id: 'found', role: 'status' }, `${lobby.finding.n} of ${lobby.finding.places}`), h('small', `You and ${lobby.finding.places - 1} bots`), h('button.btn', { id: 'cancel', onclick: () => lobby.cancel() }, 'Cancel'))
      : room.searching ? searching(ui, mode)
      : [h('h1', mode === 'ranked' ? 'Battle royale ranked' : m.group), h('p.skill', { id: 'play-note' }, ranked ? `${rank.name} ${rank.within}/${rank.size}. ` : '', problem || (guest ? `${room.person(room.lead).name} picks the mode` : queued ? 'Real players, bots fill the rest' : mode === 'online' ? 'Friends, bots, or another team' : mode === 'custom' ? 'Bots: as you set them' : `Bots: ${skill}`)), extra,
        h('button.modecard', { id: 'mode', title: m.text, disabled: guest, onclick: () => { choosing = true; ui.refresh(); lobby.body.querySelector('.mode.on')?.focus(); } }, icon(mode), h('b', m.name)),
        rules ? h('button.switch', { id: 'no-build', role: 'switch', 'data-action': 'no-build', disabled: guest, 'aria-checked': String(noBuild), title: 'Turn building off for everyone, in any battle royale mode', onclick: () => set('noBuild', !settings.noBuild) }, h('b', 'No build'), h('i')) : null,
        h('button.playbtn', { id: 'play', 'data-first': true, disabled: !!problem, onclick: () => lobby.find() }, guest ? (room.doing === 'ready' ? 'Cancel ready' : 'Ready') : 'Play')]),
    h('button.lvl', { 'aria-label': `Level ${p.level}. Open career`, style: { '--k': `${(p.xp / needed(p.level)) * 360}deg` }, onclick: () => ui.go('career') }, h('span', h('small', 'LVL'), h('b', String(p.level)))),
    h('div.hints', h('button', { id: 'friends', onclick: () => ui.go('friends') }, icon('person'), mates.length ? `Party ${mates.length + 1} of 4` : 'Party'), h('button', { onclick: () => ui.scene.dance() }, icon('bolt'), 'Emote'), h('button', { onclick: () => ui.go('quests') }, icon('star'), 'Quests')));
}
playPage.place = 'lobby';
