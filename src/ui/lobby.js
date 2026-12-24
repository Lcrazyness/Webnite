// The lobby: top bar, the play page, and the frame every other page sits in.
import royale from '../../config/royale.json' with { type: 'json' };
import { PEOPLE } from '../../shared/ai/persona.js';
import { itemOf, PASS, questsFor, refreshQuests, tierOfPass } from '../../shared/rules/profile.js';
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
import { fillScreen } from '../core/device.js';
import { friendsPage } from './pages/friends.js';
import { settingsPage } from './pages/settings.js';
import { teamsPage } from './pages/teams.js';
import { sizeOf } from '../../shared/rules/customDuel.js';
import { shopPage } from './pages/shop.js';

/** Everything the Play button can start. */
export const MODES = {
  solo: { name: 'Solo', text: 'You against 99 bots', art: ['#2B63D9', '#51B7FF', '#FFE58A'], group: 'Battle royale' },
  duos: { name: 'Duos', text: 'You and a bot teammate against 98', art: ['#1D7A5C', '#4FD18B', '#EFFFA8'], group: 'Battle royale' },
  trios: { name: 'Trios', text: 'You and two bot teammates against 97', art: ['#8A3FC0', '#D877E8', '#FFD6F2'], group: 'Battle royale' },
  squads: { name: 'Squads', text: 'You and three bot teammates against 96', art: ['#C2452E', '#FF9A4D', '#FFE9A8'], group: 'Battle royale' },
  ranked: { name: 'Ranked Solo', text: 'Tougher bots, and your rank at stake', art: ['#6A3A12', '#E8A93A', '#FFF1B8'], group: 'Battle royale' },
  onlineRoyale: { name: 'With friends', text: 'Online: one squad, or squad against squad, plus bots', art: ['#0F5A8A', '#38D0C0', '#FFF0A0'], group: 'Battle royale' },
  casual: { name: 'Duel', text: 'One bot, best of three rounds', art: ['#14566B', '#3FB6C9', '#FFE1A6'], group: 'Harbor' },
  rankedDuel: { name: 'Ranked duel', text: 'One bot, with your rank at stake', art: ['#5A2A6B', '#C36AC9', '#FFD9A6'], group: 'Harbor' },
  custom: { name: 'Custom duel', text: 'Build both teams: any size, skill and weapon', art: ['#7A2B2B', '#E8743A', '#FFE9A8'], group: 'Harbor' },
  online: { name: 'Online duel', text: 'With friends, up to 4 v 4', art: ['#1B4FA8', '#35C2E8', '#FFE27A'], group: 'Harbor' },
  explore: { name: 'Free practice', text: 'Swing, swim and run the courses', art: ['#1E6B4A', '#6BCF8E', '#F3FFC8'], group: 'Harbor' },
};
const TABS = { play: 'Play', shop: 'Shop', locker: 'Locker', pass: 'Passes', quests: 'Quests', career: 'Career', settings: 'Settings' };
const PAGES = { play: playPage, locker: lockerPage, shop: shopPage, pass: passPage, quests: questsPage, career: careerPage, settings: settingsPage, teams: teamsPage, friends: friendsPage };
const NEWS = [
  { title: 'Battle royale with friends', text: 'One squad together, or squad against squad, with bots on the rest of the island.', go: 'friends', art: ['#1B4FA8', '#35C2E8', '#FFE27A'] },
  { title: 'The island grew', text: '22 new places to find, from Snowglobe Village to Mirage Oasis. And you can now build your own duel teams.', go: null, art: ['#2B63D9', '#51B7FF', '#FFE58A'] },
  { title: 'Season 1: High Tide', text: '25 tiers of outfits, gliders and emotes, with a free track.', go: 'pass', art: ['#1C0B3F', '#6A2BC2', '#E08AFF'] },
  { title: 'Fresh stock every day', text: 'Spend the Cogs you earn. No real money anywhere.', go: 'shop', art: ['#5A1B3C', '#E8653A', '#FFD27A'] },
];
/** Modes that start in a room. */
const ONLINE = { online: 'duel', onlineRoyale: 'royale' };
let news = 0, choosing = false;

