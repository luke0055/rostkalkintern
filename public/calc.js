// RostKalkIntern – Rechenkern: Statikcheck (Meiser-Tabellen) und Preis (IBS-Kalkulation).
// Läuft im Browser und in Node (Tests: node tools/test.mjs).
(function (g) {
'use strict';
const D = g.RK_DATEN || (typeof require !== 'undefined' ? require('./daten.js') : null);
const { STATIK } = D;

const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
const num = (v) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const parseTS = (ts) => { const [h, t] = String(ts || '').split(/[x/×]/).map(Number); return { h: h || 0, t: t || 0 }; };
const tsLabel = (ts) => { const { h, t } = parseTS(ts); return h + '/' + t; };
const TEIL = { 11: 11.1, 16: 16.65, 22: 22.2, 33: 33.3, 44: 44.4, 66: 66.6 };
const mwTeil = (mw) => { const [a, b] = String(mw).split('x').map(Number); return { ts: TEIL[a] || a, fs: TEIL[b] || b }; };
const dKlasse = (t) => (t >= 4 ? 'd45' : 'd23');

// ---------- Lastfälle
const LASTEN = [
  { id: 'keine', name: 'Ohne Statikprüfung', art: 'keine' },
  { id: 'beg15', name: 'Begehbar, Betrieb (1,5 kN)', art: 'beg', kn: 1.5 },
  { id: 'beg20', name: 'Begehbar, Publikum/Gehweg (2,0 kN)', art: 'beg', kn: 2.0 },
  ...STATIK.fahrzeuge.map((r, i) => ({ id: 'fz' + i, name: 'Befahrbar: ' + r.name, art: 'fahr', row: r })),
  ...STATIK.stapler.map((r, i) => ({ id: 'st' + i, name: 'Stapler ' + r.name + ' (Raddruck), LA 200×200', art: 'fahr', row: r })),
];
const last = (id) => LASTEN.find((l) => l.id === id) || LASTEN[1];

// Tabellenspalte: nächstgrößere lichte Stützweite
function spalte(lw) {
  const s = STATIK.spans;
  if (lw > s[s.length - 1]) return -1;
  const i = s.findIndex((x) => x >= lw);
  return i < 0 ? 0 : i;
}
// FP aus der Tabelle; fehlt der Tragstab, den nächstniedrigeren gleicher Dicke nehmen (sichere Seite)
function fpWert(ts, i) {
  const { h, t } = parseTS(ts);
  const k = h + '/' + t;
  if (STATIK.fp[k]) return { v: STATIK.fp[k][i], key: k, ersatz: false };
  const alt = Object.keys(STATIK.fp).map(parseTS).filter((x) => x.t === t && x.h < h).sort((a, b) => b.h - a.h)[0];
  if (!alt) return null;
  const k2 = alt.h + '/' + alt.t;
  return { v: STATIK.fp[k2][i], key: k2, ersatz: true };
}
function mwFaktor(mw) {
  const { ts, fs } = mwTeil(mw);
  if (Math.abs(ts - 33.3) < 0.5) return { f: 1, ueber: false, txt: fs < 33 ? 'Wert aus 33×33-Tabelle, für ' + mw + ' konservativ' : '' };
  if (ts < 33) return { f: 1.5, ueber: true, txt: 'Überschlag: Tragstabteilung ' + ts + ' statt 33,3 (×1,5), genaue Werte bei Meiser anfragen' };
  return { f: 0.75, ueber: true, txt: 'Überschlag: Tragstabteilung ' + ts + ' statt 33,3 (×0,75), genaue Werte bei Meiser anfragen' };
}

// Prüft einen Tragstab bei gegebener lichter Weite. ok: true/false/null (null = Tabelle deckt es nicht ab)
function pruefe(ts, mw, lw, lastId, S) {
  const L = last(lastId);
  if (L.art === 'keine') return { ok: null, text: 'keine Statikprüfung' };
  const i = spalte(lw);
  if (lw <= 0) return { ok: null, text: 'lichte Weite prüfen' };
  if (i < 0) return { ok: null, text: 'lichte Weite über 2.000 mm: nicht in der Tabelle, beim Lieferanten anfragen' };
  const sp = STATIK.spans[i];
  const mf = mwFaktor(mw);
  if (L.art === 'beg') {
    const w = fpWert(ts, i);
    if (!w) return { ok: null, spalte: sp, text: 'Tragstab ' + tsLabel(ts) + ' nicht in der Meiser-Tabelle' };
    const fp = r2(w.v * mf.f);
    const ok = fp >= L.kn;
    const knapp = ok && fp < L.kn * (1 + (S.grenzReserve ?? 15) / 100);
    const notes = [];
    if (w.ersatz) notes.push('Wert von ' + w.key + ' (sichere Seite)');
    if (mf.txt) notes.push(mf.txt);
    return { ok, knapp, fp, spalte: sp, ueber: mf.ueber,
      text: 'FP ' + fmtN(fp) + ' kN ' + (ok ? '≥' : '<') + ' ' + fmtN(L.kn) + ' kN (Spalte ' + sp + ')' + (notes.length ? ' · ' + notes.join(' · ') : '') };
  }
  // befahrbar
  const req = L.row.ts[i];
  if (!req) return { ok: false, spalte: sp, text: 'Spalte ' + sp + ': nicht in der Tabelle → Schwerlastrost beim Lieferanten anfragen' };
  if (mwTeil(mw).ts > 34) return { ok: null, spalte: sp, req, text: 'Befahrbar-Tabelle gilt nur für Tragstabteilung 33,3 (nötig dort ' + req.join(' od. ') + '), beim Lieferanten anfragen' };
  const { h, t } = parseTS(ts);
  const ok = req.some((o) => { const x = parseTS(o); return t >= x.t && h >= x.h; });
  return { ok, knapp: false, spalte: sp, req,
    text: 'nötig ' + req.join(' od. ') + ' (Spalte ' + sp + ')' + (mf.txt && !mf.ueber ? ' · ' + mf.txt : mwTeil(mw).ts < 33 ? ' · Tragstabteilung ' + mwTeil(mw).ts + ': Tabelle auf der sicheren Seite' : '') };
}

// lichte Weiten: a = Annahme laut Eingabe, b = ungünstige Annahme
function weiten(pos, k, S) {
  const { h } = parseTS(pos.ts);
  const tl = num(pos.tl);
  const amin = S.auflagerMin ?? 30;
  const lwFix = num(pos.lw);
  const aufFix = num(k.auflager);
  const auf = aufFix > 0 ? aufFix : Math.max(h, amin);
  const lw = lwFix > 0 ? lwFix : tl - 2 * auf;
  let lwU = lwFix > 0 || aufFix > 0 ? lw : tl - 2 * amin;
  const gruende = [];
  if (lwU > lw && spalte(lwU) !== spalte(lw)) gruende.push('Auflager nur ' + amin + ' mm statt ' + auf + ' mm → lichte Weite ' + lwU + ' mm');
  const i = spalte(lw);
  if (i >= 0 && STATIK.spans[i] - lw <= (S.grenzAbstand ?? 50) && spalte(Math.max(lwU, lw)) === i) {
    const nx = STATIK.spans[i] + 1;
    if (nx > lwU) { lwU = nx; }
    gruende.push('lichte Weite ' + lw + ' mm liegt knapp an der Tabellenspalte ' + STATIK.spans[i] + ' → nächste Spalte geprüft');
  }
  return { auf, lw, lwU: Math.max(lwU, lw), aufAnnahme: !(aufFix > 0) && !(lwFix > 0), gruende };
}

// Statik einer Position: Ergebnis unter Annahme A und ungünstiger Annahme B
function statik(pos, k, S) {
  const w = weiten(pos, k, S);
  const a = pruefe(pos.ts, pos.mw, w.lw, k.last, S);
  const b = w.lwU !== w.lw ? pruefe(pos.ts, pos.mw, w.lwU, k.last, S) : a;
  let status = 'ok';
  if (a.ok === null) status = last(k.last).art === 'keine' ? 'keine' : 'pruefen';
  else if (!a.ok) status = 'nein';
  else if (b.ok === false || a.knapp || a.ueber) status = 'grenz';
  return { ...w, a, b, status };
}

// günstigster Tragstab (Preis je m²) für die Maschenweite, der bei lichter Weite lw trägt
function tsListe(mw, S) {
  return Object.keys(S.preise).filter((ts) => S.preise[ts][mw] != null)
    .sort((x, y) => S.preise[x][mw] - S.preise[y][mw] || parseTS(x).h - parseTS(y).h);
}
function vorschlag(pos, k, S, ungünstig) {
  for (const ts of tsListe(pos.mw, S)) {
    const p = { ...pos, ts };
    const w = weiten(p, k, S);
    const r = pruefe(ts, pos.mw, ungünstig ? w.lwU : w.lw, k.last, S);
    if (r.ok && !(ungünstig && r.knapp)) return ts;
  }
  return null;
}

// Was hält der Rost? Alle Lastfälle für Tragstab, Masche und lichte Weite der Position
const kurz = (l) => l.id.startsWith('st') ? 'Stapler ' + l.row.name.split(' · ')[0] : l.art === 'fahr' ? l.row.name.split(' · ')[0] : l.kn === 2 ? 'Publikum 2,0 kN' : 'Betrieb 1,5 kN';
function tragfaehigkeit(pos, k, S) {
  const w = weiten(pos, k, S);
  const liste = LASTEN.filter((l) => l.art !== 'keine').map((l) => {
    const a = pruefe(pos.ts, pos.mw, w.lw, l.id, S);
    const b = w.lwU !== w.lw ? pruefe(pos.ts, pos.mw, w.lwU, l.id, S) : a;
    return { id: l.id, name: l.name, kurz: kurz(l), gruppe: l.id.startsWith('st') ? 'stapler' : l.art === 'fahr' ? 'fahrzeug' : 'beg',
      ok: a.ok, knapp: !!(a.ok && (b.ok === false || a.knapp || a.ueber)), text: a.text };
  });
  const fp = pruefe(pos.ts, pos.mw, w.lw, 'beg15', S).fp;
  const best = (g) => liste.filter((x) => x.gruppe === g && x.ok).at(-1);   // Tabellen sind nach Last aufsteigend sortiert
  const fz = best('fahrzeug'), st = best('stapler');
  return { lw: w.lw, fp, kg: fp != null ? Math.round(fp * 100) : null, liste,
    beg: liste.find((x) => x.id === 'beg20')?.ok ? 'Publikum 2,0 kN' : liste.find((x) => x.id === 'beg15')?.ok ? 'Betrieb 1,5 kN' : null,
    fahrzeug: fz ? fz.kurz : null, stapler: st ? st.kurz : null };
}

// ---------- Preis
function minderPct(fl, S) { for (const [bis, pct] of S.minder) if (fl <= bis + 1e-9) return pct; return 0; }
function ausschnitt(a, t, S) {
  const b = num(a.b) / 1000, hh = num(a.h) / 1000, anz = Math.max(0, Math.round(num(a.anz) || 0));
  const len = a.art === 'rand' ? hh + 2 * b : 2 * (b + hh);
  const tarif = S.aussparung[dKlasse(t)];
  const je = len >= S.aussparung.grenze ? len * tarif.lfm : tarif.stk;
  return { len: r2(len), je: r2(je), anz, summe: r2(je * anz) };
}
function gewicht(pos, S) {
  const { h, t } = parseTS(pos.ts);
  const m = mwTeil(pos.mw);
  const tl = num(pos.tl) / 1000, fl = num(pos.fl) / 1000;
  const kgm = (mm2) => mm2 * 7.85e-3;   // kg je m Stab
  const fsA = S.gewicht.fuellstab[String(t)] ?? 30;
  const proM2 = kgm(h * t) * (1000 / m.ts) + kgm(fsA) * (1000 / m.fs);
  const rand = 2 * fl * kgm(h * t);
  return r2((proM2 * tl * fl + rand) * (1 + S.gewicht.zink / 100));
}
function preis(pos, S) {
  const { t } = parseTS(pos.ts);
  const tl = num(pos.tl), fl = num(pos.fl), stk = Math.max(0, Math.round(num(pos.stk)));
  const flaeche = (tl / 1000) * (fl / 1000);
  const m2 = S.preise[pos.ts]?.[pos.mw];
  if (m2 == null) return { fehler: 'Tragstab ' + tsLabel(pos.ts) + ' in MW ' + pos.mw + ' nicht in der Preisliste' };
  if (!(tl > 0 && fl > 0)) return { fehler: 'Maße fehlen' };
  const grund = flaeche * m2;
  const gsP = pos.gs === 'R12' ? S.gleitschutz.R12 : pos.gs === 'R11' ? S.gleitschutz.R11 : 0;
  const miP = minderPct(flaeche, S);
  const zu = grund * (gsP + miP) / 100;
  const aus = (pos.aus || []).map((a) => ausschnitt(a, t, S)).filter((a) => a.anz > 0);
  const ausSum = aus.reduce((s, a) => s + a.summe, 0);
  const antritt = num(pos.antritt) * S.antritt;
  const minP = S.mindestpreis[dKlasse(t)];
  let ek = grund + zu + ausSum + antritt, mindest = false;
  if (grund + zu < minP) {
    mindest = true;
    ek = S.mindestRegel === 'alt' ? minP + ausSum + antritt : minP;
  }
  ek = r2(ek);
  const vk = r2(ek / (1 - S.db / 100));
  return { flaeche: r2(flaeche * 1000) / 1000, m2, grund: r2(grund), gsP, miP, zu: r2(zu), aus, ausSum: r2(ausSum), antritt: r2(antritt),
    minP, mindest, ek, vk, stk, ekGes: r2(ek * stk), vkGes: r2(vk * stk), kg: gewicht(pos, S) };
}

// ---------- ganze Kalkulation
function kalk(k, S) {
  const pos = (k.positionen || []).map((p, i) => {
    const pr = preis(p, S);
    const st = statik(p, k, S);
    const r = { i, pos: p, preis: pr, statik: st };
    if (st.status === 'grenz' || st.status === 'nein') {
      const vb = vorschlag(p, k, S, true);
      if (vb && vb !== p.ts) {
        const pb = preis({ ...p, ts: vb }, S);
        r.varianteB = { ts: vb, preis: pb, mehr: pb.fehler || pr.fehler ? null : r2(pb.vkGes - pr.vkGes) };
      }
      const va = st.status === 'nein' ? vorschlag(p, k, S, false) : null;
      if (va && va !== p.ts && va !== vb) r.varianteA = { ts: va, preis: preis({ ...p, ts: va }, S) };
    }
    return r;
  });
  const ok = pos.filter((r) => !r.preis.fehler);
  const ekPos = r2(ok.reduce((s, r) => s + r.preis.ekGes, 0));
  const vkPos = r2(ok.reduce((s, r) => s + r.preis.vkGes, 0));
  const verpEk = ok.length ? S.verpackung : 0;
  const verpVk = r2(verpEk / (1 - S.db / 100));
  return { pos, ekPos, vkPos, verpEk, verpVk, ek: r2(ekPos + verpEk), vk: r2(vkPos + verpVk),
    kg: r2(ok.reduce((s, r) => s + r.preis.kg * r.preis.stk, 0)), stk: ok.reduce((s, r) => s + r.preis.stk, 0) };
}

function fmtN(x, d) {
  if (x == null || !Number.isFinite(x)) return '–';
  return x.toLocaleString('de-AT', { minimumFractionDigits: d ?? (Number.isInteger(x) ? 0 : 2), maximumFractionDigits: d ?? 2 });
}
const eur = (x) => (x == null ? '–' : fmtN(x, 2) + ' €');

g.RK = { LASTEN, last, tragfaehigkeit, spalte, pruefe, weiten, statik, vorschlag, tsListe, preis, kalk, gewicht, parseTS, tsLabel, mwTeil, fmtN, eur, num, r2 };
if (typeof module !== 'undefined') module.exports = g.RK;
})(typeof window !== 'undefined' ? window : globalThis);
