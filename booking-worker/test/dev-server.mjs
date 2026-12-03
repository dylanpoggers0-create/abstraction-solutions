// Local stand-in for the deployed Worker: runs the real Worker code on http://localhost:8787 with FAKE Google
// services (test/fakes.mjs), so the booking form on a local copy of the site can be tried end to end. No real accounts.
//   node test/dev-server.mjs        then open http://localhost:8787/consult.html#book (it serves the site too)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const SITE_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webp': 'image/webp' };
import worker from '../src/index.js';
import { makeFakes, TEST_ENV } from './fakes.mjs';
import { centralToUtcMs, candidateStarts, centralParts } from '../src/rules.js';

const state = {};
globalThis.fetch = makeFakes(state);
// a few busy blocks so suggestions show up: every weekday at 9:00 to 10:00 AM CT is "busy" for the next two weeks
const now = Date.now();
for (const s of candidateStarts(now, now + 14 * 86400000, now)) {
    const c = centralParts(s);
    if (c.time === '09:00' && c.weekday >= 1 && c.weekday <= 5) state.busy.push({ start: new Date(s).toISOString(), end: new Date(s + 3600000).toISOString() });
}
const env = { ...TEST_ENV, ALLOWED_ORIGINS: 'http://localhost:8787,http://127.0.0.1:8787,http://localhost:8788' };
if (process.env.NO_MAPS) env.GOOGLE_MAPS_KEY = '';     // NO_MAPS=1 npm run dev: try the form without a Maps key
const PORT = Number(process.env.PORT || 8787);

http.createServer(async (req, res) => {
    // the site itself (same origin as the API, like the page CSP's 'self')
    if (!req.url.startsWith('/api/')) {
        let path = decodeURIComponent(req.url.split('?')[0]); if (path.endsWith('/')) path += 'index.html';
        const file = normalize(join(SITE_ROOT, path));
        if (!file.startsWith(SITE_ROOT)) { res.writeHead(403); return res.end(); }
        try { const data = await readFile(file); res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }); return res.end(data); }
        catch { res.writeHead(404); return res.end('Not found'); }
    }
    const chunks = []; for await (const c of req) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    // in production the site and the Worker are on different origins, so browsers always send Origin; same-origin GETs here don't
    const headers = { ...req.headers }; if (!headers.origin) headers.origin = `http://localhost:${PORT}`;
    const r = await worker.fetch(new Request(`http://localhost:${PORT}` + req.url, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body }), env);
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
    if (req.url.startsWith('/api/book') && req.method === 'POST') console.log('booking:', r.status, 'events on the fake calendar:', state.events.length);
}).listen(PORT, () => console.log('Site + fake booking backend on http://localhost:8787/consult.html#book (fake Google, fake email endpoint)'));
