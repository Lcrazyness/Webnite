// Playing a friend: make a room and share its code, or type the code of theirs.
import { gunName, GUNS, ROUNDS } from '../../../shared/rules/customDuel.js';
import { kitOf } from '../../../shared/rules/profile.js';
import { saveSettings, settings } from '../../core/settings.js';
import { store } from '../../core/store.js';
import { portrait } from '../../render/thumbs.js';
import { toast } from '../dialog.js';
import { h, icon } from '../dom.js';

const LENGTH = 5;
let typed = '';

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Code copied'); } catch { toast('Copying is blocked here. Read the code out instead'); }
}

export function friendsPage(ui) {
  const { room } = ui, { mate } = room;
  const select = (label, value, options, onchange) => h('label', h('small', label), h('select', { 'aria-label': label, disabled: !room.host, onchange: (e) => onchange(e.target.value) }, options.map(([v, name]) => h('option', { value: v, selected: String(v) === String(value) }, name))));
  const person = (name, worn, note) => h('div.person', h('img', { src: portrait(kitOf(worn).who, kitOf(worn).style), alt: '' }), h('b', name), h('small', note));

  const inside = () => {
    const state = room.down ? 'Your connection dropped. Trying again' : !mate ? 'Waiting for your friend to type the code' : room.away ? `${mate.name} lost connection. Waiting for them` : room.host ? 'Ready when you are' : `Waiting for ${mate.name} to start`;
    return h('section.sheet.room', h('header', h('h1', 'Your room'), h('button.btn', { id: 'leave-room', onclick: () => room.leave() }, 'Leave room')),
      h('div.codeline', h('div', h('small', 'Room code'), h('b', { id: 'room-code', 'aria-label': room.code.split('').join(' ') }, room.code)), h('button.btn', { 'data-action': 'copy', onclick: () => copy(room.code) }, 'Copy code')),
      mate ? null : h('p', 'Your friend opens this same website, goes to Friends, and types this code.'),
      h('div.people', person(store.profile.name, store.profile.equipped, room.host ? 'You, host' : 'You'), h('i', 'VS'), mate ? person(mate.name, mate.worn, room.away ? 'Lost connection' : room.wanted ? 'Wants to play' : room.host ? 'In the room' : 'Host') : h('div.person.empty', icon('person'), h('b', 'Empty'), h('small', 'Waiting'))),
      h('div.terms', select('Weapon for both', room.plan.gun, GUNS.map((g) => [g, gunName(g)]), (gun) => room.setPlan({ gun })), select('Rounds to win', room.plan.rounds, ROUNDS.map((n) => [n, n]), (n) => room.setPlan({ rounds: +n }))),
      h('p.state', { id: 'room-state', role: 'status' }, state),
      room.host ? h('button.playbtn', { id: 'start-room', 'data-first': true, disabled: !room.ready || room.away || room.down, onclick: () => room.start() }, 'Start') : null);
  };

  const outside = () => {
    const busy = room.status !== 'none', field = h('input', { id: 'room-input', type: 'text', maxlength: LENGTH, value: typed, 'data-keep': 'room-input', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'ABCDE', 'aria-label': 'Room code from your friend', disabled: busy });
    const join = h('button.btn.yellow', { id: 'join-room', type: 'submit', disabled: busy || typed.length !== LENGTH }, 'Join');
    field.addEventListener('input', () => { typed = field.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); field.value = typed; join.disabled = typed.length !== LENGTH; });
    return h('div.ways',
      h('section.sheet', h('h1', 'Make a room'), h('p', 'You get a code to send to your friend. The faster computer should make the room.'), h('button.btn.yellow', { id: 'make-room', 'data-first': true, disabled: busy, onclick: () => room.make() }, 'Make a room')),
      h('section.sheet', h('h1', 'Join a room'), h('p', 'Type the code your friend sent you.'), h('form', { onsubmit: (e) => { e.preventDefault(); if (typed.length === LENGTH) { const code = typed; typed = ''; room.join(code); } } }, field, join)),
      busy ? h('p.state', { id: 'room-state', role: 'status' }, room.status === 'waking' ? 'Waking up the room server. This can take a minute' : 'Connecting', h('button.btn', { id: 'stop-room', onclick: () => room.leave() }, 'Cancel')) : room.note ? h('p.state.bad', { id: 'room-state', role: 'alert' }, room.note) : null);
  };

  return h('div.page.friendspage', { 'aria-label': 'Play with a friend' },
    h('header', h('h1', 'Play with a friend'), h('button.btn', { onclick: () => ui.go('play') }, 'Back')),
    room.open ? inside() : outside(),
    h('footer', h('button.switch', { id: 'low-detail', role: 'switch', 'aria-checked': String(settings.lowDetail), onclick: () => { settings.lowDetail = !settings.lowDetail; if (settings.lowDetail) settings.highDetail = false; saveSettings(); ui.changed(); ui.refresh(); } }, h('b', 'Low detail, for Chromebooks'), h('i')),
      h('p.fine', 'One against one, in the harbor. Online duels do not change your rank. Only play with people you know: your friend sees your player name, and the two computers may connect directly.')));
}
friendsPage.place = 'hide';
