// Your record on this device.
import royale from '../../../config/royale.json' with { type: 'json' };
import { itemOf } from '../../../shared/rules/profile.js';
import { needed, rankOf } from '../../../shared/rules/progress.js';
import { store } from '../../core/store.js';
import { bannerOf } from '../cards.js';
import { clock, h, icon, ordinal } from '../dom.js';

export function careerPage({ refresh, go }) {
  const { profile } = store, { stats: s, progress: p } = profile, n = (k) => Math.round(s[k] ?? 0).toLocaleString('en'), rank = rankOf(p.points), played = s.matches ?? 0;
  const stat = (name, value) => h('div', h('b', value), h('span', name));
  return h('div.page.career', { 'aria-label': 'Career' },
    h('section.sheet.me', h('header', h('button.plain', { title: 'Change banner', 'aria-label': 'Change banner', onclick: () => go('locker', 'banner') }, bannerOf(itemOf(profile.equipped.banner), p.level)), h('label', h('small', 'Your name'), h('input', { type: 'text', maxlength: 16, value: profile.name, 'data-keep': 'name', onchange: (e) => { store.set({ ...store.profile, name: e.target.value.trim().slice(0, 16) || 'Salvager' }); refresh(); } }))),
      h('div.level', h('b', `Level ${p.level}`), h('div.track', h('i', { style: { transform: `scaleX(${p.xp / needed(p.level)})` } })), h('span', `${p.xp}/${needed(p.level)}`)),
      h('div.rankcard', icon('star'), h('div', h('small', 'Rank'), h('b', rank.name), h('div.track', h('i', { style: { transform: `scaleX(${rank.within / rank.size})` } }))), h('span', `${rank.within}/${rank.size}`)),
      h('p.fine', 'Ranked Solo and Ranked Duel share this rank. The bots you meet get better as it rises.'), h('p.fine', `Duels: ${p.wins} won, ${p.losses} lost.`)),
    h('section.sheet', h('header', h('h1', 'Battle royale'), h('span', `${played} matches`)), h('div.numbers', stat('Wins', n('wins')), stat('Win rate', `${played ? Math.round((100 * (s.wins ?? 0)) / played) : 0}%`), stat('Top 10', n('top10')), stat('Eliminations', n('elims')), stat('Most in a match', n('bestElims')), stat('Best place', s.bestPlace ? `#${s.bestPlace}` : 'None'), stat('Damage', n('damage')), stat('Headshots', n('heads')), stat('Chests', n('opened')), stat('Built', n('built')), stat('Harvested', n('mats')), stat('Minutes', n('minutes'))),
      h('h2', 'Recent matches'), profile.history.length ? h('div.history', profile.history.slice(0, 12).map((m) => h(`div${m.place === 1 ? '.won' : ''}`, h('b', ordinal(m.place)), h('span', (royale.modes[m.mode]?.name ?? m.mode) + (m.noBuild ? ', no build' : '')), h('span', `${m.elims} elim${m.elims === 1 ? '' : 's'}`), h('span', clock(m.seconds)), h('span', `+${m.xp} XP`)))) : h('p.empty', 'Finish a match and it shows up here.')));
}
careerPage.place = 'hide';
