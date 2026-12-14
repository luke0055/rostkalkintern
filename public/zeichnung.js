// RostKalkIntern – Vorschau-Zeichnung eines Rosts (Draufsicht, maßstäblich)
// Tragstäbe laufen waagrecht (Tragstablänge = Spannrichtung), Füllstäbe senkrecht.
// Auflager links/rechts schraffiert, Aussparungen schematisch verteilt (Lage nicht bemaßt).
import { h } from './vendor/preact.mjs';
const RK = window.RK;

// Belastbarkeit: was hält der Rost (alle Lastfälle der Meiser-Tabellen auf einen Blick)
export function belastbarkeit(p, k, S) {
  if (!(RK.num(p.tl) > 0) || !RK.weiten(p, k, S).lw) return null;
  const tf = RK.tragfaehigkeit(p, k, S);
  if (!(tf.lw > 0)) return null;
  const chip = (x) => h('span', { class: 'tf-chip ' + (x.ok === null ? 'na' : !x.ok ? 'nein' : x.knapp ? 'knapp' : 'ok') + (x.id === k.last ? ' akt' : ''), title: x.name + ': ' + x.text },
    (x.ok === null ? '?' : !x.ok ? '✗' : x.knapp ? '⚠' : '✓') + ' ' + x.kurz);
  const gruppe = (g, titel) => h('div', { class: 'tf-g' }, h('span', { class: 'tf-gt' }, titel), tf.liste.filter((x) => x.gruppe === g).map(chip));
  return h('div', { class: 'tf' },
    h('div', { class: 'tf-h' },
      h('div', null, h('span', { class: 'tf-gt' }, 'Einzellast begehbar'), h('b', null, tf.fp != null ? RK.fmtN(tf.fp) + ' kN' : '–'), tf.kg ? h('span', null, ' ≈ ' + RK.fmtN(tf.kg) + ' kg auf 20 × 20 cm') : null),
      h('div', null, h('span', { class: 'tf-gt' }, 'Befahrbar bis'), h('b', null, tf.fahrzeug || 'nicht befahrbar')),
      h('div', null, h('span', { class: 'tf-gt' }, 'Stapler bis'), h('b', null, tf.stapler || '–'))),
    gruppe('beg', 'Begehbar'), gruppe('fahrzeug', 'Fahrzeuge'), gruppe('stapler', 'Stapler'),
    h('div', { class: 'tf-fuss' }, 'bei lichter Weite ' + RK.fmtN(tf.lw) + ' mm · ✓ trägt · ⚠ nur knapp/unter Annahme · ✗ trägt nicht · Meiser, S235'));
}
export function belastbarkeitText(p, k, S) {
  const tf = RK.tragfaehigkeit(p, k, S);
  if (!(tf.lw > 0)) return '';
  return 'Hält: FP ' + (tf.fp != null ? RK.fmtN(tf.fp) + ' kN (≈ ' + RK.fmtN(tf.kg) + ' kg)' : '–') + ' · begehbar ' + (tf.beg || 'nein')
    + ' · befahrbar bis ' + (tf.fahrzeug || 'nein') + ' · Stapler bis ' + (tf.stapler || 'nein');
}

