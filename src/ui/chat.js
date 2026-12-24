// Chat: what people said, a line to type in, ready-made phrases and your emotes. One in the room, one over the match.
import { itemOf } from '../../shared/rules/profile.js';
import { settings } from '../core/settings.js';
import { store } from '../core/store.js';
import { LONGEST, PHRASES } from '../net/chat.js';
import { h, icon } from './dom.js';

const line = (l) => h(`p${l.note ? '.note' : l.mine ? '.mine' : ''}`, l.note ? l.text : [h('b', l.name), l.emote ? h('i', `does ${itemOf(l.emote).name}`) : h('span', l.text)]);

/** The part you say things with. `sent` hears after each one. */
function sayings(room, sent) {
  const field = h('input', { type: 'text', maxlength: LONGEST, 'data-keep': 'chat', autocomplete: 'off', placeholder: room.mates.length ? 'Message your friends' : 'Nobody here to type to yet', 'aria-label': 'Message', disabled: !room.mates.length });
  const say = (d, typed = false) => { if (!room.say(d)) { field.placeholder = 'Slow down a little'; if (typed) field.value = ''; return; } if (typed) field.value = ''; sent?.(d); };
  return { field, el: h('div.sayings', h('form', { onsubmit: (e) => { e.preventDefault(); if (field.value.trim()) say({ text: field.value }, true); else sent?.({}); } }, field, h('button.btn', { type: 'submit' }, 'Send')),
    h('div.quick', PHRASES.map((p, phrase) => h('button.btn', { onclick: () => say({ phrase }) }, p))),
    h('div.quick.moves', store.profile.equipped.emotes.map((id) => itemOf(id)).filter(Boolean).map((item) => h('button.btn', { 'data-emote': item.id, onclick: () => say({ emote: item.id }) }, icon('smile'), item.name)))) };
}

let typed = '';
/** The chat box on the friends page. */
export function chatBox(room) {
  const log = h('div.log', { role: 'log', 'aria-label': 'Chat' }, room.chat.map(line)), { field, el } = sayings(room);
  field.value = typed; field.addEventListener('input', () => { typed = field.value; });
  el.querySelector('form').addEventListener('submit', () => { typed = ''; });
  const down = () => { log.scrollTop = log.scrollHeight; };
  requestAnimationFrame(down);
  const stop = room.onChat((l) => { if (!log.isConnected) return stop(); log.append(line(l)); down(); });
  return h('section.sheet.chat', h('header', h('h1', 'Chat')), log, el);
}

/** Lines over a running match, and a panel that frees the mouse. */
export class MatchChat {
  constructor(room, { opened, emote }) {
    Object.assign(this, { room, opened, emote, on: false });
    this.log = h('div.log', { role: 'log', 'aria-label': 'Chat' }); this.panel = h('div.talk', { hidden: true });
    this.root = h('div#matchchat', { hidden: true }, this.log, this.panel);
    document.body.append(this.root);
    // Keys typed here must not move the player or leave the match.
    this.root.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); this.open(false); } });
    room.onChat((l) => { if (this.root.hidden) return; if (l.emote && l.mine) this.emote(l.emote); if (!settings.chat) return; const p = line(l); this.log.append(p); while (this.log.children.length > 6) this.log.firstChild.remove(); setTimeout(() => p.remove(), 9000); });
  }
  show(on) { this.root.hidden = !on; if (!on) { this.log.replaceChildren(); this.open(false); } }
  open(on, typing = true) {
    if (this.on === on) return;
    this.on = on; this.panel.hidden = !on; this.panel.replaceChildren();
    if (on) { const { field, el } = sayings(this.room, () => this.open(false)); this.panel.append(el, h('button.btn', { onclick: () => this.open(false) }, 'Close')); if (typing) field.focus(); }
    this.opened(on);
  }
}
