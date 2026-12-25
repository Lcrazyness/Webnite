// Your party: up to four friends, who is ready, what they say, and what they play. The leader picks a battle royale mode and the
// whole party joins its queue, or sets up a duel. Playing alone online is a party of one.
import royale from '../../config/royale.json' with { type: 'json' };
import online from '../../config/online.json' with { type: 'json' };
import pack from '../../package.json' with { type: 'json' };
import { itemOf } from '../../shared/rules/profile.js';
import { device } from '../core/device.js';
import { settings } from '../core/settings.js';
import { store } from '../core/store.js';
import { cleanSaying, KEEP, Pace, PHRASES, plain, LONGEST } from './chat.js';
import { Link, STRANGERS } from './link.js';
import { cleanPlan, cleanRoster, crew, FOUND, freshPlan, rosterOf, seatIn, seatOut } from './plan.js';

const VERSION = `${pack.version}/${online.protocol}`, WORN = ['outfit', 'back', 'pick', 'glider', 'contrail', 'wrap'];
export const WHY = {
  unreachable: 'The online server did not answer. Check the internet connection, or whether this network blocks onrender.com.',
  oldserver: 'The online server is still the old version. Whoever runs it needs to press Manual Deploy on Render.',
  dropped: 'The connection was lost for too long, so you left the party.',
  missing: 'No party has that code. Check it with your friend; codes stop working when everyone has left.',
  full: 'That party already has four players.', playing: 'That party is playing another team right now. Try again after their match.',
  version: 'You and your friend have different versions of the game. Both reload the page, then try again.',
  slow: 'Too many wrong codes. Wait a minute, then try again.', busy: 'The online server is full right now. Try again in a few minutes.',
  left: 'The party closed.', idle: 'The party closed because nothing happened in it for a while.',
};

/** Names and outfits come from another computer: keep only what this game knows. */
export function cleanPerson(d) {
  const worn = {};
  for (const t of WORN) { const id = d?.worn?.[t]; worn[t] = typeof id === 'string' && itemOf(id)?.type === t ? id : null; }
  if (!worn.outfit) worn.outfit = store.profile.owned.find((id) => itemOf(id)?.type === 'outfit');
  return { name: plain(d?.name, 16) || 'Friend', worn };
}
const looks = () => Object.fromEntries(WORN.map((t) => [t, store.profile.equipped[t] ?? null]));

/** Who should run a match: the server picks the highest. */
const power = () => (device.touch ? 0 : 6) + Math.min(navigator.hardwareConcurrency || 2, 12) + Math.min(navigator.deviceMemory || 4, 8) / 2 - (settings.lowDetail ? 4 : 0);

export class Room {
  /** @param {{start: (match: object) => void, stopped: (why: string) => void, alone: (o: {mode: string, noBuild: boolean}, note?: string) => void}} app `alone` starts the same mode with bots only. */
  constructor(app) {
    this.app = app;
    this.listeners = new Set(); this.ears = new Set();
    /** The match on screen listens here: {event(k, d, seat), shout(k, d, seat), state(list, seat), gone(seat), trouble(on)}. */
    this.match = null;
    this.#clear();
  }

