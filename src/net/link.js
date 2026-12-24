// The line between two players. Everything can go through the room server. Where the two browsers can also reach each other
// directly, the many small position updates take that shorter way. Events always take the server, which keeps them in order.
import online from '../../config/online.json' with { type: 'json' };

const OPENING = 100000, REJOIN = 24000; // Milliseconds: a sleeping server needs about a minute; a dropped seat is kept for 25 seconds.

/** Where rooms are. While developing, the dev server runs them itself. */
export const address = () => import.meta.env?.VITE_ONLINE || (import.meta.env?.DEV ? `${location.origin.replace(/^http/, 'ws')}/online` : online.server);

export class Link {
  /**
   * @param {{make?: boolean, code?: string, version: string, tell: (what: string, data?: any) => void, url?: string, Socket?: typeof WebSocket, Peer?: typeof RTCPeerConnection | null}} o
   * `tell` hears: waking, room, joined, left, lost, back, closed, refused, down, event, state.
   */
  constructor({ make = false, code = '', version, tell, url = address(), Socket = globalThis.WebSocket, Peer = globalThis.RTCPeerConnection }) {
    Object.assign(this, { tell, url, Socket, Peer, first: make ? { t: 'make', v: version } : { t: 'join', v: version, code }, code: null, token: null, seat: -1, ended: false });
    this.began = performance.now();
    this.lost = 0; // When the connection dropped, or 0.
    this.fresh();
    /** Round trip in milliseconds, or null before the first answer. */
    this.ping = null;
    this.waker = setTimeout(() => { if (!this.token && !this.ended) tell('waking'); }, 3500);
    this.timer = setInterval(() => this.#beat(), 1000);
    this.#dial();
  }

  /** Forget what was sent to an earlier friend. */
  fresh() { this.sent = 0; this.got = 0; this.waiting = []; this.states = 0; this.seen = 0; this.#hangUp(); }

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

  #hear(text) {
    if (text[0] === '>') return this.#fromMate(text, false);
    let m;
    try { m = JSON.parse(text); } catch { return; }
    if (m.t === 'room') {
      clearTimeout(this.waker);
      Object.assign(this, { code: m.code, token: m.token, seat: m.seat, lost: 0 });
      if (m.again) { this.#resend(); this.tell('up', m); } else this.tell('room', m);
    } else if (m.t === 'no') this.#end('refused', m.why);
    else if (m.t === 'closed') this.#end('closed', m.why ?? 'left');
    else if (m.t === 'joined') { this.fresh(); this.tell('joined'); } else if (m.t === 'left') { this.fresh(); this.tell('left'); } else if (m.t === 'back') { this.#resend(); this.tell('back'); } else if (m.t === 'lost') this.tell('lost');
  }

  #fromMate(text, direct) {
    const kind = text[1];
    let m;
    try { m = JSON.parse(text.slice(2)); } catch { return; }
    if (kind === 'S') { if (Array.isArray(m) && Number.isFinite(m[0]) && m[0] > this.seen) { this.seen = m[0]; this.tell('state', m); } return; }
    if (kind === 'E') {
      if (!m || !Number.isInteger(m.n)) return;
      if (m.n === this.got + 1) { this.got = m.n; this.#relay(`>A${m.n}`); if (m.k === 'line') this.#line(m.d); else this.tell('event', m); } else if (m.n <= this.got) this.#relay(`>A${this.got}`);
    } else if (kind === 'A') { if (Number.isInteger(m)) this.waiting = this.waiting.filter((w) => w.n > m); } else if (kind === 'P') { if (direct) this.#straight(`>Q${JSON.stringify(m)}`); else this.#relay(`>Q${JSON.stringify(m)}`); } else if (kind === 'Q' && Number.isFinite(m) && direct === this.direct) { const ms = performance.now() - m; if (ms >= 0) this.ping = this.ping === null ? ms : this.ping + (ms - this.ping) * 0.3; }
    if (direct) this.heardDirect = performance.now();
  }

  #relay(text) { if (this.ws?.readyState === 1 && this.token) this.ws.send(text); }
  #straight(text) { if (this.channel?.readyState === 'open') try { this.channel.send(text); } catch { /* It just closed. */ } }

  /** Something that must arrive, once and in order. */
  send(k, d = null) { const m = { n: ++this.sent, k, d }; this.waiting.push(m); this.#relay(`>E${JSON.stringify(m)}`); }
  /** Something the next one replaces, so a lost one does not matter. The list gets a count in front. */
  state(list) { const text = `>S${JSON.stringify([++this.states, ...list])}`; if (this.direct) this.#straight(text); else if ((this.ws?.bufferedAmount ?? 0) < 20000) this.#relay(text); }
  #resend() { for (const m of this.waiting) this.#relay(`>E${JSON.stringify(m)}`); }

  /** True while updates can skip the server. */
  get direct() { return this.channel?.readyState === 'open' && performance.now() - this.heardDirect < 1600; }

  #beat() {
    const now = performance.now();
    if (this.channel?.readyState === 'open') this.#straight(`>P${now}`);
    if (!this.direct) this.#relay(`>P${now}`);
    if (Math.floor(now / 15000) !== this.beaten) { this.beaten = Math.floor(now / 15000); if (this.ws?.readyState === 1) this.ws.send('{"t":"beat"}'); }
  }

  /** Try for the shorter way. The host asks once both are in the room; if it fails nobody notices. */
  async reach() { try { await this.#call(true); } catch { this.#hangUp(); } }

  async #call(asking, offer = null) {
    if (!this.Peer) return;
    this.#hangUp();
    const pc = this.pc = new this.Peer({ iceServers: online.stun.length ? [{ urls: online.stun }] : [] });
    const channel = this.channel = pc.createDataChannel('state', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
    channel.onopen = () => { if (pc === this.pc) this.heardDirect = performance.now(); };
    channel.onmessage = ({ data }) => { if (pc === this.pc && typeof data === 'string' && data.length < 2000 && data[0] === '>' && 'SPQ'.includes(data[1])) this.#fromMate(data, true); };
    if (offer) await pc.setRemoteDescription({ type: 'offer', sdp: offer });
    await pc.setLocalDescription(asking ? await pc.createOffer() : await pc.createAnswer());
    // Send every address at once rather than one by one.
    if (pc.iceGatheringState !== 'complete') await new Promise((done) => { const t = setTimeout(done, 2500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } }); });
    if (pc === this.pc && pc.signalingState !== 'closed') this.send('line', { ask: asking, sdp: pc.localDescription.sdp });
  }

  async #line(d) {
    if (typeof d?.sdp !== 'string') return;
    try { if (d.ask) await this.#call(false, d.sdp); else if (this.pc?.signalingState === 'have-local-offer') await this.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp }); } catch { this.#hangUp(); }
  }

  #hangUp() { const { pc } = this; this.pc = this.channel = null; this.heardDirect = 0; pc?.close(); }

  #end(what, why) { if (this.ended) return; this.close(false); this.tell(what, why); }

  close(polite = true) {
    if (this.ended) return;
    this.ended = true;
    clearInterval(this.timer); clearTimeout(this.waker); clearTimeout(this.redial);
    if (polite && this.ws?.readyState === 1) this.ws.send('{"t":"bye"}');
    this.#hangUp();
    this.ws?.close(); this.ws = null;
  }
}
