// The lines between players. Everything can go through the room server. Where two browsers can also reach each other directly,
// their many small position updates take that shorter way. Events always take the server, which keeps them in order.
import online from '../../config/online.json' with { type: 'json' };

const OPENING = 100000, REJOIN = online.rejoinMs; // Keep the client alive at least as long as the server keeps the seat and match host.
/** Seats from here on belong to people outside your party. */
export const STRANGERS = 4;

/** Where rooms are. While developing, the dev server runs them itself. */
export const address = () => import.meta.env?.VITE_ONLINE || (import.meta.env?.DEV ? `${location.origin.replace(/^http/, 'ws')}/online` : online.server);

/** One other player: what was sent and heard, in order, and the direct way to them if there is one. */
class Line {
  constructor(link, seat, uid, here) { Object.assign(this, { link, seat, uid, here, sent: 0, got: 0, waiting: [], seen: 0, owed: false, pc: null, channel: null, heardDirect: 0 }); }

  relay(text) { this.link.relay(`>${this.seat}${text}`); }
  straight(text) { if (this.channel?.readyState === 'open') try { this.channel.send(text); } catch { /* It just closed. */ } }
  get direct() { return this.channel?.readyState === 'open' && performance.now() - this.heardDirect < 1600; }
  send(k, d) { const m = { n: ++this.sent, k, d }; this.waiting.push(m); this.relay(`E${JSON.stringify(m)}`); }
  resend() { for (const m of this.waiting) this.relay(`E${JSON.stringify(m)}`); }

  hear(kind, m, direct) {
    const { tell } = this.link;
    if (direct) this.heardDirect = performance.now();
    if (kind === 'S') { if (Array.isArray(m) && Number.isFinite(m[0]) && m[0] > this.seen) { this.seen = m[0]; tell('state', { seat: this.seat, list: m.slice(1) }); } } else if (kind === 'V') { if (m) tell('shout', { seat: this.seat, k: m.k, d: m.d }); } else if (kind === 'E') {
      if (!m || !Number.isInteger(m.n)) return;
      this.owed = true;
      if (m.n !== this.got + 1) return; // Heard before, or one was lost and will be sent again.
      this.got = m.n;
      if (m.k === 'line') this.#line(m.d); else tell('event', { seat: this.seat, k: m.k, d: m.d });
    } else if (kind === 'A') { if (Number.isInteger(m)) this.waiting = this.waiting.filter((w) => w.n > m); } else if (kind === 'P') { const back = `Q${JSON.stringify(m)}`; if (direct) this.straight(back); else this.relay(back); } else if (kind === 'Q' && Number.isFinite(m) && direct === this.direct) { const ms = performance.now() - m; if (ms >= 0) this.ping = this.ping === undefined ? ms : this.ping + (ms - this.ping) * 0.3; }
  }

  /** Try for the shorter way. If it fails nobody notices. */
  async reach() { try { await this.#call(true); } catch { this.hangUp(); } }

  async #call(asking, offer = null) {
    const { Peer } = this.link;
    if (!Peer || this.seat >= STRANGERS) return; // Strangers never learn each other's address.
    this.hangUp();
    const pc = this.pc = new Peer({ iceServers: online.stun.length ? [{ urls: online.stun }] : [] });
    const channel = this.channel = pc.createDataChannel('state', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
    channel.onopen = () => { if (pc === this.pc) this.heardDirect = performance.now(); };
    channel.onmessage = ({ data }) => { if (pc === this.pc && typeof data === 'string' && data.length < 4000 && 'SPQ'.includes(data[0])) { let m; try { m = JSON.parse(data.slice(1)); } catch { return; } this.hear(data[0], m, true); } };
    if (offer) await pc.setRemoteDescription({ type: 'offer', sdp: offer });
    await pc.setLocalDescription(asking ? await pc.createOffer() : await pc.createAnswer());
    // Send every address at once rather than one by one.
    if (pc.iceGatheringState !== 'complete') await new Promise((done) => { const t = setTimeout(done, 2500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } }); });
    if (pc === this.pc && pc.signalingState !== 'closed') this.send('line', { ask: asking, sdp: pc.localDescription.sdp });
  }

  async #line(d) {
    if (typeof d?.sdp !== 'string') return;
    try { if (d.ask) await this.#call(false, d.sdp); else if (this.pc?.signalingState === 'have-local-offer') await this.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp }); } catch { this.hangUp(); }
  }

