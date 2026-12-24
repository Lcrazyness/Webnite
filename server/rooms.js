// Rooms for two. It never looks inside a match: whatever starts with ">" goes to the other player as it came.
import { randomBytes, randomInt } from 'node:crypto';
import { WebSocketServer } from 'ws';

export const PATH = '/online';
/** No letters or digits that look alike. */
export const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', LENGTH = 5;

const LIMITS = {
  rooms: 200, sockets: 420, perAddress: 80, // A whole school can share one address.
  messageBytes: 16384, perSecond: 200, bytesPerSecond: 60000, // Two seconds of either may arrive at once.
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
  const most = { ...LIMITS, ...limits }, rooms = new Map(), perAddress = new Map(), wrong = new Map();
  const wss = new WebSocketServer({ noServer: true, maxPayload: most.messageBytes, perMessageDeflate: false });

  const tell = (ws, message) => { if (ws?.readyState === 1) ws.send(JSON.stringify(message)); };
  const refuse = (ws, why) => tell(ws, { t: 'no', why });
  const newCode = () => { for (;;) { const code = Array.from({ length: LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join(''); if (!rooms.has(code)) return code; } };

  function sit(ws, room, seat) {
    const old = seat.ws;
    seat.ws = ws; seat.lostAt = 0;
    ws.room = room; ws.seat = seat;
    if (old && old !== ws) { old.room = null; old.close(4001, 'replaced'); }
  }
  const other = (ws) => ws.room?.seats.find((s) => s && s !== ws.seat);

  /** Someone left for good. The one who made the room takes it with them. */
  function leave(ws) {
    const { room, seat } = ws;
    if (!room) return;
    const mate = other(ws);
    ws.room = null;
    if (seat === room.seats[0]) { tell(mate?.ws, { t: 'closed' }); close(room); } else { room.seats[1] = null; room.since = Date.now(); tell(mate?.ws, { t: 'left' }); }
  }
  function close(room, why = null) {
    rooms.delete(room.code);
    for (const s of room.seats) if (s?.ws) { if (why) tell(s.ws, { t: 'closed', why }); s.ws.room = null; s.ws.close(1000); }
  }

  const does = {
    make(ws, m) {
      if (rooms.size >= most.rooms) return refuse(ws, 'busy');
      const seat = { token: randomBytes(12).toString('hex'), ws: null, lostAt: 0 }, now = Date.now(), room = { code: newCode(), version: String(m.v).slice(0, 20), seats: [seat, null], made: now, since: now, heard: now };
      rooms.set(room.code, room);
      sit(ws, room, seat);
      tell(ws, { t: 'room', code: room.code, token: seat.token, seat: 0, mate: false });
    },
    join(ws, m) {
      const now = Date.now(), misses = wrong.get(ws.address)?.filter((at) => now - at < 60000) ?? [];
      if (misses.length >= most.tries) return refuse(ws, 'slow');
      const room = rooms.get(String(m.code).toUpperCase());
      if (!room) { wrong.set(ws.address, [...misses, now]); return refuse(ws, 'missing'); }
      if (room.seats[1]) return refuse(ws, 'full');
      if (room.version !== String(m.v)) return refuse(ws, 'version');
      const seat = room.seats[1] = { token: randomBytes(12).toString('hex'), ws: null, lostAt: 0 };
      room.heard = now;
      sit(ws, room, seat);
      tell(ws, { t: 'room', code: room.code, token: seat.token, seat: 1, mate: !!room.seats[0].ws });
      tell(room.seats[0].ws, { t: 'joined' });
    },
    /** The same player after a dropped connection. */
    back(ws, m) {
      const room = rooms.get(String(m.code)), at = room ? room.seats.findIndex((s) => s && s.token === m.token) : -1;
      if (at < 0) return refuse(ws, 'missing');
      sit(ws, room, room.seats[at]);
      const mate = other(ws);
      tell(ws, { t: 'room', code: room.code, token: m.token, seat: at, mate: !!mate?.ws, again: true });
      tell(mate?.ws, { t: 'back' });
    },
    bye(ws) { leave(ws); ws.close(1000); },
    beat() {},
  };

  function heard(ws, data, binary) {
    const now = Date.now(), gone = (now - ws.at) / 1000;
    ws.at = now;
    ws.count = Math.max(0, ws.count - gone * most.perSecond) + 1;
    ws.bytes = Math.max(0, ws.bytes - gone * most.bytesPerSecond) + data.length;
    if (ws.count > most.perSecond * 2 || ws.bytes > most.bytesPerSecond * 2 || binary) return ws.close(1008, 'too much');
    if (data[0] === 62) { // ">"
      if (!ws.room) return;
      if (data[1] === 69 || data[1] === 83) ws.room.heard = now; // Events and states: they are playing, not just connected.
      const mate = other(ws)?.ws;
      if (mate?.readyState === 1 && mate.bufferedAmount < 262144) mate.send(data, { binary: false });
      return;
    }
    let m;
    try { m = JSON.parse(data.toString()); } catch { return ws.close(1008, 'not understood'); }
    if (!m || !Object.hasOwn(does, m.t) || (ws.room && ['make', 'join', 'back'].includes(m.t))) return;
    does[m.t](ws, m);
  }

  wss.on('connection', (ws, req) => {
    // Behind Render's proxy the first entry is the player.
    ws.address = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress).split(',')[0].trim();
    const n = perAddress.get(ws.address) ?? 0;
    perAddress.set(ws.address, n + 1);
    Object.assign(ws, { room: null, seat: null, count: 0, bytes: 0, at: Date.now(), beats: true });
    ws.on('close', () => {
      const left = (perAddress.get(ws.address) ?? 1) - 1;
      if (left > 0) perAddress.set(ws.address, left); else perAddress.delete(ws.address);
      if (!ws.room || ws.seat.ws !== ws) return;
      ws.seat.ws = null; ws.seat.lostAt = Date.now();
      tell(other(ws)?.ws, { t: 'lost' });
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
      const [host, guest] = room.seats, away = (s) => s && !s.ws && now - s.lostAt > most.graceMs;
      if (away(host)) { close(room, 'left'); continue; }
      if (away(guest)) { room.seats[1] = null; room.since = now; tell(host.ws, { t: 'left' }); }
      if (now - room.made > most.mostMs || (room.seats[1] ? now - room.heard > most.quietMs : now - room.since > most.aloneMs)) close(room, 'idle');
    }
    for (const [address, list] of wrong) if (now - list.at(-1) > 60000) wrong.delete(address);
  }, most.sweepMs);
  beat.unref?.(); sweep.unref?.();

  const upgrade = (req, socket, head) => { if (req.url.split('?')[0] === PATH) wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req)); else if (!limits.shared) socket.destroy(); };
  server.on('upgrade', upgrade);
  return { rooms, close() { clearInterval(beat); clearInterval(sweep); server.off('upgrade', upgrade); for (const ws of wss.clients) ws.close(1012, 'restarting'); wss.close(); } };
}
