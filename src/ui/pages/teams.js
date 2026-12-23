// The team editor for custom duels: as many bots as the yard holds, each with a character, skill and weapon of its own.
import { cleanDuel, freshDuel, gunName, GUNS, MOST, newBot, ROUNDS, SECONDS, sizeOf, SKILLS, WHO } from '../../../shared/rules/customDuel.js';
import { saveSettings, settings } from '../../core/settings.js';
import { SALVAGERS } from '../../render/salvager.js';
import { portrait, thumb } from '../../render/thumbs.js';
import { h, icon } from '../dom.js';

const whoName = (w) => (w === 'any' ? 'Surprise me' : SALVAGERS[w]);
const select = (label, value, options, onchange) => h('label', h('small', label), h('select', { 'aria-label': label, onchange: (e) => onchange(e.target.value) }, options.map(([v, name]) => h('option', { value: v, selected: String(v) === String(value) }, name))));

export function teamsPage(ui) {
  const { duel } = settings;
  const save = (next) => { settings.duel = cleanDuel(next); saveSettings(); ui.refresh(); };
  const gunSelect = (value, set) => select('Weapon', value, GUNS.map((g) => [g, gunName(g)]), set);
  const side = (key, title, most, before = null) => {
    const list = duel[key], change = (i, part) => save({ ...duel, [key]: list.map((b, n) => (n === i ? { ...b, ...part } : b)) }), full = list.length >= most;
    const add = (bots) => save({ ...duel, [key]: [...list, ...bots].slice(0, most) });
    return h(`section.sheet.side-${key}`, h('header', h('h1', title), h('b.count', String(list.length + (key === 'mates' ? 1 : 0)))),
      h('div.roster', { 'data-scroll': key }, before, list.map((b, i) => h('div.fighter', { 'data-bot': `${key}${i}` }, h('img', { src: b.who === 'any' ? thumb('gun', b.gun) : portrait(b.who, null), alt: '' }),
        select('Character', b.who, WHO.map((w) => [w, whoName(w)]), (who) => change(i, { who })), select('Skill', b.skill, Object.entries(SKILLS).map(([id, [name]]) => [id, name]), (skill) => change(i, { skill })), gunSelect(b.gun, (gun) => change(i, { gun })),
        h('span.acts', h('button.btn', { title: 'Copy', 'aria-label': `Copy bot ${i + 1}`, disabled: full, onclick: () => add([{ ...b }]) }, icon('plus')), h('button.btn', { title: 'Remove', 'aria-label': `Remove bot ${i + 1}`, disabled: key === 'foes' && list.length === 1, onclick: () => save({ ...duel, [key]: list.filter((_, n) => n !== i) }) }, '×'))))),
      h('footer', h('button.btn.yellow', { 'data-action': `add-${key}`, disabled: full, onclick: () => add([newBot()]) }, 'Add a bot'), h('button.btn', { disabled: full, onclick: () => add([1, 2, 3, 4, 5].map(newBot)) }, 'Add 5'),
        list.length ? h('button.btn', { title: 'Give everyone here the settings of the first bot', onclick: () => save({ ...duel, [key]: list.map(() => ({ ...list[0] })) }) }, 'All like the first') : null, list.length ? h('button.btn', { onclick: () => save({ ...duel, [key]: [] }) }, 'Clear') : null, full ? h('small', `The yard is full at ${most}.`) : null));
  };
  const you = h('div.fighter.you', icon('person'), h('b', 'You'), gunSelect(duel.gun, (gun) => save({ ...duel, gun })));
  const page = h('div.page.teamspage', { 'aria-label': 'Custom duel teams' },
    h('header', h('h1', `Custom duel, ${sizeOf(duel)}`), select('Rounds to win', duel.rounds, ROUNDS.map((n) => [n, n]), (v) => save({ ...duel, rounds: +v })), select('Round length', duel.seconds, SECONDS.map((n) => [n, `${n} s`]), (v) => save({ ...duel, seconds: +v })),
      h('button.btn', { onclick: () => save(freshDuel()) }, 'Reset'), h('button.btn', { onclick: () => ui.go('play') }, 'Back'), h('button.btn.yellow', { id: 'fight', 'data-first': true, onclick: () => { settings.mode = 'custom'; saveSettings(); ui.lobby.find(); } }, 'Play')),
    h('div.sides', side('mates', 'Your team', MOST - 1, you), side('foes', 'Other team', MOST)));
  for (const el of page.querySelectorAll('[data-scroll]')) ui.scroll(el);
  return page;
}
teamsPage.place = 'hide';