  hangUp() { const { pc } = this; this.pc = this.channel = null; this.heardDirect = 0; pc?.close(); }
}

export class Link {
  /**
   * @param {{make?: boolean, code?: string, version: string, tell: (what: string, data?: any) => void, url?: string, Socket?: typeof WebSocket, Peer?: typeof RTCPeerConnection | null}} o
   * `tell` hears: waking, room, up, down, closed, refused, finding, matched, parted; queue, alone, match, judge, gone; joined, left, lost and back with a seat; event, shout and state with a seat and what was said.
   */
  constructor({ make = false, code = '', version, tell, url = address(), Socket = globalThis.WebSocket, Peer = globalThis.RTCPeerConnection }) {
    Object.assign(this, { tell, url, Socket, Peer, first: make ? { t: 'make', v: version } : { t: 'join', v: version, code }, code: null, token: null, seat: -1, lead: 0, match: 0, judge: -1, pair: null, ended: false, states: 0 });
    /** @type {Map<number, Line>} */
    this.lines = new Map();
    this.began = performance.now();
    this.lost = 0; // When the connection dropped, or 0.
    this.waker = setTimeout(() => { if (!this.token && !this.ended) tell('waking'); }, 3500);
    this.timer = setInterval(() => this.#beat(), 1000);
    this.acks = setInterval(() => { for (const l of this.lines.values()) if (l.owed) { l.owed = false; l.relay(`A${l.got}`); } }, 200);
    this.#dial();
  }

  #dial() {
    if (this.ended) return;
    let ws;
    try { ws = this.ws = new this.Socket(this.url); } catch { this.#again(); return; }
    ws.onopen = () => ws.send(JSON.stringify(this.token ? { t: 'back', code: this.code, token: this.token } : this.first));
    ws.onmessage = ({ data }) => { if (ws === this.ws && typeof data === 'string') this.#hear(data); };
    ws.onclose = () => { if (ws === this.ws) this.#again(); };
  }

  #again() {
    this.ws = null;
    if (this.ended) return;
    const now = performance.now();
    if (this.token && !this.lost) { this.lost = now; this.tell('down'); }
    if (now - (this.lost || this.began) > (this.token ? REJOIN : OPENING)) return this.#end('refused', this.token ? 'dropped' : 'unreachable');
    this.redial = setTimeout(() => this.#dial(), this.token ? 700 : 2000);
  }

  #add({ seat, uid, here = true }) { this.#drop(seat); const l = new Line(this, seat, uid, here); this.lines.set(seat, l); return l; }
  #drop(seat) { this.lines.get(seat)?.hangUp(); this.lines.delete(seat); }

  #hear(text) {
    if (text[0] === '>') {
      let m;
      try { m = JSON.parse(text.slice(3)); } catch { return; }
      this.lines.get(text.charCodeAt(1) - 48)?.hear(text[2], m, false);
      return;
    }
    let m;
    try { m = JSON.parse(text); } catch { return; }
    if (m.t === 'room') {
      clearTimeout(this.waker);
      if (m.p !== online.protocol) return this.#end('refused', 'oldserver');
      Object.assign(this, { code: m.code, token: m.token, seat: m.seat, lead: m.lead, lost: 0 });
      if (!m.again) { this.pair = m.pair; for (const s of m.mates) this.#add(s); return this.tell('room', m); }
      // Whoever came or went while this player was away.
      if (this.match && m.match !== this.match) { this.quit(); this.tell('dropped'); }
      const parted = !!this.pair && !m.pair;
      if (parted) this.#part();
      for (const l of [...this.lines.values()]) if (!m.mates.some((s) => s.uid === l.uid)) { this.#drop(l.seat); this.tell('left', { seat: l.seat }); }
      const fresh = m.mates.filter((s) => { const l = this.lines.get(s.seat); if (l) l.here = s.here; return !l; });
      for (const l of this.lines.values()) l.resend();
      this.tell('up');
      if (this.match && m.judge !== this.judge) { this.judge = m.judge; this.tell('judge', { seat: m.judge }); }
      this.tell('finding', { on: m.finding });
      if (m.pair && !this.pair) { this.pair = m.pair; for (const s of fresh) this.#add(s); this.tell('matched', m.pair); } else for (const s of fresh) if (s.seat < STRANGERS || m.pair) { this.#add(s); this.tell('joined', s); }
    } else if (m.t === 'no') this.#end('refused', m.why);
    else if (m.t === 'closed') this.#end('closed', m.why ?? 'left');
    else if (m.t === 'joined') { this.#add(m); this.tell('joined', m); } else if (m.t === 'left') { if (m.lead !== undefined && m.seat < STRANGERS) this.lead = m.lead; this.#drop(m.seat); this.tell('left', m); } else if (m.t === 'back' || m.t === 'lost') { const l = this.lines.get(m.seat); if (!l) return; l.here = m.t === 'back'; if (l.here) l.resend(); this.tell(m.t, m); } else if (m.t === 'finding') this.tell('finding', m);
    else if (m.t === 'queue' || m.t === 'alone' || m.t === 'gone') this.tell(m.t, m);
    else if (m.t === 'judge') { this.judge = m.seat; this.tell('judge', m); } else if (m.t === 'match') { this.match = m.id; this.judge = m.judge; for (const s of m.people) if (s.seat >= STRANGERS) this.#add(s); this.tell('match', m); }
    else if (m.t === 'matched') { this.pair = { first: m.first, lead: m.lead }; for (const s of m.mates) if (s.seat >= STRANGERS) this.#add(s); this.tell('matched', m); } else if (m.t === 'parted') this.#part();
  }

  /** Done with the battle royale: the strangers in it are gone. */
  quit() { if (!this.match) return; this.ask({ t: 'quit', id: this.match }); this.match = 0; this.judge = -1; for (const seat of [...this.lines.keys()]) if (seat >= STRANGERS) this.#drop(seat); }

  #part() { this.pair = null; for (const seat of [...this.lines.keys()]) if (seat >= STRANGERS) this.#drop(seat); this.tell('parted'); }

  relay(text) { if (this.ws?.readyState === 1 && this.token) try { this.ws.send(text); } catch { /* The reconnect resends ordered events. */ } }
  /** Talk to the server itself. */
  ask(message) { if (this.ws?.readyState === 1) try { this.ws.send(JSON.stringify(message)); } catch { /* A close is followed by the normal redial. */ } }

  /** Something that must arrive, once and in order. To one seat, or to everyone. */
  send(k, d = null, to = null) { if (to !== null) this.lines.get(to)?.send(k, d); else for (const l of this.lines.values()) l.send(k, d); }
  /** Something to see or hear now. Whoever is away misses it. */
  shout(k, d = null) { if (this.lines.size) this.relay(`>*V${JSON.stringify({ k, d })}`); }
  /** Something the next one replaces, so a lost one does not matter. */
  state(list) {
    const text = `S${JSON.stringify([++this.states, ...list])}`, far = [];
    for (const l of this.lines.values()) if (l.direct) l.straight(text); else if (l.here) far.push(l);
    if (!far.length || (this.ws?.bufferedAmount ?? 0) > 20000) return;
    if (far.length === this.lines.size) this.relay(`>*${text}`); else for (const l of far) l.relay(text);
  }

  /** The same two, for one seat only. */
  stateTo(seat, list) { const l = this.lines.get(seat); if (!l) return; const text = `S${JSON.stringify([++this.states, ...list])}`; if (l.direct) l.straight(text); else if (l.here && (this.ws?.bufferedAmount ?? 0) < 20000) l.relay(text); }
  shoutTo(seat, k, d) { const l = this.lines.get(seat); if (l?.here && (this.ws?.bufferedAmount ?? 0) < 20000) l.relay(`V${JSON.stringify({ k, d })}`); }

  /** The slowest answer among the others, in milliseconds. */
  get ping() { return Math.max(0, ...[...this.lines.values()].map((l) => l.ping ?? 0)); }
  /** True while no update needs the server. */
  get direct() { return this.lines.size > 0 && [...this.lines.values()].every((l) => l.direct); }

  #beat() {
    const now = performance.now();
    for (const l of this.lines.values()) { l.straight(`P${now}`); if (!l.direct) l.relay(`P${now}`); }
    if (Math.floor(now / 15000) !== this.beaten) { this.beaten = Math.floor(now / 15000); this.ask({ t: 'beat' }); }
  }

  #end(what, why) { if (this.ended) return; this.close(false); this.tell(what, why); }

  close(polite = true) {
    if (this.ended) return;
    this.ended = true;
    clearInterval(this.timer); clearInterval(this.acks); clearTimeout(this.waker); clearTimeout(this.redial);
    if (polite) this.ask({ t: 'bye' });
    for (const l of this.lines.values()) l.hangUp();
    this.ws?.close(); this.ws = null;
  }
}
