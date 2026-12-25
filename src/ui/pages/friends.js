// Your party: share its code or link, see who is in it, chat, and set up duels with or against each other.
import { gunName, GUNS, ROUNDS } from '../../../shared/rules/customDuel.js';
import { kitOf } from '../../../shared/rules/profile.js';
import { saveSettings, settings } from '../../core/settings.js';
import { BOT_SKILLS, BOT_WHO, crew, FOUND, newBot, SIDE, sizeOf } from '../../net/plan.js';
import { SALVAGERS } from '../../render/salvager.js';
import { portrait, thumb } from '../../render/thumbs.js';
import { chatBox } from '../chat.js';
import { toast } from '../dialog.js';
import { h, icon } from '../dom.js';

const LENGTH = 5;
let typed = '';

async function copy(text, what = 'Code') {
  try { await navigator.clipboard.writeText(text); toast(`${what} copied`); } catch { toast('Copying is blocked here. Read the code out instead'); }
}

export function friendsPage(ui) {
  const { room } = ui, { plan } = room, locked = !room.host || room.finding || room.paired;
  const select = (label, value, options, onchange) => h('label', h('small', label), h('select', { 'aria-label': label, disabled: locked, onchange: (e) => onchange(e.target.value) }, options.map(([v, name]) => h('option', { value: v, selected: String(v) === String(value) }, name))));

  const person = (seat, n, shut) => { const p = room.person(seat), k = kitOf(p.worn), me = seat === room.seat; return h('div.person', { 'data-seat': seat }, h('img', { src: portrait(k.who, k.style), alt: '' }), h('b', p.name), h('small', room.away(seat) ? 'Lost connection' : room.wanted.has(seat) ? 'Wants to play again' : `${me ? 'You' : 'Friend'}${seat === room.lead ? ', leader' : ''}`), (room.host || me) && !shut ? h('button.btn', { 'data-action': 'swap', disabled: room.finding || room.paired, 'aria-label': `Move ${p.name} to the other team`, title: 'Other team', onclick: () => room.move(seat, 1 - n) }, n ? '←' : '→') : null); };

  const side = (n) => {
    const people = Object.entries(plan.sides).filter(([, s]) => s === n).map(([seat]) => +seat), full = crew(plan, n) >= SIDE, bots = plan.bots.map((b, i) => [b, i]).filter(([b]) => b.side === n);
    const change = (i, part) => room.setPlan({ bots: plan.bots.map((b, k) => (k === i ? { ...b, ...part } : b)) });
    return h(`section.squad.side-${n ? 'foes' : 'mates'}`, { 'data-side': n }, h('h2', `Team ${n + 1}`),
      people.map((seat) => person(seat, n, crew(plan, 1 - n) >= SIDE)),
      bots.map(([b, i]) => h('div.person.bot', { 'data-bot': i }, h('img', { src: b.who === 'any' ? thumb('gun', plan.gun) : portrait(b.who, null), alt: '' }), select('Bot', b.who, BOT_WHO.map((w) => [w, w === 'any' ? 'Anyone' : SALVAGERS[w]]), (who) => change(i, { who })), select('Skill', b.skill, Object.entries(BOT_SKILLS), (skill) => change(i, { skill })), room.host ? h('button.btn', { 'aria-label': 'Remove this bot', title: 'Remove', disabled: locked, onclick: () => room.setPlan({ bots: plan.bots.filter((_, k) => k !== i) }) }, '×') : null)),
      room.host ? h('button.btn', { 'data-action': `bot-${n}`, disabled: locked || full, onclick: () => room.setPlan({ bots: [...plan.bots, newBot(n)] }) }, full ? 'Team is full' : 'Add a bot') : null);
  };

  const inside = () => {
    const { mates, problem } = room, alone = !mates.length;
    const state = room.paired ? 'Playing another team' : problem || (plan.busy ? 'A match is going on. You play in the next one' : room.host ? '' : `Waiting for ${room.person(0).name} to start`);
    return h('div.inroom', h('section.sheet.room', h('div.roomscroll',
      h('div.codeline', h('div', h('small', `Party code, ${mates.length + 1} of 4 players here`), h('b', { id: 'room-code', 'aria-label': room.code.split('').join(' ') }, room.code)), h('button.btn', { 'data-action': 'copy', onclick: () => copy(room.code) }, 'Copy code'), /^http/.test(location.protocol) ? h('button.btn', { 'data-action': 'link', onclick: () => copy(`${location.origin}${location.pathname}#party=${room.code}`, 'Invite link') }, 'Copy invite link') : null, h('button.btn', { id: 'leave-room', onclick: () => room.leave() }, 'Leave party')),
      alone ? h('p', 'Up to three friends can join: with the link, or on the same website under Party with this code.') : null,
h('button.btn.yellow', { id: 'to-royale', onclick: () => ui.go('play') }, room.host ? 'Play battle royale together' : 'Back to the lobby to ready up'),
      h('h2.or', 'Or duel in the harbor'), h('div.people', side(0), h('i', 'VS'), side(1)),
      room.host ? h('div.presets', h('button.btn', { id: 'split', disabled: locked, title: 'Even teams. Bots fill the gaps', onclick: () => room.split() }, 'Split into teams'), h('button.btn', { id: 'together', disabled: locked, title: 'Everyone on one team, against bots', onclick: () => room.together() }, 'All of us against bots'),
        h('button.btn', { id: 'find-team', disabled: !room.finding && !room.canFind, title: 'Needs exactly two of you in the party', onclick: () => room.find(!room.finding) }, room.finding ? 'Stop looking' : 'Find another team, 2 v 2')) : null,
      h('div.terms', select('Weapon for everyone', plan.gun, GUNS.map((g) => [g, gunName(g)]), (gun) => room.setPlan({ gun })), select('First to', plan.rounds, ROUNDS.map((n) => [n, `${n} round${n > 1 ? 's' : ''}`]), (n) => room.setPlan({ rounds: +n }))),
      room.finding ? h('p.fine', `It starts by itself when another pair is looking too. That can take long while few people play.`) : room.canFind ? h('p.fine', `Finding a team plays ${gunName(FOUND.gun).toLowerCase()}, first to ${FOUND.rounds}. The other team sees no names and cannot read what you type.`) : null),
      h('p.state', { id: 'room-state', role: 'status', hidden: !state }, state),
      room.host ? h('button.playbtn', { id: 'start-room', 'data-first': true, disabled: !!problem || room.paired || plan.busy, onclick: () => room.start() }, `Start duel, ${sizeOf(plan)}`) : null),
    chatBox(room));
  };

  const outside = () => {
    const busy = room.status !== 'none', field = h('input', { id: 'room-input', type: 'text', maxlength: LENGTH, value: typed, 'data-keep': 'room-input', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'ABCDE', 'aria-label': 'Party code from your friend', disabled: busy });
    const join = h('button.btn.yellow', { id: 'join-room', type: 'submit', disabled: busy || typed.length !== LENGTH }, 'Join');
    field.addEventListener('input', () => { typed = field.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); field.value = typed; join.disabled = typed.length !== LENGTH; });
    return h('div.ways',
      h('section.sheet', h('h1', 'Make a party'), h('p', 'You get a code and a link for up to three friends. Whoever makes the party picks what you play.'), h('button.btn.yellow', { id: 'make-room', 'data-first': true, disabled: busy, onclick: () => room.make() }, 'Make a party')),
      h('section.sheet', h('h1', 'Join a party'), h('p', 'Type the code your friend sent you.'), h('form', { onsubmit: (e) => { e.preventDefault(); if (typed.length === LENGTH) { const code = typed; typed = ''; room.join(code); } } }, field, join)),
      busy ? h('p.state', { id: 'room-state', role: 'status' }, room.status === 'waking' ? 'Waking up the online server. This can take a minute' : 'Connecting', h('button.btn', { id: 'stop-room', onclick: () => room.leave() }, 'Cancel')) : room.note ? h('p.state.bad', { id: 'room-state', role: 'alert' }, room.note) : null);
  };

  return h('div.page.friendspage', { 'aria-label': 'Party' },
    h('header', h('h1', 'Party'), h('button.switch', { id: 'low-detail', role: 'switch', 'aria-checked': String(settings.lowDetail), onclick: () => { settings.lowDetail = !settings.lowDetail; if (settings.lowDetail) settings.highDetail = false; saveSettings(); ui.changed(); ui.refresh(); } }, h('b', 'Low detail, for Chromebooks'), h('i')), h('button.btn', { onclick: () => ui.go('play') }, 'Back')),
    room.open ? inside() : outside(),
    room.open ? null : h('p.fine', 'Your party stays together in every battle royale team, and you can duel each other. Only share codes with people you know: your party sees your player name, and your computers may connect directly. Everyone else only sees Player and a number.'));
}
friendsPage.place = 'hide';
