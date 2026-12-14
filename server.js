// RostKalkIntern – Gitterrost-Kalkulation für IBS (Pressroste, Statik nach Meiser, Preise nach IBS-Preisliste)
// Node 22 ohne Zusatzpakete. Daten liegen in DATA_DIR (einstellungen.json, kalkulationen.json, update/).
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT || 8200);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const APP_PASSWORD = process.env.APP_PASSWORD || '';   // leer = keine Anmeldung (nur im Firmennetz betreiben)
const PUBLIC_DIR = path.join(__dirname, 'public');
const VERSION = (() => { try { return fs.readFileSync(path.join(__dirname, 'VERSION'), 'utf8').trim(); } catch { return 'dev'; } })();

fs.mkdirSync(DATA_DIR, { recursive: true });
const SETTINGS_FILE = path.join(DATA_DIR, 'einstellungen.json');
const KALK_FILE = path.join(DATA_DIR, 'kalkulationen.json');

function readJson(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } }
function writeJson(file, data) {
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
  fs.renameSync(tmp, file);
}

// ---------- Updates: das eigentliche Update macht deploy/rostkalkintern-update.sh am Docker-Host.
const UPD_DIR = path.join(DATA_DIR, 'update');
const vnum = (v) => String(v || '').trim().replace(/^v/, '').split('.').map((x) => Number(x) || 0);
const vnewer = (a, b) => { const x = vnum(a), y = vnum(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
function updateInfo() {
  const st = readJson(path.join(UPD_DIR, 'status.json'), {});
  let notes = []; try { notes = fs.readFileSync(path.join(UPD_DIR, 'notes.txt'), 'utf8').split('\n').filter((l) => l.trim()); } catch {}
  const available = st.available || '';
  return { installed: !!st.state, state: st.state || '', message: st.message || '', current: VERSION, available, time: st.time || '',
    notes, newer: !!available && vnewer(available, VERSION), pending: fs.existsSync(path.join(UPD_DIR, 'request')) };
}

// ---------- Hilfen
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const readBody = (req) => new Promise((ok, fail) => {
  let b = ''; req.on('data', (c) => { b += c; if (b.length > 2e6) req.destroy(); });
  req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch (e) { fail(e); } }); req.on('error', fail);
});
function authorized(req) {
  if (!APP_PASSWORD) return true;
  const h = req.headers.authorization || '';
  if (!h.startsWith('Basic ')) return false;
  const pw = Buffer.from(h.slice(6), 'base64').toString().split(':').slice(1).join(':');
  const a = Buffer.from(pw), b = Buffer.from(APP_PASSWORD);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8' };
const PAGES = { '/': 'index.html', '/einstellungen': 'einstellungen.html', '/gespeichert': 'gespeichert.html' };

function serveFile(res, file) {
  const rel = path.relative(PUBLIC_DIR, file);
  if (rel.startsWith('..') || path.isAbsolute(rel)) { res.writeHead(404); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Nicht gefunden'); }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': ext === '.woff2' ? 'max-age=604800' : 'no-cache' });
    res.end(data);
  });
}
const clean = (v, n = 200) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);

// gespeicherte Kalkulation: Eingaben (zustand) plus Kurzinfo für die Liste
function eintrag(b) {
  const z = b.zustand && typeof b.zustand === 'object' && !Array.isArray(b.zustand) ? b.zustand : {};
  const s = JSON.stringify(z);
  if (s.length > 200000) throw new Error('Kalkulation zu groß');
  const info = b.info || {};
  return { zustand: JSON.parse(s), info: { kunde: clean(info.kunde, 160), projekt: clean(info.projekt, 160), positionen: Number(info.positionen) || 0,
    stk: Number(info.stk) || 0, vk: Number(info.vk) || 0, ek: Number(info.ek) || 0, kg: Number(info.kg) || 0, achtung: Number(info.achtung) || 0 } };
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname.replace(/\/+$/, '') || '/';
  if (!authorized(req)) { res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="RostKalkIntern", charset="UTF-8"' }); return res.end('Anmeldung nötig'); }

  if (p === '/api/config' && req.method === 'GET') return send(res, 200, { version: VERSION, settings: readJson(SETTINGS_FILE, null) });
  if (p === '/api/settings' && req.method === 'PUT') {
    const b = await readBody(req);
    if (!b || typeof b !== 'object' || Array.isArray(b)) return send(res, 400, { error: 'Ungültige Einstellungen' });
    writeJson(SETTINGS_FILE, b);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/kalk' && req.method === 'GET') {
    return send(res, 200, readJson(KALK_FILE, []).slice().reverse().map(({ zustand, ...rest }) => rest));
  }
  if (p === '/api/kalk' && req.method === 'POST') {
    const e = eintrag(await readBody(req));
    const list = readJson(KALK_FILE, []);
    const nr = (list.reduce((m, a) => Math.max(m, a.nr || 0), 0) || 1000) + 1;   // fortlaufend ab 1001
    const jetzt = new Date().toISOString();
    list.push({ nr, zeit: jetzt, geaendert: jetzt, ...e });
    writeJson(KALK_FILE, list);
    console.log(`Kalkulation ${nr} gespeichert`);
    return send(res, 200, { ok: true, nr });
  }
  const m = p.match(/^\/api\/kalk\/(\d+)$/);
  if (m) {
    const nr = Number(m[1]); const list = readJson(KALK_FILE, []); const a = list.find((x) => x.nr === nr);
    if (req.method === 'GET') return a ? send(res, 200, a) : send(res, 404, { error: 'Nr. ' + nr + ' nicht gefunden' });
    if (req.method === 'PUT') {
      if (!a) return send(res, 404, { error: 'Nr. ' + nr + ' nicht gefunden' });
      Object.assign(a, eintrag(await readBody(req)), { geaendert: new Date().toISOString() });
      writeJson(KALK_FILE, list); return send(res, 200, { ok: true, nr });
    }
    if (req.method === 'DELETE') { writeJson(KALK_FILE, list.filter((x) => x.nr !== nr)); return send(res, 200, { ok: true }); }
  }
  if (p === '/api/update' && req.method === 'GET') return send(res, 200, updateInfo());
  if (p === '/api/update' && req.method === 'POST') {
    const b = await readBody(req);
    fs.mkdirSync(UPD_DIR, { recursive: true });
    fs.writeFileSync(path.join(UPD_DIR, 'request'), b.mode === 'update' ? 'update' : 'check');
    return send(res, 200, updateInfo());
  }
  if (p.startsWith('/api/')) return send(res, 404, { error: 'Unbekannt' });
  if (PAGES[p]) return serveFile(res, path.join(PUBLIC_DIR, PAGES[p]));
  return serveFile(res, path.join(PUBLIC_DIR, decodeURIComponent(p)));
}

http.createServer((req, res) => {
  handle(req, res).catch((e) => { console.error(e); if (!res.headersSent) send(res, 400, { error: e.message }); });
}).listen(PORT, () => {
  console.log(`RostKalkIntern ${VERSION} läuft auf http://localhost:${PORT}${APP_PASSWORD ? '' : ' – ohne Anmeldung (nur im Firmennetz betreiben)'}`);
});
