// A room for up to four friends: who is in it, what they agreed to play, what they say, and when a match starts. Whoever made
// the room decides. Two rooms of two can also find each other; then the one that waited longer runs the match.
import online from '../../config/online.json' with { type: 'json' };
import pack from '../../package.json' with { type: 'json' };
import { itemOf } from '../../shared/rules/profile.js';
import { store } from '../core/store.js';
import { cleanSaying, KEEP, Pace, PHRASES, plain, LONGEST } from './chat.js';
import { Link, STRANGERS } from './link.js';
import { cleanPlan, cleanRoster, cleanSquads, crew, FOUND, FOUND_ISLAND, freshPlan, islandProblem, rosterOf, seatIn, seatOut } from './plan.js';

const VERSION = `${pack.version}/${online.protocol}`, WORN = ['outfit', 'back', 'pick', 'glider', 'contrail', 'wrap'];
export const WHY = {
  unreachable: 'The room server did not answer. Check the internet connection, or whether this network blocks onrender.com.',
  oldserver: 'The room server is still the old version. Whoever runs it needs to press Manual Deploy on Render.',
  dropped: 'The connection was lost for too long, so you left the room.',
  missing: 'No room has that code. Check it with your friend; codes stop working when the room closes.',
  full: 'That room already has four players.', playing: 'That room is playing another team right now. Try again after their match.',
  version: 'You and your friend have different versions of the game. Both reload the page, then try again.',
  slow: 'Too many wrong codes. Wait a minute, then try again.', busy: 'The room server is full right now. Try again in a few minutes.',
  left: 'The player who made the room closed it.', idle: 'The room closed because nothing happened in it for a while.',
};

/** Names and outfits come from another computer: keep only what this game knows. */
export function cleanPerson(d) {
  const worn = {};
  for (const t of WORN) { const id = d?.worn?.[t]; worn[t] = typeof id === 'string' && itemOf(id)?.type === t ? id : null; }
  if (!worn.outfit) worn.outfit = store.profile.owned.find((id) => itemOf(id)?.type === 'outfit');
  return { name: plain(d?.name, 16) || 'Friend', worn };
}
const looks = () => Object.fromEntries(WORN.map((t) => [t, store.profile.equipped[t] ?? null]));

export class Room {
  /** @param {{start: (match: object) => void, stopped: (why: string) => void}} app */
  constructor(app) {
    this.app = app;
    this.listeners = new Set(); this.ears = new Set();
    /** The match on screen listens here: {event(k, d, seat), shout(k, d, seat), state(list, seat), gone(seat), trouble(on)}. */
    this.match = null;
    /** What the next room starts with: 'royale' or 'duel'. */
    this.wish = 'royale';
    this.#clear();
  }

  #clear() { Object.assign(this, { link: null, status: 'none', people: new Map(), down: false, matches: 0, want: false, wanted: new Set(), finding: false, plan: freshPlan(), chat: [], paces: new Map(), voters: [] }); }
  on(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
  /** Told about each new line of chat. */
  onChat(f) { this.ears.add(f); return () => this.ears.delete(f); }
  #changed() { for (const f of this.listeners) f(this); }

  get open() { return this.status === 'open'; }
  get host() { return this.link?.seat === 0; }
  get seat() { return this.link?.seat ?? 0; }
  get code() { return this.link?.code ?? ''; }
  get paired() { return !!this.link?.pair; }
  /** Whose computer runs the match, as a seat seen from here. */
  get judge() { return this.paired && !this.link.pair.first ? STRANGERS : 0; }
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
    if (this.plan.kind === 'royale') return islandProblem(this.plan);
    return crew(this.plan, 0) && crew(this.plan, 1) ? '' : 'Each side needs someone. Move a player or add a bot';
  }
  /** Two pairs meet for a duel; a squad of any size meets another on the island. */
  get canFind() { return this.host && (this.plan.kind === 'royale' || this.mates.length === 1) && !this.paired && this.mates.every(([s]) => !this.away(s)) && !this.down && !this.plan.busy; }

