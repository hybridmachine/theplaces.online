import { createServer, type ServerResponse } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WorldStore } from './store.ts';

// One long-lived stream per open view; a bound keeps a flood of connections from exhausting memory and descriptors.
// A mistyped limit must stop startup, before the world is opened: -1 would refuse every stream and Infinity would lift the bound.
const maxStreams = process.env.A_VIEW_MAX_STREAMS === undefined ? 2000 : Number(process.env.A_VIEW_MAX_STREAMS);
if (!Number.isSafeInteger(maxStreams) || maxStreams < 1) {
  console.error(`A_VIEW_MAX_STREAMS must be a positive whole number; received "${process.env.A_VIEW_MAX_STREAMS}".`);
  process.exit(1);
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// The compiled server runs from dist/, which every build replaces. The world lives beside it, wherever the server is started from.
const dataPath = process.env.A_VIEW_DB || resolve(root, '../data/world.sqlite');
await mkdir(dirname(dataPath), { recursive: true });
const store = new WorldStore(dataPath);
const clients = new Set<ServerResponse>();
const updateInterval = 2_000;
let lastCatchup = -Infinity;
const production = process.env.NODE_ENV === 'production';
// Everything the page loads is same-origin except the Google Fonts stylesheet and its font files.
const contentSecurityPolicy = "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' blob: data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const badRequest = (res: ServerResponse) => { res.writeHead(400, { 'Cache-Control': 'no-store' }); res.end('Bad request'); };
const types: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = createServer(async (req, res) => {
  try {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    // A request target such as "//host/path" would otherwise be read as another origin's URL.
    if (!req.url || !req.url.startsWith('/') || req.url.startsWith('//') || !URL.canParse(req.url, 'http://localhost')) { badRequest(res); return; }
    const url = new URL(req.url, 'http://localhost');
    res.setHeader('Content-Security-Policy', contentSecurityPolicy);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
    if (url.pathname === '/api/notes') {
      const raw=url.searchParams.get('interval');
      let interval: unknown;
      try {
        if(!raw||raw.length>2048||url.search.length>4096)throw new Error();
        interval=JSON.parse(raw);
      }catch { res.writeHead(400,{'Cache-Control':'no-store'});res.end('Invalid notes interval');return; }
      const notes=store.notes(interval);
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(req.method==='HEAD'?undefined:JSON.stringify(notes));return;
    }
    if (url.pathname === '/api/world') {
      const snapshot = store.snapshot();
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(snapshot)); return;
    }
    if (url.pathname === '/api/stream') {
      if (clients.size >= maxStreams) { res.writeHead(503, { 'Retry-After': '30', 'Cache-Control': 'no-store' }); res.end('Too many open views'); return; }
      const snapshot = store.snapshot();
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write(`data: ${JSON.stringify(snapshot)}\n\n`);
      clients.add(res); req.on('close', () => clients.delete(res)); return;
    }
    const isShared = url.pathname.startsWith('/shared/');
    const folder = resolve(root, isShared ? 'shared' : 'public');
    let relative;
    try { relative = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(isShared ? 8 : 1)); }
    catch { badRequest(res); return; }
    if (relative.includes('\0')) { badRequest(res); return; }
    const path = resolve(folder, relative);
    if (!path.startsWith(folder + sep)) { res.writeHead(403); res.end(); return; }
    // Decide from the resolved file, never the raw request path: "/dev/..%2findex.html" names the main page.
    if (!isShared && (path + sep).startsWith(resolve(folder, 'dev') + sep)) {
      // The proxy also hides the developer studies; refuse them here so that does not rest on one matcher.
      if (production) { res.writeHead(404); res.end('Not found'); return; }
      // Outside production the studies carry inline scripts and styles.
      res.removeHeader('Content-Security-Policy');
    }
    const info = await stat(path);
    if (!info.isFile()) { res.writeHead(404); res.end(); return; }
    const body = await readFile(path);
    res.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream', 'Cache-Control': path.includes('/assets/') ? 'public, max-age=86400' : 'no-cache', 'Content-Length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch(error) {
    const code = error instanceof Error && 'code' in error ? error.code : undefined;
    if (code === 'INVALID_NOTES' && !res.headersSent) { res.writeHead(400,{'Cache-Control':'no-store'});res.end('Invalid notes interval'); }
    else if (code === 'WORLD_CATCHING_UP' && !res.headersSent) {
      lastCatchup = performance.now();
      res.writeHead(503, {'Retry-After': '2'});
      res.end('World is catching up');
    }
    else if (code === 'ENOENT' || code === 'ENOTDIR') { res.writeHead(404); res.end('Not found'); }
    else { console.error(error); if (!res.headersSent) res.writeHead(500); res.end('Unable to load this view.'); }
  }
});
const tick = setInterval(() => {
  // A failed snapshot still commits a batch. Give the next request a turn
  // before starting another synchronous batch when nobody needs a broadcast.
  if (!clients.size && performance.now() - lastCatchup < updateInterval) return;
  try {
    const snapshot = store.snapshot();
    for (const client of clients) {
      if (client.writableLength > 1_000_000) { clients.delete(client); client.destroy(); continue; }
      client.write(`data: ${JSON.stringify(snapshot)}\n\n`);
    }
  } catch(error) { console.error('World update failed:', error); }
}, updateInterval);
const port = Number(process.env.PORT || 4173);
server.listen(port, '127.0.0.1', () => console.log(`A View is open at http://127.0.0.1:${(server.address() as import('node:net').AddressInfo).port}`));
function shutdown() { clearInterval(tick); for (const client of clients) client.end(); server.close(() => { store.close(); process.exit(0); }); }
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
