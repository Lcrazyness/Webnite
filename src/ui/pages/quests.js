// Daily and weekly quests, counted from finished matches.
import { claimQuest, questsFor } from '../../../shared/rules/profile.js';
import { play } from '../../core/audio.js';
import { store } from '../../core/store.js';
import { toast } from '../dialog.js';
import { h, icon } from '../dom.js';

export function questRow(q, refresh, small = false) {
  const full = q.have >= q.goal;
  return h(`div.quest${q.claimed ? '.done' : full ? '.ready' : ''}`, h('div', h('b', q.text), h('div.track', h('i', { style: { transform: `scaleX(${q.have / q.goal})` } })), h('small', `${q.have.toLocaleString('en')} of ${q.goal.toLocaleString('en')}`)),
    q.claimed ? h('span.tag', icon('check'), small ? '' : 'Claimed') : full ? h('button.btn.yellow', { onclick: () => { store.set(claimQuest(store.profile, q.id, Date.now())); play('buy', { bus: 'interface' }); toast(`+${q.xp} XP and ${q.cogs} Cogs`, 'good'); refresh(); } }, 'Claim') : h('span.pay', h('b', `${q.xp} XP`), h('b', icon('cog'), String(q.cogs))));
}
export function questsPage({ refresh }) {
  const now = Date.now(), { daily, weekly } = questsFor(store.profile, now), day = 864e5 - (now % 864e5);
  const column = (title, note, list) => h('section.sheet', h('header', h('h1', title), h('span', note)), list.map((q) => questRow(q, refresh)));
  return h('div.page.quests', { 'aria-label': 'Quests' }, column('Daily quests', `New ones in ${Math.floor(day / 36e5)} h ${Math.floor((day % 36e5) / 6e4)} min`, daily), column('Weekly quests', 'New ones every Monday', weekly));
}
questsPage.place = 'hide';
