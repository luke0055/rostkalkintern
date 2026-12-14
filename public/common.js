// RostKalkIntern – gemeinsame Teile: Einstellungen laden, Kopfzeile
import { h } from './vendor/preact.mjs';
const { DEF } = window.RK_DATEN;

const ERSETZEN = new Set(['preise', 'mws', 'minder']);
function merge(a, b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return b ?? a;
  const o = { ...a };
  for (const [k, v] of Object.entries(b)) o[k] = ERSETZEN.has(k) || Array.isArray(v) || typeof v !== 'object' || v === null ? v : merge(a?.[k] || {}, v);
  return o;
}
export async function ladeEinstellungen() {
  const r = await fetch('/api/config');
  const j = await r.json();
  return { S: merge(structuredClone(DEF), j.settings || {}), gespeichert: j.settings || null, version: j.version };
}
export async function speichereEinstellungen(S) {
  const r = await fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(S) });
  if (!r.ok) throw new Error('Speichern fehlgeschlagen');
}

export function kopf(aktiv, rechts) {
  const link = (href, id, t) => h('a', { href, class: 'btn sec' + (aktiv === id ? ' akt' : '') }, t);
  return h('header', { class: 'top' },
    h('a', { class: 'logo', href: '/' }, h('b', null, 'IBS GesmbH'), h('span', null, 'Gitterrost-Kalkulation')),
    h('div', { class: 'top-r' },
      h('span', { class: 'top-info' }, 'Pressrost S235 · feuerverzinkt DIN EN ISO 1461'),
      rechts || null,
      aktiv !== 'kalk' ? link('/', 'kalk', 'Kalkulation') : null,
      link('/gespeichert', 'liste', 'Gespeicherte'), link('/einstellungen', 'einst', 'Einstellungen')));
}
export const nav = null;