  make() { this.#start({ make: true }); this.plan = cleanPlan({ ...this.plan, kind: this.wish }); }
  join(code) { this.#start({ code: code.toUpperCase() }); }
  #start(o) { this.leave(); this.note = ''; this.status = 'opening'; this.link = new Link({ ...o, version: VERSION, tell: (what, d) => this.#hear(what, d) }); this.#changed(); }

  leave() { const { link } = this; if (!link) return; link.close(); this.#over(''); }
  #over(note) { const { match } = this; this.#clear(); this.note = note; if (match) this.app.stopped(note); this.#changed(); }

  /** Strangers get to see your outfit, but not your name. */
  #hello(seat) { this.link.send('hi', { name: seat < STRANGERS ? store.profile.name : null, worn: looks() }, seat); if (this.host && seat < STRANGERS) this.link.send('plan', this.plan, seat); }

  #hear(what, d) {
    if (what === 'state') { this.match?.state(d.list, d.seat); return; }
    if (what === 'shout') { if (d.k === 'emote') this.#heard(d.seat, d.d); this.match?.shout(d.k, d.d, d.seat); return; }
    if (what === 'event') this.#event(d.k, d.d, d.seat);
    else if (what === 'waking') this.status = 'waking';
    else if (what === 'room') { this.status = 'open'; for (const s of this.link.lines.keys()) this.#hello(s); } else if (what === 'joined') this.#hello(d.seat);
    else if (what === 'left') this.#left(d.seat);
    else if (what === 'down' || what === 'up') { this.down = what === 'down'; this.match?.trouble(this.down); } else if (what === 'finding') this.finding = d.on;
    else if (what === 'matched') { this.finding = false; this.want = false; this.wanted.clear(); for (const s of this.link.lines.keys()) if (s >= STRANGERS) this.#hello(s); } else if (what === 'parted') { for (const s of [...this.people.keys()]) if (s >= STRANGERS) this.people.delete(s); if (this.match) this.app.stopped('The other team left.'); } else if (what === 'refused' || what === 'closed') { this.#over(WHY[d] ?? 'The room closed.'); return; }
    this.#changed();
  }

  #left(seat) {
    const p = this.people.get(seat);
    this.people.delete(seat); this.wanted.delete(seat); this.paces.delete(seat);
    if (p && seat < STRANGERS) this.#note(`${p.name} left`);
    if (this.host && seat < STRANGERS) { this.plan = seatOut(this.plan, seat); this.#tellPlan(); }
    this.match?.gone(seat);
  }

  #event(k, d, seat) {
    const friend = seat < STRANGERS;
    if (k === 'hi') {
      const met = this.people.has(seat);
      this.people.set(seat, friend ? cleanPerson(d) : { ...cleanPerson(d), name: `Rival ${seat - STRANGERS + 1}` });
      if (friend && !met) {
        if (this.seat < seat) this.link.lines.get(seat)?.reach();
        if (this.host) { this.plan = seatIn(this.plan, seat); this.#tellPlan(); }
        this.#note(`${this.people.get(seat).name} is here`);
      }
      if (!friend && this.judging && [...this.link.lines.keys()].every((s) => this.people.has(s))) this.#startFound();
    } else if (k === 'plan') { if (seat === 0 && !this.host) this.plan = cleanPlan(d); } else if (k === 'side') { if (this.host && friend) this.move(seat, d === 1 ? 1 : 0); } else if (k === 'start') {
      const plan = cleanPlan(d), far = seat >= STRANGERS, roster = seat !== this.judge ? null : plan.kind === 'royale' ? cleanSquads(d?.roster, far, plan.mode) : cleanRoster(d?.roster, far);
      if (roster && Number.isInteger(d.id) && (plan.kind !== 'royale' || Number.isInteger(d.seed)) && roster.some((r) => r.seat === this.seat)) this.#begin({ ...plan, id: d.id, seed: d.seed, roster });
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
  /** Battle royale or duels. Friends start on one squad there, and against each other here. */
  play(kind) { if (kind === this.plan.kind) return; this.setPlan({ kind }); if (kind === 'royale') this.together(); else if (Object.keys(this.plan.sides).length > 1) this.split(); else this.setPlan({ bots: [] }); }
  /** Friends together against as many bots, or split into even teams. */
  together() { const seats = Object.keys(this.plan.sides); this.setPlan({ sides: Object.fromEntries(seats.map((s) => [s, 0])), ...(this.plan.kind === 'duel' ? { bots: seats.map(() => ({ side: 1, skill: this.plan.bots[0]?.skill })) } : {}) }); }
  split() { const seats = Object.keys(this.plan.sides), odd = seats.length % 2; this.setPlan({ sides: Object.fromEntries(seats.map((s, i) => [s, i % 2])), ...(this.plan.kind === 'duel' ? { bots: odd ? [{ side: 1, skill: this.plan.bots[0]?.skill }] : [] } : {}) }); }

  /** Only the host's word starts a match. */
  start() { if (this.host && !this.paired && !this.problem) this.#launch({ ...this.plan, roster: rosterOf(this.plan.kind === 'royale' ? { ...this.plan, bots: [] } : this.plan) }); }
  #startFound() { this.#launch({ ...(this.plan.kind === 'royale' ? FOUND_ISLAND : { ...FOUND, kind: 'duel' }), roster: [...this.link.lines.keys(), this.seat].sort((a, b) => a - b).map((seat) => ({ seat, side: seat < STRANGERS ? 0 : 1 })) }); }
  #launch(m) { const match = { ...m, id: this.matches + 1, seed: Math.floor(Math.random() * 1e6) + 1 }; this.link.send('start', match); this.#begin(match); }
  #begin(m) {
    Object.assign(this, { matches: m.id, want: false }); this.wanted.clear();
    this.voters = m.roster.filter((r) => r.seat >= 0 && r.seat < STRANGERS && r.seat !== this.seat).map((r) => r.seat);
    if (this.host) { this.plan = { ...this.plan, busy: true }; this.#tellPlan(); }
    const fighters = m.roster.map((r) => (r.seat < 0 ? { ...r, bot: true } : { ...r, ...this.person(r.seat), mine: r.seat === this.seat }));
    this.app.start({ kind: m.kind, mode: m.mode, noBuild: m.noBuild, players: m.players, skill: m.skill, seed: m.seed, gun: m.gun, rounds: m.rounds, seconds: m.seconds, id: m.id, found: this.paired, fighters });
    this.#changed();
  }
  /** The match ended or was left. */
  finished() {
    this.match = null;
    if (this.paired && this.judging) this.link.ask({ t: 'part' });
    if (this.host) { this.plan = { ...this.plan, busy: false }; this.#tellPlan(); }
  }

  /** Ask for another match. It starts once everyone who played has. */
  again(on = true) { if (!this.open) return; this.want = on; for (const [seat] of this.mates) this.link.send('again', on, seat); this.#vote(); this.#changed(); }
  get votes() { const all = this.voters.filter((s) => this.people.has(s)); return { all: all.length + 1, yes: all.filter((s) => this.wanted.has(s)).length + (this.want ? 1 : 0) }; }
  #vote() { const { all, yes } = this.votes; if (this.host && yes === all) this.start(); }

  find(on) { if (this.host && (!on || this.canFind)) this.link.ask({ t: 'find', on, kind: this.plan.kind }); }

  /** Changed clothes or name in the lobby: tell the friends. */
  refresh() { if (this.open) for (const [seat] of this.mates) this.link.send('hi', { name: store.profile.name, worn: looks() }, seat); }

  /* ---- Chat ---- */
  #note(text) { this.#line({ note: true, text }); }
  #line(line) { this.chat = [...this.chat, { at: Date.now(), ...line }].slice(-KEEP); for (const f of this.ears) f(this.chat.at(-1)); }
  #pace(seat) { let p = this.paces.get(seat); if (!p) this.paces.set(seat, p = new Pace()); return p.ok(); }
  #heard(seat, d) { const said = cleanSaying(d, seat >= STRANGERS); if (said && this.#pace(seat)) this.#line({ seat, name: this.person(seat).name, ...said }); }

  /**
   * Say something. Typed text reaches friends only.
   * @param {{text?: string, phrase?: number, emote?: string}} d @returns {boolean} false when that was too much at once
   */
  say(d) {
    const said = cleanSaying(d, false);
    if (!this.open || !said) return true;
    if (!this.#pace(this.seat)) return false;
    if (d.emote) this.link.shout('emote', { emote: d.emote }); else if (PHRASES[d.phrase]) this.link.send('say', { phrase: d.phrase }); else for (const [seat] of this.mates) this.link.send('say', { text: said.text.slice(0, LONGEST) }, seat);
    this.#line({ seat: this.seat, name: store.profile.name, mine: true, ...said });
    return true;
  }
}
