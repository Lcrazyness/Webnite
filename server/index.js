// The room server on its own. Render sets PORT.
import http from 'node:http';
import { attachRooms } from './rooms.js';

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' });
  res.end('The WEBNITE room server is running.\n');
});
const rooms = attachRooms(server);
server.listen(Number(process.env.PORT) || 8787, '0.0.0.0', () => console.log(`Rooms open on port ${server.address().port}`));
process.on('SIGTERM', () => { rooms.close(); server.close(() => process.exit(0)); });
