import http from 'node:http';
import { afterEach, describe, expect, test } from 'vitest';
import WebSocket from 'ws';
import { attachRooms } from '../../server/rooms.js';
import { Link } from '../../src/net/link.js';

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const until = async (fn, ms = 3000) => { const end = Date.now() + ms; while (!fn()) { if (Date.now() > end) throw new Error('Timed out'); await pause(10); } };

describe('objective mode queues', () => {
  const open = [];
  afterEach(() => { for (const fn of open.splice(0)) fn(); });

  test('the server groups Gun Game, Capture and Rally as free-for-all matches', async () => {
    const server = http.createServer(), rooms = attachRooms(server, { gatherMs: 80 });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    open.push(() => { rooms.close(); server.close(); });
    const url = `ws://127.0.0.1:${server.address().port}/online`;
    const link = (options = {}) => {
      const heard = [], l = new Link({ version: '1', url, Socket: WebSocket, Peer: null, tell: (what, d) => heard.push([what, d]), ...options });
      l.heard = heard; l.has = (what) => heard.some(([x]) => x === what); open.push(() => l.close()); return l;
    };
    for (const mode of ['gunGame', 'beacon', 'rally']) {
      const a = link({ make: true }), b = link({ make: true });
      await until(() => a.code && b.code);
      a.ask({ t: 'find', on: true, kind: 'royale', mode, noBuild: false });
      b.ask({ t: 'find', on: true, kind: 'royale', mode, noBuild: false });
      await until(() => a.has('match') && b.has('match'));
      const am = a.heard.find(([x]) => x === 'match')?.[1], bm = b.heard.find(([x]) => x === 'match')?.[1];
      expect(am.mode).toBe(mode); expect(bm.mode).toBe(mode);
      expect(am.people).toHaveLength(2); expect(bm.people).toHaveLength(2);
      expect(new Set(am.people.map((p) => p.place)).size).toBe(2);
      a.close(); b.close();
    }
  }, 30000);
});
