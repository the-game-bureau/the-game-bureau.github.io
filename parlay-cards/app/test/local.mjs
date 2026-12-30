// Plays the game on this computer, with rooms kept in memory: node parlay-cards/app/test/local.mjs, then open http://localhost:8787/parlay-cards/app/
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from '../server/api.js';

export function memory() {
  const rooms = new Map(), seen = new Map();
  return {
    async get(code) { await 0; const r = rooms.get(code); return r ? { version: r.version, state: JSON.parse(r.state) } : null; },
    async add(code, state) { if (rooms.has(code)) return false; rooms.set(code, { version: 1, state: JSON.stringify(state) }); return true; },
    async save(code, version, state) { const r = rooms.get(code); if (r?.version !== version) return false; rooms.set(code, { version: version + 1, state: JSON.stringify(state) }); return true; },
    async recent() { return 0; },
    async seen(code, pid) { seen.set(code + pid, { code, pid, at: Date.now() }); },
    async awayFrom(code) { return [...seen.values()].filter(s => s.code === code && Date.now() - s.at > Number(process.env.AWAY || 180000)).map(s => s.pid); },
    async changed() {},
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../../', import.meta.url)), store = memory();
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.png': 'image/png', '.ico': 'image/x-icon' };
  createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    try {
      if (path === '/api') {
        let text = ''; for await (const bit of req) text += bit;
        const { status, body } = await handle(JSON.parse(text), store);
        res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body)); return;
      }
      const file = join(root, normalize(path.endsWith('/') ? path + 'index.html' : path));
      res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(await readFile(file));
    } catch (e) { if (path === '/api') console.error(e); res.writeHead(path === '/api' ? 500 : 404).end(); }
  }).listen(process.env.PORT || 8787, () => console.log('http://localhost:8787/parlay-cards/app/'));
}