export function zeichnung(p, st, opt = {}) {
  const tl = RK.num(p.tl), fl = RK.num(p.fl);
  const W = opt.w || 560, H = opt.h || 380;
  if (!(tl > 0 && fl > 0)) return h('div', { class: 'zg-leer' }, 'Maße eingeben, dann erscheint hier die Zeichnung');
  const rand = { l: 18, r: 46, t: 30, b: 50 };
  const s = Math.min((W - rand.l - rand.r) / tl, (H - rand.t - rand.b) / fl);
  const w = tl * s, hh = fl * s, x0 = rand.l + (W - rand.l - rand.r - w) / 2, y0 = rand.t;
  const m = RK.mwTeil(p.mw);
  const { h: th, t } = RK.parseTS(p.ts);
  const el = [];
  const line = (x1, y1, x2, y2, cls) => el.push(h('line', { x1, y1, x2, y2, class: cls }));
  // Auflager (schraffiert)
  const auf = st && st.lw > 0 && !RK.num(p.lw) ? st.auf : RK.num(p.lw) > 0 ? Math.max(0, (tl - RK.num(p.lw)) / 2) : 0;
  if (auf > 0) {
    const aw = Math.max(1.5, auf * s);
    el.push(h('rect', { x: x0, y: y0, width: aw, height: hh, class: 'zg-auf' }), h('rect', { x: x0 + w - aw, y: y0, width: aw, height: hh, class: 'zg-auf' }));
  }
  // Füllstäbe (senkrecht) und Tragstäbe (waagrecht), bei sehr dichten Maschen nur jeder n-te
  const nFs = Math.floor(tl / m.fs), stepFs = Math.max(1, Math.ceil(nFs / 120));
  for (let i = 1; i < nFs; i += stepFs) { const x = x0 + i * m.fs * s; line(x, y0, x, y0 + hh, 'zg-fs'); }
  const nTs = Math.floor(fl / m.ts), stepTs = Math.max(1, Math.ceil(nTs / 80));
  for (let i = 1; i < nTs; i += stepTs) { const y = y0 + i * m.ts * s; line(x0, y, x0 + w, y, 'zg-ts'); }
  // Aussparungen: innen in Rostmitte nebeneinander, Rand an der oberen Kante (schematisch)
  const aus = (p.aus || []).flatMap((a) => Array.from({ length: Math.min(12, Math.max(0, Math.round(RK.num(a.anz)))) }, () => a)).filter((a) => RK.num(a.b) > 0 && RK.num(a.h) > 0);
  const innen = aus.filter((a) => a.art !== 'rand'), randA = aus.filter((a) => a.art === 'rand');
  const verteilen = (liste, y) => liste.forEach((a, i) => {
    const bw = Math.min(RK.num(a.b), tl) * s, bh = Math.min(RK.num(a.h), fl) * s;
    const cx = x0 + (w * (i + 1)) / (liste.length + 1);
    const yy = y === 'rand' ? y0 : y0 + (hh - bh) / 2;
    el.push(h('rect', { x: cx - bw / 2, y: yy, width: bw, height: bh, class: 'zg-aus' }));
  });
  verteilen(innen, 'mitte'); verteilen(randA, 'rand');
  // Rahmen (Randeinfassung)
  el.push(h('rect', { x: x0, y: y0, width: w, height: hh, class: 'zg-rand' }));
  // Maße
  const f = (n) => RK.fmtN(n, 0);
  const yb = y0 + hh + 16;
  el.push(h('line', { x1: x0, y1: yb, x2: x0 + w, y2: yb, class: 'zg-mass', 'marker-start': 'url(#zg-pf)', 'marker-end': 'url(#zg-pf)' }),
    h('text', { x: x0 + w / 2, y: yb + 12, class: 'zg-t', 'text-anchor': 'middle' }, f(tl) + ' Tragstab'));
  const xr = x0 + w + 12;
  el.push(h('line', { x1: xr, y1: y0, x2: xr, y2: y0 + hh, class: 'zg-mass', 'marker-start': 'url(#zg-pf)', 'marker-end': 'url(#zg-pf)' }),
    h('text', { x: xr + 4, y: y0 + hh / 2, class: 'zg-t', 'dominant-baseline': 'middle' }, f(fl)));
  if (st && st.lw > 0 && st.status !== 'keine') {
    const ya = y0 - 12, xa = x0 + (tl - st.lw) / 2 * s;
    el.push(h('line', { x1: xa, y1: ya, x2: xa + st.lw * s, y2: ya, class: 'zg-mass', 'marker-start': 'url(#zg-pf)', 'marker-end': 'url(#zg-pf)' }),
      h('text', { x: x0 + w / 2, y: ya - 5, class: 'zg-t', 'text-anchor': 'middle' }, 'lichte Weite ' + f(st.lw)));
  }
  return h('svg', { class: 'zg', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': 'Zeichnung Rost ' + f(tl) + ' × ' + f(fl) + ' mm' },
    h('defs', null,
      h('marker', { id: 'zg-pf', viewBox: '0 0 10 10', refX: 5, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, h('path', { d: 'M0 2 L5 5 L0 8 M10 2 L5 5 L10 8', class: 'zg-pfeil' })),
      h('pattern', { id: 'zg-sch', width: 5, height: 5, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, h('line', { x1: 0, y1: 0, x2: 0, y2: 5, class: 'zg-schr' }))),
    el,
    h('text', { x: 4, y: H - 4, class: 'zg-k' }, 'MW ' + p.mw.replace('x', '×') + ' · TS ' + th + '/' + t + (aus.length ? ' · Aussparungen schematisch' : '') + (auf > 0 ? ' · Auflager ' + f(auf) : '')));
}
