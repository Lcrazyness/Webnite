// Parties of up to four, one queue for each battle royale mode, and a search that joins two pairs for a duel. It never looks
// inside a match: whatever starts with ">" goes on to the seat named after it, with the sender's seat in its place.
import { randomBytes, randomInt } from 'node:crypto';
import { WebSocketServer } from 'ws';
import online from '../config/online.json' with { type: 'json' };
import royale from '../config/royale.json' with { type: 'json' };

export const PATH = '/online';
/** No letters or digits that look alike. */
export const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', LENGTH = 5;

/** Players in one room, players in a team that searches for another, and the version of the messages. */
export const SEATS = 4, TEAM = 2, PROTOCOL = 4;
/** Players in one squad of each battle royale mode. */
const SQUAD = { solo: 1, duos: 2, trios: 3, squads: 4 };
const modeSize = (mode) => royale.modes[mode]?.objective ? 1 : SQUAD[mode] ?? 0;
const modePlayers = (mode) => royale.modes[mode]?.objective ? royale.modes[mode].players ?? 16 : Infinity;

const LIMITS = {
  rooms: 200, sockets: 600, perAddress: 80, // A whole school can share one address.
  messageBytes: 16384, perSecond: 1500, bytesPerSecond: 600000, // Two seconds of either may arrive at once.
  tries: 12, // Wrong codes a minute, for one address.
  graceMs: online.seatGraceMs, // Keep a dropped seat long enough for a real reconnect.
  aloneMs: 20 * 60000, quietMs: 30 * 60000, mostMs: 4 * 3600000,
  people: 16, // Real players in one battle royale. One of their computers feeds all the others, so this cannot be 100.
  gatherMs: 20000, // How long a queue waits for more people before bots take the other places.
  judgeMs: online.hostGraceMs, // A host gets the same grace period before another computer takes over.
  sleepTerminateMs: online.sleepTerminateMs, beatMs: 20000, sweepMs: 5000,
};

/**
 * @param {import('node:http').Server} server
 * @param {Partial<typeof LIMITS>} limits
 */
