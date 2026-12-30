// The card after a match: place, what you did, what you earned.
import { itemOf } from '../../shared/rules/profile.js';
import { needed, rankOf } from '../../shared/rules/progress.js';
import { howText } from '../game/royaleFeedback.js';
import { clock, h, icon, ordinal } from './dom.js';

let open = null;
export function hideSummary() { open?.remove(); open = null; }

export function showSummary(r, { again, lobby, watch, replay }) {
  hideSummary();
  const { result: s, profile, before } = r, now = profile.progress, was = before.progress, won = s.place === 1, { online } = r, close = (f) => () => { hideSummary(); f(); };
  const objective = ['gunGame', 'beacon', 'rally'].includes(s.mode);
  const objectiveValue = s.mode === 'gunGame' ? `${s.objectiveStage ?? 0}/5 weapons` : s.mode === 'beacon' ? `${Math.floor(s.objectiveScore ?? 0)} points · ${s.objectiveCaptures ?? 0} captures` : `${s.checkpoint ?? 0} checkpoints`;
  const stat = (name, value) => h('div', h('b', value), h('span', name));
  const fill = h('i', { style: { transform: `scaleX(${r.levels ? 0 : was.xp / needed(was.level)})` } });
  open = h(`section#summary${won ? '.won' : ''}`, { role: 'dialog', 'aria-label': 'Match results' },
    h('div.panel',
      h('header', h('strong', won ? objective ? '✓' : '#1' : `#${s.place}`), h('div', h('h1', won ? objective ? 'Objective complete!' : 'Victory!' : 'Match over'), h('p', objective ? won ? 'You won the objective round' : `You finished ${ordinal(s.place)} of ${s.teams}` : won ? 'You outlasted everyone on the island' : r.by?.name ? `Eliminated by ${r.by.name} ${howText(r.by.how)}. They had ${r.by.health} health and ${r.by.shield} shield left` : `You finished ${ordinal(s.place)} of ${s.teams}`))),
      h('div.numbers', ...(objective ? [stat('Objective', objectiveValue)] : []), stat('Eliminations', s.elims), stat('Damage', Math.round(s.damage)), stat('Headshots', s.heads), stat('Survived', clock(s.seconds)), stat('Chests', s.opened), stat('Built', s.built), stat('Accuracy', s.shots ? `${Math.round((100 * s.hits) / s.shots)}%` : '—'), stat('Revives', s.revives), stat('Harvested', s.mats), stat('Places found', s.places)),
      h('div.gains', h('div.level', h('b', `Level ${now.level}`), h('div.track', fill), h('span', `+${r.xp} XP`)), h('div.cogs', icon('cog'), h('b', `+${r.cogs}`)), r.points !== undefined && s.ranked ? h('div.rankline', icon('star'), h('b', `${rankOf(now.points).name} ${rankOf(now.points).within}/100  ${r.points >= 0 ? '+' : ''}${r.points}`)) : null),
      r.unlocked.length ? h('p.unlocked', 'New in your locker: ', h('b', r.unlocked.map((id) => itemOf(id).name).join(', '))) : null,
      h('p.note', online ? `Played online${online.names.length ? ` with ${online.names.join(', ')}` : ''}: ${online.people} real players and ${online.bots} bots.` : `Everyone you faced was a bot, skill ${r.tier}.`),
      r.replayError ? h('p.note', 'The replay could not be saved because browser storage is full. Your match statistics were saved.') : null,
      h('footer', h('button.btn', { id: 'sum-lobby', onclick: close(lobby) }, 'Return to lobby'), replay ? h('button.btn', { id: 'sum-replay', onclick: close(replay) }, 'Watch replay') : null, watch ? h('button.btn', { id: 'sum-watch', onclick: close(watch) }, 'Spectate') : null, h('button.btn.yellow', { id: 'sum-again', onclick: close(again) }, 'Play again'))));
  document.body.append(open);
  open.querySelector('#sum-again').focus({ preventScroll: true });
  requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.transform = `scaleX(${now.xp / needed(now.level)})`; }));
}