export class Lobby {
  /** @param {{launch: (options: object) => void, changed: () => void, input: object, scene: object}} app */
  constructor(app) {
    this.app = app; this.page = 'play'; this.finding = null; this.spots = {};
    if (!MODES[settings.mode]) settings.mode = 'solo';
    store.set(refreshQuests(store.profile, Date.now()));
    this.root = $('lobby');
    app.room.on(() => { if (!this.root.hidden && this.page === 'friends') this.draw(); });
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

  show(page = 'play') { this.root.hidden = false; store.set(refreshQuests(store.profile, Date.now())); this.go(page); }
  hide() { this.root.hidden = true; this.cancel(); }

  go(page, arg) {
    if (this.finding) return;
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
    if (ONLINE[settings.mode]) { const { room } = this.app, kind = ONLINE[settings.mode]; room.wish = kind; if (room.open && room.host && !room.finding && !room.paired && !room.plan.busy) room.setPlan({ kind }); return this.go('friends'); }
    fillScreen();
    const royaleMode = !!royale.modes[settings.mode];
    if (!royaleMode) return this.app.launch(this.options());
    this.finding = { n: 1 }; this.draw(); play('play', { bus: 'interface' });
    this.body.querySelector('#cancel')?.focus();
    this.finding.timer = setInterval(() => {
      const f = this.finding; f.n = Math.min(100, f.n + 3 + Math.floor(Math.random() * 6));
      const el = this.body.querySelector('#found'); if (el) el.textContent = `${f.n} of 100`;
      if (f.n >= 100) { clearInterval(f.timer); this.finding = null; this.app.launch(this.options()); }
    }, 70);
  }
  cancel() { if (!this.finding) return; clearInterval(this.finding.timer); this.finding = null; if (!this.root.hidden) this.draw(); }
  options() { const m = settings.mode; return royale.modes[m] ? { kind: 'royale', mode: m, noBuild: settings.noBuild } : { kind: m === 'explore' ? 'explore' : 'duel', ranked: m === 'rankedDuel', custom: m === 'custom' }; }

  /** Escape, the B button, bumpers and Start. */
  act(what) {
    if (what === 'back') { if (this.finding) this.cancel(); else if (choosing) { choosing = false; this.draw(); } else if (this.page !== 'play') this.go('play'); return; }
    if (what === 'start') { if (this.page === 'play' && !this.finding) this.find(); return; }
    const all = Object.keys(TABS), n = all.length; this.go(all[(all.indexOf(this.page) + (what === 'next' ? 1 : n - 1)) % n]);
  }
}

function newsCard(ui) {
  const n = NEWS[news];
  return h('button.news', { style: { background: `linear-gradient(120deg, ${n.art[0]}, ${n.art[1]})` }, onclick: () => (n.go ? ui.go(n.go) : ((choosing = true), ui.refresh())) }, h('small', 'News'), h('b', n.title), h('span', n.text), h('i.dots', NEWS.map((_, i) => h(`i${i === news ? '.on' : ''}`))));
}

function playPage(ui) {
  const { profile } = store, { lobby } = ui, m = MODES[settings.mode], rules = royale.modes[settings.mode], ranked = !!rules?.ranked || settings.mode === 'rankedDuel', team = rules?.team ?? 1, skill = tierOf(botSkill(profile.progress, ranked)), rank = rankOf(profile.progress.points);
  ui.scene.party = team;
  const set = (key, v) => { settings[key] = v; saveSettings(); ui.refresh(); };
  if (choosing) {
    const tile = ([id, x]) => h(`button.mode${settings.mode === id ? '.on' : ''}`, { 'data-mode': id, 'data-first': settings.mode === id, style: { background: `linear-gradient(160deg, ${x.art[0]}, ${x.art[1]} 75%, ${x.art[2]} 140%)` }, onclick: () => { choosing = false; set('mode', id); ui.lobby.root.querySelector('#play')?.focus(); } }, icon(id, 'big'), h('b', x.name), h('span', x.text));
    return h('div.page.modes', { 'aria-label': 'Choose a mode' }, h('header', h('h1', 'Choose a mode'), h('button.btn', { onclick: () => { choosing = false; ui.refresh(); } }, 'Back')), ['Battle royale', 'Harbor'].map((g) => [h('h2', g), h('div.tiles', Object.entries(MODES).filter(([, x]) => x.group === g).map(tile))]));
  }
  const foes = Object.keys(SALVAGERS);
  const extra = settings.mode === 'casual' || settings.mode === 'rankedDuel' ? h('label.choice', h('span', 'Opponent'), h('select', { id: 'foe', onchange: (e) => set('foe', e.target.value) }, h('option', { value: 'any', selected: settings.foe === 'any' }, 'Surprise me'), foes.map((w) => h('option', { value: w, selected: settings.foe === w }, `${SALVAGERS[w]}, ${PEOPLE[w].style.toLowerCase()}`))))
    : settings.mode === 'custom' ? h('button.modecard.teams', { id: 'teams', onclick: () => ui.go('teams') }, icon('pencil'), h('b', 'Edit teams'), h('span', sizeOf(settings.duel)))
    : settings.mode === 'explore' ? h('label.choice', h('span', 'Start at'), h('select', { id: 'start', onchange: (e) => set('start', e.target.value) }, Object.entries(testGrounds.starts).map(([id, s]) => h('option', { value: id, selected: settings.start === id }, s.name)))) : null;
  const size = ['solo', 'duos', 'trios', 'squads'], next = size[team], more = (n) => { set('mode', size[Math.min(3, n)]); };
  const tags = [h('div.tagline', bannerOf(itemOf(profile.equipped.banner), profile.progress.level), h('div', h('b', profile.name), h('small', lobby.finding ? 'Ready' : 'Not ready')))];
  for (let i = 1; i < 4; i++) tags.push(i < team ? h('div.tagline.bot', h('div', h('b', 'Bot teammate'), h('small', 'Ready'))) : lobby.finding || !next ? null : h('button.plus', { 'data-slot': i, 'aria-label': `Add a bot teammate. Switches to ${MODES[size[team]].name}`, title: 'Add a bot teammate', onclick: () => more(team) }, icon('plus')));
  ui.scene.onFrame = () => { if (lobby.page !== 'play' || lobby.root.hidden) return; const panel = lobby.body.querySelector('.launch'); tags.forEach((el, i) => { if (!el) return; const [x, y] = ui.scene.screen(i, el.classList.contains('plus') ? 1.15 : 2.02), top = lobby.body.offsetTop; el.style.transform = `translate(${Math.round(x)}px,${Math.round(y - top)}px) translate(-50%,-100%)`; if (el.classList.contains('plus')) el.style.visibility = x < (panel?.offsetLeft ?? 0) + (panel?.offsetWidth ?? 0) + 24 ? 'hidden' : ''; }); };
  const p = profile.progress;
  return h('div.page.home', h('div.tags', tags),
    h('div.side', newsCard(ui)),
    h('div.launch', lobby.finding ? h('div.finding', h('b', 'Filling the island'), h('span', { id: 'found', role: 'status' }, `${lobby.finding.n} of 100`), h('small', 'You and 99 bots'), h('button.btn', { id: 'cancel', onclick: () => lobby.cancel() }, 'Cancel'))
      : [h('h1', settings.mode === 'ranked' ? 'Battle royale ranked' : m.group), h('p.skill', ranked ? `${rank.name} ${rank.within}/${rank.size}. ` : '', ONLINE[settings.mode] ? 'Friends, bots, or another team' : settings.mode === 'custom' ? 'Bots: as you set them' : `Bots: ${skill}`), extra,
        h('button.modecard', { id: 'mode', title: m.text, onclick: () => { choosing = true; ui.refresh(); lobby.body.querySelector('.mode.on')?.focus(); } }, icon(settings.mode), h('b', m.name)),
        rules ? h('button.switch', { id: 'no-build', role: 'switch', 'data-action': 'no-build', 'aria-checked': String(settings.noBuild), title: 'Turn building off for everyone, in any battle royale mode', onclick: () => set('noBuild', !settings.noBuild) }, h('b', 'No build'), h('i')) : null,
        h('button.playbtn', { id: 'play', 'data-first': true, onclick: () => lobby.find() }, 'Play')]),
    h('button.lvl', { 'aria-label': `Level ${p.level}. Open career`, style: { '--k': `${(p.xp / needed(p.level)) * 360}deg` }, onclick: () => ui.go('career') }, h('span', h('small', 'LVL'), h('b', String(p.level)))),
    h('div.hints', h('button', { id: 'friends', onclick: () => ui.go('friends') }, icon('person'), ui.room.open ? `Room ${ui.room.code}` : 'Friends'), h('button', { onclick: () => ui.scene.dance() }, icon('bolt'), 'Emote'), h('button', { onclick: () => ui.go('quests') }, icon('star'), 'Quests')));
}
playPage.place = 'lobby';