export function attachRooms(server, limits = {}) {
  const most = { ...LIMITS, ...limits }, rooms = new Map(), perAddress = new Map(), wrong = new Map(), queue = new Set(), lines = new Map(), matches = new Set();
  let uids = 0, ids = 0;
  const wss = new WebSocketServer({ noServer: true, maxPayload: most.messageBytes, perMessageDeflate: false });

  const tell = (ws, message) => { if (ws?.readyState === 1) ws.send(JSON.stringify(message)); };
  const refuse = (ws, why) => tell(ws, { t: 'no', why });
  const newCode = () => { for (;;) { const code = Array.from({ length: LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join(''); if (!rooms.has(code)) return code; } };

  // Players speak of seats as they see them: their own party is 0 to 3, everyone else in their match starts at 4.
  const here = (room) => room.seats.filter(Boolean);
  const all = ({ room, match }) => [...new Set([...here(room), ...(room.pair ? here(room.pair) : []), ...(match?.seats ?? [])])];
  /** How `me` sees `seat`. */
  const seen = (me, seat) => (me.room === seat.room ? seat.at : SEATS + (me.match && me.match === seat.match ? seat.g : seat.at));
  /** Tell everyone who can see this seat, except whoever sits in it. */
  const spread = (seat, message) => { for (const s of all(seat)) if (s !== seat) tell(s.ws, { ...message, seat: seen(s, seat) }); };
  const mates = (me) => all(me).filter((s) => s !== me).map((s) => ({ seat: seen(me, s), uid: s.uid, here: !!s.ws }));

  function sit(ws, room, seat) {
    const old = seat.ws;
    Object.assign(seat, { ws, room, lostAt: 0 });
    ws.seat = seat;
    if (old && old !== ws) { old.seat = null; old.close(4001, 'replaced'); }
  }
  function take(ws, room, at) {
    const seat = room.seats[at] = { at, uid: ++uids, token: randomBytes(12).toString('hex'), ws: null, lostAt: 0, match: null, g: -1, power: 0 };
    sit(ws, room, seat);
    return seat;
  }
  const welcome = (ws, more = {}) => { const { seat } = ws, { room } = seat; tell(ws, { t: 'room', p: PROTOCOL, code: room.code, token: seat.token, seat: seat.at, lead: room.lead, mates: mates(seat), pair: room.pair ? { first: room.first, lead: room.pair.lead } : null, finding: queue.has(room), match: seat.match?.id ?? 0, judge: seat.match ? seen(seat, seat.match.judge) : -1, ...more }); };

  /* ---- Battle royale: one queue for each mode ---- */
  const crowd = (line) => [...line.rooms].flatMap(here);
  const news = (line) => { const seats = crowd(line); for (const s of seats) tell(s.ws, { t: 'queue', mode: line.mode, noBuild: line.noBuild, n: seats.length, left: Math.max(0, line.until - Date.now()) }); };
  function unline(room) {
    const { line } = room;
    if (!line) return;
    room.line = null; line.rooms.delete(room);
    for (const s of here(room)) tell(s.ws, { t: 'queue', n: 0 });
    if (line.rooms.size) news(line); else { clearTimeout(line.timer); lines.delete(line.key); }
  }
  function enlist(room, m) {
    const size = modeSize(m.mode), party = here(room), limit = Math.min(most.people, modePlayers(m.mode));
    if (!size || (size > 1 && party.length > size) || party.some((s) => !s.ws || s.match) || room.pair) return;
    unline(room);
    const key = `${room.version} ${m.mode} ${m.noBuild ? 1 : 0}`;
    if (lines.has(key) && crowd(lines.get(key)).length + party.length > limit) go(lines.get(key));
    let line = lines.get(key);
    if (!line) { line = { key, mode: m.mode, noBuild: !!m.noBuild, size, limit, rooms: new Set(), until: Date.now() + most.gatherMs }; line.timer = setTimeout(() => go(line), most.gatherMs); lines.set(key, line); }
    line.rooms.add(room); room.line = line;
    news(line);
    if (crowd(line).length >= line.limit) go(line);
  }
  /** Everyone in the queue plays together. Parties stay on one team, and smaller ones are put together. */
  function go(line) {
    clearTimeout(line.timer); lines.delete(line.key);
    const rooms = [...line.rooms].sort((a, b) => here(b).length - here(a).length), teams = [];
    for (const r of rooms) {
      r.line = null; r.heard = Date.now();
      for (const part of line.size === 1 ? here(r).map((s) => [s]) : [here(r)]) { const team = teams.find((t) => t.length + part.length <= line.size); if (team) team.push(...part); else teams.push([...part]); }
    }
    const seats = teams.flat();
    if (seats.length === 1) return tell(seats[0].ws, { t: 'alone', mode: line.mode, noBuild: line.noBuild });
    const match = { id: ++ids, seats, judge: null, made: Date.now() };
    matches.add(match);
    seats.forEach((s, g) => { s.match = match; s.g = g; });
    match.judge = strongest(match);
    const seed = randomInt(1e6) + 1, places = teams.flatMap((t, n) => t.map((s, i) => [s, n * line.size + i]));
    for (const s of seats) tell(s.ws, { t: 'match', id: match.id, seed, mode: line.mode, noBuild: line.noBuild, judge: seen(s, match.judge), people: places.map(([o, place]) => ({ seat: seen(s, o), uid: o.uid, place, here: !!o.ws })) });
  }
  const strongest = (match) => match.seats.filter((s) => s.ws).sort((a, b) => b.power - a.power || a.g - b.g)[0] ?? match.seats[0];
  /** One player is done with a match. If their computer ran it, another one goes on. */
  function quit(seat) {
    const { match } = seat;
    if (!match) return;
    match.seats = match.seats.filter((s) => s !== seat);
    if (!match.seats.length) matches.delete(match); else if (match.judge === seat) { match.judge = strongest(match); for (const s of match.seats) tell(s.ws, { t: 'judge', seat: seen(s, match.judge) }); }
    for (const s of match.seats) tell(s.ws, { t: s.room === seat.room ? 'gone' : 'left', seat: seen(s, seat) });
    seat.match = null; seat.g = -1;
  }

  function find(room, on) {
    if (!on) unline(room);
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
    for (const r of [other, room]) for (const s of here(r)) tell(s.ws, { t: 'matched', first: r.first, lead: r.pair.lead, mates: mates(s) });
  }
  function part(room) {
    const { pair } = room;
    if (!pair) return;
    room.pair = pair.pair = null; room.first = pair.first = false;
    for (const r of [room, pair]) { r.since = r.heard = Date.now(); for (const s of here(r)) tell(s.ws, { t: 'parted' }); }
  }

  /** Someone left for good. If they led the party, the next one does. */
  function leave(seat) {
    const { room } = seat, rest = here(room).filter((s) => s !== seat);
    quit(seat);
    if (!rest.length) return close(room, 'left');
    find(room, false);
    if (room.lead === seat.at) { part(room); room.lead = (rest.find((s) => s.ws) ?? rest[0]).at; }
    spread(seat, { t: 'left', lead: room.lead });
    room.seats[seat.at] = null; room.since = Date.now();
    if (seat.ws) { seat.ws.seat = null; seat.ws = null; }
  }
  function close(room, why) {
    queue.delete(room); unline(room); part(room); for (const s of here(room)) quit(s);
    rooms.delete(room.code);
    for (const { ws } of here(room)) if (ws) { tell(ws, { t: 'closed', why }); ws.seat = null; ws.close(1000); }
  }

  const does = {
    make(ws, m) {
      if (rooms.size >= most.rooms) return refuse(ws, 'busy');
      const now = Date.now(), room = { code: newCode(), version: String(m.v).slice(0, 20), seats: Array(SEATS).fill(null), pair: null, first: false, lead: 0, line: null, made: now, since: now, heard: now };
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
      spread(seat, { t: 'joined', uid: seat.uid });
    },
    /** The same player after a dropped connection. */
    back(ws, m) {
      const room = rooms.get(String(m.code)), seat = room && here(room).find((s) => s.token === m.token);
      if (!seat) return refuse(ws, 'missing');
      sit(ws, room, seat);
      welcome(ws, { again: true });
      spread(seat, { t: 'back' });
    },
    /** Look for a battle royale, or for another pair to duel. Only the party leader decides. */
    find(ws, m) {
      const room = ws.seat?.room;
      if (!room || ws.seat.at !== room.lead || room.pair) return;
      if (m.kind === 'royale') { if (m.on) enlist(room, m); else unline(room); return; }
      find(room, !!m.on && here(room).length === TEAM && here(room).every((s) => !s.match));
      if (queue.has(room)) match(room);
    },
    part(ws) { if (ws.seat && ws.seat.at === ws.seat.room.lead) part(ws.seat.room); },
    /** Back from a battle royale. */
    quit(ws, m) { if (ws.seat?.match && ws.seat.match.id === m.id) quit(ws.seat); },
    /** How strong this computer is, to choose who runs a match. */
    power(ws, m) { if (ws.seat && Number.isFinite(m.n)) ws.seat.power = Math.min(100, Math.max(0, m.n)); },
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
        const copy = Buffer.from(data); copy[1] = 48 + seen(s, seat);
        s.ws.send(copy, { binary: false });
      };
      if (to === 42) for (const s of all(seat)) pass(s); // "*" is everyone.
      else if (to >= 48 && to < 52) pass(room.seats[to - 48]); else if (to >= 52 && to < 127) pass(seat.match ? seat.match.seats.find((s) => s.g === to - 52) : room.pair?.seats[to - 52]);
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
    Object.assign(ws, { seat: null, count: 0, bytes: 0, at: Date.now(), pongAt: Date.now(), beats: true });
    ws.on('close', () => {
      const left = (perAddress.get(ws.address) ?? 1) - 1;
      if (left > 0) perAddress.set(ws.address, left); else perAddress.delete(ws.address);
      const { seat } = ws;
      if (!seat || seat.ws !== ws) return;
      seat.ws = null; seat.lostAt = Date.now();
      find(seat.room, false);
      spread(seat, { t: 'lost' });
      if (seat.match?.judge === seat) setTimeout(() => { if (!seat.ws) quit(seat); }, most.judgeMs).unref?.();
    });
    ws.on('error', () => {});
    ws.on('pong', () => { ws.beats = true; ws.pongAt = Date.now(); });
    ws.on('message', (data, binary) => heard(ws, data, binary));
    if (n >= most.perAddress || wss.clients.size > most.sockets) { refuse(ws, 'busy'); ws.close(1013); }
  });

  const beat = setInterval(() => { for (const ws of wss.clients) { if (!ws.beats) { ws.terminate(); continue; } ws.beats = false; ws.ping(); } }, most.beatMs);
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      for (const s of here(room)) if (rooms.has(room.code) && !s.ws && now - s.lostAt > most.graceMs) leave(s);
      if (!rooms.has(room.code)) continue;
      if (here(room).some((s) => s.match)) continue;
      if (now - room.made > most.mostMs || (here(room).length > 1 ? now - room.heard > most.quietMs : now - room.since > most.aloneMs)) close(room, 'idle');
    }
    // A computer that went to sleep stops answering pings. Loading may take long, so wait at first; a live host keeps its seat.
    for (const { judge, made } of matches) if (judge.ws && now - made > 100000 && now - Math.max(judge.ws.at, judge.ws.pongAt ?? 0) > most.sleepTerminateMs) judge.ws.terminate();
    for (const [address, list] of wrong) if (now - list.at(-1) > 60000) wrong.delete(address);
  }, most.sweepMs);
  beat.unref?.(); sweep.unref?.();

  const upgrade = (req, socket, head) => { if (req.url.split('?')[0] === PATH) wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req)); else if (!limits.shared) socket.destroy(); };
  server.on('upgrade', upgrade);
  return { rooms, lines, matches, close() { clearInterval(beat); clearInterval(sweep); for (const l of lines.values()) clearTimeout(l.timer); server.off('upgrade', upgrade); for (const ws of wss.clients) ws.close(1012, 'restarting'); wss.close(); } };
}
