// Playing with friends: make a room and share its code, choose sides and bots, or look for another team.
import { gunName, GUNS, ROUNDS } from '../../../shared/rules/customDuel.js';
import { kitOf } from '../../../shared/rules/profile.js';
import { saveSettings, settings } from '../../core/settings.js';
import royale from '../../../config/royale.json' with { type: 'json' };
import { BOT_SKILLS, BOT_WHO, crew, FOUND, ISLAND_MODES, ISLAND_SIZES, newBot, SIDE, sizeOf, squadOf, teamSize } from '../../net/plan.js';
import { SALVAGERS } from '../../render/salvager.js';
import { portrait, thumb } from '../../render/thumbs.js';
import { chatBox } from '../chat.js';
import { toast } from '../dialog.js';
import { h, icon } from '../dom.js';

const LENGTH = 5;
let typed = '';

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Code copied'); } catch { toast('Copying is blocked here. Read the code out instead'); }
}

export function friendsPage(ui) {
  const { room } = ui, { plan } = room, locked = !room.host || room.finding || room.paired;
  const select = (label, value, options, onchange) => h('label', h('small', label), h('select', { 'aria-label': label, disabled: locked, onchange: (e) => onchange(e.target.value) }, options.map(([v, name]) => h('option', { value: v, selected: String(v) === String(value) }, name))));

  const island = plan.kind === 'royale';
  const person = (seat, n, shut) => { const p = room.person(seat), k = kitOf(p.worn), me = seat === room.seat; return h('div.person', { 'data-seat': seat }, h('img', { src: portrait(k.who, k.style), alt: '' }), h('b', p.name), h('small', room.away(seat) ? 'Lost connection' : room.wanted.has(seat) ? 'Wants to play again' : `${me ? 'You' : 'Friend'}${seat === 0 ? ', host' : ''}`), (room.host || me) && !shut ? h('button.btn', { 'data-action': 'swap', disabled: room.finding || room.paired, 'aria-label': `Move ${p.name} to the other team`, title: 'Other team', onclick: () => room.move(seat, 1 - n) }, n ? '←' : '→') : null); };

  /** One squad on the island: the people in it, and how many bots join them. */
  const squad = (n) => {
    const people = squadOf(plan, n), size = teamSize(plan.mode), bots = Math.max(0, size - people.length);
    return h(`section.squad.side-${n ? 'foes' : 'mates'}`, { 'data-side': n }, h('h2', `Squad ${n + 1}`), people.map((seat) => person(seat, n, false)), h('p.botfill', people.length > size ? `Only ${size} fit in this mode` : bots ? `${people.length ? `and ${bots}` : `${bots}`} bot${bots > 1 ? 's' : ''}` : 'Full, no bots'));
  };
  /** What the battle royale will be, in words. */
  const outline = () => {
    const people = Object.keys(plan.sides).length, size = teamSize(plan.mode), both = squadOf(plan, 0).length && squadOf(plan, 1).length;
    if (size === 1) return `Everyone for themselves: ${people} of you and ${plan.players - people} bots.`;
    return both ? `Squad against squad: you fight each other, and ${plan.players - people} bots are on the island too.` : `One squad together against ${plan.players - size} bots.`;
  };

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
      h('div.codeline', h('div', h('small', `Room code, ${mates.length + 1} of 4 players here`), h('b', { id: 'room-code', 'aria-label': room.code.split('').join(' ') }, room.code)), h('button.btn', { 'data-action': 'copy', onclick: () => copy(room.code) }, 'Copy code'), h('button.btn', { id: 'leave-room', onclick: () => room.leave() }, 'Leave room')),
      alone ? h('p', 'Up to three friends can join: same website, Friends, then this code.') : null,
      h('div.whatplay', { role: 'tablist', 'aria-label': 'What to play' }, [['royale', 'Battle royale'], ['duel', 'Duel']].map(([id, name]) => h(`button.btn${plan.kind === id ? '.on' : ''}`, { id: `kind-${id}`, role: 'tab', 'aria-selected': String(plan.kind === id), disabled: locked, onclick: () => room.play(id) }, name))),
      island ? h('p.fine', { id: 'outline' }, outline()) : null,
      island && teamSize(plan.mode) === 1 ? h('div.people.alone', h('section.squad', { 'data-side': 0 }, h('h2', 'Everyone for themselves'), Object.keys(plan.sides).map((s) => person(+s, 0, true)))) : island ? h('div.people', squad(0), h('i', 'VS'), squad(1)) : h('div.people', side(0), h('i', 'VS'), side(1)),
      room.host ? h('div.presets', h('button.btn', { id: 'split', disabled: locked || (island && teamSize(plan.mode) === 1), title: 'Even teams. Bots fill the gaps', onclick: () => room.split() }, island ? 'Squad against squad' : 'Split into teams'), h('button.btn', { id: 'together', disabled: locked || (island && teamSize(plan.mode) === 1), title: 'Everyone on one team, against bots', onclick: () => room.together() }, island ? 'All in one squad' : 'All of us against bots'),
        h('button.btn', { id: 'find-team', disabled: !room.finding && !room.canFind, title: island ? 'Your room is one squad, theirs the other. Bots fill the rest' : 'Needs exactly two of you in the room', onclick: () => room.find(!room.finding) }, room.finding ? 'Stop looking' : island ? 'Find another squad' : 'Find another team, 2 v 2')) : null,
      island ? h('div.terms.four', select('Mode', plan.mode, ISLAND_MODES.map((m) => [m, royale.modes[m].name]), (mode) => room.setPlan({ mode })), select('Building', plan.noBuild ? 1 : 0, [[0, 'On'], [1, 'Off']], (v) => room.setPlan({ noBuild: v === '1' })), select('Players on the island', plan.players, ISLAND_SIZES.map((n) => [n, String(n)]), (n) => room.setPlan({ players: +n })), select('Bots', plan.skill, Object.entries(BOT_SKILLS), (skill) => room.setPlan({ skill }))) :
      h('div.terms', select('Weapon for everyone', plan.gun, GUNS.map((g) => [g, gunName(g)]), (gun) => room.setPlan({ gun })), select('First to', plan.rounds, ROUNDS.map((n) => [n, `${n} round${n > 1 ? 's' : ''}`]), (n) => room.setPlan({ rounds: +n }))),
      room.finding ? h('p.fine', `It starts by itself when another ${island ? 'squad' : 'pair'} is looking too. That can take long while few people play.`) : room.canFind && island ? h('p.fine', 'Finding another squad always plays Squads with 100 players. They see no names and cannot read what you type.') : room.canFind ? h('p.fine', `Finding a team plays ${gunName(FOUND.gun).toLowerCase()}, first to ${FOUND.rounds}. The other team sees no names and cannot read what you type.`) : null),
      h('p.state', { id: 'room-state', role: 'status', hidden: !state }, state),
      room.host ? h('button.playbtn', { id: 'start-room', 'data-first': true, disabled: !!problem || room.paired || plan.busy, onclick: () => room.start() }, island ? `Start ${royale.modes[plan.mode].name}` : `Start ${sizeOf(plan)}`) : null),
    chatBox(room));
  };

  const outside = () => {
    const busy = room.status !== 'none', field = h('input', { id: 'room-input', type: 'text', maxlength: LENGTH, value: typed, 'data-keep': 'room-input', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'ABCDE', 'aria-label': 'Room code from your friend', disabled: busy });
    const join = h('button.btn.yellow', { id: 'join-room', type: 'submit', disabled: busy || typed.length !== LENGTH }, 'Join');
    field.addEventListener('input', () => { typed = field.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); field.value = typed; join.disabled = typed.length !== LENGTH; });
    return h('div.ways',
      h('section.sheet', h('h1', 'Make a room'), h('p', 'You get a code for up to three friends. The fastest computer should make the room.'), h('button.btn.yellow', { id: 'make-room', 'data-first': true, disabled: busy, onclick: () => room.make() }, 'Make a room')),
      h('section.sheet', h('h1', 'Join a room'), h('p', 'Type the code your friend sent you.'), h('form', { onsubmit: (e) => { e.preventDefault(); if (typed.length === LENGTH) { const code = typed; typed = ''; room.join(code); } } }, field, join)),
      busy ? h('p.state', { id: 'room-state', role: 'status' }, room.status === 'waking' ? 'Waking up the room server. This can take a minute' : 'Connecting', h('button.btn', { id: 'stop-room', onclick: () => room.leave() }, 'Cancel')) : room.note ? h('p.state.bad', { id: 'room-state', role: 'alert' }, room.note) : null);
  };

  return h('div.page.friendspage', { 'aria-label': 'Play with friends' },
    h('header', h('h1', 'Play with friends'), h('button.switch', { id: 'low-detail', role: 'switch', 'aria-checked': String(settings.lowDetail), onclick: () => { settings.lowDetail = !settings.lowDetail; if (settings.lowDetail) settings.highDetail = false; saveSettings(); ui.changed(); ui.refresh(); } }, h('b', 'Low detail, for Chromebooks'), h('i')), h('button.btn', { onclick: () => ui.go('play') }, 'Back')),
    room.open ? inside() : outside(),
    room.open ? null : h('p.fine', 'Battle royale as one squad or squad against squad, with bots on the rest of the island, or duels in the harbor. They do not change your rank. Only share codes with people you know: friends see your player name, and your computers may connect directly.'));
}
friendsPage.place = 'hide';
