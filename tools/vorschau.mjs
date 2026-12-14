// Baut eine einzelne HTML-Datei zum Ansehen ohne Server (Daten bleiben im Browser, localStorage).
// Aufruf: node tools/vorschau.mjs [ziel.html]
import fs from 'node:fs';
import path from 'node:path';
const P = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', 'public', f), 'utf8');
const ziel = process.argv[2] || 'vorschau.html';

let preact = P('vendor/preact.mjs');
const ex = preact.match(/export\{([^}]*)\}/);
preact = preact.replace(ex[0], 'window.__preact={' + ex[1].split(',').map((x) => { const [a, b] = x.split(' as '); return b + ':' + a; }).join(',') + '};');
const modul = (src, istCommon) => {
  src = src.replace(/^import .*$/gm, '');
  const exports = [...src.matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)].map((m) => m[1]);
  src = src.replace(/^export /gm, '');
  src = src.replace(/new URLSearchParams\(location\.search\)/g, 'new URLSearchParams(location.hash.split("?")[1] || "")');
  return `(function(){ const { h, render, Component } = window.__preact; ${istCommon ? '' : 'const { ladeEinstellungen, speichereEinstellungen, kopf, zeichnung, belastbarkeit, belastbarkeitText } = window.__common;'}\n${src}\n${exports.length ? 'window.__common = {' + exports.join(',') + '};' : ''} })();`;
};
const zg = modul(P('zeichnung.js'), true);
const seiten = { kalk: modul(P('app.js')), liste: modul(P('gespeichert.js')), einst: modul(P('einstellungen.js')) };
const shim = `
(function(){
  const L = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const S = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const ok = (o, s = 200) => Promise.resolve(new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } }));
  window.fetch = async (url, o = {}) => {
    const m = o.method || 'GET', b = o.body ? JSON.parse(o.body) : {};
    const list = L('rkv-kalk', []);
    if (url === '/api/config') return ok({ version: 'Vorschau', settings: L('rkv-settings', null) });
    if (url === '/api/settings') { S('rkv-settings', b); return ok({ ok: true }); }
    if (url === '/api/update') return ok({ installed: false, current: 'Vorschau' });
    if (url === '/api/kalk' && m === 'GET') return ok(list.slice().reverse());
    if (url === '/api/kalk') { const nr = (list.reduce((x, a) => Math.max(x, a.nr), 0) || 1000) + 1; const t = new Date().toISOString(); list.push({ nr, zeit: t, geaendert: t, ...b }); S('rkv-kalk', list); return ok({ ok: true, nr }); }
    const n = Number(String(url).split('/').pop()); const a = list.find((x) => x.nr === n);
    if (m === 'GET') return a ? ok(a) : ok({ error: 'Nr. ' + n + ' nicht gefunden' }, 404);
    if (m === 'PUT') { Object.assign(a, b, { geaendert: new Date().toISOString() }); S('rkv-kalk', list); return ok({ ok: true, nr: n }); }
    if (m === 'DELETE') { S('rkv-kalk', list.filter((x) => x.nr !== n)); return ok({ ok: true }); }
  };
  history.replaceState = () => {};
  window.confirm = () => true;   // im Artifact-Rahmen gesperrt
  const seite = () => { const h = location.hash.replace(/^#\\/?/, '').split('?')[0]; return h === 'gespeichert' ? 'liste' : h === 'einstellungen' ? 'einst' : 'kalk'; };
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="/"]'); if (!a) return;
    e.preventDefault(); const href = a.getAttribute('href');
    location.hash = href.startsWith('/?') ? '#/' + href.slice(1) : '#' + href; location.reload();
  });
  window.__seite = seite();
})();`;
const css = P('app.css');
const fonts = P('fonts.css').replace(/url\(\/fonts\/([^)]+)\)/g, (_, f) => 'url(data:font/woff2;base64,' + fs.readFileSync(path.join(import.meta.dirname, '..', 'public', 'fonts', f)).toString('base64') + ')');
const icon = 'data:image/svg+xml;base64,' + Buffer.from(P('favicon.svg')).toString('base64');
const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>RostKalkIntern – Vorschau</title><meta name="claude:search" content="Internes Kalkulationstool für Gitterroste (Pressroste): Positionen mit Maßen, Masche und Tragstab erfassen, Statik nach Belastungstabellen prüfen und EK/VK-Preise rechnen. Helle, ruhige Arbeitsoberfläche mit Positionskarten, Grenzfall-Warnungen und Summenspalte."><link rel="icon" href="${icon}"><style>${fonts}\n${css}</style></head><body>
<div style="background:#23272c;color:#fff;font:12px sans-serif;padding:5px 24px">Vorschau ohne Server – gespeicherte Kalkulationen und Einstellungen bleiben nur in diesem Browser. PDF (Drucken) geht erst in der installierten Version.</div>
<div id="app"></div>
<script>${shim}</script><script>${P('daten.js')}</script><script>${P('calc.js')}</script>
<script>${preact}</script><script>${modul(P('common.js'), true)}</script><script>(function(){ const c = window.__common; ${zg.replace('window.__common = {', 'window.__common = {...c, ')} })();</script>
<script>({ kalk: () => { ${seiten.kalk} }, liste: () => { ${seiten.liste} }, einst: () => { ${seiten.einst} } })[window.__seite]();</script>
</body></html>`.replace(/src: '\/favicon\.svg'/, `src: '${icon}'`);
fs.writeFileSync(ziel, html.replaceAll("src: '/favicon.svg'", "src: '" + icon + "'"));
console.log('Vorschau geschrieben:', ziel, Math.round(html.length / 1024) + ' KB');
