// Everything you can wear, with live previews, filters, favorites and presets.
import { equip, favorite, itemOf, ITEMS, loadPreset, savePreset, shuffle, TYPES, unequip } from '../../../shared/rules/profile.js';
import { store } from '../../core/store.js';
import { artOf, card, rarityOf, sourceOf } from '../cards.js';
import { toast } from '../dialog.js';
import { h, icon } from '../dom.js';

const state = { type: 'outfit', slot: 0, find: '', rarity: 'all', show: 'owned', pick: null };

export function lockerPage({ scene, refresh, scroll }) {
  const { profile } = store, { equipped } = profile, worn = state.type === 'emote' ? equipped.emotes[state.slot] : equipped[state.type];
  const set = (p) => { store.set(p); refresh(); }, choose = (id) => { state.pick = id; scene.preview(id); refresh(); };
  const list = ITEMS.filter((i) => i.type === state.type && (state.show === 'all' || (state.show === 'owned' ? profile.owned.includes(i.id) : profile.favorites.includes(i.id))) && (state.rarity === 'all' || i.rarity === Number(state.rarity)) && i.name.toLowerCase().includes(state.find.toLowerCase()))
    .sort((a, b) => profile.favorites.includes(b.id) - profile.favorites.includes(a.id) || profile.owned.includes(b.id) - profile.owned.includes(a.id) || b.rarity - a.rarity);
  const now = itemOf(state.pick ?? worn), own = now && profile.owned.includes(now.id), on = now && worn === now.id;
  const change = (key, v) => { state[key] = v; refresh(); };
  const wear = () => { if (state.type === 'back' && on) return set(unequip(profile, 'back')); set(equip(profile, now.id, state.slot)); scene.preview(state.type === 'glider' || state.type === 'emote' ? now.id : null); };
  const options = (key, pairs) => h('select', { 'aria-label': key === 'show' ? 'Show' : 'Rarity', onchange: (e) => change(key, e.target.value) }, pairs.map(([v, t]) => h('option', { value: v, selected: state[key] === String(v) }, t)));
  const grid = h('div.grid', { 'data-scroll': 'locker' }, list.map((i) => card(i, { selected: now?.id === i.id, state: worn === i.id ? 'worn' : profile.owned.includes(i.id) ? (profile.fresh.includes(i.id) ? 'New' : profile.favorites.includes(i.id) ? 'star' : '') : 'lock', onclick: () => choose(i.id) })), list.length ? null : h('p.empty', 'Nothing here matches. Try another filter.'));
  scroll(grid);
  return h('div.page.locker', { 'aria-label': 'Locker' },
    h('nav.kinds', { 'aria-label': 'Item types' }, Object.entries(TYPES).map(([t, name]) => { const item = t === 'emote' ? itemOf(equipped.emotes[0]) : itemOf(equipped[t]); return h(`button${state.type === t ? '.on' : ''}`, { 'data-type': t, onclick: () => { state.type = t; state.pick = null; scene.preview(null); refresh(); } }, item ? artOf(item) : h('div.art.none', icon('plus')), h('span', name), profile.fresh.some((id) => itemOf(id).type === t) ? h('i.fresh') : null); })),
    h('section.sheet',
      h('header', h('h1', TYPES[state.type]), h('span', `${ITEMS.filter((i) => i.type === state.type && profile.owned.includes(i.id)).length} of ${ITEMS.filter((i) => i.type === state.type).length} owned`)),
      state.type === 'emote' ? h('div.wheelslots', equipped.emotes.map((id, i) => h(`button.btn${state.slot === i ? '.on' : ''}`, { onclick: () => { state.slot = i; state.pick = null; refresh(); } }, `${i + 1}. ${itemOf(id)?.name ?? 'Empty'}`))) : null,
      h('div.filters', h('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search', value: state.find, 'data-keep': 'find', oninput: (e) => change('find', e.target.value) }), options('show', [['owned', 'Owned'], ['all', 'Everything'], ['favorites', 'Favorites']]), options('rarity', [['all', 'Any rarity'], ...[0, 1, 2, 3, 4].map((n) => [n, rarityOf({ rarity: n }).name])])),
      grid,
      now ? h('div.detail', { style: { '--r': rarityOf(now).color } }, h('div', h('small', rarityOf(now).name), h('h2', now.name), h('p', own ? now.about ?? (now.type === 'emote' ? 'Use it from the emote wheel during a match.' : now.type === 'loading' ? 'Shown while a match loads.' : now.type === 'banner' ? 'Shown beside your name.' : 'Looks only. It changes nothing about how you play.') : sourceOf(now))),
        own ? h('button.btn.square', { 'aria-pressed': String(profile.favorites.includes(now.id)), title: 'Favorite', 'aria-label': 'Favorite', onclick: () => set(favorite(profile, now.id)) }, icon('star')) : null,
        h('button.btn.yellow', { disabled: !own || (on && state.type !== 'back'), onclick: wear }, !own ? 'Locked' : on ? (state.type === 'back' ? 'Take off' : 'Equipped') : 'Equip')) : null,
      h('footer', h('button.btn', { onclick: () => { set(shuffle(profile, Math.random)); state.pick = null; } }, icon('dice'), 'Randomize'), ...[0, 1, 2].map((i) => h('span.preset', h('button.btn', { disabled: !profile.presets[i], onclick: () => { state.pick = null; set(loadPreset(profile, i)); toast(`Preset ${i + 1} is on`); } }, `Preset ${i + 1}`), h('button.btn.square', { title: `Save what you wear as preset ${i + 1}`, 'aria-label': `Save preset ${i + 1}`, onclick: () => { set(savePreset(profile, i)); toast(`Saved as preset ${i + 1}`); } }, '+'))))));
}
lockerPage.place = 'locker';
lockerPage.open = (type) => { state.type = type ?? 'outfit'; state.pick = null; };