  #clear() { Object.assign(this, { link: null, status: 'none', people: new Map(), down: false, matches: 0, want: false, wanted: new Set(), finding: false, plan: freshPlan(), chat: [], paces: new Map(), voters: [], doing: 'lobby', pick: null, seek: null, queue: null, island: null }); clearTimeout(this.hurry); }
  on(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
  /** Told about each new line of chat. */
  onChat(f) { this.ears.add(f); return () => this.ears.delete(f); }
  #changed() { for (const f of this.listeners) f(this); }

  get open() { return this.status === 'open'; }
  get host() { return !!this.link && this.link.seat === this.link.lead; }
  get lead() { return this.link?.lead ?? 0; }
  get seat() { return this.link?.seat ?? 0; }
  get code() { return this.link?.code ?? ''; }
  get paired() { return !!this.link?.pair; }
  /** Whose computer runs the match, as a seat seen from here. */
  get judge() { return this.island ? this.link?.judge : this.paired && !this.link.pair.first ? STRANGERS + this.link.pair.lead : this.lead; }
  get judging() { return this.judge === this.seat; }
  /** Friends in this room besides you, by seat. */
  get mates() { return [...this.people.entries()].filter(([s]) => s < STRANGERS).sort(([a], [b]) => a - b); }
  away(seat) { return seat !== this.seat && !this.link?.lines.get(seat)?.here; }
  person(seat) { return seat === this.seat ? { name: store.profile.name, worn: store.profile.equipped } : this.people.get(seat) ?? cleanPerson({}); }
  /** Why the host cannot start, or nothing. */
  get problem() {
    if (this.down) return 'Your connection dropped. Trying again';
    if (this.finding) return 'Looking for another team';
    if (this.paired) return 'Your friend is still in the match';
    for (const [seat, p] of this.mates) if (this.away(seat)) return `${p.name} lost connection. Waiting for them`;
    for (const [, p] of this.mates) if (p.doing === 'playing') return `${p.name} is in a match`;
    return crew(this.plan, 0) && crew(this.plan, 1) ? '' : 'Each side needs someone. Move a player or add a bot';
  }
  /** Two pairs can meet for a duel. */
  get canFind() { return this.host && this.mates.length === 1 && !this.paired && this.mates.every(([s]) => !this.away(s)) && !this.down && !this.plan.busy; }

  make() { this.#start({ make: true }); }
  join(code) { this.#start({ code: code.toUpperCase() }); }
  #start(o) { this.leave(); this.note = ''; this.status = 'opening'; this.link = new Link({ ...o, version: VERSION, tell: (what, d) => this.#hear(what, d) }); this.#changed(); }

  leave() { const { link } = this; if (!link) return; link.close(); this.#over(''); }
  #over(note) { const { match, seek, mates } = this; this.#clear(); this.note = note; if (match) this.app.stopped(note); else if (seek && note && !mates.length) this.app.alone(seek, note); this.#changed(); }

  /** Strangers get to see your outfit, but not your name. */
  #hello(seat) { this.link.send('hi', { name: seat < STRANGERS ? store.profile.name : null, worn: looks() }, seat); if (seat >= STRANGERS) return; this.link.send('doing', this.doing, seat); if (this.host) { this.link.send('plan', this.plan, seat); this.link.send('pick', this.pick, seat); } }

  #hear(what, d) {
    if (what === 'state') { this.match?.state(d.list, d.seat); return; }
    if (what === 'shout') { if (d.k === 'emote') this.#heard(d.seat, d.d); this.match?.shout(d.k, d.d, d.seat); return; }
    if (what === 'event') this.#event(d.k, d.d, d.seat);
    else if (what === 'waking') this.status = 'waking';
    else if (what === 'room') { this.status = 'open'; this.link.ask({ t: 'power', n: power() }); if (this.seek) this.#seek(); for (const s of this.link.lines.keys()) this.#hello(s); } else if (what === 'joined') this.#hello(d.seat);
    else if (what === 'left') this.#left(d.seat);
    else if (what === 'down' || what === 'up') { this.down = what === 'down'; this.match?.trouble(this.down); if (what === 'up' && this.seek && this.host) this.#seek(); }
    else if (what === 'queue') { this.queue = d.n ? { ...d, until: performance.now() + d.left } : null; if (!d.n && !this.down) this.seek = null; }
    else if (what === 'alone') { this.queue = this.seek = null; this.app.alone(d); }
    else if (what === 'match') this.#found(d); else if (what === 'judge') this.match?.lead?.(); else if (what === 'gone') { this.island?.left.add(d.seat); this.match?.gone(d.seat); }
    else if (what === 'dropped') { if (this.island) this.app.stopped('The connection was lost for too long.'); } else if (what === 'finding') this.finding = d.on;
    else if (what === 'matched') { this.finding = false; this.want = false; this.wanted.clear(); for (const s of this.link.lines.keys()) if (s >= STRANGERS) this.#hello(s); } else if (what === 'parted') { for (const s of [...this.people.keys()]) if (s >= STRANGERS) this.people.delete(s); if (this.match) this.app.stopped('The other team left.'); } else if (what === 'refused' || what === 'closed') { this.#over(WHY[d] ?? 'The room closed.'); return; }
    this.#changed();
  }

  #left(seat) {
    const p = this.people.get(seat);
    this.island?.left.add(seat); if (this.queue && seat < STRANGERS) this.search(null);
    this.people.delete(seat); this.wanted.delete(seat); this.paces.delete(seat);
    if (p && seat < STRANGERS) this.#note(`${p.name} left`);
    if (this.host && seat < STRANGERS) { this.plan = seatOut(this.plan, seat); this.#tellPlan(); }
    this.match?.gone(seat);
    if (this.island?.people) this.#land();
  }

  #event(k, d, seat) {
    const friend = seat < STRANGERS;
    if (k === 'hi') {
      const met = this.people.has(seat);
      this.people.set(seat, friend ? { ...cleanPerson(d), doing: this.people.get(seat)?.doing ?? 'lobby' } : { ...cleanPerson(d), name: `${this.island ? 'Player' : 'Rival'} ${seat - STRANGERS + 1}` });
      if (friend && !met) {
        if (this.seat < seat) this.link.lines.get(seat)?.reach();
        if (this.host) { this.plan = seatIn(this.plan, seat); this.#tellPlan(); }
        this.#note(`${this.people.get(seat).name} is here`);
      }
      if (this.island?.people) this.#land(); else if (!friend && this.paired && this.judging && [...this.link.lines.keys()].every((s) => this.people.has(s))) this.#startFound();
    } else if (k === 'plan') { if (seat === this.lead && !this.host) this.plan = cleanPlan(d); } else if (k === 'pick') { if (seat === this.lead && !this.host) this.pick = d && Object.hasOwn(royale.modes, d.mode) ? { mode: d.mode, noBuild: !!d.noBuild } : null; } else if (k === 'doing') { const p = this.people.get(seat); if (p && friend && ['lobby', 'ready', 'playing'].includes(d)) { p.doing = d; if (d !== 'ready' && this.queue && this.host) this.search(null); } } else if (k === 'side') { if (this.host && friend) this.move(seat, d === 1 ? 1 : 0); } else if (k === 'start') {
      const plan = cleanPlan(d), far = seat >= STRANGERS, roster = seat === this.judge ? cleanRoster(d?.roster, far) : null;
      if (roster && Number.isInteger(d.id) && roster.some((r) => r.seat === this.seat)) this.#begin({ ...plan, id: d.id, roster });
    } else if (k === 'again') { if (d) this.wanted.add(seat); else this.wanted.delete(seat); this.#vote(); } else if (k === 'say') this.#heard(seat, d);
    else if (k === 'quit') { if (!this.match) return; if (seat === this.judge) this.app.stopped(`${this.person(seat).name} left the match.`); else this.match.gone(seat); } else if (k === 'stop') { if (this.match && seat === this.judge) this.app.stopped(plain(d, 80)); } else this.match?.event(k, d, seat);
  }

  /* ---- The plan. Only the host changes it. ---- */
  #tellPlan() { for (const [seat] of this.mates) this.link.send('plan', this.plan, seat); }
  setPlan(part) { if (!this.host) return; this.plan = cleanPlan({ ...this.plan, ...part }); this.#tellPlan(); this.#changed(); }
  move(seat, side) {
    if (!this.host) { if (seat === this.seat) this.link.send('side', side, 0); return; }
    if (this.plan.sides[seat] !== undefined) this.setPlan({ sides: { ...this.plan.sides, [seat]: side } });
  }
  /** Friends together against as many bots, or split into even teams. */
  together() { const seats = Object.keys(this.plan.sides); this.setPlan({ sides: Object.fromEntries(seats.map((s) => [s, 0])), bots: seats.map(() => ({ side: 1, skill: this.plan.bots[0]?.skill })) }); }
  split() { const seats = Object.keys(this.plan.sides), odd = seats.length % 2; this.setPlan({ sides: Object.fromEntries(seats.map((s, i) => [s, i % 2])), bots: odd ? [{ side: 1, skill: this.plan.bots[0]?.skill }] : [] }); }

  /** Only the host's word starts a match. */
  start() { if (this.host && !this.paired && !this.problem) this.#launch({ ...this.plan, roster: rosterOf(this.plan) }); }
  #startFound() { this.#launch({ ...FOUND, roster: [...this.link.lines.keys(), this.seat].sort((a, b) => a - b).map((seat) => ({ seat, side: seat < STRANGERS ? 0 : 1 })) }); }
  #launch(m) { const match = { ...m, id: this.matches + 1 }; this.link.send('start', match); this.#begin(match); }
  #begin(m) {
    Object.assign(this, { matches: m.id, want: false }); this.wanted.clear();
    this.voters = m.roster.filter((r) => r.seat >= 0 && r.seat < STRANGERS && r.seat !== this.seat).map((r) => r.seat);
    if (this.host) { this.plan = { ...this.plan, busy: true }; this.#tellPlan(); }
    const fighters = m.roster.map((r) => (r.seat < 0 ? { ...r, bot: true } : { ...r, ...this.person(r.seat), mine: r.seat === this.seat }));
    this.app.start({ kind: 'duel', gun: m.gun, rounds: m.rounds, seconds: m.seconds, id: m.id, found: this.paired, fighters });
    this.#changed();
  }
  /** The match ended or was left. */
  finished() {
    this.match = null;
    if (this.island) { this.island = null; clearTimeout(this.hurry); this.link?.quit(); for (const s of [...this.people.keys()]) if (s >= STRANGERS) this.people.delete(s); this.#changed(); return; }
    if (this.paired && this.judging) this.link.ask({ t: 'part' });
    if (this.host) { this.plan = { ...this.plan, busy: false }; this.#tellPlan(); }
  }

  /** Ask for another match. It starts once everyone who played has. */
  again(on = true) { if (!this.open) return; this.want = on; for (const [seat] of this.mates) this.link.send('again', on, seat); this.#vote(); this.#changed(); }
  get votes() { const all = this.voters.filter((s) => this.people.has(s)); return { all: all.length + 1, yes: all.filter((s) => this.wanted.has(s)).length + (this.want ? 1 : 0) }; }
  #vote() { const { all, yes } = this.votes; if (this.host && yes === all) this.start(); }

  find(on) { if (this.host && (!on || this.canFind)) this.link.ask({ t: 'find', on, kind: 'duel' }); }

  /* ---- Battle royale ---- */

  /** In the lobby, ready to play, or in a match. The others see it. */
  setDoing(doing) { if (this.doing === doing) return; this.doing = doing; if (this.open) for (const [seat] of this.mates) this.link.send('doing', doing, seat); this.#changed(); }
  /** What the leader has chosen, so everyone sees it. */
  setPick(pick) { if (this.host && JSON.stringify(pick) !== JSON.stringify(this.pick)) { this.pick = pick; for (const [seat] of this.mates) this.link.send('pick', pick, seat); } }
  /** Why this party cannot join that queue, or nothing. */
  queueProblem(mode) {
    const { mates } = this, { team, name } = royale.modes[mode] ?? {};
    if (!mates.length) return '';
    if (this.down) return 'Your connection dropped. Trying again';
    if (mode === 'ranked') return 'Ranked is for one player. Pick another mode';
    if (team > 1 && mates.length + 1 > team) return `Your party is too big for ${name}`;
    for (const [seat, p] of mates) { if (this.away(seat)) return `${p.name} lost connection`; if (p.doing === 'playing') return `${p.name} is still in a match`; if (p.doing !== 'ready') return `Waiting for ${p.name} to ready up`; }
    return '';
  }
  get searching() { return !!(this.seek || this.queue || this.island?.people); }
  /** Join the queue of a mode with the whole party, or leave it with null. */
  search(o) {
    if (this.island) return;
    if (o) { if (this.status === 'none') this.make(); this.seek = o; if (this.open && this.host) this.#seek(); } else if (!this.open && !this.mates.length) return this.leave(); else if (this.host) { this.seek = null; this.queue = null; this.link.ask({ t: 'find', on: false, kind: 'royale' }); } else this.setDoing('lobby');
    this.#changed();
  }
  #seek() { this.link.ask({ t: 'find', on: true, kind: 'royale', ...this.seek }); }

  /** The server put a match together. Learn what the others look like, then go. */
  #found(m) {
    this.queue = this.seek = null; this.finding = false;
    this.island = { ...m, left: new Set() };
    for (const { seat } of m.people) if (seat >= STRANGERS) this.#hello(seat);
    this.hurry = setTimeout(() => this.#land(true), 5000);
    this.#land();
  }
  #land(now = false) {
    const { island } = this, { people, mode, noBuild, seed, id } = island;
    if (!people || (!now && people.some(({ seat }) => seat !== this.seat && !this.people.has(seat) && !island.left.has(seat)))) return;
    clearTimeout(this.hurry); island.people = null;
    this.matches = id;
    const fighters = people.map(({ seat, place }) => ({ seat, place, mine: seat === this.seat, ...(this.people.has(seat) || seat === this.seat ? this.person(seat) : cleanPerson({ name: `Player ${seat - STRANGERS + 1}` })) })), mine = fighters.find((f) => f.mine), team = (f) => Math.floor(f.place / royale.modes[mode].team);
    island.squad = new Set(fighters.filter((f) => team(f) === team(mine)).map((f) => f.seat));
    this.app.start({ kind: 'royale', mode, noBuild, seed, id, skill: 'normal', fighters });
  }
  /** Whose words show up in your chat: your party, and in a battle royale also your squad. */
  #near(seat) { return seat < STRANGERS || (this.island ? !!this.island.squad?.has(seat) : true); }

  /** Changed clothes or name in the lobby: tell the friends. */
  refresh() { if (this.open) for (const [seat] of this.mates) this.link.send('hi', { name: store.profile.name, worn: looks() }, seat); }

  /* ---- Chat ---- */
  #note(text) { this.#line({ note: true, text }); }
  #line(line) { this.chat = [...this.chat, { at: Date.now(), ...line }].slice(-KEEP); for (const f of this.ears) f(this.chat.at(-1)); }
  #pace(seat) { let p = this.paces.get(seat); if (!p) this.paces.set(seat, p = new Pace()); return p.ok(); }
  #heard(seat, d) { const said = cleanSaying(d, seat >= STRANGERS); if (said && this.#near(seat) && this.#pace(seat)) this.#line({ seat, name: this.person(seat).name, ...said }); }

  /**
   * Say something. Typed text reaches friends only.
   * @param {{text?: string, phrase?: number, emote?: string}} d @returns {boolean} false when that was too much at once
   */
  say(d) {
    const said = cleanSaying(d, false);
    if (!this.open || !said) return true;
    if (!this.#pace(this.seat)) return false;
    if (d.emote) this.link.shout('emote', { emote: d.emote }); else if (PHRASES[d.phrase]) { for (const seat of this.link.lines.keys()) if (this.#near(seat)) this.link.send('say', { phrase: d.phrase }, seat); } else for (const [seat] of this.mates) this.link.send('say', { text: said.text.slice(0, LONGEST) }, seat);
    this.#line({ seat: this.seat, name: store.profile.name, mine: true, ...said });
    return true;
  }
}
