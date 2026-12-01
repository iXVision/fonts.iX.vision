#!/usr/bin/env node
/**
 * Lokaler Entwicklungsserver: baut einmal, liefert dist/ aus und baut bei
 * Änderungen an src/, custom-fonts/ oder fonts.config.js neu.
 *   PORT=4000 npm run dev
 *
 * Jeder Build läuft als eigener Prozess - so gilt immer der aktuelle Stand
 * der Build-Skripte, und es läuft nie mehr als ein Build gleichzeitig.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { DIST_DIR, ROOT } from './lib/config.js';

const PORT = Number(process.env.PORT ?? 3000);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
};

function runBuild() {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(ROOT, 'scripts', 'build.js')], { cwd: ROOT, stdio: 'inherit' });
    child.on('exit', resolve);
  });
}

await runBuild();

http
  .createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.join(DIST_DIR, urlPath);
    if (!file.startsWith(DIST_DIR)) return res.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    fs.readFile(file, (err, data) => {
      if (err) return res.writeHead(404).end('404');
      // Gleiche Content-Security-Policy wie bei Cloudflare (aus _headers), damit Verstöße lokal auffallen
      const csp = fs
        .readFileSync(path.join(DIST_DIR, '_headers'), 'utf8')
        .match(/Content-Security-Policy:\s*(.+)/)?.[1]
        .trim();
      res.writeHead(200, {
        'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
        ...(csp && { 'Content-Security-Policy': csp }),
      });
      res.end(data);
    });
  })
  .listen(PORT, () => console.log(`\n→ http://localhost:${PORT}\n`));

// Polling statt fs.watch: fs.watch scheitert auf manchen Laufwerken
// (z. B. exFAT- oder Netzlaufwerke unter Windows). Der Baum ist klein.
const WATCHED = ['src', 'custom-fonts', 'fonts.config.js', 'scripts'].map((p) => path.join(ROOT, p));

function snapshot() {
  const out = new Map();
  const walk = (p) => {
    let st;
    try {
      st = fs.statSync(p);
    } catch {
      return;
    }
    if (st.isDirectory()) for (const e of fs.readdirSync(p)) walk(path.join(p, e));
    else out.set(p, st.mtimeMs + ':' + st.size);
  };
  WATCHED.forEach(walk);
  return out;
}

let last = snapshot();
let building = false;
let again = false;

setInterval(async () => {
  const now = snapshot();
  const changed = [...new Set([...now.keys(), ...last.keys()])].find((k) => now.get(k) !== last.get(k));
  last = now;
  if (!changed) return;
  if (building) return void (again = true);
  building = true;
  do {
    again = false;
    console.log(`\n↻ ${path.relative(ROOT, changed)} geändert`);
    await runBuild();
  } while (again);
  building = false;
}, 700);
