// Serves the page on this computer only and keeps the edition fresh in the background.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { refresh } from './pipeline.js';
import { applyEdits } from './desk.js';
import { DATA, readJson, ROOT } from './store.js';

const PORT = Number(process.env.PORT ?? 4823);
const EVERY = Math.max(3, Number(process.env.REFRESH_MINUTES ?? 10)) * 60_000;
const FILES = { '/': ['index.html', 'text/html'], '/archive.html': ['archive.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/archive.js': ['archive.js', 'text/javascript'], '/common.js': ['common.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'], '/icon.svg': ['icon.svg', 'image/svg+xml'] };

let running = null;
let lastTry = 0;
let lastError = null;

function update() {
  if (running) return running;
  lastTry = Date.now();
  running = refresh({ log: console.log })
    .then(() => (lastError = null))
    .catch((e) => {
      lastError = e.message;
      console.error(`Refresh failed: ${e.message}`);
    })
    .finally(() => (running = null));
  return running;
}

const stale = () => Date.now() - lastTry > EVERY;

const server = createServer(async (req, res) => {
  const send = (code, type, body) => {
    res.writeHead(code, {
      'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
      'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
    });
    res.end(body);
  };
  try {
    // Only answer to our own name, so other websites cannot reach in through DNS tricks.
    if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '')) return send(403, 'text/plain', 'Forbidden');
    if (req.method !== 'GET') return send(405, 'text/plain', 'Method not allowed');
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname === '/feed.json') {
      // After sleep the timer may be late: whoever opens the page triggers the catch-up.
      if (stale()) update();
      const feed = readJson('feed.json', null);
      if (!feed) return send(200, 'application/json', JSON.stringify({ empty: true, refreshing: !!running, error: lastError }));
      return send(200, 'application/json', JSON.stringify({ ...applyEdits(feed, readJson('edits.json', {})), refreshing: !!running, error: lastError }));
    }
    if (/^\/archive\/(index|\d{4}-\d{2})\.json$/.test(pathname)) {
      const body = await readFile(path.join(DATA, pathname)).catch(() => null);
      return body ? send(200, 'application/json', body) : send(404, 'text/plain', 'Not found');
    }
    const file = FILES[pathname];
    if (!file) return send(404, 'text/plain', 'Not found');
    send(200, file[1], await readFile(path.join(ROOT, 'public', file[0])));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(500, 'text/plain', 'Something went wrong');
  }
});

server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is busy. pripark may already be running: http://localhost:${PORT}` : e.message);
  process.exit(1);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`pripark: http://localhost:${PORT}  (refreshing every ${EVERY / 60_000} minutes)`);
  update();
  setInterval(() => stale() && update(), 30_000);
});
