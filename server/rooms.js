// Rooms for up to four, and a search that joins two rooms of two. It never looks inside a match: whatever starts with ">"
// goes on to the seat named after it, with the sender's seat in its place.
import { randomBytes, randomInt } from 'node:crypto';
import { WebSocketServer } from 'ws';

export const PATH = '/online';
/** No letters or digits that look alike. */
export const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', LENGTH = 5;

/** Players in one room, players in a team that searches for another, and the version of the messages. */
export const SEATS = 4, TEAM = 2, PROTOCOL = 3;

const LIMITS = {
  rooms: 200, sockets: 600, perAddress: 80, // A whole school can share one address.
  messageBytes: 16384, perSecond: 400, bytesPerSecond: 150000, // Two seconds of either may arrive at once.
  tries: 12, // Wrong codes a minute, for one address.
  graceMs: 25000, // How long a dropped player's seat is kept.
  aloneMs: 20 * 60000, quietMs: 30 * 60000, mostMs: 4 * 3600000,
  beatMs: 20000, sweepMs: 5000,
};

/**
 * @param {import('node:http').Server} server
 * @param {Partial<typeof LIMITS>} limits
 */
export function attachRooms(server, limits = {}) {
  const most = { ...LIMITS, ...limits }, rooms = new Map(), perAddress = new Map(), wrong = new Map(), queue = new Set();
  let uids = 0;
  const wss = new WebSocketServer({ noServer: true, maxPayload: most.messageBytes, perMessageDeflate: false });

  const tell = (ws, message) => { if (ws?.readyState === 1) ws.send(JSON.stringify(message)); };
  const refuse = (ws, why) => tell(ws, { t: 'no', why });
  const newCode = () => { for (;;) { const code = Array.from({ length: LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join(''); if (!rooms.has(code)) return code; } };

  // Players speak of seats as they see them: their own room is 0 to 3, a room they were matched with is 4 to 7.
  const here = (room) => room.seats.filter(Boolean);
  const all = (room) => (room.pair ? [...here(room), ...here(room.pair)] : here(room));
  const seen = (room, seat) => (room.seats.includes(seat) ? 0 : SEATS) + seat.at;
  /** Tell everyone who can see this seat, except whoever sits in it. */
  const spread = (room, seat, message) => { for (const s of all(room)) if (s !== seat) tell(s.ws, { ...message, seat: seen(s.room, seat) }); };
  const mates = (room, me) => all(room).filter((s) => s !== me).map((s) => ({ seat: seen(room, s), uid: s.uid, here: !!s.ws }));

  function sit(ws, room, seat) {
    const old = seat.ws;
    Object.assign(seat, { ws, room, lostAt: 0 });
    ws.seat = seat;
    if (old && old !== ws) { old.seat = null; old.close(4001, 'replaced'); }
  }
  function take(ws, room, at) {
    const seat = room.seats[at] = { at, uid: ++uids, token: randomBytes(12).toString('hex'), ws: null, lostAt: 0 };
    sit(ws, room, seat);
    return seat;
  }
  const welcome = (ws, more = {}) => { const { seat } = ws, { room } = seat; tell(ws, { t: 'room', p: PROTOCOL, code: room.code, token: seat.token, seat: seat.at, mates: mates(room, seat), pair: room.pair ? { first: room.first } : null, finding: queue.has(room), ...more }); };

  function find(room, on) {
    if (queue.has(room) === on) return;
    if (on) queue.add(room); else queue.delete(room);
    for (const s of here(room)) tell(s.ws, { t: 'finding', on });
  }
  /** Join two searching rooms into one match. The one who waited longer runs it. */
  function match(room) {
    const other = [...queue].find((r) => r !== room && r.version === room.version && r.kind === room.kind && here(r).every((s) => s.ws));
    if (!other) return;
    queue.delete(room); queue.delete(other);
    room.pair = other; other.pair = room; other.first = true; room.first = false;
    room.heard = other.heard = Date.now();
    for (const r of [other, room]) for (const s of here(r)) tell(s.ws, { t: 'matched', first: r.first, mates: mates(r, s) });
  }
  function part(room) {
    const { pair } = room;
    if (!pair) return;
    room.pair = pair.pair = null; room.first = pair.first = false;
    for (const r of [room, pair]) { r.since = r.heard = Date.now(); for (const s of here(r)) tell(s.ws, { t: 'parted' }); }
  }

  /** Someone left for good. The one who made the room takes it with them. */
  function leave(seat, why = 'left') {
    const { room } = seat;
    if (seat.at === 0) return close(room, why);
    find(room, false);
    spread(room, seat, { t: 'left' });
    room.seats[seat.at] = null; room.since = Date.now();
    if (seat.ws) { seat.ws.seat = null; seat.ws = null; }
  }
  function close(room, why) {
    queue.delete(room); part(room);
    rooms.delete(room.code);
    for (const { ws } of here(room)) if (ws) { tell(ws, { t: 'closed', why }); ws.seat = null; ws.close(1000); }
  }

  const does = {
    make(ws, m) {
      if (rooms.size >= most.rooms) return refuse(ws, 'busy');
      const now = Date.now(), room = { code: newCode(), version: String(m.v).slice(0, 20), seats: Array(SEATS).fill(null), pair: null, first: false, made: now, since: now, heard: now };
      rooms.set(room.code, room);
      take(ws, room, 0);
      welcome(ws);
    },
    join(ws, m) {
      const now = Date.now(), misses = wrong.get(ws.address)?.filter((at) => now - at < 60000) ?? [];
      if (misses.length >= most.tries) return refuse(ws, 'slow');
      const room = rooms.get(String(m.code).toUpperCase());
      if (!room) { wrong.set(ws.address, [...misses, now]); return refuse(ws, 'missing'); }
      if (room.version !== String(m.v)) return refuse(ws, 'version');
      const at = room.seats.indexOf(null);
      if (at < 0) return refuse(ws, 'full');
      if (room.pair) return refuse(ws, 'playing');
      find(room, false);
      room.heard = now;
      const seat = take(ws, room, at);
      welcome(ws);
      spread(room, seat, { t: 'joined', uid: seat.uid });
    },
    /** The same player after a dropped connection. */
    back(ws, m) {
      const room = rooms.get(String(m.code)), seat = room && here(room).find((s) => s.token === m.token);
      if (!seat) return refuse(ws, 'missing');
      sit(ws, room, seat);
      welcome(ws, { again: true });
      spread(room, seat, { t: 'back' });
    },
    /** Look for another room of two. Only the one who made the room decides. */
    find(ws, m) {
      const room = ws.seat?.room;
      if (!room || ws.seat.at !== 0 || room.pair) return;
      // A duel needs two and two. A battle royale fills a small team with bots.
      room.kind = String(m.kind ?? 'duel').slice(0, 20);
      find(room, !!m.on && (room.kind !== 'duel' || here(room).length === TEAM));
      if (queue.has(room)) match(room);
    },
    part(ws) { if (ws.seat?.at === 0) part(ws.seat.room); },
    bye(ws) { if (ws.seat) leave(ws.seat); ws.close(1000); },
    beat() {},
  };

  function heard(ws, data, binary) {
    const now = Date.now(), gone = (now - ws.at) / 1000;
    ws.at = now;
    ws.count = Math.max(0, ws.count - gone * most.perSecond) + 1;
    ws.bytes = Math.max(0, ws.bytes - gone * most.bytesPerSecond) + data.length;
    if (ws.count > most.perSecond * 2 || ws.bytes > most.bytesPerSecond * 2 || binary) return ws.close(1008, 'too much');
    if (data[0] === 62) { // ">"
      const { seat } = ws;
      if (!seat) return;
      const { room } = seat, to = data[1], kind = data[2];
      if (kind === 69 || kind === 83 || kind === 86) room.heard = now; // They are playing, not just connected.
      const pass = (s) => {
        if (!s || s === seat || s.ws?.readyState !== 1 || s.ws.bufferedAmount > 262144) return;
        const copy = Buffer.from(data); copy[1] = 48 + seen(s.room, seat);
        s.ws.send(copy, { binary: false });
      };
      if (to === 42) for (const s of all(room)) pass(s); // "*" is everyone.
      else if (to >= 48 && to < 48 + SEATS * 2) pass(to - 48 < SEATS ? room.seats[to - 48] : room.pair?.seats[to - 48 - SEATS]);
      return;
    }
    let m;
    try { m = JSON.parse(data.toString()); } catch { return ws.close(1008, 'not understood'); }
    if (!m || !Object.hasOwn(does, m.t) || (ws.seat && ['make', 'join', 'back'].includes(m.t))) return;
    does[m.t](ws, m);
  }

  wss.on('connection', (ws, req) => {
    // Behind Render's proxy the first entry is the player.
    ws.address = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress).split(',')[0].trim();
    const n = perAddress.get(ws.address) ?? 0;
    perAddress.set(ws.address, n + 1);
    Object.assign(ws, { seat: null, count: 0, bytes: 0, at: Date.now(), beats: true });
    ws.on('close', () => {
      const left = (perAddress.get(ws.address) ?? 1) - 1;
      if (left > 0) perAddress.set(ws.address, left); else perAddress.delete(ws.address);
      const { seat } = ws;
      if (!seat || seat.ws !== ws) return;
      seat.ws = null; seat.lostAt = Date.now();
      find(seat.room, false);
      spread(seat.room, seat, { t: 'lost' });
    });
    ws.on('error', () => {});
    ws.on('pong', () => { ws.beats = true; });
    ws.on('message', (data, binary) => heard(ws, data, binary));
    if (n >= most.perAddress || wss.clients.size > most.sockets) { refuse(ws, 'busy'); ws.close(1013); }
  });

  const beat = setInterval(() => { for (const ws of wss.clients) { if (!ws.beats) { ws.terminate(); continue; } ws.beats = false; ws.ping(); } }, most.beatMs);
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      for (const s of here(room)) if (rooms.has(room.code) && !s.ws && now - s.lostAt > most.graceMs) leave(s);
      if (!rooms.has(room.code)) continue;
      if (now - room.made > most.mostMs || (here(room).length > 1 ? now - room.heard > most.quietMs : now - room.since > most.aloneMs)) close(room, 'idle');
    }
    for (const [address, list] of wrong) if (now - list.at(-1) > 60000) wrong.delete(address);
  }, most.sweepMs);
  beat.unref?.(); sweep.unref?.();

  const upgrade = (req, socket, head) => { if (req.url.split('?')[0] === PATH) wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req)); else if (!limits.shared) socket.destroy(); };
  server.on('upgrade', upgrade);
  return { rooms, close() { clearInterval(beat); clearInterval(sweep); server.off('upgrade', upgrade); for (const ws of wss.clients) ws.close(1012, 'restarting'); wss.close(); } };
}
