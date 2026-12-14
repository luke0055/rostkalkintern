// Prüft den Rechenkern mit Beispielen aus dem IBS-Kalkulations-Skill. Aufruf: node tools/test.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const D = require('../public/daten.js');
globalThis.RK_DATEN = D;
const RK = require('../public/calc.js');
const S = structuredClone(D.DEF);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };

t('Spalte: nächstgrößere', () => { assert.equal(RK.spalte(700), 5); assert.equal(RK.spalte(701), 6); assert.equal(RK.spalte(150), 0); assert.equal(RK.spalte(2001), -1); });
t('Beispiel Skill: 780, TS 40, PKW → 700er Spalte, Grenzfall', () => {
  const k = { last: 'fz0', auflager: '', positionen: [] };
  const p = { stk: 1, tl: 780, fl: 1000, mw: '33x16', ts: '40x5', gs: '', aus: [] };
  const st = RK.statik(p, k, S);
  assert.equal(st.lw, 700); assert.equal(st.a.ok, true); assert.equal(st.b.spalte, 800); assert.equal(st.b.ok, false); assert.equal(st.status, 'grenz');
  const r = RK.kalk({ ...k, positionen: [p] }, S).pos[0];
  assert.equal(r.varianteB.ts, '50x4');  // 40/5 und 50/4 in 33x16 beide 175,00 €/m²
  assert.equal(r.varianteB.mehr, 0);
});
t('Begehbar 30/2 bei 1000 lichter Weite: 1,53 kN ≥ 1,5, aber knapp', () => {
  const r = RK.pruefe('30x2', '33x33', 1000, 'beg15', S); assert.equal(r.ok, true); assert.equal(r.knapp, true);
  assert.equal(RK.pruefe('30x2', '33x33', 1000, 'beg20', S).ok, false);
});
t('Preis 1000×1000 30/3 33x33: 66,95 EK, VK /0,8', () => {
  const p = RK.preis({ stk: 2, tl: 1000, fl: 1000, mw: '33x33', ts: '30x3', gs: '', aus: [] }, S);
  assert.equal(p.ek, 66.95); assert.equal(p.vk, 83.69); assert.equal(p.vkGes, 167.38);
});
t('Mindergröße 0,5 m² +30 %, R11 +5 %', () => {
  const p = RK.preis({ stk: 1, tl: 500, fl: 1000, mw: '33x33', ts: '40x3', gs: 'R11', aus: [] }, S);
  assert.equal(p.grund, 42.48); assert.equal(p.miP, 30); assert.equal(p.ek, RK.r2(84.95 * 0.5 * 1.35));
});
t('Mindestpreis Excel-Regel', () => {
  const p = RK.preis({ stk: 1, tl: 300, fl: 300, mw: '33x33', ts: '30x2', gs: '', aus: [{ art: 'innen', b: 100, h: 100, anz: 1 }] }, S);
  assert.equal(p.mindest, true); assert.equal(p.ek, 39.9);
  const p2 = RK.preis({ stk: 1, tl: 300, fl: 300, mw: '33x33', ts: '30x2', gs: '', aus: [{ art: 'innen', b: 100, h: 100, anz: 1 }] }, { ...S, mindestRegel: 'alt' });
  assert.equal(p2.ek, 39.9 + 12.5);
});
t('Aussparung ≥ 0,5 lfm → €/lfm', () => {
  const p = RK.preis({ stk: 1, tl: 1000, fl: 1000, mw: '33x33', ts: '30x3', gs: '', aus: [{ art: 'innen', b: 200, h: 200, anz: 2 }, { art: 'rand', b: 100, h: 100, anz: 1 }] }, S);
  assert.equal(p.aus[0].len, 0.8); assert.equal(p.aus[0].summe, 35.2); assert.equal(p.aus[1].len, 0.3); assert.equal(p.aus[1].summe, 12.5);
});
t('Gewicht 30/2 33x33 ca. 20 kg/m²', () => {
  const kg = RK.gewicht({ tl: 1000, fl: 1000, mw: '33x33', ts: '30x2' }, S); assert.ok(kg > 19 && kg < 23, kg);
});
t('Verpackung 25 → 31,25 VK', () => {
  const r = RK.kalk({ last: 'beg15', positionen: [{ stk: 1, tl: 1000, fl: 1000, mw: '33x33', ts: '30x3', gs: '', aus: [] }] }, S);
  assert.equal(r.verpVk, 31.25); assert.equal(r.vk, RK.r2(83.69 + 31.25));
});
t('Vorschlag günstigster begehbarer TS', () => {
  const ts = RK.vorschlag({ stk: 1, tl: 1260, fl: 1000, mw: '33x33', ts: '30x3', aus: [] }, { last: 'beg15' }, S, false);
  console.log('   → Vorschlag bei 1260 Rostlänge:', ts);
  assert.ok(ts);
});
t('Tragfähigkeit 40/5 33x16 bei 700: PKW ja, LKW 6 t nein', () => {
  const tf = RK.tragfaehigkeit({ stk: 1, tl: 780, fl: 1000, mw: '33x16', ts: '40x5' }, { last: 'beg15' }, S);
  assert.equal(tf.lw, 700); assert.equal(tf.liste.find((x) => x.id === 'fz0').ok, true); assert.equal(tf.liste.find((x) => x.id === 'fz0').knapp, true);
  assert.equal(tf.liste.find((x) => x.id === 'fz2').ok, false); assert.ok(tf.fp > 10);
  console.log('   →', tf.fp, 'kN, befahrbar bis', tf.fahrzeug, ', Stapler bis', tf.stapler);
});
console.log(n, 'Tests bestanden');
