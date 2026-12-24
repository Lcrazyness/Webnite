// A room for two friends: who is in it, what they agreed to play, and when a match starts. The one who made the room decides.
import online from '../../config/online.json' with { type: 'json' };
import pack from '../../package.json' with { type: 'json' };
import { GUNS, ROUNDS } from '../../shared/rules/customDuel.js';
import { itemOf } from '../../shared/rules/profile.js';
import { store } from '../core/store.js';
import { Link } from './link.js';

const VERSION = `${pack.version}/${online.protocol}`, WORN = ['outfit', 'back', 'pick', 'glider', 'contrail', 'wrap'];
export const WHY = {
  unreachable: 'The room server did not answer. Check the internet connection, or whether this network blocks onrender.com.',
  dropped: 'The connection was lost for too long, so the room closed.',
  missing: 'No room has that code. Check it with your friend; codes stop working when the room closes.',
  full: 'That room already has two players.', version: 'You and your friend have different versions of the game. Both reload the page, then try again.',
  slow: 'Too many wrong codes. Wait a minute, then try again.', busy: 'The room server is full right now. Try again in a few minutes.',
  left: 'Your friend closed the room.', idle: 'The room closed because nothing happened in it for a while.',
};

/** Names and outfits come from another computer: keep only what this game knows. */
export function cleanPerson(d) {
  const worn = {};
  for (const t of WORN) { const id = d?.worn?.[t]; worn[t] = typeof id === 'string' && itemOf(id)?.type === t ? id : null; }
  if (!worn.outfit) worn.outfit = store.profile.owned.find((id) => itemOf(id)?.type === 'outfit');
  // eslint-disable-next-line no-control-regex
  const name = String(d?.name ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim().slice(0, 16);
  return { name: name || 'Friend', worn };
}
export const cleanPlan = (d) => ({ gun: GUNS.includes(d?.gun) ? d.gun : 'rivet', rounds: ROUNDS.includes(d?.rounds) ? d.rounds : 2, seconds: 90 });

export class Room {
  /** @param {{start: (plan: object, id: number) => void, stopped: (why: string) => void}} app */
  constructor(app) {
    this.app = app;
    this.listeners = new Set();
    /** The match on screen listens here: {event(k, d), state(list), trouble(on)}. */
    this.match = null;
    this.#clear();
  }

  #clear() { Object.assign(this, { link: null, status: 'none', mate: null, away: false, down: false, matches: 0, want: false, wanted: false, plan: { gun: 'rivet', rounds: 2, seconds: 90 } }); }
  on(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
  #changed() { for (const f of this.listeners) f(this); }

  get open() { return this.status === 'open'; }
  get host() { return this.link?.seat === 0; }
  get code() { return this.link?.code ?? ''; }
  get ready() { return this.open && !!this.mate; }

  make() { this.#start({ make: true }); }
  join(code) { this.#start({ code: code.toUpperCase() }); }
  #start(o) { this.leave(); this.note = ''; this.status = 'opening'; this.link = new Link({ ...o, version: VERSION, tell: (what, d) => this.#hear(what, d) }); this.#changed(); }

  leave() { const { link } = this; if (!link) return; link.close(); this.#over(''); }
  #over(note) { const { match } = this; this.#clear(); this.note = note; if (match) this.app.stopped(note); this.#changed(); }

  #hello() { this.link.send('hi', { name: store.profile.name, worn: Object.fromEntries(WORN.map((t) => [t, store.profile.equipped[t] ?? null])) }); if (this.host) this.link.send('plan', this.plan); }

  #hear(what, d) {
    if (what === 'state') { this.match?.state(d); return; }
    if (what === 'event') this.#event(d.k, d.d);
    else if (what === 'waking') this.status = 'waking';
    else if (what === 'room') { this.status = 'open'; if (this.link.seat === 1) this.#hello(); } else if (what === 'joined') { this.away = false; this.#hello(); } else if (what === 'left') { const name = this.mate?.name; this.mate = null; this.away = this.want = this.wanted = false; if (this.match) this.app.stopped(`${name ?? 'Your friend'} left.`); } else if (what === 'lost') this.away = true; else if (what === 'back') this.away = false; else if (what === 'down') this.down = true; else if (what === 'up') { this.down = false; this.away = !d.mate; } else if (what === 'refused' || what === 'closed') { this.#over(WHY[d] ?? 'The room closed.'); return; }
    if (['lost', 'back', 'down', 'up'].includes(what)) this.match?.trouble(this.away || this.down);
    this.#changed();
  }

  #event(k, d) {
    if (k === 'hi') { const met = !!this.mate; this.mate = cleanPerson(d); if (this.host && !met) this.link.reach(); } else if (k === 'plan' && !this.host) this.plan = cleanPlan(d);
    else if (k === 'start' && !this.host && Number.isInteger(d?.id)) { this.plan = cleanPlan(d); this.#begin(d.id); } else if (k === 'again') { this.wanted = !!d; if (this.wanted && this.want && this.host) this.start(); } else if (k === 'quit') { if (this.match) this.app.stopped(`${this.mate?.name ?? 'Your friend'} left the match.`); } else this.match?.event(k, d);
  }

  setPlan(part) { this.plan = cleanPlan({ ...this.plan, ...part }); if (this.mate) this.link.send('plan', this.plan); this.#changed(); }
  /** Only the host's word starts a match. */
  start() { if (!this.host || !this.ready) return; const id = this.matches + 1; this.link.send('start', { ...this.plan, id }); this.#begin(id); }
  #begin(id) { this.matches = id; this.want = this.wanted = false; this.app.start(this.plan, id); this.#changed(); }
  /** Ask for another match. It starts once both have. */
  again(on = true) { if (!this.ready) return; this.want = on; this.link.send('again', on); if (on && this.wanted && this.host) this.start(); else this.#changed(); }
  /** Changed clothes or name in the lobby: tell the friend. */
  refresh() { if (this.ready) this.link.send('hi', { name: store.profile.name, worn: Object.fromEntries(WORN.map((t) => [t, store.profile.equipped[t] ?? null])) }); }
}
