// Your record on this device: everything together, or one mode at a time.
import royale from '../../../config/royale.json' with { type: 'json' };
import { careerOf, itemOf } from '../../../shared/rules/profile.js';
import { needed, rankOf } from '../../../shared/rules/progress.js';
import { store } from '../../core/store.js';
import { bannerOf } from '../cards.js';
import { clock, h, icon, ordinal } from '../dom.js';

const ROYALE = Object.keys(royale.modes).filter((m) => m !== 'zero'), DUELS = { casual: 'Duel', rankedDuel: 'Ranked duel', custom: 'Custom duel', online: 'Online duel' }, ALL = [...ROYALE, ...Object.keys(DUELS)];
const nameOf = (m) => DUELS[m] ?? royale.modes[m]?.name ?? m;
const VIEWS = { all: ['All modes', 'star', ALL], royale: ['Battle royale', 'storm', ROYALE], ...Object.fromEntries(ROYALE.map((m) => [m, [nameOf(m), m, [m]]])), duels: ['All duels', 'casual', Object.keys(DUELS)], ...Object.fromEntries(Object.keys(DUELS).map((m) => [m, [nameOf(m), m, [m]]])) };
const SORTS = { at: 'Newest', elims: 'Most eliminations', heads: 'Most headshots', damage: 'Most damage' };
let view = 'all', sort = 'at';

/** The counts for a view, with older totals added where no single mode was recorded. */
function countsOf(profile, id) {
  const { stats: s, progress: p } = profile, c = careerOf(profile, VIEWS[id][2]);
  if (id === 'all' || id === 'royale') { const only = careerOf(profile, ROYALE); for (const k of ['matches', 'wins', 'elims', 'damage', 'heads', 'top10', 'opened', 'mats', 'built', 'healed', 'revives', 'minutes']) c[k] += Math.max(0, (s[k] ?? 0) - only[k]); c.best = Math.max(c.best, s.bestElims ?? 0); }
  if (id === 'all' || id === 'duels') { const only = careerOf(profile, ['casual', 'rankedDuel']); c.matches += Math.max(0, p.wins + p.losses - only.matches); c.wins += Math.max(0, p.wins - only.wins); }
  return c;
}

export function careerPage({ refresh, go, scroll }) {
  const { profile } = store, { stats: s, progress: p } = profile, rank = rankOf(p.points), c = countsOf(profile, view), n = (v) => Math.round(v ?? 0).toLocaleString('en'), per = (a, b, d = 1) => (b ? (a / b).toFixed(d) : '0'), share = (a, b) => `${b ? Math.round((100 * a) / b) : 0}%`;
  const [title, , modes] = VIEWS[view], fights = modes.some((m) => DUELS[m]), island = modes.some((m) => !DUELS[m]);
  const stat = (name, value) => h('div', h('b', value), h('span', name)), show = (id) => { view = id; refresh(); };
  const recent = profile.history.filter((m) => modes.includes(m.mode)).sort((a, b) => (b[sort] ?? 0) - (a[sort] ?? 0)).slice(0, 40);
  const table = h('div.history', { 'data-scroll': `history-${view}` }, recent.map((m) => { const duel = !!DUELS[m.mode], won = duel ? m.won : m.place === 1; return h(`div${won ? '.won' : ''}`, h('b', duel ? (m.won ? 'Won' : 'Lost') : ordinal(m.place)), h('span', nameOf(m.mode) + (m.noBuild ? ', no build' : '') + (duel ? ` ${m.score.join(':')}${['custom', 'online'].includes(m.mode) ? `, ${m.sides.join(' v ')}` : ''}` : '')), h('span', `${m.elims} elim${m.elims === 1 ? '' : 's'}`), h('span', m.heads === undefined ? '' : `${m.heads} head`), h('span', `${n(m.damage)} dmg`), h('span', clock(m.seconds)), h('span', `+${m.xp} XP`)); }));
  scroll(table);
  return h('div.page.career', { 'aria-label': 'Career' },
    h('section.sheet.me', h('header', h('button.plain', { title: 'Change banner', 'aria-label': 'Change banner', onclick: () => go('locker', 'banner') }, bannerOf(itemOf(profile.equipped.banner), p.level)), h('label', h('small', 'Your name'), h('input', { type: 'text', maxlength: 16, value: profile.name, 'data-keep': 'name', onchange: (e) => { store.set({ ...store.profile, name: e.target.value.trim().slice(0, 16) || 'Salvager' }); refresh(); } }))),
      h('div.level', h('b', `Level ${p.level}`), h('div.track', h('i', { style: { transform: `scaleX(${p.xp / needed(p.level)})` } })), h('span', `${p.xp}/${needed(p.level)}`)),
      h('div.rankcard', icon('star'), h('div', h('small', 'Rank'), h('b', rank.name), h('div.track', h('i', { style: { transform: `scaleX(${rank.within / rank.size})` } }))), h('span', `${rank.within}/${rank.size}`)),
      h('div.views', Object.entries(VIEWS).map(([id, [name, pic]]) => h(`button${view === id ? '.on' : ''}${['all', 'royale', 'duels'].includes(id) ? '.group' : ''}`, { 'data-mode': id, 'aria-pressed': String(view === id), onclick: () => show(id) }, icon(pic), h('span', name), h('small', n(countsOf(profile, id).matches)))))),
    h('section.sheet', h('header', h('h1', title), h('div.replay-link', h('button.btn', { onclick: () => go('replays') }, 'Match replays'), h('span', `${n(c.matches)} played`))),
      h('div.headline', h('div', icon('crown'), h('b', { id: 'career-wins' }, n(c.wins)), h('span', 'Wins')), h('div', icon('target'), h('b', { id: 'career-heads' }, n(c.heads)), h('span', 'Headshots')), h('div', icon('skull'), h('b', { id: 'career-elims' }, n(c.elims)), h('span', 'Eliminations')), h('div', icon('bolt'), h('b', n(c.damage)), h('span', 'Damage'))),
      h('div.numbers', stat('Win rate', share(c.wins, c.matches)), stat('Elims a match', per(c.elims, c.matches)), stat('Most in a match', n(c.best)), stat('Damage a match', per(c.damage, c.matches, 0)), stat('Headshots a match', per(c.heads, c.matches)), island ? stat('Shot accuracy', share(c.hits, c.shots)) : null, island ? stat('Shots fired', n(c.shots)) : null,
        island ? [stat('Top 10', n(c.top10)), view === 'all' || view === 'royale' ? stat('Best place', s.bestPlace ? `#${s.bestPlace}` : 'None') : null, stat('Chests', n(c.opened)), stat('Built', n(c.built)), stat('Harvested', n(c.mats)), stat('Revives', n(c.revives))] : null,
        fights ? [stat('Duel accuracy', share(careerOf(profile, modes.filter((m) => DUELS[m])).hits, careerOf(profile, modes.filter((m) => DUELS[m])).shots)), stat('Rounds won', n(c.rounds))] : null, stat('Minutes', n(c.minutes))),
      h('div.recent', h('h2', 'Recent matches'), h('label.choice', h('span', 'Order'), h('select', { onchange: (e) => { sort = e.target.value; refresh(); } }, Object.entries(SORTS).map(([id, name]) => h('option', { value: id, selected: sort === id }, name))))),
      recent.length ? table : h('p.empty', 'Finish a match here and it shows up.'), h('p.fine', 'Headshots, damage and eliminations are counted for each mode since version 0.9. Older matches are in the totals.')));
}
careerPage.place = 'hide';
